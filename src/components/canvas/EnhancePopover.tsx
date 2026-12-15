'use client';

import { RotateCcw } from 'lucide-react';

interface EnhancePopoverProps {
  inline?: boolean;
  brightness: number;
  contrast: number;
  onBrightnessChange: (val: number) => void;
  onContrastChange: (val: number) => void;
  onReset: () => void;
}

export function EnhancePopover({
  inline = false,
  brightness,
  contrast,
  onBrightnessChange,
  onContrastChange,
  onReset,
}: EnhancePopoverProps) {
  return (
    <div
      className={
        inline
          ? 'space-y-3'
          : 'absolute right-0 top-10 w-64 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-2xl p-3.5 z-50 space-y-3'
      }
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Độ sáng &amp; Tương phản
        </span>
        <button
          type="button"
          onClick={onReset}
          className="text-[11px] text-[var(--accent-text)] hover:underline flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          Đặt lại
        </button>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
          <span>Độ sáng</span>
          <span className="font-mono text-[var(--text-primary)]">
            {brightness}%
          </span>
        </div>
        <input
          type="range"
          aria-label="Độ sáng"
          min={50}
          max={180}
          value={brightness}
          onChange={(e) => onBrightnessChange(Number(e.target.value))}
          className="w-full pacs-slider"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
          <span>Tương phản</span>
          <span className="font-mono text-[var(--text-primary)]">
            {contrast}%
          </span>
        </div>
        <input
          type="range"
          aria-label="Tương phản"
          min={60}
          max={220}
          value={contrast}
          onChange={(e) => onContrastChange(Number(e.target.value))}
          className="w-full pacs-slider"
        />
      </div>
    </div>
  );
}
