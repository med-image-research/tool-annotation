import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const box = [0.1, 0.1, 0.5, 0.5];
const caseSummary = { imageId: 'case-1', verifiedFindings: 0 };

function workflowFixture(findings = [finding()]) {
  const writes = [];
  const load = createSourceLoader({
    '@/server/persistence/storage': { hasDatabase: () => true },
    '@/server/findings/persistence/reviews.repository': {
      listFindingReviews: async () =>
        findings.flatMap((item) => item.reviews ?? []),
    },
    './persistence/reviews.repository': {
      listFindingReviews: async () => findings[0]?.reviews ?? [],
    },
    '@/server/cases/persistence/case-summaries.repository': {
      recomputeCaseSummaryInDb: async () => caseSummary,
    },
    './persistence/findings.repository': {
      getStoredFinding: async (id) =>
        findings.find((item) => item.id === id) ?? null,
      saveFindingState: async (id, changes, date, review) => {
        writes.push({ id, changes, review });
        return {
          ...findings.find((item) => item.id === id),
          ...changes,
          updatedAt: date.toISOString(),
        };
      },
    },
    '@/server/findings/persistence/findings.repository': {
      listStoredCaseFindings: async () => findings,
      saveCaseReviewState: async (...args) => {
        writes.push(args);
      },
      setStoredCaseVerification: async () => {
        throw new Error('Unexpected canonical write');
      },
    },
  });
  return { load, writes };
}

test('reviewer save writes a private draft and does not overwrite canonical boxes', async () => {
  const { load, writes } = workflowFixture();
  const { updateFinding } = load('server/findings/findings.service.ts');
  const result = await updateFinding(
    'finding-1',
    {
      boxes: [box],
      doctorNote: 'First line\nSecond line',
      isFinalResolution: true,
    },
    reviewer
  );
  assert.equal(writes.length, 1);
  assert.equal(writes[0].review.userId, reviewer.id);
  assert.equal(writes[0].review.isFinalResolution, false);
  assert.equal(writes[0].changes.boxes, undefined);
  assert.deepEqual(result.finding.boxes, [box]);
  assert.equal(result.finding.doctorNote, 'First line\nSecond line');
  assert.equal(result.caseSummary, caseSummary);
});

test('case approval validates every private finding before attempting a write', async () => {
  const { load, writes } = workflowFixture();
  const { verifyCaseFindings } = load(
    'server/cases/case-verification.service.ts'
  );
  await assert.rejects(
    verifyCaseFindings('case-1', 'verified', reviewer),
    (error) => error.findingId === 'finding-1'
  );
  assert.equal(writes.length, 0);
});

test('case approval saves all doctor snapshots together and returns the doctor projection', async () => {
  const base = finding();
  const { createReviewSnapshot } = createSourceLoader()(
    'domain/findings/review-snapshots.ts'
  );
  const ownReview = createReviewSnapshot(
    { ...base, boxes: [box], doctorNote: 'Own note' },
    reviewer,
    'draft',
    false,
    base.updatedAt
  );
  const { load, writes } = workflowFixture([
    { ...base, reviews: [ownReview] },
    finding({
      id: 'finding-2',
      abnormalityTag: 'BÌNH THƯỜNG',
      abnormalityStatus: 'normal',
    }),
  ]);
  const { verifyCaseFindings } = load(
    'server/cases/case-verification.service.ts'
  );
  const result = await verifyCaseFindings('case-1', 'verified', reviewer);
  assert.equal(writes.length, 1);
  const [reviews, consensus] = writes[0];
  assert.equal(reviews.length, 2);
  assert.equal(consensus.length, 2);
  assert.ok(
    reviews.every(
      (item) => item.decision === 'approved' && item.userId === reviewer.id
    )
  );
  assert.deepEqual(result.findings[0].boxes, [box]);
  assert.equal(result.findings[0].doctorNote, 'Own note');
  assert.equal(result.caseSummary, caseSummary);
});
