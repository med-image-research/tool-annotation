'use client';

import { useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronLeft, ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import { isAdjudicatorUser } from '@/domain/findings/consensus';
import { formatCount } from '@/lib/format/numbers';
import type { AuthUser } from '@/lib/types/auth';
import type { CaseFilter, CaseSummary } from '@/lib/types/cases';
import { CaseListItem } from './CaseListItem';
import { TextField } from '@/components/ui/TextField';
import { IconButton } from '@/components/ui/IconButton';
import { FilterBadge } from '@/components/ui/FilterBadge';

const PROGRESS_FILTERS: { id: CaseFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'unstarted', label: 'Chưa làm' },
  { id: 'in_progress', label: 'Đang làm' },
  { id: 'verified', label: 'Hoàn tất' },
];

const REVIEW_FILTERS: { id: CaseFilter; label: string }[] = [
  { id: 'reviewable', label: 'Cần duyệt' },
  { id: 'conflict', label: 'Trái ý kiến' },
  { id: 'adjudicated', label: 'Đã duyệt' },
  { id: 'all', label: 'Tất cả' },
];

function getEmptyStateMessage(filter: CaseFilter, searchQuery: string): string {
  if (searchQuery.trim()) return 'Không có ca chụp nào khớp từ khóa tìm kiếm.';
  if (filter === 'conflict') {
    return 'Chưa có ca nào có ý kiến khác nhau giữa các bác sĩ.';
  }
  return 'Không có ca chụp nào khớp bộ lọc.';
}

interface CaseSidebarProps {
  reviewQueue?: boolean;
  width: number;
  currentUser: AuthUser | null;
  cases: CaseSummary[];
  totalMatched: number;
  page: number;
  limit: number;
  selectedImageId: string | null;
  filter: CaseFilter;
  searchQuery: string;
  loadingList: boolean;
  listError: boolean;
  onRetryList: () => void;
  onFilterChange: (f: CaseFilter) => void;
  onSearchChange: (q: string) => void;
  onPageChange: (page: number) => void;
  onSelectCase: (imageId: string) => void;
}

export function CaseSidebar({
  reviewQueue = false,
  width,
  currentUser,
  cases,
  totalMatched,
  page,
  limit,
  selectedImageId,
  filter,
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
  const searchInputRef = useRef<HTMLInputElement>(null);
  const totalPages = Math.max(1, Math.ceil(totalMatched / limit));
  const selectedIndex = cases.findIndex((c) => c.imageId === selectedImageId);

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: cases.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 108,
    overscan: 8,
  });

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [page, filter, searchQuery]);

  useEffect(() => {
    if (selectedIndex >= 0) {
      virtualizer.scrollToIndex(selectedIndex, { align: 'auto' });
    }
  }, [selectedIndex, selectedImageId, virtualizer]);

  return (
    <aside
      aria-label="Danh sách ca chụp"
      style={{ width }}
      className="shrink-0 border-r border-[var(--border-main)] bg-[var(--bg-panel)] flex flex-col min-h-0"
    >
      <search className="shrink-0 p-2 border-b border-[var(--border-main)] space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="size-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <TextField
              ref={searchInputRef}
              density="compact"
              type="search"
              name="q"
              aria-label="Tìm mã ca hoặc tổn thương"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  onSearchChange('');
                }
              }}
              placeholder="Tìm mã VX hoặc tổn thương..."
              className="pl-8 pr-8"
            />
            {searchQuery && (
              <IconButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  onSearchChange('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Xóa tìm kiếm"
                className="absolute right-0.5 top-1/2 -translate-y-1/2"
              >
                <X aria-hidden="true" className="size-3.5" />
              </IconButton>
            )}
          </div>
          <IconButton
            variant="ghost"
            onClick={onRetryList}
            disabled={loadingList}
            aria-label="Cập nhật danh sách từ dữ liệu đã lưu"
            title="Cập nhật danh sách"
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-3.5 ${loadingList ? 'animate-spin' : ''}`}
            />
          </IconButton>
        </div>
        <div
          role="group"
          aria-label="Lọc theo tiến độ"
          className={`grid ${width < 270 ? 'grid-cols-2' : 'grid-cols-4'} gap-1`}
        >
          {(reviewQueue ? REVIEW_FILTERS : PROGRESS_FILTERS).map((item) => (
            <FilterBadge
              key={item.id}
              active={filter === item.id}
              tone={item.id === 'conflict' ? 'warning' : 'default'}
              onClick={() => onFilterChange(item.id)}
            >
              {item.label}
            </FilterBadge>
          ))}
        </div>
      </search>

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
        {cases.length === 0 && !loadingList ? (
          <div className="py-12 px-4 text-center space-y-2.5">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {getEmptyStateMessage(filter, searchQuery)}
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
          <ul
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
                <li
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
                    onSelect={onSelectCase}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="px-2.5 py-2 border-t border-[var(--border-main)] bg-[var(--bg-subpanel)] flex items-center justify-between gap-2 text-[11px]">
        <IconButton
          variant="ghost"
          size="sm"
          aria-label="Trang trước"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1 || loadingList}
        >
          <ChevronLeft className="size-3.5" />
        </IconButton>
        <div className="flex items-center gap-2 tabular-nums text-[var(--text-secondary)]">
          <span aria-label={`Trang ${page} trên ${totalPages}`}>
            {page}/{totalPages}
          </span>
          <span role="status" className="text-[var(--text-muted)]">
            {formatCount(totalMatched)} ca
          </span>
        </div>
        <IconButton
          variant="ghost"
          size="sm"
          aria-label="Trang sau"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages || loadingList}
        >
          <ChevronRight className="size-3.5" />
        </IconButton>
      </div>
    </aside>
  );
}
