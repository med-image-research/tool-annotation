import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer, xrayCase } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { applyFindingPatch, applyCaseVerification } = load(
  'domain/findings/finding-updates.ts'
);
const { deriveViewerCaseSummary } = load('domain/cases/viewer-summary.ts');
const box = [0.1, 0.1, 0.4, 0.4];

test('one or several boxes remain drafts until the doctor explicitly finishes', () => {
  let f = finding();
  for (const boxes of [[box], [box, [0.5, 0.5, 0.8, 0.8]]]) {
    f = applyFindingPatch(f, { boxes }, reviewer, 'now');
    const summary = deriveViewerCaseSummary(xrayCase([f]), reviewer);
    assert.equal(summary.totalBboxes, boxes.length);
    assert.equal(summary.verifiedFindings, 0);
    assert.equal(summary.reviewedFindings, 0);
    assert.equal(summary.draftFindings, 1);
    assert.equal(summary.consensusStatus, 'in_progress');
  }
  f = applyCaseVerification(f, 'verified', reviewer, 'finished');
  assert.equal(
    deriveViewerCaseSummary(xrayCase([f]), reviewer).consensusStatus,
    'resolved'
  );
  f = applyFindingPatch(f, { boxes: [box] }, reviewer, 'edit');
  assert.equal(f.reviews[0].decision, 'draft');
  assert.equal(
    deriveViewerCaseSummary(xrayCase([f]), reviewer).consensusStatus,
    'in_progress'
  );
});

test('each doctor has independent totals and explicit rejections count as completed work', () => {
  const accepted = applyCaseVerification(
    applyFindingPatch(finding(), { boxes: [box] }, reviewer, 'now'),
    'verified',
    reviewer,
    'now'
  );
  const rejected = applyFindingPatch(
    finding({ id: 'second' }),
    { reviewDecision: 'rejected' },
    reviewer,
    'now'
  );
  const c = xrayCase([accepted, rejected]);
  const own = deriveViewerCaseSummary(c, reviewer);
  assert.equal(own.reviewedFindings, 2);
  assert.equal(own.verifiedFindings, 1);
  assert.equal(own.totalBboxes, 1);
  assert.equal(own.manualFindings, 0);
  assert.equal(own.consensusStatus, 'resolved');
  const other = deriveViewerCaseSummary(c, { ...reviewer, id: 'another' });
  assert.equal(other.reviewedFindings, 0);
  assert.equal(other.totalBboxes, 0);
  assert.equal(other.consensusStatus, 'pending');
});

test('editing approved text or label returns to draft; adding a note preserves the decision', () => {
  const approved = applyCaseVerification(
    applyFindingPatch(finding(), { boxes: [box] }, reviewer, 'now'),
    'verified',
    reviewer,
    'now'
  );
  for (const patch of [
    { findingText: 'Changed finding' },
    { abnormalityTag: 'BÌNH THƯỜNG' },
  ]) {
    assert.equal(
      applyFindingPatch(approved, patch, reviewer, 'later').reviews[0].decision,
      'draft'
    );
  }
  assert.equal(
    applyFindingPatch(
      approved,
      { doctorNote: 'More details' },
      reviewer,
      'later'
    ).reviews[0].decision,
    'approved'
  );
});
