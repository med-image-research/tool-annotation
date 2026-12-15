import type { ModelInference } from '@/lib/types/inferences';
import type { ReferenceFinding } from '@/lib/types/findings';

export const INFERENCE_MODELS = ['CURE', 'MedGrounder', 'RadVLM'] as const;

export function getFindingOverlays(
  findings: ReferenceFinding[],
  activeFindingId: string | null,
  showBoxes: boolean
): ReferenceFinding[] {
  return showBoxes
    ? findings.filter((finding) => finding.id === activeFindingId)
    : [];
}

export function getInferenceOverlays(
  inferences: ModelInference[] | undefined,
  activeFindingId: string | null,
  selectedModels: ReadonlySet<string>,
  showBoxes: boolean,
  rejected: boolean
): ModelInference[] {
  if (!showBoxes || !activeFindingId || rejected) return [];
  return (inferences ?? []).filter(
    (inference) =>
      inference.findingId === activeFindingId &&
      selectedModels.has(inference.modelName) &&
      inference.predictedBoxes.length > 0
  );
}
