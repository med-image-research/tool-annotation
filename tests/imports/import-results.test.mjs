import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseInferenceRuns,
  prepareColabResults,
} from '../../scripts/lib/colab-results.mjs';
import { replaceModelInferences } from '../../scripts/lib/inference-import.repository.mjs';
import {
  MODEL_SOURCES,
  prepareModelSource,
} from '../../scripts/lib/inference-sources.mjs';

const references = [
  {
    id: 'VX-1-RF1',
    image_id: 'VX-1',
    finding_text: 'Updated finding',
    original_finding_text: 'Original finding',
  },
  {
    id: 'VX-1-RF2',
    image_id: 'VX-1',
    finding_text: 'Other finding',
    original_finding_text: 'Other finding',
  },
  {
    id: 'VX-2-RF1',
    image_id: 'VX-2',
    finding_text: 'Original finding',
    original_finding_text: 'Original finding',
  },
];

test('import resolves legacy IDs and remaps outdated labels using text in the same image', () => {
  const { rows, stats } = prepareColabResults(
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
});

test('import cannot link a finding ID belonging to a different image', () => {
  const { rows, stats } = prepareColabResults(
    [
      { imageId: 'VX-2', findingId: 'VX-1-RF1' },
      { imageId: 'VX-2', findingId: 'VX-1-RF1', findingVi: 'Original finding' },
    ],
    references,
    'batch'
  );
  assert.equal(stats.unmatchedSkipped, 1);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].finding_id, 'VX-2-RF1');
});

test('import deduplicates rows, drops invalid boxes and preserves normalized confidence', () => {
  const input = {
    imageId: 'VX-1',
    findingId: 'VX-1-RF1',
    boxes: [[0, 0, 0, 0]],
  };
  const { rows, stats } = prepareColabResults(
    [
      input,
      {
        ...input,
        boxes: [
          null,
          { x: 0.1, y: 0.2, width: 0.4, height: 0.4, confidence: 85 },
        ],
      },
    ],
    references,
    'batch'
  );
  assert.equal(rows.length, 1);
  assert.equal(stats.duplicateInFile, 1);
  assert.deepEqual(rows[0].predicted_boxes, [
    { box: [0.1, 0.2, 0.5, 0.6], confidence: 0.85, label: undefined },
  ]);
  assert.throws(
    () => prepareColabResults([null], references, 'batch'),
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
  sql.transaction = async (queries) => {
    transaction = queries;
  };
  const rows = Array.from({ length: 1001 }, (_, index) => ({
    id: index,
    run_id: index === 0 ? 'known' : 'missing',
    raw_output: 'must discard',
    latency_ms: 42,
  }));
  await replaceModelInferences(sql, rows, [
    { run_batch_id: 'batch', model_name: 'model' },
  ]);
  assert.equal(standalone.length, 0);
  assert.equal(transaction.length, 3);
  assert.match(transaction[0].text, /DELETE FROM model_inferences/);
  const payload = JSON.parse(transaction[1].values[0]);
  assert.equal('run_id' in payload[0], false);
  assert.equal('raw_output' in payload[0], false);
  assert.equal('latency_ms' in payload[0], false);
  assert.doesNotMatch(transaction[1].text, /raw_output|latency_ms|run_id/);
  assert.equal(rows[1].run_id, 'missing');

  sql.transaction = async () => {
    throw new Error('insert failed');
  };
  await assert.rejects(replaceModelInferences(sql, rows, []), /insert failed/);
});

test('modelName filter isolates a single model and replaceByModel replaces all old predictions for that model', async () => {
  const { rows, batchModelPairs } = prepareColabResults(
    [
      {
        imageId: 'VX-1',
        findingId: 'VX-1-RF1',
        modelName: 'CURE',
        runBatchId: 'old',
      },
      {
        imageId: 'VX-1',
        findingId: 'VX-1-RF2',
        modelName: 'MedGrounder',
        runBatchId: 'old',
      },
    ],
    references,
    'batch',
    { modelName: 'CURE' }
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].model_name, 'CURE');
  assert.deepEqual(batchModelPairs, [
    { run_batch_id: 'old', model_name: 'CURE' },
  ]);

  const runs = parseInferenceRuns(
    [
      JSON.stringify({ run_id: 'r1', model_name: 'CURE' }),
      JSON.stringify({ run_id: 'r2', model_name: 'MedGrounder' }),
    ].join('\n'),
    { modelName: 'MedGrounder' }
  );
  assert.deepEqual(
    runs.map((r) => r.run_id),
    ['r2']
  );

  let transaction;
  const sql = (strings, ...values) => ({
    text: strings.join('?'),
    values,
    then(resolve) {
      resolve([{ run_id: 'r-new' }]);
    },
  });
  sql.transaction = async (queries) => {
    transaction = queries;
  };
  await replaceModelInferences(
    sql,
    [
      {
        run_id: 'r-new',
        image_id: 'VX-1',
        finding_id: 'VX-1-RF1',
        run_batch_id: 'new',
        model_name: 'MedGrounder',
      },
    ],
    [{ run_batch_id: 'new', model_name: 'MedGrounder' }],
    { replaceByModel: true }
  );
  assert.equal(transaction.length, 2);
  assert.match(transaction[0].text, /WHERE mi\.model_name = x\.model_name/);
  await assert.rejects(
    replaceModelInferences(sql, [{ run_id: 'r-new' }], [], {
      replaceByModel: true,
    }),
    /requires at least one batch\/model pair/
  );
});

for (const source of MODEL_SOURCES) {
  test(`${source.modelName} source isolates its model and preserves boxes and confidence`, () => {
    const runId = `${source.modelName}-run`;
    const runsText = [
      { run_id: runId, model_name: source.modelName },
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

test('source preparation selects one model and checks inference run metadata', () => {
  const source = MODEL_SOURCES[0];
  const runsText = [
    { run_id: 'cure-run', model_name: 'CURE' },
    { run_id: 'med-run', model_name: 'MedGrounder' },
  ]
    .map(JSON.stringify)
    .join('\n');
  const resultsText = JSON.stringify([
    {
      imageId: 'VX-1',
      findingId: 'VX-1-RF1',
      modelName: 'CURE',
      runId: 'cure-run',
    },
    {
      imageId: 'VX-1',
      findingId: 'VX-1-RF2',
      modelName: 'MedGrounder',
      runId: 'med-run',
    },
  ]);
  const prepared = prepareModelSource(
    source,
    runsText,
    resultsText,
    references
  );
  assert.equal(prepared.rows.length, 1);
  assert.equal(prepared.rows[0].run_id, 'cure-run');
  assert.deepEqual(
    prepared.runs.map((run) => run.run_id),
    ['cure-run']
  );

  assert.throws(
    () =>
      prepareModelSource(
        source,
        runsText,
        resultsText.replace('cure-run', 'missing-run'),
        references
      ),
    /no matching run metadata/
  );
  assert.throws(
    () =>
      prepareModelSource(
        source,
        runsText,
        JSON.stringify([{ modelName: 'MedGrounder' }]),
        references
      ),
    /No CURE runs or inference rows/
  );
  assert.throws(
    () =>
      prepareModelSource(
        source,
        runsText,
        JSON.stringify([
          {
            imageId: 'VX-1',
            findingId: 'missing',
            modelName: 'CURE',
            runId: 'cure-run',
          },
        ]),
        references
      ),
    /No CURE runs or inference rows/
  );
  assert.throws(
    () =>
      prepareModelSource(
        source,
        runsText,
        JSON.stringify([
          {
            imageId: 'VX-1',
            findingId: 'VX-1-RF1',
            modelName: 'CURE',
            runId: 'cure-run',
          },
          {
            imageId: 'VX-1',
            findingId: 'missing',
            modelName: 'CURE',
            runId: 'cure-run',
          },
        ]),
        references
      ),
    /prepared 1 of 2 source inference rows/
  );
});
