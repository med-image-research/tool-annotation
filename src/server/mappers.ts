import 'server-only';
import type {
  cases,
  findingReviews,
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
  ModelInference,
  PredictedBox,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types';

export function mapFindingEntity(
  row: typeof referenceFindings.$inferSelect,
  imageUrl = ''
): ReferenceFinding {
  const rawArr = Array.isArray(row.boxes) ? row.boxes : [];
  const boxes: BoundingBox[] = [];
  const extractedScores: (number | null)[] = [];

  for (const item of rawArr) {
    const b = normalizeBox(item);
    if (!b) continue;
    boxes.push(b);
    extractedScores.push(normalizeBoxScore(item));
  }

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

export function mapCaseSummaryEntity(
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

export function mapRawCaseSummaryRow(row: Record<string, unknown>): CaseSummary {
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
    decision: row.review.decision === 'rejected' ? 'rejected' : 'approved',
    findingTextSnapshot: row.review.findingTextSnapshot,
    abnormalityTagSnapshot: row.review.abnormalityTagSnapshot,
    boxesSnapshot,
    note: row.review.note,
    isFinalResolution: row.review.isFinalResolution,
    updatedAt: row.review.updatedAt.toISOString(),
  };
}

export function mapInferenceEntity(
  row: typeof modelInferences.$inferSelect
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
