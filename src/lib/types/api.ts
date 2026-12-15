import type { AuthUser } from './auth';
import type { CaseSummary, DatasetStats } from './cases';
import type { ReferenceFinding } from './findings';

export type DoctorLoginResponse =
  | { status: 'returning'; displayName: string }
  | { status: 'signed_in'; user: AuthUser };

export interface CasesPagePayload {
  cases: CaseSummary[];
  totalMatched: number;
  page: number;
  limit: number;
  stats: DatasetStats;
}

export interface FindingMutationResponse {
  finding: ReferenceFinding;
  caseSummary: CaseSummary | null;
}
