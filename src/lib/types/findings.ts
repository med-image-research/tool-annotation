import type { BoundingBox } from './geometry';
import type { UserRole } from './auth';

export type VerificationStatus = 'pending' | 'verified';

export type AbnormalityStatus =
  'abnormal' | 'normal' | 'suspicious' | 'uncertain' | 'other';

export type ConsensusStatus =
  'pending' | 'partial' | 'agreed' | 'conflict' | 'resolved';

export type AdjudicationAction = 'accept' | 'reject';
export type OpinionDisposition = 'pending' | 'accepted' | 'rejected';
export interface AdjudicationRejection {
  reviewerId: string;
  reviewUpdatedAt: string;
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
  sourceReviewUserId?: string | null;
  adjudicationRejections?: AdjudicationRejection[];
  userRole?: UserRole;
  updatedAt: string;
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
