'use client';

import { useState } from 'react';
import { Check, Eye, EyeOff, Info } from 'lucide-react';
import { boxesEqual } from '@/domain/bbox';
import { getInferenceModelTheme } from '@/lib/colors';
import { FindingInferenceLog } from './FindingInferenceLog';
import { formatConfidence } from '@/lib/format';
import type { BoundingBox, ModelInference } from '@/lib/types';

interface FindingInferencesBarProps {
  inferences: ModelInference[];
  allowApply: boolean;
  appliedBoxes: BoundingBox[];
  rejectedByViewer?: boolean;
  hiddenInferenceIds: Set<number>;
  onSelectFinding: () => void;
  onToggleInferenceVisibility: (inferenceId: number) => void;
  onApplyInference: (inference: ModelInference) => void;
  onReopenFromReject?: () => void;
}

export function FindingInferencesBar({
  inferences,
  allowApply,
  appliedBoxes,
  rejectedByViewer = false,
  hiddenInferenceIds,
  onSelectFinding,
  onToggleInferenceVisibility,
  onApplyInference,
  onReopenFromReject,
}: FindingInferencesBarProps) {
  const [showLog, setShowLog] = useState(false);

  if (inferences.length === 0) return null;

  if (rejectedByViewer) {
    return (
      <div
        className="pt-1.5 border-t border-[var(--border-main)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="inline-flex items-center gap-1 italic">
          <EyeOff className="w-3 h-3" />
          Đang ẩn BBox AI (Không đồng ý)
        </span>
        {onReopenFromReject && (
          <button
            type="button"
            onClick={onReopenFromReject}
            className="px-2 py-0.5 rounded bg-[var(--bg-control)] border border-[var(--border-main)] text-[10.5px] font-medium text-[var(--accent-text)] hover:border-[var(--accent-border)] transition-colors shrink-0"
          >
            Mở lại để sửa
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="pt-1.5 border-t border-[var(--border-main)] flex flex-col gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {inferences.map((inf) => {
            const theme = getInferenceModelTheme(inf.modelName);
            const hasBoxes = inf.predictedBoxes.length > 0;
            const rawScores = inf.predictedBoxes
              .map((pb) => pb.confidence)
              .filter((c): c is number => typeof c === 'number' && Number.isFinite(c));
            const avgConfidence =
              rawScores.length > 0
                ? rawScores.reduce((sum, c) => sum + c, 0) / rawScores.length
                : null;
            const confidenceTooltip =
              rawScores.length > 1
                ? `Trung bình ${inf.predictedBoxes.length} BBox: ${rawScores.map((s) => formatConfidence(s)).join(' · ')}`
                : undefined;

            const isInfHidden = hiddenInferenceIds.has(inf.id);
            const isApplied =
              hasBoxes &&
              appliedBoxes.length > 0 &&
              boxesEqual(
                appliedBoxes,
                inf.predictedBoxes.map((pb) => pb.box)
              );

            return (
              <div
                key={inf.id}
                onClick={() => {
                  onSelectFinding();
                  if (hasBoxes) onToggleInferenceVisibility(inf.id);
                }}
                title={
                  hasBoxes
                    ? isInfHidden
                      ? `Hiện BBox của ${inf.modelName}`
                      : `Ẩn BBox của ${inf.modelName}`
                    : undefined
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] border cursor-pointer transition-opacity ${
                  hasBoxes
                    ? isInfHidden
                      ? 'bg-[var(--bg-control)] border-dashed border-[var(--border-main)] text-[var(--text-muted)] opacity-65'
                      : theme.activeClass
                    : 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    hasBoxes && !isInfHidden ? theme.dotClass : 'bg-slate-400'
                  }`}
                />
                <span className="font-semibold">{inf.modelName}</span>
                <span className="font-mono text-[10.5px]" title={confidenceTooltip}>
                  {!hasBoxes
                    ? '0 box'
                    : avgConfidence !== null
                      ? formatConfidence(avgConfidence)
                      : `${inf.predictedBoxes.length} box`}
                </span>
                {hasBoxes && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectFinding();
                      onToggleInferenceVisibility(inf.id);
                    }}
                    title={
                      isInfHidden
                        ? `Hiện BBox của ${inf.modelName}`
                        : `Ẩn BBox của ${inf.modelName}`
                    }
                    className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                  >
                    {isInfHidden ? (
                      <EyeOff className="w-3 h-3" />
                    ) : (
                      <Eye className="w-3 h-3" />
                    )}
                  </button>
                )}
                {allowApply && hasBoxes && (
                  isApplied ? (
                    <span className="ml-0.5 px-1 py-px rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-0.5">
                      <Check className="w-2.5 h-2.5" />
                      Đang dùng
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onApplyInference(inf);
                      }}
                      title={
                        appliedBoxes.length > 0
                          ? `Thay thế BBox hiện tại bằng ${inf.modelName}`
                          : `Áp dụng BBox của ${inf.modelName}`
                      }
                      className="ml-0.5 px-1 py-px rounded text-[10px] font-medium bg-white/60 dark:bg-black/25 hover:bg-white dark:hover:bg-black/45 transition-colors inline-flex items-center gap-0.5"
                    >
                      <Check className="w-2.5 h-2.5" />
                      {appliedBoxes.length > 0 ? 'Đổi' : 'Dùng'}
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowLog((v) => !v)}
          title="Thông số inference (Inference time, GPU, log)"
          className={`p-1 rounded transition-colors shrink-0 ${
            showLog
              ? 'bg-[var(--accent-bg)] text-[var(--accent-text)]'
              : 'text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] hover:bg-[var(--bg-control)]'
          }`}
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      </div>

      {showLog && (
        <FindingInferenceLog inferences={inferences} />
      )}
    </div>
  );
}
