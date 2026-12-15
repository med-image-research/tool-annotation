'use client';

import type { PointerEvent } from 'react';
import type { ResizeHandle } from '@/domain/annotations/bbox';

const RESIZE_HANDLES: {
  id: ResizeHandle;
  className: string;
  cursor: string;
}[] = [
  { id: 'nw', className: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
  {
    id: 'n',
    className: '-top-1.5 left-1/2 -translate-x-1/2',
    cursor: 'ns-resize',
  },
  { id: 'ne', className: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
  {
    id: 'e',
    className: 'top-1/2 -right-1.5 -translate-y-1/2',
    cursor: 'ew-resize',
  },
  { id: 'se', className: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
  {
    id: 's',
    className: '-bottom-1.5 left-1/2 -translate-x-1/2',
    cursor: 'ns-resize',
  },
  { id: 'sw', className: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
  {
    id: 'w',
    className: 'top-1/2 -left-1.5 -translate-y-1/2',
    cursor: 'ew-resize',
  },
];

interface BoxResizeHandlesProps {
  color: string;
  onResize: (event: PointerEvent<HTMLDivElement>, handle: ResizeHandle) => void;
}

export function BoxResizeHandles({ color, onResize }: BoxResizeHandlesProps) {
  return RESIZE_HANDLES.map((handle) => (
    <div
      key={handle.id}
      onPointerDown={(event) => onResize(event, handle.id)}
      style={{ cursor: handle.cursor, borderColor: color }}
      className={`absolute ${handle.className} w-2.5 h-2.5 rounded-[2px] bg-white border-2 shadow`}
    />
  ));
}
