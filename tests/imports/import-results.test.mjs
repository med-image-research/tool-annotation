import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {
  parseInferenceRuns,
  prepareInferenceResults,
} from '../../scripts/lib/inference-results.mjs';
import {
  cleanupStaleInferences,
  replaceModelInferences,
} from '../../scripts/lib/inference-import.repository.mjs';
import {
  MODEL_SOURCES,
  prepareModelSource,
  selectModelSources,
} from '../../scripts/lib/inference-sources.mjs';

const references = [
  {
    id: 'VX-1-RF1',
    image_id: 'VX-1',
    finding_text: 'Updated finding',
    original_finding_text: 'Original finding',
    abnormality_status: 'abnormal',
  },
  {
    id: 'VX-1-RF2',
    image_id: 'VX-1',
    finding_text: 'Other finding',
    original_finding_text: 'Other finding',
    abnormality_status: 'abnormal',
  },
  {
    id: 'VX-2-RF1',
    image_id: 'VX-2',
    finding_text: 'Original finding',
    original_finding_text: 'Original finding',
    abnormality_status: 'abnormal',
  },
];

test('import resolves legacy IDs and remaps outdated labels using unambiguous text in the same image', () => {
  const { rows, stats } = prepareInferenceResults(
    [
      {
        imageId: 'VX-1',
        findingId: 'VX-1-F001',
        findingVi: ' original   finding ',
        modelName: 'first',
      },
      {
        image_id: 'VX-1',
        finding_id: 'VX-1-RF1',
        finding_vi: 'Other finding',
        model_name: 'second',
      },
    ],
    references,
    'batch'
  );
  assert.deepEqual(
    rows.map((row) => row.finding_id),
    ['VX-1-RF1', 'VX-1-RF2']
  );
  assert.equal(stats.matchedByIdAndText, 1);
  assert.equal(stats.remappedByText, 1);

  // Ambiguous duplicate finding text in the same image must not guess.
  const ambiguousRefs = [
    ...references,
    {
      id: 'VX-1-RF3',
      image_id: 'VX-1',
      finding_text: 'Duplicate text',
      original_finding_text: 'Duplicate text',
      abnormality_status: 'abnormal',
    },
    {
      id: 'VX-1-RF4',
      image_id: 'VX-1',
      finding_text: 'Duplicate text',
      original_finding_text: 'Duplicate text',
      abnormality_status: 'abnormal',
    },
  ];
  const ambiguous = prepareInferenceResults(
    [
      {
        imageId: 'VX-1',
        findingId: 'VX-1-F999',
        findingVi: 'Duplicate text',
        modelName: 'CURE',
      },
    ],
    ambiguousRefs,
    'batch'
  );
  assert.equal(ambiguous.rows.length, 0);
  assert.equal(ambiguous.stats.unmatchedSkipped, 1);
});

test('import rejects cross-image IDs, normal findings, and missing model names', () => {
  const refsWithNormal = [
    ...references,
    {
      id: 'VX-2-RF2',
      image_id: 'VX-2',
      finding_text: 'Normal finding',
      original_finding_text: 'Normal finding',
      abnormality_status: 'normal',
    },
  ];
  const { rows, stats } = prepareInferenceResults(
    [
      { imageId: 'VX-2', findingId: 'VX-1-RF1', modelName: 'CURE' },
      {
        imageId: 'VX-2',
        findingId: 'VX-1-RF1',
        findingVi: 'Original finding',
        modelName: 'CURE',
      },
      { imageId: 'VX-2', findingId: 'VX-2-RF2', modelName: 'CURE' },
    ],
    refsWithNormal,
    'batch'
  );
  assert.equal(stats.unmatchedSkipped, 2);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].finding_id, 'VX-2-RF1');

  assert.throws(
    () =>
      prepareInferenceResults(
        [{ imageId: 'VX-1', findingId: 'VX-1-RF1' }],
        references
      ),
    /requires a modelName/
  );
});

test('import deduplicates rows across batches, deduplicates repeated boxes in a row, and drops invalid boxes', () => {
  const { rows, stats } = prepareInferenceResults(
    [
      {
        imageId: 'VX-1',
        findingId: 'VX-1-RF1',
        modelName: 'CURE',
        runBatchId: 'old-batch',
        boxes: [[0, 0, 0, 0]],
      },
      {
        imageId: 'VX-1',
        findingId: 'VX-1-RF1',
        modelName: 'CURE',
        runBatchId: 'new-batch',
        boxes: [
          null,
          { x: 0.1, y: 0.2, width: 0.4, height: 0.4, confidence: 85 },
          { x: 0.1, y: 0.2, width: 0.4, height: 0.4, confidence: 99.99 },
        ],
      },
    ],
    references,
    'batch'
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].run_batch_id, 'new-batch');
  assert.equal(stats.duplicateInFile, 1);
  assert.equal(stats.duplicateBoxesInRow, 1);
  // Keeps the first occurrence's genuine confidence instead of repetition-loop score.
  assert.deepEqual(rows[0].predicted_boxes, [
    { box: [0.1, 0.2, 0.5, 0.6], confidence: 0.85, label: undefined },
  ]);
  assert.throws(
    () => prepareInferenceResults([null], references, 'batch'),
    /must be an object/
  );
});

test('run metadata accepts BOM and snake case and deduplicates repeated run IDs', () => {
  const lines =
    '\uFEFF' +
    [
      { run_id: 'run-1', model_name: 'old' },
      {
        runId: 'run-1',
        modelName: 'new',
        config: { environment: { gpu: 'test' } },
      },
    ]
      .map(JSON.stringify)
      .join('\n');
  const runs = parseInferenceRuns(lines);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].model_name, 'new');
  assert.deepEqual(runs[0].environment, { gpu: 'test' });
  assert.throws(() => parseInferenceRuns('null'), /must be an object/);
});

test('replacement deletes existing model rows and inserts all chunks in one transaction', async () => {
  const standalone = [];
  let transaction;
  const sql = (strings, ...values) => {
    const query = { text: strings.join('?'), values };
    return {
      ...query,
      then(resolve) {
        standalone.push(query);
        resolve([{ id: 1 }]);
      },
    };
  };
  sql.transaction = async (queries) => {
    transaction = queries;
  };
  const rows = Array.from({ length: 1001 }, (_, index) => ({
    id: index,
    run_id: 'known',
    image_id: 'VX-1',
    finding_id: `VX-1-RF${index + 1}`,
    run_batch_id: 'batch',
    model_name: 'CURE',
    model_version: 'v1',
    predicted_finding: 'Finding',
    predicted_boxes: [],
    is_selected: false,
    raw_output: 'must discard',
    latency_ms: 42,
  }));

  await replaceModelInferences(sql, 'CURE', rows);
  assert.equal(standalone.length, 0);
  assert.equal(transaction.length, 3);
  assert.match(
    transaction[0].text,
    /DELETE FROM model_inferences WHERE model_name =/
  );
  const payload = JSON.parse(transaction[1].values[0]);
  assert.equal('run_id' in payload[0], false);
  assert.equal('raw_output' in payload[0], false);
  assert.equal('latency_ms' in payload[0], false);
  assert.doesNotMatch(transaction[1].text, /raw_output|latency_ms|run_id/);

  await assert.rejects(
    replaceModelInferences(sql, 'MedGrounder', rows),
    /does not match target model/
  );
  await assert.rejects(
    replaceModelInferences(sql, 'CURE', [{ ...rows[0], finding_id: null }]),
    /missing finding_id/
  );

  const pruned = await cleanupStaleInferences(sql, [
    'CURE',
    'MedGrounder',
    'RadVLM',
  ]);
  assert.equal(pruned, 1);
  assert.match(standalone[0].text, /DELETE FROM model_inferences/);
});

test('selectModelSources supports all sources by default and validates --model filters', () => {
  assert.deepEqual(
    selectModelSources([]).map((s) => s.modelName),
    ['CURE', 'MedGrounder', 'RadVLM']
  );
  assert.deepEqual(
    selectModelSources(['--model', 'CURE', '--model=MedGrounder,CURE']).map(
      (s) => s.modelName
    ),
    ['CURE', 'MedGrounder']
  );
  assert.throws(
    () => selectModelSources(['--model', 'Unknown']),
    /Unknown model/
  );
  assert.throws(() => selectModelSources(['--unknown']), /Unknown argument/);
});

for (const source of MODEL_SOURCES) {
  test(`${source.modelName} configured files exist and source preparation isolates its model`, async () => {
    await fs.access(new URL(`../../${source.runsFile}`, import.meta.url));
    await fs.access(new URL(`../../${source.resultsFile}`, import.meta.url));

    const runId = `${source.modelName}-run`;
    const runsText = [
      {
        run_id: runId,
        run_batch_id: 'new-batch',
        model_version: 'v2',
        model_name: source.modelName,
      },
      { run_id: 'other-run', model_name: 'other-model' },
    ]
      .map(JSON.stringify)
      .join('\n');
    const resultsText = JSON.stringify([
      {
        imageId: 'VX-1',
        findingId: 'VX-1-F001',
        findingVi: 'Original finding',
        modelName: source.modelName,
        modelVersion: 'v2',
        runId,
        runBatchId: 'new-batch',
        predictedBoxes: [
          { x: 0.1, y: 0.2, width: 0.4, height: 0.4, confidence: 0.85 },
        ],
      },
      {
        imageId: 'VX-1',
        findingId: 'VX-1-RF2',
        modelName: 'other-model',
        runId: 'other-run',
      },
    ]);
    const { runs, rows, batchModelPairs, stats } = prepareModelSource(
      source,
      runsText,
      resultsText,
      references
    );

    assert.deepEqual(
      runs.map((run) => run.run_id),
      [runId]
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].model_name, source.modelName);
    assert.equal(rows[0].run_id, runId);
    assert.equal(rows[0].finding_id, 'VX-1-RF1');
    assert.deepEqual(rows[0].predicted_boxes, [
      { box: [0.1, 0.2, 0.5, 0.6], confidence: 0.85, label: undefined },
    ]);
    assert.deepEqual(batchModelPairs, [
      { run_batch_id: 'new-batch', model_name: source.modelName },
    ]);
    assert.equal(stats.unmatchedSkipped, 0);
  });
}

test('source preparation enforces run metadata consistency', () => {
  const source = MODEL_SOURCES[0];
  const runsText = JSON.stringify({
    run_id: 'cure-run',
    run_batch_id: 'batch-1',
    model_version: 'v1',
    model_name: 'CURE',
  });
  const validResults = JSON.stringify([
    {
      imageId: 'VX-1',
      findingId: 'VX-1-RF1',
      modelName: 'CURE',
      modelVersion: 'v1',
      runBatchId: 'batch-1',
      runId: 'cure-run',
    },
  ]);

  assert.throws(
    () =>
      prepareModelSource(
        source,
        runsText,
        validResults.replace('cure-run', 'missing-run'),
        references
      ),
    /no matching run metadata/
  );
  assert.throws(
    () =>
      prepareModelSource(
        source,
        runsText,
        validResults.replace('batch-1', 'wrong-batch'),
        references
      ),
    /does not match run batch/
  );
  assert.throws(
    () =>
      prepareModelSource(
        source,
        runsText,
        validResults.replace('"v1"', '"wrong-version"'),
        references
      ),
    /does not match run version/
  );
});
