import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { createReviewSnapshot } = load('domain/findings/review-snapshots.ts');
const { selectReviewerOpinion, previewReviewerAnnotations } = load(
  'domain/findings/adjudication-preview.ts'
);
const now = '2026-12-15T04:00:00.000Z';
const opinion = (userId, decision = 'approved') =>
  createReviewSnapshot(
    finding({ boxes: [[0.1, 0.2, 0.3, 0.4]], doctorNote: userId }),
    { ...reviewer, id: userId },
    decision,
    false,
    now
  );

test('preview honors the current finding selection and otherwise prefers the accepted author', () => {
  const a = opinion('a');
  const b = opinion('b');
  const draft = opinion('draft', 'draft');
  const final = {
    ...opinion('admin'),
    isFinalResolution: true,
    sourceReviewUserId: 'b',
  };
  const f = finding({ reviews: [draft, a, b, final] });
  assert.equal(selectReviewerOpinion(f).userId, 'b');
  assert.equal(
    selectReviewerOpinion(f, { findingId: f.id, userId: 'draft' }).userId,
    'draft'
  );
  assert.equal(
    selectReviewerOpinion(f, { findingId: 'another-finding', userId: 'a' })
      .userId,
    'b'
  );
  assert.equal(
    selectReviewerOpinion(finding({ reviews: [draft, a] })).userId,
    'a'
  );
  assert.equal(selectReviewerOpinion(finding()), undefined);
});

test('preview never combines reviewers or leaks annotations from another finding', () => {
  const source = finding({ reviews: [opinion('a'), opinion('b')] });
  const other = finding({
    id: 'finding-2',
    boxes: [[0, 0, 1, 1]],
    reviews: [{ ...opinion('a'), findingId: 'finding-2' }],
  });
  const result = previewReviewerAnnotations([source, other], source.id, 'b');
  assert.deepEqual(result[0].boxes, source.reviews[1].boxesSnapshot);
  assert.equal(result[0].doctorNote, 'b');
  assert.deepEqual(
    result[0].reviews.map((review) => review.userId),
    ['b']
  );
  assert.deepEqual(result[1].boxes, []);
  assert.deepEqual(result[1].reviews, []);
  assert.deepEqual(other.boxes, [[0, 0, 1, 1]]);
});
