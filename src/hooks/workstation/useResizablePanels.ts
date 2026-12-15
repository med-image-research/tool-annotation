'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

const LEFT_MIN = 200;
const LEFT_MAX = 420;
const RIGHT_MIN = 300;
const RIGHT_MAX = 580;

export const PANEL_LIMITS = {
  left: { min: LEFT_MIN, max: LEFT_MAX },
  right: { min: RIGHT_MIN, max: RIGHT_MAX },
};

export function useResizablePanels() {
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(280);
  const [rightWidth, setRightWidth] = useState(395);
  const resizeCleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => resizeCleanup.current?.(), []);

  useEffect(() => {
    const compact = window.matchMedia('(max-width: 1359px)');
    const adapt = () => {
      if (compact.matches) {
        setLeftOpen(false);
      }
    };
    const frame = window.requestAnimationFrame(adapt);
    compact.addEventListener('change', adapt);
    return () => {
      window.cancelAnimationFrame(frame);
      compact.removeEventListener('change', adapt);
    };
  }, []);

  const resizePanel = useCallback((side: 'left' | 'right', width: number) => {
    const limits = PANEL_LIMITS[side];
    const next = Math.max(limits.min, Math.min(limits.max, width));
    if (side === 'left') setLeftWidth(next);
    else setRightWidth(next);
  }, []);

  const startResize = useCallback(
    (side: 'left' | 'right', e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      resizeCleanup.current?.();
      const startX = e.clientX;
      const initialWidth = side === 'left' ? leftWidth : rightWidth;
      const previousCursor = document.body.style.cursor;
      const previousUserSelect = document.body.style.userSelect;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const delta = ev.clientX - startX;
        resizePanel(side, initialWidth + (side === 'left' ? delta : -delta));
      };

      const onUp = () => {
        document.body.style.cursor = previousCursor;
        document.body.style.userSelect = previousUserSelect;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        window.removeEventListener('blur', onUp);
        resizeCleanup.current = null;
      };

      resizeCleanup.current = onUp;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      window.addEventListener('blur', onUp);
    },
    [leftWidth, rightWidth, resizePanel]
  );

  return {
    leftOpen,
    rightOpen,
    leftWidth,
    rightWidth,
    setLeftOpen,
    setRightOpen,
    startResize,
    resizePanel,
  };
}
