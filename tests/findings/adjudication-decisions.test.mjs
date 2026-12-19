import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { createReviewSnapshot } = load('domain/findings/review-snapshots.ts');
const { acceptReviewerOpinion, rejectReviewerOpinion, getOpinionDisposition } =
  load('domain/findings/adjudication.ts');
const now = '2026-12-15T10:00:00.000Z';
const admin = {
  ...reviewer,
  id: 'admin',
  role: 'adjudicator',
  reviewerSlot: null,
};
const a = createReviewSnapshot(
  finding({ boxes: [[0.1, 0.1, 0.3, 0.4]] }),
  reviewer,
  'approved',
  false,
  now
);
const b = {
  ...a,
  userId: 'reviewer-b',
  displayName: 'B',
  boxesSnapshot: [[0.5, 0.5, 0.7, 0.8]],
};
const draft = { ...a, userId: 'reviewer-draft', decision: 'draft' };
const base = finding({
  reviews: [a, b, draft],
  consensusStatus: 'conflict',
  verificationStatus: 'pending',
  doctorNote: 'Canonical note',
  boxes: [[0.2, 0.2, 0.5, 0.5]],
  boxCount: 1,
});

test('accepting one reviewer automatically refuses all other opinions without altering their decisions', () => {
  const accepted = acceptReviewerOpinion(
    base,
    a.userId,
    admin,
    now,
    a.updatedAt
  );
  assert.equal(getOpinionDisposition(accepted, a), 'accepted');
  assert.equal(getOpinionDisposition(accepted, b), 'rejected');
  assert.equal(
    getOpinionDisposition(accepted, {
      ...b,
      updatedAt: '2026-12-16T00:00:00.000Z',
    }),
    'rejected'
  );
  assert.equal(getOpinionDisposition(accepted, draft), 'rejected');
  assert.equal(
    accepted.reviews.find((r) => r.userId === b.userId).decision,
    'approved'
  );
  assert.equal(
    accepted.reviews.find((r) => r.userId === draft.userId).decision,
    'draft'
  );
  const switched = acceptReviewerOpinion(
    accepted,
    b.userId,
    admin,
    now,
    b.updatedAt
  );
  assert.equal(getOpinionDisposition(switched, a), 'rejected');
  assert.equal(getOpinionDisposition(switched, b), 'accepted');
  assert.equal(switched.reviews.filter((r) => r.isFinalResolution).length, 1);
});

test('manual refusal survives a round trip while canonical data and reviewer snapshots remain intact', () => {
  const rejected = rejectReviewerOpinion(
    base,
    a.userId,
    admin,
    now,
    a.updatedAt
  );
  const restored = JSON.parse(JSON.stringify(rejected));
  assert.equal(getOpinionDisposition(restored, a), 'rejected');
  assert.equal(getOpinionDisposition(restored, b), 'pending');
  assert.equal(restored.consensusStatus, base.consensusStatus);
  assert.equal(restored.verificationStatus, base.verificationStatus);
  assert.deepEqual(restored.boxes, base.boxes);
  assert.equal(restored.doctorNote, base.doctorNote);
  assert.deepEqual(
    rejected.reviews.filter((r) => r.userId !== admin.id),
    base.reviews
  );
  const adminReview = restored.reviews.find((r) => r.userId === admin.id);
  assert.equal(adminReview.decision, 'draft');
  assert.equal(adminReview.isFinalResolution, false);
  assert.deepEqual(adminReview.adjudicationRejections, [
    { reviewerId: a.userId, reviewUpdatedAt: a.updatedAt },
  ]);
  const revised = { ...a, updatedAt: '2026-12-15T10:01:00.000Z' };
  assert.equal(getOpinionDisposition(restored, revised), 'pending');
});

test('accepting a previously refused opinion clears its refusal and excludes the others', () => {
  let current = rejectReviewerOpinion(base, a.userId, admin, now);
  current = rejectReviewerOpinion(current, b.userId, admin, now);
  assert.equal(getOpinionDisposition(current, a), 'rejected');
  assert.equal(getOpinionDisposition(current, b), 'rejected');
  current = acceptReviewerOpinion(current, b.userId, admin, now);
  assert.equal(getOpinionDisposition(current, b), 'accepted');
  assert.equal(getOpinionDisposition(current, a), 'rejected');
});

test('refusal validates permission, completed state and snapshot version', () => {
  assert.throws(() => rejectReviewerOpinion(base, a.userId, reviewer, now), {
    status: 403,
  });
  assert.throws(() => rejectReviewerOpinion(base, draft.userId, admin, now), {
    status: 422,
  });
  assert.throws(
    () => rejectReviewerOpinion(base, a.userId, admin, now, 'outdated'),
    { status: 409 }
  );
  const accepted = acceptReviewerOpinion(base, a.userId, admin, now);
  assert.throws(
    () => rejectReviewerOpinion(accepted, a.userId, admin, now, 'stale'),
    {
      status: 409,
    }
  );
  assert.equal(rejectReviewerOpinion(accepted, b.userId, admin, now), accepted);
});

for (const [name, source] of [
  ['abnormal', a],
  [
    'normal',
    { ...a, abnormalityTagSnapshot: 'BÌNH THƯỜNG', boxesSnapshot: [] },
  ],
]) {
  test(`${name}: a single accepted opinion can be refused and accepted again`, () => {
    const original = finding({ reviews: [source] });
    const accepted = acceptReviewerOpinion(original, source.userId, admin, now);
    const reopened = rejectReviewerOpinion(
      accepted,
      source.userId,
      admin,
      now,
      source.updatedAt
    );
    assert.equal(reopened.finalReviewerId, null);
    assert.equal(reopened.consensusStatus, 'partial');
    assert.equal(reopened.verificationStatus, 'pending');
    assert.equal(getOpinionDisposition(reopened, source), 'rejected');
    assert.deepEqual(
      reopened.reviews.find((r) => r.userId === source.userId),
      source
    );
    const restored = acceptReviewerOpinion(reopened, source.userId, admin, now);
    assert.equal(restored.consensusStatus, 'resolved');
    assert.equal(getOpinionDisposition(restored, source), 'accepted');
    assert.deepEqual(restored.boxes, source.boxesSnapshot);
  });
}

test('withdrawing a resolution does not resurrect a previous adjudicator or count their vote', () => {
  const previous = acceptReviewerOpinion(
    base,
    a.userId,
    { ...admin, id: 'older' },
    '2026-12-14T00:00:00.000Z'
  );
  const current = acceptReviewerOpinion(previous, b.userId, admin, now);
  const reopened = rejectReviewerOpinion(
    current,
    b.userId,
    admin,
    '2026-12-16T00:00:00.000Z'
  );
  assert.equal(reopened.consensusStatus, 'conflict');
  assert.equal(reopened.finalReviewerId, null);
  assert.equal(getOpinionDisposition(reopened, a), 'pending');
  assert.equal(getOpinionDisposition(reopened, b), 'rejected');
});

test('refusal only changes status columns when withdrawing a previously accepted source', async () => {
  let stored = base;
  const writes = [];
  const summaryCalls = [];
  const { adjudicateFinding } = createSourceLoader({
    '@/server/persistence/storage': { hasDatabase: () => true },
    './persistence/findings.repository': {
      getStoredFinding: async () => stored,
      saveFindingState: async (...args) => {
        writes.push(args);
        return { ...stored, ...args[1] };
      },
    },
    './persistence/reviews.repository': {
      listFindingReviews: async () => stored.reviews,
    },
    '@/server/cases/persistence/case-summaries.repository': {
      recomputeCaseSummaryInDb: async (...args) => {
        summaryCalls.push(args);
        return { imageId: base.imageId };
      },
    },
  })('server/findings/adjudication.service.ts');
  const result = await adjudicateFinding(
    base.id,
    a.userId,
    admin,
    a.updatedAt,
    'reject'
  );
  assert.deepEqual(writes[0][1], {});
  assert.equal(writes[0][3].userId, admin.id);
  assert.equal(writes[0][3].adjudicationRejections[0].reviewerId, a.userId);
  assert.equal(summaryCalls[0][1], null);
  assert.equal(getOpinionDisposition(result.finding, a), 'rejected');

  stored = acceptReviewerOpinion(
    finding({ reviews: [a] }),
    a.userId,
    admin,
    now
  );
  const reopened = await adjudicateFinding(
    base.id,
    a.userId,
    admin,
    a.updatedAt,
    'reject'
  );
  assert.deepEqual(writes[1][1], {
    verificationStatus: 'pending',
    consensusStatus: 'partial',
    finalReviewerId: null,
  });
  assert.equal(writes[1][3].isFinalResolution, false);
  assert.equal(writes[1][3].sourceReviewUserId, null);
  assert.equal(getOpinionDisposition(reopened.finding, a), 'rejected');
  assert.deepEqual(reopened.finding.boxes, a.boxesSnapshot);
});

test('endpoint accepts an explicit reject action and rejects unrecognized actions or annotation payloads', async () => {
  const calls = [];
  const { POST } = createSourceLoader({
    '@/server/auth/auth.service': { getSessionUser: async () => admin },
    '@/server/findings/adjudication.service': {
      adjudicateFinding: async (...args) => {
        calls.push(args);
        return { finding: base };
      },
    },
    '@/server/cases/dataset-stats.cache': { invalidateDatasetStats() {} },
  })('app/api/findings/[id]/adjudicate/route.ts');
  for (const [action, extra, expected] of [
    ['reject', {}, 200],
    ['accept', {}, 200],
    ['invalid', {}, 400],
    ['reject', { boxes: [] }, 400],
    [
      'accept',
      { peers: [{ reviewerId: 'b', reviewUpdatedAt: now, boxes: [] }] },
      400,
    ],
    ['accept', { peers: [{ reviewerId: 'b', reviewUpdatedAt: now }] }, 200],
  ]) {
    const response = await POST(
      new Request('http://localhost/api/test', {
        method: 'POST',
        body: JSON.stringify({
          reviewerId: a.userId,
          reviewUpdatedAt: a.updatedAt,
          action,
          ...extra,
        }),
      }),
      { params: Promise.resolve({ id: base.id }) }
    );
    assert.equal(response.status, expected);
  }
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2][5], [{ reviewerId: 'b', reviewUpdatedAt: now }]);
  assert.equal(calls[0][4], 'reject');
});

test('joint decisions validate every snapshot and preserve both reviewers and their notes', () => {
  const first = { ...a, note: 'first' };
  const other = { ...b, boxesSnapshot: a.boxesSnapshot, note: 'second' };
  const grouped = finding({ reviews: [first, other, draft] });
  const peer = { reviewerId: other.userId, reviewUpdatedAt: other.updatedAt };
  for (const peers of [
    [],
    [peer, peer],
    [{ ...peer, reviewUpdatedAt: 'stale' }],
    [{ ...peer, reviewerId: draft.userId }],
  ]) {
    for (const decide of [acceptReviewerOpinion, rejectReviewerOpinion])
      assert.throws(
        () => decide(grouped, first.userId, admin, now, first.updatedAt, peers),
        { status: 409 }
      );
  }
  const accepted = acceptReviewerOpinion(
    grouped,
    first.userId,
    admin,
    now,
    first.updatedAt,
    [peer]
  );
  assert.equal(accepted.doctorNote, first.displayName + ': first\nB: second');
  const refused = rejectReviewerOpinion(
    accepted,
    other.userId,
    admin,
    now,
    other.updatedAt,
    [{ reviewerId: first.userId, reviewUpdatedAt: first.updatedAt }]
  );
  for (const review of [first, other]) {
    assert.equal(getOpinionDisposition(accepted, review), 'accepted');
    assert.equal(getOpinionDisposition(refused, review), 'rejected');
    assert.deepEqual(
      refused.reviews.find((r) => r.userId === review.userId),
      review
    );
  }
  assert.equal(refused.consensusStatus, 'agreed');
  assert.equal(getOpinionDisposition(refused, draft), 'pending');
});
