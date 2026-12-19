import 'server-only';
import {
  acceptReviewerOpinion,
  rejectReviewerOpinion,
  ReviewPermissionError,
} from '@/domain/findings/adjudication';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import type { AdjudicationAction, ReviewVersion } from '@/lib/types/findings';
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
  reviewUpdatedAt: string,
  action: AdjudicationAction = 'accept',
  peers?: ReviewVersion[]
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
      reviewUpdatedAt,
      action,
      peers
    );
  const [current, reviews] = await Promise.all([
    getStoredFinding(id),
    listFindingReviews({ findingId: id }),
  ]);
  if (!current) return null;
  const stored = { ...current, reviews };
  const decide =
    action === 'reject' ? rejectReviewerOpinion : acceptReviewerOpinion;
  const adjudicated = decide(
    stored,
    reviewerId,
    user,
    now.toISOString(),
    reviewUpdatedAt,
    peers
  );
  if (adjudicated === stored) {
    return {
      finding: stored,
      caseSummary: await recomputeCaseSummaryInDb(current.imageId, null, user),
    };
  }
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
  } = adjudicated;
  const adjudicatorReview = adjudicated.reviews?.find(
    (review) => review.userId === user.id
  );
  if (!adjudicatorReview)
    throw new Error('Missing adjudicator review after decision.');
  const consensus = { verificationStatus, consensusStatus, finalReviewerId };
  const reopening =
    stored.consensusStatus === 'resolved' && consensusStatus !== 'resolved';
  const saved = await saveFindingState(
    id,
    action === 'accept'
      ? {
          boxes,
          boxScores,
          boxCount,
          findingText,
          abnormalityTag,
          abnormalityStatus,
          doctorNote,
          ...consensus,
        }
      : reopening
        ? consensus
        : {},
    now,
    adjudicatorReview
  );
  const caseSummary = await recomputeCaseSummaryInDb(
    current.imageId,
    action === 'accept' ? user.id : null,
    user
  );
  return { finding: { ...saved, reviews: adjudicated.reviews }, caseSummary };
}
