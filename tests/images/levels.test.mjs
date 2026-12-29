import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';

const {
  DEFAULT_IMAGE_LEVELS,
  buildImageLevelsLut,
  findAutoWhitePoint,
  rgbaLuminance,
  updateImageLevels,
} = createSourceLoader()('domain/images/levels.ts');

const rgba = (values) => Uint8ClampedArray.from(values.flatMap((v) => [v, v, v, 255]));

test('auto white point skips bright outliers and uses searchsorted right at the exact cutoff', () => {
  assert.equal(findAutoWhitePoint(rgba([...Array(399).fill(64), 255])), 64);
  // 397 / 400 is exactly 99.25%; side=right selects the next occupied bin.
  assert.equal(findAutoWhitePoint(rgba([...Array(397).fill(20), 240, 240, 240])), 240);
  assert.equal(findAutoWhitePoint(rgba([0, 0, 0])), 1);
  assert.equal(findAutoWhitePoint(rgba([255, 255])), 255);
  assert.throws(() => findAutoWhitePoint([]), /RGBA/);
  assert.throws(() => findAutoWhitePoint([1, 2, 3]), /RGBA/);
});

test('RGB and RGBA use Pillow luminance coefficients rather than average brightness', () => {
  assert.equal(rgbaLuminance([255, 0, 0, 255], 0), 76);
  assert.equal(rgbaLuminance([0, 255, 0, 0], 0), 150);
  assert.equal(rgbaLuminance([0, 0, 255, 255], 0), 29);
  assert.equal(findAutoWhitePoint([255, 0, 0, 255]), 76);
});

test('every 8-bit LUT entry matches the supplied Python rounding for every white point', () => {
  for (let white = 1; white <= 255; white++) {
    const lut = buildImageLevelsLut({ ...DEFAULT_IMAGE_LEVELS, whitePoint: white });
    for (let value = 0; value <= 255; value++) {
      assert.equal(lut[value], Math.floor(Math.min((value * 255) / white + 0.5, 255)));
    }
  }
  assert.deepEqual(Array.from(buildImageLevelsLut(DEFAULT_IMAGE_LEVELS)), Array.from({ length: 256 }, (_, v) => v));
});

test('black and white clipping, gamma and crossed level limits remain usable', () => {
  const clipped = buildImageLevelsLut({ blackPoint: 50, whitePoint: 150, gamma: 1 });
  assert.equal(clipped[0], 0);
  assert.equal(clipped[50], 0);
  assert.equal(clipped[100], 128);
  assert.equal(clipped[150], 255);
  assert.equal(clipped[255], 255);
  assert.ok(buildImageLevelsLut({ ...DEFAULT_IMAGE_LEVELS, gamma: 2 })[64] > 64);
  assert.ok(buildImageLevelsLut({ ...DEFAULT_IMAGE_LEVELS, gamma: 0.5 })[64] < 64);
  assert.deepEqual(updateImageLevels({ blackPoint: 90, whitePoint: 100, gamma: 1 }, { whitePoint: 20 }), {
    blackPoint: 19, whitePoint: 20, gamma: 1,
  });
  assert.deepEqual(updateImageLevels({ blackPoint: 90, whitePoint: 100, gamma: 1 }, { blackPoint: 200 }), {
    blackPoint: 200, whitePoint: 201, gamma: 1,
  });
});
