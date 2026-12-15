'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Contrast, SlidersHorizontal, Tag } from 'lucide-react';
import { EnhancePopover } from './EnhancePopover';

interface ImageAdjustmentsProps {
  showLabels: boolean;
  invertImage: boolean;
  brightness: number;
  contrast: number;
  onToggleLabels: () => void;
  onToggleInvert: () => void;
  onBrightnessChange: (value: number) => void;
  onContrastChange: (value: number) => void;
  onReset: () => void;
}

export function ImageAdjustments({
  showLabels,
  invertImage,
  brightness,
  contrast,
  onToggleLabels,
  onToggleInvert,
  onBrightnessChange,
  onContrastChange,
  onReset,
}: ImageAdjustmentsProps) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const modified = brightness !== 100 || contrast !== 100 || invertImage;

  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const trigger = triggerRef.current;
      const panel = panelRef.current;
      if (!trigger || !panel) return;
      const anchor = trigger.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      const left = Math.max(
        8,
        Math.min(
          anchor.right - bounds.width,
          window.innerWidth - bounds.width - 8
        )
      );
      const top = Math.max(
        8,
        Math.min(anchor.bottom + 8, window.innerHeight - bounds.height - 8)
      );
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
    };
    position();
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        {...{ command: 'toggle-popover', commandfor: panelId }}
        aria-label="Điều chỉnh ảnh"
        aria-controls={panelId}
        aria-expanded={open}
        className={`h-8 w-8 shrink-0 rounded-md border flex items-center justify-center ${open || modified ? 'border-[var(--accent-border)] text-[var(--accent-text)] bg-[var(--accent-bg)]' : 'border-[var(--border-main)] text-[var(--text-secondary)]'}`}
      >
        <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
      </button>
      <div
        ref={panelRef}
        id={panelId}
        popover="auto"
        data-workstation-overlay
        onToggle={(event) => setOpen(event.newState === 'open')}
        className="image-adjustments-popover rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3 text-[var(--text-primary)] shadow-xl"
      >
        <div className="flex gap-2 mb-3">
          <button
            type="button"
            aria-pressed={showLabels}
            onClick={onToggleLabels}
            className="flex-1 min-h-9 flex items-center justify-center gap-1 rounded-md border border-[var(--border-main)] text-xs"
          >
            <Tag aria-hidden="true" className="h-3.5 w-3.5" />
            {showLabels ? 'Ẩn nhãn' : 'Hiện nhãn'}
          </button>
          <button
            type="button"
            aria-pressed={invertImage}
            onClick={onToggleInvert}
            className="flex-1 min-h-9 flex items-center justify-center gap-1 rounded-md border border-[var(--border-main)] text-xs"
          >
            <Contrast aria-hidden="true" className="h-3.5 w-3.5" />
            Âm bản
          </button>
        </div>
        <EnhancePopover
          inline
          brightness={brightness}
          contrast={contrast}
          onBrightnessChange={onBrightnessChange}
          onContrastChange={onContrastChange}
          onReset={onReset}
        />
      </div>
    </>
  );
}
