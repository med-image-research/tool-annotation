'use client';

import {
  adjudicateFindingApi,
  deleteFindingApi,
  updateFindingApi,
} from '@/client/findings.api';
import { verifyCaseApi } from '@/client/cases.api';
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import {
  applyFindingPatch,
  applyCaseVerification,
} from '@/domain/findings/finding-updates';
import type { AuthUser } from '@/lib/types/auth';
import type {
  FindingPatchInput,
  VerificationStatus,
} from '@/lib/types/findings';
import type { XrayCase } from '@/lib/types/cases';
import {
  rollbackCaseCaches,
  setOptimisticCase,
  snapshotCaseCaches,
  syncPagesCacheWithSummary,
  type CaseMutationContext,
} from '@/hooks/queries/finding-cache';
import { workstationKeys } from '@/hooks/queries/query-keys';

function hasQueuedCaseWrites(queryClient: QueryClient, imageId: string) {
  return (
    queryClient.isMutating({
      mutationKey: workstationKeys.writes(),
      predicate: (mutation) =>
        (mutation.state.variables as { imageId?: string } | undefined)
          ?.imageId === imageId,
    }) > 1
  );
}

function caseWriteOptions(queryClient: QueryClient) {
  return {
    mutationKey: workstationKeys.writes(),
    // Preserve the order of box edits, decisions and case confirmation.
    scope: { id: 'workstation-write' },
    onError: (
      _error: unknown,
      { imageId }: { imageId: string },
      context?: CaseMutationContext
    ) => {
      if (!hasQueuedCaseWrites(queryClient, imageId))
        rollbackCaseCaches(queryClient, context);
    },
    onSettled: () => {
      // Reconcile the visible case, filters and totals after the whole queue settles.
      if (
        queryClient.isMutating({ mutationKey: workstationKeys.writes() }) === 1
      ) {
        void queryClient.invalidateQueries({ queryKey: workstationKeys.all });
      }
    },
  };
}

export function useUpdateFindingMutation(currentUser: AuthUser) {
  const queryClient = useQueryClient();

  return useMutation({
    ...caseWriteOptions(queryClient),
    mutationFn: async ({
      findingId,
      patch,
    }: {
      imageId: string;
      findingId: string;
      patch: FindingPatchInput;
    }) => {
      return updateFindingApi(findingId, patch);
    },
    onMutate: async ({ imageId, findingId, patch }) => {
      const context = await snapshotCaseCaches(queryClient, imageId);
      const { previousCase } = context;

      if (previousCase) {
        const nowIso = new Date().toISOString();
        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) =>
            f.id === findingId
              ? applyFindingPatch(f, patch, currentUser, nowIso)
              : f
          ),
        };

        setOptimisticCase(queryClient, nextCase, currentUser);
      }

      return context;
    },
    onSuccess: (data, { imageId, findingId }) => {
      if (hasQueuedCaseWrites(queryClient, imageId)) return;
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
    ...caseWriteOptions(queryClient),
    mutationFn: async ({
      imageId,
      verificationStatus,
    }: {
      imageId: string;
      verificationStatus: VerificationStatus;
    }) => {
      return verifyCaseApi(imageId, verificationStatus);
    },
    onMutate: async ({ imageId, verificationStatus }) => {
      const context = await snapshotCaseCaches(queryClient, imageId);
      const { previousCase } = context;

      if (previousCase) {
        const nowIso = new Date().toISOString();

        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) =>
            applyCaseVerification(f, verificationStatus, currentUser, nowIso)
          ),
        };

        setOptimisticCase(queryClient, nextCase, currentUser);
      }

      return context;
    },
    onSuccess: (data, { imageId }) => {
      if (hasQueuedCaseWrites(queryClient, imageId)) return;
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

export function useDeleteFindingMutation(currentUser: AuthUser) {
  const queryClient = useQueryClient();

  return useMutation({
    ...caseWriteOptions(queryClient),
    mutationFn: async ({
      findingId,
    }: {
      findingId: string;
      imageId: string;
    }) => {
      return deleteFindingApi(findingId);
    },
    onMutate: async ({ findingId, imageId }) => {
      const context = await snapshotCaseCaches(queryClient, imageId);
      const { previousCase } = context;

      const deletedFinding = previousCase?.findings.find(
        (f) => f.id === findingId
      );
      if (previousCase && deletedFinding) {
        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.filter((f) => f.id !== findingId),
          inferences: (previousCase.inferences ?? []).filter(
            (inf) => inf.findingId !== findingId
          ),
        };
        setOptimisticCase(queryClient, nextCase, currentUser);
      }

      return context;
    },
    onSuccess: (data, { findingId, imageId }) => {
      if (hasQueuedCaseWrites(queryClient, imageId)) return;
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ...(data.caseSummary ?? {}),
            findings: prev.findings.filter((f) => f.id !== findingId),
            inferences: (prev.inferences ?? []).filter(
              (inf) => inf.findingId !== findingId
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

export function useAdjudicateFindingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...caseWriteOptions(queryClient),
    mutationFn: ({
      findingId,
      reviewerId,
      reviewUpdatedAt,
    }: {
      imageId: string;
      findingId: string;
      reviewerId: string;
      reviewUpdatedAt: string;
    }) => adjudicateFindingApi(findingId, reviewerId, reviewUpdatedAt),
    onMutate: ({ imageId }) => snapshotCaseCaches(queryClient, imageId),
    onSuccess: (data, { imageId, findingId }) => {
      if (hasQueuedCaseWrites(queryClient, imageId)) return;
      queryClient.setQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId),
        (previous) =>
          previous
            ? {
                ...previous,
                ...(data.caseSummary ?? {}),
                findings: previous.findings.map((f) =>
                  f.id === findingId ? data.finding : f
                ),
              }
            : previous
      );
      if (data.caseSummary)
        syncPagesCacheWithSummary(queryClient, data.caseSummary);
    },
  });
}
