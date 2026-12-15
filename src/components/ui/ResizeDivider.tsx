'use client';

import type { PointerEvent as ReactPointerEvent } from 'react';

interface ResizeDividerProps {
  label: string;
  value: number;
  min: number;
  max: number;
  direction: 1 | -1;
  onChange: (value: number) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

export function ResizeDivider({
  label,
  value,
  min,
  max,
  direction,
  onChange,
  onPointerDown,
}: ResizeDividerProps) {
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
          return;
        event.preventDefault();
        const next =
          event.key === 'Home'
            ? min
            : event.key === 'End'
              ? max
              : value + (event.key === 'ArrowRight' ? 20 : -20) * direction;
        onChange(Math.max(min, Math.min(max, next)));
      }}
      className="w-1 shrink-0 cursor-col-resize touch-pan-y bg-transparent hover:bg-sky-500/50 focus-visible:bg-sky-500/50 active:bg-sky-500 transition-colors"
    />
  );
}
