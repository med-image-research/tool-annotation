'use client';

import type { PointerEvent as ReactPointerEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { boxesEqual, type ResizeHandle } from '@/domain/bbox';
import { getFindingColor, type FindingColor } from '@/lib/colors';
import type { BoundingBox, ReferenceFinding } from '@/lib/types';
import type { CanvasTool, SelectedBoxRef } from '../XrayCanvas';

const RESIZE_HANDLES: { id: ResizeHandle; className: string; cursor: string }[] = [
  { id: 'nw', className: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
  { id: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { id: 'ne', className: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
  { id: 'e', className: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'ew-resize' },
  { id: 'se', className: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
  { id: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { id: 'sw', className: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
  { id: 'w', className: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'ew-resize' },
];

interface CanvasBoxesOverlayProps {
  visibleFindings: ReferenceFinding[];
  activeFinding: ReferenceFinding | null;
  activeColor: FindingColor;
  selectedBox: SelectedBoxRef | null;
  effectiveTool: CanvasTool;
  showAllBoxes: boolean;
  showLabels: boolean;
  showGhostOriginal: boolean;
  drawPreviewBox: BoundingBox | null;
  onStartMoveBox: (
    e: ReactPointerEvent<HTMLDivElement>,
    findingId: string,
    boxIndex: number,
    box: BoundingBox
  ) => void;
  onStartResizeBox: (
    e: ReactPointerEvent<HTMLDivElement>,
    findingId: string,
    boxIndex: number,
    handle: ResizeHandle,
    box: BoundingBox
  ) => void;
  onDeleteBox: (findingId: string, boxIndex: number) => void;
}

export function CanvasBoxesOverlay({
  visibleFindings,
  activeFinding,
  activeColor,
  selectedBox,
  effectiveTool,
  showAllBoxes,
  showLabels,
  showGhostOriginal,
  drawPreviewBox,
  onStartMoveBox,
  onStartResizeBox,
  onDeleteBox,
}: CanvasBoxesOverlayProps) {
  return (
    <>
      {showAllBoxes &&
        showGhostOriginal &&
        visibleFindings.map((f) => {
          if (boxesEqual(f.boxes, f.originalBoxes)) return null;
          const color = getFindingColor(f.rfIndex);
          return f.originalBoxes.map((b, bIdx) => (
            <div
              key={`ghost-${f.id}-${bIdx}`}
              style={{
                left: `${b[0] * 100}%`,
                top: `${b[1] * 100}%`,
                width: `${(b[2] - b[0]) * 100}%`,
                height: `${(b[3] - b[1]) * 100}%`,
                borderColor: color.hex,
              }}
              className="absolute border border-dashed opacity-45 pointer-events-none"
            />
          ));
        })}

      {visibleFindings.map((f) => {
        const color = getFindingColor(f.rfIndex);
        const isActiveFinding = f.id === activeFinding?.id;

        return f.boxes.map((b, bIdx) => {
          const isSelected =
            selectedBox?.findingId === f.id && selectedBox?.boxIndex === bIdx;
          const nearTop = b[1] < 0.055;
          const score = f.boxScores?.[bIdx];
          const scoreSuffix =
            score !== null && score !== undefined
              ? ` · ${Math.round(score * 100)}%`
              : '';
          const baseLabel =
            f.boxes.length > 1 ? `${f.rfLabel} · ${bIdx + 1}` : f.rfLabel;
          const labelText = `${baseLabel}${scoreSuffix}`;

          return (
            <div
              key={`${f.id}-box-${bIdx}`}
              onPointerDown={(e) => onStartMoveBox(e, f.id, bIdx, b)}
              style={{
                left: `${b[0] * 100}%`,
                top: `${b[1] * 100}%`,
                width: `${(b[2] - b[0]) * 100}%`,
                height: `${(b[3] - b[1]) * 100}%`,
                borderColor: color.hex,
                backgroundColor: isSelected
                  ? color.fillStrong
                  : isActiveFinding
                    ? color.fill
                    : 'transparent',
                boxShadow: isSelected
                  ? '0 0 0 1px #ffffff, 0 0 16px rgba(0,0,0,0.65)'
                  : undefined,
              }}
              className={`absolute border-2 transition-colors ${
                effectiveTool === 'select'
                  ? 'cursor-move pointer-events-auto'
                  : 'pointer-events-none'
              } ${isSelected ? 'z-20' : isActiveFinding ? 'z-10' : 'z-0'}`}
            >
              {(showLabels || isSelected) && (
                <div
                  style={{ backgroundColor: color.hex, color: '#ffffff' }}
                  className={`absolute ${
                    nearTop ? 'top-1 left-1' : '-top-[22px] left-0'
                  } px-1.5 py-0.5 rounded text-[10px] font-mono font-bold leading-none flex items-center gap-1 whitespace-nowrap shadow-md`}
                >
                  <span>{labelText}</span>
                  {f.verificationStatus === 'verified' && <span>✓</span>}
                  {isSelected && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteBox(f.id, bIdx);
                      }}
                      title="Xóa BBox này (Delete)"
                      className="ml-0.5 p-0.5 rounded hover:bg-black/20"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              )}

              {isSelected &&
                effectiveTool === 'select' &&
                RESIZE_HANDLES.map((h) => (
                  <div
                    key={h.id}
                    onPointerDown={(e) => onStartResizeBox(e, f.id, bIdx, h.id, b)}
                    style={{ cursor: h.cursor, borderColor: color.hex }}
                    className={`absolute ${h.className} w-2.5 h-2.5 rounded-[2px] bg-white border-2 shadow`}
                  />
                ))}
            </div>
          );
        });
      })}

      {drawPreviewBox && (
        <div
          style={{
            left: `${drawPreviewBox[0] * 100}%`,
            top: `${drawPreviewBox[1] * 100}%`,
            width: `${(drawPreviewBox[2] - drawPreviewBox[0]) * 100}%`,
            height: `${(drawPreviewBox[3] - drawPreviewBox[1]) * 100}%`,
            borderColor: activeColor.hex,
            backgroundColor: activeColor.fillStrong,
          }}
          className="absolute border-2 border-dashed pointer-events-none z-30"
        >
          <div
            style={{ backgroundColor: activeColor.hex, color: '#ffffff' }}
            className="absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold whitespace-nowrap"
          >
            {activeFinding?.rfLabel} ·{' '}
            {Math.round((drawPreviewBox[2] - drawPreviewBox[0]) * 100)}% ×{' '}
            {Math.round((drawPreviewBox[3] - drawPreviewBox[1]) * 100)}%
          </div>
        </div>
      )}
    </>
  );
}
