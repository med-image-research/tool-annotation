import type { ModelInference } from '@/lib/types/inferences';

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
