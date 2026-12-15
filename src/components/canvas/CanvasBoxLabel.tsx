'use client';

import type { ReactNode } from 'react';
import { formatConfidence } from '@/lib/format/numbers';
import type { BoundingBox } from '@/lib/types/geometry';

interface CanvasBoxLabelProps {
  box: BoundingBox;
  label: string;
  detail?: ReactNode;
  color: string;
  confidence?: number | null;
  placeBottom?: boolean;
  children?: ReactNode;
}

export function CanvasBoxLabel({
  box,
  label,
  detail,
  color,
  confidence,
  placeBottom = false,
  children,
}: CanvasBoxLabelProps) {
  const position = placeBottom
    ? box[3] > 0.945
      ? 'bottom-1 left-1'
      : '-bottom-[22px] left-0'
    : box[1] < 0.055
      ? 'top-1 left-1'
      : '-top-[22px] left-0';

  return (
    <div
      style={{ backgroundColor: color, color: '#0f172a' }}
      className={`absolute ${position} px-1.5 py-0.5 rounded text-[10px] font-mono leading-none flex items-center gap-1 whitespace-nowrap shadow-md`}
    >
      <span className="font-bold">{label}</span>
      {detail && (
        <span className="px-1 py-px rounded bg-black/10 font-semibold">
          {detail}
        </span>
      )}
      {confidence !== null && confidence !== undefined && (
        <span className="px-1 py-px rounded bg-white/40 text-[9.5px] font-medium">
          {formatConfidence(confidence)}
        </span>
      )}
      {children}
    </div>
  );
}
