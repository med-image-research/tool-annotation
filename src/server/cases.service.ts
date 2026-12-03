import 'server-only';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  sql,
} from 'drizzle-orm';
import { getDb, hasDatabase } from '@/db';
import {
  cases,
  findingReviews,
  inferenceRuns,
  modelInferences,
  referenceFindings,
  users,
} from '@/db/schema';
import { projectFindingForViewer } from '@/domain/consensus';
import type {
  AuthUser,
  CaseFilter,
  CaseSummary,
  CasesPagePayload,
  DatasetStats,
  FindingReview,
  SplitFilter,
  XrayCase,
} from '@/lib/types';
import { buildCasesWhereClause, findingMissingAiBoxSql, modelInferenceFilterSql } from './cases.filters';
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
  model?: string;
}

export async function getDatasetStats(modelFilter = 'both'): Promise<DatasetStats> {
  if (!hasDatabase()) {
    return getLocalStats();
  }

  const db = getDb();
  const modelCond = modelInferenceFilterSql(modelFilter);

  const [caseRes, aiRes, modelsRes] = await Promise.all([
    db
      .select({
        totalCases: sql<number>`COUNT(*)::int`,
        totalFindings: sql<number>`COALESCE(SUM(${cases.totalFindings}), 0)::int`,
        abnormalFindings: sql<number>`COALESCE(SUM(${cases.abnormalFindings}), 0)::int`,
        normalFindings: sql<number>`COALESCE(SUM(${cases.normalFindings}), 0)::int`,
        suspiciousFindings: sql<number>`COALESCE(SUM(${cases.suspiciousFindings}), 0)::int`,
        uncertainFindings: sql<number>`COALESCE(SUM(${cases.uncertainFindings}), 0)::int`,
        verifiedFindings: sql<number>`COALESCE(SUM(${cases.verifiedFindings}), 0)::int`,
        conflictCases: sql<number>`COUNT(*) FILTER (WHERE ${cases.consensusStatus} = 'conflict')::int`,
        resolvedCases: sql<number>`COUNT(*) FILTER (WHERE ${cases.consensusStatus} IN ('agreed', 'resolved'))::int`,
        totalBboxes: sql<number>`COALESCE(SUM(${cases.totalBboxes}), 0)::int`,
      })
      .from(cases),
    modelFilter === 'off'
      ? Promise.resolve([{ aiBboxes: 0 }])
      : db
          .select({
            aiBboxes: sql<number>`COALESCE(SUM(jsonb_array_length(${modelInferences.predictedBoxes})), 0)::int`,
          })
          .from(modelInferences)
          .where(modelCond),
    db
      .selectDistinct({ modelName: modelInferences.modelName })
      .from(modelInferences)
      .orderBy(asc(modelInferences.modelName)),
  ]);

  const r = caseRes[0];
  return {
    totalCases: Number(r?.totalCases ?? 0),
    totalFindings: Number(r?.totalFindings ?? 0),
    abnormalFindings: Number(r?.abnormalFindings ?? 0),
    normalFindings: Number(r?.normalFindings ?? 0),
    suspiciousFindings: Number(r?.suspiciousFindings ?? 0),
    uncertainFindings: Number(r?.uncertainFindings ?? 0),
    manualFindings: 0,
    verifiedFindings: Number(r?.verifiedFindings ?? 0),
    conflictCases: Number(r?.conflictCases ?? 0),
    resolvedCases: Number(r?.resolvedCases ?? 0),
    totalBboxes: Number(r?.totalBboxes ?? 0),
    aiBboxes: Number(aiRes[0]?.aiBboxes ?? 0),
    availableModels: modelsRes.map((m) => m.modelName),
  };
}

export async function listCases(params: ListCasesParams = {}): Promise<CasesPagePayload> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, Math.min(250, params.limit ?? DEFAULT_CASES_PAGE_SIZE));
  const filter: CaseFilter = params.filter ?? 'all';
  const split: SplitFilter = params.split ?? 'all';
  const q = (params.q ?? '').trim();
  const modelFilter = params.model ?? 'both';

  if (!hasDatabase()) {
    return listLocalCases({ page, limit, filter, split, q });
  }

  const db = getDb();
  const offset = (page - 1) * limit;
  const whereClause = buildCasesWhereClause(filter, split, q, modelFilter);

  const [countRes, rows, stats] = await Promise.all([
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
      })
      .from(cases)
      .where(whereClause)
      .orderBy(asc(cases.imageId))
      .limit(limit)
      .offset(offset),
    getDatasetStats(modelFilter),
  ]);

  const pageIds = rows.map((r) => r.imageId);
  const aiCountMap = new Map<string, number>();
  const manualNeedMap = new Map<string, number>();

  if (pageIds.length > 0) {
    const modelCond = modelInferenceFilterSql(modelFilter);
    const [aiRows, manualRows] = await Promise.all([
      modelFilter === 'off'
        ? Promise.resolve([])
        : db
            .select({
              imageId: modelInferences.imageId,
              aiBboxes: sql<number>`COALESCE(SUM(jsonb_array_length(${modelInferences.predictedBoxes})), 0)::int`,
            })
            .from(modelInferences)
            .where(and(inArray(modelInferences.imageId, pageIds), modelCond))
            .groupBy(modelInferences.imageId),
      db
        .select({
          imageId: referenceFindings.imageId,
          cnt: sql<number>`COUNT(*)::int`,
        })
        .from(referenceFindings)
        .where(
          and(
            inArray(referenceFindings.imageId, pageIds),
            sql`${referenceFindings.abnormalityStatus} <> 'normal'`,
            eq(referenceFindings.boxCount, 0),
            findingMissingAiBoxSql(modelFilter)
          )
        )
        .groupBy(referenceFindings.imageId),
    ]);

    for (const r of aiRows) aiCountMap.set(r.imageId, Number(r.aiBboxes ?? 0));
    for (const r of manualRows) manualNeedMap.set(r.imageId, Number(r.cnt ?? 0));
  }

  return {
    cases: rows.map((row) => ({
      ...mapCaseSummaryEntity(row),
      aiBboxes: aiCountMap.get(row.imageId) ?? 0,
      manualFindings: manualNeedMap.get(row.imageId) ?? 0,
    })),
    totalMatched: Number(countRes[0]?.cnt ?? 0),
    page,
    limit,
    stats,
  };
}

export async function getCaseDetail(
  imageId: string,
  viewerUser?: AuthUser | null
): Promise<XrayCase | null> {
  if (!hasDatabase()) {
    return getLocalCaseDetail(imageId);
  }

  const db = getDb();
  const [caseRows, findingRows, reviewRows, inferenceRows, runRows] = await Promise.all([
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
    db.select().from(inferenceRuns).where(sql`EXISTS (
      SELECT 1 FROM model_inferences mi
      WHERE mi.image_id = ${imageId}
        AND (
          mi.run_id = ${inferenceRuns.runId}
          OR (mi.run_batch_id = ${inferenceRuns.runBatchId}
              AND mi.model_name = ${inferenceRuns.modelName})
        )
    )`).orderBy(desc(inferenceRuns.createdAt)),
  ]);

  if (caseRows.length === 0) return null;
  const cRow = caseRows[0];
  const summary = mapCaseSummaryEntity(cRow);

  const runsById = new Map<string, typeof inferenceRuns.$inferSelect>();
  const runsByKey = new Map<string, typeof inferenceRuns.$inferSelect>();
  for (const run of runRows) {
    runsById.set(run.runId, run);
    const key = `${run.runBatchId}||${run.modelName}||${run.modelVersion}`;
    const fallbackKey = `${run.runBatchId}||${run.modelName}`;
    if (!runsByKey.has(key)) runsByKey.set(key, run);
    if (!runsByKey.has(fallbackKey)) runsByKey.set(fallbackKey, run);
  }

  const reviewsByFinding = new Map<string, FindingReview[]>();
  for (const r of reviewRows) {
    const mapped = mapReviewJoinRow(r);
    const arr = reviewsByFinding.get(mapped.findingId) ?? [];
    arr.push(mapped);
    reviewsByFinding.set(mapped.findingId, arr);
  }

  const findings = findingRows.map((r) => {
    const f = mapFindingEntity(r);
    f.reviews = reviewsByFinding.get(f.id) ?? [];
    return projectFindingForViewer(f, viewerUser);
  });

  return {
    ...summary,
    rawFindingText: cRow.rawFindingText,
    rawImpressionText: cRow.rawImpressionText,
    atomicImpression: Array.isArray(cRow.atomicImpression) ? cRow.atomicImpression : [],
    findings,
    inferences: inferenceRows.map((row) =>
      mapInferenceEntity(
        row,
        (row.runId ? runsById.get(row.runId) : undefined) ??
          runsByKey.get(`${row.runBatchId}||${row.modelName}||${row.modelVersion}`) ??
          runsByKey.get(`${row.runBatchId}||${row.modelName}`)
      )
    ),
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
      c.image_id, c.split, c.preview_text,
      c.total_findings, c.abnormal_findings, c.normal_findings,
      c.suspicious_findings, c.uncertain_findings,
      c.total_bboxes, c.verified_findings, c.conflict_findings,
      c.consensus_status
  `);

  const row = result.rows[0] as Record<string, unknown> | undefined;
  return row ? mapRawCaseSummaryRow(row) : null;
}
