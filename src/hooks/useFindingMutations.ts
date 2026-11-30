'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { mapAbnormalityTag } from '@/domain/abnormality';
import {
  applyStatsDelta,
  deriveCaseSummary,
  evaluateFindingConsensus,
} from '@/domain/consensus';
import type {
  AuthUser,
  CaseSummary,
  CasesPagePayload,
  FindingMutationResponse,
  FindingPatchInput,
  FindingReview,
  ReferenceFinding,
  VerificationStatus,
  XrayCase,
} from '@/lib/types';
import { workstationKeys } from './query-keys';

function syncPagesCacheWithSummary(
  queryClient: QueryClient,
  nextSummary: CaseSummary
) {
  queryClient.setQueriesData<CasesPagePayload>(
    { queryKey: workstationKeys.casesRoot() },
    (old) => {
      if (!old) return old;
      const prev = old.cases.find((c) => c.imageId === nextSummary.imageId);
      if (!prev) return old;

      return {
        ...old,
        cases: old.cases.map((c) =>
          c.imageId === nextSummary.imageId ? nextSummary : c
        ),
        stats: applyStatsDelta(old.stats, prev, nextSummary),
      };
    }
  );
}

export function useLocalFindingUpdater(imageId: string | null) {
  const queryClient = useQueryClient();

  return useCallback(
    (findingId: string, updater: (f: ReferenceFinding) => ReferenceFinding) => {
      if (!imageId) return;
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (prev) => {
          if (!prev) return prev;
          const nextCase: XrayCase = {
            ...prev,
            findings: prev.findings.map((f) => (f.id === findingId ? updater(f) : f)),
          };
          syncPagesCacheWithSummary(queryClient, deriveCaseSummary(nextCase));
          return nextCase;
        }
      );
    },
    [imageId, queryClient]
  );
}

export function useUpdateFindingMutation(currentUser: AuthUser) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      findingId,
      patch,
    }: {
      imageId: string;
      findingId: string;
      patch: FindingPatchInput;
    }) => {
      const res = await fetch(`/api/findings/${encodeURIComponent(findingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Failed to update finding');
      return res.json() as Promise<FindingMutationResponse>;
    },
    onMutate: async ({ imageId, findingId, patch }) => {
      await queryClient.cancelQueries({
        queryKey: workstationKeys.caseDetail(imageId),
      });

      const previousCase = queryClient.getQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId)
      );
      const previousPages = queryClient.getQueriesData<CasesPagePayload>({
        queryKey: workstationKeys.casesRoot(),
      });

      if (previousCase) {
        const nowIso = new Date().toISOString();
        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) => {
            if (f.id !== findingId) return f;

            const nextBoxes = patch.boxes ?? f.boxes;
            const nextScores =
              patch.boxScores ?? nextBoxes.map((_, i) => f.boxScores?.[i] ?? null);
            const nextText = patch.findingText?.trim() || f.findingText;
            const mappedTag = patch.abnormalityTag
              ? mapAbnormalityTag(patch.abnormalityTag)
              : { tag: f.abnormalityTag, status: f.abnormalityStatus };
            const nextNote =
              patch.doctorNote !== undefined ? patch.doctorNote : f.doctorNote;

            let nextReviews = f.reviews ?? [];
            let nextConsensus = f.consensusStatus;
            let nextVerification = patch.verificationStatus ?? f.verificationStatus;
            let nextFinalReviewer = f.finalReviewerId;

            if (patch.reviewDecision !== undefined || patch.isFinalResolution) {
              const isFinal = Boolean(
                patch.isFinalResolution ||
                  currentUser.role === 'adjudicator' ||
                  currentUser.reviewerSlot === 3
              );
              const optRev: FindingReview = {
                id: nextReviews.find((r) => r.userId === currentUser.id)?.id ?? 0,
                findingId,
                imageId,
                userId: currentUser.id,
                username: currentUser.username,
                displayName: currentUser.displayName,
                reviewerSlot: currentUser.reviewerSlot,
                decision: patch.reviewDecision ?? 'approved',
                findingTextSnapshot: nextText,
                abnormalityTagSnapshot: mappedTag.tag,
                boxesSnapshot: nextBoxes,
                note: nextNote,
                isFinalResolution: isFinal,
                updatedAt: nowIso,
              };
              nextReviews = [
                ...nextReviews.filter((r) => r.userId !== currentUser.id),
                optRev,
              ].sort((a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99));

              const evaluated = evaluateFindingConsensus(nextReviews);
              nextConsensus = evaluated.consensusStatus;
              nextVerification = evaluated.verificationStatus;
              nextFinalReviewer = evaluated.finalReviewerId;
            }

            return {
              ...f,
              boxes: nextBoxes,
              boxScores: nextScores,
              boxCount: nextBoxes.length,
              findingText: nextText,
              abnormalityTag: mappedTag.tag,
              abnormalityStatus: mappedTag.status,
              doctorNote: nextNote,
              reviews: nextReviews,
              consensusStatus: nextConsensus,
              verificationStatus: nextVerification,
              finalReviewerId: nextFinalReviewer,
              updatedAt: nowIso,
            };
          }),
        };

        const nextSummary = deriveCaseSummary(nextCase);
        queryClient.setQueryData(workstationKeys.caseDetail(imageId), {
          ...nextCase,
          ...nextSummary,
        });
        syncPagesCacheWithSummary(queryClient, nextSummary);
      }

      return { previousCase, previousPages, imageId };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx) return;
      if (ctx.previousCase) {
        queryClient.setQueryData(
          workstationKeys.caseDetail(ctx.imageId),
          ctx.previousCase
        );
      }
      for (const [key, data] of ctx.previousPages) {
        queryClient.setQueryData(key, data);
      }
    },
    onSuccess: (data, { imageId, findingId }) => {
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ...(data.caseSummary ?? {}),
            findings: prev.findings.map((f) =>
              f.id === findingId ? data.finding : f
            ),
          };
        }
      );
      if (data.caseSummary) {
        syncPagesCacheWithSummary(queryClient, data.caseSummary);
      }
    },
  });
}

export function useVerifyCaseMutation(currentUser: AuthUser) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      imageId,
      verificationStatus,
    }: {
      imageId: string;
      verificationStatus: VerificationStatus;
    }) => {
      const res = await fetch(
        `/api/cases/${encodeURIComponent(imageId)}/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ verificationStatus }),
        }
      );
      if (!res.ok) throw new Error('Failed to verify case');
      return res.json() as Promise<{
        findings: ReferenceFinding[];
        caseSummary: CaseSummary | null;
      }>;
    },
    onMutate: async ({ imageId, verificationStatus }) => {
      await queryClient.cancelQueries({
        queryKey: workstationKeys.caseDetail(imageId),
      });

      const previousCase = queryClient.getQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId)
      );
      const previousPages = queryClient.getQueriesData<CasesPagePayload>({
        queryKey: workstationKeys.casesRoot(),
      });

      if (previousCase) {
        const nowIso = new Date().toISOString();
        const decision = verificationStatus === 'verified' ? 'approved' : 'rejected';
        const isFinal =
          currentUser.role === 'adjudicator' || currentUser.reviewerSlot === 3;

        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) => {
            const optRev: FindingReview = {
              id: (f.reviews ?? []).find((r) => r.userId === currentUser.id)?.id ?? 0,
              findingId: f.id,
              imageId,
              userId: currentUser.id,
              username: currentUser.username,
              displayName: currentUser.displayName,
              reviewerSlot: currentUser.reviewerSlot,
              decision,
              findingTextSnapshot: f.findingText,
              abnormalityTagSnapshot: f.abnormalityTag,
              boxesSnapshot: f.boxes,
              note: f.doctorNote,
              isFinalResolution: isFinal,
              updatedAt: nowIso,
            };
            const nextReviews = [
              ...(f.reviews ?? []).filter((r) => r.userId !== currentUser.id),
              optRev,
            ].sort((a, b) => (a.reviewerSlot ?? 99) - (b.reviewerSlot ?? 99));
            const evaluated = evaluateFindingConsensus(nextReviews);

            return {
              ...f,
              reviews: nextReviews,
              consensusStatus: evaluated.consensusStatus,
              verificationStatus: evaluated.verificationStatus,
              finalReviewerId: evaluated.finalReviewerId,
              updatedAt: nowIso,
            };
          }),
        };

        const nextSummary = deriveCaseSummary(nextCase);
        queryClient.setQueryData(workstationKeys.caseDetail(imageId), {
          ...nextCase,
          ...nextSummary,
        });
        syncPagesCacheWithSummary(queryClient, nextSummary);
      }

      return { previousCase, previousPages, imageId };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx) return;
      if (ctx.previousCase) {
        queryClient.setQueryData(
          workstationKeys.caseDetail(ctx.imageId),
          ctx.previousCase
        );
      }
      for (const [key, data] of ctx.previousPages) {
        queryClient.setQueryData(key, data);
      }
    },
    onSuccess: (data, { imageId }) => {
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ...(data.caseSummary ?? {}),
            findings: data.findings,
          };
        }
      );
      if (data.caseSummary) {
        syncPagesCacheWithSummary(queryClient, data.caseSummary);
      }
    },
  });
}
