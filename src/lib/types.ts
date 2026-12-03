export type BoundingBox = [number, number, number, number];

export type VerificationStatus = 'pending' | 'verified';

export type AbnormalityStatus =
  | 'abnormal'
  | 'normal'
  | 'suspicious'
  | 'uncertain'
  | 'other';

export type ConsensusStatus =
  | 'pending'
  | 'partial'
  | 'agreed'
  | 'conflict'
  | 'resolved';

export type CaseConsensusStatus =
  | 'pending'
  | 'in_progress'
  | 'agreed'
  | 'conflict'
  | 'resolved';

export type CaseFilter =
  | 'all'
  | 'pending'
  | 'abnormal'
  | 'has_boxes'
  | 'manual'
  | 'conflict'
  | 'verified';

export type SplitFilter = 'all' | 'train' | 'val' | 'test';

export type UserRole = 'reviewer' | 'adjudicator' | 'admin';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  reviewerSlot: number | null;
}

export interface FindingReview {
  id: number;
  findingId: string;
  imageId: string;
  userId: string;
  username: string;
  displayName: string;
  reviewerSlot: number | null;
  decision: 'approved' | 'rejected' | 'draft';
  findingTextSnapshot: string;
  abnormalityTagSnapshot: string;
  boxesSnapshot: BoundingBox[];
  note: string;
  isFinalResolution: boolean;
  updatedAt: string;
}

export interface AtomicImpressionItem {
  index: number;
  abnormalityTag: string;
  abnormalityStatus: AbnormalityStatus;
  text: string;
}

export interface PredictedBox {
  box: BoundingBox;
  confidence: number | null;
  label?: string;
}

export interface InferenceRunMeta {
  runId?: string;
  gpu?: string;
  batchSize?: number;
  quantization?: string;
  computeDtype?: string;
  timingType?: string;
}

export interface ModelInference {
  id: number;
  runId: string | null;
  imageId: string;
  findingId: string | null;
  runBatchId: string;
  modelName: string;
  modelVersion: string;
  predictedFinding: string;
  predictedBoxes: PredictedBox[];
  latencyMs: number | null;
  rawOutput: unknown;
  runMeta?: InferenceRunMeta | null;
  isSelected: boolean;
  createdAt: string;
}

export interface ReferenceFinding {
  id: string;
  imageId: string;
  rfLabel: string;
  rfIndex: number;
  findingText: string;
  originalFindingText: string;
  abnormalityTag: string;
  abnormalityStatus: AbnormalityStatus;
  boxes: BoundingBox[];
  boxScores: (number | null)[];
  boxCount: number;
  verificationStatus: VerificationStatus;
  consensusStatus: ConsensusStatus;
  finalReviewerId: string | null;
  doctorNote: string;
  updatedAt: string;
  reviews?: FindingReview[];
}

export interface CaseSummary {
  imageId: string;
  split: string;
  previewText: string;
  totalFindings: number;
  abnormalFindings: number;
  normalFindings: number;
  suspiciousFindings: number;
  uncertainFindings: number;
  manualFindings: number;
  totalBboxes: number;
  aiBboxes?: number;
  verifiedFindings: number;
  conflictFindings: number;
  consensusStatus: CaseConsensusStatus;
}

export interface XrayCase extends CaseSummary {
  rawFindingText: string;
  rawImpressionText: string;
  atomicImpression: AtomicImpressionItem[];
  findings: ReferenceFinding[];
  inferences?: ModelInference[];
}

export interface DatasetStats {
  totalCases: number;
  totalFindings: number;
  abnormalFindings: number;
  normalFindings: number;
  suspiciousFindings: number;
  uncertainFindings: number;
  verifiedFindings: number;
  conflictCases: number;
  resolvedCases: number;
  totalBboxes: number;
  aiBboxes: number;
  availableModels?: string[];
  manualFindings: number;
}

export interface CasesPagePayload {
  cases: CaseSummary[];
  totalMatched: number;
  page: number;
  limit: number;
  stats: DatasetStats;
}

export interface FindingPatchInput {
  boxes?: BoundingBox[];
  boxScores?: (number | null)[];
  findingText?: string;
  abnormalityTag?: string;
  verificationStatus?: VerificationStatus;
  doctorNote?: string;
  reviewDecision?: 'approved' | 'rejected' | 'draft';
  isFinalResolution?: boolean;
}

export interface FindingMutationResponse {
  finding: ReferenceFinding;
  caseSummary: CaseSummary | null;
}
