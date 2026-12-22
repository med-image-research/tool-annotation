/**
 * Verified anatomical orientation fixes for ViX-Ray dataset:
 * - VX-001378, VX-004462: head on right, heart apex on bottom -> 90 deg CCW
 * - VX-001580, VX-004269, VX-004818: head on bottom, heart apex on viewer right -> Flip Vertical
 */
export const DEFAULT_ORIENTATION_FIXES = [
  { imageId: 'VX-001378', transform: 'rot90ccw' },
  { imageId: 'VX-001580', transform: 'flipV' },
  { imageId: 'VX-004269', transform: 'flipV' },
  { imageId: 'VX-004462', transform: 'rot90ccw' },
  { imageId: 'VX-004818', transform: 'flipV' },
];

export const TRANSFORM_TO_ROTATE_FLIP = {
  rot90ccw: 'Rotate270FlipNone',
  rot90cw: 'Rotate90FlipNone',
  flipV: 'RotateNoneFlipY',
  rot180: 'Rotate180FlipNone',
};

const VALID_TRANSFORMS = new Set(Object.keys(TRANSFORM_TO_ROTATE_FLIP));
const IMAGE_ID_RE = /^[A-Za-z0-9_-]+$/;
const USAGE =
  'Usage: node scripts/fix-image-orientation.mjs [--apply] [--plan VX-001378:rot90ccw,VX-001580:flipV]';

function clampUnit(value) {
  return Math.min(1, Math.max(0, Number(value)));
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(clampUnit(value) * factor) / factor;
}

export function transformBoxXyxy(box, transform, decimals = 4) {
  const [x1, y1, x2, y2] = box;
  if (transform === 'rot90ccw') {
    return [
      roundTo(y1, decimals),
      roundTo(1 - x2, decimals),
      roundTo(y2, decimals),
      roundTo(1 - x1, decimals),
    ];
  }
  if (transform === 'rot90cw') {
    return [
      roundTo(1 - y2, decimals),
      roundTo(x1, decimals),
      roundTo(1 - y1, decimals),
      roundTo(x2, decimals),
    ];
  }
  if (transform === 'flipV') {
    return [
      roundTo(x1, decimals),
      roundTo(1 - y2, decimals),
      roundTo(x2, decimals),
      roundTo(1 - y1, decimals),
    ];
  }
  if (transform === 'rot180') {
    return [
      roundTo(1 - x2, decimals),
      roundTo(1 - y2, decimals),
      roundTo(1 - x1, decimals),
      roundTo(1 - y1, decimals),
    ];
  }
  throw new Error(`Unsupported transform "${transform}".`);
}

export function transformBoxXywh(item, transform) {
  const [nx1, ny1, nx2, ny2] = transformBoxXyxy(
    [item.x, item.y, item.x + item.width, item.y + item.height],
    transform,
    10
  );
  return {
    ...item,
    x: nx1,
    y: ny1,
    width: roundTo(nx2 - nx1, 10),
    height: roundTo(ny2 - ny1, 10),
  };
}

function parsePlanString(raw) {
  const entries = [];
  const seen = new Set();
  for (const part of String(raw || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [rawId, rawTransform] = trimmed.split(':').map((s) => s.trim());
    const imageId = (rawId || '').replace(/\.jpg$/i, '');
    if (!IMAGE_ID_RE.test(imageId)) {
      throw new Error(`Invalid image_id "${rawId}". ${USAGE}`);
    }
    if (!VALID_TRANSFORMS.has(rawTransform)) {
      throw new Error(
        `Invalid transform "${rawTransform}" for ${imageId}. Allowed: ${[...VALID_TRANSFORMS].join(', ')}.`
      );
    }
    if (seen.has(imageId)) {
      throw new Error(`Duplicate image_id "${imageId}" in --plan.`);
    }
    seen.add(imageId);
    entries.push({ imageId, transform: rawTransform });
  }
  if (entries.length === 0) {
    throw new Error(`Empty --plan value. ${USAGE}`);
  }
  return entries.sort((a, b) => a.imageId.localeCompare(b.imageId));
}

export function parseOrientationArgs(argv) {
  let apply = false;
  let plan = [...DEFAULT_ORIENTATION_FIXES];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--apply') {
      apply = true;
    } else if (arg === '--plan') {
      const value = argv[++i];
      if (!value) throw new Error(`Missing value after --plan. ${USAGE}`);
      plan = parsePlanString(value);
    } else if (arg.startsWith('--plan=')) {
      plan = parsePlanString(arg.slice('--plan='.length));
    } else {
      throw new Error(`Unknown argument: ${arg}. ${USAGE}`);
    }
  }

  return { apply, plan };
}
