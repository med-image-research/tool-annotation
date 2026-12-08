import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseInferenceRuns, prepareColabResults } from './colab-results.mjs';

const rootDir = fileURLToPath(new URL('../../', import.meta.url));

export const MODEL_SOURCES = [
  {
    modelName: 'CURE',
    runsFile: 'data/inference_runs.jsonl',
    resultsFile: 'data/model_inferences_staging_CURE_MedGrounder.json',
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

export async function loadModelSource(source, referenceFindings) {
  const [runsText, resultsText] = await Promise.all([
    fs.readFile(path.join(rootDir, source.runsFile), 'utf-8'),
    fs.readFile(path.join(rootDir, source.resultsFile), 'utf-8'),
  ]);
  return prepareModelSource(source, runsText, resultsText, referenceFindings);
}

export function prepareModelSource(source, runsText, resultsText, referenceFindings) {
  const runs = parseInferenceRuns(runsText, { modelName: source.modelName });
  const items = JSON.parse(resultsText.replace(/^\uFEFF/, ''));
  const { rows, batchModelPairs, stats } = prepareColabResults(
    items,
    referenceFindings,
    '',
    { modelName: source.modelName }
  );
  const runIds = new Set(runs.map((run) => run.run_id));
  const sourceRowCount = items.filter(
    (item) => (item?.modelName ?? item?.model_name) === source.modelName
  ).length;

  if (runs.length === 0 || rows.length === 0) {
    throw new Error(`No ${source.modelName} runs or inference rows in configured source files`);
  }
  if (rows.length !== sourceRowCount) {
    throw new Error(
      `${source.modelName} prepared ${rows.length} of ${sourceRowCount} source inference rows`
    );
  }
  if (rows.some((row) => !row.run_id || !runIds.has(row.run_id))) {
    throw new Error(`${source.modelName} inference rows have no matching run metadata`);
  }

  return { source, runs, rows, batchModelPairs, stats };
}
