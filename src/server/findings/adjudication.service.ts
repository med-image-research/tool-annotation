import 'server-only';
import {
  acceptReviewerOpinion,
  ReviewPermissionError,
} from '@/domain/findings/adjudication';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type { FindingMutationResponse } from '@/lib/types/api';
import { hasDatabase } from '@/server/persistence/storage';
import { adjudicateLocalFinding } from '@/server/persistence/local/local-store';
import { recomputeCaseSummaryInDb } from '@/server/cases/persistence/case-summaries.repository';
import { listFindingReviews } from './persistence/reviews.repository';
import {
  getStoredFinding,
  saveFindingState,
} from './persistence/findings.repository';

export async function adjudicateFinding(
  id: string,
  reviewerId: string,
  user: AuthUser,
  reviewUpdatedAt: string
): Promise<FindingMutationResponse | null> {
  if (!isAdjudicatorUser(user))
    throw new ReviewPermissionError('Chỉ adjudicator được duyệt đánh giá.');
  const now = new Date();
  if (!hasDatabase())
    return adjudicateLocalFinding(
      id,
      reviewerId,
      user,
      now.toISOString(),
      reviewUpdatedAt
    );
  const [current, reviews] = await Promise.all([
    getStoredFinding(id),
    listFindingReviews({ findingId: id }),
  ]);
  if (!current) return null;
  const accepted = acceptReviewerOpinion(
    { ...current, reviews },
    reviewerId,
    user,
    now.toISOString(),
    reviewUpdatedAt
  );
  const {
    boxes,
    boxScores,
    boxCount,
    findingText,
    abnormalityTag,
    abnormalityStatus,
    doctorNote,
    verificationStatus,
    consensusStatus,
    finalReviewerId,
  } = accepted;
  const finalReview = accepted.reviews!.find(
    (review) => review.userId === user.id
  )!;
  const saved = await saveFindingState(
    id,
    {
      boxes,
      boxScores,
      boxCount,
      findingText,
      abnormalityTag,
      abnormalityStatus,
      doctorNote,
      verificationStatus,
      consensusStatus,
      finalReviewerId,
    },
    now,
    finalReview
  );
  const caseSummary = await recomputeCaseSummaryInDb(
    current.imageId,
    user.id,
    user
  );
  return { finding: { ...saved, reviews: accepted.reviews }, caseSummary };
}
