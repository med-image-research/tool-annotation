import { resolveReviewDecisionForPatch } from './finding-review';
import { normalizeBoxScore } from '../annotations/bbox';
import {
  createReviewSnapshot,
  createCaseReviewSnapshot,
} from './review-snapshots';
import { mapAbnormalityTag } from './abnormality';
import {
  isAdjudicatorUser,
  mergeFindingReview,
  projectFindingForViewer,
} from './consensus';
import type { AuthUser } from '@/lib/types/auth';
import type {
  FindingPatchInput,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';

export function applyFindingPatch(
  f: ReferenceFinding,
  patch: FindingPatchInput,
  currentUser: AuthUser,
  nowIso: string
): ReferenceFinding {
  const nextBoxes = patch.boxes ?? f.boxes;
  const nextScores = nextBoxes.map((_, index) =>
    normalizeBoxScore(
      patch.boxScores !== undefined
        ? patch.boxScores[index]
        : f.boxScores?.[index]
    )
  );
  const nextText = patch.findingText?.trim() || f.findingText;
  const mappedTag =
    patch.abnormalityTag !== undefined
      ? mapAbnormalityTag(patch.abnormalityTag)
      : { tag: f.abnormalityTag, status: f.abnormalityStatus };
  const nextNote =
    patch.doctorNote !== undefined ? patch.doctorNote : f.doctorNote;

  let nextReviews = f.reviews ?? [];
  let nextConsensus = f.consensusStatus;
  let nextVerification = patch.verificationStatus ?? f.verificationStatus;
  let nextFinalReviewer = f.finalReviewerId;

  const isFinal = Boolean(
    patch.reviewDecision !== 'draft' && isAdjudicatorUser(currentUser)
  );
  const myPrevRev = nextReviews.find((r) => r.userId === currentUser.id);
  const fallbackDecision =
    patch.isFinalResolution && isAdjudicatorUser(currentUser)
      ? 'approved'
      : !isFinal
        ? (myPrevRev?.decision ?? 'draft')
        : undefined;
  const nextDecision = resolveReviewDecisionForPatch(
    patch,
    myPrevRev?.decision,
    { boxes: nextBoxes, abnormalityStatus: mappedTag.status },
    fallbackDecision
  );
  const effectiveIsFinal = nextDecision === 'draft' ? false : isFinal;

  if (nextDecision !== undefined) {
    const review = createReviewSnapshot(
      {
        ...f,
        findingText: nextText,
        abnormalityTag: mappedTag.tag,
        boxes: nextBoxes,
        doctorNote: nextNote,
      },
      currentUser,
      nextDecision,
      effectiveIsFinal,
      nowIso
    );
    const merged = mergeFindingReview(nextReviews, review);
    nextReviews = merged.reviews;
    nextConsensus = merged.consensusStatus;
    nextVerification = merged.verificationStatus;
    nextFinalReviewer = merged.finalReviewerId;
  }

  const updatedFinding: ReferenceFinding = {
    ...f,
    boxes: nextBoxes,
    boxScores: nextScores,
    boxCount: nextBoxes.length,
    findingText: nextText,
    abnormalityTag: mappedTag.tag,
    abnormalityStatus: mappedTag.status,
    doctorNote: nextNote,
    reviews: nextReviews,
    consensusStatus: nextConsensus,
    verificationStatus: nextVerification,
    finalReviewerId: nextFinalReviewer,
    updatedAt: nowIso,
  };

  return projectFindingForViewer(updatedFinding, currentUser);
}

export function applyCaseVerification(
  f: ReferenceFinding,
  verificationStatus: VerificationStatus,
  currentUser: AuthUser,
  nowIso: string
): ReferenceFinding {
  const review = createCaseReviewSnapshot(
    f,
    verificationStatus,
    currentUser,
    nowIso
  );
  const merged = mergeFindingReview(f.reviews ?? [], review);

  return projectFindingForViewer(
    {
      ...f,
      reviews: merged.reviews,
      consensusStatus: merged.consensusStatus,
      verificationStatus: merged.verificationStatus,
      finalReviewerId: merged.finalReviewerId,
      updatedAt: nowIso,
    },
    currentUser
  );
}
