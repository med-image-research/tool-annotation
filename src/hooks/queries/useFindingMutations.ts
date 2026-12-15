'use client';

import { deleteFindingApi, updateFindingApi } from '@/client/findings.api';
import { verifyCaseApi } from '@/client/cases.api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
} from '@/hooks/queries/finding-cache';
import { workstationKeys } from '@/hooks/queries/query-keys';

export function useUpdateFindingMutation(currentUser: AuthUser) {
  const queryClient = useQueryClient();

  return useMutation({
    // Preserve the order of rapid box edits, decisions, and case confirmation.
    scope: { id: 'workstation-write' },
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

        setOptimisticCase(queryClient, nextCase);
      }

      return context;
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
    // Preserve the order of rapid box edits, decisions, and case confirmation.
    scope: { id: 'workstation-write' },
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

        setOptimisticCase(queryClient, nextCase);
      }

      return context;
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

export function useDeleteFindingMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    // Preserve the order of rapid box edits, decisions, and case confirmation.
    scope: { id: 'workstation-write' },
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
        setOptimisticCase(queryClient, nextCase);
      }

      return context;
    },
    onError: (_err, _vars, ctx) => rollbackCaseCaches(queryClient, ctx),
    onSuccess: (data, { findingId, imageId }) => {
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
      queryClient.invalidateQueries({ queryKey: workstationKeys.casesRoot() });
    },
  });
}
