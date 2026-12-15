'use client';

import type { AbnormalityStatus } from '@/lib/types/findings';

export function AbnormalityBadge({ status }: { status: AbnormalityStatus }) {
  const meta = getAbnormalityBadgeMeta(status);
  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[10px] border shrink-0 ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

function getAbnormalityBadgeMeta(status: AbnormalityStatus): {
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
