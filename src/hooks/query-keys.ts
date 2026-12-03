import type { CaseFilter, CasesPagePayload, XrayCase } from '@/lib/types';

export interface CasesQueryParams {
  page: number;
  limit: number;
  filter: CaseFilter;
  q: string;
  model?: string;
}

export const workstationKeys = {
  all: ['workstation'] as const,
  casesRoot: () => ['workstation', 'cases'] as const,
  casesPage: (params: CasesQueryParams) => ['workstation', 'cases', params] as const,
  caseDetail: (imageId: string) => ['workstation', 'case', imageId] as const,
};

export async function fetchCasesPageApi(
  params: CasesQueryParams
): Promise<CasesPagePayload> {
  const search = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
    filter: params.filter,
    q: params.q,
    model: params.model ?? 'both',
  });
  const res = await fetch(`/api/cases?${search.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch cases');
  return res.json() as Promise<CasesPagePayload>;
}

export async function fetchCaseDetailApi(imageId: string): Promise<XrayCase> {
  const res = await fetch(`/api/cases/${encodeURIComponent(imageId)}`);
  if (!res.ok) throw new Error('Failed to fetch case detail');
  const data = (await res.json()) as { xrayCase: XrayCase };
  return data.xrayCase;
}
