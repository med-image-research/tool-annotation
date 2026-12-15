import type { AuthUser } from '@/lib/types/auth';
import type { FindingReview, ReferenceFinding } from '@/lib/types/findings';
import { boxesEqual } from '@/domain/annotations/bbox';
import { mapAbnormalityTag } from './abnormality';
import {
  isAdjudicatorUser,
  isCommittedDecision,
  mergeFindingReview,
} from './consensus';
import { createReviewSnapshot } from './review-snapshots';
import { isFindingMissingRequiredBoxes } from './finding-review';

export class ReviewPermissionError extends Error {
  readonly status = 403;
}

export class InvalidAdjudicationError extends Error {
  constructor(
    message: string,
    readonly status: 422 | 409 = 422
  ) {
    super(message);
  }
}

export function assertReviewerWrite(user?: AuthUser | null) {
  if (isAdjudicatorUser(user)) {
    throw new ReviewPermissionError(
      'Adjudicator chỉ có thể chấp nhận đánh giá của reviewer.'
    );
  }
}

export function reviewerOpinions(finding: ReferenceFinding): FindingReview[] {
  return (finding.reviews ?? []).filter(
    (review) =>
      !review.isFinalResolution &&
      review.reviewerSlot !== 3 &&
      (!review.userRole || review.userRole === 'reviewer')
  );
}

/** Copy the saved review, never annotation data submitted by the adjudicator. */
export function acceptReviewerOpinion(
  finding: ReferenceFinding,
  reviewerId: string,
  adjudicator: AuthUser,
  nowIso: string,
  expectedReviewUpdatedAt?: string
): ReferenceFinding {
  if (!isAdjudicatorUser(adjudicator)) {
    throw new ReviewPermissionError('Chỉ adjudicator được duyệt đánh giá.');
  }
  const source = reviewerOpinions(finding).find(
    (review) => review.userId === reviewerId && review.userId !== adjudicator.id
  );
  if (!source || !isCommittedDecision(source.decision)) {
    throw new InvalidAdjudicationError(
      'Đánh giá chưa hoàn tất hoặc không còn tồn tại. Hãy tải lại.'
    );
  }
  if (expectedReviewUpdatedAt && expectedReviewUpdatedAt !== source.updatedAt) {
    throw new InvalidAdjudicationError(
      'Reviewer đã thay đổi đánh giá. Hãy xem lại bản mới trước khi chấp nhận.',
      409
    );
  }
  const abnormality = mapAbnormalityTag(source.abnormalityTagSnapshot);
  const accepted: ReferenceFinding = {
    ...finding,
    findingText: source.findingTextSnapshot,
    abnormalityTag: abnormality.tag,
    abnormalityStatus: abnormality.status,
    boxes: source.boxesSnapshot.map((box) => [...box] as typeof box),
    boxScores: source.boxesSnapshot.map(() => null),
    boxCount: source.boxesSnapshot.length,
    doctorNote: source.note,
    updatedAt: nowIso,
  };
  if (
    source.decision === 'approved' &&
    isFindingMissingRequiredBoxes(accepted)
  ) {
    throw new InvalidAdjudicationError(
      'Đánh giá bất thường chưa có bbox nên chưa thể duyệt.'
    );
  }
  const finalReview = {
    ...createReviewSnapshot(
      accepted,
      adjudicator,
      source.decision,
      true,
      nowIso
    ),
    sourceReviewUserId: source.userId,
  };
  return {
    ...accepted,
    ...mergeFindingReview(finding.reviews ?? [], finalReview),
  };
}

/** A reviewer may continue editing after adjudication; badge only the saved version. */
export function isAcceptedOpinion(
  review: FindingReview,
  final?: FindingReview
): boolean {
  return (
    final?.sourceReviewUserId === review.userId &&
    final.decision === review.decision &&
    final.findingTextSnapshot === review.findingTextSnapshot &&
    final.abnormalityTagSnapshot === review.abnormalityTagSnapshot &&
    final.note === review.note &&
    boxesEqual(final.boxesSnapshot, review.boxesSnapshot)
  );
}
