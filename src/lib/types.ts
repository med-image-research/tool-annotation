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
  decision: 'approved' | 'rejected';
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

export interface ModelInference {
  id: number;
  imageId: string;
  findingId: string | null;
  runBatchId: string;
  modelName: string;
  modelVersion: string;
  predictedFinding: string;
  predictedAbnormality: string;
  predictedBoxes: PredictedBox[];
  isSelected: boolean;
  isStarred: boolean;
  evaluatedBy: string | null;
  evalNote: string;
  createdAt: string;
}

export interface ReferenceFinding {
  id: string;
  imageId: string;
  rfLabel: string;
  rfIndex: number;
  imageUrl: string;
  findingText: string;
  originalFindingText: string;
  abnormalityTag: string;
  abnormalityStatus: AbnormalityStatus;
  csvStatus: string;
  boxes: BoundingBox[];
  boxScores: (number | null)[];
  originalBoxes: BoundingBox[];
  boxCount: number;
  verificationStatus: VerificationStatus;
  consensusStatus: ConsensusStatus;
  finalReviewerId: string | null;
  doctorNote: string;
  impressionRelevancePrior: 'yes' | 'no';
  updatedAt: string;
  reviews?: FindingReview[];
}

export interface CaseSummary {
  imageId: string;
  split: string;
  imageUrl: string;
  previewText: string;
  totalFindings: number;
  abnormalFindings: number;
  normalFindings: number;
  suspiciousFindings: number;
  uncertainFindings: number;
  manualFindings: number;
  totalBboxes: number;
  verifiedFindings: number;
  conflictFindings: number;
  consensusStatus: CaseConsensusStatus;
}

export interface XrayCase extends CaseSummary {
  rawFindingText: string;
  rawImpressionText: string;
  atomicImpression: AtomicImpressionItem[];
  findingStats: string;
  impressionStats: string;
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
  reviewDecision?: 'approved' | 'rejected';
  isFinalResolution?: boolean;
}

export interface FindingMutationResponse {
  finding: ReferenceFinding;
  caseSummary: CaseSummary | null;
}
