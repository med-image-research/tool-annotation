'use client';

import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  MIN_BOX_SIZE,
  boxFromPoints,
  boxesEqual,
  type ResizeHandle,
  type ViewportTransform,
} from '@/domain/annotations/bbox';
import {
  getDraggedBox,
  type DragSession,
} from '@/domain/annotations/canvas-drag';
import type { BoundingBox } from '@/lib/types/geometry';
import type { ReferenceFinding } from '@/lib/types/findings';
import type { CanvasTool, SelectedBoxRef } from '@/lib/canvas/types';

interface UseCanvasDragSessionOptions {
  readOnly?: boolean;
  findings: ReferenceFinding[];
  activeFindingId: string | null;
  canDrawActive: boolean;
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
    nextBox: BoundingBox
  ) => void;
  onAddBox: (
    findingId: string,
    newBox: BoundingBox,
    score?: number | null
  ) => void;
}

export function useCanvasDragSession({
  readOnly = false,
  findings,
  activeFindingId,
  canDrawActive,
  effectiveTool,
  transform,
  setTransform,
  eventToNorm,
  onSelectBox,
  onSelectFinding,
  onUpdateBox,
  onAddBox,
}: UseCanvasDragSessionOptions) {
  const [cursorNorm, setCursorNorm] = useState<{ x: number; y: number } | null>(
    null
  );
  const [drag, setDragState] = useState<DragSession | null>(null);
  const [boxPreview, setBoxPreview] = useState<{
    findingId: string;
    boxIndex: number;
    box: BoundingBox;
  } | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const setDrag = (session: DragSession | null) => {
    dragRef.current = session;
    setDragState(session);
  };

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

    if (!readOnly && effectiveTool === 'draw' && canDrawActive) {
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
    const drag = dragRef.current;
    if (!drag && effectiveTool !== 'draw') return;
    if (drag?.kind === 'pan') {
      setTransform((prev) => ({
        ...prev,
        x: drag.startX + (e.clientX - drag.startClientX),
        y: drag.startY + (e.clientY - drag.startClientY),
      }));
      return;
    }
    const norm = eventToNorm(e.currentTarget, e.clientX, e.clientY);
    if (norm && effectiveTool === 'draw')
      setCursorNorm({ x: norm.nx, y: norm.ny });
    if (!drag) return;
    if (!norm) return;

    if (drag.kind === 'draw') {
      setDrag({ ...drag, currentNx: norm.nx, currentNy: norm.ny });
      return;
    }

    const nextBox = getDraggedBox(drag, norm);
    const moved = drag.moved || !boxesEqual([nextBox], [drag.initialBox]);
    if (moved !== drag.moved) setDrag({ ...drag, moved });
    setBoxPreview({
      findingId: drag.findingId,
      boxIndex: drag.boxIndex,
      box: nextBox,
    });
  };

  const handleViewportPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setBoxPreview(null);
    setDrag(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (drag.kind === 'draw') {
      const end = eventToNorm(e.currentTarget, e.clientX, e.clientY);
      const box = boxFromPoints(
        drag.startNx,
        drag.startNy,
        end?.nx ?? drag.currentNx,
        end?.ny ?? drag.currentNy
      );
      if (box[2] - box[0] >= MIN_BOX_SIZE && box[3] - box[1] >= MIN_BOX_SIZE) {
        onAddBox(drag.findingId, box);
      }
    } else if (drag.kind === 'move' || drag.kind === 'resize') {
      const norm = eventToNorm(e.currentTarget, e.clientX, e.clientY);
      const fallbackBox = findings.find((item) => item.id === drag.findingId)
        ?.boxes[drag.boxIndex];
      const finalBox = !norm ? fallbackBox : getDraggedBox(drag, norm);
      const changed = finalBox
        ? !boxesEqual([finalBox], [drag.initialBox])
        : false;
      if (finalBox && (drag.moved || changed)) {
        onUpdateBox(drag.findingId, drag.boxIndex, finalBox);
      }
    }

    setDrag(null);
  };

  const handleViewportPointerCancel = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    setBoxPreview(null);
    setDrag(null);
    setCursorNorm(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleStartMoveBox = (
    e: ReactPointerEvent<HTMLDivElement>,
    findingId: string,
    boxIndex: number,
    box: BoundingBox
  ) => {
    if (readOnly || effectiveTool !== 'select' || e.button !== 0) return;
    e.stopPropagation();
    onSelectFinding(findingId);
    onSelectBox({ findingId, boxIndex });

    const pt = eventToNorm(e.currentTarget, e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget
      .closest('[data-pacs-viewport]')
      ?.setPointerCapture(e.pointerId);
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
    if (readOnly || effectiveTool !== 'select' || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget
      .closest('[data-pacs-viewport]')
      ?.setPointerCapture(e.pointerId);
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
      ? boxFromPoints(
          drag.startNx,
          drag.startNy,
          drag.currentNx,
          drag.currentNy
        )
      : null;

  const isPanning = drag?.kind === 'pan';

  return {
    cursorNorm,
    setCursorNorm,
    drawPreviewBox,
    boxPreview,
    isPanning,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleViewportPointerCancel,
    handleStartMoveBox,
    handleStartResizeBox,
  };
}
