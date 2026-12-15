export type UserRole = 'reviewer' | 'adjudicator' | 'admin';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  reviewerSlot: number | null;
}
