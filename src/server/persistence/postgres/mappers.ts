import 'server-only';
import type {
  cases,
  findingReviews,
  modelInferences,
  referenceFindings,
} from '@/db/schema';
import { mapAbnormalityTag } from '@/domain/findings/abnormality';
import { normalizeBox, normalizeBoxScore } from '@/domain/annotations/bbox';
import type {
  AbnormalityStatus,
  ConsensusStatus,
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';
import type { BoundingBox } from '@/lib/types/geometry';
import type { CaseConsensusStatus, CaseSummary } from '@/lib/types/cases';
import type { ModelInference, PredictedBox } from '@/lib/types/inferences';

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
    boxScores.push(
      normalizeBoxScore(rawScores[index]) ?? normalizeBoxScore(item)
    );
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
    abnormalityStatus: (row.abnormalityStatus ||
      mappedAbn.status) as AbnormalityStatus,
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

export function mapRawCaseSummaryRow(
  row: Record<string, unknown>
): CaseSummary {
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
    consensusStatus: String(
      row.consensus_status ?? 'pending'
    ) as CaseConsensusStatus,
  };
}

export function mapReviewJoinRow(row: {
  review: typeof findingReviews.$inferSelect;
  username: string;
  displayName: string;
  reviewerSlot: number | null;
  userRole?: string;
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
    userRole:
      row.userRole === 'adjudicator' || row.userRole === 'admin'
        ? row.userRole
        : 'reviewer',
    sourceReviewUserId: row.review.sourceReviewUserId ?? null,
    adjudicationRejections: row.review.adjudicationRejections ?? [],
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
      label:
        item && typeof item === 'object' && 'label' in item
          ? item.label
          : undefined,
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
    predictedBoxes,
    isSelected: row.isSelected,
    createdAt: row.createdAt.toISOString(),
  };
}
