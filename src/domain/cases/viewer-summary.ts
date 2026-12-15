import { deriveCaseSummary } from './case-summary';
import { isFindingMissingRequiredBoxes } from '../findings/finding-review';
import {
  isAdjudicatorUser,
  isCommittedDecision,
  projectFindingForViewer,
} from '../findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type { CaseSummary, XrayCase } from '@/lib/types/cases';

/** Personal progress counts decisions, never the number of drawn boxes. */
export function deriveViewerCaseSummary(
  c: Pick<XrayCase, 'imageId' | 'split' | 'previewText' | 'findings'>,
  viewer?: AuthUser | null
): CaseSummary {
  if (!viewer || isAdjudicatorUser(viewer)) return deriveCaseSummary(c);
  const findings = c.findings.map((f) => projectFindingForViewer(f, viewer));
  const summary = deriveCaseSummary({ ...c, findings });
  const reviews = findings.flatMap((f) => f.reviews ?? []);
  const reviewedFindings = reviews.filter((r) =>
    isCommittedDecision(r.decision)
  ).length;
  return {
    ...summary,
    reviewedFindings,
    draftFindings: reviews.filter((r) => r.decision === 'draft').length,
    manualFindings: findings.filter(
      (f) =>
        isFindingMissingRequiredBoxes(f) &&
        f.reviews?.[0]?.decision !== 'rejected'
    ).length,
    consensusStatus:
      findings.length > 0 && reviewedFindings === findings.length
        ? 'resolved'
        : reviews.length > 0
          ? 'in_progress'
          : 'pending',
  };
}
