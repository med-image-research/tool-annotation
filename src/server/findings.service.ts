import 'server-only';
import { asc, eq, sql } from 'drizzle-orm';
import { getDb, hasDatabase } from '@/db';
import { cases, findingReviews, modelInferences, referenceFindings, users } from '@/db/schema';
import { mapAbnormalityTag } from '@/domain/abnormality';
import { normalizeBox, normalizeBoxScore } from '@/domain/bbox';
import {
  isAdjudicatorUser,
  mergeFindingReview,
  projectFindingForViewer,
} from '@/domain/consensus';
import type {
  AuthUser,
  BoundingBox,
  CaseSummary,
  FindingMutationResponse,
  FindingPatchInput,
  FindingReview,
  ReferenceFinding,
} from '@/lib/types';
import { recomputeCaseSummaryInDb } from './cases.service';
import {
  deleteLocalFinding,
  getLocalFindingsForExport,
  updateLocalFinding,
} from './local-store';
import { clearsRequiredBoxes, resolveReviewDecisionForPatch } from '@/domain/finding-review';
import { upsertFindingReview } from './reviews.repository';
import { mapFindingEntity, mapReviewJoinRow } from './mappers';

export async function updateFinding(
  id: string,
  patch: FindingPatchInput,
  user?: AuthUser | null
): Promise<FindingMutationResponse | null> {
  const sanitizedBoxes = patch.boxes
    ? patch.boxes.map((b) => normalizeBox(b)).filter((b): b is BoundingBox => b !== null)
    : undefined;
  const now = new Date();
  const nowIso = now.toISOString();

  if (!hasDatabase()) {
    return updateLocalFinding(id, patch, sanitizedBoxes, nowIso);
  }

  const db = getDb();
  const [existingRows, existingRevRows] = await Promise.all([
    db.select().from(referenceFindings).where(eq(referenceFindings.id, id)).limit(1),
    db
      .select({
        review: findingReviews,
        username: users.username,
        displayName: users.displayName,
        reviewerSlot: users.reviewerSlot,
      })
      .from(findingReviews)
      .innerJoin(users, eq(users.id, findingReviews.userId))
      .where(eq(findingReviews.findingId, id))
      .orderBy(sql`COALESCE(${users.reviewerSlot}, 99) ASC`),
  ]);

  if (existingRows.length === 0) return null;
  const current = mapFindingEntity(existingRows[0]);
  let reviews = existingRevRows.map(mapReviewJoinRow);

  if (user && !isAdjudicatorUser(user)) {
    const existingMyRev = reviews.find((r) => r.userId === user.id);
    const baseBoxes = existingMyRev ? existingMyRev.boxesSnapshot : [];
    const baseScores = existingMyRev
      ? existingMyRev.boxesSnapshot.map((_, i) => current.boxScores[i] ?? null)
      : [];
    const baseText =
      existingMyRev?.findingTextSnapshot || current.originalFindingText || current.findingText;
    const baseTag = existingMyRev?.abnormalityTagSnapshot || current.abnormalityTag;
    const baseNote = existingMyRev?.note ?? '';
    const baseDecision = existingMyRev?.decision ?? 'draft';

    const myBoxes = sanitizedBoxes ?? baseBoxes;
    const myScores =
      patch.boxScores !== undefined
        ? myBoxes.map((_, i) => normalizeBoxScore(patch.boxScores?.[i] ?? null))
        : sanitizedBoxes !== undefined
          ? myBoxes.map((_, i) => baseScores[i] ?? null)
          : baseScores;
    const myText =
      patch.findingText !== undefined ? patch.findingText.trim() || baseText : baseText;
    const mappedTag =
      patch.abnormalityTag !== undefined
        ? mapAbnormalityTag(patch.abnormalityTag)
        : mapAbnormalityTag(baseTag);
    const myNote = patch.doctorNote !== undefined ? patch.doctorNote : baseNote;
    const myDecision = resolveReviewDecisionForPatch(
      patch,
      baseDecision,
      { boxes: myBoxes, abnormalityStatus: mappedTag.status },
      baseDecision
    );

    const myReview: FindingReview = {
      id: existingMyRev?.id ?? 0,
      findingId: id,
      imageId: current.imageId,
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      reviewerSlot: user.reviewerSlot,
      decision: myDecision,
      findingTextSnapshot: myText,
      abnormalityTagSnapshot: mappedTag.tag,
      boxesSnapshot: myBoxes,
      note: myNote,
      isFinalResolution: false,
      updatedAt: nowIso,
    };

    const merged = mergeFindingReview(reviews, myReview);
    reviews = merged.reviews;

    const shouldSyncGroundTruth = merged.consensusStatus === 'agreed';
    const updateValues: Partial<typeof referenceFindings.$inferInsert> = {
      verificationStatus: merged.verificationStatus,
      consensusStatus: merged.consensusStatus,
      finalReviewerId: merged.finalReviewerId,
      updatedAt: now,
    };
    if (shouldSyncGroundTruth) {
      updateValues.boxes = myBoxes;
      updateValues.boxScores = myScores;
      updateValues.boxCount = myBoxes.length;
      updateValues.findingText = myText;
      updateValues.abnormalityTag = mappedTag.tag;
      updateValues.abnormalityStatus = mappedTag.status;
      updateValues.doctorNote = myNote;
    }

    const [updatedRows] = await Promise.all([
      db
        .update(referenceFindings)
        .set(updateValues)
        .where(eq(referenceFindings.id, id))
        .returning(),
      upsertFindingReview(myReview, now),
    ]);

    const caseSummary = await recomputeCaseSummaryInDb(current.imageId, null);
    const updated = mapFindingEntity(updatedRows[0]);
    updated.boxScores = myScores;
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

  const existingR3 = user ? reviews.find((r) => r.userId === user.id) : undefined;
  const emptiedAbnormalBoxes = clearsRequiredBoxes(patch, {
    boxes: nextBoxes,
    abnormalityStatus: mappedTag.status,
  });
  const shouldUpsertReview = Boolean(
    user &&
      (patch.reviewDecision !== undefined ||
        patch.isFinalResolution ||
        (emptiedAbnormalBoxes && existingR3?.decision === 'approved'))
  );
  const decision = resolveReviewDecisionForPatch(
    patch,
    existingR3?.decision,
    { boxes: nextBoxes, abnormalityStatus: mappedTag.status },
    'approved'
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
    nextReview = {
      id: reviews.find((r) => r.userId === user.id)?.id ?? 0,
      findingId: id,
      imageId: current.imageId,
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      reviewerSlot: user.reviewerSlot,
      decision,
      findingTextSnapshot: nextFindingText,
      abnormalityTagSnapshot: mappedTag.tag,
      boxesSnapshot: nextBoxes,
      note: nextDoctorNote,
      isFinalResolution: isFinal,
      updatedAt: nowIso,
    };
    const merged = mergeFindingReview(reviews, nextReview);
    reviews = merged.reviews;
    nextConsensus = merged.consensusStatus;
    nextVerification = merged.verificationStatus;
    nextFinalReviewerId = merged.finalReviewerId;
    if (isFinal) resolvedByUserId = user.id;
  }

  const updateFindingPromise = db
    .update(referenceFindings)
    .set({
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
      updatedAt: now,
    })
    .where(eq(referenceFindings.id, id))
    .returning();

  const upsertReviewPromise = nextReview
    ? upsertFindingReview(nextReview, now)
    : Promise.resolve();

  const [updatedRows] = await Promise.all([updateFindingPromise, upsertReviewPromise]);
  const caseSummary = await recomputeCaseSummaryInDb(current.imageId, resolvedByUserId);

  const updated = mapFindingEntity(updatedRows[0]);
  updated.reviews = reviews;
  return { finding: updated, caseSummary };
}

export async function deleteFinding(
  id: string
): Promise<{ imageId: string; caseSummary: CaseSummary | null } | null> {
  if (!hasDatabase()) {
    return deleteLocalFinding(id);
  }

  const db = getDb();
  const [target] = await db
    .select({ id: referenceFindings.id, imageId: referenceFindings.imageId })
    .from(referenceFindings)
    .where(eq(referenceFindings.id, id))
    .limit(1);

  if (!target) return null;

  await db.delete(modelInferences).where(eq(modelInferences.findingId, id));
  await db.delete(referenceFindings).where(eq(referenceFindings.id, id));

  const caseSummary = await recomputeCaseSummaryInDb(target.imageId);
  return {
    imageId: target.imageId,
    caseSummary,
  };
}

export async function getAllFindingsForExport(): Promise<
  Array<ReferenceFinding & { split: string }>
> {
  if (!hasDatabase()) {
    return getLocalFindingsForExport();
  }

  const db = getDb();
  const rows = await db
    .select({
      finding: referenceFindings,
      split: cases.split,
    })
    .from(referenceFindings)
    .innerJoin(cases, eq(cases.imageId, referenceFindings.imageId))
    .orderBy(
      asc(referenceFindings.imageId),
      asc(referenceFindings.rfIndex),
      asc(referenceFindings.id)
    );

  return rows.map((r) => ({
    ...mapFindingEntity(r.finding),
    split: r.split,
  }));
}
