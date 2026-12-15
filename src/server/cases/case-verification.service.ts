import 'server-only';
import { assertReviewerWrite } from '@/domain/findings/adjudication';
import { listFindingReviews } from '@/server/findings/persistence/reviews.repository';
import { createCaseReviewSnapshot } from '@/domain/findings/review-snapshots';
import { hasDatabase } from '@/server/persistence/storage';
import { mapAbnormalityTag } from '@/domain/findings/abnormality';
import { assertCaseReadyForVerification } from '@/domain/cases/case-review';
import {
  evaluateFindingConsensus,
  isAdjudicatorUser,
  mergeFindingReview,
  projectFindingForViewer,
} from '@/domain/findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type { CaseSummary } from '@/lib/types/cases';
import type {
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';
import { recomputeCaseSummaryInDb } from '@/server/cases/persistence/case-summaries.repository';
import { verifyLocalCaseFindings } from '@/server/persistence/local/local-store';
import {
  listStoredCaseFindings,
  saveCaseReviewState,
  setStoredCaseVerification,
  type FindingGroundTruthUpdate,
} from '@/server/findings/persistence/findings.repository';

export async function verifyCaseFindings(
  imageId: string,
  verificationStatus: VerificationStatus,
  user?: AuthUser | null
): Promise<{ findings: ReferenceFinding[]; caseSummary: CaseSummary | null }> {
  assertReviewerWrite(user);
  const now = new Date();
  const nowIso = now.toISOString();

  if (!hasDatabase()) {
    return verifyLocalCaseFindings(imageId, verificationStatus, nowIso, user);
  }

  const [currentFindings, existingRevRows] = await Promise.all([
    listStoredCaseFindings(imageId),
    listFindingReviews({ imageId }),
  ]);

  if (user && currentFindings.length > 0) {
    const isFinal = isAdjudicatorUser(user);

    const byFinding = new Map<string, FindingReview[]>();
    for (const mapped of existingRevRows) {
      const arr = byFinding.get(mapped.findingId) ?? [];
      arr.push(mapped);
      byFinding.set(mapped.findingId, arr);
    }

    assertCaseReadyForVerification(
      currentFindings.map((finding) => ({
        ...finding,
        reviews: byFinding.get(finding.id) ?? [],
      })),
      verificationStatus,
      user
    );

    const reviews = currentFindings.map((f) => {
      const existingList = byFinding.get(f.id) ?? [];
      const projection = projectFindingForViewer(
        { ...f, reviews: existingList },
        user
      );
      const nextRev = createCaseReviewSnapshot(
        projection,
        verificationStatus,
        user,
        nowIso
      );
      const merged = mergeFindingReview(existingList, nextRev);
      byFinding.set(f.id, merged.reviews);

      return nextRev;
    });

    const groundTruthUpdates: FindingGroundTruthUpdate[] = [];
    const consensusUpdates = currentFindings.map((finding, index) => {
      const review = reviews[index];
      const evaluated = evaluateFindingConsensus(
        byFinding.get(finding.id) ?? []
      );
      if (evaluated.consensusStatus === 'agreed' && !isFinal) {
        const mappedTag = mapAbnormalityTag(review.abnormalityTagSnapshot);
        groundTruthUpdates.push({
          id: finding.id,
          boxes: review.boxesSnapshot,
          findingText: review.findingTextSnapshot,
          abnormalityTag: mappedTag.tag,
          abnormalityStatus: mappedTag.status,
          doctorNote: review.note,
        });
      }
      return {
        id: finding.id,
        verificationStatus: evaluated.verificationStatus,
        consensusStatus: evaluated.consensusStatus,
        finalReviewerId: evaluated.finalReviewerId,
      };
    });
    await saveCaseReviewState(
      reviews,
      consensusUpdates,
      groundTruthUpdates,
      now
    );

    const [updatedFindings, caseSummary] = await Promise.all([
      listStoredCaseFindings(imageId),
      recomputeCaseSummaryInDb(imageId, isFinal ? user.id : null, user),
    ]);

    const findings = updatedFindings.map((finding) =>
      projectFindingForViewer(
        {
          ...finding,
          reviews: byFinding.get(finding.id) ?? [],
        },
        user
      )
    );

    return { findings, caseSummary };
  }

  await setStoredCaseVerification(imageId, verificationStatus, now);
  const [findings, caseSummary] = await Promise.all([
    listStoredCaseFindings(imageId),
    recomputeCaseSummaryInDb(imageId),
  ]);
  return { findings, caseSummary };
}
