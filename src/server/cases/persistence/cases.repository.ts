import 'server-only';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { cases, modelInferences } from '@/db/schema';
import type { CaseFilter, SplitFilter, XrayCase } from '@/lib/types/cases';
import { listStoredCaseFindings } from '@/server/findings/persistence/findings.repository';
import { listFindingReviews } from '@/server/findings/persistence/reviews.repository';
import {
  mapCaseSummaryEntity,
  mapInferenceEntity,
} from '@/server/persistence/postgres/mappers';
import {
  buildCasesWhereClause,
  caseAiBoxCountSql,
  caseManualFindingCountSql,
} from './cases.filters';

export async function listStoredCases(params: {
  page: number;
  limit: number;
  filter: CaseFilter;
  split: SplitFilter;
  q: string;
  modelFilter: string;
}) {
  const { page, limit, filter, split, q, modelFilter } = params;
  const db = getDb();
  const whereClause = buildCasesWhereClause(filter, split, q, modelFilter);
  const [countRes, rows] = await Promise.all([
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(cases)
      .where(whereClause),
    db
      .select({
        imageId: cases.imageId,
        split: cases.split,
        previewText: cases.previewText,
        totalFindings: cases.totalFindings,
        abnormalFindings: cases.abnormalFindings,
        normalFindings: cases.normalFindings,
        suspiciousFindings: cases.suspiciousFindings,
        uncertainFindings: cases.uncertainFindings,
        totalBboxes: cases.totalBboxes,
        verifiedFindings: cases.verifiedFindings,
        conflictFindings: cases.conflictFindings,
        consensusStatus: cases.consensusStatus,
        aiBboxes: caseAiBoxCountSql(modelFilter),
        manualFindings: caseManualFindingCountSql(modelFilter),
      })
      .from(cases)
      .where(whereClause)
      .orderBy(asc(cases.imageId))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);
  return {
    cases: rows.map((row) => ({
      ...mapCaseSummaryEntity(row),
      aiBboxes: Number(row.aiBboxes ?? 0),
      manualFindings: Number(row.manualFindings ?? 0),
    })),
    totalMatched: Number(countRes[0]?.cnt ?? 0),
  };
}

export async function getStoredCase(
  imageId: string,
  reviewUserId?: string
): Promise<XrayCase | null> {
  const db = getDb();
  const [caseRows, findings, reviews, inferenceRows] = await Promise.all([
    db.select().from(cases).where(eq(cases.imageId, imageId)).limit(1),
    listStoredCaseFindings(imageId),
    listFindingReviews({ imageId, userId: reviewUserId }),
    db
      .select()
      .from(modelInferences)
      .where(eq(modelInferences.imageId, imageId))
      .orderBy(desc(modelInferences.createdAt), asc(modelInferences.id)),
  ]);
  const row = caseRows[0];
  if (!row) return null;
  const reviewsByFinding = Map.groupBy(reviews, (review) => review.findingId);
  return {
    ...mapCaseSummaryEntity(row),
    rawFindingText: row.rawFindingText,
    rawImpressionText: row.rawImpressionText,
    atomicImpression: Array.isArray(row.atomicImpression)
      ? row.atomicImpression
      : [],
    findings: findings.map((finding) => ({
      ...finding,
      reviews: reviewsByFinding.get(finding.id) ?? [],
    })),
    inferences: inferenceRows.map(mapInferenceEntity),
  };
}
