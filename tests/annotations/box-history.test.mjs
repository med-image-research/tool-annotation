import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';

const { createBoxHistoryEntry } = createSourceLoader()(
  'domain/annotations/box-history.ts'
);

test('undo and redo snapshots preserve confidence when deleting and adopting AI boxes', () => {
  const first = [0.1, 0.1, 0.3, 0.3];
  const second = [0.6, 0.6, 0.9, 0.9];
  const previous = { boxes: [first, second], boxScores: [0.91, 0.72] };
  const next = { boxes: [second], boxScores: [0.72] };
  const entry = createBoxHistoryEntry('case-1', 'finding-1', previous, next);
  assert.deepEqual(entry.previous.boxScores, [0.91, 0.72]);
  assert.deepEqual(entry.next, next);
  previous.boxScores[0] = null;
  first[0] = 0;
  second[0] = 0;
  assert.equal(entry.previous.boxes[0][0], 0.1);
  assert.equal(entry.next.boxes[0][0], 0.6);
  assert.equal(entry.previous.boxScores[0], 0.91);
  const manual = createBoxHistoryEntry('case-1', 'finding-1', next, {
    boxes: [[0.2, 0.2, 0.4, 0.4]],
    boxScores: [],
  });
  assert.deepEqual(manual.next.boxScores, [null]);
});
