import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer, xrayCase } from '../fixtures/reviews.mjs';

test('legacy DELETE records a private rejection instead of deleting a shared finding', async () => {
  const writes = [];
  const unchanged = finding();
  const { DELETE } = createSourceLoader({
    '@/server/auth/auth.service': { getSessionUser: async () => reviewer },
    '@/server/findings/findings.service': {
      updateFinding: async (...args) => {
        writes.push(args);
        return { finding: unchanged, caseSummary: null };
      },
    },
    '@/server/cases/dataset-stats.cache': { invalidateDatasetStats: () => {} },
  })('app/api/findings/[id]/route.ts');
  const response = await DELETE(
    new Request('http://localhost/api/findings/finding-1', {
      method: 'DELETE',
    }),
    { params: Promise.resolve({ id: unchanged.id }) }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(writes, [
    [unchanged.id, { reviewDecision: 'rejected' }, reviewer],
  ]);
  assert.equal((await response.json()).imageId, unchanged.imageId);
});

test('private rejection retains canonical annotations, other reviewers and AI predictions in local storage', async () => {
  const baseLoader = createSourceLoader();
  const { createReviewSnapshot } = baseLoader(
    'domain/findings/review-snapshots.ts'
  );
  const box = [0.1, 0.2, 0.5, 0.6];
  const now = '2026-12-15T08:00:00.000Z';
  const other = createReviewSnapshot(
    finding({ boxes: [box] }),
    { ...reviewer, id: 'other-doctor' },
    'approved',
    false,
    now
  );
  const final = {
    ...other,
    userId: 'adjudicator',
    userRole: 'adjudicator',
    isFinalResolution: true,
  };
  const canonical = finding({
    boxes: [box],
    boxScores: [0.91],
    boxCount: 1,
    consensusStatus: 'resolved',
    finalReviewerId: final.userId,
    doctorNote: 'Final note',
    reviews: [other, final],
  });
  const inferences = [
    {
      id: 1,
      findingId: canonical.id,
      predictedBoxes: [{ box, confidence: 0.91 }],
    },
  ];
  const store = {
    cases: [xrayCase([canonical], { inferences })],
    findings: [canonical],
  };
  const { updateLocalFinding } = createSourceLoader({
    '@/server/persistence/local/local-store.persistence': {
      mutateLocalStore: async (update) => update(store),
    },
  })('server/persistence/local/local-store.ts');
  const result = await updateLocalFinding(
    canonical.id,
    { reviewDecision: 'rejected' },
    undefined,
    now,
    reviewer
  );
  assert.equal(result.finding.reviews[0].decision, 'rejected');
  assert.equal(store.findings.length, 1);
  assert.deepEqual(store.findings[0].boxes, [box]);
  assert.deepEqual(store.findings[0].boxScores, [0.91]);
  assert.equal(store.findings[0].doctorNote, 'Final note');
  assert.equal(store.findings[0].consensusStatus, 'resolved');
  assert.equal(store.findings[0].finalReviewerId, final.userId);
  assert.equal(
    store.findings[0].reviews.find((r) => r.userId === other.userId),
    other
  );
  assert.equal(
    store.findings[0].reviews.find((r) => r.userId === final.userId),
    final
  );
  assert.deepEqual(store.cases[0].inferences, inferences);
});
