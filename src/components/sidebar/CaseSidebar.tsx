'use client';

import { useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import { formatCount } from '@/lib/format/numbers';
import type { AuthUser } from '@/lib/types/auth';
import type { CaseFilter, CaseSummary, DatasetStats } from '@/lib/types/cases';
import { CaseListItem } from './CaseListItem';

interface CaseSidebarProps {
  width: number;
  currentUser: AuthUser | null;
  cases: CaseSummary[];
  totalMatched: number;
  page: number;
  limit: number;
  stats: DatasetStats;
  selectedImageId: string | null;
  filter: CaseFilter;
  modelFilter?: string;
  searchQuery: string;
  loadingList: boolean;
  listError: boolean;
  onRetryList: () => void;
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
  currentUser,
  cases,
  totalMatched,
  page,
  limit,
  stats,
  selectedImageId,
  filter,
  modelFilter = 'both',
  searchQuery,
  loadingList,
  listError,
  onRetryList,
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

  return (
    <aside
      aria-label="Danh sách ca chụp"
      style={{ width }}
      className="shrink-0 border-r border-[var(--border-main)] bg-[var(--bg-panel)] flex flex-col min-h-0"
    >
      <div className="p-3 border-b border-[var(--border-main)] space-y-2">
        <search className="relative block">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Tìm mã ca hoặc tổn thương"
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
        </search>

        <div className="flex flex-wrap gap-1">
          {FILTER_TABS.filter(
            (tab) => tab.id !== 'conflict' || isAdjudicatorUser(currentUser)
          ).map((tab) => {
            const active = filter === tab.id;
            const isConflictTab =
              tab.id === 'conflict' && stats.conflictCases > 0;
            return (
              <button
                key={tab.id}
                type="button"
                title={tab.title}
                aria-pressed={active}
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

      {listError && (
        <div
          role="alert"
          className="mx-3 mt-3 rounded-lg border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-[var(--text-primary)]"
        >
          <p>Không tải được danh sách ca.</p>
          <button
            type="button"
            onClick={onRetryList}
            className="mt-1 min-h-8 font-medium underline"
          >
            Thử lại
          </button>
        </div>
      )}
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
          <div className="py-12 px-4 text-center space-y-2.5">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {filter === 'conflict'
                ? 'Hiện chưa có ca nào bị trái quan điểm giữa Bác sĩ 1 và Bác sĩ 2.'
                : 'Không có ca chụp nào khớp bộ lọc.'}
            </p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => onFilterChange('all')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-bg)] text-[var(--accent-text)] border border-[var(--accent-border)]"
              >
                Xem tất cả ca
              </button>
            )}
          </div>
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const c = cases[virtualRow.index];
              if (!c) return null;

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
                  <CaseListItem
                    caseItem={c}
                    active={c.imageId === selectedImageId}
                    isAdjudicator={isAdjudicatorUser(currentUser)}
                    modelFilter={modelFilter}
                    onSelect={onSelectCase}
                  />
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
