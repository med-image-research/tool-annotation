'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCaseDetailQuery,
  useCasesPageQuery,
  useLocalFindingUpdater,
  usePrefetchAdjacentCases,
  useUpdateFindingMutation,
  useVerifyCaseMutation,
  workstationKeys,
} from '@/hooks/useWorkstationData';
import type {
  AuthUser,
  BoundingBox,
  CaseFilter,
  CasesPagePayload,
  XrayCase,
} from '@/lib/types';
import { CaseSidebar } from './CaseSidebar';
import { FindingsPanel } from './FindingsPanel';
import { ResizeDivider } from './ResizeDivider';
import { ShortcutsModal } from './ShortcutsModal';
import { WorkstationHeader } from './WorkstationHeader';
import { XrayCanvas, type CanvasTool, type SelectedBoxRef } from './XrayCanvas';

interface HistoryEntry {
  imageId: string;
  findingId: string;
  prevBoxes: BoundingBox[];
  nextBoxes: BoundingBox[];
}

interface WorkstationProps {
  initialPage: CasesPagePayload;
  initialCase: XrayCase | null;
  initialUser: AuthUser;
}

const LEFT_MIN = 200;
const LEFT_MAX = 420;
const RIGHT_MIN = 300;
const RIGHT_MAX = 580;

export function Workstation({
  initialPage,
  initialCase,
  initialUser,
}: WorkstationProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [page, setPage] = useState<number>(initialPage.page);
  const [filter, setFilter] = useState<CaseFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [selectedImageId, setSelectedImageId] = useState<string | null>(
    initialCase?.imageId ?? initialPage.cases[0]?.imageId ?? null
  );

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(280);
  const [rightWidth, setRightWidth] = useState(400);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [activeFindingId, setActiveFindingId] = useState<string | null>(
    initialCase?.findings[0]?.id ?? null
  );
  const [selectedBox, setSelectedBox] = useState<SelectedBoxRef | null>(null);
  const [hiddenFindingIds, setHiddenFindingIds] = useState<Set<string>>(() => new Set());
  const [soloFindingId, setSoloFindingId] = useState<string | null>(null);

  const [tool, setTool] = useState<CanvasTool>('select');
  const [showAllBoxes, setShowAllBoxes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showGhostOriginal, setShowGhostOriginal] = useState(false);
  const [invertImage, setInvertImage] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);
  const dragStartBoxesRef = useRef<Map<string, BoundingBox[]>>(new Map());

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const casesQuery = useCasesPageQuery(
    {
      page,
      limit: initialPage.limit,
      filter,
      q: debouncedQuery,
    },
    initialPage
  );

  const caseDetailQuery = useCaseDetailQuery(selectedImageId, initialCase);
  const currentCase = caseDetailQuery.data ?? null;

  const caseSummaries = useMemo(
    () => casesQuery.data?.cases ?? initialPage.cases,
    [casesQuery.data?.cases, initialPage.cases]
  );
  const totalMatched = casesQuery.data?.totalMatched ?? initialPage.totalMatched;
  const stats = casesQuery.data?.stats ?? initialPage.stats;

  const currentIndexInPage = useMemo(() => {
    if (!selectedImageId) return -1;
    return caseSummaries.findIndex((c) => c.imageId === selectedImageId);
  }, [caseSummaries, selectedImageId]);

  const globalCurrentIndex = useMemo(() => {
    if (currentIndexInPage < 0) return -1;
    return (page - 1) * initialPage.limit + currentIndexInPage;
  }, [currentIndexInPage, initialPage.limit, page]);

  usePrefetchAdjacentCases(caseSummaries, currentIndexInPage);

  const patchFindingInCache = useLocalFindingUpdater(selectedImageId);
  const updateFindingMutation = useUpdateFindingMutation(initialUser);
  const verifyCaseMutation = useVerifyCaseMutation(initialUser);

  const saveError = updateFindingMutation.isError || verifyCaseMutation.isError;

  useEffect(() => {
    const saved = window.localStorage.getItem('vixray-theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.classList.remove('light', 'dark');
      document.documentElement.classList.add(saved);
      if (saved !== 'light') {
        queueMicrotask(() => setTheme(saved));
      }
    }
  }, []);

  useEffect(() => {
    if (!currentCase) return;
    const hasActive = currentCase.findings.some((f) => f.id === activeFindingId);
    if (!hasActive) {
      queueMicrotask(() => {
        setActiveFindingId(currentCase.findings[0]?.id ?? null);
      });
    }
  }, [activeFindingId, currentCase]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.classList.remove('light', 'dark');
      document.documentElement.classList.add(next);
      window.localStorage.setItem('vixray-theme', next);
      return next;
    });
  }, []);

  const startResize = useCallback(
    (side: 'left' | 'right', e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const initialWidth = side === 'left' ? leftWidth : rightWidth;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const delta = ev.clientX - startX;
        if (side === 'left') {
          setLeftWidth(Math.max(LEFT_MIN, Math.min(LEFT_MAX, initialWidth + delta)));
        } else {
          setRightWidth(Math.max(RIGHT_MIN, Math.min(RIGHT_MAX, initialWidth - delta)));
        }
      };

      const onUp = () => {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [leftWidth, rightWidth]
  );

  const selectCase = useCallback(
    (imageId: string, pushUrl = true) => {
      setSelectedImageId(imageId);
      setSelectedBox(null);
      setSoloFindingId(null);
      setHiddenFindingIds(new Set());

      const cached = queryClient.getQueryData<XrayCase>(
        workstationKeys.caseDetail(imageId)
      );
      if (cached) {
        setActiveFindingId(cached.findings[0]?.id ?? null);
      }

      if (pushUrl) {
        const targetPath = `/case/${encodeURIComponent(imageId)}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
      }
    },
    [queryClient]
  );

  useEffect(() => {
    if (selectedImageId && window.location.pathname === '/') {
      window.history.replaceState(
        null,
        '',
        `/case/${encodeURIComponent(selectedImageId)}`
      );
    }
  }, [selectedImageId]);

  useEffect(() => {
    const onPopState = () => {
      const match = window.location.pathname.match(/^\/case\/([^/]+)/);
      if (!match) return;
      selectCase(decodeURIComponent(match[1]), false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectCase]);

  const loadPageAndSelectEdge = useCallback(
    async (targetPage: number, pickLast: boolean) => {
      const params = {
        page: targetPage,
        limit: initialPage.limit,
        filter,
        q: debouncedQuery,
      };
      setPage(targetPage);
      const data = await queryClient.fetchQuery({
        queryKey: workstationKeys.casesPage(params),
        queryFn: async () => {
          const search = new URLSearchParams({
            page: String(params.page),
            limit: String(params.limit),
            filter: params.filter,
            q: params.q,
          });
          const res = await fetch(`/api/cases?${search.toString()}`);
          if (!res.ok) throw new Error('Failed to fetch cases');
          return res.json() as Promise<CasesPagePayload>;
        },
      });
      if (data.cases.length > 0) {
        const target = pickLast ? data.cases[data.cases.length - 1] : data.cases[0];
        selectCase(target.imageId);
      }
    },
    [debouncedQuery, filter, initialPage.limit, queryClient, selectCase]
  );

  const goPrevCase = useCallback(async () => {
    if (caseSummaries.length === 0) return;
    if (currentIndexInPage > 0) {
      selectCase(caseSummaries[currentIndexInPage - 1].imageId);
      return;
    }
    if (page > 1) {
      await loadPageAndSelectEdge(page - 1, true);
    }
  }, [caseSummaries, currentIndexInPage, loadPageAndSelectEdge, page, selectCase]);

  const goNextCase = useCallback(async () => {
    if (caseSummaries.length === 0) return;
    if (currentIndexInPage >= 0 && currentIndexInPage < caseSummaries.length - 1) {
      selectCase(caseSummaries[currentIndexInPage + 1].imageId);
      return;
    }
    const totalPages = Math.max(1, Math.ceil(totalMatched / initialPage.limit));
    if (page < totalPages) {
      await loadPageAndSelectEdge(page + 1, false);
    }
  }, [
    caseSummaries,
    currentIndexInPage,
    initialPage.limit,
    loadPageAndSelectEdge,
    page,
    selectCase,
    totalMatched,
  ]);

  const pushHistory = useCallback(
    (
      imageId: string,
      findingId: string,
      prevBoxes: BoundingBox[],
      nextBoxes: BoundingBox[]
    ) => {
      setUndoStack((prev) => [
        ...prev.slice(-39),
        {
          imageId,
          findingId,
          prevBoxes: prevBoxes.map((b) => [...b] as BoundingBox),
          nextBoxes: nextBoxes.map((b) => [...b] as BoundingBox),
        },
      ]);
      setRedoStack([]);
    },
    []
  );

  const applyBoxEdit = useCallback(
    (findingId: string, nextBoxes: BoundingBox[], nextScores?: (number | null)[]) => {
      if (!currentCase) return;
      const target = currentCase.findings.find((f) => f.id === findingId);
      if (!target) return;
      const prevBoxes = target.boxes.map((b) => [...b] as BoundingBox);
      const resolvedScores =
        nextScores ?? nextBoxes.map((_, i) => target.boxScores?.[i] ?? null);

      pushHistory(currentCase.imageId, findingId, prevBoxes, nextBoxes);
      updateFindingMutation.mutate({
        imageId: currentCase.imageId,
        findingId,
        patch: { boxes: nextBoxes, boxScores: resolvedScores },
      });
    },
    [currentCase, pushHistory, updateFindingMutation]
  );

  const handleUpdateBox = useCallback(
    (findingId: string, boxIndex: number, nextBox: BoundingBox, commit: boolean) => {
      if (!currentCase) return;
      const currentFinding = currentCase.findings.find((f) => f.id === findingId);
      if (!currentFinding) return;

      if (!dragStartBoxesRef.current.has(findingId)) {
        dragStartBoxesRef.current.set(
          findingId,
          currentFinding.boxes.map((b) => [...b] as BoundingBox)
        );
      }

      const latestBoxes = currentFinding.boxes.map((b, i) =>
        i === boxIndex ? nextBox : b
      );

      if (!commit) {
        patchFindingInCache(findingId, (f) => ({
          ...f,
          boxes: f.boxes.map((b, i) => (i === boxIndex ? nextBox : b)),
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      const prevBoxes = dragStartBoxesRef.current.get(findingId);
      dragStartBoxesRef.current.delete(findingId);
      if (prevBoxes) {
        pushHistory(currentCase.imageId, findingId, prevBoxes, latestBoxes);
      }
      updateFindingMutation.mutate({
        imageId: currentCase.imageId,
        findingId,
        patch: { boxes: latestBoxes },
      });
    },
    [currentCase, patchFindingInCache, pushHistory, updateFindingMutation]
  );

  const handleAddBox = useCallback(
    (findingId: string, newBox: BoundingBox) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!target) return;
      const nextBoxes = [...target.boxes.map((b) => [...b] as BoundingBox), newBox];
      const nextScores = [...(target.boxScores ?? []), null];
      applyBoxEdit(findingId, nextBoxes, nextScores);
      setSelectedBox({ findingId, boxIndex: nextBoxes.length - 1 });
      setTool('select');
    },
    [applyBoxEdit, currentCase]
  );

  const handleDeleteBox = useCallback(
    (findingId: string, boxIndex: number) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!target) return;
      const nextBoxes = target.boxes.filter((_, i) => i !== boxIndex);
      const nextScores = (target.boxScores ?? []).filter((_, i) => i !== boxIndex);
      applyBoxEdit(findingId, nextBoxes, nextScores);
      setSelectedBox(null);
    },
    [applyBoxEdit, currentCase]
  );

  const handleResetBoxesToOriginal = useCallback(
    (findingId: string) => {
      const target = currentCase?.findings.find((f) => f.id === findingId);
      if (!target) return;
      applyBoxEdit(
        findingId,
        target.originalBoxes.map((b) => [...b] as BoundingBox)
      );
      setSelectedBox(null);
    },
    [applyBoxEdit, currentCase]
  );

  const handleEditFindingText = useCallback(
    (findingId: string, findingText: string, abnormalityTag: string) => {
      if (!currentCase) return;
      updateFindingMutation.mutate({
        imageId: currentCase.imageId,
        findingId,
        patch: { findingText, abnormalityTag },
      });
    },
    [currentCase, updateFindingMutation]
  );

  const handleReviewFinding = useCallback(
    (
      findingId: string,
      decision: 'approved' | 'rejected',
      isFinalResolution = false
    ) => {
      if (!currentCase) return;
      updateFindingMutation.mutate({
        imageId: currentCase.imageId,
        findingId,
        patch: { reviewDecision: decision, isFinalResolution },
      });
    },
    [currentCase, updateFindingMutation]
  );

  const handleUpdateNote = useCallback(
    (findingId: string, note: string) => {
      if (!currentCase) return;
      updateFindingMutation.mutate({
        imageId: currentCase.imageId,
        findingId,
        patch: { doctorNote: note },
      });
    },
    [currentCase, updateFindingMutation]
  );

  const handleVerifyAllAndNext = useCallback(() => {
    if (!currentCase) return;
    verifyCaseMutation.mutate({
      imageId: currentCase.imageId,
      verificationStatus: 'verified',
    });
    void goNextCase();
  }, [currentCase, goNextCase, verifyCaseMutation]);

  const stepHistory = useCallback(
    (direction: 'undo' | 'redo') => {
      const source = direction === 'undo' ? undoStack : redoStack;
      if (source.length === 0) return;

      const entry = source[source.length - 1];
      const boxesToApply = direction === 'undo' ? entry.prevBoxes : entry.nextBoxes;

      if (direction === 'undo') {
        setUndoStack((s) => s.slice(0, -1));
        setRedoStack((s) => [...s, entry]);
      } else {
        setRedoStack((s) => s.slice(0, -1));
        setUndoStack((s) => [...s, entry]);
      }

      setSelectedBox(null);
      updateFindingMutation.mutate({
        imageId: entry.imageId,
        findingId: entry.findingId,
        patch: { boxes: boxesToApply },
      });
    },
    [redoStack, undoStack, updateFindingMutation]
  );

  const handleToggleVisibility = useCallback((findingId: string) => {
    setSoloFindingId(null);
    setHiddenFindingIds((prev) => {
      const next = new Set(prev);
      if (next.has(findingId)) next.delete(findingId);
      else next.add(findingId);
      return next;
    });
  }, []);

  const handleLogout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    queryClient.clear();
    window.location.replace('/login');
  }, [queryClient]);

  useEffect(() => {
    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        stepHistory(e.shiftKey ? 'redo' : 'undo');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleVerifyAllAndNext();
        return;
      }

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (tool === 'draw') setTool('select');
        else setSelectedBox(null);
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'v') setTool('select');
      else if (lower === 'b') setTool('draw');
      else if (lower === 'h') setTool('pan');
      else if (lower === 'g') setShowGhostOriginal((v) => !v);
      else if (lower === 'l') setShowLabels((v) => !v);
      else if (lower === 'i') setInvertImage((v) => !v);
      else if (e.key === '[') void goPrevCase();
      else if (e.key === ']') void goNextCase();
      else if (e.key === 'ArrowUp' && currentCase) {
        e.preventDefault();
        const idx = currentCase.findings.findIndex((f) => f.id === activeFindingId);
        const prevIdx = idx > 0 ? idx - 1 : currentCase.findings.length - 1;
        if (currentCase.findings[prevIdx]) {
          setActiveFindingId(currentCase.findings[prevIdx].id);
        }
      } else if (e.key === 'ArrowDown' && currentCase) {
        e.preventDefault();
        const idx = currentCase.findings.findIndex((f) => f.id === activeFindingId);
        const nextIdx = idx < currentCase.findings.length - 1 ? idx + 1 : 0;
        if (currentCase.findings[nextIdx]) {
          setActiveFindingId(currentCase.findings[nextIdx].id);
        }
      } else if (e.key === '1' && activeFindingId) {
        const isAdjudicator =
          initialUser.role === 'adjudicator' || initialUser.reviewerSlot === 3;
        handleReviewFinding(activeFindingId, 'approved', isAdjudicator);
      } else if (e.key === '3' && activeFindingId) {
        handleToggleVisibility(activeFindingId);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBox) {
        e.preventDefault();
        handleDeleteBox(selectedBox.findingId, selectedBox.boxIndex);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeFindingId,
    currentCase,
    goNextCase,
    goPrevCase,
    handleDeleteBox,
    handleReviewFinding,
    handleToggleVisibility,
    handleVerifyAllAndNext,
    initialUser,
    selectedBox,
    shortcutsOpen,
    stepHistory,
    tool,
  ]);

  const totalPages = Math.max(1, Math.ceil(totalMatched / initialPage.limit));
  const hasNextCase =
    (currentIndexInPage >= 0 && currentIndexInPage < caseSummaries.length - 1) ||
    page < totalPages;

  return (
    <div className="h-dvh w-full flex flex-col bg-[var(--bg-app)] overflow-hidden">
      <WorkstationHeader
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        theme={theme}
        currentUser={initialUser}
        currentImageId={selectedImageId}
        currentIndex={globalCurrentIndex}
        totalMatchedCases={totalMatched}
        stats={stats}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        saveError={saveError}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
        onToggleTheme={toggleTheme}
        onPrevCase={() => void goPrevCase()}
        onNextCase={() => void goNextCase()}
        onUndo={() => stepHistory('undo')}
        onRedo={() => stepHistory('redo')}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenLogin={() => router.push('/login')}
        onLogout={() => void handleLogout()}
        onJumpConflicts={() => {
          setFilter('conflict');
          setPage(1);
        }}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {leftOpen && (
          <>
            <CaseSidebar
              width={leftWidth}
              cases={caseSummaries}
              totalMatched={totalMatched}
              page={page}
              limit={initialPage.limit}
              stats={stats}
              selectedImageId={selectedImageId}
              filter={filter}
              searchQuery={searchInput}
              loadingList={casesQuery.isFetching}
              onFilterChange={(f) => {
                setFilter(f);
                setPage(1);
              }}
              onSearchChange={(q) => {
                setSearchInput(q);
                setPage(1);
              }}
              onPageChange={setPage}
              onSelectCase={selectCase}
            />
            <ResizeDivider onPointerDown={(e) => startResize('left', e)} />
          </>
        )}

        {currentCase ? (
          <>
            <div className="flex-1 min-w-0 flex relative">
              <XrayCanvas
                key={currentCase.imageId}
                imageId={currentCase.imageId}
                findings={currentCase.findings}
                activeFindingId={activeFindingId}
                selectedBox={selectedBox}
                hiddenFindingIds={hiddenFindingIds}
                soloFindingId={soloFindingId}
                tool={tool}
                showAllBoxes={showAllBoxes}
                showLabels={showLabels}
                showGhostOriginal={showGhostOriginal}
                invertImage={invertImage}
                brightness={brightness}
                contrast={contrast}
                onToolChange={setTool}
                onSelectBox={setSelectedBox}
                onSelectFinding={setActiveFindingId}
                onUpdateBox={handleUpdateBox}
                onAddBox={handleAddBox}
                onDeleteBox={handleDeleteBox}
                onToggleShowAllBoxes={() => setShowAllBoxes((v) => !v)}
                onToggleLabels={() => setShowLabels((v) => !v)}
                onToggleGhostOriginal={() => setShowGhostOriginal((v) => !v)}
                onToggleInvert={() => setInvertImage((v) => !v)}
                onBrightnessChange={setBrightness}
                onContrastChange={setContrast}
                onResetEnhancements={() => {
                  setBrightness(100);
                  setContrast(100);
                  setInvertImage(false);
                }}
              />
              {caseDetailQuery.isFetching && currentCase.imageId !== selectedImageId && (
                <div className="absolute top-14 right-4 z-40 px-3 py-1.5 rounded-lg bg-[var(--bg-panel)]/95 border border-[var(--border-strong)] text-xs text-[var(--text-primary)] shadow">
                  Đang tải ca chụp...
                </div>
              )}
            </div>

            {rightOpen && (
              <>
                <ResizeDivider onPointerDown={(e) => startResize('right', e)} />
                <FindingsPanel
                  width={rightWidth}
                  xrayCase={currentCase}
                  currentUser={initialUser}
                  activeFindingId={activeFindingId}
                  selectedBox={selectedBox}
                  hiddenFindingIds={hiddenFindingIds}
                  soloFindingId={soloFindingId}
                  onSelectFinding={setActiveFindingId}
                  onSelectBox={(ref) => {
                    setSelectedBox(ref);
                    setTool('select');
                  }}
                  onStartDrawForFinding={(findingId) => {
                    setActiveFindingId(findingId);
                    setShowAllBoxes(true);
                    setHiddenFindingIds((prev) => {
                      const next = new Set(prev);
                      next.delete(findingId);
                      return next;
                    });
                    setTool('draw');
                  }}
                  onDeleteBox={handleDeleteBox}
                  onResetBoxesToOriginal={handleResetBoxesToOriginal}
                  onToggleVisibility={handleToggleVisibility}
                  onShowAllFindings={() => {
                    setShowAllBoxes(true);
                    setSoloFindingId(null);
                    setHiddenFindingIds(new Set());
                  }}
                  onHideAllFindings={() => {
                    setSoloFindingId(null);
                    setHiddenFindingIds(new Set(currentCase.findings.map((f) => f.id)));
                  }}
                  onToggleSolo={(findingId) => {
                    setShowAllBoxes(true);
                    setSoloFindingId((prev) => (prev === findingId ? null : findingId));
                  }}
                  onEditFindingText={handleEditFindingText}
                  onReviewFinding={handleReviewFinding}
                  onUpdateNote={handleUpdateNote}
                  onVerifyAllAndNext={handleVerifyAllAndNext}
                  hasNextCase={hasNextCase}
                />
              </>
            )}
          </>
        ) : caseDetailQuery.isLoading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-secondary)]">
            Đang tải ca chụp...
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-secondary)]">
            Không tìm thấy dữ liệu trong cơ sở dữ liệu hoặc thư mục <code className="mx-1 font-mono">data/</code>.
          </div>
        )}
      </div>

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
