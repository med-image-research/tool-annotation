import 'server-only';
import { assertReviewerWrite } from '@/domain/findings/adjudication';
import { applyFindingPatch } from '@/domain/findings/finding-updates';
import { createReviewSnapshot } from '@/domain/findings/review-snapshots';
import { hasDatabase } from '@/server/persistence/storage';
import { mapAbnormalityTag } from '@/domain/findings/abnormality';
import { normalizeBox, normalizeBoxScore } from '@/domain/annotations/bbox';
import {
  isAdjudicatorUser,
  mergeFindingReview,
  projectFindingForViewer,
} from '@/domain/findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type { BoundingBox } from '@/lib/types/geometry';
import type { CaseSummary } from '@/lib/types/cases';
import type { FindingMutationResponse } from '@/lib/types/api';
import type {
  FindingPatchInput,
  FindingReview,
  ReferenceFinding,
} from '@/lib/types/findings';
import { recomputeCaseSummaryInDb } from '@/server/cases/persistence/case-summaries.repository';
import {
  deleteLocalFinding,
  getLocalFindingsForExport,
  updateLocalFinding,
} from '@/server/persistence/local/local-store';
import {
  clearsRequiredBoxes,
  resolveReviewDecisionForPatch,
} from '@/domain/findings/finding-review';
import { listFindingReviews } from './persistence/reviews.repository';
import {
  deleteStoredFinding,
  getStoredFinding,
  listStoredFindingsForExport,
  saveFindingState,
  type FindingStateUpdate,
} from './persistence/findings.repository';

export async function updateFinding(
  id: string,
  patch: FindingPatchInput,
  user?: AuthUser | null
): Promise<FindingMutationResponse | null> {
  assertReviewerWrite(user);
  const sanitizedBoxes = patch.boxes
    ? patch.boxes
        .map((b) => normalizeBox(b))
        .filter((b): b is BoundingBox => b !== null)
    : undefined;
  const now = new Date();
  const nowIso = now.toISOString();

  if (!hasDatabase()) {
    return updateLocalFinding(id, patch, sanitizedBoxes, nowIso, user);
  }

  const [current, existingRevRows] = await Promise.all([
    getStoredFinding(id),
    listFindingReviews({ findingId: id }),
  ]);
  if (!current) return null;
  let reviews = existingRevRows;

  if (user && !isAdjudicatorUser(user)) {
    const projection = applyFindingPatch(
      projectFindingForViewer({ ...current, reviews }, user),
      { ...patch, boxes: sanitizedBoxes },
      user,
      nowIso
    );
    const myReview = projection.reviews?.find(
      (review) => review.userId === user.id
    );
    if (!myReview) throw new Error('Reviewer patch did not produce a review');

    const merged = mergeFindingReview(reviews, myReview);
    reviews = merged.reviews;

    const shouldSyncGroundTruth = merged.consensusStatus === 'agreed';
    const updateValues: FindingStateUpdate = {
      verificationStatus: merged.verificationStatus,
      consensusStatus: merged.consensusStatus,
      finalReviewerId: merged.finalReviewerId,
    };
    if (shouldSyncGroundTruth) {
      updateValues.boxes = projection.boxes;
      updateValues.boxScores = projection.boxScores;
      updateValues.boxCount = projection.boxes.length;
      updateValues.findingText = projection.findingText;
      updateValues.abnormalityTag = projection.abnormalityTag;
      updateValues.abnormalityStatus = projection.abnormalityStatus;
      updateValues.doctorNote = projection.doctorNote;
    }

    const updated = await saveFindingState(id, updateValues, now, myReview);
    const caseSummary = await recomputeCaseSummaryInDb(
      current.imageId,
      null,
      user
    );
    updated.boxScores = projection.boxScores;
    updated.reviews = reviews;
    return { finding: projectFindingForViewer(updated, user), caseSummary };
  }

  const nextBoxes = sanitizedBoxes ?? current.boxes;
  const nextScores =
    patch.boxScores !== undefined
      ? nextBoxes.map((_, i) => normalizeBoxScore(patch.boxScores?.[i] ?? null))
      : sanitizedBoxes !== undefined
        ? nextBoxes.map((_, i) => current.boxScores[i] ?? null)
        : current.boxScores;

  const nextFindingText =
    patch.findingText !== undefined
      ? patch.findingText.trim() || current.findingText
      : current.findingText;

  const mappedTag =
    patch.abnormalityTag !== undefined
      ? mapAbnormalityTag(patch.abnormalityTag)
      : { tag: current.abnormalityTag, status: current.abnormalityStatus };

  const nextDoctorNote =
    patch.doctorNote !== undefined ? patch.doctorNote : current.doctorNote;

  let nextVerification = patch.verificationStatus ?? current.verificationStatus;
  let nextConsensus = current.consensusStatus;
  let nextFinalReviewerId = current.finalReviewerId;
  let resolvedByUserId: string | null = null;

  const existingReview = user
    ? reviews.find((r) => r.userId === user.id)
    : undefined;
  const emptiedAbnormalBoxes = clearsRequiredBoxes(patch, {
    boxes: nextBoxes,
    abnormalityStatus: mappedTag.status,
  });
  const shouldUpsertReview = Boolean(
    user &&
    (patch.reviewDecision !== undefined ||
      patch.isFinalResolution ||
      patch.boxes !== undefined ||
      patch.findingText !== undefined ||
      patch.abnormalityTag !== undefined)
  );
  const decision = resolveReviewDecisionForPatch(
    patch,
    existingReview?.decision,
    patch.isFinalResolution ? 'approved' : (existingReview?.decision ?? 'draft')
  );
  if (!user && emptiedAbnormalBoxes && patch.verificationStatus === undefined) {
    nextVerification = 'pending';
  }
  const isFinal = Boolean(
    user &&
    decision !== 'draft' &&
    (patch.isFinalResolution || isAdjudicatorUser(user))
  );

  let nextReview: FindingReview | undefined;
  if (shouldUpsertReview && user) {
    nextReview = createReviewSnapshot(
      {
        ...current,
        boxes: nextBoxes,
        findingText: nextFindingText,
        abnormalityTag: mappedTag.tag,
        doctorNote: nextDoctorNote,
        reviews,
      },
      user,
      decision,
      isFinal,
      nowIso
    );
    const merged = mergeFindingReview(reviews, nextReview);
    reviews = merged.reviews;
    nextConsensus = merged.consensusStatus;
    nextVerification = merged.verificationStatus;
    nextFinalReviewerId = merged.finalReviewerId;
    if (isFinal) resolvedByUserId = user.id;
  }

  const updated = await saveFindingState(
    id,
    {
      boxes: nextBoxes,
      boxScores: nextScores,
      boxCount: nextBoxes.length,
      findingText: nextFindingText,
      abnormalityTag: mappedTag.tag,
      abnormalityStatus: mappedTag.status,
      verificationStatus: nextVerification,
      consensusStatus: nextConsensus,
      finalReviewerId: nextFinalReviewerId,
      doctorNote: nextDoctorNote,
    },
    now,
    nextReview
  );
  const caseSummary = await recomputeCaseSummaryInDb(
    current.imageId,
    resolvedByUserId
  );

  updated.reviews = reviews;
  return { finding: updated, caseSummary };
}

export async function deleteFinding(
  id: string,
  viewer?: AuthUser | null
): Promise<{ imageId: string; caseSummary: CaseSummary | null } | null> {
  assertReviewerWrite(viewer);
  if (!hasDatabase()) {
    return deleteLocalFinding(id, viewer);
  }

  const imageId = await deleteStoredFinding(id);
  if (!imageId) return null;
  const caseSummary = await recomputeCaseSummaryInDb(imageId, null, viewer);
  return { imageId, caseSummary };
}

export async function getAllFindingsForExport(): Promise<
  Array<ReferenceFinding & { split: string }>
> {
  if (!hasDatabase()) {
    return getLocalFindingsForExport();
  }

  return listStoredFindingsForExport();
}
