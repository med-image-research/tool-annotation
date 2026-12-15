import type { FindingReview, ReferenceFinding } from '@/lib/types/findings';
import { reviewerOpinions } from './adjudication';
import {
  getFinalReview,
  isCommittedDecision,
  projectFindingForViewer,
} from './consensus';

/** Prefer the explicit selection, then the accepted author, then a completed opinion. */
export function selectReviewerOpinion(
  finding?: ReferenceFinding,
  selection?: Pick<FindingReview, 'findingId' | 'userId'> | null
): FindingReview | undefined {
  if (!finding) return undefined;
  const opinions = reviewerOpinions(finding);
  const acceptedUserId = getFinalReview(
    finding.reviews ?? []
  )?.sourceReviewUserId;
  return (
    opinions.find(
      (review) =>
        selection?.findingId === finding.id &&
        review.userId === selection.userId
    ) ??
    opinions.find((review) => review.userId === acceptedUserId) ??
    opinions.find((review) => isCommittedDecision(review.decision)) ??
    opinions[0]
  );
}

/** Canvas preview contains one author's annotations for the active finding only. */
export function previewReviewerAnnotations(
  findings: ReferenceFinding[],
  activeFindingId?: string,
  reviewerId?: string
): ReferenceFinding[] {
  return findings.map((finding) =>
    projectFindingForViewer(finding, {
      id: finding.id === activeFindingId ? (reviewerId ?? '') : '',
      role: 'reviewer',
      reviewerSlot: null,
    })
  );
}
