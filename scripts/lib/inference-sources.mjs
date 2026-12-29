import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareModelSource } from './inference-source-preparation.mjs';

const rootDir = fileURLToPath(new URL('../../', import.meta.url));

export const MODEL_SOURCES = [
  {
    modelName: 'CURE',
    resultsFile: 'data/model_inferences_staging_cure.json',
    orientationResultsFile: 'data/model_inferences_staging_cure_orientation.json',
  },
  {
    modelName: 'MedGrounder',
    resultsFile: 'data/model_inferences_staging_medgrounder.json',
    orientationResultsFile:
      'data/model_inferences_staging_medgrounder_orientation.json',
  },
  {
    modelName: 'RadVLM',
    resultsFile: 'data/model_inferences_staging_radvlm.json',
    orientationResultsFile: 'data/model_inferences_staging_radvlm_orientation.json',
  },
];

export async function loadModelSource(source, referenceFindings, options = {}) {
  const [resultsText, orientationResultsText] = await Promise.all([
    fs.readFile(path.join(rootDir, source.resultsFile), 'utf-8'),
    source.orientationResultsFile
      ? fs.readFile(path.join(rootDir, source.orientationResultsFile), 'utf-8')
      : '[]',
  ]);
  return prepareModelSource(
    source,
    resultsText,
    referenceFindings,
    orientationResultsText,
    options
  );
}
