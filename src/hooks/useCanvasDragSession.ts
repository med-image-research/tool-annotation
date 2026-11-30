'use client';

import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  MIN_BOX_SIZE,
  boxFromPoints,
  boxesEqual,
  moveBox,
  resizeBox,
  type ResizeHandle,
  type ViewportTransform,
} from '@/domain/bbox';
import type { BoundingBox, ReferenceFinding } from '@/lib/types';
import type { CanvasTool, SelectedBoxRef } from '@/components/XrayCanvas';

type DragSession =
  | {
      kind: 'pan';
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
    }
  | {
      kind: 'draw';
      findingId: string;
      startNx: number;
      startNy: number;
      currentNx: number;
      currentNy: number;
    }
  | {
      kind: 'move';
      findingId: string;
      boxIndex: number;
      startNx: number;
      startNy: number;
      initialBox: BoundingBox;
      moved: boolean;
    }
  | {
      kind: 'resize';
      findingId: string;
      boxIndex: number;
      handle: ResizeHandle;
      initialBox: BoundingBox;
      moved: boolean;
    };

interface UseCanvasDragSessionOptions {
  findings: ReferenceFinding[];
  activeFindingId: string | null;
  effectiveTool: CanvasTool;
  transform: ViewportTransform;
  setTransform: React.Dispatch<React.SetStateAction<ViewportTransform>>;
  eventToNorm: (
    el: HTMLElement,
    clientX: number,
    clientY: number
  ) => { nx: number; ny: number } | null;
  onSelectBox: (ref: SelectedBoxRef | null) => void;
  onSelectFinding: (findingId: string) => void;
  onUpdateBox: (
    findingId: string,
    boxIndex: number,
    nextBox: BoundingBox,
    commit: boolean
  ) => void;
  onAddBox: (findingId: string, newBox: BoundingBox) => void;
}

export function useCanvasDragSession({
  findings,
  activeFindingId,
  effectiveTool,
  transform,
  setTransform,
  eventToNorm,
  onSelectBox,
  onSelectFinding,
  onUpdateBox,
  onAddBox,
}: UseCanvasDragSessionOptions) {
  const [cursorNorm, setCursorNorm] = useState<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<DragSession | null>(null);

  const handleViewportPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || effectiveTool === 'pan') {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startX: transform.x,
        startY: transform.y,
      });
      return;
    }
    if (e.button !== 0) return;

    if (effectiveTool === 'draw') {
      const targetFindingId = activeFindingId ?? findings[0]?.id;
      const pt = targetFindingId
        ? eventToNorm(e.currentTarget, e.clientX, e.clientY)
        : null;
      if (!targetFindingId || !pt) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({
        kind: 'draw',
        findingId: targetFindingId,
        startNx: pt.nx,
        startNy: pt.ny,
        currentNx: pt.nx,
        currentNy: pt.ny,
      });
      return;
    }

    onSelectBox(null);
  };

  const handleViewportPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const norm = eventToNorm(e.currentTarget, e.clientX, e.clientY);
    if (norm) setCursorNorm({ x: norm.nx, y: norm.ny });
    if (!drag) return;

    if (drag.kind === 'pan') {
      setTransform((prev) => ({
        ...prev,
        x: drag.startX + (e.clientX - drag.startClientX),
        y: drag.startY + (e.clientY - drag.startClientY),
      }));
      return;
    }
    if (!norm) return;

    if (drag.kind === 'draw') {
      setDrag({ ...drag, currentNx: norm.nx, currentNy: norm.ny });
      return;
    }

    if (drag.kind === 'move') {
      const dx = norm.nx - drag.startNx;
      const dy = norm.ny - drag.startNy;
      if (!drag.moved && (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001)) {
        setDrag({ ...drag, moved: true });
      }
      onUpdateBox(drag.findingId, drag.boxIndex, moveBox(drag.initialBox, dx, dy), false);
      return;
    }

    if (drag.kind === 'resize') {
      if (!drag.moved) setDrag({ ...drag, moved: true });
      onUpdateBox(
        drag.findingId,
        drag.boxIndex,
        resizeBox(drag.initialBox, drag.handle, norm.nx, norm.ny),
        false
      );
    }
  };

  const handleViewportPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (drag.kind === 'draw') {
      const box = boxFromPoints(drag.startNx, drag.startNy, drag.currentNx, drag.currentNy);
      if (box[2] - box[0] >= MIN_BOX_SIZE && box[3] - box[1] >= MIN_BOX_SIZE) {
        onAddBox(drag.findingId, box);
      }
    } else if (drag.kind === 'move' || drag.kind === 'resize') {
      const norm = eventToNorm(e.currentTarget, e.clientX, e.clientY);
      const fallbackBox = findings.find((item) => item.id === drag.findingId)?.boxes[
        drag.boxIndex
      ];
      const finalBox = !norm
        ? fallbackBox
        : drag.kind === 'move'
          ? moveBox(drag.initialBox, norm.nx - drag.startNx, norm.ny - drag.startNy)
          : resizeBox(drag.initialBox, drag.handle, norm.nx, norm.ny);
      const changed = finalBox ? !boxesEqual([finalBox], [drag.initialBox]) : false;
      if (finalBox && (drag.moved || changed)) {
        onUpdateBox(drag.findingId, drag.boxIndex, finalBox, true);
      }
    }

    setDrag(null);
  };

  const handleStartMoveBox = (
    e: ReactPointerEvent<HTMLDivElement>,
    findingId: string,
    boxIndex: number,
    box: BoundingBox
  ) => {
    if (effectiveTool !== 'select' || e.button !== 0) return;
    e.stopPropagation();
    onSelectFinding(findingId);
    onSelectBox({ findingId, boxIndex });

    const pt = eventToNorm(e.currentTarget, e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.closest('[data-pacs-viewport]')?.setPointerCapture(e.pointerId);
    setDrag({
      kind: 'move',
      findingId,
      boxIndex,
      startNx: pt.nx,
      startNy: pt.ny,
      initialBox: [...box] as BoundingBox,
      moved: false,
    });
  };

  const handleStartResizeBox = (
    e: ReactPointerEvent<HTMLDivElement>,
    findingId: string,
    boxIndex: number,
    handle: ResizeHandle,
    box: BoundingBox
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.closest('[data-pacs-viewport]')?.setPointerCapture(e.pointerId);
    setDrag({
      kind: 'resize',
      findingId,
      boxIndex,
      handle,
      initialBox: [...box] as BoundingBox,
      moved: false,
    });
  };

  const drawPreviewBox: BoundingBox | null =
    drag?.kind === 'draw'
      ? boxFromPoints(drag.startNx, drag.startNy, drag.currentNx, drag.currentNy)
      : null;

  const isPanning = drag?.kind === 'pan';

  return {
    cursorNorm,
    setCursorNorm,
    drawPreviewBox,
    isPanning,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleStartMoveBox,
    handleStartResizeBox,
  };
}
