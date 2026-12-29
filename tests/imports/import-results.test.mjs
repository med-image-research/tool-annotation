import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { requireLocalData } from '../helpers/local-data.mjs';
import { prepareInferenceResults } from '../../scripts/lib/inference-results.mjs';
import {
  cleanupStaleInferences,
  replaceModelInferences,
} from '../../scripts/lib/inference-import.repository.mjs';
import {
  MODEL_SOURCES,
  loadModelSource,
} from '../../scripts/lib/inference-sources.mjs';
import { prepareModelSource } from '../../scripts/lib/inference-source-preparation.mjs';
import {
  CLEANED_DATASET_FILENAME,
  parseCleaned5400Csv,
} from '../../src/shared/cleaned-dataset.mjs';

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

for (const source of MODEL_SOURCES) {
  test(`${source.modelName} source preparation isolates its model`, async () => {
    const runId = `${source.modelName}-run`;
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
    const { rows, batchModelPairs, stats } = prepareModelSource(
      source,
      resultsText,
      references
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
    assert.equal(stats.orientationImages, 0);
    assert.equal(stats.orientationRows, 0);
  });
}

test('source preparation validates database metadata directly without run files', () => {
  const source = MODEL_SOURCES[0];
  const validItem = {
    imageId: 'VX-1',
    findingId: 'VX-1-RF1',
    modelName: 'CURE',
    modelVersion: 'v1',
    runBatchId: 'batch-1',
  };
  const { rows } = prepareModelSource(
    source,
    JSON.stringify([validItem]),
    references
  );
  assert.equal(rows[0].run_batch_id, 'batch-1');
  assert.equal(rows[0].model_version, 'v1');

  for (const [field, expected] of [
    ['runBatchId', /missing run_batch_id/],
    ['modelVersion', /missing model_version/],
  ]) {
    assert.throws(
      () =>
        prepareModelSource(
          source,
          JSON.stringify([{ ...validItem, [field]: ' ' }]),
          references
        ),
      expected
    );
  }
});

test('orientation replaces all original predictions for its image and keeps other images', () => {
  const original = [
    {
      imageId: 'VX-1',
      findingId: 'VX-1-F001',
      modelName: 'CURE',
      modelVersion: 'original',
      runBatchId: 'original-batch',
      predictedBoxes: [{ x: 0.1, y: 0.2, width: 0.4, height: 0.4 }],
    },
    {
      imageId: 'VX-1',
      findingId: 'VX-1-RF2',
      modelName: 'CURE',
      modelVersion: 'original',
      runBatchId: 'original-batch',
    },
    {
      imageId: 'VX-2',
      findingId: 'VX-2-RF1',
      modelName: 'CURE',
      modelVersion: 'original',
      runBatchId: 'original-batch',
    },
  ];
  const orientation = [
    {
      image_id: 'VX-1',
      finding_id: 'VX-1-RF1',
      model_name: 'CURE',
      model_version: 'oriented',
      run_batch_id: 'orientation-batch',
      boxes: [[0.2, 0.1, 0.6, 0.5]],
    },
  ];
  const { rows, stats } = prepareModelSource(
    MODEL_SOURCES[0],
    '\uFEFF' + JSON.stringify(original),
    references,
    '\uFEFF' + JSON.stringify(orientation)
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.map((row) => [row.finding_id, row.model_version, row.run_batch_id]),
    [
      ['VX-2-RF1', 'original', 'original-batch'],
      ['VX-1-RF1', 'oriented', 'orientation-batch'],
    ]
  );
  assert.deepEqual(rows[1].predicted_boxes[0].box, [0.2, 0.1, 0.6, 0.5]);
  assert.equal(stats.orientationImages, 1);
  assert.equal(stats.orientationRows, 1);
  assert.equal(stats.duplicateInFile, 0);
});

test('invalid orientation data fails preparation instead of falling back to old boxes', () => {
  const original = {
    imageId: 'VX-1',
    findingId: 'VX-1-RF1',
    modelName: 'CURE',
    modelVersion: 'v1',
    runBatchId: 'batch-1',
  };
  const resultsText = JSON.stringify([original]);
  for (const [orientation, expected] of [
    [null, /orientation file must be a JSON array/],
    [[null], /require an imageId and matching modelName/],
    [[{ ...original, imageId: '' }], /require an imageId/],
    [[{ ...original, modelName: 'RadVLM' }], /matching modelName/],
    [[{ ...original, findingId: null }], /missing finding_id/],
    [[{ ...original, findingId: 'VX-1-F999' }], /No CURE inference rows/],
    [[original, original], /prepared 1 of 2/],
    [[{ ...original, runBatchId: '' }], /missing run_batch_id/],
  ]) {
    assert.throws(
      () =>
        prepareModelSource(
          MODEL_SOURCES[0],
          resultsText,
          references,
          JSON.stringify(orientation)
        ),
      expected
    );
  }
});

test('source preparation excludes only missing cases and still prefers orientation for existing cases', () => {
  const source = MODEL_SOURCES[0];
  const original = [
    {
      imageId: 'VX-1', findingId: 'VX-1-RF1', modelName: 'CURE',
      runBatchId: 'original-batch', modelVersion: 'original',
    },
    {
      imageId: 'VX-2', findingId: 'VX-2-RF1', modelName: 'CURE',
      runBatchId: 'original-batch', modelVersion: 'original',
    },
    {
      imageId: 'VX-DELETED', findingId: 'VX-DELETED-RF1', modelName: 'CURE',
      runBatchId: 'original-batch', modelVersion: 'original',
    },
  ];
  const orientation = original.slice(0, 2).map((item) => ({
    ...item, runBatchId: 'orientation-batch', modelVersion: 'oriented',
  }));
  const { rows, stats } = prepareModelSource(
    source,
    JSON.stringify(original),
    references.filter((item) => item.image_id === 'VX-1'),
    JSON.stringify(orientation),
    { caseImageIds: new Set(['VX-1']) }
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].image_id, 'VX-1');
  assert.equal(rows[0].model_version, 'oriented');
  assert.equal(stats.sourceRows, 3);
  assert.equal(stats.missingCaseRows, 2);
  assert.equal(stats.missingCaseImages, 2);
  assert.equal(stats.unmatchedSkipped, 0);
  assert.equal(stats.orientationRows, 1);
  assert.equal(stats.orientationImages, 1);
});

test('missing findings, changed text and normal findings in existing cases still block replacement', () => {
  const original = [
    {
      imageId: 'VX-1', findingId: 'VX-1-RF1', findingVi: 'Original finding',
      modelName: 'CURE', runBatchId: 'batch', modelVersion: 'v1',
    },
    {
      imageId: 'VX-2', findingId: 'VX-2-RF1', findingVi: 'Original finding',
      modelName: 'CURE', runBatchId: 'batch', modelVersion: 'v1',
    },
  ];
  for (const alteredReferences of [
    references.filter((item) => item.image_id !== 'VX-2'),
    references.map((item) => item.image_id === 'VX-2'
      ? { ...item, finding_text: 'Different text', original_finding_text: 'Different text' }
      : item),
    references.map((item) => item.image_id === 'VX-2'
      ? { ...item, abnormality_status: 'normal' }
      : item),
  ]) {
    assert.throws(
      () => prepareModelSource(
        MODEL_SOURCES[0], JSON.stringify(original), alteredReferences, '[]',
        { caseImageIds: new Set(['VX-1', 'VX-2']) }
      ),
      /prepared 1 of 2.*missing-case rows excluded: 0, unmatched: 1/
    );
  }
});

test('an empty case scope cannot silently prepare a replacement with zero rows', () => {
  const original = [{
    imageId: 'VX-1', findingId: 'VX-1-RF1', modelName: 'CURE',
    runBatchId: 'batch', modelVersion: 'v1',
  }];
  assert.throws(
    () => prepareModelSource(
      MODEL_SOURCES[0], JSON.stringify(original), [], '[]',
      { caseImageIds: new Set() }
    ),
    /No CURE inference rows for cases currently in the database/
  );
});

test('actual model sources import oriented predictions for five cases without changing source files', async (context) => {
  const filenames = [
    new URL(`../../data/${CLEANED_DATASET_FILENAME}`, import.meta.url),
    ...MODEL_SOURCES.flatMap((source) => [
      new URL(`../../${source.resultsFile}`, import.meta.url),
      new URL(`../../${source.orientationResultsFile}`, import.meta.url),
    ]),
  ];
  if (!(await requireLocalData(context, filenames))) return;
  const csv = await fs.readFile(
    new URL(`../../data/${CLEANED_DATASET_FILENAME}`, import.meta.url),
    'utf8'
  );
  const { findings } = parseCleaned5400Csv(csv);
  const referenceFindings = findings.map((finding) => ({
    id: finding.id,
    image_id: finding.imageId,
    finding_text: finding.findingText,
    original_finding_text: finding.originalFindingText,
    abnormality_status: finding.abnormalityStatus,
  }));
  for (const source of MODEL_SOURCES) {
    const originalUrl = new URL(`../../${source.resultsFile}`, import.meta.url);
    const orientationUrl = new URL(
      `../../${source.orientationResultsFile}`,
      import.meta.url
    );
    const originalText = await fs.readFile(originalUrl, 'utf8');
    const orientationText = await fs.readFile(orientationUrl, 'utf8');
    const original = prepareModelSource(source, originalText, referenceFindings);
    const orientation = prepareModelSource(
      source,
      orientationText,
      referenceFindings
    );
    const loaded = await loadModelSource(source, referenceFindings);
    const imageIds = new Set(orientation.rows.map((row) => row.image_id));
    assert.equal(imageIds.size, 5);
    assert.equal(orientation.rows.length, 18);
    assert.deepEqual(
      loaded.rows.filter((row) => imageIds.has(row.image_id)),
      orientation.rows
    );
    assert.deepEqual(
      loaded.rows.filter((row) => !imageIds.has(row.image_id)),
      original.rows.filter((row) => !imageIds.has(row.image_id))
    );
    assert.equal(loaded.rows.length, original.rows.length);
    assert.equal(loaded.stats.orientationImages, 5);
    assert.equal(loaded.stats.orientationRows, 18);
    assert.equal(loaded.stats.unmatchedSkipped, 0);
    assert.equal(await fs.readFile(originalUrl, 'utf8'), originalText);
    assert.equal(await fs.readFile(orientationUrl, 'utf8'), orientationText);
  }
});
