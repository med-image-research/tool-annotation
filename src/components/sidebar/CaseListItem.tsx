'use client';

import { memo } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Clock,
  PencilRuler,
} from 'lucide-react';
import type { CaseSummary } from '@/lib/types/cases';

interface CaseListItemProps {
  caseItem: CaseSummary;
  active: boolean;
  isAdjudicator?: boolean;
  modelFilter?: string;
  onSelect: (imageId: string) => void;
}

export const CaseListItem = memo(function CaseListItem({
  caseItem: c,
  active,
  isAdjudicator = false,
  modelFilter = 'both',
  onSelect,
}: CaseListItemProps) {
  const isVerified =
    c.consensusStatus === 'agreed' ||
    c.consensusStatus === 'resolved' ||
    (c.totalFindings > 0 && c.verifiedFindings === c.totalFindings);
  const isConflict = isAdjudicator && c.consensusStatus === 'conflict';
  const abnormalTotal = c.abnormalFindings + c.suspiciousFindings;
  const displayBoxCount =
    modelFilter === 'off' ? c.totalBboxes : (c.aiBboxes ?? c.totalBboxes);

  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      onClick={() => onSelect(c.imageId)}
      className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors group ${
        active
          ? 'bg-[var(--bg-card-active)] border-[var(--accent-border)] shadow-[inset_2px_0_0_0_#0ea5e9]'
          : isConflict
            ? 'bg-amber-500/5 border-amber-500/30 hover:bg-amber-500/10'
            : 'bg-transparent border-transparent hover:bg-[var(--bg-control)] hover:border-[var(--border-main)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-mono text-xs font-semibold tracking-tight ${
            active ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'
          }`}
        >
          {c.imageId}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[10px] text-[var(--text-muted)]">
            {c.verifiedFindings}/{c.totalFindings}
          </span>
          {isConflict ? (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : isVerified ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          ) : c.manualFindings > 0 ? (
            <PencilRuler className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : (
            <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          )}
        </div>
      </div>

      <p className="mt-1 text-[11px] text-[var(--text-secondary)] truncate">
        {c.previewText || 'Chưa có mô tả'}
      </p>

      <div className="mt-1.5 flex items-center flex-wrap gap-1">
        {isAdjudicator && c.conflictFindings > 0 && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-500/18 text-amber-700 dark:text-amber-300 border border-amber-500/40">
            {c.conflictFindings} trái ý kiến
          </span>
        )}
        {abnormalTotal > 0 && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            {abnormalTotal} bất thường
          </span>
        )}
        {c.normalFindings > 0 && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
            {c.normalFindings} bình thường
          </span>
        )}
        <span
          title={
            modelFilter === 'off'
              ? 'Số BBox bác sĩ đã lưu'
              : `Số BBox dự đoán theo model đang chọn (${modelFilter === 'both' ? 'Tất cả' : modelFilter})`
          }
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-mono bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-main)]"
        >
          <Box className="w-2.5 h-2.5 text-sky-500" />
          {displayBoxCount}
        </span>
      </div>
    </button>
  );
});
