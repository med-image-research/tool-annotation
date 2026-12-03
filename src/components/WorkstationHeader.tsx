'use client';

import {
  AlertCircle,
  AlertTriangle,
  Box,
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
import { isAdjudicatorUser } from '@/domain/consensus';
import { formatCount } from '@/lib/format';
import type { AuthUser, DatasetStats } from '@/lib/types';

interface WorkstationHeaderProps {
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
  const progressPct =
    stats.totalFindings > 0
      ? Math.round((stats.verifiedFindings / stats.totalFindings) * 100)
      : 0;
  const abnormalTotal = stats.abnormalFindings + stats.suspiciousFindings;

  return (
    <header className="h-12 px-3 border-b border-[var(--border-main)] bg-[var(--bg-panel)] flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleLeft}
          title={leftOpen ? 'Ẩn danh sách ca chụp' : 'Hiện danh sách ca chụp'}
          className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control)] transition-colors"
        >
          {leftOpen ? (
            <PanelLeftClose className="w-4 h-4" />
          ) : (
            <PanelLeftOpen className="w-4 h-4" />
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" />
          <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] hidden sm:inline">
            ViX-Ray
          </span>
        </div>

        {currentImageId && (
          <div className="h-8 flex items-center gap-1 bg-[var(--bg-control)] px-1 rounded-lg border border-[var(--border-main)]">
            <button
              type="button"
              onClick={onPrevCase}
              disabled={currentIndex <= 0}
              title="Ca trước ([)"
              className="h-6 w-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-xs font-semibold text-[var(--accent-text)] px-1">
              {currentImageId}
            </span>
            <span className="font-mono text-[11px] text-[var(--text-muted)] pr-1">
              {currentIndex >= 0 ? currentIndex + 1 : 1}/{formatCount(totalMatchedCases)}
            </span>
            <button
              type="button"
              onClick={onNextCase}
              disabled={currentIndex < 0 || currentIndex >= totalMatchedCases - 1}
              title="Ca tiếp theo (])"
              className="h-6 w-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="hidden lg:flex items-center justify-center gap-2 min-w-0">
        <div className="h-8 rounded-lg bg-[var(--bg-control)] border border-[var(--border-main)] flex items-center divide-x divide-[var(--border-main)] text-[11px] overflow-hidden shrink-0">
          <div
            title="Tiến độ xác nhận Reference Findings toàn bộ dataset"
            className="h-full px-2.5 flex items-center gap-2"
          >
            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
              {formatCount(stats.verifiedFindings)}/{formatCount(stats.totalFindings)}
            </span>
            <div className="w-12 h-1.5 rounded-full bg-[var(--bg-control-hover)] overflow-hidden">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-emerald-500 transition-all duration-300"
              />
            </div>
            <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
              {progressPct}%
            </span>
          </div>

          <div
            title="Tổng số Reference Finding bất thường / nghi ngờ trong dataset"
            className="h-full px-2.5 flex items-center gap-1.5"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
            <span className="text-[var(--text-secondary)]">BT</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {formatCount(abnormalTotal)}
            </span>
          </div>

          <div
            title={`Tổng BBox đã chọn/vẽ: ${formatCount(stats.totalBboxes)} · Gợi ý AI: ${formatCount(stats.aiBboxes)}`}
            className="h-full px-2.5 flex items-center gap-1.5"
          >
            <Box className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {formatCount(stats.totalBboxes)}
            </span>
            <span className="text-[var(--text-muted)]">/</span>
            <span className="text-sky-600 dark:text-sky-400 font-medium">AI</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {formatCount(stats.aiBboxes)}
            </span>
          </div>
        </div>

        {isAdjudicatorUser(currentUser) && stats.conflictCases > 0 && (
          <button
            type="button"
            onClick={onJumpConflicts}
            title="Lọc các ca có 2 bác sĩ trái quan điểm để BS 3 chốt"
            className="h-8 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-medium hover:bg-amber-500/25 transition-colors flex items-center gap-1 shrink-0"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{stats.conflictCases} trái ý kiến</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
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
              onClick={onOpenLogin}
              title="Đổi tài khoản bác sĩ"
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)]"
            >
              {isAdjudicatorUser(currentUser) ? (
                <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <UserCheck className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline max-w-[110px] truncate">
                {currentUser.displayName}
              </span>
              <span className="md:hidden font-mono">{currentUser.username}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Đăng xuất"
              className="h-6 w-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-rose-500"
            >
              <LogOut className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenLogin}
            className="h-8 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập</span>
          </button>
        )}

        <div className="h-8 flex items-center bg-[var(--bg-control)] rounded-lg border border-[var(--border-main)] divide-x divide-[var(--border-main)] overflow-hidden">
          <div className="h-full flex items-center px-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Hoàn tác chỉnh sửa BBox (Ctrl+Z)"
              className="h-6 w-7 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-30 disabled:pointer-events-none"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Làm lại (Ctrl+Y)"
              className="h-6 w-7 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-30 disabled:pointer-events-none"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <a
            href="/api/export"
            download
            title="Xuất toàn bộ dữ liệu CSV"
            className="h-full px-2.5 hover:bg-[var(--bg-control-hover)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-sky-500" />
            <span className="hidden xl:inline">CSV</span>
          </a>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
            className="h-full w-8 hover:bg-[var(--bg-control-hover)] flex items-center justify-center transition-colors"
          >
            {theme === 'light' ? (
              <Moon className="w-3.5 h-3.5 text-slate-600" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Phím tắt (?)"
            className="h-full w-8 hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleRight}
          title={rightOpen ? 'Ẩn bảng Reference Findings' : 'Hiện bảng Reference Findings'}
          className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-control)] transition-colors"
        >
          {rightOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
