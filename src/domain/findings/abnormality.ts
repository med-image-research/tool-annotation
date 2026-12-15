import type { AbnormalityStatus } from '@/lib/types/findings';

export const ABNORMALITY_OPTIONS = [
  'BẤT THƯỜNG',
  'BÌNH THƯỜNG',
  'BẤT THƯỜNG - NGHI NGỜ',
  'CHƯA RÕ',
  'KHÁC',
] as const;

export { mapAbnormalityTag } from '@/shared/abnormality.mjs';

export function isAbnormalFocus(status: AbnormalityStatus): boolean {
  return status === 'abnormal' || status === 'suspicious';
}
