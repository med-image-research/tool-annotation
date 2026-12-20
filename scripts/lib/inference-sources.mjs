import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseInferenceRuns,
  prepareInferenceResults,
} from './inference-results.mjs';

const rootDir = fileURLToPath(new URL('../../', import.meta.url));

export const MODEL_SOURCES = [
  {
    modelName: 'CURE',
    runsFile: 'data/inference_runs_cure.jsonl',
    resultsFile: 'data/model_inferences_staging_cure.json',
  },
  {
    modelName: 'MedGrounder',
    runsFile: 'data/inference_runs_medgrounder.jsonl',
    resultsFile: 'data/model_inferences_staging_medgrounder.json',
  },
  {
    modelName: 'RadVLM',
    runsFile: 'data/inference_runs_radvlm.jsonl',
    resultsFile: 'data/model_inferences_staging_radvlm.json',
  },
];

function appendModelNames(target, rawValue) {
  const names = rawValue
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  if (names.length === 0) throw new Error('Missing value for --model');
  target.push(...names);
}

function validatePreparedRows(modelName, rows, runsById) {
  for (const row of rows) {
    if (!row.finding_id) {
      throw new Error(`${modelName} inference row is missing finding_id`);
    }
    const matchedRun = row.run_id ? runsById.get(row.run_id) : null;
    if (!matchedRun) {
      throw new Error(`${modelName} inference rows have no matching run metadata`);
    }
    if (matchedRun.run_batch_id && row.run_batch_id !== matchedRun.run_batch_id) {
      throw new Error(
        `${modelName} row batch "${row.run_batch_id}" does not match run batch "${matchedRun.run_batch_id}"`
      );
    }
    if (
      matchedRun.model_version &&
      row.model_version !== matchedRun.model_version
    ) {
      throw new Error(
        `${modelName} row version "${row.model_version}" does not match run version "${matchedRun.model_version}"`
      );
    }
  }
}

/** Resolve `--model` CLI arguments into configured model source descriptors. */
export function selectModelSources(argv = [], sources = MODEL_SOURCES) {
  const requested = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--model') {
      const value = argv[i + 1] ?? '';
      if (!value || value.startsWith('--')) {
        throw new Error('Missing value for --model');
      }
      appendModelNames(requested, value);
      i++;
    } else if (arg.startsWith('--model=')) {
      appendModelNames(requested, arg.slice('--model='.length));
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (requested.length === 0) return [...sources];

  const byName = new Map(sources.map((source) => [source.modelName, source]));
  const selected = [];
  const seen = new Set();
  for (const name of requested) {
    const source = byName.get(name);
    if (!source) {
      throw new Error(
        `Unknown model "${name}". Available models: ${[...byName.keys()].join(', ')}`
      );
    }
    if (!seen.has(name)) {
      seen.add(name);
      selected.push(source);
    }
  }
  return selected;
}

/** Read and validate a configured model's run metadata and staging results. */
export async function loadModelSource(source, referenceFindings) {
  const [runsText, resultsText] = await Promise.all([
    fs.readFile(path.join(rootDir, source.runsFile), 'utf-8'),
    fs.readFile(path.join(rootDir, source.resultsFile), 'utf-8'),
  ]);
  return prepareModelSource(source, runsText, resultsText, referenceFindings);
}

/** Parse and cross-validate a single model's runs and predictions against DB references. */
export function prepareModelSource(
  source,
  runsText,
  resultsText,
  referenceFindings
) {
  const runs = parseInferenceRuns(runsText, { modelName: source.modelName });
  const items = JSON.parse(resultsText.replace(/^\uFEFF/, ''));
  if (!Array.isArray(items)) {
    throw new Error(`${source.modelName} results file must be a JSON array`);
  }
  const { rows, batchModelPairs, stats } = prepareInferenceResults(
    items,
    referenceFindings,
    '',
    { modelName: source.modelName }
  );
  const sourceRowCount = items.filter(
    (item) => (item?.modelName ?? item?.model_name) === source.modelName
  ).length;

  if (runs.length === 0 || rows.length === 0) {
    throw new Error(
      `No ${source.modelName} runs or inference rows in configured source files`
    );
  }
  if (rows.length !== sourceRowCount) {
    throw new Error(
      `${source.modelName} prepared ${rows.length} of ${sourceRowCount} source inference rows`
    );
  }
  const runsById = new Map(runs.map((run) => [run.run_id, run]));
  validatePreparedRows(source.modelName, rows, runsById);

  const totalBoxes = rows.reduce(
    (sum, row) => sum + row.predicted_boxes.length,
    0
  );

  return {
    source,
    runs,
    rows,
    batchModelPairs,
    stats: {
      ...stats,
      totalBoxes,
    },
  };
}
