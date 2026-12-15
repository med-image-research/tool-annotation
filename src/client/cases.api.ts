import type { CaseFilter, CaseSummary, XrayCase } from '@/lib/types/cases';
import type { CasesPagePayload } from '@/lib/types/api';
import type {
  ReferenceFinding,
  VerificationStatus,
} from '@/lib/types/findings';
import { requestJson } from './http';

export interface CasesQueryParams {
  page: number;
  limit: number;
  filter: CaseFilter;
  q: string;
  model?: string;
}

export function fetchCasesPageApi(
  params: CasesQueryParams,
  signal?: AbortSignal
): Promise<CasesPagePayload> {
  const search = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
    filter: params.filter,
    q: params.q,
    model: params.model ?? 'both',
  });
  return requestJson(`/api/cases?${search}`, { signal });
}

export async function fetchCaseDetailApi(
  imageId: string,
  signal?: AbortSignal,
  priority: RequestPriority = 'auto'
): Promise<XrayCase> {
  const { xrayCase } = await requestJson<{ xrayCase: XrayCase }>(
    `/api/cases/${encodeURIComponent(imageId)}`,
    { signal, priority }
  );
  return xrayCase;
}

export function verifyCaseApi(
  imageId: string,
  verificationStatus: VerificationStatus
): Promise<{ findings: ReferenceFinding[]; caseSummary: CaseSummary | null }> {
  return requestJson(`/api/cases/${encodeURIComponent(imageId)}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ verificationStatus }),
  });
}
