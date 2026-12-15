import {
  findFindingMissingBoxes,
  isAdjudicatorUser,
  projectFindingForViewer,
} from '../findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type {
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';

export function parseCaseVerification(
  input: unknown
): { verificationStatus: VerificationStatus } | { error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Case verification must be an object' };
  }
  const status = (input as Record<string, unknown>).verificationStatus;
  if (status !== 'pending' && status !== 'verified') {
    return { error: 'Invalid verificationStatus' };
  }
  return { verificationStatus: status };
}

export class IncompleteCaseReviewError extends Error {
  constructor(
    public readonly findingId: string,
    label: string
  ) {
    super(
      `${label} chưa có khung tổn thương. Hãy chọn hoặc vẽ khung trước khi xác nhận ca.`
    );
    this.name = 'IncompleteCaseReviewError';
  }
}

export function assertCaseReadyForVerification(
  findings: readonly ReferenceFinding[],
  verificationStatus: VerificationStatus,
  user?: AuthUser | null
): void {
  if (verificationStatus !== 'verified' || !user || isAdjudicatorUser(user))
    return;
  const projections = findings.map((finding) =>
    projectFindingForViewer(finding, user)
  );
  const missing = findFindingMissingBoxes(projections, user);
  if (missing) throw new IncompleteCaseReviewError(missing.id, missing.rfLabel);
}
