'use client';

import { RotateCcw, SquarePlus, Trash2 } from 'lucide-react';
import { isAbnormalFocus } from '@/domain/abnormality';
import { boxesEqual } from '@/domain/bbox';
import type { FindingColor } from '@/lib/colors';
import type { ReferenceFinding } from '@/lib/types';
import type { SelectedBoxRef } from '../XrayCanvas';

interface FindingBoxPillsProps {
  finding: ReferenceFinding;
  color: FindingColor;
  selectedBox: SelectedBoxRef | null;
  onSelectFinding: () => void;
  onSelectBox: (ref: SelectedBoxRef) => void;
  onStartDraw: () => void;
  onDeleteBox: (boxIndex: number) => void;
  onResetOriginal: () => void;
}

export function FindingBoxPills({
  finding,
  color,
  selectedBox,
  onSelectFinding,
  onSelectBox,
  onStartDraw,
  onDeleteBox,
  onResetOriginal,
}: FindingBoxPillsProps) {
  const isNormal = finding.abnormalityStatus === 'normal';
  if (isNormal && finding.boxes.length === 0) {
    return null;
  }

  const isModifiedBoxes = !boxesEqual(finding.boxes, finding.originalBoxes);
  const abnormal = isAbnormalFocus(finding.abnormalityStatus);

  return (
    <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      {finding.boxes.length === 0 ? (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] border ${
            abnormal
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
              : 'bg-[var(--bg-control)] text-[var(--text-muted)] border-[var(--border-main)]'
          }`}
        >
          {abnormal ? 'Chưa có BBox' : '0 BBox'}
        </span>
      ) : (
        finding.boxes.map((b, bIdx) => {
          const boxSelected =
            selectedBox?.findingId === finding.id && selectedBox?.boxIndex === bIdx;
          const score = finding.boxScores?.[bIdx];
          const scorePct =
            score !== null && score !== undefined ? `${Math.round(score * 100)}%` : null;

          return (
            <div
              key={bIdx}
              className={`inline-flex items-center rounded-md border text-[11px] font-mono transition-colors ${
                boxSelected
                  ? 'bg-[var(--accent-bg)] border-[var(--accent-border)] text-[var(--accent-text)]'
                  : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectFinding();
                  onSelectBox({ findingId: finding.id, boxIndex: bIdx });
                }}
                title={`[${b.map((n) => n.toFixed(3)).join(', ')}]`}
                className="px-2 py-0.5 flex items-center gap-1.5"
              >
                <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: color.hex }} />
                <span>Box {bIdx + 1}</span>
                {scorePct && (
                  <span className="px-1 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                    {scorePct}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onDeleteBox(bIdx)}
                title="Xóa box này"
                className="pr-1.5 pl-0.5 py-0.5 text-[var(--text-muted)] hover:text-rose-500"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })
      )}

      {!isNormal && (
        <button
          type="button"
          onClick={onStartDraw}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--accent-bg)] text-[var(--accent-text)] border border-[var(--accent-border)] hover:opacity-90 transition-opacity"
        >
          <SquarePlus className="w-3 h-3" />
          Vẽ box
        </button>
      )}

      {isModifiedBoxes && (
        <button
          type="button"
          onClick={onResetOriginal}
          title="Khôi phục về BBox gốc"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-main)] hover:text-[var(--text-primary)] transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          Box gốc
        </button>
      )}
    </div>
  );
}
