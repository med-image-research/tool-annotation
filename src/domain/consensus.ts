import { boxesEqual } from './bbox';
import type {
  AuthUser,
  CaseSummary,
  ConsensusStatus,
  DatasetStats,
  FindingReview,
  VerificationStatus,
  XrayCase,
} from '@/lib/types';

export function isAdjudicatorUser(
  user?: Pick<AuthUser, 'role' | 'reviewerSlot'> | null
): boolean {
  return Boolean(user && (user.role === 'adjudicator' || user.reviewerSlot === 3));
}

export function mergeFindingReview(
  existingReviews: FindingReview[],
  nextReview: FindingReview
): {
  reviews: FindingReview[];
  consensusStatus: ConsensusStatus;
  verificationStatus: VerificationStatus;
  finalReviewerId: string | null;
} {
  const reviews = [
    ...existingReviews.filter((r) => r.userId !== nextReview.userId),
    nextReview,
  ].sort((a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99));

  return {
    reviews,
    ...evaluateFindingConsensus(reviews),
  };
}

export function evaluateFindingConsensus(reviews: FindingReview[]): {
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

  const agreed =
    r1.decision === r2.decision &&
    r1.findingTextSnapshot.trim() === r2.findingTextSnapshot.trim() &&
    r1.abnormalityTagSnapshot.trim() === r2.abnormalityTagSnapshot.trim() &&
    boxesEqual(r1.boxesSnapshot, r2.boxesSnapshot);

  if (agreed) {
    return {
      consensusStatus: 'agreed',
      verificationStatus: r1.decision === 'approved' ? 'verified' : 'pending',
      finalReviewerId: null,
    };
  }

  return { consensusStatus: 'conflict', verificationStatus: 'pending', finalReviewerId: null };
}

export function deriveCaseSummary(
  c: Pick<XrayCase, 'imageId' | 'split' | 'imageUrl' | 'previewText' | 'findings'>
): CaseSummary {
  const totalBboxes = c.findings.reduce((s, f) => s + f.boxes.length, 0);
  const manualFindings = c.findings.filter((f) => f.boxes.length === 0).length;
  const verifiedFindings = c.findings.filter(
    (f) => f.verificationStatus === 'verified'
  ).length;
  const conflictFindings = c.findings.filter(
    (f) => f.consensusStatus === 'conflict'
  ).length;
  const abnormalFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'abnormal'
  ).length;
  const normalFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'normal'
  ).length;
  const suspiciousFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'suspicious'
  ).length;
  const uncertainFindings = c.findings.filter(
    (f) => f.abnormalityStatus === 'uncertain'
  ).length;

  const agreedOrResolved = c.findings.filter(
    (f) => f.consensusStatus === 'agreed' || f.consensusStatus === 'resolved'
  ).length;

  const consensusStatus: CaseSummary['consensusStatus'] =
    conflictFindings > 0
      ? 'conflict'
      : c.findings.length > 0 && c.findings.every((f) => f.consensusStatus === 'resolved')
        ? 'resolved'
        : c.findings.length > 0 &&
            (agreedOrResolved === c.findings.length ||
              verifiedFindings === c.findings.length)
          ? 'agreed'
          : verifiedFindings > 0 || c.findings.some((f) => f.consensusStatus !== 'pending')
            ? 'in_progress'
            : 'pending';

  return {
    imageId: c.imageId,
    split: c.split,
    imageUrl: c.imageUrl,
    previewText: c.previewText,
    totalFindings: c.findings.length,
    abnormalFindings,
    normalFindings,
    suspiciousFindings,
    uncertainFindings,
    manualFindings,
    totalBboxes,
    verifiedFindings,
    conflictFindings,
    consensusStatus,
  };
}

export function applyStatsDelta(
  prevStats: DatasetStats,
  prevSummary: CaseSummary,
  nextSummary: CaseSummary
): DatasetStats {
  const wasConflict = prevSummary.consensusStatus === 'conflict' ? 1 : 0;
  const nowConflict = nextSummary.consensusStatus === 'conflict' ? 1 : 0;
  const wasResolved =
    prevSummary.consensusStatus === 'agreed' ||
    prevSummary.consensusStatus === 'resolved'
      ? 1
      : 0;
  const nowResolved =
    nextSummary.consensusStatus === 'agreed' ||
    nextSummary.consensusStatus === 'resolved'
      ? 1
      : 0;

  return {
    ...prevStats,
    verifiedFindings:
      prevStats.verifiedFindings +
      (nextSummary.verifiedFindings - prevSummary.verifiedFindings),
    totalBboxes:
      prevStats.totalBboxes + (nextSummary.totalBboxes - prevSummary.totalBboxes),
    manualFindings:
      prevStats.manualFindings +
      (nextSummary.manualFindings - prevSummary.manualFindings),
    conflictCases: prevStats.conflictCases + (nowConflict - wasConflict),
    resolvedCases: prevStats.resolvedCases + (nowResolved - wasResolved),
  };
}
