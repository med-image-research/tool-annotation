'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { logoutDoctor } from '@/client/auth.api';
import { INFERENCE_MODELS } from '@/domain/inferences/overlay-visibility';
import {
  WorkstationModeTabs,
  type WorkstationMode,
} from './WorkstationModeTabs';
import { AdjudicationPanel } from '@/components/findings/AdjudicationPanel';
import { reviewerOpinions } from '@/domain/findings/adjudication';
import {
  getFinalReview,
  isAdjudicatorUser,
  projectFindingForViewer,
} from '@/domain/findings/consensus';
import { useCaseNavigation } from '@/hooks/workstation/useCaseNavigation';
import {
  useCaseDetailQuery,
  useCasesPageQuery,
  usePrefetchAdjacentCases,
} from '@/hooks/queries/useCasesQueries';
import {
  useAdjudicateFindingMutation,
  useDeleteFindingMutation,
  useUpdateFindingMutation,
  useVerifyCaseMutation,
} from '@/hooks/queries/useFindingMutations';
import {
  PANEL_LIMITS,
  useResizablePanels,
} from '@/hooks/workstation/useResizablePanels';
import { useThemeMode } from '@/hooks/ui/useThemeMode';
import { useWorkstationBoxActions } from '@/hooks/workstation/useWorkstationBoxActions';
import { useWorkstationReviewActions } from '@/hooks/workstation/useWorkstationReviewActions';
import { useWorkstationShortcuts } from '@/hooks/workstation/useWorkstationShortcuts';
import type { AuthUser } from '@/lib/types/auth';
import type { CaseFilter, XrayCase } from '@/lib/types/cases';
import type { CasesPagePayload } from '@/lib/types/api';
import type { ModelInference } from '@/lib/types/inferences';
import { CaseSidebar } from '@/components/sidebar/CaseSidebar';
import { FindingsPanel } from '@/components/findings/FindingsPanel';
import { ResizeDivider } from '@/components/ui/ResizeDivider';
import { ShortcutsModal } from '@/components/workstation/ShortcutsModal';
import { WorkstationHeader } from './WorkstationHeader';
import type { CanvasTool, SelectedBoxRef } from '@/lib/canvas/types';
import { XrayCanvas } from '@/components/canvas/XrayCanvas';

interface WorkstationProps {
  initialPage: CasesPagePayload;
  initialCase: XrayCase | null;
  initialUser: AuthUser;
  initialFilter?: CaseFilter;
}

export function Workstation({
  initialPage,
  initialCase,
  initialUser,
  initialFilter = 'all',
}: WorkstationProps) {
  const readOnly = isAdjudicatorUser(initialUser);
  const [mode, setMode] = useState<WorkstationMode>('view');
  const [previewSelection, setPreviewSelection] = useState<{
    findingId: string;
    userId: string;
  } | null>(null);
  const router = useRouter();
  const queryClient = useQueryClient();
  const saving = useIsMutating() > 0;
  const { theme, toggleTheme } = useThemeMode();
  const {
    leftOpen,
    rightOpen,
    leftWidth,
    rightWidth,
    setLeftOpen,
    setRightOpen,
    startResize,
    resizePanel,
  } = useResizablePanels();

  const [page, setPage] = useState(initialPage.page);
  const [filter, setFilter] = useState<CaseFilter>(initialFilter);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedImageId, setSelectedImageId] = useState<string | null>(
    initialCase?.imageId ?? initialPage.cases[0]?.imageId ?? null
  );

  const [activeFindingId, setActiveFindingId] = useState<string | null>(
    initialCase?.findings[0]?.id ?? null
  );
  const [selectedBox, setSelectedBox] = useState<SelectedBoxRef | null>(null);
  const [selectedModels, setSelectedModels] = useState<Set<string>>(
    () => new Set()
  );
  const availableModels = [
    ...new Set([
      ...INFERENCE_MODELS,
      ...(initialPage.stats.availableModels ?? []),
    ]),
  ];
  const modelFilter = 'both';

  const [tool, setTool] = useState<CanvasTool>('select');
  const [showAllBoxes, setShowAllBoxes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [invertImage, setInvertImage] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedQuery(searchInput.trim()),
      200
    );
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const casesQuery = useCasesPageQuery(
    {
      page,
      limit: initialPage.limit,
      filter,
      q: debouncedQuery,
      model: modelFilter,
    },
    initialPage,
    initialFilter
  );
  const caseDetailQuery = useCaseDetailQuery(selectedImageId, initialCase);
  const currentCase = caseDetailQuery.data ?? null;
  const activeFinding =
    currentCase?.findings.find((f) => f.id === activeFindingId) ??
    currentCase?.findings[0];
  const opinions = activeFinding ? reviewerOpinions(activeFinding) : [];
  const previewReview =
    mode === 'adjudicate'
      ? (opinions.find(
          (r) =>
            previewSelection?.findingId === activeFinding?.id &&
            r.userId === previewSelection?.userId
        ) ??
        opinions.find(
          (r) =>
            r.userId ===
            getFinalReview(activeFinding?.reviews ?? [])?.sourceReviewUserId
        ) ??
        opinions.find((r) => r.decision !== 'draft') ??
        opinions[0])
      : undefined;
  const canvasFindings =
    currentCase?.findings.map((finding) =>
      mode === 'adjudicate'
        ? projectFindingForViewer(finding, {
            id:
              finding.id === activeFinding?.id
                ? (previewReview?.userId ?? '')
                : '',
            role: 'reviewer',
            reviewerSlot: null,
          })
        : finding
    ) ?? [];

  const caseSummaries = useMemo(
    () => casesQuery.data?.cases ?? initialPage.cases,
    [casesQuery.data?.cases, initialPage.cases]
  );
  const totalMatched =
    casesQuery.data?.totalMatched ?? initialPage.totalMatched;
  const stats = casesQuery.data?.stats ?? initialPage.stats;

  useEffect(() => {
    if (casesQuery.isPlaceholderData || !casesQuery.data) return;
    const lastPage = Math.max(
      1,
      Math.ceil(casesQuery.data.totalMatched / initialPage.limit)
    );
    if (page > lastPage)
      queueMicrotask(() =>
        setPage((current) => (current === page ? lastPage : current))
      );
  }, [casesQuery.data, casesQuery.isPlaceholderData, initialPage.limit, page]);

  const handleResetCaseUiState = useCallback(
    (firstFindingId: string | null) => {
      setSelectedBox(null);
      setTool('select');
      setActiveFindingId(firstFindingId);
    },
    []
  );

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
    modelFilter,
    setPage,
    onSelectImageId: setSelectedImageId,
    onResetCaseUiState: handleResetCaseUiState,
  });

  usePrefetchAdjacentCases(caseSummaries, currentIndexInPage);

  useEffect(() => {
    if (!readOnly || casesQuery.isPlaceholderData || !casesQuery.data) return;
    if (
      !selectedImageId ||
      (mode === 'adjudicate' &&
        !caseSummaries.some((item) => item.imageId === selectedImageId))
    ) {
      queueMicrotask(() => {
        if (caseSummaries[0]) selectCase(caseSummaries[0].imageId);
        else setSelectedImageId(null);
      });
    }
  }, [
    readOnly,
    mode,
    casesQuery.isPlaceholderData,
    casesQuery.data,
    caseSummaries,
    selectedImageId,
    selectCase,
  ]);

  const adjudicateMutation = useAdjudicateFindingMutation();
  const updateFindingMutation = useUpdateFindingMutation(initialUser);
  const deleteFindingMutation = useDeleteFindingMutation(initialUser);
  const verifyCaseMutation = useVerifyCaseMutation(initialUser);
  const saveError =
    adjudicateMutation.isError ||
    updateFindingMutation.isError ||
    deleteFindingMutation.isError ||
    verifyCaseMutation.isError;

  const {
    canUndo,
    canRedo,
    handleApplyBoxes,
    handleUpdateBox,
    handleAddBox,
    handleDeleteBox,
    stepHistory,
  } = useWorkstationBoxActions({
    currentCase,
    mutateFinding: updateFindingMutation.mutate,
    setSelectedBox,
    setTool,
  });

  useEffect(() => {
    if (!currentCase) return;
    const isAdjudicator = isAdjudicatorUser(initialUser);
    const hasActive = currentCase.findings.some(
      (f) => f.id === activeFindingId
    );
    if (!hasActive) {
      const preferred = isAdjudicator
        ? (currentCase.findings.find((f) => f.consensusStatus === 'conflict') ??
          currentCase.findings[0])
        : currentCase.findings[0];
      queueMicrotask(() => setActiveFindingId(preferred?.id ?? null));
    }
  }, [activeFindingId, currentCase, initialUser]);

  const { handleReviewFinding, handleVerifyAllAndNext } =
    useWorkstationReviewActions({
      currentCase,
      currentUser: initialUser,
      updateFinding: updateFindingMutation.mutate,
      verifyCase: verifyCaseMutation.mutate,
      setActiveFindingId,
      goNextCase,
    });

  const handleToggleModel = useCallback((model: string) => {
    setShowAllBoxes(true);
    setSelectedModels((previous) => {
      const next = new Set(previous);
      if (next.has(model)) next.delete(model);
      else next.add(model);
      return next;
    });
  }, []);

  const handleDeleteFinding = useCallback(
    (findingId: string) => {
      if (!currentCase) return;
      if (selectedBox?.findingId === findingId) {
        setSelectedBox(null);
      }
      if (activeFindingId === findingId) {
        const nextFinding = currentCase.findings.find(
          (f) => f.id !== findingId
        );
        setActiveFindingId(nextFinding?.id ?? null);
      }
      deleteFindingMutation.mutate({
        imageId: currentCase.imageId,
        findingId,
      });
    },
    [activeFindingId, currentCase, deleteFindingMutation, selectedBox]
  );

  const handleApplyInference = useCallback(
    (findingId: string, inf: ModelInference) => {
      const boxes = inf.predictedBoxes.map((pb) => pb.box);
      const scores = inf.predictedBoxes.map((pb) => pb.confidence ?? null);
      handleApplyBoxes(findingId, boxes, scores);
      setActiveFindingId(findingId);
      setShowAllBoxes(true);
      setSelectedBox(boxes.length ? { findingId, boxIndex: 0 } : null);
      setTool('select');
    },
    [handleApplyBoxes]
  );

  const canDrawActive = useMemo(() => {
    const activeFinding =
      currentCase?.findings.find((f) => f.id === activeFindingId) ?? null;
    return Boolean(
      !readOnly && activeFinding && activeFinding.abnormalityStatus !== 'normal'
    );
  }, [activeFindingId, currentCase, readOnly]);

  const handleSetTool = useCallback(
    (nextTool: CanvasTool) => {
      if (nextTool === 'draw' && !canDrawActive) {
        setTool('select');
        return;
      }
      if (nextTool === 'draw') setShowAllBoxes(true);
      setTool(nextTool);
    },
    [canDrawActive]
  );

  const handleSelectFinding = useCallback(
    (findingId: string | null) => {
      setActiveFindingId(findingId);
      setSelectedBox(null);
      const nextFinding =
        currentCase?.findings.find((f) => f.id === findingId) ?? null;
      if (nextFinding?.abnormalityStatus === 'normal') {
        setTool((prev) => (prev === 'draw' ? 'select' : prev));
      }
    },
    [currentCase]
  );

  const handleLogout = useCallback(async () => {
    await logoutDoctor();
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
    onSetTool: handleSetTool,
    onSelectBox: setSelectedBox,
    onSelectFinding: handleSelectFinding,
    onToggleLabels: () => setShowLabels((v) => !v),
    onToggleInvert: () => setInvertImage((v) => !v),
    onToggleShortcuts: (open) => setShortcutsOpen((v) => open ?? !v),
    onPrevCase: () => void goPrevCase(),
    onNextCase: () => void goNextCase(),
    onVerifyAllAndNext: handleVerifyAllAndNext,
    onStepHistory: stepHistory,
    onApproveFinding: (id, isFinal) =>
      handleReviewFinding(id, 'approved', isFinal),
    onDeleteBox: handleDeleteBox,
  });

  return (
    <div className="h-dvh w-full flex flex-col bg-[var(--bg-app)] overflow-hidden">
      <WorkstationHeader
        readOnly={readOnly}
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
        saving={saving}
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

      {readOnly && (
        <WorkstationModeTabs
          mode={mode}
          onChange={(nextMode) => {
            setMode(nextMode);
            setTool('select');
            setSelectedBox(null);
            setFilter(nextMode === 'adjudicate' ? 'reviewable' : 'all');
            setPage(1);
            setSearchInput('');
            adjudicateMutation.reset();
          }}
        />
      )}
      {readOnly && (
        <div
          id={`panel-${mode === 'view' ? 'adjudicate' : 'view'}`}
          role="tabpanel"
          hidden
        />
      )}
      <h1 className="sr-only">Đánh giá phim X-quang</h1>
      <main
        id={readOnly ? `panel-${mode}` : undefined}
        role={readOnly ? 'tabpanel' : undefined}
        aria-labelledby={readOnly ? `tab-${mode}` : undefined}
        tabIndex={readOnly ? 0 : undefined}
        className="flex-1 flex min-h-0 overflow-hidden"
      >
        {leftOpen && (
          <>
            <CaseSidebar
              reviewQueue={readOnly && mode === 'adjudicate'}
              width={leftWidth}
              currentUser={initialUser}
              cases={caseSummaries}
              totalMatched={totalMatched}
              page={page}
              limit={initialPage.limit}
              selectedImageId={selectedImageId}
              filter={filter}
              searchQuery={searchInput}
              loadingList={casesQuery.isFetching}
              listError={casesQuery.isError}
              onRetryList={() => void casesQuery.refetch()}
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
            <ResizeDivider
              label="Độ rộng danh sách ca"
              value={leftWidth}
              {...PANEL_LIMITS.left}
              direction={1}
              onChange={(width) => resizePanel('left', width)}
              onPointerDown={(e) => startResize('left', e)}
            />
          </>
        )}

        {currentCase &&
        !(
          readOnly &&
          mode === 'adjudicate' &&
          !casesQuery.isPlaceholderData &&
          caseSummaries.length === 0
        ) ? (
          <>
            <div className="flex-1 min-w-0 flex relative">
              <XrayCanvas
                readOnly={readOnly}
                annotationLabel={previewReview?.displayName ?? 'Bác sĩ'}
                key={currentCase.imageId}
                imageId={currentCase.imageId}
                currentUser={initialUser}
                findings={canvasFindings}
                activeFindingId={activeFindingId}
                selectedBox={selectedBox}
                selectedModels={selectedModels}
                availableModels={availableModels}
                onToggleModel={handleToggleModel}
                inferences={currentCase.inferences}
                tool={tool}
                showAllBoxes={showAllBoxes}
                showLabels={showLabels}
                invertImage={invertImage}
                brightness={brightness}
                contrast={contrast}
                onToolChange={handleSetTool}
                onSelectBox={setSelectedBox}
                onSelectFinding={handleSelectFinding}
                onUpdateBox={handleUpdateBox}
                onAddBox={handleAddBox}
                onDeleteBox={handleDeleteBox}
                onToggleShowAllBoxes={() => setShowAllBoxes((v) => !v)}
                onToggleLabels={() => setShowLabels((v) => !v)}
                onToggleInvert={() => setInvertImage((v) => !v)}
                onBrightnessChange={setBrightness}
                onContrastChange={setContrast}
                onResetEnhancements={() => {
                  setBrightness(100);
                  setContrast(100);
                  setInvertImage(false);
                }}
              />
              {caseDetailQuery.isFetching &&
                currentCase.imageId !== selectedImageId && (
                  <div className="absolute top-14 right-4 z-40 px-3 py-1.5 rounded-lg bg-[var(--bg-panel)]/95 border border-[var(--border-strong)] text-xs text-[var(--text-primary)] shadow">
                    Đang tải ca chụp...
                  </div>
                )}
            </div>

            {rightOpen && (
              <>
                <ResizeDivider
                  label="Độ rộng bảng finding"
                  value={rightWidth}
                  {...PANEL_LIMITS.right}
                  direction={-1}
                  onChange={(width) => resizePanel('right', width)}
                  onPointerDown={(e) => startResize('right', e)}
                />
                {readOnly && mode === 'adjudicate' ? (
                  <AdjudicationPanel
                    width={rightWidth}
                    findings={currentCase.findings}
                    activeFindingId={activeFindingId}
                    previewUserId={previewReview?.userId ?? null}
                    saving={adjudicateMutation.isPending}
                    error={
                      adjudicateMutation.isError &&
                      adjudicateMutation.variables?.findingId ===
                        activeFinding?.id
                        ? adjudicateMutation.error instanceof Error
                          ? adjudicateMutation.error.message
                          : 'Không lưu được kết quả duyệt.'
                        : null
                    }
                    onSelectFinding={handleSelectFinding}
                    onPreview={(review) => {
                      setPreviewSelection({
                        findingId: review.findingId,
                        userId: review.userId,
                      });
                      setSelectedBox(null);
                      setShowAllBoxes(true);
                    }}
                    onAccept={(review) =>
                      adjudicateMutation.mutate({
                        imageId: currentCase.imageId,
                        findingId: review.findingId,
                        reviewerId: review.userId,
                        reviewUpdatedAt: review.updatedAt,
                      })
                    }
                  />
                ) : (
                  <FindingsPanel
                    readOnly={readOnly}
                    key={currentCase.imageId}
                    width={rightWidth}
                    xrayCase={currentCase}
                    currentUser={initialUser}
                    activeFindingId={activeFindingId}
                    selectedBox={selectedBox}
                    modelFilter={modelFilter}
                    deletingFindingId={
                      deleteFindingMutation.isPending
                        ? (deleteFindingMutation.variables?.findingId ?? null)
                        : null
                    }
                    onSelectFinding={handleSelectFinding}
                    onSelectBox={(ref) => {
                      setSelectedBox(ref);
                      setTool('select');
                    }}
                    onStartDrawForFinding={(findingId) => {
                      setActiveFindingId(findingId);
                      setSelectedBox(null);
                      setShowAllBoxes(true);
                      setTool('draw');
                    }}
                    onDeleteBox={handleDeleteBox}
                    onEditFindingText={(
                      findingId,
                      findingText,
                      abnormalityTag
                    ) =>
                      updateFindingMutation.mutate({
                        imageId: currentCase.imageId,
                        findingId,
                        patch: { findingText, abnormalityTag },
                      })
                    }
                    onDeleteFinding={handleDeleteFinding}
                    onReviewFinding={handleReviewFinding}
                    onUpdateNote={(findingId, doctorNote) =>
                      updateFindingMutation.mutate({
                        imageId: currentCase.imageId,
                        findingId,
                        patch: { doctorNote },
                      })
                    }
                    onApplyInference={handleApplyInference}
                    onVerifyAllAndNext={handleVerifyAllAndNext}
                    hasNextCase={hasNextCase}
                  />
                )}
              </>
            )}
          </>
        ) : caseDetailQuery.isError ? (
          <div
            role="alert"
            className="flex-1 flex flex-col gap-3 items-center justify-center text-sm text-[var(--text-primary)]"
          >
            <p>Không tải được ca chụp. Bác sĩ có thể thử lại.</p>
            <button
              type="button"
              onClick={() => void caseDetailQuery.refetch()}
              className="min-h-10 px-4 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-text)]"
            >
              Tải lại ca chụp
            </button>
          </div>
        ) : caseDetailQuery.isLoading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-secondary)]">
            Đang tải ca chụp...
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-secondary)]">
            {readOnly && mode === 'adjudicate'
              ? 'Không có đánh giá phù hợp. Chọn bộ lọc khác hoặc quay lại tab Xem dữ liệu.'
              : 'Không tìm thấy ca chụp. Thử đổi bộ lọc hoặc tìm kiếm.'}
          </div>
        )}
      </main>

      <ShortcutsModal
        readOnly={readOnly}
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
