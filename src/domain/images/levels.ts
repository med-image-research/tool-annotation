import type { ImageLevels } from '@/lib/types/images';

export const DEFAULT_IMAGE_LEVELS: ImageLevels = {
  blackPoint: 0,
  whitePoint: 255,
  gamma: 1,
};

export function hasImageLevelAdjustments(levels: ImageLevels): boolean {
  return (
    levels.blackPoint !== DEFAULT_IMAGE_LEVELS.blackPoint ||
    levels.whitePoint !== DEFAULT_IMAGE_LEVELS.whitePoint ||
    levels.gamma !== DEFAULT_IMAGE_LEVELS.gamma
  );
}

export function updateImageLevels(
  current: ImageLevels,
  patch: Partial<ImageLevels>
): ImageLevels {
  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value));
  let blackPoint = Math.round(
    clamp(patch.blackPoint ?? current.blackPoint, 0, 254)
  );
  let whitePoint = Math.round(
    clamp(patch.whitePoint ?? current.whitePoint, 1, 255)
  );
  if (blackPoint >= whitePoint) {
    if (patch.whitePoint !== undefined) blackPoint = whitePoint - 1;
    else whitePoint = blackPoint + 1;
  }
  return {
    blackPoint,
    whitePoint,
    gamma: clamp(patch.gamma ?? current.gamma, 0.2, 3),
  };
}

/** Pillow's 8-bit RGB-to-L rounding; alpha does not change the luminance. */
export function rgbaLuminance(rgba: ArrayLike<number>, offset: number): number {
  return (
    (19595 * rgba[offset] +
      38470 * rgba[offset + 1] +
      7471 * rgba[offset + 2] +
      32768) >>
    16
  );
}

/** First histogram bin whose cumulative count exceeds 99.25% (searchsorted right). */
export function findAutoWhitePoint(rgba: ArrayLike<number>): number {
  if (rgba.length === 0 || rgba.length % 4 !== 0) {
    throw new Error('Cần dữ liệu ảnh RGBA 8-bit.');
  }
  const histogram = new Uint32Array(256);
  for (let offset = 0; offset < rgba.length; offset += 4) {
    histogram[rgbaLuminance(rgba, offset)]++;
  }
  const target = (rgba.length / 4) * 0.9925;
  let cumulative = 0;
  for (let white = 0; white < histogram.length; white++) {
    cumulative += histogram[white];
    if (cumulative > target) return Math.max(1, white);
  }
  return 255;
}

export function buildImageLevelsLut(levels: ImageLevels): Uint8Array {
  const { blackPoint, whitePoint, gamma } = updateImageLevels(levels, {});
  return Uint8Array.from({ length: 256 }, (_, value) => {
    const stretched = Math.max(
      0,
      Math.min(255, ((value - blackPoint) * 255) / (whitePoint - blackPoint))
    );
    const corrected =
      gamma === 1 ? stretched : 255 * (stretched / 255) ** (1 / gamma);
    return Math.floor(corrected + 0.5);
  });
}
