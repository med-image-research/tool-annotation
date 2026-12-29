'use client';

import { useId, useMemo, type RefObject } from 'react';
import {
  buildImageLevelsLut,
  hasImageLevelAdjustments,
} from '@/domain/images/levels';
import { getXrayImageSrc } from '@/lib/images/urls';
import type { ImageLevels } from '@/lib/types/images';

interface XrayImageProps {
  imageId: string;
  imageRef: RefObject<HTMLImageElement | null>;
  levels: ImageLevels;
  brightness: number;
  contrast: number;
  invertImage: boolean;
  onLoad: (image: HTMLImageElement) => void;
  onError: () => void;
}

export function XrayImage({
  imageId,
  imageRef,
  levels,
  brightness,
  contrast,
  invertImage,
  onLoad,
  onError,
}: XrayImageProps) {
  const filterId = useId();
  const lookupTable = useMemo(
    () => Array.from(buildImageLevelsLut(levels), (value) => value / 255).join(' '),
    [levels]
  );
  const filters = [
    ...(hasImageLevelAdjustments(levels) ? [`url(#${filterId})`] : []),
    `brightness(${brightness}%)`,
    `contrast(${contrast}%)`,
    `invert(${invertImage ? 1 : 0})`,
  ].join(' ');

  return (
    <>
      <svg
        aria-hidden="true"
        focusable="false"
        width="0"
        height="0"
        className="absolute pointer-events-none"
      >
        <defs>
          <filter
            id={filterId}
            colorInterpolationFilters="sRGB"
            x="0"
            y="0"
            width="100%"
            height="100%"
          >
            <feColorMatrix
              type="matrix"
              values="0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0"
            />
            <feComponentTransfer>
              <feFuncR type="discrete" tableValues={lookupTable} />
              <feFuncG type="discrete" tableValues={lookupTable} />
              <feFuncB type="discrete" tableValues={lookupTable} />
            </feComponentTransfer>
          </filter>
        </defs>
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imageRef}
        key={imageId}
        fetchPriority="high"
        loading="eager"
        decoding="async"
        src={getXrayImageSrc(imageId)}
        alt={`Ảnh X-quang ${imageId}`}
        draggable={false}
        onLoad={(event) => onLoad(event.currentTarget)}
        onError={onError}
        style={{ filter: filters }}
        className="w-full h-full block pointer-events-none select-none"
      />
    </>
  );
}
