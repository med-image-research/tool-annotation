import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { createReviewSnapshot } = load('domain/findings/review-snapshots.ts');
const { acceptReviewerOpinion, reviewerOpinions, isAcceptedOpinion } = load(
  'domain/findings/adjudication.ts'
);
const admin = {
  ...reviewer,
  id: 'doctor_admin',
  displayName: 'admin',
  role: 'adjudicator',
  reviewerSlot: null,
};
const source = createReviewSnapshot(
  finding({
    findingText: 'Reviewer description',
    boxes: [
      [0.1, 0.1, 0.4, 0.5],
      [0.6, 0.3, 0.8, 0.7],
    ],
    doctorNote: 'Saved note\nSecond line',
  }),
  reviewer,
  'approved',
  false,
  '2026-12-15T01:00:00.000Z'
);
const base = finding({ reviews: [source], boxes: [[0, 0, 1, 1]] });
const now = '2026-12-15T02:00:00.000Z';

test('adjudication copies the selected saved snapshot and preserves every reviewer', () => {
  const result = acceptReviewerOpinion(base, reviewer.id, admin, now);
  assert.equal(result.findingText, source.findingTextSnapshot);
  assert.deepEqual(result.boxes, source.boxesSnapshot);
  assert.notEqual(result.boxes, source.boxesSnapshot);
  assert.equal(result.doctorNote, source.note);
  assert.equal(result.boxCount, 2);
  assert.equal(result.consensusStatus, 'resolved');
  assert.equal(result.finalReviewerId, admin.id);
  assert.equal(result.reviews[0], source);
  const final = result.reviews.find((r) => r.userId === admin.id);
  assert.equal(final.sourceReviewUserId, reviewer.id);
  assert.equal(final.isFinalResolution, true);
  assert.equal(final.decision, 'approved');
  assert.deepEqual(base.boxes, [[0, 0, 1, 1]]);
});

test('drafts, missing reviewers, self reviews and incomplete abnormal opinions cannot be accepted', () => {
  for (const item of [
    { ...source, decision: 'draft' },
    { ...source, userId: admin.id },
    { ...source, boxesSnapshot: [] },
    { ...source, isFinalResolution: true },
    { ...source, userRole: 'adjudicator' },
  ]) {
    assert.throws(
      () =>
        acceptReviewerOpinion(
          finding({ reviews: [item] }),
          item.userId,
          admin,
          now
        ),
      { status: 422 }
    );
  }
  assert.throws(() => acceptReviewerOpinion(base, 'missing', admin, now), {
    status: 422,
  });
  assert.throws(() => acceptReviewerOpinion(base, reviewer.id, reviewer, now), {
    status: 403,
  });
});

test('a rejected opinion can be accepted without inventing approved annotations', () => {
  const rejected = { ...source, decision: 'rejected', boxesSnapshot: [] };
  const result = acceptReviewerOpinion(
    finding({ reviews: [rejected] }),
    reviewer.id,
    admin,
    now
  );
  assert.equal(result.consensusStatus, 'resolved');
  assert.equal(result.verificationStatus, 'pending');
  assert.deepEqual(result.boxes, []);
  assert.equal(result.reviews.at(-1).decision, 'rejected');
});

test('opinions include any number of independent reviewers and exclude final decisions', () => {
  assert.equal(
    reviewerOpinions(
      finding({
        reviews: [
          source,
          { ...source, userId: 'second' },
          { ...source, userId: 'third' },
          { ...source, userId: admin.id, isFinalResolution: true },
        ],
      })
    ).length,
    3
  );
});

test('adjudicator cannot edit, reject or bulk-confirm through reviewer services', async () => {
  let calls = 0;
  const guarded = createSourceLoader({
    '@/server/persistence/storage': {
      hasDatabase: () => {
        calls++;
        return false;
      },
    },
  });
  const { updateFinding } = guarded('server/findings/findings.service.ts');
  const { verifyCaseFindings } = guarded(
    'server/cases/case-verification.service.ts'
  );
  await assert.rejects(updateFinding(base.id, { boxes: [] }, admin), {
    status: 403,
  });
  await assert.rejects(
    updateFinding(base.id, { reviewDecision: 'rejected' }, admin),
    { status: 403 }
  );
  await assert.rejects(verifyCaseFindings(base.imageId, 'verified', admin), {
    status: 403,
  });
  assert.equal(calls, 0);
});

test('adjudication service persists the canonical snapshot and final review together', async () => {
  const writes = [];
  const service = createSourceLoader({
    '@/server/persistence/storage': { hasDatabase: () => true },
    './persistence/findings.repository': {
      getStoredFinding: async () => base,
      saveFindingState: async (...args) => {
        writes.push(args);
        return { ...base, ...args[1] };
      },
    },
    './persistence/reviews.repository': {
      listFindingReviews: async () => [source],
    },
    '@/server/cases/persistence/case-summaries.repository': {
      recomputeCaseSummaryInDb: async () => ({
        imageId: base.imageId,
        consensusStatus: 'resolved',
      }),
    },
  })('server/findings/adjudication.service.ts');
  const result = await service.adjudicateFinding(
    base.id,
    reviewer.id,
    admin,
    source.updatedAt
  );
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0][1].boxes, source.boxesSnapshot);
  assert.equal(writes[0][3].sourceReviewUserId, reviewer.id);
  assert.equal(writes[0][1].finalReviewerId, admin.id);
  assert.equal(result.finding.finalReviewerId, admin.id);
  assert.equal(result.caseSummary.consensusStatus, 'resolved');
  await assert.rejects(
    service.adjudicateFinding(base.id, reviewer.id, reviewer, source.updatedAt),
    { status: 403 }
  );
  assert.equal(writes.length, 1);
});

test('dedicated endpoint enforces role and only accepts the selected reviewer identity', async () => {
  for (const [user, body, status] of [
    [null, { reviewerId: reviewer.id }, 401],
    [reviewer, { reviewerId: reviewer.id }, 403],
    [admin, { reviewerId: reviewer.id, boxes: [[0, 0, 1, 1]] }, 400],
    [admin, { reviewerId: '' }, 400],
    [admin, { reviewerId: reviewer.id }, 400],
    [
      admin,
      { reviewerId: reviewer.id, reviewUpdatedAt: source.updatedAt },
      200,
    ],
  ]) {
    const calls = [];
    const { POST } = createSourceLoader({
      '@/server/auth/auth.service': { getSessionUser: async () => user },
      '@/server/findings/adjudication.service': {
        adjudicateFinding: async (...args) => {
          calls.push(args);
          return { finding: base };
        },
      },
      '@/server/cases/dataset-stats.cache': {
        invalidateDatasetStats: () => {},
      },
    })('app/api/findings/[id]/adjudicate/route.ts');
    const response = await POST(
      new Request('http://localhost/api/findings/finding-1/adjudicate', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: base.id }) }
    );
    assert.equal(response.status, status);
    assert.equal(calls.length, status === 200 ? 1 : 0);
    if (status === 200)
      assert.deepEqual(calls[0], [
        base.id,
        reviewer.id,
        admin,
        source.updatedAt,
        'accept',
        [],
      ]);
  }
});

test('changed reviews cannot be accepted from a stale preview and lose the accepted badge', () => {
  const accepted = acceptReviewerOpinion(base, reviewer.id, admin, now);
  const final = accepted.reviews.find((r) => r.isFinalResolution);
  assert.equal(isAcceptedOpinion(source, final), true);
  const revised = {
    ...source,
    note: 'Changed note',
    updatedAt: '2026-12-15T03:00:00.000Z',
  };
  assert.equal(isAcceptedOpinion(revised, final), false);
  assert.throws(
    () =>
      acceptReviewerOpinion(
        finding({ reviews: [revised] }),
        reviewer.id,
        admin,
        now,
        source.updatedAt
      ),
    { status: 409 }
  );
});

test('a new adjudication supersedes an older final decision from another adjudicator', () => {
  const olderAdmin = { ...admin, id: 'other-admin' };
  const rejected = { ...source, decision: 'rejected' };
  const older = acceptReviewerOpinion(
    finding({ reviews: [rejected] }),
    reviewer.id,
    olderAdmin,
    '2026-12-15T00:00:00.000Z'
  );
  const changed = {
    ...older,
    reviews: [source, ...older.reviews.filter((r) => r.isFinalResolution)],
  };
  const result = acceptReviewerOpinion(changed, reviewer.id, admin, now);
  const { isFindingRejectedByViewer } = load('domain/findings/consensus.ts');
  assert.equal(result.finalReviewerId, admin.id);
  assert.equal(result.verificationStatus, 'verified');
  assert.equal(isFindingRejectedByViewer(result, admin), false);
});
