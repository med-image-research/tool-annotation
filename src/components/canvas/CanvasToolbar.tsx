'use client';

import { IconButton } from '@/components/ui/IconButton';
import {
  Eye,
  EyeOff,
  Hand,
  Maximize2,
  MousePointer,
  SquarePlus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ModelVisibilityControls } from './ModelVisibilityControls';
import type { CanvasTool } from '@/lib/canvas/types';
import { ImageAdjustments } from './ImageAdjustments';
import { useToolbarNavigation } from '@/hooks/ui/useToolbarNavigation';

interface CanvasToolbarProps {
  readOnly?: boolean;
  models: string[];
  selectedModels: ReadonlySet<string>;
  onToggleModel: (model: string) => void;
  tool: CanvasTool;
  canDraw: boolean;
  spacePressed: boolean;
  zoomPercent: number;
  showAllBoxes: boolean;
  showLabels: boolean;
  invertImage: boolean;
  brightness: number;
  contrast: number;
  onToolChange: (t: CanvasTool) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onToggleShowAllBoxes: () => void;
  onToggleLabels: () => void;
  onToggleInvert: () => void;
  onBrightnessChange: (val: number) => void;
  onContrastChange: (val: number) => void;
  onResetEnhancements: () => void;
}

export function CanvasToolbar({
  readOnly = false,
  models,
  selectedModels,
  onToggleModel,
  tool,
  canDraw,
  spacePressed,
  zoomPercent,
  showAllBoxes,
  showLabels,
  invertImage,
  brightness,
  contrast,
  onToolChange,
  onZoomIn,
  onZoomOut,
  onFit,
  onToggleShowAllBoxes,
  onToggleLabels,
  onToggleInvert,
  onBrightnessChange,
  onContrastChange,
  onResetEnhancements,
}: CanvasToolbarProps) {
  const toolbarRef = useToolbarNavigation();

  return (
    <div className="border-b border-[var(--border-main)] bg-[var(--bg-panel)] z-30 shrink-0">
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Công cụ ảnh"
        {...{ focusgroup: 'toolbar wrap' }}
        className="px-2 py-1 flex items-center gap-1.5"
      >
        <div className="flex items-center gap-0.5 bg-[var(--bg-control)] p-0.5 rounded-lg border border-[var(--border-main)]">
          <button
            type="button"
            aria-pressed={tool === 'select'}
            onClick={() => onToolChange('select')}
            aria-label={readOnly ? 'Chọn khung' : 'Chọn và chỉnh sửa khung'}
            title={
              readOnly
                ? 'Chọn khung (Phím V)'
                : 'Chọn & Chỉnh sửa BBox (Phím V)'
            }
            className={`min-h-7 px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition-colors border ${
              tool === 'select'
                ? 'bg-[var(--accent-bg)] text-[var(--accent-text)] border-[var(--accent-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-transparent'
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" />
            <span>Chọn</span>
            <kbd className="text-[10px] font-mono opacity-60">V</kbd>
          </button>

          <button
            type="button"
            aria-label="Kéo ảnh"
            aria-pressed={tool === 'pan' || spacePressed}
            onClick={() => onToolChange('pan')}
            title="Kéo di chuyển ảnh (Phím H hoặc giữ Space)"
            className={`min-h-7 px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition-colors border ${
              tool === 'pan' || spacePressed
                ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] border-[var(--border-strong)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-transparent'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span className="hidden min-[1500px]:inline">Kéo</span>
            <kbd className="text-[10px] font-mono opacity-60">H</kbd>
          </button>
        </div>

        <div className="flex items-center gap-0.5 bg-[var(--bg-control)] px-1 py-0.5 rounded-lg border border-[var(--border-main)]">
          <IconButton
            variant="ghost"
            size="sm"
            className="min-h-7 min-w-8"
            type="button"
            onClick={onZoomOut}
            title="Thu nhỏ"
            aria-label="Thu nhỏ"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </IconButton>
          <span className="font-mono text-xs text-[var(--text-primary)] w-11 text-center select-none">
            {zoomPercent}%
          </span>
          <IconButton
            variant="ghost"
            size="sm"
            className="min-h-7 min-w-8"
            type="button"
            onClick={onZoomIn}
            title="Phóng to"
            aria-label="Phóng to"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </IconButton>
          <div className="w-px h-4 bg-[var(--border-strong)] mx-0.5" />
          <button
            type="button"
            onClick={onFit}
            aria-label="Vừa ảnh"
            title="Vừa khung hình (Phím 0 hoặc R)"
            className="min-h-7 min-w-7 px-1.5 py-0.5 rounded text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] flex items-center justify-center gap-1"
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden min-[1500px]:inline">Vừa ảnh</span>
          </button>
        </div>

        <div className="ml-auto flex items-center gap-1 relative">
          <button
            type="button"
            aria-pressed={!showAllBoxes}
            aria-label="Ẩn khung trên ảnh"
            onClick={onToggleShowAllBoxes}
            title="Ẩn/Hiện toàn bộ BBox để quan sát phim gốc"
            className={`min-h-7 px-2 py-1 rounded-md text-xs font-medium border flex items-center gap-1 transition-colors ${
              showAllBoxes
                ? 'bg-[var(--bg-control)] border-[var(--border-main)] text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
                : 'bg-amber-500/18 border-amber-500/45 text-amber-700 dark:text-amber-300'
            }`}
          >
            {showAllBoxes ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>{showAllBoxes ? 'Ẩn khung' : 'Hiện khung'}</span>
          </button>

          <ImageAdjustments
            showLabels={showLabels}
            invertImage={invertImage}
            brightness={brightness}
            contrast={contrast}
            onToggleLabels={onToggleLabels}
            onToggleInvert={onToggleInvert}
            onBrightnessChange={onBrightnessChange}
            onContrastChange={onContrastChange}
            onReset={onResetEnhancements}
          />
        </div>
        {!readOnly && (
          <button
            type="button"
            disabled={!canDraw}
            aria-label="Vẽ khung"
            aria-pressed={tool === 'draw'}
            onClick={() => onToolChange(tool === 'draw' ? 'select' : 'draw')}
            title={
              canDraw
                ? 'Vẽ BBox mới cho Finding đang chọn (Phím B)'
                : 'Finding Bình thường không cần vẽ BBox, đổi nhãn sang Bất thường để vẽ'
            }
            className={`h-9 px-3 shrink-0 whitespace-nowrap rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors border disabled:opacity-35 disabled:cursor-not-allowed ${
              tool === 'draw' && canDraw
                ? 'bg-amber-500 text-slate-950 border-amber-400 ring-2 ring-amber-300/40'
                : 'bg-sky-700 text-white border-sky-600 hover:bg-sky-800'
            }`}
          >
            <SquarePlus className="w-4 h-4" />
            <span>{tool === 'draw' ? 'Dừng vẽ' : 'Vẽ khung'}</span>
            <kbd className="text-[10px] font-mono opacity-60">B</kbd>
          </button>
        )}
      </div>
      <div className="px-2 py-0.5 border-t border-[var(--border-main)]">
        <ModelVisibilityControls
          models={models}
          selectedModels={selectedModels}
          onToggleModel={onToggleModel}
        />
      </div>
    </div>
  );
}
