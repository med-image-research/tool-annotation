'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isFindingRejectedByViewer } from '@/domain/findings/consensus';
import {
  getFindingOverlays,
  getInferenceOverlays,
} from '@/domain/inferences/overlay-visibility';
import { useCanvasDragSession } from '@/hooks/canvas/useCanvasDragSession';
import { useCanvasViewport } from '@/hooks/canvas/useCanvasViewport';
import { useImageLevels } from '@/hooks/canvas/useImageLevels';
import { DOCTOR_BOX_THEME } from '@/lib/canvas/themes';
import type { AuthUser } from '@/lib/types/auth';
import type { BoundingBox } from '@/lib/types/geometry';
import type { ModelInference } from '@/lib/types/inferences';
import type { ReferenceFinding } from '@/lib/types/findings';
import type {
  CanvasTool,
  SelectedAiBoxRef,
  SelectedBoxRef,
} from '@/lib/canvas/types';
import type { OverlayControls } from './ModelVisibilityControls';
import { CanvasToolbar } from '@/components/canvas/CanvasToolbar';
import { ShortcutHintBar } from '@/components/workstation/ShortcutHintBar';
import { CanvasBoxesOverlay } from './CanvasBoxesOverlay';
import { XrayImage } from './XrayImage';

interface XrayCanvasProps {
  readOnly?: boolean;
  annotationLabel?: string;
  imageId: string;
  currentUser?: AuthUser | null;
  findings: ReferenceFinding[];
  activeFindingId: string | null;
  selectedBox: SelectedBoxRef | null;
  overlays: OverlayControls;
  inferences?: ModelInference[];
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
    nextBox: BoundingBox
  ) => void;
  onAddBox: (
    findingId: string,
    newBox: BoundingBox,
    score?: number | null
  ) => void;
  onDeleteBox: (findingId: string, boxIndex: number) => void;
  onToggleShowAllBoxes: () => void;
  onToggleLabels: () => void;
  onToggleInvert: () => void;
  onBrightnessChange: (val: number) => void;
  onContrastChange: (val: number) => void;
  onResetEnhancements: () => void;
  onOpenShortcuts?: () => void;
}

export function XrayCanvas({
  readOnly = false,
  annotationLabel = 'Bác sĩ',
  imageId,
  currentUser,
  findings,
  activeFindingId,
  selectedBox,
  overlays,
  inferences,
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
  onOpenShortcuts,
}: XrayCanvasProps) {
  const { selectedModels, showDoctorBoxes } = overlays;
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const levels = useImageLevels(imageId);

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

  const handleAutoAdjust = async () => {
    if (await levels.autoAdjust()) onResetEnhancements();
  };
  const handleResetEnhancements = () => {
    levels.reset();
    onResetEnhancements();
  };

  const activeFinding =
    findings.find((f) => f.id === activeFindingId) ?? findings[0] ?? null;
  const canDrawActive = Boolean(
    !readOnly && activeFinding && activeFinding.abnormalityStatus !== 'normal'
  );
  const effectiveTool: CanvasTool = spacePressed
    ? 'pan'
    : tool === 'draw' && !canDrawActive
      ? 'select'
      : tool;

  const [selectedAiBox, setSelectedAiBox] = useState<SelectedAiBoxRef | null>(
    null
  );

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
    const stillVisible =
      showAllBoxes &&
      (inferences ?? []).some(
        (inference) =>
          inference.id === selectedAiBox.inferenceId &&
          inference.findingId === activeFinding?.id &&
          selectedModels.has(inference.modelName)
      );
    if (!stillVisible) queueMicrotask(() => setSelectedAiBox(null));
  }, [
    activeFinding?.id,
    inferences,
    selectedAiBox,
    selectedModels,
    showAllBoxes,
  ]);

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
    boxPreview,
    isPanning,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleViewportPointerCancel,
    handleStartMoveBox,
    handleStartResizeBox,
  } = useCanvasDragSession({
    readOnly,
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

  const visibleFindings = getFindingOverlays(
    findings,
    activeFinding?.id ?? null,
    showAllBoxes && showDoctorBoxes
  ).map((finding) =>
    finding.id === boxPreview?.findingId
      ? {
          ...finding,
          boxes: finding.boxes.map((box, index) =>
            index === boxPreview.boxIndex ? boxPreview.box : box
          ),
        }
      : finding
  );
  const visibleInferences = getInferenceOverlays(
    inferences,
    activeFinding?.id ?? null,
    selectedModels,
    showAllBoxes,
    activeFinding
      ? isFindingRejectedByViewer(activeFinding, currentUser)
      : false
  );
  const activeColor = DOCTOR_BOX_THEME;

  const zoomPercent =
    fitScale > 0 ? Math.round((transform.scale / fitScale) * 100) : 100;
  const displayW = naturalSize.w * transform.scale;
  const displayH = naturalSize.h * transform.scale;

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
        readOnly={readOnly}
        overlays={overlays}
        tool={effectiveTool}
        canDraw={canDrawActive}
        spacePressed={spacePressed}
        zoomPercent={zoomPercent}
        showAllBoxes={showAllBoxes}
        showLabels={showLabels}
        invertImage={invertImage}
        brightness={brightness}
        contrast={contrast}
        levels={{
          modified: levels.modified,
          autoPending: levels.autoPending,
          autoError: levels.autoError,
          autoDisabled: imageError || loadedImageId !== imageId,
          onCancelAuto: levels.cancelAuto,
          onAutoAdjust: handleAutoAdjust,
        }}
        onToolChange={onToolChange}
        onZoomIn={() => zoomAtPoint(1.25)}
        onZoomOut={() => zoomAtPoint(1 / 1.25)}
        onFit={handleFit}
        onToggleShowAllBoxes={onToggleShowAllBoxes}
        onToggleLabels={onToggleLabels}
        onToggleInvert={onToggleInvert}
        onBrightnessChange={onBrightnessChange}
        onContrastChange={onContrastChange}
        onResetEnhancements={handleResetEnhancements}
      />

      <div
        ref={containerRef}
        data-pacs-viewport="true"
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerCancel}
        onLostPointerCapture={handleViewportPointerCancel}
        onPointerLeave={() => setCursorNorm(null)}
        className={`flex-1 relative overflow-hidden pacs-viewport-bg select-none touch-none ${cursorClass}`}
      >
        {imageError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-medium text-rose-500">
              Không tải được ảnh {imageId}.jpg
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)] max-w-md">
              Thử tải lại phim hoặc chọn một ca khác.
            </p>
            <button
              type="button"
              onClick={() => setImageError(false)}
              className="mt-4 min-h-10 px-4 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-text)] text-sm"
            >
              Thử tải lại phim
            </button>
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
            <XrayImage
              imageId={imageId}
              imageRef={imgRef}
              levels={levels.value}
              brightness={brightness}
              contrast={contrast}
              invertImage={invertImage}
              onLoad={handleImageReady}
              onError={() => setImageError(true)}
            />

            {effectiveTool === 'draw' &&
              cursorNorm &&
              loadedImageId === imageId && (
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                  <div
                    style={{
                      left: `${cursorNorm.x * 100}%`,
                      borderColor: activeColor.hex,
                    }}
                    className="absolute top-0 bottom-0 border-l border-dashed opacity-45"
                  />
                  <div
                    style={{
                      top: `${cursorNorm.y * 100}%`,
                      borderColor: activeColor.hex,
                    }}
                    className="absolute left-0 right-0 border-t border-dashed opacity-45"
                  />
                </div>
              )}

            {loadedImageId === imageId && (
              <CanvasBoxesOverlay
                readOnly={readOnly}
                annotationLabel={annotationLabel}
                onSelectBox={(ref) => {
                  onSelectFinding(ref.findingId);
                  handleSelectBox(ref);
                }}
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
              className="font-mono text-[11px] font-bold shrink-0 rounded bg-[var(--accent-bg)] px-1.5 py-0.5"
              style={{ color: 'var(--accent-text)' }}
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

      <ShortcutHintBar
        readOnly={readOnly}
        onOpenShortcuts={onOpenShortcuts}
        statusText={
          readOnly
            ? 'Cuộn để phóng to. Giữ Space và kéo để di chuyển ảnh.'
            : effectiveTool === 'draw'
              ? 'Kéo chuột từ góc này đến góc đối diện để vẽ. Esc để dừng.'
              : selectedAiModelName
                ? `Gợi ý ${selectedAiModelName}. Bấm Dùng khung để chọn và chỉnh sửa.`
                : selectedBox
                  ? 'Kéo khung để di chuyển, kéo điểm viền để đổi kích thước. Delete để xóa.'
                  : 'Cuộn để phóng to. Giữ Space và kéo để di chuyển ảnh.'
        }
      />
    </section>
  );
}
