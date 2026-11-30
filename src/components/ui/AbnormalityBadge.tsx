'use client';

import { getAbnormalityBadgeMeta } from '@/domain/abnormality';
import type { AbnormalityStatus } from '@/lib/types';

export function AbnormalityBadge({ status }: { status: AbnormalityStatus }) {
  const meta = getAbnormalityBadgeMeta(status);
  return (
    <span className={`px-1.5 py-0.5 rounded text-[10px] border shrink-0 ${meta.className}`}>
      {meta.label}
    </span>
  );
}
