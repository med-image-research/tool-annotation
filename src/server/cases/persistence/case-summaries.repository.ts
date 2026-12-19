import 'server-only';
import { deriveViewerCaseSummary } from '@/domain/cases/viewer-summary';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import { listStoredCaseFindings } from '@/server/findings/persistence/findings.repository';
import { listFindingReviews } from '@/server/findings/persistence/reviews.repository';
import type { AuthUser } from '@/lib/types/auth';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import type { CaseSummary } from '@/lib/types/cases';
import { mapRawCaseSummaryRow } from '@/server/persistence/postgres/mappers';

export async function recomputeCaseSummaryInDb(
  imageId: string,
  resolvedByUserId?: string | null,
  viewer?: AuthUser | null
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
      resolved_by = CASE WHEN agg.resolved_findings = 0 THEN NULL
        ELSE COALESCE(${resolvedByUserId ?? null}, c.resolved_by) END,
      resolved_at = CASE WHEN agg.resolved_findings = 0 THEN NULL
        WHEN ${resolvedByUserId ?? null}::text IS NOT NULL THEN NOW() ELSE c.resolved_at END,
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
  if (!row) return null;
  const summary = mapRawCaseSummaryRow(row);
  if (!viewer || isAdjudicatorUser(viewer)) return summary;
  const [findings, reviews] = await Promise.all([
    listStoredCaseFindings(imageId),
    listFindingReviews({ imageId, userId: viewer.id }),
  ]);
  const byFinding = Map.groupBy(reviews, (r) => r.findingId);
  return deriveViewerCaseSummary(
    {
      ...summary,
      findings: findings.map((f) => ({
        ...f,
        reviews: byFinding.get(f.id) ?? [],
      })),
    },
    viewer
  );
}
