import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInferenceRuns, prepareColabResults } from '../scripts/lib/colab-results.mjs';
import { replaceModelInferences } from '../scripts/lib/inference-import.repository.mjs';

const references = [
  { id: 'VX-1-RF1', image_id: 'VX-1', finding_text: 'Updated finding', original_finding_text: 'Original finding' },
  { id: 'VX-1-RF2', image_id: 'VX-1', finding_text: 'Other finding', original_finding_text: 'Other finding' },
  { id: 'VX-2-RF1', image_id: 'VX-2', finding_text: 'Original finding', original_finding_text: 'Original finding' },
];

test('import resolves legacy IDs and remaps outdated labels using text in the same image', () => {
  const { rows, stats } = prepareColabResults([
    { imageId: 'VX-1', findingId: 'VX-1-F001', findingVi: ' original   finding ', modelName: 'first' },
    { image_id: 'VX-1', finding_id: 'VX-1-RF1', finding_vi: 'Other finding', model_name: 'second' },
  ], references, 'batch');
  assert.deepEqual(rows.map((row) => row.finding_id), ['VX-1-RF1', 'VX-1-RF2']);
  assert.equal(stats.matchedByIdAndText, 1);
  assert.equal(stats.remappedByText, 1);
});

test('import cannot link a finding ID belonging to a different image', () => {
  const { rows, stats } = prepareColabResults([
    { imageId: 'VX-2', findingId: 'VX-1-RF1' },
    { imageId: 'VX-2', findingId: 'VX-1-RF1', findingVi: 'Original finding' },
  ], references, 'batch');
  assert.equal(stats.unmatchedSkipped, 1);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].finding_id, 'VX-2-RF1');
});

test('import deduplicates rows, drops invalid boxes and preserves normalized confidence', () => {
  const input = { imageId: 'VX-1', findingId: 'VX-1-RF1', boxes: [[0, 0, 0, 0]] };
  const { rows, stats } = prepareColabResults([
    input,
    { ...input, boxes: [null, { x: 0.1, y: 0.2, width: 0.4, height: 0.4, confidence: 85 }] },
  ], references, 'batch');
  assert.equal(rows.length, 1);
  assert.equal(stats.duplicateInFile, 1);
  assert.deepEqual(rows[0].predicted_boxes, [
    { box: [0.1, 0.2, 0.5, 0.6], confidence: 0.85, label: undefined },
  ]);
  assert.throws(() => prepareColabResults([null], references, 'batch'), /must be an object/);
});

test('run metadata accepts BOM and snake case and deduplicates repeated run IDs', () => {
  const lines = '\uFEFF' + [
    { run_id: 'run-1', model_name: 'old' },
    { runId: 'run-1', modelName: 'new', config: { environment: { gpu: 'test' } } },
  ].map(JSON.stringify).join('\n');
  const runs = parseInferenceRuns(lines);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].model_name, 'new');
  assert.deepEqual(runs[0].environment, { gpu: 'test' });
  assert.throws(() => parseInferenceRuns('null'), /must be an object/);
});

test('replacement passes delete and all insert chunks to one transaction', async () => {
  const standalone = [];
  let transaction;
  const sql = (strings, ...values) => {
    const query = { text: strings.join('?'), values };
    return {
      ...query,
      then(resolve) {
        standalone.push(query);
        resolve([{ run_id: 'known' }]);
      },
    };
  };
  sql.transaction = async (queries) => { transaction = queries; };
  const rows = Array.from({ length: 1001 }, (_, index) => ({ id: index, run_id: index === 0 ? 'known' : 'missing' }));
  await replaceModelInferences(sql, rows, [{ run_batch_id: 'batch', model_name: 'model' }]);
  assert.equal(standalone.length, 1);
  assert.match(standalone[0].text, /SELECT run_id/);
  assert.equal(transaction.length, 3);
  assert.match(transaction[0].text, /DELETE FROM model_inferences/);
  assert.equal(JSON.parse(transaction[1].values[0])[0].run_id, 'known');
  assert.equal(JSON.parse(transaction[1].values[0])[1].run_id, null);
  assert.equal(rows[1].run_id, 'missing');

  sql.transaction = async () => { throw new Error('insert failed'); };
  await assert.rejects(replaceModelInferences(sql, rows, []), /insert failed/);
});
