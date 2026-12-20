import 'server-only';
import { deriveViewerCaseSummary } from '@/domain/cases/viewer-summary';
import { listReviewerCases } from './persistence/reviewer-cases.repository';
import {
  isAdjudicatorUser,
  projectFindingForViewer,
} from '@/domain/findings/consensus';
import type { AuthUser } from '@/lib/types/auth';
import type {
  CaseFilter,
  DatasetStats,
  SplitFilter,
  XrayCase,
} from '@/lib/types/cases';
import type { CasesPagePayload } from '@/lib/types/api';
import { hasDatabase } from '@/server/persistence/storage';
import {
  getLocalCaseDetail,
  getLocalStats,
  listLocalCases,
} from '@/server/persistence/local/local-store';
import { readCachedDatasetStats } from './dataset-stats.cache';
import { getStoredCase, listStoredCases } from './persistence/cases.repository';

export const DEFAULT_CASES_PAGE_SIZE = 120;

export interface ListCasesParams {
  page?: number;
  limit?: number;
  filter?: CaseFilter;
  split?: SplitFilter;
  q?: string;
  model?: string;
}

export async function getDatasetStats(
  modelFilter = 'both'
): Promise<DatasetStats> {
  return hasDatabase() ? readCachedDatasetStats(modelFilter) : getLocalStats();
}

export async function listCases(
  params: ListCasesParams = {},
  viewer?: AuthUser | null
): Promise<CasesPagePayload> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(
    1,
    Math.min(250, params.limit ?? DEFAULT_CASES_PAGE_SIZE)
  );
  const filter: CaseFilter = params.filter ?? 'all';
  const split: SplitFilter = params.split ?? 'all';
  const q = (params.q ?? '').normalize('NFC').trim();
  const modelFilter = params.model ?? 'both';

  if (!hasDatabase()) {
    return listLocalCases({ page, limit, filter, split, q }, viewer);
  }

  if (viewer && !isAdjudicatorUser(viewer)) {
    const result = await listReviewerCases({
      page,
      limit,
      filter,
      split,
      q,
      userId: viewer.id,
      modelFilter,
    });
    return { ...result, page, limit };
  }

  const [result, stats] = await Promise.all([
    listStoredCases({ page, limit, filter, split, q, modelFilter }),
    getDatasetStats(modelFilter),
  ]);
  return { ...result, page, limit, stats };
}

export async function getCaseDetail(
  imageId: string,
  viewerUser?: AuthUser | null
): Promise<XrayCase | null> {
  if (!hasDatabase()) {
    return getLocalCaseDetail(imageId, viewerUser);
  }

  const reviewUserId =
    viewerUser && !isAdjudicatorUser(viewerUser) ? viewerUser.id : undefined;
  const storedCase = await getStoredCase(imageId, reviewUserId);
  if (!storedCase) return null;
  return {
    ...storedCase,
    ...deriveViewerCaseSummary(storedCase, viewerUser),
    findings: storedCase.findings.map((finding) =>
      projectFindingForViewer(finding, viewerUser)
    ),
  };
}
