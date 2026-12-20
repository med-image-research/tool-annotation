import 'server-only';
import { and, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { mapRawCaseSummaryRow } from '@/server/persistence/postgres/mappers';
import type { CaseFilter, DatasetStats, SplitFilter } from '@/lib/types/cases';
import {
  escapeIlikePattern,
  modelInferenceFilterSql,
} from './cases.filters';

interface ReviewerCasesParams {
  userId: string;
  page: number;
  limit: number;
  filter: CaseFilter;
  split: SplitFilter;
  q: string;
  modelFilter?: string;
}

export function reviewerCasesQuery(params: ReviewerCasesParams): SQL {
  const modelCondition = modelInferenceFilterSql(params.modelFilter ?? 'both');
  const aiBoxCount = sql`(SELECT COALESCE(SUM(jsonb_array_length(predicted_boxes)), 0)::int FROM model_inferences ${modelCondition ? sql`WHERE ${modelCondition}` : sql``})`;
  const conditions: SQL[] = [];
  if (params.split !== 'all') conditions.push(sql`s.split = ${params.split}`);
  if (params.q) {
    const pattern = escapeIlikePattern(params.q);
    conditions.push(
      sql`(s.image_id ILIKE ${pattern} OR s.preview_text ILIKE ${pattern} OR s.raw_finding_text ILIKE ${pattern})`
    );
  }
  switch (params.filter) {
    case 'pending':
      conditions.push(sql`s.consensus_status <> 'resolved'`);
      break;
    case 'unstarted':
      conditions.push(sql`s.consensus_status = 'pending'`);
      break;
    case 'in_progress':
      conditions.push(sql`s.consensus_status = 'in_progress'`);
      break;
    case 'verified':
      conditions.push(sql`s.consensus_status = 'resolved'`);
      break;
    case 'abnormal':
      conditions.push(sql`s.abnormal_findings + s.suspicious_findings > 0`);
      break;
    case 'has_boxes':
      conditions.push(sql`s.total_bboxes > 0`);
      break;
    case 'manual':
      conditions.push(sql`s.manual_findings > 0`);
      break;
    case 'reviewable':
    case 'adjudicated':
    case 'conflict':
      conditions.push(sql`FALSE`);
      break;
  }
  const where = conditions.length ? and(...conditions)! : sql`TRUE`;
  // Aggregate once in PostgreSQL. Return only one page plus personal totals,
  // rather than sending every case/finding to the application to filter it.
  return sql`
    WITH private_findings AS (
      SELECT rf.image_id, r.user_id, r.decision,
        COALESCE(jsonb_array_length(r.boxes_snapshot), 0) AS box_count,
        UPPER(TRIM(COALESCE(NULLIF(r.abnormality_tag_snapshot, ''), rf.abnormality_tag))) AS tag
      FROM reference_findings rf
      LEFT JOIN finding_reviews r ON r.finding_id = rf.id AND r.user_id = ${params.userId}
    ), tagged AS (
      SELECT *, CASE
        WHEN tag LIKE '%NGHI NGỜ%' THEN 'suspicious'
        WHEN tag LIKE '%BẤT THƯỜNG%' THEN 'abnormal'
        WHEN tag LIKE '%BÌNH THƯỜNG%' THEN 'normal'
        WHEN tag LIKE '%CHƯA RÕ%' THEN 'uncertain'
        ELSE 'other'
      END AS abnormality_status FROM private_findings
    ), progress AS (
      SELECT image_id,
        COUNT(*)::int AS total_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'abnormal')::int AS abnormal_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'normal')::int AS normal_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'suspicious')::int AS suspicious_findings,
        COUNT(*) FILTER (WHERE abnormality_status = 'uncertain')::int AS uncertain_findings,
        COUNT(*) FILTER (WHERE abnormality_status IN ('abnormal', 'suspicious') AND box_count = 0 AND COALESCE(decision, '') <> 'rejected')::int AS manual_findings,
        SUM(box_count)::int AS total_bboxes,
        COUNT(*) FILTER (WHERE decision = 'approved')::int AS verified_findings,
        COUNT(*) FILTER (WHERE decision IN ('approved', 'rejected'))::int AS reviewed_findings,
        COUNT(*) FILTER (WHERE decision = 'draft')::int AS draft_findings,
        COUNT(user_id)::int AS started_findings
      FROM tagged GROUP BY image_id
    ), summaries AS (
      SELECT c.image_id, c.split, c.preview_text, c.raw_finding_text,
        COALESCE(p.total_findings, 0) AS total_findings,
        COALESCE(p.abnormal_findings, 0) AS abnormal_findings,
        COALESCE(p.normal_findings, 0) AS normal_findings,
        COALESCE(p.suspicious_findings, 0) AS suspicious_findings,
        COALESCE(p.uncertain_findings, 0) AS uncertain_findings,
        COALESCE(p.manual_findings, 0) AS manual_findings,
        COALESCE(p.total_bboxes, 0) AS total_bboxes,
        COALESCE(p.verified_findings, 0) AS verified_findings,
        COALESCE(p.reviewed_findings, 0) AS reviewed_findings,
        COALESCE(p.draft_findings, 0) AS draft_findings,
        CASE WHEN p.total_findings > 0 AND p.reviewed_findings = p.total_findings THEN 'resolved'
          WHEN p.started_findings > 0 THEN 'in_progress' ELSE 'pending' END AS consensus_status
      FROM cases c LEFT JOIN progress p ON p.image_id = c.image_id
    )
    SELECT
      COALESCE((SELECT jsonb_agg(page ORDER BY page.image_id) FROM (
        SELECT s.* FROM summaries s WHERE ${where} ORDER BY s.image_id
        LIMIT ${params.limit} OFFSET ${(params.page - 1) * params.limit}
      ) page), '[]'::jsonb) AS items,
      (SELECT COUNT(*)::int FROM summaries s WHERE ${where}) AS total_matched,
      (SELECT jsonb_build_object(
        'totalCases', COUNT(*)::int,
        'totalFindings', COALESCE(SUM(total_findings), 0)::int,
        'abnormalFindings', COALESCE(SUM(abnormal_findings), 0)::int,
        'normalFindings', COALESCE(SUM(normal_findings), 0)::int,
        'suspiciousFindings', COALESCE(SUM(suspicious_findings), 0)::int,
        'uncertainFindings', COALESCE(SUM(uncertain_findings), 0)::int,
        'manualFindings', COALESCE(SUM(manual_findings), 0)::int,
        'verifiedFindings', COALESCE(SUM(verified_findings), 0)::int,
        'reviewedFindings', COALESCE(SUM(reviewed_findings), 0)::int,
        'totalBboxes', COALESCE(SUM(total_bboxes), 0)::int,
        'resolvedCases', COUNT(*) FILTER (WHERE consensus_status = 'resolved')::int,
        'conflictCases', 0, 'aiBboxes', ${aiBoxCount}
      ) FROM summaries) AS stats,
      COALESCE((SELECT jsonb_agg(model_name ORDER BY model_name) FROM (SELECT DISTINCT model_name FROM model_inferences) models), '[]'::jsonb) AS models
  `;
}

export async function listReviewerCases(params: ReviewerCasesParams) {
  const result = await getDb().execute(reviewerCasesQuery(params));
  const row = result.rows[0] as {
    items: Record<string, unknown>[];
    total_matched: number;
    stats: DatasetStats;
    models: string[];
  };
  return {
    cases: row.items.map((item) => ({
      ...mapRawCaseSummaryRow(item),
      reviewedFindings: Number(item.reviewed_findings),
      draftFindings: Number(item.draft_findings),
    })),
    totalMatched: Number(row.total_matched),
    stats: { ...row.stats, availableModels: row.models },
  };
}
