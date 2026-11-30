import fs from 'node:fs/promises';
import path from 'node:path';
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
import {
  boxesEqual,
  mapAbnormalityTag,
  normalizeBox,
  normalizeBoxScore,
  parseCleaned5400Csv,
} from './csv';
import type {
  AbnormalityStatus,
  AuthUser,
  BoundingBox,
  CaseConsensusStatus,
  CaseFilter,
  CaseSummary,
  CasesPagePayload,
  ConsensusStatus,
  DatasetStats,
  FindingMutationResponse,
  FindingPatchInput,
  FindingReview,
  ModelInference,
  PredictedBox,
  ReferenceFinding,
  SplitFilter,
  VerificationStatus,
  XrayCase,
} from './types';

const CLEANED_CSV_PATH = path.join(process.cwd(), 'data', 'ViX-Ray_Cleaned_5400.csv');
const PRE_CSV_PATH = path.join(process.cwd(), 'data', 'ViX-Ray_PreAnnotated.csv');
const LOCAL_CASES_PATH = path.join(process.cwd(), 'data', 'cases-store.json');
const LOCAL_FINDINGS_PATH = path.join(process.cwd(), 'data', 'findings-store.json');

let localWriteChain: Promise<void> = Promise.resolve();

function sanitizeBoxes(raw: unknown): {
  boxes: BoundingBox[];
  extractedScores: (number | null)[];
} {
  const arr = Array.isArray(raw) ? raw : [];
  const boxes: BoundingBox[] = [];
  const extractedScores: (number | null)[] = [];
  for (const item of arr) {
    const b = normalizeBox(item);
    if (!b) continue;
    boxes.push(b);
    extractedScores.push(normalizeBoxScore(item));
  }
  return { boxes, extractedScores };
}

function mapFindingEntity(
  row: typeof referenceFindings.$inferSelect,
  imageUrl = ''
): ReferenceFinding {
  const { boxes, extractedScores } = sanitizeBoxes(row.boxes);
  const rawScores = Array.isArray(row.boxScores) ? row.boxScores : [];
  const boxScores: (number | null)[] = boxes.map((_, i) => {
    if (i < rawScores.length) {
      const s = normalizeBoxScore(rawScores[i]);
      if (s !== null) return s;
    }
    return extractedScores[i] ?? null;
  });

  const originalBoxes = (Array.isArray(row.originalBoxes) ? row.originalBoxes : [])
    .map((b) => normalizeBox(b))
    .filter((b): b is BoundingBox => b !== null);

  const verificationStatus: VerificationStatus =
    row.verificationStatus === 'verified' ? 'verified' : 'pending';
  const mappedAbn = mapAbnormalityTag(row.abnormalityTag);

  return {
    id: row.id,
    imageId: row.imageId,
    rfLabel: row.rfLabel,
    rfIndex: row.rfIndex,
    imageUrl,
    findingText: row.findingText,
    originalFindingText: row.originalFindingText || row.findingText,
    abnormalityTag: row.abnormalityTag,
    abnormalityStatus: (row.abnormalityStatus || mappedAbn.status) as AbnormalityStatus,
    csvStatus: row.csvStatus,
    boxes,
    boxScores,
    originalBoxes,
    boxCount: row.boxCount ?? boxes.length,
    verificationStatus,
    consensusStatus: row.consensusStatus as ConsensusStatus,
    finalReviewerId: row.finalReviewerId,
    doctorNote: row.doctorNote,
    impressionRelevancePrior: row.impressionRelevancePrior === 'no' ? 'no' : 'yes',
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCaseSummaryEntity(
  row: Pick<
    typeof cases.$inferSelect,
    | 'imageId'
    | 'split'
    | 'imageUrl'
    | 'previewText'
    | 'totalFindings'
    | 'abnormalFindings'
    | 'normalFindings'
    | 'suspiciousFindings'
    | 'uncertainFindings'
    | 'manualFindings'
    | 'totalBboxes'
    | 'verifiedFindings'
    | 'conflictFindings'
    | 'consensusStatus'
  >
): CaseSummary {
  return {
    imageId: row.imageId,
    split: row.split,
    imageUrl: row.imageUrl,
    previewText: row.previewText,
    totalFindings: row.totalFindings,
    abnormalFindings: row.abnormalFindings,
    normalFindings: row.normalFindings,
    suspiciousFindings: row.suspiciousFindings,
    uncertainFindings: row.uncertainFindings,
    manualFindings: row.manualFindings,
    totalBboxes: row.totalBboxes,
    verifiedFindings: row.verifiedFindings,
    conflictFindings: row.conflictFindings,
    consensusStatus: row.consensusStatus as CaseConsensusStatus,
  };
}

function mapReviewJoinRow(row: {
  review: typeof findingReviews.$inferSelect;
  username: string;
  displayName: string;
  reviewerSlot: number | null;
}): FindingReview {
  const boxesSnapshot = (
    Array.isArray(row.review.boxesSnapshot) ? row.review.boxesSnapshot : []
  )
    .map((b) => normalizeBox(b))
    .filter((b): b is BoundingBox => b !== null);

  return {
    id: row.review.id,
    findingId: row.review.findingId,
    imageId: row.review.imageId,
    userId: row.review.userId,
    username: row.username,
    displayName: row.displayName,
    reviewerSlot: row.reviewerSlot,
    decision: row.review.decision === 'rejected' ? 'rejected' : 'approved',
    findingTextSnapshot: row.review.findingTextSnapshot,
    abnormalityTagSnapshot: row.review.abnormalityTagSnapshot,
    boxesSnapshot,
    note: row.review.note,
    isFinalResolution: row.review.isFinalResolution,
    updatedAt: row.review.updatedAt.toISOString(),
  };
}

function mapInferenceEntity(row: typeof modelInferences.$inferSelect): ModelInference {
  const rawBoxes = Array.isArray(row.predictedBoxes) ? row.predictedBoxes : [];
  const predictedBoxes: PredictedBox[] = [];
  for (const item of rawBoxes) {
    const box = normalizeBox(item);
    if (!box) continue;
    predictedBoxes.push({
      box,
      confidence: normalizeBoxScore(item),
      label: item && typeof item === 'object' && 'label' in item ? item.label : undefined,
    });
  }

  return {
    id: row.id,
    imageId: row.imageId,
    findingId: row.findingId,
    runBatchId: row.runBatchId,
    modelName: row.modelName,
    modelVersion: row.modelVersion,
    predictedFinding: row.predictedFinding,
    predictedAbnormality: row.predictedAbnormality,
    predictedBoxes,
    isSelected: row.isSelected,
    isStarred: row.isStarred,
    evaluatedBy: row.evaluatedBy,
    evalNote: row.evalNote,
    createdAt: row.createdAt.toISOString(),
  };
}

async function ensureLocalSeed(): Promise<{
  cases: XrayCase[];
  findings: ReferenceFinding[];
}> {
  try {
    const [cRaw, fRaw] = await Promise.all([
      fs.readFile(LOCAL_CASES_PATH, 'utf-8'),
      fs.readFile(LOCAL_FINDINGS_PATH, 'utf-8'),
    ]);
    const localCases = JSON.parse(cRaw) as XrayCase[];
    const localFindings = JSON.parse(fRaw) as ReferenceFinding[];
    if (Array.isArray(localCases) && localCases.length > 0 && Array.isArray(localFindings)) {
      return { cases: localCases, findings: localFindings };
    }
  } catch {
  }

  const cleanedText = await fs.readFile(CLEANED_CSV_PATH, 'utf-8');
  let preText: string | undefined;
  try {
    preText = await fs.readFile(PRE_CSV_PATH, 'utf-8');
  } catch {
  }
  const parsed = parseCleaned5400Csv(cleanedText, preText);
  const findingsByImg = new Map<string, ReferenceFinding[]>();
  for (const f of parsed.findings) {
    const arr = findingsByImg.get(f.imageId) ?? [];
    arr.push(f);
    findingsByImg.set(f.imageId, arr);
  }
  const fullCases: XrayCase[] = parsed.cases.map((c) => ({
    ...c,
    findings: findingsByImg.get(c.imageId) ?? [],
  }));

  try {
    await fs.writeFile(LOCAL_CASES_PATH, JSON.stringify(fullCases), 'utf-8');
    await fs.writeFile(LOCAL_FINDINGS_PATH, JSON.stringify(parsed.findings), 'utf-8');
  } catch {
  }

  return { cases: fullCases, findings: parsed.findings };
}

async function writeLocalStore(
  localCases: XrayCase[],
  localFindings: ReferenceFinding[]
): Promise<void> {
  localWriteChain = localWriteChain.then(async () => {
    const tmpC = `${LOCAL_CASES_PATH}.tmp`;
    const tmpF = `${LOCAL_FINDINGS_PATH}.tmp`;
    await fs.writeFile(tmpC, JSON.stringify(localCases), 'utf-8');
    await fs.rename(tmpC, LOCAL_CASES_PATH);
    await fs.writeFile(tmpF, JSON.stringify(localFindings), 'utf-8');
    await fs.rename(tmpF, LOCAL_FINDINGS_PATH);
  });
  return localWriteChain;
}

export async function getDatasetStats(): Promise<DatasetStats> {
  if (hasDatabase()) {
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

  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const manualFindings = localFindings.filter((f) => f.boxes.length === 0).length;
  return localCases.reduce<DatasetStats>(
    (acc, c) => {
      acc.totalCases++;
      acc.totalFindings += c.totalFindings;
      acc.abnormalFindings += c.abnormalFindings;
      acc.normalFindings += c.normalFindings;
      acc.suspiciousFindings += c.suspiciousFindings;
      acc.uncertainFindings += c.uncertainFindings;
      acc.verifiedFindings += c.verifiedFindings;
      acc.totalBboxes += c.totalBboxes;
      if (c.consensusStatus === 'conflict') acc.conflictCases++;
      if (c.consensusStatus === 'agreed' || c.consensusStatus === 'resolved') acc.resolvedCases++;
      return acc;
    },
    {
      totalCases: 0,
      totalFindings: 0,
      abnormalFindings: 0,
      normalFindings: 0,
      suspiciousFindings: 0,
      uncertainFindings: 0,
      verifiedFindings: 0,
      conflictCases: 0,
      resolvedCases: 0,
      totalBboxes: 0,
      manualFindings,
    }
  );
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

export interface ListCasesParams {
  page?: number;
  limit?: number;
  filter?: CaseFilter;
  split?: SplitFilter;
  q?: string;
}

export const DEFAULT_CASES_PAGE_SIZE = 120;

export async function listCases(params: ListCasesParams = {}): Promise<CasesPagePayload> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, Math.min(250, params.limit ?? DEFAULT_CASES_PAGE_SIZE));
  const offset = (page - 1) * limit;
  const filter: CaseFilter = params.filter ?? 'all';
  const split: SplitFilter = params.split ?? 'all';
  const q = (params.q ?? '').trim();

  if (hasDatabase()) {
    const db = getDb();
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

  const { cases: localCases } = await ensureLocalSeed();
  const qLower = q.toLowerCase();
  const filtered = localCases.filter((c) => {
    if (split !== 'all' && c.split !== split) return false;
    if (
      filter === 'pending' &&
      (c.consensusStatus === 'agreed' ||
        c.consensusStatus === 'resolved' ||
        (c.totalFindings > 0 && c.verifiedFindings === c.totalFindings))
    ) {
      return false;
    }
    if (filter === 'abnormal' && c.abnormalFindings === 0 && c.suspiciousFindings === 0) {
      return false;
    }
    if (filter === 'has_boxes' && c.totalBboxes === 0) return false;
    if (filter === 'manual' && c.manualFindings === 0) return false;
    if (filter === 'conflict' && c.consensusStatus !== 'conflict') return false;
    if (
      filter === 'verified' &&
      c.consensusStatus !== 'agreed' &&
      c.consensusStatus !== 'resolved' &&
      !(c.totalFindings > 0 && c.verifiedFindings === c.totalFindings)
    ) {
      return false;
    }
    if (qLower) {
      return (
        c.imageId.toLowerCase().includes(qLower) ||
        c.rawFindingText.toLowerCase().includes(qLower) ||
        c.previewText.toLowerCase().includes(qLower)
      );
    }
    return true;
  });

  const stats = await getDatasetStats();
  return {
    cases: filtered.slice(offset, offset + limit),
    totalMatched: filtered.length,
    page,
    limit,
    stats,
  };
}

export async function getCaseDetail(imageId: string): Promise<XrayCase | null> {
  if (hasDatabase()) {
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

  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const c = localCases.find((item) => item.imageId === imageId);
  if (!c) return null;
  return {
    ...c,
    findings: localFindings
      .filter((f) => f.imageId === imageId)
      .sort((a, b) => a.rfIndex - b.rfIndex),
  };
}

async function recomputeCaseSummaryInDb(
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
        WHEN agg.total_findings > 0 AND agg.verified_findings = agg.total_findings THEN 'agreed'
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
  if (!row) return null;

  return {
    imageId: String(row.image_id),
    split: String(row.split ?? 'train'),
    imageUrl: String(row.image_url ?? ''),
    previewText: String(row.preview_text ?? ''),
    totalFindings: Number(row.total_findings ?? 0),
    abnormalFindings: Number(row.abnormal_findings ?? 0),
    normalFindings: Number(row.normal_findings ?? 0),
    suspiciousFindings: Number(row.suspicious_findings ?? 0),
    uncertainFindings: Number(row.uncertain_findings ?? 0),
    manualFindings: Number(row.manual_findings ?? 0),
    totalBboxes: Number(row.total_bboxes ?? 0),
    verifiedFindings: Number(row.verified_findings ?? 0),
    conflictFindings: Number(row.conflict_findings ?? 0),
    consensusStatus: String(row.consensus_status ?? 'pending') as CaseConsensusStatus,
  };
}

function evaluateConsensusFromReviews(reviews: FindingReview[]): {
  consensusStatus: ConsensusStatus;
  verificationStatus: VerificationStatus;
  finalReviewerId: string | null;
} {
  const finalRev = reviews.find((r) => r.isFinalResolution || r.reviewerSlot === 3);
  if (finalRev) {
    return {
      consensusStatus: 'resolved',
      verificationStatus: finalRev.decision === 'approved' ? 'verified' : 'pending',
      finalReviewerId: finalRev.userId,
    };
  }

  const r1 = reviews.find((r) => r.reviewerSlot === 1);
  const r2 = reviews.find((r) => r.reviewerSlot === 2);

  if (!r1 && !r2) {
    return { consensusStatus: 'pending', verificationStatus: 'pending', finalReviewerId: null };
  }

  if (!r1 || !r2) {
    return { consensusStatus: 'partial', verificationStatus: 'pending', finalReviewerId: null };
  }

  const isAgreed =
    r1.decision === r2.decision &&
    r1.findingTextSnapshot.trim() === r2.findingTextSnapshot.trim() &&
    r1.abnormalityTagSnapshot.trim() === r2.abnormalityTagSnapshot.trim() &&
    boxesEqual(r1.boxesSnapshot, r2.boxesSnapshot);

  if (isAgreed) {
    return {
      consensusStatus: 'agreed',
      verificationStatus: r1.decision === 'approved' ? 'verified' : 'pending',
      finalReviewerId: null,
    };
  }

  return { consensusStatus: 'conflict', verificationStatus: 'pending', finalReviewerId: null };
}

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

  if (hasDatabase()) {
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

      const evaluated = evaluateConsensusFromReviews(reviews);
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

  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const targetIdx = localFindings.findIndex((f) => f.id === id);
  if (targetIdx === -1) return null;
  const current = localFindings[targetIdx];
  const nextBoxes = sanitizedBoxes ?? current.boxes;
  const mappedTag =
    patch.abnormalityTag !== undefined
      ? mapAbnormalityTag(patch.abnormalityTag)
      : { tag: current.abnormalityTag, status: current.abnormalityStatus };

  const updated: ReferenceFinding = {
    ...current,
    boxes: nextBoxes,
    boxCount: nextBoxes.length,
    findingText:
      patch.findingText !== undefined
        ? patch.findingText.trim() || current.findingText
        : current.findingText,
    abnormalityTag: mappedTag.tag,
    abnormalityStatus: mappedTag.status,
    verificationStatus: patch.verificationStatus ?? current.verificationStatus,
    doctorNote: patch.doctorNote !== undefined ? patch.doctorNote : current.doctorNote,
    updatedAt: nowIso,
  };
  localFindings[targetIdx] = updated;

  let caseSummary: CaseSummary | null = null;
  const cIdx = localCases.findIndex((c) => c.imageId === current.imageId);
  if (cIdx >= 0) {
    const caseFindings = localFindings.filter((f) => f.imageId === current.imageId);
    localCases[cIdx] = {
      ...localCases[cIdx],
      findings: caseFindings,
      totalBboxes: caseFindings.reduce((sum, f) => sum + f.boxes.length, 0),
      manualFindings: caseFindings.filter((f) => f.boxes.length === 0).length,
      verifiedFindings: caseFindings.filter((f) => f.verificationStatus === 'verified').length,
      abnormalFindings: caseFindings.filter((f) => f.abnormalityStatus === 'abnormal').length,
      normalFindings: caseFindings.filter((f) => f.abnormalityStatus === 'normal').length,
    };
    caseSummary = localCases[cIdx];
  }
  await writeLocalStore(localCases, localFindings);
  return { finding: updated, caseSummary };
}

export async function verifyCaseFindings(
  imageId: string,
  verificationStatus: VerificationStatus,
  user?: AuthUser | null
): Promise<{ findings: ReferenceFinding[]; caseSummary: CaseSummary | null }> {
  const now = new Date();
  const nowIso = now.toISOString();

  if (hasDatabase()) {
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
          const evaluated = evaluateConsensusFromReviews(byFinding.get(f.id) ?? []);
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

  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const updatedList: ReferenceFinding[] = [];
  for (let i = 0; i < localFindings.length; i++) {
    if (localFindings[i].imageId === imageId) {
      localFindings[i] = { ...localFindings[i], verificationStatus, updatedAt: nowIso };
      updatedList.push(localFindings[i]);
    }
  }
  let caseSummary: CaseSummary | null = null;
  const cIdx = localCases.findIndex((c) => c.imageId === imageId);
  if (cIdx >= 0) {
    localCases[cIdx] = {
      ...localCases[cIdx],
      findings: updatedList,
      verifiedFindings: verificationStatus === 'verified' ? updatedList.length : 0,
    };
    caseSummary = localCases[cIdx];
  }
  await writeLocalStore(localCases, localFindings);
  return { findings: updatedList, caseSummary };
}

export async function getAllFindingsForExport(): Promise<
  Array<ReferenceFinding & { split: string }>
> {
  if (hasDatabase()) {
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

  const { cases: localCases, findings: localFindings } = await ensureLocalSeed();
  const splitByImg = new Map(localCases.map((c) => [c.imageId, c.split]));
  return localFindings.map((f) => ({
    ...f,
    split: splitByImg.get(f.imageId) ?? 'train',
  }));
}
