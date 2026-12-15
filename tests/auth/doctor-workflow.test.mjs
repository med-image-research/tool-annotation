import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding } from '../fixtures/reviews.mjs';
const load = createSourceLoader();
const { normalizeDoctorName, doctorIdentityKey } = load(
  'domain/auth/doctor-identity.ts'
);
const { getFindingOverlays, getInferenceOverlays } = load(
  'domain/inferences/overlay-visibility.ts'
);
const { evaluateFindingConsensus, projectFindingForViewer } = load(
  'domain/findings/consensus.ts'
);

test('doctor names normalize Unicode and whitespace, retaining Vietnamese accents', () => {
  assert.equal(normalizeDoctorName('  BS.  Minh\tAnh '), 'BS. Minh Anh');
  assert.equal(normalizeDoctorName('Nguyễn'), 'Nguyễn');
  assert.equal(doctorIdentityKey('Minh Anh'), doctorIdentityKey('MINH ANH'));
  assert.notEqual(doctorIdentityKey('An'), doctorIdentityKey('Ân'));
  for (const value of ['', '  ', 42, null, {}, 'a'.repeat(81), 'A\u200bB'])
    assert.equal(normalizeDoctorName(value), null);
});

test('finding selection hides every other doctor box and models are opt-in', () => {
  const findings = [finding({ id: 'one' }), finding({ id: 'two' })];
  const inferences = [
    { id: 1, findingId: 'one', modelName: 'CURE', predictedBoxes: [{}] },
    { id: 2, findingId: 'two', modelName: 'CURE', predictedBoxes: [{}] },
    { id: 3, findingId: 'one', modelName: 'RadVLM', predictedBoxes: [{}] },
    { id: 4, findingId: null, modelName: 'CURE', predictedBoxes: [{}] },
  ];
  assert.deepEqual(
    getFindingOverlays(findings, 'one', true).map((f) => f.id),
    ['one']
  );
  assert.deepEqual(getFindingOverlays(findings, 'two', false), []);
  assert.deepEqual(
    getInferenceOverlays(inferences, 'one', new Set(), true, false),
    []
  );
  assert.deepEqual(
    getInferenceOverlays(inferences, 'one', new Set(['CURE']), true, false).map(
      (i) => i.id
    ),
    [1]
  );
  assert.deepEqual(
    getInferenceOverlays(
      inferences,
      'two',
      new Set(['CURE', 'RadVLM']),
      true,
      false
    ).map((i) => i.id),
    [2]
  );
  assert.deepEqual(
    getInferenceOverlays(inferences, 'one', new Set(['CURE']), true, true),
    []
  );
  assert.deepEqual(
    getInferenceOverlays(inferences, 'one', new Set(['CURE']), false, false),
    []
  );
});

test('named doctors without fixed slots participate independently in consensus', () => {
  const review = {
    userId: 'a',
    reviewerSlot: null,
    decision: 'approved',
    findingTextSnapshot: 'Finding',
    abnormalityTagSnapshot: 'BẤT THƯỜNG',
    boxesSnapshot: [[0, 0, 1, 1]],
    isFinalResolution: false,
  };
  assert.equal(evaluateFindingConsensus([review]).consensusStatus, 'partial');
  assert.equal(
    evaluateFindingConsensus([review, { ...review, userId: 'b' }])
      .consensusStatus,
    'agreed'
  );
  assert.equal(
    evaluateFindingConsensus([
      review,
      { ...review, userId: 'b', decision: 'rejected' },
    ]).consensusStatus,
    'conflict'
  );
  assert.equal(
    evaluateFindingConsensus([
      review,
      { ...review, userId: 'b' },
      { ...review, userId: 'c', decision: 'rejected' },
    ]).consensusStatus,
    'conflict'
  );
  const projected = projectFindingForViewer(finding({ reviews: [review] }), {
    id: 'b',
    role: 'reviewer',
    reviewerSlot: null,
  });
  assert.deepEqual(projected.boxes, []);
  assert.deepEqual(projected.reviews, []);
});
