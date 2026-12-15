import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { applyFindingPatch } = load('domain/findings/finding-updates.ts');
const { createCaseReviewSnapshot } = load(
  'domain/findings/review-snapshots.ts'
);
const { parseCaseVerification } = load('domain/cases/case-review.ts');

test('review patches normalize scores and keep exactly one score per box', () => {
  const boxes = [
    [0.1, 0.1, 0.4, 0.4],
    [0.5, 0.5, 0.9, 0.9],
  ];
  const previous = finding({ boxes, boxScores: [0.3, 0.4] });
  for (const [scores, expected] of [
    [[85], [0.85, null]],
    [
      [null, 0.6, 0.7],
      [null, 0.6],
    ],
  ]) {
    const updated = applyFindingPatch(
      previous,
      { boxes, boxScores: scores },
      reviewer,
      'now'
    );
    assert.deepEqual(updated.boxScores, expected);
    assert.equal(updated.boxCount, boxes.length);
    assert.deepEqual(previous.boxScores, [0.3, 0.4]);
  }
});

test('a reviewer cannot create final resolution by supplying an adjudication flag', () => {
  const updated = applyFindingPatch(
    finding(),
    {
      boxes: [[0.1, 0.1, 0.4, 0.4]],
      reviewDecision: 'approved',
      isFinalResolution: true,
    },
    reviewer,
    'now'
  );
  assert.equal(updated.reviews[0].decision, 'approved');
  assert.equal(updated.reviews[0].isFinalResolution, false);
  assert.equal(updated.consensusStatus, 'partial');
  assert.equal(updated.finalReviewerId, null);

  const draft = applyFindingPatch(
    finding(),
    { isFinalResolution: true },
    reviewer,
    'now'
  );
  assert.equal(draft.reviews[0].decision, 'draft');
});

test('case review snapshots retain the existing review ID and rejection, including edits', () => {
  const rejected = applyFindingPatch(
    finding(),
    { reviewDecision: 'rejected' },
    reviewer,
    'before'
  );
  const current = {
    ...rejected,
    findingText: 'Edited',
    doctorNote: 'Doctor note',
    reviews: [{ ...rejected.reviews[0], id: 17 }],
  };
  const snapshot = createCaseReviewSnapshot(
    current,
    'verified',
    reviewer,
    'now'
  );
  assert.equal(snapshot.id, 17);
  assert.equal(snapshot.decision, 'rejected');
  assert.equal(snapshot.findingTextSnapshot, 'Edited');
  assert.equal(snapshot.note, 'Doctor note');
  assert.equal(snapshot.updatedAt, 'now');
  assert.equal(snapshot.isFinalResolution, false);
  assert.equal(current.reviews[0].updatedAt, 'before');
});

test('case verification input rejects non-objects and unknown statuses', () => {
  for (const input of [
    null,
    undefined,
    [],
    'verified',
    {},
    { verificationStatus: false },
    { verificationStatus: 'approved' },
  ]) {
    assert.equal(typeof parseCaseVerification(input).error, 'string');
  }
  for (const verificationStatus of ['pending', 'verified']) {
    assert.deepEqual(
      parseCaseVerification({ verificationStatus, ignored: true }),
      { verificationStatus }
    );
  }
});
