// @ts-check

/** @param {number} v */
export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/**
 * @param {import('../lib/types/geometry').BoundingBox} b
 * @returns {import('../lib/types/geometry').BoundingBox}
 */
export function roundBox(b) {
  return [
    Number(b[0].toFixed(4)),
    Number(b[1].toFixed(4)),
    Number(b[2].toFixed(4)),
    Number(b[3].toFixed(4)),
  ];
}

/**
 * @param {unknown} raw
 * @returns {import('../lib/types/geometry').BoundingBox | null}
 */
export function normalizeBox(raw) {
  /** @type {unknown[] | null} */
  let coords = null;
  if (Array.isArray(raw)) {
    coords = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = /** @type {Record<string, unknown>} */ (raw);
    if (Array.isArray(obj.box)) {
      coords = obj.box;
    } else if (
      obj.x !== undefined &&
      obj.y !== undefined &&
      obj.width !== undefined &&
      obj.height !== undefined
    ) {
      const x = Number(obj.x);
      const y = Number(obj.y);
      const w = Number(obj.width);
      const h = Number(obj.height);
      if (
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        Number.isFinite(w) &&
        Number.isFinite(h)
      ) {
        coords = [x, y, x + w, y + h];
      }
    }
  }

  if (!coords || (coords.length !== 4 && coords.length !== 5)) return null;
  const nums = coords.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const x1 = clamp01(Math.min(nums[0], nums[2]));
  const y1 = clamp01(Math.min(nums[1], nums[3]));
  const x2 = clamp01(Math.max(nums[0], nums[2]));
  const y2 = clamp01(Math.max(nums[1], nums[3]));
  if (x2 - x1 <= 0.001 || y2 - y1 <= 0.001) return null;

  return roundBox([x1, y1, x2, y2]);
}

/** @param {unknown} raw */
export function normalizeBoxScore(raw) {
  /** @type {unknown} */
  let val = null;
  if (Array.isArray(raw) && raw.length >= 5) {
    val = raw[4];
  } else if (raw && typeof raw === 'object') {
    const obj = /** @type {Record<string, unknown>} */ (raw);
    val = obj.confidence ?? obj.score ?? obj.prob ?? null;
  } else if (typeof raw === 'number') {
    val = raw;
  }
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const scaled = n > 1 && n <= 100 ? n / 100 : n;
  return clamp01(Number(scaled.toFixed(4)));
}
