'use client';

import type { ReactNode } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import {
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Keyboard,
  LogIn,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  ShieldCheck,
  Sun,
  Undo2,
  UserCheck,
} from 'lucide-react';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import { formatCount } from '@/lib/format/numbers';
import { ReviewProgress } from '@/components/workstation/ReviewProgress';
import type { AuthUser } from '@/lib/types/auth';
import type { DatasetStats } from '@/lib/types/cases';

interface WorkstationHeaderProps {
  readOnly?: boolean;
  modeTabs?: ReactNode;
  leftOpen: boolean;
  rightOpen: boolean;
  theme: 'light' | 'dark';
  currentUser: AuthUser | null;
  currentImageId: string | null;
  currentIndex: number;
  totalMatchedCases: number;
  stats: DatasetStats;
  canUndo: boolean;
  canRedo: boolean;
  saving: boolean;
  saveError: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleTheme: () => void;
  onPrevCase: () => void;
  onNextCase: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenShortcuts: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  onJumpConflicts: () => void;
}

export function WorkstationHeader({
  readOnly = false,
  modeTabs,
  leftOpen,
  rightOpen,
  theme,
  currentUser,
  currentImageId,
  currentIndex,
  totalMatchedCases,
  stats,
  canUndo,
  canRedo,
  saving,
  saveError,
  onToggleLeft,
  onToggleRight,
  onToggleTheme,
  onPrevCase,
  onNextCase,
  onUndo,
  onRedo,
  onOpenShortcuts,
  onOpenLogin,
  onLogout,
  onJumpConflicts,
}: WorkstationHeaderProps) {
  return (
    <header className="min-h-14 px-3 py-1.5 border-b border-[var(--border-main)] bg-[var(--bg-panel)] grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 shrink-0">
      <div className="flex items-center gap-2 shrink-0">
        <IconButton
          variant="ghost"
          type="button"
          onClick={onToggleLeft}
          title={leftOpen ? 'Ẩn danh sách ca chụp' : 'Hiện danh sách ca chụp'}
        >
          {leftOpen ? (
            <PanelLeftClose className="w-4 h-4" />
          ) : (
            <PanelLeftOpen className="w-4 h-4" />
          )}
        </IconButton>

        <div className="hidden items-center gap-1.5 shrink-0 xl:flex">
          <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" />
          <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] hidden sm:inline">
            ViX-Ray
          </span>
        </div>

        {modeTabs}
        {currentImageId && (
          <div className="h-8 flex items-center gap-1 bg-[var(--bg-control)] px-1 rounded-lg border border-[var(--border-main)]">
            <IconButton
              variant="ghost"
              size="sm"
              type="button"
              onClick={onPrevCase}
              disabled={currentIndex <= 0}
              title="Ca trước ([)"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </IconButton>
            <span className="font-mono text-xs font-semibold text-[var(--accent-text)] px-1">
              {currentImageId}
            </span>
            <span className="hidden xl:inline font-mono text-[11px] text-[var(--text-muted)] pr-1">
              {currentIndex >= 0 ? currentIndex + 1 : 1}/
              {formatCount(totalMatchedCases)}
            </span>
            <IconButton
              variant="ghost"
              size="sm"
              type="button"
              onClick={onNextCase}
              disabled={
                currentIndex < 0 || currentIndex >= totalMatchedCases - 1
              }
              title="Ca tiếp theo (])"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </IconButton>
          </div>
        )}
      </div>

      <ReviewProgress
        completed={stats.reviewedFindings ?? stats.verifiedFindings}
        total={stats.totalFindings}
        stats={stats}
        className="justify-self-center max-[1199px]:col-span-3 max-[1199px]:row-start-2"
      />

      <div className="col-start-3 row-start-1 flex items-center justify-self-end gap-1.5 shrink-0">
        {isAdjudicatorUser(currentUser) && stats.conflictCases > 0 && (
          <button
            type="button"
            onClick={onJumpConflicts}
            title="Mở finding trái ý kiến trong tab Duyệt đánh giá"
            className="cursor-pointer h-8 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-medium hover:bg-amber-500/25 transition-colors flex items-center gap-1 shrink-0"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{stats.conflictCases} trái ý kiến</span>
          </button>
        )}
        {saving && !saveError && (
          <span
            role="status"
            className="text-xs text-[var(--text-secondary)] hidden sm:inline"
          >
            Đang lưu…
          </span>
        )}
        {saveError && (
          <span className="h-8 px-2 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-[11px] font-medium flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" />
            Lỗi lưu
          </span>
        )}

        {currentUser ? (
          <div className="h-8 flex items-center gap-1 bg-[var(--accent-bg)] border border-[var(--accent-border)] rounded-lg pl-2.5 pr-1">
            <button
              type="button"
              disabled={saving}
              onClick={onOpenLogin}
              title="Đổi tên hoặc biệt danh"
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)]"
            >
              {isAdjudicatorUser(currentUser) ? (
                <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <UserCheck className="w-3.5 h-3.5" />
              )}
              <span className="max-w-20 2xl:max-w-[110px] truncate">
                {currentUser.displayName}
              </span>
            </button>
            <IconButton
              variant="ghost"
              size="sm"
              tone="danger"
              type="button"
              disabled={saving}
              onClick={onLogout}
              title="Đăng xuất"
            >
              <LogOut className="w-3 h-3" />
            </IconButton>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenLogin}
            className="h-8 px-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập</span>
          </button>
        )}

        <div className="h-8 flex items-center bg-[var(--bg-control)] rounded-lg border border-[var(--border-main)] divide-x divide-[var(--border-main)] overflow-hidden">
          {!readOnly && (
            <div className="h-full flex items-center px-0.5">
              <IconButton
                variant="ghost"
                size="sm"
                className="w-7"
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Hoàn tác chỉnh sửa BBox (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                variant="ghost"
                size="sm"
                className="w-7"
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="Làm lại (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </IconButton>
            </div>
          )}

          <a
            href="/api/export"
            download
            title="Xuất toàn bộ dữ liệu CSV"
            className="h-full px-2.5 hover:bg-[var(--bg-control-hover)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-sky-500" />
            <span className="hidden xl:inline">CSV</span>
          </a>

          <IconButton
            variant="ghost"
            type="button"
            onClick={onToggleTheme}
            title={
              theme === 'light'
                ? 'Chuyển sang giao diện tối'
                : 'Chuyển sang giao diện sáng'
            }
          >
            {theme === 'light' ? (
              <Moon className="w-3.5 h-3.5 text-slate-600" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            )}
          </IconButton>

          <IconButton
            variant="ghost"
            type="button"
            onClick={onOpenShortcuts}
            title="Phím tắt (?)"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </IconButton>
        </div>

        <IconButton
          variant="ghost"
          type="button"
          onClick={onToggleRight}
          title={
            rightOpen
              ? 'Ẩn bảng Reference Findings'
              : 'Hiện bảng Reference Findings'
          }
        >
          {rightOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
        </IconButton>
      </div>
    </header>
  );
}
