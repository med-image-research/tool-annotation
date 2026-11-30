'use client';

import { useCallback } from 'react';
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { mapAbnormalityTag } from '@/domain/abnormality';
import {
  applyStatsDelta,
  deriveCaseSummary,
  isAdjudicatorUser,
  mergeFindingReview,
} from '@/domain/consensus';
import type {
  AuthUser,
  BoundingBox,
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

interface CaseMutationContext {
  previousCase: XrayCase | undefined;
  previousPages: [QueryKey, CasesPagePayload | undefined][];
  imageId: string;
}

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

function rollbackCaseCaches(
  queryClient: QueryClient,
  ctx?: CaseMutationContext
) {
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
}

function buildOptimisticReview(params: {
  existingReviews: FindingReview[];
  currentUser: AuthUser;
  findingId: string;
  imageId: string;
  decision: 'approved' | 'rejected';
  findingText: string;
  abnormalityTag: string;
  boxes: BoundingBox[];
  note: string;
  isFinal: boolean;
  nowIso: string;
}): FindingReview {
  return {
    id:
      params.existingReviews.find((r) => r.userId === params.currentUser.id)
        ?.id ?? 0,
    findingId: params.findingId,
    imageId: params.imageId,
    userId: params.currentUser.id,
    username: params.currentUser.username,
    displayName: params.currentUser.displayName,
    reviewerSlot: params.currentUser.reviewerSlot,
    decision: params.decision,
    findingTextSnapshot: params.findingText,
    abnormalityTagSnapshot: params.abnormalityTag,
    boxesSnapshot: params.boxes,
    note: params.note,
    isFinalResolution: params.isFinal,
    updatedAt: params.nowIso,
  };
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
                patch.isFinalResolution || isAdjudicatorUser(currentUser)
              );
              const optRev = buildOptimisticReview({
                existingReviews: nextReviews,
                currentUser,
                findingId,
                imageId,
                decision: patch.reviewDecision ?? 'approved',
                findingText: nextText,
                abnormalityTag: mappedTag.tag,
                boxes: nextBoxes,
                note: nextNote,
                isFinal,
                nowIso,
              });
              const merged = mergeFindingReview(nextReviews, optRev);
              nextReviews = merged.reviews;
              nextConsensus = merged.consensusStatus;
              nextVerification = merged.verificationStatus;
              nextFinalReviewer = merged.finalReviewerId;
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
    onError: (_err, _vars, ctx) => rollbackCaseCaches(queryClient, ctx),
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
        const isFinal = isAdjudicatorUser(currentUser);

        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) => {
            const existingReviews = f.reviews ?? [];
            const optRev = buildOptimisticReview({
              existingReviews,
              currentUser,
              findingId: f.id,
              imageId,
              decision,
              findingText: f.findingText,
              abnormalityTag: f.abnormalityTag,
              boxes: f.boxes,
              note: f.doctorNote,
              isFinal,
              nowIso,
            });
            const merged = mergeFindingReview(existingReviews, optRev);

            return {
              ...f,
              reviews: merged.reviews,
              consensusStatus: merged.consensusStatus,
              verificationStatus: merged.verificationStatus,
              finalReviewerId: merged.finalReviewerId,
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
    onError: (_err, _vars, ctx) => rollbackCaseCaches(queryClient, ctx),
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
