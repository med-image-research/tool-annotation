import type { AbnormalityStatus } from '@/lib/types';

export const ABNORMALITY_OPTIONS = [
  'BẤT THƯỜNG',
  'BÌNH THƯỜNG',
  'BẤT THƯỜNG - NGHI NGỜ',
  'CHƯA RÕ',
  'KHÁC',
] as const;

export function mapAbnormalityTag(rawTag: string): {
  tag: string;
  status: AbnormalityStatus;
} {
  const upper = rawTag.trim().toUpperCase();
  if (upper === 'BẤT THƯỜNG - NGHI NGỜ' || upper.includes('NGHI NGỜ')) {
    return { tag: 'BẤT THƯỜNG - NGHI NGỜ', status: 'suspicious' };
  }
  if (upper === 'BẤT THƯỜNG' || upper.includes('BẤT THƯỜNG')) {
    return { tag: 'BẤT THƯỜNG', status: 'abnormal' };
  }
  if (upper === 'BÌNH THƯỜNG' || upper.includes('BÌNH THƯỜNG')) {
    return { tag: 'BÌNH THƯỜNG', status: 'normal' };
  }
  if (upper === 'CHƯA RÕ' || upper.includes('CHƯA RÕ')) {
    return { tag: 'CHƯA RÕ', status: 'uncertain' };
  }
  return { tag: upper || 'KHÁC', status: 'other' };
}

export function isAbnormalFocus(status: AbnormalityStatus): boolean {
  return status === 'abnormal' || status === 'suspicious';
}

export function getAbnormalityBadgeMeta(status: AbnormalityStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'abnormal':
      return {
        label: 'Bất thường',
        className:
          'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 font-semibold',
      };
    case 'suspicious':
      return {
        label: 'Nghi ngờ BT',
        className:
          'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 font-semibold',
      };
    case 'uncertain':
      return {
        label: 'Chưa rõ',
        className:
          'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35 font-medium',
      };
    case 'normal':
      return {
        label: 'Bình thường',
        className:
          'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-medium',
      };
    default:
      return {
        label: 'Khác',
        className:
          'bg-[var(--bg-control)] text-[var(--text-secondary)] border-[var(--border-main)]',
      };
  }
}
