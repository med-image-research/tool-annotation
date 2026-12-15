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
const b = { ...a, userId: 'reviewer-b', displayName: 'B' };
const draft = { ...a, userId: 'reviewer-draft', decision: 'draft' };
const base = finding({
  reviews: [a, b, draft],
  consensusStatus: 'agreed',
  verificationStatus: 'verified',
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

test('refusal validates permission, completed state and snapshot version; accepted source requires a replacement', () => {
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
  assert.throws(() => rejectReviewerOpinion(accepted, a.userId, admin, now), {
    status: 409,
  });
  assert.equal(rejectReviewerOpinion(accepted, b.userId, admin, now), accepted);
});

test('refusal service persists only the adjudicator review and leaves canonical columns untouched', async () => {
  const writes = [];
  const summaryCalls = [];
  const { adjudicateFinding } = createSourceLoader({
    '@/server/persistence/storage': { hasDatabase: () => true },
    './persistence/findings.repository': {
      getStoredFinding: async () => base,
      saveFindingState: async (...args) => {
        writes.push(args);
        return base;
      },
    },
    './persistence/reviews.repository': {
      listFindingReviews: async () => base.reviews,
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
  assert.equal(calls.length, 2);
  assert.equal(calls[0][4], 'reject');
});
