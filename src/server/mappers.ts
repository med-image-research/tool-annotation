import 'server-only';
import type {
  cases,
  findingReviews,
  inferenceRuns,
  modelInferences,
  referenceFindings,
} from '@/db/schema';
import { mapAbnormalityTag } from '@/domain/abnormality';
import { normalizeBox, normalizeBoxScore } from '@/domain/bbox';
import type {
  AbnormalityStatus,
  BoundingBox,
  CaseConsensusStatus,
  CaseSummary,
  ConsensusStatus,
  FindingReview,
  InferenceRunMeta,
  ModelInference,
  PredictedBox,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types';

export function mapFindingEntity(
  row: typeof referenceFindings.$inferSelect
): ReferenceFinding {
  const rawArr = Array.isArray(row.boxes) ? row.boxes : [];
  const boxes: BoundingBox[] = [];
  const boxScores: (number | null)[] = [];
  const rawScores = Array.isArray(row.boxScores) ? row.boxScores : [];
  for (const [index, item] of rawArr.entries()) {
    const box = normalizeBox(item);
    if (!box) continue;
    boxes.push(box);
    boxScores.push(normalizeBoxScore(rawScores[index]) ?? normalizeBoxScore(item));
  }

  const verificationStatus: VerificationStatus =
    row.verificationStatus === 'verified' ? 'verified' : 'pending';
  const mappedAbn = mapAbnormalityTag(row.abnormalityTag);

  return {
    id: row.id,
    imageId: row.imageId,
    rfLabel: row.rfLabel,
    rfIndex: row.rfIndex,
    findingText: row.findingText,
    originalFindingText: row.originalFindingText || row.findingText,
    abnormalityTag: row.abnormalityTag,
    abnormalityStatus: (row.abnormalityStatus || mappedAbn.status) as AbnormalityStatus,
    boxes,
    boxScores,
    boxCount: boxes.length,
    verificationStatus,
    consensusStatus: row.consensusStatus as ConsensusStatus,
    finalReviewerId: row.finalReviewerId,
    doctorNote: row.doctorNote,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapCaseSummaryEntity(
  row: Pick<
    typeof cases.$inferSelect,
    | 'imageId'
    | 'split'
    | 'previewText'
    | 'totalFindings'
    | 'abnormalFindings'
    | 'normalFindings'
    | 'suspiciousFindings'
    | 'uncertainFindings'
    | 'totalBboxes'
    | 'verifiedFindings'
    | 'conflictFindings'
    | 'consensusStatus'
  >
): CaseSummary {
  return {
    imageId: row.imageId,
    split: row.split,
    previewText: row.previewText,
    totalFindings: row.totalFindings,
    abnormalFindings: row.abnormalFindings,
    normalFindings: row.normalFindings,
    suspiciousFindings: row.suspiciousFindings,
    uncertainFindings: row.uncertainFindings,
    manualFindings: 0,
    totalBboxes: row.totalBboxes,
    verifiedFindings: row.verifiedFindings,
    conflictFindings: row.conflictFindings,
    consensusStatus: row.consensusStatus as CaseConsensusStatus,
  };
}

export function mapRawCaseSummaryRow(row: Record<string, unknown>): CaseSummary {
  return {
    imageId: String(row.image_id),
    split: String(row.split ?? 'train'),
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

export function mapReviewJoinRow(row: {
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
    decision:
      row.review.decision === 'rejected'
        ? 'rejected'
        : row.review.decision === 'draft'
          ? 'draft'
          : 'approved',
    findingTextSnapshot: row.review.findingTextSnapshot,
    abnormalityTagSnapshot: row.review.abnormalityTagSnapshot,
    boxesSnapshot,
    note: row.review.note,
    isFinalResolution: row.review.isFinalResolution,
    updatedAt: row.review.updatedAt.toISOString(),
  };
}

export function mapInferenceRunMeta(
  run?: typeof inferenceRuns.$inferSelect | null
): InferenceRunMeta | null {
  if (!run) return null;
  const cfg = (run.configuration ?? {}) as Record<string, unknown>;
  const nestedCfg =
    cfg.config && typeof cfg.config === 'object'
      ? (cfg.config as Record<string, unknown>)
      : {};
  const env = (
    run.environment && typeof run.environment === 'object'
      ? run.environment
      : cfg.environment && typeof cfg.environment === 'object'
        ? cfg.environment
        : {}
  ) as Record<string, unknown>;

  const gpu =
    typeof env.gpu === 'string'
      ? env.gpu
      : typeof cfg.gpu === 'string'
        ? cfg.gpu
        : undefined;
  const batchSize =
    typeof cfg.batch_size === 'number'
      ? cfg.batch_size
      : typeof nestedCfg.batch_size === 'number'
        ? nestedCfg.batch_size
        : typeof cfg.batchSize === 'number'
          ? cfg.batchSize
          : undefined;
  const quantization =
    typeof cfg.quantization === 'string'
      ? cfg.quantization
      : typeof cfg.load_in_4bit === 'boolean' && cfg.load_in_4bit
        ? '4-bit'
        : undefined;
  const computeDtype =
    typeof cfg.compute_dtype === 'string'
      ? cfg.compute_dtype
      : typeof cfg.torch_dtype === 'string'
        ? cfg.torch_dtype
        : undefined;
  const timingType =
    typeof cfg.timing_type === 'string' ? cfg.timing_type : undefined;

  return {
    runId: run.runId,
    gpu,
    batchSize,
    quantization,
    computeDtype,
    timingType,
  };
}

export function mapInferenceEntity(
  row: typeof modelInferences.$inferSelect,
  run?: typeof inferenceRuns.$inferSelect | null
): ModelInference {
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
    runId: row.runId ?? null,
    imageId: row.imageId,
    findingId: row.findingId,
    runBatchId: row.runBatchId,
    modelName: row.modelName,
    modelVersion: row.modelVersion,
    predictedFinding: row.predictedFinding,
    predictedBoxes,
    latencyMs: row.latencyMs ?? null,
    rawOutput: row.rawOutput ?? null,
    runMeta: mapInferenceRunMeta(run),
    isSelected: row.isSelected,
    createdAt: row.createdAt.toISOString(),
  };
}
