import { isFindingMissingRequiredBoxes } from './finding-review';
import { mapAbnormalityTag } from './abnormality';
import { boxesEqual } from '../annotations/bbox';
import type { AuthUser } from '@/lib/types/auth';
import type {
  ConsensusStatus,
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';

export function isAdjudicatorUser(
  user?: Pick<AuthUser, 'role' | 'reviewerSlot'> | null
): boolean {
  return Boolean(
    user &&
    (user.role === 'adjudicator' ||
      user.role === 'admin' ||
      user.reviewerSlot === 3)
  );
}

export function isCommittedDecision(
  decision?: FindingReview['decision'] | null
): decision is 'approved' | 'rejected' {
  return decision === 'approved' || decision === 'rejected';
}

export function mergeFindingReview(
  existingReviews: FindingReview[],
  nextReview: FindingReview
): {
  reviews: FindingReview[];
  consensusStatus: ConsensusStatus;
  verificationStatus: VerificationStatus;
  finalReviewerId: string | null;
} {
  const reviews = [
    ...existingReviews.filter((r) => r.userId !== nextReview.userId),
    nextReview,
  ].sort((a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99));

  return {
    reviews,
    ...evaluateFindingConsensus(reviews),
  };
}

export function getFinalReview(
  reviews: FindingReview[]
): FindingReview | undefined {
  return reviews
    .filter(
      (review) =>
        (review.isFinalResolution || review.reviewerSlot === 3) &&
        isCommittedDecision(review.decision)
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export function evaluateFindingConsensus(reviews: FindingReview[]): {
  consensusStatus: ConsensusStatus;
  verificationStatus: VerificationStatus;
  finalReviewerId: string | null;
} {
  const finalRev = getFinalReview(reviews);
  if (finalRev) {
    return {
      consensusStatus: 'resolved',
      verificationStatus:
        finalRev.decision === 'approved' ? 'verified' : 'pending',
      finalReviewerId: finalRev.userId,
    };
  }

  const committedReviews = reviews.filter((review) =>
    isCommittedDecision(review.decision)
  );
  if (committedReviews.length === 0) {
    return {
      consensusStatus: 'pending',
      verificationStatus: 'pending',
      finalReviewerId: null,
    };
  }
  if (committedReviews.length === 1) {
    return {
      consensusStatus: 'partial',
      verificationStatus: 'pending',
      finalReviewerId: null,
    };
  }
  const [first] = committedReviews;
  const agreed = committedReviews.every(
    (review) =>
      review.decision === first.decision &&
      review.findingTextSnapshot.trim() === first.findingTextSnapshot.trim() &&
      review.abnormalityTagSnapshot.trim() ===
        first.abnormalityTagSnapshot.trim() &&
      boxesEqual(review.boxesSnapshot, first.boxesSnapshot)
  );

  if (agreed) {
    return {
      consensusStatus: 'agreed',
      verificationStatus:
        first.decision === 'approved' ? 'verified' : 'pending',
      finalReviewerId: null,
    };
  }

  return {
    consensusStatus: 'conflict',
    verificationStatus: 'pending',
    finalReviewerId: null,
  };
}

export function projectFindingForViewer(
  finding: ReferenceFinding,
  viewerUser?: Pick<AuthUser, 'id' | 'role' | 'reviewerSlot'> | null
): ReferenceFinding {
  if (!viewerUser || isAdjudicatorUser(viewerUser)) {
    return finding;
  }

  const myReview = (finding.reviews ?? []).find(
    (r) => r.userId === viewerUser.id
  );
  const baseText = finding.originalFindingText || finding.findingText;

  if (!myReview) {
    const mappedBase = mapAbnormalityTag(finding.abnormalityTag);
    return {
      ...finding,
      findingText: baseText,
      abnormalityTag: mappedBase.tag,
      abnormalityStatus: mappedBase.status,
      boxes: [],
      boxScores: [],
      boxCount: 0,
      doctorNote: '',
      verificationStatus: 'pending',
      consensusStatus: 'pending',
      finalReviewerId: null,
      reviews: [],
    };
  }

  const nextTag = myReview.abnormalityTagSnapshot || finding.abnormalityTag;
  const mapped = mapAbnormalityTag(nextTag);
  const nextBoxes = myReview.boxesSnapshot;
  const nextScores = nextBoxes.map((_, i) => finding.boxScores?.[i] ?? null);
  const committed = isCommittedDecision(myReview.decision);

  return {
    ...finding,
    findingText: myReview.findingTextSnapshot || baseText,
    abnormalityTag: mapped.tag,
    abnormalityStatus: mapped.status,
    boxes: nextBoxes,
    boxScores: nextScores,
    boxCount: nextBoxes.length,
    doctorNote: myReview.note,
    verificationStatus:
      myReview.decision === 'approved' ? 'verified' : 'pending',
    consensusStatus: committed ? 'partial' : 'pending',
    finalReviewerId: null,
    reviews: [myReview],
  };
}

export function findFindingMissingBoxes(
  findings: readonly ReferenceFinding[],
  user?: Pick<AuthUser, 'id'> | null
): ReferenceFinding | undefined {
  return findings.find((finding) => {
    if (!isFindingMissingRequiredBoxes(finding)) return false;
    const review = user
      ? finding.reviews?.find((r) => r.userId === user.id)
      : undefined;
    return review?.decision !== 'rejected';
  });
}

export function isFindingRejectedByViewer(
  finding: ReferenceFinding,
  viewer?: Pick<AuthUser, 'id' | 'role' | 'reviewerSlot'> | null
): boolean {
  if (!viewer) return false;
  if (isAdjudicatorUser(viewer))
    return getFinalReview(finding.reviews ?? [])?.decision === 'rejected';
  return (finding.reviews ?? []).some((review) => {
    const belongsToViewer = review.userId === viewer.id;
    return belongsToViewer && review.decision === 'rejected';
  });
}
