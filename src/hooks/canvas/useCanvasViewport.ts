'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  blocksWorkstationShortcut,
  isNativeKeyboardControl,
} from '@/lib/browser/keyboard';
import {
  MAX_SCALE,
  clamp01,
  computeFitTransform,
  type ViewportTransform,
} from '@/domain/annotations/bbox';

export function useCanvasViewport(
  imageId: string,
  containerRef: RefObject<HTMLDivElement | null>,
  imgRef: RefObject<HTMLImageElement | null>
) {
  const naturalSizeRef = useRef({ w: 0, h: 0 });
  const fitToViewportRef = useRef(true);
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [loadedImageId, setLoadedImageId] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [transform, setTransformState] = useState<ViewportTransform>({
    scale: 1,
    x: 0,
    y: 0,
  });
  const [spacePressed, setSpacePressed] = useState(false);

  const setTransform: Dispatch<SetStateAction<ViewportTransform>> = useCallback(
    (next) => {
      fitToViewportRef.current = false;
      setTransformState(next);
    },
    []
  );

  const handleImageReady = useCallback(
    (img: HTMLImageElement) => {
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (nw <= 0 || nh <= 0) return;

      naturalSizeRef.current = { w: nw, h: nh };
      setNaturalSize({ w: nw, h: nh });
      setLoadedImageId(imageId);
      setImageError(false);
      fitToViewportRef.current = true;

      const vp = img.closest('[data-pacs-viewport]');
      const rect = vp?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        setTransformState(computeFitTransform(rect.width, rect.height, nw, nh));
      }
    },
    [imageId]
  );

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !img.complete) return;
    queueMicrotask(() => {
      if (img.naturalWidth > 0) handleImageReady(img);
      else setImageError(true);
    });
  }, [handleImageReady, imgRef]);

  const fitScale = useMemo(
    () =>
      computeFitTransform(
        viewportSize.w,
        viewportSize.h,
        naturalSize.w,
        naturalSize.h
      ).scale,
    [naturalSize.h, naturalSize.w, viewportSize.h, viewportSize.w]
  );

  const handleFit = useCallback(() => {
    fitToViewportRef.current = true;
    setTransformState(
      computeFitTransform(
        viewportSize.w,
        viewportSize.h,
        naturalSize.w,
        naturalSize.h
      )
    );
  }, [naturalSize.h, naturalSize.w, viewportSize.h, viewportSize.w]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const vw = entry.contentRect.width;
        const vh = entry.contentRect.height;
        setViewportSize({ w: vw, h: vh });
        if (
          fitToViewportRef.current &&
          naturalSizeRef.current.w > 0 &&
          vw > 0 &&
          vh > 0
        ) {
          setTransformState(
            computeFitTransform(
              vw,
              vh,
              naturalSizeRef.current.w,
              naturalSizeRef.current.h
            )
          );
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (blocksWorkstationShortcut(e)) return;
      if (e.code === 'Space' && !isNativeKeyboardControl(e.target)) {
        e.preventDefault();
        setSpacePressed(true);
      } else if (
        (e.key === '0' || e.key === 'r' || e.key === 'R') &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        handleFit();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    const resetPan = () => setSpacePressed(false);
    window.addEventListener('blur', resetPan);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('blur', resetPan);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleFit]);

  const zoomAtPoint = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const el = containerRef.current;
      if (!el || naturalSize.w <= 0) return;
      const rect = el.getBoundingClientRect();
      const mx = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const my = clientY !== undefined ? clientY - rect.top : rect.height / 2;

      fitToViewportRef.current = false;
      setTransformState((prev) => {
        const nextScale = Math.max(
          fitScale * 0.45,
          Math.min(MAX_SCALE, prev.scale * factor)
        );
        const ix = (mx - prev.x) / (naturalSize.w * prev.scale);
        const iy = (my - prev.y) / (naturalSize.h * prev.scale);
        return {
          scale: nextScale,
          x: mx - ix * naturalSize.w * nextScale,
          y: my - iy * naturalSize.h * nextScale,
        };
      });
    },
    [containerRef, fitScale, naturalSize.h, naturalSize.w]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAtPoint(e.deltaY < 0 ? 1.14 : 1 / 1.14, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [containerRef, zoomAtPoint]);

  const eventToNorm = useCallback(
    (el: HTMLElement, clientX: number, clientY: number) => {
      const vp = el.closest('[data-pacs-viewport]');
      if (!vp || naturalSize.w <= 0 || naturalSize.h <= 0) return null;
      const rect = vp.getBoundingClientRect();
      return {
        nx: clamp01(
          (clientX - rect.left - transform.x) /
            (naturalSize.w * transform.scale)
        ),
        ny: clamp01(
          (clientY - rect.top - transform.y) / (naturalSize.h * transform.scale)
        ),
      };
    },
    [naturalSize.h, naturalSize.w, transform.scale, transform.x, transform.y]
  );

  return {
    naturalSize,
    loadedImageId,
    imageError,
    setImageError,
    transform,
    setTransform,
    fitScale,
    spacePressed,
    handleImageReady,
    handleFit,
    zoomAtPoint,
    eventToNorm,
  };
}
