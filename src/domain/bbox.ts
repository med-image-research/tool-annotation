import type { BoundingBox } from '@/lib/types';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface ViewportTransform {
  scale: number;
  x: number;
  y: number;
}

export const MIN_BOX_SIZE = 0.012;
export const MIN_SCALE = 0.08;
export const MAX_SCALE = 8;

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function roundBox(b: BoundingBox): BoundingBox {
  return [
    Number(b[0].toFixed(4)),
    Number(b[1].toFixed(4)),
    Number(b[2].toFixed(4)),
    Number(b[3].toFixed(4)),
  ];
}

export function normalizeBox(raw: unknown): BoundingBox | null {
  const arr = Array.isArray(raw)
    ? raw
    : raw &&
        typeof raw === 'object' &&
        'box' in raw &&
        Array.isArray((raw as { box: unknown }).box)
      ? (raw as { box: unknown[] }).box
      : null;

  if (!arr || (arr.length !== 4 && arr.length !== 5)) return null;
  const nums = arr.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const x1 = clamp01(Math.min(nums[0], nums[2]));
  const y1 = clamp01(Math.min(nums[1], nums[3]));
  const x2 = clamp01(Math.max(nums[0], nums[2]));
  const y2 = clamp01(Math.max(nums[1], nums[3]));
  if (x2 - x1 <= 0.001 || y2 - y1 <= 0.001) return null;

  return roundBox([x1, y1, x2, y2]);
}

export function normalizeBoxScore(raw: unknown): number | null {
  let val: unknown = null;
  if (Array.isArray(raw) && raw.length >= 5) {
    val = raw[4];
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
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

export function boxesEqual(a: BoundingBox[], b: BoundingBox[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < 4; j++) {
      if (Math.abs(a[i][j] - b[i][j]) > 0.0002) return false;
    }
  }
  return true;
}

export function moveBox(initial: BoundingBox, dx: number, dy: number): BoundingBox {
  const [ix1, iy1, ix2, iy2] = initial;
  const w = ix2 - ix1;
  const h = iy2 - iy1;
  const nx1 = Math.max(0, Math.min(1 - w, ix1 + dx));
  const ny1 = Math.max(0, Math.min(1 - h, iy1 + dy));
  return roundBox([nx1, ny1, nx1 + w, ny1 + h]);
}

export function resizeBox(
  initial: BoundingBox,
  handle: ResizeHandle,
  nx: number,
  ny: number
): BoundingBox {
  let [x1, y1, x2, y2] = initial;
  if (handle.includes('w')) x1 = Math.min(nx, initial[2] - MIN_BOX_SIZE);
  if (handle.includes('e')) x2 = Math.max(nx, initial[0] + MIN_BOX_SIZE);
  if (handle.includes('n')) y1 = Math.min(ny, initial[3] - MIN_BOX_SIZE);
  if (handle.includes('s')) y2 = Math.max(ny, initial[1] + MIN_BOX_SIZE);
  return roundBox([clamp01(x1), clamp01(y1), clamp01(x2), clamp01(y2)]);
}

export function boxFromPoints(
  xA: number,
  yA: number,
  xB: number,
  yB: number
): BoundingBox {
  return roundBox([
    Math.min(xA, xB),
    Math.min(yA, yB),
    Math.max(xA, xB),
    Math.max(yA, yB),
  ]);
}

export function computeFitTransform(
  vw: number,
  vh: number,
  nw: number,
  nh: number
): ViewportTransform {
  if (vw <= 0 || vh <= 0 || nw <= 0 || nh <= 0) return { scale: 1, x: 0, y: 0 };
  const pad = 44;
  const scale = Math.min((vw - pad) / nw, (vh - pad) / nh);
  const safeScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
  return {
    scale: safeScale,
    x: (vw - nw * safeScale) / 2,
    y: (vh - nh * safeScale) / 2,
  };
}
