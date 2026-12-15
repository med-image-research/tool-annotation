import { isAbnormalFocus } from './abnormality';
import type {
  FindingPatchInput,
  FindingReview,
  ReferenceFinding,
} from '@/lib/types/findings';

type FindingBoxState = Pick<ReferenceFinding, 'abnormalityStatus' | 'boxes'>;
type ReviewDecision = FindingReview['decision'];
type ReviewPatch = Pick<
  FindingPatchInput,
  'boxes' | 'reviewDecision' | 'findingText' | 'abnormalityTag'
>;

export function isFindingMissingRequiredBoxes(
  finding: FindingBoxState
): boolean {
  return (
    isAbnormalFocus(finding.abnormalityStatus) && finding.boxes.length === 0
  );
}

export function clearsRequiredBoxes(
  patch: ReviewPatch,
  finding: FindingBoxState
): boolean {
  return patch.boxes !== undefined && isFindingMissingRequiredBoxes(finding);
}

export function resolveReviewDecisionForPatch<
  T extends ReviewDecision | undefined,
>(
  patch: ReviewPatch,
  previousDecision: ReviewDecision | undefined,
  fallbackDecision: T
): ReviewDecision | T {
  if (patch.reviewDecision !== undefined) return patch.reviewDecision;
  // Editing a signed-off annotation requires confirming the new version.
  if (
    previousDecision &&
    (patch.boxes !== undefined ||
      patch.findingText !== undefined ||
      patch.abnormalityTag !== undefined)
  )
    return 'draft';
  return fallbackDecision;
}
