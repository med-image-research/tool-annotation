'use client';

import { memo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  CircleDashed,
} from 'lucide-react';
import type { CaseSummary } from '@/lib/types/cases';
import { ReviewProgress } from '@/components/workstation/ReviewProgress';
import { isResolvedCase } from '@/domain/cases/case-summary';

interface CaseListItemProps {
  caseItem: CaseSummary;
  active: boolean;
  isAdjudicator?: boolean;
  onSelect: (imageId: string) => void;
}

export const CaseListItem = memo(function CaseListItem({
  caseItem: c,
  active,
  isAdjudicator = false,
  onSelect,
}: CaseListItemProps) {
  const completed = isResolvedCase(c);
  const conflict = isAdjudicator && c.consensusStatus === 'conflict';
  const started =
    c.consensusStatus === 'in_progress' || (c.draftFindings ?? 0) > 0;
  const status = conflict
    ? 'Trái ý kiến'
    : completed
      ? 'Hoàn tất'
      : started
        ? 'Đang làm'
        : 'Chưa làm';
  const StatusIcon = conflict
    ? AlertTriangle
    : completed
      ? CheckCircle2
      : started
        ? CircleDashed
        : Circle;
  const statusColor = conflict
    ? 'text-amber-600 dark:text-amber-400'
    : completed
      ? 'text-emerald-600 dark:text-emerald-400'
      : started
        ? 'text-[var(--accent-text)]'
        : 'text-[var(--text-muted)]';
  const showBoxCount = !isAdjudicator || c.normalFindings !== c.totalFindings;
  const reviewed = c.reviewedFindings ?? c.verifiedFindings;

  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      aria-label={`${c.imageId}: ${status}, ${reviewed}/${c.totalFindings} finding đã đánh giá${showBoxCount ? `, ${c.totalBboxes} khung bác sĩ` : ''}`}
      onClick={() => onSelect(c.imageId)}
      className={`w-full text-left px-3 py-3 rounded-lg border transition-colors ${
        active
          ? 'bg-[var(--bg-card-active)] border-[var(--accent-border)] shadow-[inset_3px_0_0_0_var(--accent-text)]'
          : 'border-transparent hover:bg-[var(--bg-control)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-mono text-xs font-semibold truncate ${active ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'}`}
        >
          {c.imageId}
        </span>
        <span
          className={`inline-flex items-center gap-1 text-[11px] shrink-0 ${statusColor}`}
        >
          <StatusIcon aria-hidden="true" className="size-3.5" />
          {status}
        </span>
      </div>
      <p
        className="mt-1.5 text-xs text-[var(--text-secondary)] truncate"
        title={c.previewText}
      >
        {c.previewText || 'Chưa có mô tả'}
      </p>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
        <span>
          {reviewed}/{c.totalFindings} đã đánh giá
        </span>
        {showBoxCount && <span>{c.totalBboxes} khung bác sĩ</span>}
      </div>
      {started && (
        <ReviewProgress
          variant="bar"
          label={`Tiến độ ca ${c.imageId}`}
          completed={reviewed}
          total={c.totalFindings}
          className="mt-2 block"
        />
      )}
    </button>
  );
});
