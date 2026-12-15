import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer, xrayCase } from '../fixtures/reviews.mjs';

const loadSource = createSourceLoader();
const { deriveCaseSummary, deriveDatasetStats, applyStatsDelta } = loadSource(
  'domain/cases/case-summary.ts'
);
const { applyFindingPatch, applyCaseVerification } = loadSource(
  'domain/findings/finding-updates.ts'
);
const { findFindingMissingBoxes } = loadSource('domain/findings/consensus.ts');

test('case consensus handles empty, progress, agreement, resolution and conflict', () => {
  const cases = [
    [[], 'pending'],
    [[finding()], 'pending'],
    [[finding({ consensusStatus: 'partial' })], 'in_progress'],
    [[finding({ verificationStatus: 'verified' })], 'agreed'],
    [
      [
        finding({ consensusStatus: 'agreed' }),
        finding({ consensusStatus: 'resolved' }),
      ],
      'agreed',
    ],
    [[finding({ consensusStatus: 'resolved' })], 'resolved'],
    [
      [
        finding({ consensusStatus: 'conflict' }),
        finding({ consensusStatus: 'resolved' }),
      ],
      'conflict',
    ],
  ];
  for (const [findings, expected] of cases) {
    assert.equal(
      deriveCaseSummary(xrayCase(findings)).consensusStatus,
      expected
    );
  }
});

test('statistics remain consistent after retagging, editing boxes and deleting findings', () => {
  const initial = deriveCaseSummary(
    xrayCase([
      finding(),
      finding({ id: 'normal', abnormalityStatus: 'normal' }),
      finding({
        id: 'suspicious',
        abnormalityStatus: 'suspicious',
        consensusStatus: 'conflict',
      }),
      finding({ id: 'uncertain', abnormalityStatus: 'uncertain' }),
    ])
  );
  const edited = deriveCaseSummary(
    xrayCase([
      finding({
        boxes: [[0.1, 0.1, 0.5, 0.5]],
        verificationStatus: 'verified',
      }),
      finding({
        id: 'normal',
        abnormalityStatus: 'abnormal',
        consensusStatus: 'resolved',
      }),
    ])
  );
  const other = deriveCaseSummary(xrayCase([finding()], { imageId: 'case-2' }));
  assert.equal(initial.manualFindings, 3);
  assert.deepEqual(
    applyStatsDelta(deriveDatasetStats([initial, other]), initial, edited),
    deriveDatasetStats([edited, other])
  );
  assert.deepEqual(
    applyStatsDelta(deriveDatasetStats([edited]), edited, initial),
    deriveDatasetStats([initial])
  );
});

test('editing rejected boxes reopens a draft and keeps reviewer snapshots isolated', () => {
  const rejected = applyFindingPatch(
    finding(),
    { reviewDecision: 'rejected' },
    reviewer,
    'now'
  );
  const edited = applyFindingPatch(
    rejected,
    { boxes: [[0, 0, 0.5, 0.5]] },
    reviewer,
    'later'
  );
  assert.equal(edited.reviews[0].decision, 'draft');
  assert.equal(edited.verificationStatus, 'pending');
  assert.deepEqual(edited.boxes, [[0, 0, 0.5, 0.5]]);
  assert.equal(rejected.reviews[0].decision, 'rejected');
  assert.deepEqual(rejected.boxes, []);
  assert.equal(
    applyCaseVerification(rejected, 'verified', reviewer, 'later').reviews[0]
      .decision,
    'rejected'
  );
});

test('bulk approval ignores normal, boxed and explicitly rejected findings', () => {
  const rejected = applyFindingPatch(
    finding(),
    { reviewDecision: 'rejected' },
    reviewer,
    'now'
  );
  const allowed = [
    rejected,
    finding({ abnormalityStatus: 'normal' }),
    finding({ boxes: [[0, 0, 1, 1]] }),
  ];
  assert.equal(findFindingMissingBoxes(allowed, reviewer), undefined);
  const missing = finding({ id: 'missing' });
  assert.equal(
    findFindingMissingBoxes([...allowed, missing], reviewer),
    missing
  );
});

test('removing all boxes from an approved abnormal finding reopens it as draft', () => {
  const boxed = applyFindingPatch(
    finding(),
    { boxes: [[0.1, 0.1, 0.5, 0.5]], reviewDecision: 'approved' },
    reviewer,
    'now'
  );
  assert.equal(boxed.verificationStatus, 'verified');
  const cleared = applyFindingPatch(boxed, { boxes: [] }, reviewer, 'later');
  assert.equal(cleared.reviews[0].decision, 'draft');
  assert.equal(cleared.verificationStatus, 'pending');
});
