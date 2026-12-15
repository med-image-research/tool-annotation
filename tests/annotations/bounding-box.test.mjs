import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeBox,
  normalizeBoxScore,
} from '../../src/shared/bounding-box.mjs';
import { createSourceLoader } from '../helpers/load-source.mjs';
import { finding, reviewer } from '../fixtures/reviews.mjs';

const loadSource = createSourceLoader();
const { getDraggedBox } = loadSource('domain/annotations/canvas-drag.ts');
const { mapFindingEntity } = loadSource(
  'server/persistence/postgres/mappers.ts'
);
const { parseFindingPatch } = loadSource('domain/findings/finding-patch.ts');
const { isFindingRejectedByViewer } = loadSource(
  'domain/findings/consensus.ts'
);

test('shared normalization accepts supported formats and rejects unusable coordinates', () => {
  for (const raw of [
    [0.1, 0.2, 0.5, 0.6],
    { box: [0.1, 0.2, 0.5, 0.6] },
    { x: 0.1, y: 0.2, width: 0.4, height: 0.4 },
  ]) {
    assert.deepEqual(normalizeBox(raw), [0.1, 0.2, 0.5, 0.6]);
  }
  assert.deepEqual(normalizeBox([1.2, 1.2, -0.1, -0.1]), [0, 0, 1, 1]);
  for (const raw of [
    null,
    [],
    [0, 0, 0, 0],
    [0, NaN, 1, 1],
    [0, 0, 1, 1, 0.8, 5],
  ]) {
    assert.equal(normalizeBox(raw), null);
  }
  assert.equal(normalizeBoxScore({ confidence: 85 }), 0.85);
  assert.equal(normalizeBoxScore([0, 0, 1, 1, 0.9]), 0.9);
  assert.equal(normalizeBoxScore(Infinity), null);
});

test('manual drag geometry preserves size, clamps movement and resizes', () => {
  const initialBox = [0.1, 0.2, 0.5, 0.6];
  const move = { initialBox, startNx: 0.1, startNy: 0.2 };
  assert.deepEqual(
    getDraggedBox({ ...move, kind: 'move' }, { nx: 0.9, ny: 0.9 }),
    [0.6, 0.6, 1, 1]
  );
  assert.deepEqual(
    getDraggedBox(
      { initialBox, kind: 'resize', handle: 'se' },
      { nx: 0.8, ny: 0.9 }
    ),
    [0.1, 0.2, 0.8, 0.9]
  );
  assert.deepEqual(initialBox, [0.1, 0.2, 0.5, 0.6]);
});

test('filtering malformed stored boxes keeps confidence aligned to the original box index', () => {
  const mapped = mapFindingEntity({
    ...finding(),
    boxes: [
      [0, 0, 0, 0],
      [0.1, 0.2, 0.5, 0.6],
    ],
    boxScores: [0.1, 0.9],
    boxCount: 2,
    updatedAt: new Date(),
  });
  assert.deepEqual(mapped.boxScores, [0.9]);
  assert.equal(mapped.boxCount, 1);
});

test('patch validation rejects wrong field types and strips unrecognized fields', () => {
  for (const input of [
    null,
    [],
    { abnormalityTag: 1 },
    { isFinalResolution: 'false' },
    { boxScores: ['high'] },
    { boxes: [null] },
    { reviewDecision: 'other' },
  ]) {
    assert.ok('error' in parseFindingPatch(input));
  }
  const result = parseFindingPatch({
    doctorNote: '',
    boxes: [],
    boxScores: [],
    isFinalResolution: false,
    unknown: 'ignored',
  });
  assert.ok('patch' in result);
  assert.equal(result.patch.doctorNote, '');
  assert.equal(result.patch.isFinalResolution, false);
  assert.equal('unknown' in result.patch, false);
});

test('rejection visibility uses the current reviewer or a final adjudication', () => {
  const rejected = finding({
    reviews: [{ userId: 'other', decision: 'rejected', reviewerSlot: 2 }],
  });
  assert.equal(isFindingRejectedByViewer(rejected, reviewer), false);
  assert.equal(
    isFindingRejectedByViewer(rejected, { ...reviewer, id: 'other' }),
    true
  );
  assert.equal(isFindingRejectedByViewer(rejected, null), false);
  rejected.reviews.push({
    userId: 'final',
    decision: 'rejected',
    isFinalResolution: true,
  });
  assert.equal(
    isFindingRejectedByViewer(rejected, {
      ...reviewer,
      role: 'adjudicator',
      reviewerSlot: 3,
    }),
    true
  );
});
