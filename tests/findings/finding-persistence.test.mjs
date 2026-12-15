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
