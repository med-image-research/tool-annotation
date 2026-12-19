import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { QueryClient } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer, xrayCase } from '../fixtures/reviews.mjs';

const load = createSourceLoader();
const { createReviewSnapshot } = load('domain/findings/review-snapshots.ts');
const { evaluateFindingConsensus, getFinalReview } = load(
  'domain/findings/consensus.ts'
);
const { acceptReviewerOpinion, isAcceptedOpinion } = load(
  'domain/findings/adjudication.ts'
);
const { compareOpinions, reviewDifferences } = load(
  'domain/findings/review-comparison.ts'
);
const { AdjudicationPanel } = load('components/findings/AdjudicationPanel.tsx');
const admin = {
  ...reviewer,
  id: 'admin',
  role: 'adjudicator',
  reviewerSlot: null,
};
const boxA = [0.1, 0.2, 0.4, 0.5];
const boxB = [0.6, 0.3, 0.8, 0.7];
const now = '2026-12-15T09:00:00.000Z';

function opinion(id, decision = 'approved', overrides = {}) {
  return createReviewSnapshot(
    finding({ boxes: [boxA], ...overrides }),
    {
      ...reviewer,
      id,
      displayName: id,
      reviewerSlot: null,
    },
    decision,
    false,
    now
  );
}

const scenarios = [
  {
    name: 'two matching approved snapshots',
    a: opinion('A'),
    b: opinion('B'),
    consensus: 'agreed',
  },
  {
    name: 'same decision with different coordinates',
    a: opinion('A'),
    b: opinion('B', 'approved', { boxes: [boxB] }),
    consensus: 'conflict',
  },
  {
    name: 'same decision with different numbers of boxes',
    a: opinion('A'),
    b: opinion('B', 'approved', { boxes: [boxA, boxB] }),
    consensus: 'conflict',
  },
  {
    name: 'same decision with different finding text',
    a: opinion('A'),
    b: opinion('B', 'approved', { findingText: 'Different description' }),
    consensus: 'conflict',
  },
  {
    name: 'same decision with different abnormality tags',
    a: opinion('A'),
    b: opinion('B', 'approved', { abnormalityTag: 'NGHI NGỜ' }),
    consensus: 'conflict',
  },
  {
    name: 'one approves and one rejects',
    a: opinion('A'),
    b: opinion('B', 'rejected'),
    consensus: 'conflict',
  },
  {
    name: 'two matching rejected snapshots',
    a: opinion('A', 'rejected', { boxes: [] }),
    b: opinion('B', 'rejected', { boxes: [] }),
    consensus: 'agreed',
  },
  {
    name: 'one committed opinion and one draft',
    a: opinion('A'),
    b: opinion('B', 'draft'),
    consensus: 'partial',
  },
];

for (const scenario of scenarios) {
  test(`${scenario.name}: admin can accept one completed source and preserve both reviewers`, () => {
    const reviews = [scenario.a, scenario.b];
    const original = finding({ reviews, ...evaluateFindingConsensus(reviews) });
    assert.equal(original.consensusStatus, scenario.consensus);
    for (const source of reviews.filter(
      (review) => review.decision !== 'draft'
    )) {
      const accepted = acceptReviewerOpinion(
        original,
        source.userId,
        admin,
        now,
        source.updatedAt
      );
      assert.equal(accepted.consensusStatus, 'resolved');
      assert.equal(
        getFinalReview(accepted.reviews).sourceReviewUserId,
        source.userId
      );
      assert.deepEqual(accepted.boxes, source.boxesSnapshot);
      assert.equal(accepted.findingText, source.findingTextSnapshot);
      assert.equal(
        accepted.reviews.filter((review) => review.isFinalResolution).length,
        1
      );
      assert.deepEqual(
        accepted.reviews.filter((review) => !review.isFinalResolution),
        reviews
      );
    }
  });
}

test('accepting B after A replaces the accepted source for this finding only', () => {
  const reviews = [
    opinion('A'),
    opinion('B', 'approved', { boxes: [boxA, boxB] }),
  ];
  const original = finding({ reviews, ...evaluateFindingConsensus(reviews) });
  const otherReviews = [{ ...opinion('other'), findingId: 'finding-2' }];
  const otherFinding = finding({
    id: 'finding-2',
    reviews: otherReviews,
    boxes: [boxB],
    ...evaluateFindingConsensus(otherReviews),
  });
  const { syncFindingMutationResult } = load('hooks/queries/finding-cache.ts');
  const { workstationKeys } = load('hooks/queries/query-keys.ts');
  const { deriveCaseSummary } = load('domain/cases/case-summary.ts');
  const client = new QueryClient();
  const key = workstationKeys.caseDetail(original.imageId);
  const caseData = xrayCase([original, otherFinding]);
  client.setQueryData(key, caseData);
  try {
    const selectedA = acceptReviewerOpinion(original, 'A', admin, now);
    syncFindingMutationResult(client, original.imageId, {
      finding: selectedA,
      caseSummary: deriveCaseSummary({
        ...caseData,
        findings: [selectedA, otherFinding],
      }),
    });
    const selectedB = acceptReviewerOpinion(
      client.getQueryData(key).findings[0],
      'B',
      admin,
      '2026-12-15T09:00:01.000Z'
    );
    syncFindingMutationResult(client, original.imageId, {
      finding: selectedB,
      caseSummary: deriveCaseSummary({
        ...caseData,
        findings: [selectedB, otherFinding],
      }),
    });
    const updatedCase = client.getQueryData(key);
    assert.equal(
      updatedCase.findings[0].reviews.filter(
        (review) => review.isFinalResolution
      ).length,
      1
    );
    const final = getFinalReview(updatedCase.findings[0].reviews);
    assert.equal(isAcceptedOpinion(reviews[0], final), false);
    assert.equal(isAcceptedOpinion(reviews[1], final), true);
    assert.deepEqual(updatedCase.findings[0].boxes, [boxA, boxB]);
    assert.deepEqual(updatedCase.findings[1], otherFinding);
    assert.equal(updatedCase.findings[1].consensusStatus, 'partial');
  } finally {
    client.clear();
  }
});

test('identical reviewer annotations share a single accepted card with both names', () => {
  const a = opinion('Reviewer A');
  const b = opinion('Reviewer B');
  const original = finding({
    reviews: [a, b],
    ...evaluateFindingConsensus([a, b]),
  });
  const first = acceptReviewerOpinion(original, a.userId, admin, now);
  const second = acceptReviewerOpinion(
    first,
    b.userId,
    admin,
    '2026-12-15T09:00:01.000Z'
  );
  for (const [current, selected] of [
    [first, a],
    [second, b],
  ]) {
    const markup = renderToStaticMarkup(
      React.createElement(AdjudicationPanel, {
        width: 400,
        findings: [current],
        activeFindingId: current.id,
        previewUserId: selected.userId,
        comparison: compareOpinions([a, b]),
        saving: false,
        error: null,
        onSelectFinding() {},
        onPreview() {},
        onDecision() {},
      })
    );
    assert.equal(
      (markup.match(/data-adjudication="accepted"/g) ?? []).length,
      1
    );
    assert.equal(
      (markup.match(/data-adjudication="rejected"/g) ?? []).length,
      0
    );
    assert.doesNotMatch(markup, /Đang xem khung|Xem annotation/);
    assert.match(markup, /Đánh giá của Reviewer A, Reviewer B/);
    assert.match(markup, /2 bác sĩ cùng ý kiến/);
    assert.match(markup, /Chấp nhận chung/);
  }
});

test('comparison identifies the reason, ignores draw order, and does not group drafts', () => {
  const a = opinion('A', 'approved', {
    findingText: 'Mờ bên phải',
    boxes: [boxA, boxB],
  });
  const b = opinion('B', 'approved', {
    findingText: ' Mờ  bên phải ',
    boxes: [boxB, boxA],
  });
  assert.equal(evaluateFindingConsensus([a, b]).consensusStatus, 'agreed');
  const { groups, completed, differences } = compareOpinions([
    a,
    b,
    { ...b, decision: 'draft' },
  ]);
  assert.equal(completed, 2);
  assert.equal(groups.length, 2);
  assert.deepEqual(differences, []);
  assert.deepEqual(
    reviewDifferences(a, { ...b, boxesSnapshot: [boxA, boxA] }),
    ['geometry']
  );
  assert.deepEqual(
    reviewDifferences(a, {
      ...b,
      decision: 'rejected',
      boxesSnapshot: [],
      findingTextSnapshot: 'Mờ bên trái',
      abnormalityTagSnapshot: 'NGHI NGỜ',
    }),
    ['decision', 'label', 'text', 'count']
  );
  assert.equal(
    compareOpinions([opinion('A'), opinion('B', 'approved', { boxes: [boxB] })])
      .overlap,
    0
  );
});

test('near-duplicate regions match one-to-one regardless of drawing order', () => {
  const shifted = (x) => [x, 0.2, 0.4, 0.5];
  const a = opinion('A', 'approved', {
    boxes: [shifted(0.1), shifted(0.1003)],
  });
  const b = opinion('B', 'approved', {
    boxes: [shifted(0.10015), shifted(0.09985)],
  });
  for (const boxesSnapshot of [
    b.boxesSnapshot,
    [...b.boxesSnapshot].reverse(),
  ]) {
    assert.deepEqual(reviewDifferences(a, { ...b, boxesSnapshot }), []);
  }
  assert.deepEqual(
    reviewDifferences(a, {
      ...b,
      boxesSnapshot: [shifted(0.09985), shifted(0.09985)],
    }),
    ['geometry']
  );
});

test('promoting a reviewer does not turn an old opinion into a final decision', () => {
  const promoted = { ...opinion('A'), userRole: 'admin' };
  assert.equal(getFinalReview([promoted]), undefined);
  assert.equal(
    evaluateFindingConsensus([promoted, opinion('B')]).consensusStatus,
    'partial'
  );
});

test('normal reviews do not display a box count or compare stale coordinates', () => {
  const a = opinion('A', 'approved', {
    abnormalityTag: 'BÌNH THƯỜNG',
    boxes: [],
  });
  const b = { ...a, userId: 'B', displayName: 'B', boxesSnapshot: [boxB] };
  const current = finding({
    reviews: [a, b],
    abnormalityStatus: 'normal',
    ...evaluateFindingConsensus([a, b]),
  });
  const markup = renderToStaticMarkup(
    React.createElement(AdjudicationPanel, {
      width: 395,
      findings: [current],
      activeFindingId: current.id,
      previewUserId: a.userId,
      comparison: compareOpinions([a, b]),
    })
  );
  assert.match(markup, /2 bác sĩ cùng ý kiến/);
  assert.doesNotMatch(markup, /bbox|\d+ khung|IoU/i);
});
