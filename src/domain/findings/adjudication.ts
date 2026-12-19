import type { AuthUser } from '@/lib/types/auth';
import type {
  FindingReview,
  OpinionDisposition,
  ReviewVersion,
  ReferenceFinding,
} from '@/lib/types/findings';
import {
  combinedNotes,
  groupOpinions,
  reviewDifferences,
} from './review-comparison';
import { mapAbnormalityTag } from './abnormality';
import {
  isAdjudicatorUser,
  isAdjudicatorReview,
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
    (review) => !isAdjudicatorReview(review)
  );
}

function getAdjudicationSource(
  finding: ReferenceFinding,
  reviewerId: string,
  adjudicator: AuthUser,
  expectedReviewUpdatedAt?: string,
  peers?: ReviewVersion[]
) {
  if (!isAdjudicatorUser(adjudicator)) {
    throw new ReviewPermissionError('Chỉ adjudicator được duyệt đánh giá.');
  }
  const opinions = reviewerOpinions(finding).filter(
    (r) => r.userId !== adjudicator.id
  );
  const source = opinions.find((review) => review.userId === reviewerId);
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
  const group = groupOpinions(opinions).groups.find((members) =>
    members.includes(source)
  );
  if (!group)
    throw new InvalidAdjudicationError('Không tìm thấy nhóm đánh giá.', 409);
  if (peers) {
    const expected = new Map(
      peers.map((p) => [p.reviewerId, p.reviewUpdatedAt])
    );
    if (
      expected.size !== peers.length ||
      expected.size !== group.length - 1 ||
      group.some((r) => r !== source && expected.get(r.userId) !== r.updatedAt)
    ) {
      throw new InvalidAdjudicationError(
        'Nhóm đánh giá đã thay đổi. Hãy kiểm tra lại trước khi duyệt.',
        409
      );
    }
  }
  const previous = finding.reviews?.find((r) => r.userId === adjudicator.id);
  const otherRejections = (previous?.adjudicationRejections ?? []).filter(
    (item) => !group.some((r) => r.userId === item.reviewerId)
  );
  return { source, group, otherRejections };
}

export function isOpinionMissingBoxes(review: FindingReview): boolean {
  return (
    review.decision === 'approved' &&
    isFindingMissingRequiredBoxes({
      abnormalityStatus: mapAbnormalityTag(review.abnormalityTagSnapshot)
        .status,
      boxes: review.boxesSnapshot,
    })
  );
}

/** Copy the saved review, never annotation data submitted by the adjudicator. */
export function acceptReviewerOpinion(
  finding: ReferenceFinding,
  reviewerId: string,
  adjudicator: AuthUser,
  nowIso: string,
  expectedReviewUpdatedAt?: string,
  peers?: ReviewVersion[]
): ReferenceFinding {
  const { source, group, otherRejections } = getAdjudicationSource(
    finding,
    reviewerId,
    adjudicator,
    expectedReviewUpdatedAt,
    peers
  );
  if (isOpinionMissingBoxes(source)) {
    throw new InvalidAdjudicationError(
      'Đánh giá bất thường chưa có bbox nên chưa thể duyệt.'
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
    doctorNote: combinedNotes(group),
    updatedAt: nowIso,
  };
  const finalReview = {
    ...createReviewSnapshot(
      accepted,
      adjudicator,
      source.decision,
      true,
      nowIso
    ),
    sourceReviewUserId: source.userId,
    adjudicationRejections: otherRejections,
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
  expectedReviewUpdatedAt?: string,
  peers?: ReviewVersion[]
): ReferenceFinding {
  const { group, otherRejections } = getAdjudicationSource(
    finding,
    reviewerId,
    adjudicator,
    expectedReviewUpdatedAt,
    peers
  );
  const final = getFinalReview(finding.reviews ?? []);
  if (
    final?.sourceReviewUserId &&
    !group.some(
      (r) =>
        r.userId === final.sourceReviewUserId || isAcceptedOpinion(r, final)
    )
  )
    return finding;
  const review: FindingReview = {
    ...createReviewSnapshot(finding, adjudicator, 'draft', false, nowIso),
    sourceReviewUserId: null,
    adjudicationRejections: [
      ...otherRejections,
      ...group.map((r) => ({
        reviewerId: r.userId,
        reviewUpdatedAt: r.updatedAt,
      })),
    ],
  };
  const merged = mergeFindingReview(finding.reviews ?? [], review);
  return {
    ...finding,
    ...(final ? merged : { reviews: merged.reviews }),
    updatedAt: nowIso,
  };
}

export function getOpinionDisposition(
  finding: ReferenceFinding,
  review: FindingReview,
  final = getFinalReview(finding.reviews ?? [])
): OpinionDisposition {
  if (isAcceptedOpinion(review, final)) return 'accepted';
  if (final?.sourceReviewUserId && final.sourceReviewUserId !== review.userId)
    return 'rejected';
  const refused = finding.reviews?.some(
    (author) =>
      isAdjudicatorReview(author) &&
      author.adjudicationRejections?.some(
        (item) =>
          item.reviewerId === review.userId &&
          item.reviewUpdatedAt === review.updatedAt
      )
  );
  return refused ? 'rejected' : 'pending';
}

export function getGroupDisposition(
  finding: ReferenceFinding,
  group: FindingReview[]
): OpinionDisposition {
  const final = getFinalReview(finding.reviews ?? []);
  const [first, ...others] = group;
  if (!first) return 'pending';
  const state = getOpinionDisposition(finding, first, final);
  return others.every((r) => getOpinionDisposition(finding, r, final) === state)
    ? state
    : 'pending';
}

/** A reviewer may continue editing after adjudication; badge only the saved version. */
export function isAcceptedOpinion(
  review: FindingReview,
  final?: FindingReview
): boolean {
  return Boolean(
    final?.sourceReviewUserId &&
    review.updatedAt <= final.updatedAt &&
    reviewDifferences(review, final).length === 0
  );
}
