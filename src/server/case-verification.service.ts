import 'server-only';
import { asc, eq, sql } from 'drizzle-orm';
import { getDb, hasDatabase } from '@/db';
import { findingReviews, referenceFindings, users } from '@/db/schema';
import { mapAbnormalityTag } from '@/domain/abnormality';
import {
  evaluateFindingConsensus,
  isAdjudicatorUser,
  mergeFindingReview,
  projectFindingForViewer,
} from '@/domain/consensus';
import type {
  AuthUser,
  CaseSummary,
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types';
import { recomputeCaseSummaryInDb } from './cases.service';
import { verifyLocalCaseFindings } from './local-store';
import { mapFindingEntity, mapReviewJoinRow } from './mappers';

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
    const isFinal = isAdjudicatorUser(user);

    const byFinding = new Map<string, FindingReview[]>();
    for (const r of existingRevRows) {
      const mapped = mapReviewJoinRow(r);
      const arr = byFinding.get(mapped.findingId) ?? [];
      arr.push(mapped);
      byFinding.set(mapped.findingId, arr);
    }

    const reviewValues = currentFindings.map((f) => {
      const existingList = byFinding.get(f.id) ?? [];
      const prevMyRev = existingList.find((r) => r.userId === user.id);

      const snapshotBoxes = isFinal
        ? f.boxes
        : prevMyRev
          ? prevMyRev.boxesSnapshot
          : [];
      const snapshotText = isFinal
        ? f.findingText
        : prevMyRev?.findingTextSnapshot || f.originalFindingText || f.findingText;
      const snapshotTag = isFinal
        ? f.abnormalityTag
        : prevMyRev?.abnormalityTagSnapshot || f.abnormalityTag;
      const snapshotNote = isFinal ? f.doctorNote : (prevMyRev?.note ?? '');
      const decision: FindingReview['decision'] =
        !isFinal && prevMyRev?.decision === 'rejected'
          ? 'rejected'
          : verificationStatus === 'verified'
            ? 'approved'
            : 'rejected';

      const nextRev: FindingReview = {
        id: prevMyRev?.id ?? 0,
        findingId: f.id,
        imageId,
        userId: user.id,
        username: user.username,
        displayName: user.displayName,
        reviewerSlot: user.reviewerSlot,
        decision,
        findingTextSnapshot: snapshotText,
        abnormalityTagSnapshot: snapshotTag,
        boxesSnapshot: snapshotBoxes,
        note: snapshotNote,
        isFinalResolution: isFinal,
        updatedAt: nowIso,
      };
      const merged = mergeFindingReview(existingList, nextRev);
      byFinding.set(f.id, merged.reviews);

      return {
        findingId: f.id,
        imageId,
        userId: user.id,
        decision,
        findingTextSnapshot: snapshotText,
        abnormalityTagSnapshot: snapshotTag,
        boxesSnapshot: snapshotBoxes,
        note: snapshotNote,
        isFinalResolution: isFinal,
        updatedAt: now,
      };
    });

    const syncedFindings: Promise<unknown>[] = [];
    const rfPayload = JSON.stringify(
      currentFindings.map((f, idx) => {
        const rv = reviewValues[idx];
        const evaluated = evaluateFindingConsensus(byFinding.get(f.id) ?? []);
        if (evaluated.consensusStatus === 'agreed' && !isFinal) {
          const mappedTag = mapAbnormalityTag(rv.abnormalityTagSnapshot);
          syncedFindings.push(
            db
              .update(referenceFindings)
              .set({
                boxes: rv.boxesSnapshot,
                boxCount: rv.boxesSnapshot.length,
                findingText: rv.findingTextSnapshot,
                abnormalityTag: mappedTag.tag,
                abnormalityStatus: mappedTag.status,
                doctorNote: rv.note,
              })
              .where(eq(referenceFindings.id, f.id))
          );
        }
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
      ...syncedFindings,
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
      return projectFindingForViewer(f, user);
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

