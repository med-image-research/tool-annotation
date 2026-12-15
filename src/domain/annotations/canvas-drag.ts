import { moveBox, resizeBox, type ResizeHandle } from './bbox';
import type { BoundingBox } from '@/lib/types/geometry';

export type DragSession =
  | {
      kind: 'pan';
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
    }
  | {
      kind: 'draw';
      findingId: string;
      startNx: number;
      startNy: number;
      currentNx: number;
      currentNy: number;
    }
  | {
      kind: 'move';
      findingId: string;
      boxIndex: number;
      startNx: number;
      startNy: number;
      initialBox: BoundingBox;
      moved: boolean;
    }
  | {
      kind: 'resize';
      findingId: string;
      boxIndex: number;
      handle: ResizeHandle;
      initialBox: BoundingBox;
      moved: boolean;
    };

export interface NormalizedPoint {
  nx: number;
  ny: number;
}

type BoxDragSession = Exclude<DragSession, { kind: 'pan' | 'draw' }>;

export function getDraggedBox(
  drag: BoxDragSession,
  point: NormalizedPoint
): BoundingBox {
  if (drag.kind === 'move') {
    return moveBox(
      drag.initialBox,
      point.nx - drag.startNx,
      point.ny - drag.startNy
    );
  }
  return resizeBox(drag.initialBox, drag.handle, point.nx, point.ny);
}
