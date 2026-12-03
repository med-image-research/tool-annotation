'use client';

import { useCallback } from 'react';
import { isFindingMissingRequiredBoxes } from '@/domain/finding-review';
import { findFindingMissingBoxes, isAdjudicatorUser } from '@/domain/consensus';
import type { AuthUser, FindingReview, XrayCase } from '@/lib/types';
import type { useUpdateFindingMutation, useVerifyCaseMutation } from './useFindingMutations';

interface WorkstationReviewActionsOptions {
  currentCase: XrayCase | null;
  currentUser: AuthUser;
  updateFinding: ReturnType<typeof useUpdateFindingMutation>['mutate'];
  verifyCase: ReturnType<typeof useVerifyCaseMutation>['mutate'];
  setActiveFindingId: (findingId: string) => void;
  goNextCase: () => Promise<void>;
}

export function useWorkstationReviewActions({
  currentCase,
  currentUser,
  updateFinding,
  verifyCase,
  setActiveFindingId,
  goNextCase,
}: WorkstationReviewActionsOptions) {
  const handleReviewFinding = useCallback(
    (
      findingId: string,
      decision: 'approved' | 'rejected' | 'draft',
      isFinalResolution = false
    ) => {
      if (!currentCase) return;
      if (decision === 'approved') {
        const target = currentCase.findings.find((f) => f.id === findingId);
        if (target && isFindingMissingRequiredBoxes(target)) {
          setActiveFindingId(findingId);
          return;
        }
      }
      updateFinding({
        imageId: currentCase.imageId,
        findingId,
        patch: { reviewDecision: decision, isFinalResolution },
      });
    },
    [currentCase, updateFinding, setActiveFindingId]
  );

  const handleAdoptReview = useCallback(
    (findingId: string, review: FindingReview) => {
      if (!currentCase) return;
      updateFinding({
        imageId: currentCase.imageId,
        findingId,
        patch: {
          findingText: review.findingTextSnapshot,
          abnormalityTag: review.abnormalityTagSnapshot,
          boxes: review.boxesSnapshot,
          reviewDecision: review.decision === 'rejected' ? 'rejected' : 'approved',
          isFinalResolution: true,
        },
      });
    },
    [currentCase, updateFinding]
  );

  const handleVerifyAllAndNext = useCallback(() => {
    if (!currentCase) return;
    if (!isAdjudicatorUser(currentUser)) {
      const missingAbnormal = findFindingMissingBoxes(currentCase.findings, currentUser);
      if (missingAbnormal) {
        setActiveFindingId(missingAbnormal.id);
        return;
      }
      verifyCase(
        { imageId: currentCase.imageId, verificationStatus: 'verified' },
        { onSuccess: () => void goNextCase() }
      );
      return;
    }
    void goNextCase();
  }, [currentCase, goNextCase, currentUser, verifyCase, setActiveFindingId]);

  return { handleReviewFinding, handleAdoptReview, handleVerifyAllAndNext };
}
