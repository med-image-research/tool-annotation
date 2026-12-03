'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isFindingRejectedByViewer } from '@/domain/consensus';
import { filterInferencesByModel } from '@/domain/inferences';
import { useCanvasDragSession } from '@/hooks/useCanvasDragSession';
import { useCanvasViewport } from '@/hooks/useCanvasViewport';
import { getFindingColor } from '@/lib/colors';
import { getXrayImageSrc } from '@/lib/imageUrl';
import type { AuthUser, BoundingBox, ModelInference, ReferenceFinding } from '@/lib/types';
import type { CanvasTool, SelectedAiBoxRef, SelectedBoxRef } from '@/lib/canvas-types';
import { CanvasToolbar } from './CanvasToolbar';
import { CanvasBoxesOverlay } from './canvas/CanvasBoxesOverlay';

interface XrayCanvasProps {
  imageId: string;
  currentUser?: AuthUser | null;
  findings: ReferenceFinding[];
  activeFindingId: string | null;
  selectedBox: SelectedBoxRef | null;
  hiddenInferenceIds: Set<number>;
  inferences?: ModelInference[];
  modelFilter?: string;
  tool: CanvasTool;
  showAllBoxes: boolean;
  showLabels: boolean;
  invertImage: boolean;
  brightness: number;
  contrast: number;
  onToolChange: (t: CanvasTool) => void;
  onSelectBox: (ref: SelectedBoxRef | null) => void;
  onSelectFinding: (findingId: string) => void;
  onUpdateBox: (
    findingId: string,
    boxIndex: number,
    nextBox: BoundingBox,
    commit: boolean
  ) => void;
  onAddBox: (findingId: string, newBox: BoundingBox, score?: number | null) => void;
  onDeleteBox: (findingId: string, boxIndex: number) => void;
  onToggleShowAllBoxes: () => void;
  onToggleLabels: () => void;
  onToggleInvert: () => void;
  onBrightnessChange: (val: number) => void;
  onContrastChange: (val: number) => void;
  onResetEnhancements: () => void;
}

export function XrayCanvas({
  imageId,
  currentUser,
  findings,
  activeFindingId,
  selectedBox,
  hiddenInferenceIds,
  inferences,
  modelFilter = 'both',
  tool,
  showAllBoxes,
  showLabels,
  invertImage,
  brightness,
  contrast,
  onToolChange,
  onSelectBox,
  onSelectFinding,
  onUpdateBox,
  onAddBox,
  onDeleteBox,
  onToggleShowAllBoxes,
  onToggleLabels,
  onToggleInvert,
  onBrightnessChange,
  onContrastChange,
  onResetEnhancements,
}: XrayCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const {
    naturalSize,
    loadedImageId,
    imageError,
    setImageError,
    transform,
    setTransform,
    fitScale,
    spacePressed,
    handleImageReady,
    handleFit,
    zoomAtPoint,
    eventToNorm,
  } = useCanvasViewport(imageId, containerRef, imgRef);

  const activeFinding = findings.find((f) => f.id === activeFindingId) ?? findings[0] ?? null;
  const canDrawActive = Boolean(activeFinding && activeFinding.abnormalityStatus !== 'normal');
  const effectiveTool: CanvasTool = spacePressed
    ? 'pan'
    : tool === 'draw' && !canDrawActive
      ? 'select'
      : tool;

  const [selectedAiBox, setSelectedAiBox] = useState<SelectedAiBoxRef | null>(null);

  const handleSelectBox = useCallback(
    (ref: SelectedBoxRef | null) => {
      setSelectedAiBox(null);
      onSelectBox(ref);
    },
    [onSelectBox]
  );

  const handleSelectAiBox = useCallback(
    (ref: SelectedAiBoxRef | null) => {
      setSelectedAiBox(ref);
      if (ref) onSelectBox(null);
    },
    [onSelectBox]
  );

  useEffect(() => {
    if (!selectedAiBox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedAiBox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAiBox]);

  const {
    cursorNorm,
    setCursorNorm,
    drawPreviewBox,
    isPanning,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleStartMoveBox,
    handleStartResizeBox,
  } = useCanvasDragSession({
    findings,
    activeFindingId: activeFinding?.id ?? activeFindingId,
    canDrawActive,
    effectiveTool,
    transform,
    setTransform,
    eventToNorm,
    onSelectBox: handleSelectBox,
    onSelectFinding,
    onUpdateBox,
    onAddBox,
  });

  const visibleFindings = useMemo(() => {
    if (!showAllBoxes) return [];
    return findings;
  }, [findings, showAllBoxes]);

  const isActiveRejected = activeFinding
    ? isFindingRejectedByViewer(activeFinding, currentUser)
    : false;

  const visibleInferences = useMemo(() => {
    if (!showAllBoxes || !activeFinding || isActiveRejected) return [];
    return filterInferencesByModel(inferences, modelFilter).filter(
      (inf) =>
        inf.findingId === activeFinding.id &&
        inf.predictedBoxes.length > 0 &&
        !hiddenInferenceIds.has(inf.id)
    );
  }, [
    activeFinding,
    hiddenInferenceIds,
    inferences,
    isActiveRejected,
    modelFilter,
    showAllBoxes,
  ]);

  const activeColor = activeFinding ? getFindingColor(activeFinding.rfIndex) : getFindingColor(0);

  const zoomPercent = fitScale > 0 ? Math.round((transform.scale / fitScale) * 100) : 100;
  const displayW = naturalSize.w * transform.scale;
  const displayH = naturalSize.h * transform.scale;

  const selectedBoxCoords = useMemo(() => {
    if (selectedBox) {
      return (
        findings.find((item) => item.id === selectedBox.findingId)?.boxes[
          selectedBox.boxIndex
        ] ?? null
      );
    }
    if (selectedAiBox) {
      return (
        visibleInferences.find((inf) => inf.id === selectedAiBox.inferenceId)
          ?.predictedBoxes[selectedAiBox.boxIndex]?.box ?? null
      );
    }
    return null;
  }, [findings, selectedAiBox, selectedBox, visibleInferences]);

  const selectedAiModelName = useMemo(() => {
    if (selectedBox || !selectedAiBox) return null;
    return (
      visibleInferences.find((inf) => inf.id === selectedAiBox.inferenceId)
        ?.modelName ?? null
    );
  }, [selectedAiBox, selectedBox, visibleInferences]);

  const cursorClass =
    effectiveTool === 'pan'
      ? isPanning
        ? 'cursor-grabbing'
        : 'cursor-grab'
      : effectiveTool === 'draw'
        ? 'cursor-crosshair'
        : 'cursor-default';

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--bg-viewport)] relative overflow-hidden">
      <CanvasToolbar
        tool={effectiveTool}
        canDraw={canDrawActive}
        spacePressed={spacePressed}
        zoomPercent={zoomPercent}
        showAllBoxes={showAllBoxes}
        showLabels={showLabels}
        invertImage={invertImage}
        brightness={brightness}
        contrast={contrast}
        onToolChange={onToolChange}
        onZoomIn={() => zoomAtPoint(1.25)}
        onZoomOut={() => zoomAtPoint(1 / 1.25)}
        onFit={handleFit}
        onToggleShowAllBoxes={onToggleShowAllBoxes}
        onToggleLabels={onToggleLabels}
        onToggleInvert={onToggleInvert}
        onBrightnessChange={onBrightnessChange}
        onContrastChange={onContrastChange}
        onResetEnhancements={onResetEnhancements}
      />

      <div
        ref={containerRef}
        data-pacs-viewport="true"
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerLeave={() => setCursorNorm(null)}
        className={`flex-1 relative overflow-hidden pacs-viewport-bg select-none ${cursorClass}`}
      >
        {imageError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-medium text-rose-500">
              Không tải được ảnh {imageId}.jpg
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)] max-w-md">
              Kiểm tra thư mục ảnh trong{' '}
              <code className="font-mono text-[var(--text-primary)]">LOCAL_IMAGES_DIR</code> hoặc cấu hình CDN.
            </p>
          </div>
        ) : (
          <div
            style={{
              width: displayW > 0 ? `${displayW}px` : 'auto',
              height: displayH > 0 ? `${displayH}px` : 'auto',
              transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
              transformOrigin: '0 0',
            }}
            className="absolute top-0 left-0 will-change-transform"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              key={imageId}
              src={getXrayImageSrc(imageId)}
              alt={`Ảnh X-quang ${imageId}`}
              draggable={false}
              onLoad={(e) => handleImageReady(e.currentTarget)}
              onError={() => setImageError(true)}
              style={{
                filter: `brightness(${brightness}%) contrast(${contrast}%) invert(${invertImage ? 1 : 0})`,
              }}
              className="w-full h-full block pointer-events-none select-none"
            />

            {effectiveTool === 'draw' && cursorNorm && loadedImageId === imageId && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div
                  style={{ left: `${cursorNorm.x * 100}%`, borderColor: activeColor.hex }}
                  className="absolute top-0 bottom-0 border-l border-dashed opacity-45"
                />
                <div
                  style={{ top: `${cursorNorm.y * 100}%`, borderColor: activeColor.hex }}
                  className="absolute left-0 right-0 border-t border-dashed opacity-45"
                />
              </div>
            )}

            {loadedImageId === imageId && (
              <CanvasBoxesOverlay
                visibleFindings={visibleFindings}
                activeFinding={activeFinding}
                activeColor={activeColor}
                selectedBox={selectedBox}
                selectedAiBox={selectedAiBox}
                canApplyAiBox={canDrawActive}
                effectiveTool={effectiveTool}
                showLabels={showLabels}
                drawPreviewBox={drawPreviewBox}
                visibleInferences={visibleInferences}
                onStartMoveBox={handleStartMoveBox}
                onStartResizeBox={handleStartResizeBox}
                onDeleteBox={onDeleteBox}
                onSelectAiBox={handleSelectAiBox}
                onApplyAiBox={(box, score) => {
                  if (!activeFinding) return;
                  setSelectedAiBox(null);
                  onAddBox(activeFinding.id, box, score);
                }}
              />
            )}
          </div>
        )}

        {activeFinding && (
          <div className="absolute top-3 left-3 z-10 pointer-events-none flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-panel)]/92 backdrop-blur-md border border-[var(--border-main)] shadow-md max-w-[55%]">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: activeColor.hex }}
            />
            <span
              className="font-mono text-[11px] font-bold shrink-0"
              style={{ color: activeColor.badgeText }}
            >
              {activeFinding.rfLabel}
            </span>
            <span className="text-xs text-[var(--text-primary)] truncate">
              {activeFinding.findingText}
            </span>
            {effectiveTool === 'draw' && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                Kéo chuột để vẽ
              </span>
            )}
          </div>
        )}

        {loadedImageId !== imageId && !imageError && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="px-3.5 py-2 rounded-lg bg-[var(--bg-panel)]/95 border border-[var(--border-main)] text-xs text-[var(--text-primary)] font-mono shadow-sm">
              Đang tải phim {imageId}...
            </div>
          </div>
        )}
      </div>

      <div className="h-8 px-3 border-t border-[var(--border-main)] bg-[var(--bg-subpanel)] flex items-center gap-3 text-[11px] text-[var(--text-secondary)] shrink-0 overflow-hidden">
        <div className="flex items-center gap-3 font-mono min-w-0 whitespace-nowrap">
          <span className="shrink-0">
            {naturalSize.w > 0 ? `${naturalSize.w}×${naturalSize.h}px` : '—'}
          </span>
          {cursorNorm && (
            <span className="shrink-0">
              xy: ({cursorNorm.x.toFixed(3)}, {cursorNorm.y.toFixed(3)})
            </span>
          )}
          {selectedBoxCoords && (
            <span className="text-[var(--accent-text)] truncate">
              {selectedAiModelName ? `box (${selectedAiModelName})` : 'box'}: [
              {selectedBoxCoords.map((n) => n.toFixed(3)).join(', ')}]
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
