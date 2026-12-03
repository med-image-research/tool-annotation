import { resolveReviewDecisionForPatch } from './finding-review';
import { mapAbnormalityTag } from './abnormality';
import { isAdjudicatorUser, mergeFindingReview, projectFindingForViewer } from './consensus';
import type {
  AuthUser,
  BoundingBox,
  FindingPatchInput,
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types';

function buildOptimisticReview(params: {
  existingReviews: FindingReview[];
  currentUser: AuthUser;
  findingId: string;
  imageId: string;
  decision: 'approved' | 'rejected' | 'draft';
  findingText: string;
  abnormalityTag: string;
  boxes: BoundingBox[];
  note: string;
  isFinal: boolean;
  nowIso: string;
}): FindingReview {
  return {
    id:
      params.existingReviews.find((r) => r.userId === params.currentUser.id)
        ?.id ?? 0,
    findingId: params.findingId,
    imageId: params.imageId,
    userId: params.currentUser.id,
    username: params.currentUser.username,
    displayName: params.currentUser.displayName,
    reviewerSlot: params.currentUser.reviewerSlot,
    decision: params.decision,
    findingTextSnapshot: params.findingText,
    abnormalityTagSnapshot: params.abnormalityTag,
    boxesSnapshot: params.boxes,
    note: params.note,
    isFinalResolution: params.isFinal,
    updatedAt: params.nowIso,
  };
}

export function applyOptimisticFindingPatch(
  f: ReferenceFinding,
  patch: FindingPatchInput,
  currentUser: AuthUser,
  nowIso: string
): ReferenceFinding {
  const findingId = f.id;
  const imageId = f.imageId;

  const nextBoxes = patch.boxes ?? f.boxes;
  const nextScores =
    patch.boxScores ?? nextBoxes.map((_, i) => f.boxScores?.[i] ?? null);
  const nextText = patch.findingText?.trim() || f.findingText;
  const mappedTag = patch.abnormalityTag
    ? mapAbnormalityTag(patch.abnormalityTag)
    : { tag: f.abnormalityTag, status: f.abnormalityStatus };
  const nextNote =
    patch.doctorNote !== undefined ? patch.doctorNote : f.doctorNote;

  let nextReviews = f.reviews ?? [];
  let nextConsensus = f.consensusStatus;
  let nextVerification = patch.verificationStatus ?? f.verificationStatus;
  let nextFinalReviewer = f.finalReviewerId;

  const isFinal = Boolean(
    patch.reviewDecision !== 'draft' &&
      (patch.isFinalResolution || isAdjudicatorUser(currentUser))
  );
  const myPrevRev = nextReviews.find((r) => r.userId === currentUser.id);
  const fallbackDecision = patch.isFinalResolution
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
    const optRev = buildOptimisticReview({
      existingReviews: nextReviews,
      currentUser,
      findingId,
      imageId,
      decision: nextDecision,
      findingText: nextText,
      abnormalityTag: mappedTag.tag,
      boxes: nextBoxes,
      note: nextNote,
      isFinal: effectiveIsFinal,
      nowIso,
    });
    const merged = mergeFindingReview(nextReviews, optRev);
    nextReviews = merged.reviews;
    nextConsensus = merged.consensusStatus;
    nextVerification = merged.verificationStatus;
    nextFinalReviewer = merged.finalReviewerId;
  }

  const optimisticFinding: ReferenceFinding = {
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

  return projectFindingForViewer(optimisticFinding, currentUser);
}

export function applyOptimisticCaseVerification(
  f: ReferenceFinding,
  verificationStatus: VerificationStatus,
  currentUser: AuthUser,
  nowIso: string
): ReferenceFinding {
  const imageId = f.imageId;
  const isFinal = isAdjudicatorUser(currentUser);

  const existingReviews = f.reviews ?? [];
  const myPrevRev = existingReviews.find((r) => r.userId === currentUser.id);
  const decision: FindingReview['decision'] =
    !isFinal && myPrevRev?.decision === 'rejected'
      ? 'rejected'
      : verificationStatus === 'verified'
        ? 'approved'
        : 'rejected';
  const optRev = buildOptimisticReview({
    existingReviews,
    currentUser,
    findingId: f.id,
    imageId,
    decision,
    findingText: f.findingText,
    abnormalityTag: f.abnormalityTag,
    boxes: f.boxes,
    note: f.doctorNote,
    isFinal,
    nowIso,
  });
  const merged = mergeFindingReview(existingReviews, optRev);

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
