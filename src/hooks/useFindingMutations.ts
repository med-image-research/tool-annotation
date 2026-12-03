'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  applyOptimisticFindingPatch,
  applyOptimisticCaseVerification,
} from '@/domain/finding-updates';
import type {
  AuthUser,
  CaseSummary,
  FindingMutationResponse,
  FindingPatchInput,
  ReferenceFinding,
  VerificationStatus,
  XrayCase,
} from '@/lib/types';
import {
  rollbackCaseCaches,
  setOptimisticCase,
  snapshotCaseCaches,
  syncPagesCacheWithSummary,
} from './finding-cache';
import { workstationKeys } from './query-keys';

export function useLocalFindingUpdater(imageId: string | null) {
  const queryClient = useQueryClient();

  return useCallback(
    (findingId: string, updater: (f: ReferenceFinding) => ReferenceFinding) => {
      if (!imageId) return;
      const previous = queryClient.getQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId)
      );
      if (!previous) return;
      setOptimisticCase(queryClient, {
        ...previous,
        findings: previous.findings.map((f) => f.id === findingId ? updater(f) : f),
      });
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
      const context = await snapshotCaseCaches(queryClient, imageId);
      const { previousCase } = context;

      if (previousCase) {
        const nowIso = new Date().toISOString();
        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) =>
            f.id === findingId
              ? applyOptimisticFindingPatch(f, patch, currentUser, nowIso)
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
      const context = await snapshotCaseCaches(queryClient, imageId);
      const { previousCase } = context;

      if (previousCase) {
        const nowIso = new Date().toISOString();

        const nextCase: XrayCase = {
          ...previousCase,
          findings: previousCase.findings.map((f) =>
            applyOptimisticCaseVerification(f, verificationStatus, currentUser, nowIso)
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
    mutationFn: async ({
      findingId,
    }: {
      findingId: string;
      imageId: string;
    }) => {
      const res = await fetch(`/api/findings/${encodeURIComponent(findingId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to delete finding');
      }
      return (await res.json()) as {
        imageId: string;
        caseSummary: CaseSummary | null;
      };
    },
    onMutate: async ({ findingId, imageId }) => {
      const context = await snapshotCaseCaches(queryClient, imageId);
      const { previousCase } = context;

      const deletedFinding = previousCase?.findings.find((f) => f.id === findingId);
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
