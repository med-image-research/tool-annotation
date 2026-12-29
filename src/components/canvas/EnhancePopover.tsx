'use client';

import { useId } from 'react';
import { RotateCcw, WandSparkles } from 'lucide-react';
import type { ImageLevelsControls } from '@/lib/types/images';

interface EnhancePopoverProps {
  inline?: boolean;
  brightness: number;
  contrast: number;
  levels: ImageLevelsControls;
  onBrightnessChange: (value: number) => void;
  onContrastChange: (value: number) => void;
  onReset: () => void;
}

export function EnhancePopover({
  inline = false,
  brightness,
  contrast,
  levels,
  onBrightnessChange,
  onContrastChange,
  onReset,
}: EnhancePopoverProps) {
  const controlsId = useId();
  return (
    <div
      className={
        inline
          ? 'space-y-3'
          : 'absolute right-0 top-10 w-64 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-2xl p-3.5 z-50 space-y-3'
      }
    >
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          Điều chỉnh ảnh
        </h3>
        <button
          type="button"
          onClick={onReset}
          className="min-h-8 px-1 text-[11px] text-[var(--accent-text)] hover:underline flex items-center gap-1"
        >
          <RotateCcw aria-hidden="true" className="w-3 h-3" />
          Đặt lại
        </button>
      </div>

      <div className="space-y-1">
        <button
          type="button"
          onClick={levels.onAutoAdjust}
          disabled={levels.autoDisabled || levels.autoPending}
          className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-md border border-[var(--accent-border)] bg-[var(--accent-bg)] text-xs font-medium text-[var(--accent-text)] disabled:opacity-50"
        >
          <WandSparkles aria-hidden="true" className="h-3.5 w-3.5" />
          {levels.autoPending ? 'Đang cân sáng…' : 'Tự cân sáng'}
        </button>
        <p role="status" className="text-[11px] text-[var(--text-secondary)]">
          {levels.autoPending ? 'Đang phân tích ảnh…' : levels.autoError}
        </p>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
          <label htmlFor={`${controlsId}-brightness`}>Độ sáng</label>
          <span className="font-mono text-[var(--text-primary)]">
            {brightness}%
          </span>
        </div>
        <input
          type="range"
          id={`${controlsId}-brightness`}
          min={0}
          max={200}
          step={1}
          value={brightness}
          aria-valuetext={`${brightness}%`}
          onChange={(event) => {
            levels.onCancelAuto();
            onBrightnessChange(Number(event.target.value));
          }}
          className="w-full pacs-slider"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
          <label htmlFor={`${controlsId}-contrast`}>Tương phản</label>
          <span className="font-mono text-[var(--text-primary)]">
            {contrast}%
          </span>
        </div>
        <input
          type="range"
          id={`${controlsId}-contrast`}
          min={0}
          max={200}
          step={1}
          value={contrast}
          aria-valuetext={`${contrast}%`}
          onChange={(event) => {
            levels.onCancelAuto();
            onContrastChange(Number(event.target.value));
          }}
          className="w-full pacs-slider"
        />
      </div>
    </div>
  );
}
