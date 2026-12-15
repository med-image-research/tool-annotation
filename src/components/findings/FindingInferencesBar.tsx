'use client';

import { Check, EyeOff } from 'lucide-react';
import { boxesEqual } from '@/domain/annotations/bbox';
import { getInferenceModelTheme } from '@/lib/canvas/themes';
import { formatConfidence } from '@/lib/format/numbers';
import type { BoundingBox } from '@/lib/types/geometry';
import type { ModelInference } from '@/lib/types/inferences';

interface FindingInferencesBarProps {
  readOnly?: boolean;
  inferences: ModelInference[];
  allowApply: boolean;
  appliedBoxes: BoundingBox[];
  rejectedByViewer?: boolean;
  onSelectFinding: () => void;
  onApplyInference: (inference: ModelInference) => void;
  onReopenFromReject?: () => void;
}

export function FindingInferencesBar({
  readOnly = false,
  inferences,
  allowApply,
  appliedBoxes,
  rejectedByViewer = false,
  onSelectFinding,
  onApplyInference,
  onReopenFromReject,
}: FindingInferencesBarProps) {
  if (!inferences.length) return null;
  if (rejectedByViewer)
    return (
      <div
        className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="flex items-center gap-1">
          <EyeOff className="h-3.5 w-3.5" />
          Đã ẩn gợi ý AI
        </span>
        {!readOnly && (
          <button
            type="button"
            onClick={onReopenFromReject}
            className="min-h-8 text-[var(--accent-text)]"
          >
            Mở lại để sửa
          </button>
        )}
      </div>
    );
  return (
    <div
      className="border-t border-[var(--border-main)] pt-2 space-y-1"
      onClick={(event) => event.stopPropagation()}
    >
      {inferences.map((inference) => {
        const theme = getInferenceModelTheme(inference.modelName);
        const boxes = inference.predictedBoxes.map(
          (prediction) => prediction.box
        );
        const applied = boxes.length > 0 && boxesEqual(appliedBoxes, boxes);
        const scores = inference.predictedBoxes.flatMap((prediction) =>
          prediction.confidence !== null ? [prediction.confidence] : []
        );
        const confidence = scores.length
          ? scores.reduce((sum, score) => sum + score, 0) / scores.length
          : null;
        return (
          <div
            key={inference.id}
            className="flex min-h-9 items-center gap-2 text-xs"
          >
            <span
              aria-hidden="true"
              className="w-5 border-t-2 shrink-0"
              style={{
                borderColor: theme.hex,
                borderTopStyle: theme.borderStyle,
              }}
            />
            <span className="font-medium text-[var(--text-primary)]">
              {inference.modelName}
            </span>
            <span className="text-[var(--text-muted)]">
              {confidence !== null ? formatConfidence(confidence) : '—'}
            </span>
            {!readOnly && allowApply && boxes.length > 0 && (
              <button
                type="button"
                disabled={applied}
                onClick={() => {
                  onSelectFinding();
                  onApplyInference(inference);
                }}
                aria-label={`Dùng khung ${inference.modelName}`}
                title={
                  appliedBoxes.length
                    ? 'Thay khung hiện tại bằng gợi ý này. Có thể hoàn tác.'
                    : 'Chọn khung này để chỉnh sửa và đánh giá.'
                }
                className="ml-auto min-h-8 px-2.5 rounded-md border border-[var(--border-main)] text-[var(--accent-text)] hover:bg-[var(--accent-bg)] disabled:text-[var(--text-secondary)] disabled:cursor-default flex items-center gap-1"
              >
                <Check className="h-3.5 w-3.5" />
                {applied ? 'Đang dùng' : 'Dùng khung'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
