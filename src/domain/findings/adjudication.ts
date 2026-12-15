import type { AuthUser } from '@/lib/types/auth';
import type {
  FindingReview,
  OpinionDisposition,
  ReferenceFinding,
} from '@/lib/types/findings';
import { boxesEqual } from '@/domain/annotations/bbox';
import { mapAbnormalityTag } from './abnormality';
import {
  isAdjudicatorUser,
  getFinalReview,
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
      'Adjudicator chỉ có thể duyệt đánh giá của reviewer.'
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

function getAdjudicationSource(
  finding: ReferenceFinding,
  reviewerId: string,
  adjudicator: AuthUser,
  expectedReviewUpdatedAt?: string
): FindingReview {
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
  return source;
}

/** Copy the saved review, never annotation data submitted by the adjudicator. */
export function acceptReviewerOpinion(
  finding: ReferenceFinding,
  reviewerId: string,
  adjudicator: AuthUser,
  nowIso: string,
  expectedReviewUpdatedAt?: string
): ReferenceFinding {
  const source = getAdjudicationSource(
    finding,
    reviewerId,
    adjudicator,
    expectedReviewUpdatedAt
  );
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

/** A refusal belongs to adjudication; it never changes a reviewer's own decision. */
export function rejectReviewerOpinion(
  finding: ReferenceFinding,
  reviewerId: string,
  adjudicator: AuthUser,
  nowIso: string,
  expectedReviewUpdatedAt?: string
): ReferenceFinding {
  const source = getAdjudicationSource(
    finding,
    reviewerId,
    adjudicator,
    expectedReviewUpdatedAt
  );
  const final = getFinalReview(finding.reviews ?? []);
  if (final?.sourceReviewUserId === reviewerId) {
    throw new InvalidAdjudicationError(
      'Bản này đang được chọn. Chấp nhận bản khác để thay thế.',
      409
    );
  }
  if (final?.sourceReviewUserId) return finding; // Every other source is already refused.
  const previous = finding.reviews?.find(
    (review) => review.userId === adjudicator.id
  );
  const rejection = { reviewerId, reviewUpdatedAt: source.updatedAt };
  const review: FindingReview = {
    ...createReviewSnapshot(finding, adjudicator, 'draft', false, nowIso),
    sourceReviewUserId: null,
    adjudicationRejections: [
      ...(previous?.adjudicationRejections ?? []).filter(
        (item) => item.reviewerId !== reviewerId
      ),
      rejection,
    ],
  };
  return {
    ...finding,
    reviews: mergeFindingReview(finding.reviews ?? [], review).reviews,
    updatedAt: nowIso,
  };
}

export function getOpinionDisposition(
  finding: ReferenceFinding,
  review: FindingReview
): OpinionDisposition {
  const final = getFinalReview(finding.reviews ?? []);
  if (isAcceptedOpinion(review, final)) return 'accepted';
  if (final?.sourceReviewUserId && final.sourceReviewUserId !== review.userId)
    return 'rejected';
  const refused = finding.reviews?.some(
    (author) =>
      isAdjudicatorUser({
        role: author.userRole ?? 'reviewer',
        reviewerSlot: author.reviewerSlot,
      }) &&
      author.adjudicationRejections?.some(
        (item) =>
          item.reviewerId === review.userId &&
          item.reviewUpdatedAt === review.updatedAt
      )
  );
  return refused ? 'rejected' : 'pending';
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
