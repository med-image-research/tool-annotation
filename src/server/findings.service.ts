import 'server-only';
import { asc, eq, sql } from 'drizzle-orm';
import { getDb, hasDatabase } from '@/db';
import { cases, findingReviews, referenceFindings, users } from '@/db/schema';
import { mapAbnormalityTag } from '@/domain/abnormality';
import { normalizeBox, normalizeBoxScore } from '@/domain/bbox';
import { evaluateFindingConsensus } from '@/domain/consensus';
import type {
  AuthUser,
  BoundingBox,
  CaseSummary,
  FindingMutationResponse,
  FindingPatchInput,
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types';
import { recomputeCaseSummaryInDb } from './cases.service';
import {
  getLocalFindingsForExport,
  updateLocalFinding,
  verifyLocalCaseFindings,
} from './local-store';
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

  const shouldUpsertReview = Boolean(
    user && (patch.reviewDecision !== undefined || patch.isFinalResolution)
  );
  const decision = patch.reviewDecision ?? 'approved';
  const isFinal = Boolean(
    user && (patch.isFinalResolution || user.role === 'adjudicator' || user.reviewerSlot === 3)
  );

  if (shouldUpsertReview && user) {
    const nextReview: FindingReview = {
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
    reviews = [...reviews.filter((r) => r.userId !== user.id), nextReview].sort(
      (a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99)
    );

    const evaluated = evaluateFindingConsensus(reviews);
    nextConsensus = evaluated.consensusStatus;
    nextVerification = evaluated.verificationStatus;
    nextFinalReviewerId = evaluated.finalReviewerId;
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

  const upsertReviewPromise =
    shouldUpsertReview && user
      ? db
          .insert(findingReviews)
          .values({
            findingId: id,
            imageId: current.imageId,
            userId: user.id,
            decision,
            findingTextSnapshot: nextFindingText,
            abnormalityTagSnapshot: mappedTag.tag,
            boxesSnapshot: nextBoxes,
            note: nextDoctorNote,
            isFinalResolution: isFinal,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [findingReviews.findingId, findingReviews.userId],
            set: {
              decision,
              findingTextSnapshot: nextFindingText,
              abnormalityTagSnapshot: mappedTag.tag,
              boxesSnapshot: nextBoxes,
              note: nextDoctorNote,
              isFinalResolution: isFinal,
              updatedAt: now,
            },
          })
      : Promise.resolve();

  const [updatedRows] = await Promise.all([updateFindingPromise, upsertReviewPromise]);
  const caseSummary = await recomputeCaseSummaryInDb(current.imageId, resolvedByUserId);

  const updated = mapFindingEntity(updatedRows[0]);
  updated.reviews = reviews;
  return { finding: updated, caseSummary };
}

export async function verifyCaseFindings(
  imageId: string,
  verificationStatus: VerificationStatus,
  user?: AuthUser | null
): Promise<{ findings: ReferenceFinding[]; caseSummary: CaseSummary | null }> {
  const now = new Date();
  const nowIso = now.toISOString();

  if (!hasDatabase()) {
    return verifyLocalCaseFindings(imageId, verificationStatus, nowIso);
  }

  const db = getDb();
  const [currentRows, existingRevRows] = await Promise.all([
    db
      .select()
      .from(referenceFindings)
      .where(eq(referenceFindings.imageId, imageId))
      .orderBy(asc(referenceFindings.rfIndex), asc(referenceFindings.id)),
    db
      .select({
        review: findingReviews,
        username: users.username,
        displayName: users.displayName,
        reviewerSlot: users.reviewerSlot,
      })
      .from(findingReviews)
      .innerJoin(users, eq(users.id, findingReviews.userId))
      .where(eq(findingReviews.imageId, imageId)),
  ]);

  const currentFindings = currentRows.map((r) => mapFindingEntity(r));

  if (user && currentFindings.length > 0) {
    const decision = verificationStatus === 'verified' ? 'approved' : 'rejected';
    const isFinal = user.role === 'adjudicator' || user.reviewerSlot === 3;

    const byFinding = new Map<string, FindingReview[]>();
    for (const r of existingRevRows) {
      const mapped = mapReviewJoinRow(r);
      if (mapped.userId === user.id) continue;
      const arr = byFinding.get(mapped.findingId) ?? [];
      arr.push(mapped);
      byFinding.set(mapped.findingId, arr);
    }

    const reviewValues = currentFindings.map((f) => {
      const nextRev: FindingReview = {
        id: 0,
        findingId: f.id,
        imageId,
        userId: user.id,
        username: user.username,
        displayName: user.displayName,
        reviewerSlot: user.reviewerSlot,
        decision,
        findingTextSnapshot: f.findingText,
        abnormalityTagSnapshot: f.abnormalityTag,
        boxesSnapshot: f.boxes,
        note: f.doctorNote,
        isFinalResolution: isFinal,
        updatedAt: nowIso,
      };
      const merged = [...(byFinding.get(f.id) ?? []), nextRev].sort(
        (a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99)
      );
      byFinding.set(f.id, merged);

      return {
        findingId: f.id,
        imageId,
        userId: user.id,
        decision,
        findingTextSnapshot: f.findingText,
        abnormalityTagSnapshot: f.abnormalityTag,
        boxesSnapshot: f.boxes,
        note: f.doctorNote,
        isFinalResolution: isFinal,
        updatedAt: now,
      };
    });

    const rfPayload = JSON.stringify(
      currentFindings.map((f) => {
        const evaluated = evaluateFindingConsensus(byFinding.get(f.id) ?? []);
        return {
          id: f.id,
          verification_status: evaluated.verificationStatus,
          consensus_status: evaluated.consensusStatus,
          final_reviewer_id: evaluated.finalReviewerId,
        };
      })
    );

    await Promise.all([
      db
        .insert(findingReviews)
        .values(reviewValues)
        .onConflictDoUpdate({
          target: [findingReviews.findingId, findingReviews.userId],
          set: {
            decision: sql`excluded.decision`,
            findingTextSnapshot: sql`excluded.finding_text_snapshot`,
            abnormalityTagSnapshot: sql`excluded.abnormality_tag_snapshot`,
            boxesSnapshot: sql`excluded.boxes_snapshot`,
            note: sql`excluded.note`,
            isFinalResolution: sql`excluded.is_final_resolution`,
            updatedAt: now,
          },
        }),
      db.execute(sql`
        UPDATE reference_findings rf
        SET
          verification_status = x.verification_status,
          consensus_status = x.consensus_status,
          final_reviewer_id = x.final_reviewer_id,
          updated_at = ${nowIso}::timestamptz
        FROM jsonb_to_recordset(${rfPayload}::jsonb) AS x(
          id text,
          verification_status text,
          consensus_status text,
          final_reviewer_id text
        )
        WHERE rf.id = x.id
      `),
    ]);

    const [updatedRows, caseSummary] = await Promise.all([
      db
        .select()
        .from(referenceFindings)
        .where(eq(referenceFindings.imageId, imageId))
        .orderBy(asc(referenceFindings.rfIndex), asc(referenceFindings.id)),
      recomputeCaseSummaryInDb(imageId, isFinal ? user.id : null),
    ]);

    const findings = updatedRows.map((r) => {
      const f = mapFindingEntity(r);
      f.reviews = byFinding.get(f.id) ?? [];
      return f;
    });

    return { findings, caseSummary };
  }

  await db
    .update(referenceFindings)
    .set({ verificationStatus, updatedAt: now })
    .where(eq(referenceFindings.imageId, imageId));

  const [updatedRows, caseSummary] = await Promise.all([
    db
      .select()
      .from(referenceFindings)
      .where(eq(referenceFindings.imageId, imageId))
      .orderBy(asc(referenceFindings.rfIndex), asc(referenceFindings.id)),
    recomputeCaseSummaryInDb(imageId),
  ]);

  return {
    findings: updatedRows.map((r) => mapFindingEntity(r)),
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
      imageUrl: cases.imageUrl,
    })
    .from(referenceFindings)
    .innerJoin(cases, eq(cases.imageId, referenceFindings.imageId))
    .orderBy(
      asc(referenceFindings.imageId),
      asc(referenceFindings.rfIndex),
      asc(referenceFindings.id)
    );

  return rows.map((r) => ({
    ...mapFindingEntity(r.finding, r.imageUrl),
    split: r.split,
  }));
}
