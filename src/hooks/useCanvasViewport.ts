'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  MAX_SCALE,
  clamp01,
  computeFitTransform,
  type ViewportTransform,
} from '@/domain/bbox';

export function useCanvasViewport(
  imageId: string,
  containerRef: RefObject<HTMLDivElement | null>,
  imgRef: RefObject<HTMLImageElement | null>
) {
  const naturalSizeRef = useRef({ w: 0, h: 0 });
  const hasFittedRef = useRef(false);
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [loadedImageId, setLoadedImageId] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [transform, setTransform] = useState<ViewportTransform>({
    scale: 1,
    x: 0,
    y: 0,
  });
  const [spacePressed, setSpacePressed] = useState(false);

  const handleImageReady = useCallback(
    (img: HTMLImageElement) => {
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (nw <= 0 || nh <= 0) return;

      naturalSizeRef.current = { w: nw, h: nh };
      setNaturalSize({ w: nw, h: nh });
      setLoadedImageId(imageId);
      setImageError(false);

      const vp = img.closest('[data-pacs-viewport]');
      const rect = vp?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        hasFittedRef.current = true;
        setTransform(computeFitTransform(rect.width, rect.height, nw, nh));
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
    () => computeFitTransform(viewportSize.w, viewportSize.h, naturalSize.w, naturalSize.h).scale,
    [naturalSize.h, naturalSize.w, viewportSize.h, viewportSize.w]
  );

  const handleFit = useCallback(() => {
    setTransform(
      computeFitTransform(viewportSize.w, viewportSize.h, naturalSize.w, naturalSize.h)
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
        if (!hasFittedRef.current && naturalSizeRef.current.w > 0 && vw > 0 && vh > 0) {
          hasFittedRef.current = true;
          setTransform(
            computeFitTransform(vw, vh, naturalSizeRef.current.w, naturalSizeRef.current.h)
          );
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  useEffect(() => {
    const isInput = (t: EventTarget | null) =>
      t instanceof HTMLInputElement ||
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLSelectElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isInput(e.target)) return;
      if (e.code === 'Space') {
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
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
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

      setTransform((prev) => {
        const nextScale = Math.max(fitScale * 0.45, Math.min(MAX_SCALE, prev.scale * factor));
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
        nx: clamp01((clientX - rect.left - transform.x) / (naturalSize.w * transform.scale)),
        ny: clamp01((clientY - rect.top - transform.y) / (naturalSize.h * transform.scale)),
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
