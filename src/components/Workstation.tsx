'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useCaseNavigation } from '@/hooks/useCaseNavigation';
import {
  useCaseDetailQuery,
  useCasesPageQuery,
  usePrefetchAdjacentCases,
} from '@/hooks/useCasesQueries';
import {
  useLocalFindingUpdater,
  useUpdateFindingMutation,
  useVerifyCaseMutation,
} from '@/hooks/useFindingMutations';
import { useResizablePanels } from '@/hooks/useResizablePanels';
import { useThemeMode } from '@/hooks/useThemeMode';
import { useWorkstationBoxActions } from '@/hooks/useWorkstationBoxActions';
import { useWorkstationShortcuts } from '@/hooks/useWorkstationShortcuts';
import type { AuthUser, CaseFilter, CasesPagePayload, XrayCase } from '@/lib/types';
import { CaseSidebar } from './CaseSidebar';
import { FindingsPanel } from './FindingsPanel';
import { ResizeDivider } from './ResizeDivider';
import { ShortcutsModal } from './ShortcutsModal';
import { WorkstationHeader } from './WorkstationHeader';
import { XrayCanvas, type CanvasTool, type SelectedBoxRef } from './XrayCanvas';

interface WorkstationProps {
  initialPage: CasesPagePayload;
  initialCase: XrayCase | null;
  initialUser: AuthUser;
}

export function Workstation({
  initialPage,
  initialCase,
  initialUser,
}: WorkstationProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { theme, toggleTheme } = useThemeMode();
  const {
    leftOpen,
    rightOpen,
    leftWidth,
    rightWidth,
    setLeftOpen,
    setRightOpen,
    startResize,
  } = useResizablePanels();

  const [page, setPage] = useState(initialPage.page);
  const [filter, setFilter] = useState<CaseFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedImageId, setSelectedImageId] = useState<string | null>(
    initialCase?.imageId ?? initialPage.cases[0]?.imageId ?? null
  );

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

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const casesQuery = useCasesPageQuery(
    { page, limit: initialPage.limit, filter, q: debouncedQuery },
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

  const handleResetCaseUiState = useCallback((firstFindingId: string | null) => {
    setSelectedBox(null);
    setSoloFindingId(null);
    setHiddenFindingIds(new Set());
    if (firstFindingId) setActiveFindingId(firstFindingId);
  }, []);

  const {
    currentIndexInPage,
    globalCurrentIndex,
    hasNextCase,
    selectCase,
    goPrevCase,
    goNextCase,
  } = useCaseNavigation({
    selectedImageId,
    caseSummaries,
    totalMatched,
    page,
    limit: initialPage.limit,
    filter,
    debouncedQuery,
    setPage,
    onSelectImageId: setSelectedImageId,
    onResetCaseUiState: handleResetCaseUiState,
  });

  usePrefetchAdjacentCases(caseSummaries, currentIndexInPage);

  const patchFindingInCache = useLocalFindingUpdater(selectedImageId);
  const updateFindingMutation = useUpdateFindingMutation(initialUser);
  const verifyCaseMutation = useVerifyCaseMutation(initialUser);
  const saveError = updateFindingMutation.isError || verifyCaseMutation.isError;

  const {
    canUndo,
    canRedo,
    handleUpdateBox,
    handleAddBox,
    handleDeleteBox,
    handleResetBoxesToOriginal,
    stepHistory,
  } = useWorkstationBoxActions({
    currentCase,
    patchFindingInCache,
    mutateFinding: updateFindingMutation.mutate,
    setSelectedBox,
    setTool,
  });

  useEffect(() => {
    if (!currentCase) return;
    if (!currentCase.findings.some((f) => f.id === activeFindingId)) {
      queueMicrotask(() => setActiveFindingId(currentCase.findings[0]?.id ?? null));
    }
  }, [activeFindingId, currentCase]);

  const handleReviewFinding = useCallback(
    (findingId: string, decision: 'approved' | 'rejected', isFinalResolution = false) => {
      if (!currentCase) return;
      updateFindingMutation.mutate({
        imageId: currentCase.imageId,
        findingId,
        patch: { reviewDecision: decision, isFinalResolution },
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

  useWorkstationShortcuts({
    currentCase,
    currentUser: initialUser,
    activeFindingId,
    selectedBox,
    tool,
    shortcutsOpen,
    onSetTool: setTool,
    onSelectBox: setSelectedBox,
    onSelectFinding: setActiveFindingId,
    onToggleGhostOriginal: () => setShowGhostOriginal((v) => !v),
    onToggleLabels: () => setShowLabels((v) => !v),
    onToggleInvert: () => setInvertImage((v) => !v),
    onToggleShortcuts: (open) => setShortcutsOpen((v) => open ?? !v),
    onPrevCase: () => void goPrevCase(),
    onNextCase: () => void goNextCase(),
    onVerifyAllAndNext: handleVerifyAllAndNext,
    onStepHistory: stepHistory,
    onApproveFinding: (id, isFinal) => handleReviewFinding(id, 'approved', isFinal),
    onToggleVisibility: handleToggleVisibility,
    onDeleteBox: handleDeleteBox,
  });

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
        canUndo={canUndo}
        canRedo={canRedo}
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
                  onEditFindingText={(findingId, findingText, abnormalityTag) =>
                    updateFindingMutation.mutate({
                      imageId: currentCase.imageId,
                      findingId,
                      patch: { findingText, abnormalityTag },
                    })
                  }
                  onReviewFinding={handleReviewFinding}
                  onUpdateNote={(findingId, doctorNote) =>
                    updateFindingMutation.mutate({
                      imageId: currentCase.imageId,
                      findingId,
                      patch: { doctorNote },
                    })
                  }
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
