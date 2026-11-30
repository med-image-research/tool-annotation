'use client';

import { useCallback, useState, type PointerEvent as ReactPointerEvent } from 'react';

const LEFT_MIN = 200;
const LEFT_MAX = 420;
const RIGHT_MIN = 300;
const RIGHT_MAX = 580;

export function useResizablePanels() {
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(280);
  const [rightWidth, setRightWidth] = useState(400);

  const startResize = useCallback(
    (side: 'left' | 'right', e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const initialWidth = side === 'left' ? leftWidth : rightWidth;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const delta = ev.clientX - startX;
        if (side === 'left') {
          setLeftWidth(Math.max(LEFT_MIN, Math.min(LEFT_MAX, initialWidth + delta)));
        } else {
          setRightWidth(Math.max(RIGHT_MIN, Math.min(RIGHT_MAX, initialWidth - delta)));
        }
      };

      const onUp = () => {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [leftWidth, rightWidth]
  );

  return {
    leftOpen,
    rightOpen,
    leftWidth,
    rightWidth,
    setLeftOpen,
    setRightOpen,
    startResize,
  };
}
