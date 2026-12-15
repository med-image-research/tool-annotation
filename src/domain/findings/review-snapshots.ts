import { isAdjudicatorUser } from './consensus';
import type { AuthUser } from '@/lib/types/auth';
import type {
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';

export function createReviewSnapshot(
  finding: ReferenceFinding,
  user: AuthUser,
  decision: FindingReview['decision'],
  isFinalResolution: boolean,
  nowIso: string
): FindingReview {
  return {
    id: finding.reviews?.find((review) => review.userId === user.id)?.id ?? 0,
    findingId: finding.id,
    imageId: finding.imageId,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    reviewerSlot: user.reviewerSlot,
    userRole: user.role,
    decision,
    findingTextSnapshot: finding.findingText,
    abnormalityTagSnapshot: finding.abnormalityTag,
    boxesSnapshot: finding.boxes,
    note: finding.doctorNote,
    isFinalResolution,
    updatedAt: nowIso,
  };
}

export function createCaseReviewSnapshot(
  finding: ReferenceFinding,
  status: VerificationStatus,
  user: AuthUser,
  nowIso: string
): FindingReview {
  const isFinal = isAdjudicatorUser(user);
  const previous = finding.reviews?.find((review) => review.userId === user.id);
  const decision =
    !isFinal && previous?.decision === 'rejected'
      ? 'rejected'
      : status === 'verified'
        ? 'approved'
        : 'rejected';
  return createReviewSnapshot(finding, user, decision, isFinal, nowIso);
}
