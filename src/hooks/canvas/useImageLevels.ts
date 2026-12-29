'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchXrayForPixels } from '@/client/images.api';
import { readImagePixels } from '@/lib/browser/image-pixels';
import {
  DEFAULT_IMAGE_LEVELS,
  findAutoWhitePoint,
  hasImageLevelAdjustments,
} from '@/domain/images/levels';

export function useImageLevels(imageId: string) {
  const [value, setValue] = useState(DEFAULT_IMAGE_LEVELS);
  const [autoPending, setAutoPending] = useState(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => () => requestRef.current?.abort(), [imageId]);

  const cancelAuto = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    setAutoPending(false);
    setAutoError(null);
  };
  const reset = () => {
    cancelAuto();
    setValue(DEFAULT_IMAGE_LEVELS);
  };
  const autoAdjust = async (): Promise<boolean> => {
    cancelAuto();
    const request = new AbortController();
    requestRef.current = request;
    setAutoPending(true);
    try {
      const blob = await fetchXrayForPixels(imageId, request.signal);
      if (request.signal.aborted) return false;
      const pixels = await readImagePixels(blob);
      if (request.signal.aborted) return false;
      const whitePoint = findAutoWhitePoint(pixels);
      setValue({ ...DEFAULT_IMAGE_LEVELS, whitePoint });
      return true;
    } catch {
      if (!request.signal.aborted) {
        setAutoError(
          'Không thể tự cân sáng. Bạn có thể chỉnh các thanh bên dưới hoặc thử lại.'
        );
      }
      return false;
    } finally {
      if (requestRef.current === request && !request.signal.aborted) {
        requestRef.current = null;
        setAutoPending(false);
      }
    }
  };
  return {
    value,
    modified: hasImageLevelAdjustments(value),
    autoPending,
    autoError,
    cancelAuto,
    reset,
    autoAdjust,
  };
}
