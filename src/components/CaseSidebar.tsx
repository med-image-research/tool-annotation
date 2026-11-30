'use client';

import { useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  PencilRuler,
  Search,
  X,
} from 'lucide-react';
import { formatCount } from '@/lib/format';
import type { CaseFilter, CaseSummary, DatasetStats } from '@/lib/types';

interface CaseSidebarProps {
  width: number;
  cases: CaseSummary[];
  totalMatched: number;
  page: number;
  limit: number;
  stats: DatasetStats;
  selectedImageId: string | null;
  filter: CaseFilter;
  searchQuery: string;
  loadingList: boolean;
  onFilterChange: (f: CaseFilter) => void;
  onSearchChange: (q: string) => void;
  onPageChange: (page: number) => void;
  onSelectCase: (imageId: string) => void;
}

const FILTER_TABS: { id: CaseFilter; label: string; title?: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ duyệt' },
  { id: 'abnormal', label: 'Bất thường' },
  { id: 'has_boxes', label: 'Có BBox' },
  {
    id: 'manual',
    label: 'Vẽ tay',
    title: 'Các ca có Reference Finding chưa có BBox',
  },
  { id: 'conflict', label: 'Trái ý kiến' },
  { id: 'verified', label: 'Hoàn tất' },
];

export function CaseSidebar({
  width,
  cases,
  totalMatched,
  page,
  limit,
  stats,
  selectedImageId,
  filter,
  searchQuery,
  loadingList,
  onFilterChange,
  onSearchChange,
  onPageChange,
  onSelectCase,
}: CaseSidebarProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const totalPages = Math.max(1, Math.ceil(totalMatched / limit));

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: cases.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 86,
    overscan: 8,
  });

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [page, filter]);

  useEffect(() => {
    if (!selectedImageId) return;
    const idx = cases.findIndex((c) => c.imageId === selectedImageId);
    if (idx >= 0) {
      virtualizer.scrollToIndex(idx, { align: 'auto' });
    }
  }, [cases, selectedImageId, virtualizer]);

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <aside
      style={{ width }}
      className="shrink-0 border-r border-[var(--border-main)] bg-[var(--bg-panel)] flex flex-col min-h-0"
    >
      <div className="p-3 border-b border-[var(--border-main)] space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm mã VX hoặc tổn thương..."
            className="w-full h-8 pl-8 pr-7 rounded-md bg-[var(--bg-control)] border border-[var(--border-main)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-500/60 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Xóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            const isConflictTab = tab.id === 'conflict' && stats.conflictCases > 0;
            return (
              <button
                key={tab.id}
                type="button"
                title={tab.title}
                onClick={() => onFilterChange(tab.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors flex items-center gap-1 border ${
                  active
                    ? 'bg-[var(--accent-bg)] text-[var(--accent-text)] border-[var(--accent-border)]'
                    : isConflictTab
                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                      : 'bg-[var(--bg-control)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] pt-0.5">
          <span>Danh sách ca chụp</span>
          <span className="font-mono">{formatCount(totalMatched)} ca</span>
        </div>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto p-2 relative">
        {loadingList && (
          <div className="sticky top-1 z-10 flex justify-center pointer-events-none">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow text-[11px] text-[var(--text-secondary)]">
              <Loader2 className="w-3 h-3 animate-spin" />
              Đang tải...
            </span>
          </div>
        )}

        {cases.length === 0 && !loadingList ? (
          <div className="py-12 px-4 text-center text-xs text-[var(--text-muted)]">
            Không có ca chụp nào khớp bộ lọc.
          </div>
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualItems.map((virtualRow) => {
              const c = cases[virtualRow.index];
              if (!c) return null;

              const active = c.imageId === selectedImageId;
              const isVerified =
                c.consensusStatus === 'agreed' ||
                c.consensusStatus === 'resolved' ||
                (c.totalFindings > 0 && c.verifiedFindings === c.totalFindings);
              const isConflict = c.consensusStatus === 'conflict';
              const abnormalTotal = c.abnormalFindings + c.suspiciousFindings;

              return (
                <div
                  key={c.imageId}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className="pb-1"
                >
                  <button
                    type="button"
                    onClick={() => onSelectCase(c.imageId)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors group ${
                      active
                        ? 'bg-[var(--bg-card-active)] border-[var(--accent-border)] shadow-[inset_2px_0_0_0_#0ea5e9]'
                        : isConflict
                          ? 'bg-amber-500/5 border-amber-500/30 hover:bg-amber-500/10'
                          : 'bg-transparent border-transparent hover:bg-[var(--bg-control)] hover:border-[var(--border-main)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-xs font-semibold tracking-tight ${
                          active ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {c.imageId}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {c.verifiedFindings}/{c.totalFindings}
                        </span>
                        {isConflict ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        ) : isVerified ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : c.manualFindings > 0 ? (
                          <PencilRuler className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                        )}
                      </div>
                    </div>

                    <p className="mt-1 text-[11px] text-[var(--text-secondary)] truncate">
                      {c.previewText || 'Chưa có mô tả'}
                    </p>

                    <div className="mt-1.5 flex items-center flex-wrap gap-1">
                      {abnormalTotal > 0 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                          {abnormalTotal} bất thường
                        </span>
                      )}
                      {c.normalFindings > 0 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          {c.normalFindings} bình thường
                        </span>
                      )}
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-mono bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-main)]">
                        <Box className="w-2.5 h-2.5 text-sky-500" />
                        {c.totalBboxes}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-2.5 py-2 border-t border-[var(--border-main)] bg-[var(--bg-subpanel)] flex items-center justify-between gap-2 text-[11px]">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1 || loadingList}
          className="px-2 py-1 rounded bg-[var(--bg-control)] border border-[var(--border-main)] text-[var(--text-primary)] disabled:opacity-35 flex items-center gap-0.5"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>
        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
          Trang {page}/{totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages || loadingList}
          className="px-2 py-1 rounded bg-[var(--bg-control)] border border-[var(--border-main)] text-[var(--text-primary)] disabled:opacity-35 flex items-center gap-0.5"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
}
