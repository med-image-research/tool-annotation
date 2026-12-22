import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ORIENTATION_FIXES,
  parseOrientationArgs,
  transformBoxXywh,
  transformBoxXyxy,
} from '../../scripts/lib/image-orientation.mjs';

test('transformBoxXyxy transforms coordinates accurately and preserves area', () => {
  const original = [0.2, 0.6, 0.4, 0.8];
  const origArea = (original[2] - original[0]) * (original[3] - original[1]);

  const ccw = transformBoxXyxy(original, 'rot90ccw');
  assert.deepEqual(ccw, [0.6, 0.6, 0.8, 0.8]);
  assert.equal(
    Number(((ccw[2] - ccw[0]) * (ccw[3] - ccw[1])).toFixed(4)),
    Number(origArea.toFixed(4))
  );
  assert.deepEqual(transformBoxXyxy(ccw, 'rot90cw'), original);

  const flipped = transformBoxXyxy(original, 'flipV');
  assert.deepEqual(flipped, [0.2, 0.2, 0.4, 0.4]);
  assert.deepEqual(transformBoxXyxy(flipped, 'flipV'), original);

  const rotated180 = transformBoxXyxy(original, 'rot180');
  assert.deepEqual(rotated180, [0.6, 0.2, 0.8, 0.4]);
  assert.deepEqual(transformBoxXyxy(rotated180, 'rot180'), original);
});

test('transformBoxXywh matches xyxy geometry and preserves metadata fields', () => {
  const input = {
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.4,
    confidence: 0.77,
    label: 'BẤT THƯỜNG',
  };
  const ccw = transformBoxXywh(input, 'rot90ccw');
  assert.equal(ccw.x, 0.2);
  assert.equal(ccw.y, 0.6);
  assert.equal(ccw.width, 0.4);
  assert.equal(ccw.height, 0.3);
  assert.equal(ccw.confidence, 0.77);
  assert.equal(ccw.label, 'BẤT THƯỜNG');

  const flipped = transformBoxXywh(input, 'flipV');
  assert.equal(flipped.x, 0.1);
  assert.equal(flipped.y, 0.4);
  assert.equal(flipped.width, 0.3);
  assert.equal(flipped.height, 0.4);
});

test('parseOrientationArgs defaults to verified 5-case plan and validates inputs', () => {
  assert.deepEqual(parseOrientationArgs([]), {
    apply: false,
    plan: DEFAULT_ORIENTATION_FIXES,
  });
  assert.deepEqual(
    parseOrientationArgs(['--apply', '--plan', 'VX-001580.jpg:flipV,VX-001378:rot90ccw']),
    {
      apply: true,
      plan: [
        { imageId: 'VX-001378', transform: 'rot90ccw' },
        { imageId: 'VX-001580', transform: 'flipV' },
      ],
    }
  );
  assert.throws(
    () => parseOrientationArgs(['--plan', 'VX-1:skew12']),
    /Invalid transform/
  );
  assert.throws(
    () => parseOrientationArgs(['--plan', 'VX-1:flipV,VX-1:rot180']),
    /Duplicate image_id/
  );
});
