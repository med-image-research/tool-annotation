import 'server-only';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  lt,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { getDb, hasDatabase } from '@/db';
import {
  cases,
  findingReviews,
  modelInferences,
  referenceFindings,
  users,
} from '@/db/schema';
import type {
  CaseFilter,
  CaseSummary,
  CasesPagePayload,
  DatasetStats,
  FindingReview,
  SplitFilter,
  XrayCase,
} from '@/lib/types';
import { getLocalCaseDetail, getLocalStats, listLocalCases } from './local-store';
import {
  mapCaseSummaryEntity,
  mapFindingEntity,
  mapInferenceEntity,
  mapRawCaseSummaryRow,
  mapReviewJoinRow,
} from './mappers';

export const DEFAULT_CASES_PAGE_SIZE = 120;

export interface ListCasesParams {
  page?: number;
  limit?: number;
  filter?: CaseFilter;
  split?: SplitFilter;
  q?: string;
}

export async function getDatasetStats(): Promise<DatasetStats> {
  if (!hasDatabase()) {
    return getLocalStats();
  }

  const db = getDb();
  const [r] = await db
    .select({
      totalCases: sql<number>`COUNT(*)::int`,
      totalFindings: sql<number>`COALESCE(SUM(${cases.totalFindings}), 0)::int`,
      abnormalFindings: sql<number>`COALESCE(SUM(${cases.abnormalFindings}), 0)::int`,
      normalFindings: sql<number>`COALESCE(SUM(${cases.normalFindings}), 0)::int`,
      suspiciousFindings: sql<number>`COALESCE(SUM(${cases.suspiciousFindings}), 0)::int`,
      uncertainFindings: sql<number>`COALESCE(SUM(${cases.uncertainFindings}), 0)::int`,
      manualFindings: sql<number>`COALESCE(SUM(${cases.manualFindings}), 0)::int`,
      verifiedFindings: sql<number>`COALESCE(SUM(${cases.verifiedFindings}), 0)::int`,
      conflictCases: sql<number>`COUNT(*) FILTER (WHERE ${cases.consensusStatus} = 'conflict')::int`,
      resolvedCases: sql<number>`COUNT(*) FILTER (WHERE ${cases.consensusStatus} IN ('agreed', 'resolved'))::int`,
      totalBboxes: sql<number>`COALESCE(SUM(${cases.totalBboxes}), 0)::int`,
    })
    .from(cases);

  return {
    totalCases: Number(r?.totalCases ?? 0),
    totalFindings: Number(r?.totalFindings ?? 0),
    abnormalFindings: Number(r?.abnormalFindings ?? 0),
    normalFindings: Number(r?.normalFindings ?? 0),
    suspiciousFindings: Number(r?.suspiciousFindings ?? 0),
    uncertainFindings: Number(r?.uncertainFindings ?? 0),
    manualFindings: Number(r?.manualFindings ?? 0),
    verifiedFindings: Number(r?.verifiedFindings ?? 0),
    conflictCases: Number(r?.conflictCases ?? 0),
    resolvedCases: Number(r?.resolvedCases ?? 0),
    totalBboxes: Number(r?.totalBboxes ?? 0),
  };
}

function buildCasesWhereClause(
  filter: CaseFilter,
  split: SplitFilter,
  q: string
): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];

  if (split !== 'all') {
    conditions.push(eq(cases.split, split));
  }

  if (filter === 'pending') {
    conditions.push(
      and(
        notInArray(cases.consensusStatus, ['agreed', 'resolved']),
        lt(cases.verifiedFindings, cases.totalFindings)
      )
    );
  } else if (filter === 'abnormal') {
    conditions.push(or(gt(cases.abnormalFindings, 0), gt(cases.suspiciousFindings, 0)));
  } else if (filter === 'has_boxes') {
    conditions.push(gt(cases.totalBboxes, 0));
  } else if (filter === 'manual') {
    conditions.push(gt(cases.manualFindings, 0));
  } else if (filter === 'conflict') {
    conditions.push(eq(cases.consensusStatus, 'conflict'));
  } else if (filter === 'verified') {
    conditions.push(
      or(
        inArray(cases.consensusStatus, ['agreed', 'resolved']),
        and(gt(cases.totalFindings, 0), eq(cases.verifiedFindings, cases.totalFindings))
      )
    );
  }

  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(cases.imageId, pattern),
        ilike(cases.rawFindingText, pattern),
        ilike(cases.previewText, pattern)
      )
    );
  }

  const valid = conditions.filter((c): c is SQL => c !== undefined);
  return valid.length > 0 ? and(...valid) : undefined;
}

export async function listCases(params: ListCasesParams = {}): Promise<CasesPagePayload> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, Math.min(250, params.limit ?? DEFAULT_CASES_PAGE_SIZE));
  const filter: CaseFilter = params.filter ?? 'all';
  const split: SplitFilter = params.split ?? 'all';
  const q = (params.q ?? '').trim();

  if (!hasDatabase()) {
    return listLocalCases({ page, limit, filter, split, q });
  }

  const db = getDb();
  const offset = (page - 1) * limit;
  const whereClause = buildCasesWhereClause(filter, split, q);

  const [countRes, rows, stats] = await Promise.all([
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(cases)
      .where(whereClause),
    db
      .select({
        imageId: cases.imageId,
        split: cases.split,
        imageUrl: cases.imageUrl,
        previewText: cases.previewText,
        totalFindings: cases.totalFindings,
        abnormalFindings: cases.abnormalFindings,
        normalFindings: cases.normalFindings,
        suspiciousFindings: cases.suspiciousFindings,
        uncertainFindings: cases.uncertainFindings,
        manualFindings: cases.manualFindings,
        totalBboxes: cases.totalBboxes,
        verifiedFindings: cases.verifiedFindings,
        conflictFindings: cases.conflictFindings,
        consensusStatus: cases.consensusStatus,
      })
      .from(cases)
      .where(whereClause)
      .orderBy(asc(cases.imageId))
      .limit(limit)
      .offset(offset),
    getDatasetStats(),
  ]);

  return {
    cases: rows.map(mapCaseSummaryEntity),
    totalMatched: Number(countRes[0]?.cnt ?? 0),
    page,
    limit,
    stats,
  };
}

export async function getCaseDetail(imageId: string): Promise<XrayCase | null> {
  if (!hasDatabase()) {
    return getLocalCaseDetail(imageId);
  }

  const db = getDb();
  const [caseRows, findingRows, reviewRows, inferenceRows] = await Promise.all([
    db.select().from(cases).where(eq(cases.imageId, imageId)).limit(1),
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
      .where(eq(findingReviews.imageId, imageId))
      .orderBy(sql`COALESCE(${users.reviewerSlot}, 99) ASC`, asc(findingReviews.updatedAt)),
    db
      .select()
      .from(modelInferences)
      .where(eq(modelInferences.imageId, imageId))
      .orderBy(desc(modelInferences.createdAt), asc(modelInferences.id)),
  ]);

  if (caseRows.length === 0) return null;
  const cRow = caseRows[0];
  const summary = mapCaseSummaryEntity(cRow);

  const reviewsByFinding = new Map<string, FindingReview[]>();
  for (const r of reviewRows) {
    const mapped = mapReviewJoinRow(r);
    const arr = reviewsByFinding.get(mapped.findingId) ?? [];
    arr.push(mapped);
    reviewsByFinding.set(mapped.findingId, arr);
  }

  const findings = findingRows.map((r) => {
    const f = mapFindingEntity(r, summary.imageUrl);
    f.reviews = reviewsByFinding.get(f.id) ?? [];
    return f;
  });

  return {
    ...summary,
    rawFindingText: cRow.rawFindingText,
    rawImpressionText: cRow.rawImpressionText,
    atomicImpression: Array.isArray(cRow.atomicImpression) ? cRow.atomicImpression : [],
    findingStats: cRow.findingStats,
    impressionStats: cRow.impressionStats,
    findings,
    inferences: inferenceRows.map(mapInferenceEntity),
  };
}

export async function recomputeCaseSummaryInDb(
  imageId: string,
  resolvedByUserId?: string | null
): Promise<CaseSummary | null> {
  const db = getDb();
  const result = await db.execute(sql`
    UPDATE cases c
    SET
      total_findings = agg.total_findings,
      abnormal_findings = agg.abnormal_findings,
      normal_findings = agg.normal_findings,
      suspicious_findings = agg.suspicious_findings,
      uncertain_findings = agg.uncertain_findings,
      manual_findings = agg.manual_findings,
      total_bboxes = agg.total_bboxes,
      verified_findings = agg.verified_findings,
      conflict_findings = agg.conflict_findings,
      consensus_status = CASE
        WHEN agg.conflict_findings > 0 THEN 'conflict'
        WHEN agg.total_findings > 0 AND agg.resolved_findings = agg.total_findings THEN 'resolved'
        WHEN agg.total_findings > 0 AND (agg.agreed_or_resolved = agg.total_findings OR agg.verified_findings = agg.total_findings) THEN 'agreed'
        WHEN agg.partial_or_verified > 0 THEN 'in_progress'
        ELSE 'pending'
      END,
      resolved_by = COALESCE(${resolvedByUserId ?? null}, c.resolved_by),
      resolved_at = CASE WHEN ${resolvedByUserId ?? null}::text IS NOT NULL THEN NOW() ELSE c.resolved_at END,
      updated_at = NOW()
    FROM (
      SELECT
        COUNT(*)::int AS total_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'abnormal')::int AS abnormal_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'normal')::int AS normal_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'suspicious')::int AS suspicious_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'uncertain')::int AS uncertain_findings,
        COUNT(*) FILTER (WHERE box_count = 0)::int AS manual_findings,
        COALESCE(SUM(box_count), 0)::int AS total_bboxes,
        COUNT(*) FILTER (WHERE verification_status = 'verified')::int AS verified_findings,
        COUNT(*) FILTER (WHERE consensus_status = 'conflict')::int AS conflict_findings,
        COUNT(*) FILTER (WHERE consensus_status = 'resolved')::int AS resolved_findings,
        COUNT(*) FILTER (WHERE consensus_status IN ('agreed', 'resolved'))::int AS agreed_or_resolved,
        COUNT(*) FILTER (WHERE consensus_status <> 'pending' OR verification_status = 'verified')::int AS partial_or_verified
      FROM reference_findings
      WHERE image_id = ${imageId}
    ) agg
    WHERE c.image_id = ${imageId}
    RETURNING
      c.image_id, c.split, c.image_url, c.preview_text,
      c.total_findings, c.abnormal_findings, c.normal_findings,
      c.suspicious_findings, c.uncertain_findings, c.manual_findings,
      c.total_bboxes, c.verified_findings, c.conflict_findings,
      c.consensus_status
  `);

  const row = result.rows[0] as Record<string, unknown> | undefined;
  return row ? mapRawCaseSummaryRow(row) : null;
}
