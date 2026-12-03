import type { ModelInference } from '@/lib/types';

export function filterInferencesByModel(
  inferences: ModelInference[] | undefined,
  modelFilter: string
): ModelInference[] {
  if (!inferences || inferences.length === 0 || modelFilter === 'off') {
    return [];
  }
  if (modelFilter === 'both') {
    return inferences;
  }
  return inferences.filter((inf) => inf.modelName === modelFilter);
}

export function countInferenceBoxes(
  inferences: ModelInference[] | undefined,
  modelFilter: string
): number {
  return filterInferencesByModel(inferences, modelFilter).reduce(
    (sum, inf) => sum + inf.predictedBoxes.length,
    0
  );
}

export function extractInferenceLogMeta(inf: ModelInference): {
  findingEn: string | null;
  confidenceMethod: string | null;
  rawText: string | null;
} {
  const rawObj =
    inf.rawOutput && typeof inf.rawOutput === 'object'
      ? (inf.rawOutput as Record<string, unknown>)
      : null;

  const findingEn =
    typeof rawObj?.findingEn === 'string' && rawObj.findingEn.trim()
      ? rawObj.findingEn.trim()
      : inf.predictedFinding || null;

  const confidenceMethod =
    typeof rawObj?.confidenceMethod === 'string' && rawObj.confidenceMethod.trim()
      ? rawObj.confidenceMethod.trim()
      : null;

  const outputVal = rawObj && 'output' in rawObj ? rawObj.output : inf.rawOutput;
  let rawText: string | null = null;
  if (typeof outputVal === 'string') {
    rawText = outputVal;
  } else if (outputVal !== null && outputVal !== undefined) {
    rawText = JSON.stringify(outputVal);
  }

  return { findingEn, confidenceMethod, rawText };
}
