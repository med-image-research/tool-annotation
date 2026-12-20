import 'server-only';
import {
  and,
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
import { cases, modelInferences } from '@/db/schema';
import type { CaseFilter, SplitFilter } from '@/lib/types/cases';

export function escapeIlikePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}

export function modelInferenceFilterSql(modelFilter: string): SQL | undefined {
  if (modelFilter === 'off') return sql`FALSE`;
  if (modelFilter === 'both') return undefined;
  return eq(modelInferences.modelName, modelFilter);
}

function modelFilterPredicateSql(modelFilter: string): SQL | undefined {
  if (modelFilter === 'off') return sql`FALSE`;
  if (modelFilter === 'both') return undefined;
  return sql`mi.model_name = ${modelFilter}`;
}

function imageHasAiBoxSql(modelFilter: string): SQL {
  const modelCond = modelFilterPredicateSql(modelFilter);
  const modelClause = modelCond ? sql` AND ${modelCond}` : sql``;
  return sql`EXISTS (
    SELECT 1 FROM model_inferences mi
    WHERE mi.image_id = ${cases.imageId}
      AND jsonb_array_length(mi.predicted_boxes) > 0${modelClause}
  )`;
}

export function findingMissingAiBoxSql(modelFilter: string): SQL | undefined {
  if (modelFilter === 'off') return undefined;
  const modelCond = modelFilterPredicateSql(modelFilter);
  const modelClause = modelCond ? sql` AND ${modelCond}` : sql``;
  return sql`NOT EXISTS (
    SELECT 1 FROM model_inferences mi
    WHERE mi.finding_id = reference_findings.id
      AND jsonb_array_length(mi.predicted_boxes) > 0${modelClause}
  )`;
}

export function caseAiBoxCountSql(modelFilter: string): SQL<number> {
  if (modelFilter === 'off') return sql<number>`0`;
  const modelCond = modelFilterPredicateSql(modelFilter);
  const modelClause = modelCond ? sql` AND ${modelCond}` : sql``;
  // Keep outer references qualified: Drizzle strips column qualifiers in single-table selects.
  return sql<number>`(
    SELECT COALESCE(SUM(jsonb_array_length(mi.predicted_boxes)), 0)::int
    FROM model_inferences mi
    WHERE mi.image_id = cases.image_id${modelClause}
  )`;
}

export function caseManualFindingCountSql(modelFilter: string): SQL<number> {
  const missing = findingMissingAiBoxSql(modelFilter);
  const missingClause = missing ? sql` AND ${missing}` : sql``;
  return sql<number>`(
    SELECT COUNT(*)::int FROM reference_findings
    WHERE reference_findings.image_id = cases.image_id
      AND reference_findings.abnormality_status <> 'normal'
      AND reference_findings.box_count = 0${missingClause}
  )`;
}

export function buildCasesWhereClause(
  filter: CaseFilter,
  split: SplitFilter,
  q: string,
  modelFilter: string
): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];

  if (split !== 'all') {
    conditions.push(eq(cases.split, split));
  }

  if (filter === 'reviewable') {
    conditions.push(sql`EXISTS (
      SELECT 1 FROM reference_findings rf
      JOIN finding_reviews fr ON fr.finding_id = rf.id
      JOIN users u ON u.id = fr.user_id
      WHERE rf.image_id = cases.image_id
        AND rf.consensus_status <> 'resolved'
        AND fr.decision IN ('approved', 'rejected')
        AND NOT fr.is_final_resolution
        AND u.role = 'reviewer' AND COALESCE(u.reviewer_slot, 0) <> 3
    )`);
  } else if (filter === 'adjudicated') {
    conditions.push(eq(cases.consensusStatus, 'resolved'));
  } else if (filter === 'unstarted') {
    conditions.push(eq(cases.consensusStatus, 'pending'));
  } else if (filter === 'in_progress') {
    conditions.push(eq(cases.consensusStatus, 'in_progress'));
  } else if (filter === 'pending') {
    conditions.push(
      and(
        notInArray(cases.consensusStatus, ['agreed', 'resolved']),
        lt(cases.verifiedFindings, cases.totalFindings)
      )
    );
  } else if (filter === 'abnormal') {
    conditions.push(
      or(gt(cases.abnormalFindings, 0), gt(cases.suspiciousFindings, 0))
    );
  } else if (filter === 'has_boxes') {
    conditions.push(
      modelFilter === 'off'
        ? gt(cases.totalBboxes, 0)
        : or(gt(cases.totalBboxes, 0), imageHasAiBoxSql(modelFilter))
    );
  } else if (filter === 'manual') {
    const missingClause =
      modelFilter === 'off'
        ? sql``
        : modelFilter === 'both'
          ? sql`AND NOT EXISTS (
              SELECT 1 FROM model_inferences mi
              WHERE mi.finding_id = rf.id
                AND jsonb_array_length(mi.predicted_boxes) > 0
            )`
          : sql`AND NOT EXISTS (
              SELECT 1 FROM model_inferences mi
              WHERE mi.finding_id = rf.id
                AND mi.model_name = ${modelFilter}
                AND jsonb_array_length(mi.predicted_boxes) > 0
            )`;
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM reference_findings rf
        WHERE rf.image_id = ${cases.imageId}
          AND rf.abnormality_status <> 'normal'
          AND rf.box_count = 0
          ${missingClause}
      )`
    );
  } else if (filter === 'conflict') {
    conditions.push(eq(cases.consensusStatus, 'conflict'));
  } else if (filter === 'verified') {
    conditions.push(
      or(
        inArray(cases.consensusStatus, ['agreed', 'resolved']),
        and(
          gt(cases.totalFindings, 0),
          eq(cases.verifiedFindings, cases.totalFindings)
        )
      )
    );
  }

  if (q) {
    const pattern = escapeIlikePattern(q);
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
