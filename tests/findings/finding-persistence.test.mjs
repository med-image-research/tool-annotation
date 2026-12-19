import assert from 'node:assert/strict';
import test from 'node:test';
import { drizzle } from 'drizzle-orm/neon-http';
import { PgDialect } from 'drizzle-orm/pg-core';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const now = new Date('2026-12-15T03:00:00.000Z');
const box = [0.1, 0.1, 0.5, 0.5];

function repositoryFixture() {
  const db = drizzle.mock();
  const batches = [];
  const stored = { ...finding({ boxes: [box] }), updatedAt: now };
  db.batch = async (queries) => {
    batches.push(
      queries.map(
        (query) => query.toSQL?.() ?? new PgDialect().sqlToQuery(query.getSQL())
      )
    );
    return [[stored], []];
  };
  const load = createSourceLoader({ '@/db': { getDb: () => db } });
  const { createReviewSnapshot } = load('domain/findings/review-snapshots.ts');
  return {
    repository: load('server/findings/persistence/findings.repository.ts'),
    review: createReviewSnapshot(
      finding({ boxes: [box], doctorNote: 'Line one\nLine two' }),
      reviewer,
      'draft',
      false,
      now.toISOString()
    ),
    batches,
    db,
  };
}

test('finding update and review snapshot share one batch and retain multiline notes', async () => {
  const { repository, review, batches } = repositoryFixture();
  const result = await repository.saveFindingState(
    'finding-1',
    { doctorNote: review.note },
    now,
    review
  );
  assert.equal(result.updatedAt, now.toISOString());
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 2);
  const [update, insert] = batches[0];
  assert.match(update.sql, /^update "reference_findings"/);
  assert.match(insert.sql, /^insert into "finding_reviews"/);
  assert.match(insert.sql, /on conflict \("finding_id","user_id"\) do update/);
  assert.ok(update.params.includes(review.note));
  assert.ok(insert.params.includes(review.note));
  assert.ok(!insert.params.includes(reviewer.displayName));
});

test('case review batches all snapshots, consensus and agreed boxes without overwriting scores', async () => {
  const { repository, review, batches } = repositoryFixture();
  const reviews = [review, { ...review, findingId: 'finding-2' }];
  const consensus = reviews.map(({ findingId: id }) => ({
    id,
    verificationStatus: 'verified',
    consensusStatus: 'agreed',
    finalReviewerId: null,
  }));
  await repository.saveCaseReviewState(
    reviews,
    consensus,
    [
      {
        id: 'finding-1',
        boxes: [box],
        findingText: 'Edited',
        abnormalityTag: 'BẤT THƯỜNG',
        abnormalityStatus: 'abnormal',
        doctorNote: review.note,
      },
    ],
    now
  );
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 3);
  const [insert, statuses, groundTruth] = batches[0];
  assert.ok(insert.params.includes('finding-1'));
  assert.ok(insert.params.includes('finding-2'));
  assert.match(statuses.sql, /jsonb_to_recordset/);
  assert.deepEqual(
    JSON.parse(
      statuses.params.find(
        (value) => typeof value === 'string' && value.startsWith('[{')
      )
    ),
    consensus.map((item) => ({
      id: item.id,
      verification_status: item.verificationStatus,
      consensus_status: item.consensusStatus,
      final_reviewer_id: null,
    }))
  );
  assert.match(groundTruth.sql, /"box_count"/);
  assert.doesNotMatch(groundTruth.sql, /"box_scores"/);
  assert.ok(groundTruth.params.includes('finding-1'));
});

test('failed persistence batch rejects the entire application write', async () => {
  const { repository, review, db } = repositoryFixture();
  const failure = new Error('transaction failed');
  db.batch = async () => {
    throw failure;
  };
  await assert.rejects(
    repository.saveFindingState(
      'finding-1',
      { doctorNote: 'draft' },
      now,
      review
    ),
    (error) => error === failure
  );
});

test('a reviewer save checks the persisted final state before changing canonical annotations', async () => {
  const { repository, review, batches } = repositoryFixture();
  await repository.saveFindingState(
    'finding-1',
    {
      boxes: [box],
      consensusStatus: 'partial',
      finalReviewerId: null,
    },
    now,
    review
  );
  const [update, insert] = batches[0];
  for (const field of ['boxes', 'consensus_status', 'final_reviewer_id']) {
    assert.match(
      update.sql,
      new RegExp(
        `"${field}" = CASE WHEN "reference_findings"\\."consensus_status" = 'resolved'\\s+THEN "reference_findings"\\."${field}" ELSE`
      )
    );
  }
  assert.ok(
    update.params.includes(JSON.stringify([box])),
    'JSONB values use the column encoder'
  );
  assert.match(
    insert.sql,
    /insert into "finding_reviews"/,
    'the private review still saves'
  );
});

test('an adjudication can intentionally replace an existing final decision', async () => {
  const { repository, review, batches } = repositoryFixture();
  await repository.saveFindingState(
    'finding-1',
    { boxes: [box], consensusStatus: 'resolved' },
    now,
    { ...review, isFinalResolution: true }
  );
  assert.doesNotMatch(batches[0][0].sql, /CASE WHEN/);
});

test('only an adjudicator can reopen a resolution, and a stale reviewer cannot restore it', async () => {
  const { repository, review, batches } = repositoryFixture();
  await repository.saveFindingState(
    review.findingId,
    { consensusStatus: 'partial', finalReviewerId: null },
    now,
    {
      ...review,
      userRole: 'adjudicator',
      adjudicationRejections: [
        { reviewerId: 'r1', reviewUpdatedAt: review.updatedAt },
      ],
    }
  );
  assert.match(batches[0][0].sql, /"consensus_status" = \$\d+/);
  assert.doesNotMatch(batches[0][0].sql, /CASE WHEN/);
  await repository.saveFindingState(
    review.findingId,
    { consensusStatus: 'resolved', finalReviewerId: 'old-admin' },
    now,
    review
  );
  assert.doesNotMatch(
    batches[1][0].sql.split(' where ')[0],
    /consensus_status|final_reviewer_id/
  );
  assert.match(batches[1][1].sql, /insert into "finding_reviews"/);
});

test('bulk reviewer confirmation cannot replace a final status or final boxes', async () => {
  const { repository, review, batches } = repositoryFixture();
  await repository.saveCaseReviewState(
    [review],
    [
      {
        id: review.findingId,
        verificationStatus: 'verified',
        consensusStatus: 'agreed',
        finalReviewerId: null,
      },
    ],
    [
      {
        id: review.findingId,
        boxes: [box],
        findingText: 'Stale text',
        abnormalityTag: 'BẤT THƯỜNG',
        abnormalityStatus: 'abnormal',
        doctorNote: '',
      },
    ],
    now
  );
  assert.match(batches[0][1].sql, /x\.consensus_status <> 'resolved'/);
  assert.match(batches[0][1].sql, /rf\.consensus_status <> 'resolved'/);
  assert.match(
    batches[0][2].sql,
    /"reference_findings"\."consensus_status" <>/
  );
  assert.ok(batches[0][2].params.includes('resolved'));
});
