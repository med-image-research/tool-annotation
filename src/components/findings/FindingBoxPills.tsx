'use client';
import { IconButton } from '@/components/ui/IconButton';

import { SquarePlus, Trash2 } from 'lucide-react';
import { isAbnormalFocus } from '@/domain/findings/abnormality';
import { DOCTOR_BOX_THEME } from '@/lib/canvas/themes';
import { formatConfidence } from '@/lib/format/numbers';
import type { ReferenceFinding } from '@/lib/types/findings';
import type { SelectedBoxRef } from '@/lib/canvas/types';

interface FindingBoxPillsProps {
  readOnly?: boolean;
  finding: ReferenceFinding;
  selectedBox: SelectedBoxRef | null;
  hasInferences?: boolean;
  onSelectFinding: () => void;
  onSelectBox: (ref: SelectedBoxRef) => void;
  onStartDraw: () => void;
  onDeleteBox: (boxIndex: number) => void;
}

export function FindingBoxPills({
  readOnly = false,
  finding,
  selectedBox,
  hasInferences = false,
  onSelectFinding,
  onSelectBox,
  onStartDraw,
  onDeleteBox,
}: FindingBoxPillsProps) {
  const isNormal = finding.abnormalityStatus === 'normal';
  if (isNormal && finding.boxes.length === 0) {
    return null;
  }

  const abnormal = isAbnormalFocus(finding.abnormalityStatus);

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      {finding.boxes.length === 0
        ? !hasInferences && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] border ${
                abnormal
                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                  : 'bg-[var(--bg-control)] text-[var(--text-muted)] border-[var(--border-main)]'
              }`}
            >
              {abnormal ? 'Chưa có BBox' : '0 BBox'}
            </span>
          )
        : finding.boxes.map((b, bIdx) => {
            const boxSelected =
              selectedBox?.findingId === finding.id &&
              selectedBox?.boxIndex === bIdx;
            const score = finding.boxScores?.[bIdx];
            const scorePct =
              score !== null && score !== undefined
                ? formatConfidence(score)
                : null;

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
                  className="min-h-6 px-2 py-0.5 flex items-center gap-1.5"
                >
                  <span
                    className="w-2 h-2 rounded-xs"
                    style={{ backgroundColor: DOCTOR_BOX_THEME.hex }}
                  />
                  <span>Khung {bIdx + 1}</span>
                  {scorePct && (
                    <span className="px-1 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                      {scorePct}
                    </span>
                  )}
                </button>
                {!readOnly && (
                  <IconButton
                    variant="ghost"
                    size="sm"
                    tone="danger"
                    type="button"
                    onClick={() => onDeleteBox(bIdx)}
                    aria-label={`Xóa khung ${bIdx + 1}`}
                    title="Xóa khung này"
                  >
                    <Trash2 className="w-3 h-3" />
                  </IconButton>
                )}
              </div>
            );
          })}

      {!isNormal && !readOnly && (
        <button
          type="button"
          onClick={onStartDraw}
          className="min-h-6 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--accent-bg)] text-[var(--accent-text)] border border-[var(--accent-border)] hover:opacity-90 transition-opacity"
        >
          <SquarePlus className="w-3 h-3" />
          Vẽ khung
        </button>
      )}
    </div>
  );
}
