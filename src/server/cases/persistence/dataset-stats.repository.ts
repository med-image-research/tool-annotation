import 'server-only';
import { asc, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { cases, modelInferences } from '@/db/schema';
import type { DatasetStats } from '@/lib/types/cases';
import { modelInferenceFilterSql } from '@/server/cases/persistence/cases.filters';

export async function readDatasetStatsFromDb(
  modelFilter: string
): Promise<DatasetStats> {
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
