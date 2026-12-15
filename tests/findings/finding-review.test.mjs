import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const loadSource = createSourceLoader();
const { resolveReviewDecisionForPatch } = loadSource(
  'domain/findings/finding-review.ts'
);
const { applyFindingPatch } = loadSource('domain/findings/finding-updates.ts');
const { FindingCard } = loadSource('components/findings/FindingCard.tsx');

test('clearing approved boxes reopens only findings that require a bounding box', () => {
  for (const status of [
    'abnormal',
    'suspicious',
    'normal',
    'uncertain',
    'other',
  ]) {
    const next = finding({ abnormalityStatus: status });
    const expected =
      status === 'abnormal' || status === 'suspicious' ? 'draft' : 'approved';
    assert.equal(
      resolveReviewDecisionForPatch(
        { boxes: [] },
        'approved',
        next,
        'approved'
      ),
      expected,
      status
    );
    assert.equal(
      resolveReviewDecisionForPatch(
        { doctorNote: 'edit' },
        'approved',
        next,
        'approved'
      ),
      'approved'
    );
  }
});

test('rejected box edits reopen a draft while explicit decisions take precedence', () => {
  const next = finding({ boxes: [[0.1, 0.1, 0.5, 0.5]] });
  assert.equal(
    resolveReviewDecisionForPatch(
      { boxes: next.boxes },
      'rejected',
      next,
      'rejected'
    ),
    'draft'
  );
  assert.equal(
    resolveReviewDecisionForPatch(
      { doctorNote: 'edit' },
      'rejected',
      next,
      'rejected'
    ),
    'rejected'
  );
  assert.equal(
    resolveReviewDecisionForPatch(
      { boxes: [], reviewDecision: 'rejected' },
      'approved',
      finding(),
      'approved'
    ),
    'rejected'
  );
  assert.equal(
    resolveReviewDecisionForPatch({}, undefined, next, undefined),
    undefined
  );
});

test('clearing an adjudicated abnormal finding also clears final resolution', () => {
  const adjudicator = {
    ...reviewer,
    id: 'adjudicator',
    role: 'adjudicator',
    reviewerSlot: 3,
  };
  const approved = applyFindingPatch(
    finding(),
    {
      boxes: [[0.1, 0.1, 0.5, 0.5]],
      reviewDecision: 'approved',
      isFinalResolution: true,
    },
    adjudicator,
    'now'
  );
  assert.equal(approved.consensusStatus, 'resolved');
  const cleared = applyFindingPatch(
    approved,
    { boxes: [] },
    adjudicator,
    'later'
  );
  assert.equal(cleared.reviews[0].decision, 'draft');
  assert.equal(cleared.reviews[0].isFinalResolution, false);
  assert.equal(cleared.finalReviewerId, null);
  assert.equal(cleared.verificationStatus, 'pending');
  assert.equal(approved.reviews[0].decision, 'approved');
});

test('reopening a rejected finding remains available when model inference is filtered out', () => {
  const rejected = applyFindingPatch(
    finding(),
    { reviewDecision: 'rejected' },
    reviewer,
    'now'
  );
  const noop = () => {};
  const props = {
    finding: rejected,
    currentUser: reviewer,
    isActive: true,
    noteExpanded: false,
    selectedBox: null,
    inferences: [
      { id: 1, findingId: rejected.id, modelName: 'model', predictedBoxes: [] },
    ],
    onSelect: noop,
    onSelectBox: noop,
    onStartDraw: noop,
    onDeleteBox: noop,
    onToggleInferenceVisibility: noop,
    onEditFindingText: noop,
    onDeleteFinding: noop,
    onReview: noop,
    onAdoptReview: noop,
    onToggleNote: noop,
    onUpdateNote: noop,
    onApplyInference: noop,
  };
  for (const modelFilter of ['both', 'off', 'different-model']) {
    const html = renderToStaticMarkup(
      createElement(FindingCard, { ...props, modelFilter })
    );
    const visibleText = html.replace(/<[^>]*>/g, '');
    assert.equal(
      (visibleText.match(/Mở lại để sửa/g) ?? []).length,
      1,
      modelFilter
    );
  }
  const html = renderToStaticMarkup(
    createElement(FindingCard, { ...props, onApplyInference: undefined })
  );
  const visibleText = html.replace(/<[^>]*>/g, '');
  assert.equal((visibleText.match(/Mở lại để sửa/g) ?? []).length, 1);
});
