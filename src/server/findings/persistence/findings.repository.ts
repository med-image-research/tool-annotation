import 'server-only';
import { and, asc, eq, ne, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { cases, modelInferences, referenceFindings } from '@/db/schema';
import type {
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';
import { mapFindingEntity } from '@/server/persistence/postgres/mappers';
import { upsertFindingReviews } from './reviews.repository';

export type FindingStateUpdate = Partial<
  Pick<
    ReferenceFinding,
    | 'boxes'
    | 'boxScores'
    | 'boxCount'
    | 'findingText'
    | 'abnormalityTag'
    | 'abnormalityStatus'
    | 'verificationStatus'
    | 'consensusStatus'
    | 'finalReviewerId'
    | 'doctorNote'
  >
>;

export type FindingConsensusUpdate = Pick<
  ReferenceFinding,
  'id' | 'verificationStatus' | 'consensusStatus' | 'finalReviewerId'
>;
export type FindingGroundTruthUpdate = Pick<
  ReferenceFinding,
  | 'id'
  | 'boxes'
  | 'findingText'
  | 'abnormalityTag'
  | 'abnormalityStatus'
  | 'doctorNote'
>;

/** Check the current row at write time, including a final decision saved after our read. */
function preserveResolvedFinding(changes: FindingStateUpdate) {
  return Object.fromEntries(
    Object.entries(changes)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => {
        const column = referenceFindings[key as keyof FindingStateUpdate];
        return [
          key,
          sql`CASE WHEN ${referenceFindings.consensusStatus} = 'resolved'
        THEN ${column} ELSE ${sql.param(value, column)} END`,
        ];
      })
  ) as Partial<Record<keyof FindingStateUpdate, SQL>>;
}

export async function getStoredFinding(
  id: string
): Promise<ReferenceFinding | null> {
  const [row] = await getDb()
    .select()
    .from(referenceFindings)
    .where(eq(referenceFindings.id, id))
    .limit(1);
  return row ? mapFindingEntity(row) : null;
}

export async function listStoredCaseFindings(
  imageId: string
): Promise<ReferenceFinding[]> {
  const rows = await getDb()
    .select()
    .from(referenceFindings)
    .where(eq(referenceFindings.imageId, imageId))
    .orderBy(asc(referenceFindings.rfIndex), asc(referenceFindings.id));
  return rows.map(mapFindingEntity);
}

export async function saveFindingState(
  id: string,
  changes: FindingStateUpdate,
  updatedAt: Date,
  review?: FindingReview
): Promise<ReferenceFinding> {
  const db = getDb();
  const values =
    review && !review.isFinalResolution
      ? preserveResolvedFinding(changes)
      : changes;
  const [rows] = await db.batch([
    db
      .update(referenceFindings)
      .set({ ...values, updatedAt })
      .where(eq(referenceFindings.id, id))
      .returning(),
    ...(review ? [upsertFindingReviews([review], updatedAt)] : []),
  ]);
  if (!rows[0]) throw new Error(`Finding no longer exists: ${id}`);
  return mapFindingEntity(rows[0]);
}

export async function saveCaseReviewState(
  reviews: FindingReview[],
  consensusUpdates: FindingConsensusUpdate[],
  groundTruthUpdates: FindingGroundTruthUpdate[],
  updatedAt: Date
): Promise<void> {
  const db = getDb();
  const payload = JSON.stringify(
    consensusUpdates.map((finding) => ({
      id: finding.id,
      verification_status: finding.verificationStatus,
      consensus_status: finding.consensusStatus,
      final_reviewer_id: finding.finalReviewerId,
    }))
  );
  await db.batch([
    upsertFindingReviews(reviews, updatedAt),
    db.execute(sql`
      UPDATE reference_findings rf
      SET verification_status = x.verification_status,
          consensus_status = x.consensus_status,
          final_reviewer_id = x.final_reviewer_id,
          updated_at = ${updatedAt.toISOString()}::timestamptz
      FROM jsonb_to_recordset(${payload}::jsonb) AS x(
        id text, verification_status text, consensus_status text, final_reviewer_id text
      )
      WHERE rf.id = x.id AND rf.consensus_status <> 'resolved'
    `),
    ...groundTruthUpdates.map(({ id, ...finding }) =>
      db
        .update(referenceFindings)
        .set({ ...finding, boxCount: finding.boxes.length })
        .where(
          and(
            eq(referenceFindings.id, id),
            ne(referenceFindings.consensusStatus, 'resolved')
          )
        )
    ),
  ]);
}

export async function setStoredCaseVerification(
  imageId: string,
  verificationStatus: VerificationStatus,
  updatedAt: Date
): Promise<void> {
  await getDb()
    .update(referenceFindings)
    .set({ verificationStatus, updatedAt })
    .where(eq(referenceFindings.imageId, imageId));
}

export async function deleteStoredFinding(id: string): Promise<string | null> {
  const db = getDb();
  const [target] = await db
    .select({ imageId: referenceFindings.imageId })
    .from(referenceFindings)
    .where(eq(referenceFindings.id, id))
    .limit(1);
  if (!target) return null;
  await db.batch([
    db.delete(modelInferences).where(eq(modelInferences.findingId, id)),
    db.delete(referenceFindings).where(eq(referenceFindings.id, id)),
  ]);
  return target.imageId;
}

export async function listStoredFindingsForExport(): Promise<
  Array<ReferenceFinding & { split: string }>
> {
  const rows = await getDb()
    .select({ finding: referenceFindings, split: cases.split })
    .from(referenceFindings)
    .innerJoin(cases, eq(cases.imageId, referenceFindings.imageId))
    .orderBy(
      asc(referenceFindings.imageId),
      asc(referenceFindings.rfIndex),
      asc(referenceFindings.id)
    );
  return rows.map((row) => ({
    ...mapFindingEntity(row.finding),
    split: row.split,
  }));
}
