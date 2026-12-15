import type { AbnormalityStatus, ReferenceFinding } from './findings';
import type { ModelInference } from './inferences';

export type CaseConsensusStatus =
  'pending' | 'in_progress' | 'agreed' | 'conflict' | 'resolved';

export type CaseFilter =
  | 'all'
  | 'pending'
  | 'unstarted'
  | 'in_progress'
  | 'abnormal'
  | 'has_boxes'
  | 'manual'
  | 'conflict'
  | 'verified'
  | 'reviewable'
  | 'adjudicated';

export type SplitFilter = 'all' | 'train' | 'val' | 'test';

export interface AtomicImpressionItem {
  index: number;
  abnormalityTag: string;
  abnormalityStatus: AbnormalityStatus;
  text: string;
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
  reviewedFindings?: number;
  draftFindings?: number;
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
  reviewedFindings?: number;
  conflictCases: number;
  resolvedCases: number;
  totalBboxes: number;
  aiBboxes: number;
  availableModels?: string[];
  manualFindings: number;
}
