import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Compass as CompassIcon,
  Copy,
  Eraser,
  Expand,
  FilePenLine,
  FilePlus2,
  FolderInput,
  Group,
  Hand,
  Highlighter,
  History,
  Lasso,
  LayoutGrid,
  LayoutList,
  LayoutTemplate,
  Lock,
  Maximize2,
  Menu,
  MousePointer2,
  PanelLeftOpen,
  Pen,
  Pencil,
  Pointer,
  Redo2,
  Ruler as RulerIcon,
  Scissors,
  Settings as SettingsIcon,
  Shapes as ShapesIcon,
  Shrink,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  APP_NAME,
  AUTOSAVE_DELAY_MS,
  DAY1_PEN_COLOURS,
  ERASER_SIZE_PRESETS,
  HIGHLIGHTER_COLOURS,
  HIGHLIGHTER_WIDTH_PRESETS,
  MAX_ZOOM,
  MIN_ZOOM,
  PAGE_SIZES,
  PAPER_COLOUR_OPTIONS,
  PAPER_PATTERN_OPTIONS,
  PEN_STYLE_OPTIONS,
  PEN_WIDTH_PRESETS,
  SHAPE_FILL_COLOURS,
  SHAPE_TOOL_OPTIONS,
  UNITS_PER_MM,
} from '../../constants/app';
import type {
  ActiveCanvasTool,
  ActiveMenu,
  AppSettings,
  BookmarkElement,
  CompassState,
  EquationElement,
  EraserMode,
  EraserTarget,
  FavouritePenPreset,
  FingerAction,
  InterfaceDensity,
  Notebook,
  Page,
  PageBreakElement,
  PageElement,
  PageOrientation,
  PageSizePreset,
  PageSortBy,
  PageTemplateId,
  PageViewportState,
  PaperConfig,
  PaperPattern,
  PenToolKind,
  Point2D,
  ProtractorState,
  RulerState,
  SaveStatus,
  Section,
  SelectionMode,
  ShapeElement,
  ShapeKind,
  StrokeElement,
  TextElement,
  ThemePreset,
} from '../../types/inkdesk';
import { PageCanvas, type PageCanvasFitMetrics } from '../canvas/PageCanvas';
import { PageTabsBar } from '../canvas/PageTabsBar';
import { InsertRibbon } from '../insert/InsertRibbon';
import { getPageDimensions, isDarkColour } from '../ink/inkRenderer';
import {
  AddElementsCommand,
  ClearElementsCommand,
  PerPageUndoManager,
  ReplaceElementsCommand,
} from '../ink/undoManager';
import {
  cloneElementsWithOffset,
  getElementsBounds,
  scaleElementsFromBounds,
} from '../shapes/selectionEngine';
import { Sidebar } from '../notebooks/Sidebar';
import { applyThemeToDocument, THEME_PRESETS } from '../settings/theme';
import {
  createDefaultPaper,
  createDefaultSettings,
  createNewNotebook,
  createNewPage,
  createNewSection,
  formatStorageError,
  requestPersistentStorage,
  storageRepository,
} from '../storage/repository';
import { TabLockManager } from '../storage/tabLock';
import { TemplateGalleryModal } from '../templates/TemplateGalleryModal';
import { getTemplateById } from '../templates/templatesEngine';
import { EquationModal } from '../text/EquationModal';
import { HomeRibbon } from '../text/HomeRibbon';
import type { ActiveTextBoxHandle } from '../text/TextBoxItem';
import {
  createEmptyTextDocJson,
  createTableDocJson,
  extractPlainTextFromJson,
} from '../text/tiptapExtensions';
import { ClearPageDialog, ConfirmDialog, type ClearScope } from './ConfirmDialog';
import { RecycleBinModal } from './RecycleBinModal';

interface PendingChanges {
  notebooks: Map<string, Notebook>;
  sections: Map<string, Section>;
  pages: Map<string, Page>;
  elements: Map<string, PageElement>;
  deletedElementIds: Set<string>;
  permDeletedNotebooks: Set<string>;
  permDeletedSections: Set<string>;
  permDeletedPages: Set<string>;
  settings: AppSettings | null;
}

function createEmptyPending(): PendingChanges {
  return {
    notebooks: new Map(),
    sections: new Map(),
    pages: new Map(),
    elements: new Map(),
    deletedElementIds: new Set(),
    permDeletedNotebooks: new Set(),
    permDeletedSections: new Set(),
    permDeletedPages: new Set(),
    settings: null,
  };
}

export const InkdeskWorkspace: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [elements, setElements] = useState<PageElement[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => createDefaultSettings());

  const [activeMenu, setActiveMenu] = useState<ActiveMenu>('draw');
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({
    kind: 'saved',
    message: 'Saved',
    lastSavedAt: null,
  });

  // Per-page viewport (scroll & zoom) kept in session memory
  const [viewports, setViewports] = useState<Record<string, PageViewportState>>({});
  const [fitMetrics, setFitMetrics] = useState<PageCanvasFitMetrics>({
    fitPageZoom: 1,
    fitWidthZoom: 1,
    fitContentZoom: 1,
  });
  const [fitContentSignal, setFitContentSignal] = useState(0);
  const [zoomInputDraft, setZoomInputDraft] = useState('100');
  const [penTuneOpen, setPenTuneOpen] = useState(false);
  const [inputSettingsOpen, setInputSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Day 3: selection, clipboard & mathematical measuring instruments
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboardElements, setClipboardElements] = useState<PageElement[]>([]);
  const [rulerState, setRulerState] = useState<RulerState>({
    visible: false,
    x: 390,
    y: 360,
    angleDeg: 0,
    lengthCm: 15,
  });
  const [protractorState, setProtractorState] = useState<ProtractorState>({
    visible: false,
    x: 390,
    y: 480,
    angleDeg: 0,
    radiusCm: 4.5,
  });
  const [compassState, setCompassState] = useState<CompassState>({
    visible: false,
    x: 390,
    y: 420,
    radiusCm: 3.0,
    armAngleDeg: -35,
  });

  const undoManagerRef = useRef(new PerPageUndoManager());
  const [, setHistoryRevision] = useState(0);

  // Day 5: rich text (TipTap), insert items, find & replace, and maths equations
  const elementsRef = useRef<PageElement[]>(elements);
  useEffect(() => {
    elementsRef.current = elements;
  }, [elements]);

  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [findQuery, setFindQuery] = useState('');
  const [jumpToYSignal, setJumpToYSignal] = useState<{ y: number; key: number } | null>(null);
  const [equationModalState, setEquationModalState] = useState<{
    open: boolean;
    editing: EquationElement | null;
  }>({ open: false, editing: null });
  const textHandlesRef = useRef<Map<string, ActiveTextBoxHandle>>(new Map());
  const [editorRevision, setEditorRevision] = useState(0);

  // Dialog & modal states
  const [editingNotebookTitle, setEditingNotebookTitle] = useState(false);
  const [notebookTitleDraft, setNotebookTitleDraft] = useState('');
  const [renamingActivePageModal, setRenamingActivePageModal] = useState<Page | null>(null);
  const [pageRenameDraft, setPageRenameDraft] = useState('');
  const [editingDescriptionModal, setEditingDescriptionModal] = useState<Page | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [movingPageModal, setMovingPageModal] = useState<Page | null>(null);
  const [moveTargetSectionId, setMoveTargetSectionId] = useState('');
  const [templateGalleryOpen, setTemplateGalleryOpen] = useState(false);
  const [boundsWarningModal, setBoundsWarningModal] = useState<{
    pageId: string;
    newWidth: number;
    newHeight: number;
    label: string;
  } | null>(null);
  const [clearTargetPage, setClearTargetPage] = useState<Page | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'page'; item: Page }
    | { kind: 'section'; item: Section }
    | { kind: 'notebook'; item: Notebook }
    | null
  >(null);
  const [recycleBinOpen, setRecycleBinOpen] = useState(false);
  const [undoToast, setUndoToast] = useState<{
    message: string;
    onUndo?: () => void;
  } | null>(null);

  // Autosave machinery
  const pendingRef = useRef<PendingChanges>(createEmptyPending());
  const autosaveTimerRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const isReadOnlyRef = useRef(false);
  const tabLockRef = useRef<TabLockManager | null>(null);

  useEffect(() => {
    isReadOnlyRef.current = isReadOnly;
  }, [isReadOnly]);

  // Apply theme whenever settings.theme or customAccent changes
  useEffect(() => {
    return applyThemeToDocument(settings.theme, settings.customAccent);
  }, [settings.theme, settings.customAccent]);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const flushSave = useCallback(async () => {
    if (isReadOnlyRef.current) return;
    if (isSavingRef.current) return;

    const p = pendingRef.current;
    const hasWork =
      p.notebooks.size > 0 ||
      p.sections.size > 0 ||
      p.pages.size > 0 ||
      p.elements.size > 0 ||
      p.deletedElementIds.size > 0 ||
      p.permDeletedNotebooks.size > 0 ||
      p.permDeletedSections.size > 0 ||
      p.permDeletedPages.size > 0 ||
      p.settings !== null;

    if (!hasWork) return;

    // Swap out pending batch atomically so concurrent edits queue into a fresh batch
    const batch = pendingRef.current;
    pendingRef.current = createEmptyPending();
    isSavingRef.current = true;
    setSaveStatus((prev) => ({ ...prev, kind: 'saving', message: 'Saving…' }));

    try {
      await storageRepository.saveSnapshot({
        notebooks: Array.from(batch.notebooks.values()),
        sections: Array.from(batch.sections.values()),
        pages: Array.from(batch.pages.values()),
        elements: Array.from(batch.elements.values()),
        deletedElementIds: Array.from(batch.deletedElementIds),
        permanentlyDeletedNotebookIds: Array.from(batch.permDeletedNotebooks),
        permanentlyDeletedSectionIds: Array.from(batch.permDeletedSections),
        permanentlyDeletedPageIds: Array.from(batch.permDeletedPages),
        settings: batch.settings ?? undefined,
      });

      const now = Date.now();
      setSaveStatus({ kind: 'saved', message: 'Saved', lastSavedAt: now });
    } catch (err) {
      // Restore failed batch back into pending so nothing is lost
      batch.notebooks.forEach((v, k) => pendingRef.current.notebooks.set(k, v));
      batch.sections.forEach((v, k) => pendingRef.current.sections.set(k, v));
      batch.pages.forEach((v, k) => pendingRef.current.pages.set(k, v));
      batch.elements.forEach((v, k) => pendingRef.current.elements.set(k, v));
      batch.deletedElementIds.forEach((id) => pendingRef.current.deletedElementIds.add(id));
      if (batch.settings && !pendingRef.current.settings) {
        pendingRef.current.settings = batch.settings;
      }

      setSaveStatus({
        kind: 'error',
        message: formatStorageError(err),
        lastSavedAt: null,
      });
    } finally {
      isSavingRef.current = false;
      // Check if more changes arrived during save
      const next = pendingRef.current;
      const moreWork =
        next.notebooks.size > 0 ||
        next.sections.size > 0 ||
        next.pages.size > 0 ||
        next.elements.size > 0 ||
        next.deletedElementIds.size > 0 ||
        next.settings !== null;
      if (moreWork && autosaveTimerRef.current === null) {
        autosaveTimerRef.current = window.setTimeout(() => {
          autosaveTimerRef.current = null;
          void flushSave();
        }, AUTOSAVE_DELAY_MS);
      }
    }
  }, []);

  const scheduleSave = useCallback(() => {
    if (isReadOnlyRef.current) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    setSaveStatus((prev) =>
      prev.kind === 'error' ? prev : { ...prev, kind: 'saving', message: 'Saving…' },
    );
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void flushSave();
    }, AUTOSAVE_DELAY_MS);
  }, [flushSave]);

  // Load workspace from IndexedDB + start tab lock + persistent storage
  const loadFromStorage = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await requestPersistentStorage();
      const snap = await storageRepository.loadWorkspace();
      setNotebooks(snap.notebooks);
      setSections(snap.sections);
      setPages(snap.pages);
      setElements(snap.elements);

      // Ensure valid active notebook, section, and page
      const activeNbs = snap.notebooks.filter((n) => n.deletedAt === null).sort((a, b) => a.order - b.order);
      let activeNbId = snap.settings.activeNotebookId;
      if (!activeNbs.some((n) => n.id === activeNbId)) {
        activeNbId = activeNbs[0]?.id ?? null;
      }

      const activeSecs = snap.sections
        .filter((s) => s.deletedAt === null && s.notebookId === activeNbId)
        .sort((a, b) => a.order - b.order);
      let activeSecId = snap.settings.activeSectionId;
      if (!activeSecs.some((s) => s.id === activeSecId)) {
        activeSecId = activeSecs[0]?.id ?? null;
      }

      const activePgs = snap.pages
        .filter((p) => p.deletedAt === null && p.sectionId === activeSecId)
        .sort((a, b) => a.order - b.order);
      let activePgId = snap.settings.activePageId;
      if (!activePgs.some((p) => p.id === activePgId)) {
        activePgId = activePgs[0]?.id ?? null;
      }

      setSettings({
        ...snap.settings,
        activeNotebookId: activeNbId,
        activeSectionId: activeSecId,
        activePageId: activePgId,
      });
      setSaveStatus({ kind: 'saved', message: 'Saved', lastSavedAt: Date.now() });
    } catch (err) {
      setLoadError(formatStorageError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const lock = new TabLockManager((readOnly) => {
      setIsReadOnly(readOnly);
      if (readOnly) {
        setSaveStatus({
          kind: 'readonly',
          message: 'Read-only (open in another tab)',
          lastSavedAt: null,
        });
      }
    });
    tabLockRef.current = lock;
    const readOnlyInitial = lock.start();
    setIsReadOnly(readOnlyInitial);
    if (readOnlyInitial) {
      setSaveStatus({
        kind: 'readonly',
        message: 'Read-only (open in another tab)',
        lastSavedAt: null,
      });
    }

    void loadFromStorage();

    return () => {
      lock.destroy();
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [loadFromStorage]);

  // Immediate flush when tab becomes hidden or page hides
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (autosaveTimerRef.current !== null) {
          window.clearTimeout(autosaveTimerRef.current);
          autosaveTimerRef.current = null;
        }
        void flushSave();
      }
    };
    const handlePageHide = () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      void flushSave();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushSave]);

  // Derived active entities
  const activeNotebooks = useMemo(
    () => notebooks.filter((n) => n.deletedAt === null).sort((a, b) => a.order - b.order),
    [notebooks],
  );
  const activeNotebook = useMemo(
    () =>
      activeNotebooks.find((n) => n.id === settings.activeNotebookId) ??
      activeNotebooks[0] ??
      null,
    [activeNotebooks, settings.activeNotebookId],
  );

  const activeSections = useMemo(
    () =>
      sections
        .filter((s) => s.deletedAt === null && s.notebookId === activeNotebook?.id)
        .sort((a, b) => a.order - b.order),
    [sections, activeNotebook?.id],
  );
  const activeSection = useMemo(
    () =>
      activeSections.find((s) => s.id === settings.activeSectionId) ??
      activeSections[0] ??
      null,
    [activeSections, settings.activeSectionId],
  );

  const activePages = useMemo(
    () =>
      pages
        .filter((p) => p.deletedAt === null && p.sectionId === activeSection?.id)
        .sort((a, b) => a.order - b.order),
    [pages, activeSection?.id],
  );
  const allActiveSections = useMemo(() => {
    const activeNbIds = new Set(
      notebooks.filter((n) => n.deletedAt === null).map((n) => n.id),
    );
    return sections
      .filter((s) => s.deletedAt === null && activeNbIds.has(s.notebookId))
      .sort((a, b) => a.order - b.order);
  }, [notebooks, sections]);
  const allActivePages = useMemo(() => {
    const activeSecIds = new Set(allActiveSections.map((s) => s.id));
    return pages
      .filter((p) => p.deletedAt === null && activeSecIds.has(p.sectionId))
      .sort((a, b) => a.order - b.order);
  }, [pages, allActiveSections]);
  const activePage = useMemo(
    () =>
      activePages.find((p) => p.id === settings.activePageId) ?? activePages[0] ?? null,
    [activePages, settings.activePageId],
  );

  const activePageElements = useMemo(
    () =>
      activePage
        ? elements
            .filter((e) => e.pageId === activePage.id)
            .sort((a, b) => a.layerOrder - b.layerOrder)
        : [],
    [elements, activePage],
  );

  const handleRegisterTextHandle = useCallback(
    (id: string, handle: ActiveTextBoxHandle | null) => {
      if (handle) {
        textHandlesRef.current.set(id, handle);
      } else {
        textHandlesRef.current.delete(id);
      }
      setEditorRevision((r) => r + 1);
    },
    [],
  );

  const handleEditorSelectionChange = useCallback(() => {
    setEditorRevision((r) => r + 1);
  }, []);

  const flushAllPendingTextEdits = useCallback(() => {
    textHandlesRef.current.forEach((h) => h.flushPending());
  }, []);

  const deletedNotebooks = useMemo(
    () => notebooks.filter((n) => n.deletedAt !== null),
    [notebooks],
  );
  const deletedSections = useMemo(
    () => sections.filter((s) => s.deletedAt !== null),
    [sections],
  );
  const deletedPages = useMemo(
    () => pages.filter((p) => p.deletedAt !== null),
    [pages],
  );
  const recycleBinCount =
    deletedNotebooks.length + deletedSections.length + deletedPages.length;

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (!isReadOnlyRef.current) {
          pendingRef.current.settings = next;
          scheduleSave();
        }
        return next;
      });
    },
    [scheduleSave],
  );

  const getViewport = useCallback(
    (pageId: string): PageViewportState =>
      viewports[pageId] ?? { scrollLeft: 0, scrollTop: 0, zoom: 1 },
    [viewports],
  );

  const handleViewportChange = useCallback(
    (pageId: string, patch: Partial<PageViewportState>) => {
      setViewports((prev) => ({
        ...prev,
        [pageId]: {
          ...(prev[pageId] ?? { scrollLeft: 0, scrollTop: 0, zoom: 1 }),
          ...patch,
        },
      }));
    },
    [],
  );

  const pushRecentId = useCallback(
    (list: string[] | undefined, pageId: string | null | undefined): string[] => {
      const base = list ?? [];
      if (!pageId) return base;
      return [pageId, ...base.filter((id) => id !== pageId)].slice(0, 12);
    },
    [],
  );

  const getAutoContrastInkPatch = useCallback(
    (paperColour: string): Partial<AppSettings> => {
      if (isDarkColour(paperColour)) {
        const patch: Partial<AppSettings> = {};
        if (isDarkColour(settings.defaultPenColour)) {
          patch.defaultPenColour = '#F8FAFC';
        }
        if (isDarkColour(settings.shapeStrokeColour ?? settings.defaultPenColour)) {
          patch.shapeStrokeColour = '#F8FAFC';
        }
        return patch;
      }
      if (paperColour !== 'transparent') {
        const patch: Partial<AppSettings> = {};
        if (settings.defaultPenColour.toLowerCase() === '#f8fafc') {
          patch.defaultPenColour = '#17233F';
        }
        if ((settings.shapeStrokeColour ?? '').toLowerCase() === '#f8fafc') {
          patch.shapeStrokeColour = '#17233F';
        }
        return patch;
      }
      return {};
    },
    [settings.defaultPenColour, settings.shapeStrokeColour],
  );

  // Sync editable zoom input with active page zoom
  const activeZoomPercent = activePage
    ? Math.round((getViewport(activePage.id).zoom || 1) * 100)
    : 100;
  useEffect(() => {
    setZoomInputDraft(String(activeZoomPercent));
  }, [activeZoomPercent]);

  // Selection helpers
  const selectNotebook = useCallback(
    (notebookId: string) => {
      flushAllPendingTextEdits();
      setEditingTextId(null);
      setSelectedIds([]);
      const secs = sections
        .filter((s) => s.deletedAt === null && s.notebookId === notebookId)
        .sort((a, b) => a.order - b.order);
      const firstSec = secs[0];
      const pgs = firstSec
        ? pages
            .filter((p) => p.deletedAt === null && p.sectionId === firstSec.id)
            .sort((a, b) => a.order - b.order)
        : [];
      const targetPage = pgs[0] ?? null;
      const inkPatch = targetPage ? getAutoContrastInkPatch(targetPage.paper.colour) : {};
      updateSettings({
        ...inkPatch,
        activeNotebookId: notebookId,
        activeSectionId: firstSec?.id ?? null,
        activePageId: targetPage?.id ?? null,
        recentPageIds: pushRecentId(settings.recentPageIds, targetPage?.id),
      });
    },
    [
      flushAllPendingTextEdits,
      getAutoContrastInkPatch,
      pages,
      pushRecentId,
      sections,
      settings.recentPageIds,
      updateSettings,
    ],
  );

  const selectSection = useCallback(
    (sectionId: string) => {
      flushAllPendingTextEdits();
      setEditingTextId(null);
      setSelectedIds([]);
      const pgs = pages
        .filter((p) => p.deletedAt === null && p.sectionId === sectionId)
        .sort((a, b) => a.order - b.order);
      const targetPage = pgs[0] ?? null;
      const inkPatch = targetPage ? getAutoContrastInkPatch(targetPage.paper.colour) : {};
      updateSettings({
        ...inkPatch,
        activeSectionId: sectionId,
        activePageId: targetPage?.id ?? null,
        recentPageIds: pushRecentId(settings.recentPageIds, targetPage?.id),
      });
    },
    [
      flushAllPendingTextEdits,
      getAutoContrastInkPatch,
      pages,
      pushRecentId,
      settings.recentPageIds,
      updateSettings,
    ],
  );

  const selectPage = useCallback(
    (pageId: string, jumpToContext = false) => {
      flushAllPendingTextEdits();
      setEditingTextId(null);
      setSelectedIds([]);
      const target = pages.find((p) => p.id === pageId && p.deletedAt === null);
      const inkPatch = target ? getAutoContrastInkPatch(target.paper.colour) : {};
      if (jumpToContext && target) {
        const sec = sections.find((s) => s.id === target.sectionId);
        updateSettings({
          ...inkPatch,
          activeNotebookId: sec?.notebookId ?? settings.activeNotebookId,
          activeSectionId: target.sectionId,
          activePageId: pageId,
          recentPageIds: pushRecentId(settings.recentPageIds, pageId),
        });
      } else {
        updateSettings({
          ...inkPatch,
          activePageId: pageId,
          recentPageIds: pushRecentId(settings.recentPageIds, pageId),
        });
      }
    },
    [
      flushAllPendingTextEdits,
      getAutoContrastInkPatch,
      pages,
      pushRecentId,
      sections,
      settings.activeNotebookId,
      settings.recentPageIds,
      updateSettings,
    ],
  );

  // Notebook CRUD
  const handleCreateNotebook = (title: string) => {
    if (isReadOnly) return;
    const maxOrder = activeNotebooks.reduce((m, n) => Math.max(m, n.order), -1);
    const nb = createNewNotebook(title, maxOrder + 1);
    const sec = createNewSection(nb.id, 'General Notes', 0);
    const pg = createNewPage(sec.id, 'Page 1', 0);

    setNotebooks((prev) => [...prev, nb]);
    setSections((prev) => [...prev, sec]);
    setPages((prev) => [...prev, pg]);

    pendingRef.current.notebooks.set(nb.id, nb);
    pendingRef.current.sections.set(sec.id, sec);
    pendingRef.current.pages.set(pg.id, pg);
    updateSettings({
      activeNotebookId: nb.id,
      activeSectionId: sec.id,
      activePageId: pg.id,
      recentPageIds: pushRecentId(settings.recentPageIds, pg.id),
    });
  };

  const handleRenameNotebook = (notebookId: string, title: string) => {
    if (isReadOnly) return;
    const now = Date.now();
    setNotebooks((prev) =>
      prev.map((nb) => {
        if (nb.id !== notebookId) return nb;
        const updated = { ...nb, title, updatedAt: now };
        pendingRef.current.notebooks.set(updated.id, updated);
        return updated;
      }),
    );
    scheduleSave();
  };

  const handleDuplicateNotebook = (notebookId: string) => {
    if (isReadOnly) return;
    const srcNb = notebooks.find((n) => n.id === notebookId);
    if (!srcNb) return;
    const maxOrder = activeNotebooks.reduce((m, n) => Math.max(m, n.order), -1);
    const newNb = createNewNotebook(`${srcNb.title} (copy)`, maxOrder + 1);
    const newSecs: Section[] = [];
    const newPages: Page[] = [];
    const newEls: PageElement[] = [];

    const srcSecs = sections
      .filter((s) => s.deletedAt === null && s.notebookId === srcNb.id)
      .sort((a, b) => a.order - b.order);

    for (const sec of srcSecs) {
      const clonedSec = createNewSection(newNb.id, sec.title, sec.order);
      newSecs.push(clonedSec);
      const srcPgs = pages
        .filter((p) => p.deletedAt === null && p.sectionId === sec.id)
        .sort((a, b) => a.order - b.order);
      for (const pg of srcPgs) {
        const clonedPg: Page = {
          ...createNewPage(clonedSec.id, pg.title, pg.order, { ...pg.paper }),
          description: pg.description,
          favourite: pg.favourite,
          size: pg.size,
          customWidth: pg.customWidth,
          customHeight: pg.customHeight,
          orientation: pg.orientation,
          template: pg.template,
        };
        newPages.push(clonedPg);
        const pgEls = elements.filter((e) => e.pageId === pg.id);
        for (const el of pgEls) {
          newEls.push({
            ...structuredClone(el),
            id: crypto.randomUUID(),
            pageId: clonedPg.id,
          });
        }
      }
    }

    if (newSecs.length === 0) {
      const fallbackSec = createNewSection(newNb.id, 'General Notes', 0);
      newSecs.push(fallbackSec);
      newPages.push(createNewPage(fallbackSec.id, 'Page 1', 0));
    }

    setNotebooks((prev) => [...prev, newNb]);
    setSections((prev) => [...prev, ...newSecs]);
    setPages((prev) => [...prev, ...newPages]);
    if (newEls.length > 0) setElements((prev) => [...prev, ...newEls]);

    pendingRef.current.notebooks.set(newNb.id, newNb);
    newSecs.forEach((s) => pendingRef.current.sections.set(s.id, s));
    newPages.forEach((p) => pendingRef.current.pages.set(p.id, p));
    newEls.forEach((el) => pendingRef.current.elements.set(el.id, el));

    updateSettings({
      activeNotebookId: newNb.id,
      activeSectionId: newSecs[0]?.id ?? null,
      activePageId: newPages[0]?.id ?? null,
    });
  };

  const handleReorderNotebooks = (dragId: string, targetIndex: number) => {
    if (isReadOnly) return;
    const currentIdx = activeNotebooks.findIndex((n) => n.id === dragId);
    if (currentIdx === -1 || currentIdx === targetIndex) return;
    const list = [...activeNotebooks];
    const [moved] = list.splice(currentIdx, 1);
    list.splice(targetIndex, 0, moved);
    const now = Date.now();
    const reordered = list.map((nb, idx) => {
      const u = { ...nb, order: idx, updatedAt: now };
      pendingRef.current.notebooks.set(u.id, u);
      return u;
    });
    setNotebooks((prev) => [...prev.filter((n) => n.deletedAt !== null), ...reordered]);
    scheduleSave();
  };

  // Section CRUD
  const handleCreateSection = (title: string) => {
    if (isReadOnly || !activeNotebook) return;
    const maxOrder = activeSections.reduce((m, s) => Math.max(m, s.order), -1);
    const sec = createNewSection(activeNotebook.id, title, maxOrder + 1);
    const pg = createNewPage(sec.id, 'Page 1', 0);

    setSections((prev) => [...prev, sec]);
    setPages((prev) => [...prev, pg]);

    pendingRef.current.sections.set(sec.id, sec);
    pendingRef.current.pages.set(pg.id, pg);
    updateSettings({
      activeSectionId: sec.id,
      activePageId: pg.id,
      recentPageIds: pushRecentId(settings.recentPageIds, pg.id),
    });
  };

  const handleRenameSection = (sectionId: string, title: string) => {
    if (isReadOnly) return;
    const now = Date.now();
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const updated = { ...sec, title, updatedAt: now };
        pendingRef.current.sections.set(updated.id, updated);
        return updated;
      }),
    );
    scheduleSave();
  };

  const handleDuplicateSection = (sectionId: string) => {
    if (isReadOnly) return;
    const srcSec = sections.find((s) => s.id === sectionId);
    if (!srcSec) return;
    const nbSecs = sections.filter(
      (s) => s.deletedAt === null && s.notebookId === srcSec.notebookId,
    );
    const newSec = createNewSection(srcSec.notebookId, `${srcSec.title} (copy)`, nbSecs.length);
    const srcPgs = pages
      .filter((p) => p.deletedAt === null && p.sectionId === srcSec.id)
      .sort((a, b) => a.order - b.order);

    const newPages: Page[] = [];
    const newEls: PageElement[] = [];
    for (const pg of srcPgs) {
      const clonedPg: Page = {
        ...createNewPage(newSec.id, pg.title, pg.order, { ...pg.paper }),
        description: pg.description,
        favourite: pg.favourite,
        size: pg.size,
        customWidth: pg.customWidth,
        customHeight: pg.customHeight,
        orientation: pg.orientation,
        template: pg.template,
      };
      newPages.push(clonedPg);
      for (const el of elements.filter((e) => e.pageId === pg.id)) {
        newEls.push({
          ...structuredClone(el),
          id: crypto.randomUUID(),
          pageId: clonedPg.id,
        });
      }
    }
    if (newPages.length === 0) {
      newPages.push(createNewPage(newSec.id, 'Page 1', 0));
    }

    setSections((prev) => [...prev, newSec]);
    setPages((prev) => [...prev, ...newPages]);
    if (newEls.length > 0) setElements((prev) => [...prev, ...newEls]);

    pendingRef.current.sections.set(newSec.id, newSec);
    newPages.forEach((p) => pendingRef.current.pages.set(p.id, p));
    newEls.forEach((el) => pendingRef.current.elements.set(el.id, el));

    updateSettings({
      activeSectionId: newSec.id,
      activePageId: newPages[0]?.id ?? null,
    });
  };

  const handleReorderSections = (dragId: string, targetIndex: number) => {
    if (isReadOnly || !activeNotebook) return;
    const currentIdx = activeSections.findIndex((s) => s.id === dragId);
    if (currentIdx === -1 || currentIdx === targetIndex) return;
    const list = [...activeSections];
    const [moved] = list.splice(currentIdx, 1);
    list.splice(targetIndex, 0, moved);
    const now = Date.now();
    const reordered = list.map((sec, idx) => {
      const u = { ...sec, order: idx, updatedAt: now };
      pendingRef.current.sections.set(u.id, u);
      return u;
    });
    setSections((prev) => [
      ...prev.filter((s) => !(s.deletedAt === null && s.notebookId === activeNotebook.id)),
      ...reordered,
    ]);
    scheduleSave();
  };

  // Page CRUD (adds after active page, inherits current paper/size/orientation/template)
  const handleAddPageAfterActive = useCallback(() => {
    if (isReadOnly || !activeSection) return;
    const insertAt = activePage
      ? activePages.findIndex((p) => p.id === activePage.id) + 1
      : activePages.length;
    const paperCopy = activePage ? { ...activePage.paper } : createDefaultPaper();
    const newNumber = activePages.length + 1;
    const basePg = createNewPage(activeSection.id, `Page ${newNumber}`, insertAt, paperCopy);
    const newPg: Page = activePage
      ? {
          ...basePg,
          size: activePage.size,
          customWidth: activePage.customWidth,
          customHeight: activePage.customHeight,
          orientation: activePage.orientation,
          template: activePage.template,
        }
      : basePg;

    const updatedSectionPages = [...activePages];
    updatedSectionPages.splice(insertAt, 0, newPg);
    const reordered = updatedSectionPages.map((p, idx) => {
      const updated = { ...p, order: idx };
      pendingRef.current.pages.set(updated.id, updated);
      return updated;
    });

    setPages((prev) => {
      const others = prev.filter(
        (p) => !(p.sectionId === activeSection.id && p.deletedAt === null),
      );
      return [...others, ...reordered];
    });
    updateSettings({
      activePageId: newPg.id,
      recentPageIds: pushRecentId(settings.recentPageIds, newPg.id),
    });
  }, [activePage, activePages, activeSection, isReadOnly, pushRecentId, settings.recentPageIds, updateSettings]);

  const handleRenamePage = (pageId: string, newTitle: string) => {
    if (isReadOnly) return;
    const now = Date.now();
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== pageId) return p;
        const updated = { ...p, title: newTitle, updatedAt: now };
        pendingRef.current.pages.set(updated.id, updated);
        return updated;
      }),
    );
    scheduleSave();
  };

  const handleToggleFavouritePage = (pageId: string) => {
    if (isReadOnly) return;
    const now = Date.now();
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== pageId) return p;
        const updated = { ...p, favourite: !p.favourite, updatedAt: now };
        pendingRef.current.pages.set(updated.id, updated);
        return updated;
      }),
    );
    scheduleSave();
  };

  const handleUpdatePageDescription = (pageId: string, description: string) => {
    if (isReadOnly) return;
    const now = Date.now();
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== pageId) return p;
        const updated = { ...p, description, updatedAt: now };
        pendingRef.current.pages.set(updated.id, updated);
        return updated;
      }),
    );
    scheduleSave();
  };

  const handleDuplicatePage = (pageId: string) => {
    if (isReadOnly) return;
    const source = pages.find((p) => p.id === pageId);
    if (!source) return;

    const sectionPages = pages
      .filter((p) => p.deletedAt === null && p.sectionId === source.sectionId)
      .sort((a, b) => a.order - b.order);
    const idx = sectionPages.findIndex((p) => p.id === pageId);
    const insertAt = idx >= 0 ? idx + 1 : sectionPages.length;

    const dupPage: Page = {
      ...createNewPage(
        source.sectionId,
        `${source.title} (copy)`,
        insertAt,
        { ...source.paper },
      ),
      description: source.description,
      size: source.size,
      customWidth: source.customWidth,
      customHeight: source.customHeight,
      orientation: source.orientation,
      template: source.template,
    };

    const sourceElements = elements.filter((e) => e.pageId === source.id);
    const clonedElements: PageElement[] = sourceElements.map((el) => ({
      ...structuredClone(el),
      id: crypto.randomUUID(),
      pageId: dupPage.id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }));

    const nextSectionPages = [...sectionPages];
    nextSectionPages.splice(insertAt, 0, dupPage);
    const reordered = nextSectionPages.map((p, i) => {
      const u = { ...p, order: i };
      pendingRef.current.pages.set(u.id, u);
      return u;
    });

    setPages((prev) => {
      const others = prev.filter(
        (p) => !(p.sectionId === source.sectionId && p.deletedAt === null),
      );
      return [...others, ...reordered];
    });
    if (clonedElements.length > 0) {
      setElements((prev) => [...prev, ...clonedElements]);
      clonedElements.forEach((el) => pendingRef.current.elements.set(el.id, el));
    }
    updateSettings({
      activePageId: dupPage.id,
      recentPageIds: pushRecentId(settings.recentPageIds, dupPage.id),
    });
  };

  const handleMovePage = (pageId: string, targetIndex: number) => {
    if (isReadOnly || !activeSection) return;
    const currentIndex = activePages.findIndex((p) => p.id === pageId);
    if (currentIndex === -1 || currentIndex === targetIndex) return;

    const list = [...activePages];
    const [moved] = list.splice(currentIndex, 1);
    list.splice(targetIndex, 0, moved);

    const now = Date.now();
    const reordered = list.map((p, idx) => {
      const updated = { ...p, order: idx, updatedAt: now };
      pendingRef.current.pages.set(updated.id, updated);
      return updated;
    });

    setPages((prev) => {
      const others = prev.filter(
        (p) => !(p.sectionId === activeSection.id && p.deletedAt === null),
      );
      return [...others, ...reordered];
    });
    if (settings.pageSortBy !== 'custom') {
      updateSettings({ pageSortBy: 'custom' });
    } else {
      scheduleSave();
    }
  };

  const handleMovePageToSection = (pageId: string, targetSectionId: string) => {
    if (isReadOnly) return;
    const sourcePage = pages.find((p) => p.id === pageId && p.deletedAt === null);
    const targetSection = sections.find((s) => s.id === targetSectionId && s.deletedAt === null);
    if (!sourcePage || !targetSection || sourcePage.sectionId === targetSectionId) return;

    const now = Date.now();
    const sourceSecId = sourcePage.sectionId;
    const remainingInSource = pages
      .filter((p) => p.deletedAt === null && p.sectionId === sourceSecId && p.id !== pageId)
      .sort((a, b) => a.order - b.order);

    let fallbackBlank: Page | null = null;
    if (remainingInSource.length === 0) {
      fallbackBlank = createNewPage(sourceSecId, 'Page 1', 0);
      pendingRef.current.pages.set(fallbackBlank.id, fallbackBlank);
    }

    const sourceReordered = remainingInSource.map((p, idx) => {
      const u = { ...p, order: idx, updatedAt: now };
      pendingRef.current.pages.set(u.id, u);
      return u;
    });

    const targetPages = pages
      .filter((p) => p.deletedAt === null && p.sectionId === targetSectionId)
      .sort((a, b) => a.order - b.order);

    const movedPage: Page = {
      ...sourcePage,
      sectionId: targetSectionId,
      order: targetPages.length,
      updatedAt: now,
    };
    pendingRef.current.pages.set(movedPage.id, movedPage);

    setPages((prev) => {
      const rest = prev.filter(
        (p) =>
          p.id !== pageId &&
          !(p.deletedAt === null && p.sectionId === sourceSecId),
      );
      return [
        ...rest,
        ...sourceReordered,
        ...(fallbackBlank ? [fallbackBlank] : []),
        movedPage,
      ];
    });

    updateSettings({
      activeNotebookId: targetSection.notebookId,
      activeSectionId: targetSectionId,
      activePageId: movedPage.id,
      recentPageIds: pushRecentId(settings.recentPageIds, movedPage.id),
    });
    // Persist structural move immediately so a quick refresh keeps the page in its new section
    window.setTimeout(() => void flushSave(), 20);
    setUndoToast({ message: `Moved “${movedPage.title}” to ${targetSection.title}.` });
  };

  // Clear content through shared undoable command system
  const handleConfirmClearPage = (scope: ClearScope) => {
    if (isReadOnly || !clearTargetPage) return;
    flushAllPendingTextEdits();
    const target = clearTargetPage;
    setClearTargetPage(null);

    const pageEls = elementsRef.current.filter((e) => e.pageId === target.id);
    const toRemove =
      scope === 'handwriting'
        ? pageEls.filter((e) => e.type === 'stroke')
        : pageEls;

    if (toRemove.length === 0) return;

    const cmd = new ClearElementsCommand(
      target.id,
      toRemove,
      scope === 'handwriting' ? 'Clear handwriting' : 'Clear page',
    );
    const result = undoManagerRef.current.execute(cmd, pageEls);

    const nextAll = [
      ...elementsRef.current.filter((e) => e.pageId !== target.id),
      ...result.elements,
    ];
    elementsRef.current = nextAll;
    setElements(nextAll);
    if (scope === 'everything') {
      setEditingTextId(null);
      setSelectedIds([]);
    }
    result.removedIds.forEach((id) => {
      pendingRef.current.elements.delete(id);
      pendingRef.current.deletedElementIds.add(id);
    });
    setHistoryRevision((r) => r + 1);
    scheduleSave();
  };

  // Commit ink stroke through shared undoable command system
  const handleCommitStroke = useCallback(
    (stroke: StrokeElement) => {
      if (isReadOnlyRef.current) return;
      const pageId = stroke.pageId;
      const currentPageEls = elementsRef.current.filter((e) => e.pageId === pageId);
      const cmd = new AddElementsCommand(
        pageId,
        [stroke],
        stroke.tool === 'highlighter' ? 'Highlight' : 'Write ink',
      );
      const result = undoManagerRef.current.execute(cmd, currentPageEls);

      const nextAll = [
        ...elementsRef.current.filter((e) => e.pageId !== pageId),
        ...result.elements,
      ];
      elementsRef.current = nextAll;
      setElements(nextAll);
      result.upserted.forEach((el) => {
        pendingRef.current.deletedElementIds.delete(el.id);
        pendingRef.current.elements.set(el.id, el);
      });
      setHistoryRevision((r) => r + 1);
      scheduleSave();
    },
    [scheduleSave],
  );

  // Commit single shape element
  const handleCommitShape = useCallback(
    (shape: ShapeElement) => {
      if (isReadOnlyRef.current) return;
      const pageId = shape.pageId;
      const currentPageEls = elementsRef.current.filter((e) => e.pageId === pageId);
      const cmd = new AddElementsCommand(pageId, [shape], 'Draw shape');
      const result = undoManagerRef.current.execute(cmd, currentPageEls);

      const nextAll = [
        ...elementsRef.current.filter((e) => e.pageId !== pageId),
        ...result.elements,
      ];
      elementsRef.current = nextAll;
      setElements(nextAll);
      result.upserted.forEach((el) => {
        pendingRef.current.deletedElementIds.delete(el.id);
        pendingRef.current.elements.set(el.id, el);
      });
      setHistoryRevision((r) => r + 1);
      scheduleSave();
    },
    [scheduleSave],
  );

  // Commit multiple elements at once (e.g., protractor angle baseline+ray, paste, or inserted objects)
  const handleCommitElements = useCallback(
    (added: PageElement[], label: string) => {
      if (isReadOnlyRef.current || !activePage || added.length === 0) return;
      const pageId = activePage.id;
      const currentPageEls = elementsRef.current.filter((e) => e.pageId === pageId);
      const cmd = new AddElementsCommand(pageId, added, label);
      const result = undoManagerRef.current.execute(cmd, currentPageEls);

      const nextAll = [
        ...elementsRef.current.filter((e) => e.pageId !== pageId),
        ...result.elements,
      ];
      elementsRef.current = nextAll;
      setElements(nextAll);
      result.upserted.forEach((el) => {
        pendingRef.current.deletedElementIds.delete(el.id);
        pendingRef.current.elements.set(el.id, el);
      });
      setHistoryRevision((r) => r + 1);
      scheduleSave();
    },
    [activePage, scheduleSave],
  );

  // Commit recognized shape: push raw stroke first then replace with shape so Undo returns the hand-drawn original
  const handleCommitRecognizedShape = useCallback(
    (rawStroke: StrokeElement, shape: ShapeElement) => {
      if (isReadOnlyRef.current) return;
      const pageId = rawStroke.pageId;
      const currentPageEls = elementsRef.current.filter((e) => e.pageId === pageId);
      const step1 = undoManagerRef.current.execute(
        new AddElementsCommand(pageId, [rawStroke], 'Hand-drawn stroke'),
        currentPageEls,
      );
      const step2 = undoManagerRef.current.execute(
        new ReplaceElementsCommand(pageId, [rawStroke], [shape], 'Recognize shape'),
        step1.elements,
      );

      const nextAll = [
        ...elementsRef.current.filter((e) => e.pageId !== pageId),
        ...step2.elements,
      ];
      elementsRef.current = nextAll;
      setElements(nextAll);
      pendingRef.current.deletedElementIds.delete(shape.id);
      pendingRef.current.elements.set(shape.id, shape);
      setHistoryRevision((r) => r + 1);
      scheduleSave();
    },
    [scheduleSave],
  );

  // Commit element replacement (move, resize, rotate, group, ungroup, re-style, delete, edit text/math)
  const handleUpdateElements = useCallback(
    (removed: PageElement[], added: PageElement[], label: string) => {
      if (isReadOnlyRef.current || !activePage) return;
      const pageId = activePage.id;
      const currentPageEls = elementsRef.current.filter((e) => e.pageId === pageId);
      const cmd = new ReplaceElementsCommand(pageId, removed, added, label);
      const result = undoManagerRef.current.execute(cmd, currentPageEls);

      const nextAll = [
        ...elementsRef.current.filter((e) => e.pageId !== pageId),
        ...result.elements,
      ];
      elementsRef.current = nextAll;
      setElements(nextAll);
      result.upserted.forEach((el) => {
        pendingRef.current.deletedElementIds.delete(el.id);
        pendingRef.current.elements.set(el.id, el);
      });
      result.removedIds.forEach((id) => {
        pendingRef.current.elements.delete(id);
        pendingRef.current.deletedElementIds.add(id);
      });
      setHistoryRevision((r) => r + 1);
      scheduleSave();
    },
    [activePage, scheduleSave],
  );

  // Commit eraser change (whole-stroke delete, object erase, or partial split) through shared undoable command system
  const handleCommitErase = useCallback(
    (removed: PageElement[], added: StrokeElement[]) => {
      handleUpdateElements(removed, added, 'Erase');
    },
    [handleUpdateElements],
  );

  // Selection action helpers (Cut, Copy, Paste, Duplicate, Delete, Group, Ungroup, Re-style)
  const selectedElements = useMemo(() => {
    const idSet = new Set(selectedIds);
    return activePageElements.filter((el) => idSet.has(el.id));
  }, [activePageElements, selectedIds]);

  const handleDeleteSelection = useCallback(() => {
    if (isReadOnly || selectedElements.length === 0) return;
    handleUpdateElements(selectedElements, [], 'Delete selection');
    setSelectedIds([]);
  }, [handleUpdateElements, isReadOnly, selectedElements]);

  const handleCopySelection = useCallback(() => {
    if (selectedElements.length === 0) return;
    setClipboardElements(selectedElements.map((el) => structuredClone(el)));
  }, [selectedElements]);

  const handleCutSelection = useCallback(() => {
    if (isReadOnly || selectedElements.length === 0) return;
    setClipboardElements(selectedElements.map((el) => structuredClone(el)));
    handleUpdateElements(selectedElements, [], 'Cut selection');
    setSelectedIds([]);
  }, [handleUpdateElements, isReadOnly, selectedElements]);

  const handlePasteSelection = useCallback(() => {
    if (isReadOnly || !activePage || clipboardElements.length === 0) return;
    const maxLayer = activePageElements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
    const pasted = cloneElementsWithOffset(clipboardElements, 22, 22, maxLayer).map((el) => ({
      ...el,
      pageId: activePage.id,
    }));
    handleCommitElements(pasted, 'Paste');
    setSelectedIds(pasted.map((el) => el.id));
  }, [activePage, activePageElements, clipboardElements, handleCommitElements, isReadOnly]);

  const handleDuplicateSelection = useCallback(() => {
    if (isReadOnly || !activePage || selectedElements.length === 0) return;
    const maxLayer = activePageElements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
    const cloned = cloneElementsWithOffset(selectedElements, 22, 22, maxLayer);
    handleCommitElements(cloned, 'Duplicate');
    setSelectedIds(cloned.map((el) => el.id));
  }, [activePage, activePageElements, handleCommitElements, isReadOnly, selectedElements]);

  const handleGroupSelection = useCallback(() => {
    if (isReadOnly || selectedElements.length < 2) return;
    const gid = crypto.randomUUID();
    const now = Date.now();
    const updated = selectedElements.map((el) => ({
      ...el,
      groupId: gid,
      updatedAt: now,
    }));
    handleUpdateElements(selectedElements, updated, 'Group');
  }, [handleUpdateElements, isReadOnly, selectedElements]);

  const handleUngroupSelection = useCallback(() => {
    if (isReadOnly || selectedElements.length === 0) return;
    const grouped = selectedElements.filter((el) => el.groupId !== null);
    if (grouped.length === 0) return;
    const now = Date.now();
    const updated = grouped.map((el) => ({
      ...el,
      groupId: null,
      updatedAt: now,
    }));
    handleUpdateElements(grouped, updated, 'Ungroup');
  }, [handleUpdateElements, isReadOnly, selectedElements]);

  const handleRecolourSelection = useCallback(
    (colour: string) => {
      if (isReadOnly || selectedElements.length === 0) return;
      const now = Date.now();
      const updated = selectedElements.map((el) => {
        if (el.type === 'stroke') {
          return { ...el, colour, updatedAt: now };
        }
        if (el.type === 'shape') {
          return { ...el, strokeColour: colour, updatedAt: now };
        }
        return el;
      });
      handleUpdateElements(selectedElements, updated, 'Change colour');
    },
    [handleUpdateElements, isReadOnly, selectedElements],
  );

  const handleResizeStrokeThickness = useCallback(
    (width: number) => {
      if (isReadOnly || selectedElements.length === 0) return;
      const now = Date.now();
      const updated = selectedElements.map((el) => {
        if (el.type === 'stroke') {
          return { ...el, width, updatedAt: now };
        }
        if (el.type === 'shape') {
          return { ...el, strokeWidth: width, updatedAt: now };
        }
        return el;
      });
      handleUpdateElements(selectedElements, updated, 'Change thickness');
    },
    [handleUpdateElements, isReadOnly, selectedElements],
  );

  // Undo & Redo for active page (always flushes live typing first so typing & ink share one chronological stack)
  const handleUndo = useCallback(() => {
    if (isReadOnlyRef.current || !activePage) return;
    flushAllPendingTextEdits();
    const currentPageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
    const result = undoManagerRef.current.undo(activePage.id, currentPageEls);
    if (!result) return;

    const validIds = new Set(result.elements.map((e) => e.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
    if (editingTextId && !validIds.has(editingTextId)) {
      setEditingTextId(null);
    }
    const nextAll = [
      ...elementsRef.current.filter((e) => e.pageId !== activePage.id),
      ...result.elements,
    ];
    elementsRef.current = nextAll;
    setElements(nextAll);
    result.upserted.forEach((el) => {
      pendingRef.current.deletedElementIds.delete(el.id);
      pendingRef.current.elements.set(el.id, el);
    });
    result.removedIds.forEach((id) => {
      pendingRef.current.elements.delete(id);
      pendingRef.current.deletedElementIds.add(id);
    });
    setHistoryRevision((r) => r + 1);
    scheduleSave();
  }, [activePage, editingTextId, flushAllPendingTextEdits, scheduleSave]);

  const handleRedo = useCallback(() => {
    if (isReadOnlyRef.current || !activePage) return;
    flushAllPendingTextEdits();
    const currentPageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
    const result = undoManagerRef.current.redo(activePage.id, currentPageEls);
    if (!result) return;

    const validIds = new Set(result.elements.map((e) => e.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
    const nextAll = [
      ...elementsRef.current.filter((e) => e.pageId !== activePage.id),
      ...result.elements,
    ];
    elementsRef.current = nextAll;
    setElements(nextAll);
    result.upserted.forEach((el) => {
      pendingRef.current.deletedElementIds.delete(el.id);
      pendingRef.current.elements.set(el.id, el);
    });
    result.removedIds.forEach((id) => {
      pendingRef.current.elements.delete(id);
      pendingRef.current.deletedElementIds.add(id);
    });
    setHistoryRevision((r) => r + 1);
    scheduleSave();
  }, [activePage, flushAllPendingTextEdits, scheduleSave]);

  // Day 5: Rich Text, Tables, Links, Bookmarks, Page Breaks & Equations
  const handleCommitTextContent = useCallback(
    (
      elementId: string,
      nextJson: Record<string, unknown>,
      nextPlainText: string,
      label = 'Edit text',
    ) => {
      if (isReadOnlyRef.current) return;
      const orig = elementsRef.current.find(
        (el): el is TextElement => el.type === 'text' && el.id === elementId,
      );
      if (!orig) return;
      const updated: TextElement = {
        ...orig,
        contentJson: nextJson,
        plainText: nextPlainText,
        updatedAt: Date.now(),
      };
      handleUpdateElements([orig], [updated], label);
    },
    [handleUpdateElements],
  );

  const handleUpdateTextBoxStyle = useCallback(
    (
      elementId: string,
      patch: Partial<
        Pick<TextElement, 'backgroundColour' | 'direction' | 'lineSpacing' | 'paragraphSpacing'>
      >,
      label: string,
    ) => {
      if (isReadOnlyRef.current) return;
      const orig = elementsRef.current.find(
        (el): el is TextElement => el.type === 'text' && el.id === elementId,
      );
      if (!orig) return;
      handleUpdateElements([orig], [{ ...orig, ...patch, updatedAt: Date.now() }], label);
    },
    [handleUpdateElements],
  );

  const handleDeleteObjectElement = useCallback(
    (el: PageElement) => {
      if (isReadOnlyRef.current) return;
      if (editingTextId === el.id) setEditingTextId(null);
      setSelectedIds((prev) => prev.filter((id) => id !== el.id));
      handleUpdateElements([el], [], 'Delete item');
    },
    [editingTextId, handleUpdateElements],
  );

  const handleCreateTextBox = useCallback(
    (initialText?: string, atPt?: Point2D, initialDoc?: Record<string, unknown>) => {
      if (isReadOnlyRef.current || !activePage) return;
      const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
      const dims = getPageDimensions(activePage, pageEls);
      const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const existingTextCount = pageEls.filter(
        (e) => e.type === 'text' || e.type === 'equation',
      ).length;

      const defaultX = atPt
        ? Math.max(16, Math.min(dims.width - 200, atPt.x))
        : 64 + (existingTextCount % 3) * 28;
      const vp = getViewport(activePage.id);
      const visibleTop = Math.round(vp.scrollTop / (vp.zoom || 1));
      const defaultY = atPt
        ? Math.max(16, atPt.y - 14)
        : Math.max(48, visibleTop + 72 + (existingTextCount % 5) * 44);

      const contentJson = initialDoc ?? createEmptyTextDocJson(initialText ?? '');
      const plainText = initialDoc ? extractPlainTextFromJson(initialDoc) : (initialText ?? '');
      const now = Date.now();
      const tb: TextElement = {
        id: crypto.randomUUID(),
        type: 'text',
        pageId: activePage.id,
        position: { x: defaultX, y: defaultY },
        size: { width: initialDoc ? 480 : 340, height: initialDoc ? 140 : 88 },
        rotation: 0,
        layerOrder: maxLayer + 1,
        groupId: null,
        createdAt: now,
        updatedAt: now,
        contentJson,
        plainText,
        backgroundColour: 'transparent',
        direction: 'ltr',
        lineSpacing: 1.4,
        paragraphSpacing: 6,
      };
      handleCommitElements([tb], initialDoc ? 'Insert table' : 'Add text box');
      setSelectedIds([tb.id]);
      setEditingTextId(tb.id);
      if (settings.activeTool !== 'select' && settings.activeTool !== 'text') {
        updateSettings({ activeTool: 'text' });
      }
    },
    [activePage, getViewport, handleCommitElements, settings.activeTool, updateSettings],
  );

  const activeTextElement = useMemo(() => {
    if (editingTextId) {
      const found = activePageElements.find(
        (e): e is TextElement => e.type === 'text' && e.id === editingTextId,
      );
      if (found) return found;
    }
    for (const id of selectedIds) {
      const found = activePageElements.find(
        (e): e is TextElement => e.type === 'text' && e.id === id,
      );
      if (found) return found;
    }
    return null;
  }, [activePageElements, editingTextId, selectedIds]);

  const activeTiptapEditor = useMemo(() => {
    void editorRevision;
    if (!activeTextElement) return null;
    return textHandlesRef.current.get(activeTextElement.id)?.editor ?? null;
  }, [activeTextElement, editorRevision]);

  const handleInsertTable = useCallback(
    (rows: number, cols: number) => {
      if (isReadOnlyRef.current) return;
      if (activeTextElement) {
        const handle = textHandlesRef.current.get(activeTextElement.id);
        if (handle) {
          setEditingTextId(activeTextElement.id);
          handle.editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
          window.setTimeout(() => handle.flushPending(), 25);
          return;
        }
      }
      handleCreateTextBox(undefined, undefined, createTableDocJson(rows, cols));
    },
    [activeTextElement, handleCreateTextBox],
  );

  const handleInsertLink = useCallback(
    (href: string, label: string) => {
      if (isReadOnlyRef.current) return;
      if (activeTextElement) {
        const handle = textHandlesRef.current.get(activeTextElement.id);
        if (handle) {
          const ed = handle.editor;
          const { from, to } = ed.state.selection;
          setEditingTextId(activeTextElement.id);
          if (from < to) {
            ed.chain().focus().extendMarkRange('link').setLink({ href }).run();
          } else {
            ed.chain()
              .focus()
              .insertContent({
                type: 'text',
                text: `${label} `,
                marks: [
                  {
                    type: 'link',
                    attrs: { href, target: '_blank', rel: 'noopener noreferrer' },
                  },
                ],
              })
              .run();
          }
          window.setTimeout(() => handle.flushPending(), 25);
          return;
        }
      }
      const linkDoc: Record<string, unknown> = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: label,
                marks: [
                  {
                    type: 'link',
                    attrs: { href, target: '_blank', rel: 'noopener noreferrer' },
                  },
                ],
              },
            ],
          },
        ],
      };
      handleCreateTextBox(undefined, undefined, linkDoc);
    },
    [activeTextElement, handleCreateTextBox],
  );

  const handleInsertTextAtCursor = useCallback(
    (text: string) => {
      if (isReadOnlyRef.current) return;
      if (activeTextElement) {
        const handle = textHandlesRef.current.get(activeTextElement.id);
        if (handle) {
          setEditingTextId(activeTextElement.id);
          handle.editor.chain().focus().insertContent(text).run();
          window.setTimeout(() => handle.flushPending(), 25);
          return;
        }
      }
      handleCreateTextBox(text);
    },
    [activeTextElement, handleCreateTextBox],
  );

  const handleAddBookmark = useCallback(
    (label: string) => {
      if (isReadOnlyRef.current || !activePage) return;
      const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
      const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const vp = getViewport(activePage.id);
      const y = Math.max(36, Math.round(vp.scrollTop / (vp.zoom || 1)) + 72);
      const now = Date.now();
      const bm: BookmarkElement = {
        id: crypto.randomUUID(),
        type: 'bookmark',
        pageId: activePage.id,
        position: { x: 24, y },
        size: { width: 170, height: 32 },
        rotation: 0,
        layerOrder: maxLayer + 1,
        groupId: null,
        createdAt: now,
        updatedAt: now,
        label,
        colour: settings.customAccent || '#2253C8',
      };
      handleCommitElements([bm], 'Add bookmark');
      setSelectedIds([bm.id]);
    },
    [activePage, getViewport, handleCommitElements, settings.customAccent],
  );

  const handleJumpToBookmark = useCallback((bm: BookmarkElement) => {
    setJumpToYSignal({ y: bm.position.y, key: Date.now() });
    setSelectedIds([bm.id]);
  }, []);

  const handleInsertPageBreak = useCallback(() => {
    if (isReadOnlyRef.current || !activePage) return;
    const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
    const dims = getPageDimensions(activePage, pageEls);
    const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
    const vp = getViewport(activePage.id);
    const y = Math.max(120, Math.round(vp.scrollTop / (vp.zoom || 1)) + 220);
    const now = Date.now();
    const pb: PageBreakElement = {
      id: crypto.randomUUID(),
      type: 'page-break',
      pageId: activePage.id,
      position: { x: 0, y },
      size: { width: dims.width, height: 24 },
      rotation: 0,
      layerOrder: maxLayer + 1,
      groupId: null,
      createdAt: now,
      updatedAt: now,
      label: 'Page break',
    };
    handleCommitElements([pb], 'Insert page break');
    setSelectedIds([pb.id]);
  }, [activePage, getViewport, handleCommitElements]);

  const handleSaveEquation = useCallback(
    (latex: string, colour: string, fontSize: number) => {
      if (isReadOnlyRef.current || !activePage) return;
      const editing = equationModalState.editing;
      setEquationModalState({ open: false, editing: null });
      const now = Date.now();
      if (editing) {
        const orig =
          elementsRef.current.find(
            (e): e is EquationElement => e.type === 'equation' && e.id === editing.id,
          ) ?? editing;
        handleUpdateElements(
          [orig],
          [{ ...orig, latex, colour, fontSize, updatedAt: now }],
          'Edit equation',
        );
        setSelectedIds([orig.id]);
        return;
      }

      const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
      const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const eqCount = pageEls.filter((e) => e.type === 'equation').length;
      const vp = getViewport(activePage.id);
      const y = Math.max(60, Math.round(vp.scrollTop / (vp.zoom || 1)) + 90 + (eqCount % 4) * 56);
      const eq: EquationElement = {
        id: crypto.randomUUID(),
        type: 'equation',
        pageId: activePage.id,
        position: { x: 76 + (eqCount % 3) * 24, y },
        size: { width: 240, height: 82 },
        rotation: 0,
        layerOrder: maxLayer + 1,
        groupId: null,
        createdAt: now,
        updatedAt: now,
        latex,
        colour,
        fontSize,
      };
      handleCommitElements([eq], 'Insert equation');
      setSelectedIds([eq.id]);
      if (settings.activeTool !== 'select' && settings.activeTool !== 'text') {
        updateSettings({ activeTool: 'select' });
      }
    },
    [
      activePage,
      equationModalState.editing,
      getViewport,
      handleCommitElements,
      handleUpdateElements,
      settings.activeTool,
      updateSettings,
    ],
  );

  const handleSelectAllPage = useCallback(() => {
    if (activePageElements.length === 0) return;
    setSelectedIds(activePageElements.map((e) => e.id));
  }, [activePageElements]);

  const replaceInTiptapJson = useCallback(
    (
      node: Record<string, unknown>,
      query: string,
      replacement: string,
      replaceAllMatches: boolean,
      state: { count: number },
    ): Record<string, unknown> => {
      const cloned: Record<string, unknown> = { ...node };
      if (typeof cloned.text === 'string' && query.length > 0) {
        if (!replaceAllMatches && state.count >= 1) {
          return cloned;
        }
        const lowerText = cloned.text.toLowerCase();
        const lowerQuery = query.toLowerCase();
        if (lowerText.includes(lowerQuery)) {
          let result = '';
          let idx = 0;
          while (idx < cloned.text.length) {
            const matchIdx = cloned.text.toLowerCase().indexOf(lowerQuery, idx);
            if (matchIdx === -1 || (!replaceAllMatches && state.count >= 1)) {
              result += cloned.text.slice(idx);
              break;
            }
            result += cloned.text.slice(idx, matchIdx) + replacement;
            idx = matchIdx + query.length;
            state.count += 1;
          }
          cloned.text = result;
        }
      }
      if (Array.isArray(cloned.content)) {
        cloned.content = cloned.content.map((child) =>
          child && typeof child === 'object'
            ? replaceInTiptapJson(
                child as Record<string, unknown>,
                query,
                replacement,
                replaceAllMatches,
                state,
              )
            : child,
        );
      }
      return cloned;
    },
    [],
  );

  const handleReplaceNextOnPage = useCallback(
    (findText: string, replaceText: string): boolean => {
      if (isReadOnlyRef.current || !findText.trim()) return false;
      flushAllPendingTextEdits();
      const state = { count: 0 };
      const textBoxes = elementsRef.current.filter(
        (e): e is TextElement => e.type === 'text' && e.pageId === activePage?.id,
      );
      for (const tb of textBoxes) {
        const nextJson = replaceInTiptapJson(tb.contentJson, findText, replaceText, false, state);
        if (state.count > 0) {
          const nextPlain = extractPlainTextFromJson(nextJson);
          handleUpdateElements(
            [tb],
            [{ ...tb, contentJson: nextJson, plainText: nextPlain, updatedAt: Date.now() }],
            'Find and replace',
          );
          return true;
        }
      }
      return false;
    },
    [activePage?.id, flushAllPendingTextEdits, handleUpdateElements, replaceInTiptapJson],
  );

  const handleReplaceAllOnPage = useCallback(
    (findText: string, replaceText: string): number => {
      if (isReadOnlyRef.current || !findText.trim()) return 0;
      flushAllPendingTextEdits();
      const textBoxes = elementsRef.current.filter(
        (e): e is TextElement => e.type === 'text' && e.pageId === activePage?.id,
      );
      const removed: TextElement[] = [];
      const added: TextElement[] = [];
      for (const tb of textBoxes) {
        const state = { count: 0 };
        const nextJson = replaceInTiptapJson(tb.contentJson, findText, replaceText, true, state);
        if (state.count > 0) {
          removed.push(tb);
          added.push({
            ...tb,
            contentJson: nextJson,
            plainText: extractPlainTextFromJson(nextJson),
            updatedAt: Date.now(),
          });
        }
      }
      if (added.length > 0) {
        handleUpdateElements(removed, added, 'Replace all on page');
      }
      return added.length;
    },
    [activePage?.id, flushAllPendingTextEdits, handleUpdateElements, replaceInTiptapJson],
  );

  const activeBookmarks = useMemo(
    () =>
      activePageElements
        .filter((e): e is BookmarkElement => e.type === 'bookmark')
        .sort((a, b) => a.position.y - b.position.y),
    [activePageElements],
  );

  const findMatchCount = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!q) return 0;
    return activePageElements.filter(
      (e): e is TextElement => e.type === 'text' && e.plainText.toLowerCase().includes(q),
    ).length;
  }, [activePageElements, findQuery]);

  // Delete page / section / notebook (soft delete to Recycle bin)
  const handleConfirmDelete = () => {
    if (isReadOnly || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const now = Date.now();

    if (target.kind === 'page') {
      const page = target.item;
      const sectionPages = pages
        .filter((p) => p.deletedAt === null && p.sectionId === page.sectionId)
        .sort((a, b) => a.order - b.order);
      const idx = sectionPages.findIndex((p) => p.id === page.id);
      const remaining = sectionPages.filter((p) => p.id !== page.id);

      const deletedPage: Page = { ...page, deletedAt: now, updatedAt: now };
      pendingRef.current.pages.set(deletedPage.id, deletedPage);

      let autoCreatedBlank: Page | null = null;
      let nextActivePageId: string | null = null;

      if (remaining.length === 0) {
        // Deleting the only page creates a fresh blank one
        autoCreatedBlank = createNewPage(page.sectionId, 'Page 1', 0, {
          colour: '#FFFFFF',
          pattern: 'blank',
          spacing: Math.round(7.1 * UNITS_PER_MM * 100) / 100,
          lineColour: '#CBD5E1',
        });
        pendingRef.current.pages.set(autoCreatedBlank.id, autoCreatedBlank);
        nextActivePageId = autoCreatedBlank.id;
      } else {
        const neighbour = remaining[Math.min(idx, remaining.length - 1)];
        nextActivePageId = neighbour.id;
      }

      setPages((prev) => {
        const updated = prev.map((p) => (p.id === page.id ? deletedPage : p));
        return autoCreatedBlank ? [...updated, autoCreatedBlank] : updated;
      });

      if (page.sectionId === activeSection?.id && nextActivePageId) {
        updateSettings({ activePageId: nextActivePageId });
      } else {
        scheduleSave();
      }

      setUndoToast({
        message: `Moved “${page.title}” to Recycle bin.`,
        onUndo: () => {
          setUndoToast(null);
          const restoreTime = Date.now();
          const restored: Page = {
            ...deletedPage,
            deletedAt: null,
            updatedAt: restoreTime,
          };
          pendingRef.current.pages.set(restored.id, restored);
          setPages((prev) => prev.map((p) => (p.id === restored.id ? restored : p)));
          updateSettings({
            activeSectionId: restored.sectionId,
            activePageId: restored.id,
          });
        },
      });
    } else if (target.kind === 'section') {
      const sec = target.item;
      const deletedSec: Section = { ...sec, deletedAt: now, updatedAt: now };
      pendingRef.current.sections.set(deletedSec.id, deletedSec);

      const remainingSecs = activeSections.filter((s) => s.id !== sec.id);
      let fallbackSec: Section | null = null;
      let fallbackPage: Page | null = null;

      if (remainingSecs.length === 0 && activeNotebook) {
        fallbackSec = createNewSection(activeNotebook.id, 'General Notes', 0);
        fallbackPage = createNewPage(fallbackSec.id, 'Page 1', 0);
        pendingRef.current.sections.set(fallbackSec.id, fallbackSec);
        pendingRef.current.pages.set(fallbackPage.id, fallbackPage);
      }

      setSections((prev) => {
        const mapped = prev.map((s) => (s.id === sec.id ? deletedSec : s));
        return fallbackSec ? [...mapped, fallbackSec] : mapped;
      });
      if (fallbackPage) {
        setPages((prev) => [...prev, fallbackPage!]);
      }

      const nextSec = remainingSecs[0] ?? fallbackSec;
      const nextSecPages = nextSec
        ? pages
            .filter((p) => p.deletedAt === null && p.sectionId === nextSec.id)
            .sort((a, b) => a.order - b.order)
        : [];
      updateSettings({
        activeSectionId: nextSec?.id ?? null,
        activePageId: nextSecPages[0]?.id ?? fallbackPage?.id ?? null,
      });
    } else if (target.kind === 'notebook') {
      const nb = target.item;
      const deletedNb: Notebook = { ...nb, deletedAt: now, updatedAt: now };
      pendingRef.current.notebooks.set(deletedNb.id, deletedNb);

      const remainingNbs = activeNotebooks.filter((n) => n.id !== nb.id);
      let fallbackNb: Notebook | null = null;
      let fallbackSec: Section | null = null;
      let fallbackPage: Page | null = null;

      if (remainingNbs.length === 0) {
        fallbackNb = createNewNotebook('My Notebook', 0);
        fallbackSec = createNewSection(fallbackNb.id, 'General Notes', 0);
        fallbackPage = createNewPage(fallbackSec.id, 'Page 1', 0);
        pendingRef.current.notebooks.set(fallbackNb.id, fallbackNb);
        pendingRef.current.sections.set(fallbackSec.id, fallbackSec);
        pendingRef.current.pages.set(fallbackPage.id, fallbackPage);
      }

      setNotebooks((prev) => {
        const mapped = prev.map((n) => (n.id === nb.id ? deletedNb : n));
        return fallbackNb ? [...mapped, fallbackNb] : mapped;
      });
      if (fallbackSec) setSections((prev) => [...prev, fallbackSec!]);
      if (fallbackPage) setPages((prev) => [...prev, fallbackPage!]);

      const nextNb = remainingNbs[0] ?? fallbackNb;
      if (nextNb) {
        const nextSecs = sections
          .filter((s) => s.deletedAt === null && s.notebookId === nextNb.id)
          .sort((a, b) => a.order - b.order);
        const firstSec = nextSecs[0] ?? fallbackSec;
        const firstPages = firstSec
          ? pages
              .filter((p) => p.deletedAt === null && p.sectionId === firstSec.id)
              .sort((a, b) => a.order - b.order)
          : [];
        updateSettings({
          activeNotebookId: nextNb.id,
          activeSectionId: firstSec?.id ?? null,
          activePageId: firstPages[0]?.id ?? fallbackPage?.id ?? null,
        });
      }
    }
  };

  // Recycle bin restore & permanent delete
  const handleRestorePage = (pageId: string) => {
    if (isReadOnly) return;
    const target = pages.find((p) => p.id === pageId);
    if (!target) return;

    const now = Date.now();
    // Ensure parent section & notebook are also active if they were deleted
    const parentSec = sections.find((s) => s.id === target.sectionId);
    if (parentSec && parentSec.deletedAt !== null) {
      const restoredSec = { ...parentSec, deletedAt: null, updatedAt: now };
      pendingRef.current.sections.set(restoredSec.id, restoredSec);
      setSections((prev) => prev.map((s) => (s.id === restoredSec.id ? restoredSec : s)));
      const parentNb = notebooks.find((n) => n.id === parentSec.notebookId);
      if (parentNb && parentNb.deletedAt !== null) {
        const restoredNb = { ...parentNb, deletedAt: null, updatedAt: now };
        pendingRef.current.notebooks.set(restoredNb.id, restoredNb);
        setNotebooks((prev) => prev.map((n) => (n.id === restoredNb.id ? restoredNb : n)));
      }
    }

    const activeInSec = pages.filter(
      (p) => p.deletedAt === null && p.sectionId === target.sectionId,
    );
    const restored: Page = {
      ...target,
      deletedAt: null,
      order: activeInSec.length,
      updatedAt: now,
    };
    pendingRef.current.pages.set(restored.id, restored);
    setPages((prev) => prev.map((p) => (p.id === restored.id ? restored : p)));
    updateSettings({
      activeNotebookId: parentSec?.notebookId ?? settings.activeNotebookId,
      activeSectionId: target.sectionId,
      activePageId: restored.id,
    });
  };

  const handleRestoreSection = (sectionId: string) => {
    if (isReadOnly) return;
    const target = sections.find((s) => s.id === sectionId);
    if (!target) return;
    const now = Date.now();

    const parentNb = notebooks.find((n) => n.id === target.notebookId);
    if (parentNb && parentNb.deletedAt !== null) {
      const restoredNb = { ...parentNb, deletedAt: null, updatedAt: now };
      pendingRef.current.notebooks.set(restoredNb.id, restoredNb);
      setNotebooks((prev) => prev.map((n) => (n.id === restoredNb.id ? restoredNb : n)));
    }

    const restoredSec = { ...target, deletedAt: null, updatedAt: now };
    pendingRef.current.sections.set(restoredSec.id, restoredSec);
    setSections((prev) => prev.map((s) => (s.id === restoredSec.id ? restoredSec : s)));
    const firstSecPage = pages
      .filter((p) => p.deletedAt === null && p.sectionId === restoredSec.id)
      .sort((a, b) => a.order - b.order)[0];
    updateSettings({
      activeNotebookId: target.notebookId,
      activeSectionId: restoredSec.id,
      ...(firstSecPage ? { activePageId: firstSecPage.id } : {}),
    });
  };

  const handleRestoreNotebook = (notebookId: string) => {
    if (isReadOnly) return;
    const target = notebooks.find((n) => n.id === notebookId);
    if (!target) return;
    const restoredNb = { ...target, deletedAt: null, updatedAt: Date.now() };
    pendingRef.current.notebooks.set(restoredNb.id, restoredNb);
    setNotebooks((prev) => prev.map((n) => (n.id === restoredNb.id ? restoredNb : n)));
    selectNotebook(restoredNb.id);
  };

  const handlePermanentDeletePage = (pageId: string) => {
    if (isReadOnly) return;
    const elIds = elements.filter((e) => e.pageId === pageId).map((e) => e.id);
    elIds.forEach((id) => {
      pendingRef.current.elements.delete(id);
      pendingRef.current.deletedElementIds.add(id);
    });
    pendingRef.current.pages.delete(pageId);
    pendingRef.current.permDeletedPages.add(pageId);

    setElements((prev) => prev.filter((e) => e.pageId !== pageId));
    setPages((prev) => prev.filter((p) => p.id !== pageId));
    scheduleSave();
  };

  const handlePermanentDeleteSection = (sectionId: string) => {
    if (isReadOnly) return;
    const childPages = pages.filter((p) => p.sectionId === sectionId);
    childPages.forEach((p) => {
      const elIds = elements.filter((e) => e.pageId === p.id).map((e) => e.id);
      elIds.forEach((id) => {
        pendingRef.current.elements.delete(id);
        pendingRef.current.deletedElementIds.add(id);
      });
      pendingRef.current.pages.delete(p.id);
      pendingRef.current.permDeletedPages.add(p.id);
    });
    pendingRef.current.sections.delete(sectionId);
    pendingRef.current.permDeletedSections.add(sectionId);

    const childPageSet = new Set(childPages.map((p) => p.id));
    setElements((prev) => prev.filter((e) => !childPageSet.has(e.pageId)));
    setPages((prev) => prev.filter((p) => p.sectionId !== sectionId));
    setSections((prev) => prev.filter((s) => s.id !== sectionId));
    scheduleSave();
  };

  const handlePermanentDeleteNotebook = (notebookId: string) => {
    if (isReadOnly) return;
    const childSecs = sections.filter((s) => s.notebookId === notebookId);
    const childSecIds = new Set(childSecs.map((s) => s.id));
    const childPages = pages.filter((p) => childSecIds.has(p.sectionId));
    const childPageIds = new Set(childPages.map((p) => p.id));

    elements
      .filter((e) => childPageIds.has(e.pageId))
      .forEach((e) => {
        pendingRef.current.elements.delete(e.id);
        pendingRef.current.deletedElementIds.add(e.id);
      });
    childPages.forEach((p) => {
      pendingRef.current.pages.delete(p.id);
      pendingRef.current.permDeletedPages.add(p.id);
    });
    childSecs.forEach((s) => {
      pendingRef.current.sections.delete(s.id);
      pendingRef.current.permDeletedSections.add(s.id);
    });
    pendingRef.current.notebooks.delete(notebookId);
    pendingRef.current.permDeletedNotebooks.add(notebookId);

    setElements((prev) => prev.filter((e) => !childPageIds.has(e.pageId)));
    setPages((prev) => prev.filter((p) => !childSecIds.has(p.sectionId)));
    setSections((prev) => prev.filter((s) => s.notebookId !== notebookId));
    setNotebooks((prev) => prev.filter((n) => n.id !== notebookId));
    scheduleSave();
  };

  // Paper, Size, Orientation & Template updates on active page (non-destructive)
  const handlePaperConfigChange = (patch: Partial<PaperConfig>) => {
    if (isReadOnly || !activePage) return;
    const now = Date.now();
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== activePage.id) return p;
        const updated: Page = {
          ...p,
          paper: { ...p.paper, ...patch },
          updatedAt: now,
        };
        pendingRef.current.pages.set(updated.id, updated);
        return updated;
      }),
    );
    if (patch.colour !== undefined) {
      const inkPatch = getAutoContrastInkPatch(patch.colour);
      if (Object.keys(inkPatch).length > 0) {
        updateSettings(inkPatch);
        return;
      }
    }
    scheduleSave();
  };

  const handlePageSizeOrientationChange = (
    nextSize: PageSizePreset,
    nextOrientation: PageOrientation,
    customW?: number,
    customH?: number,
  ) => {
    if (isReadOnly || !activePage) return;
    const now = Date.now();
    const nextWidth =
      nextSize === 'custom'
        ? customW ?? activePage.customWidth ?? PAGE_SIZES.A4.width
        : activePage.customWidth;
    const nextHeight =
      nextSize === 'custom'
        ? customH ?? activePage.customHeight ?? PAGE_SIZES.A4.height
        : activePage.customHeight;

    const previewPage: Page = {
      ...activePage,
      size: nextSize,
      orientation: nextOrientation,
      customWidth: nextWidth,
      customHeight: nextHeight,
      updatedAt: now,
    };
    const nextDims = getPageDimensions(previewPage, activePageElements);

    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== activePage.id) return p;
        pendingRef.current.pages.set(previewPage.id, previewPage);
        return previewPage;
      }),
    );
    scheduleSave();

    // Check if existing content falls outside the new bounds (never delete content!)
    if (nextSize !== 'infinite' && activePageElements.length > 0) {
      const bounds = getElementsBounds(activePageElements);
      if (
        bounds &&
        (bounds.x < 0 ||
          bounds.y < 0 ||
          bounds.x + bounds.width > nextDims.width ||
          bounds.y + bounds.height > nextDims.height)
      ) {
        setBoundsWarningModal({
          pageId: activePage.id,
          newWidth: nextDims.width,
          newHeight: nextDims.height,
          label: `${nextSize === 'custom' ? 'Custom size' : nextSize} (${nextOrientation})`,
        });
      }
    }
  };

  const handleScaleContentToFitBounds = () => {
    if (!boundsWarningModal || !activePage || boundsWarningModal.pageId !== activePage.id) {
      setBoundsWarningModal(null);
      return;
    }
    const pageEls = elements.filter((e) => e.pageId === activePage.id);
    const bounds = getElementsBounds(pageEls);
    if (!bounds) {
      setBoundsWarningModal(null);
      return;
    }
    const pad = 24;
    const availW = Math.max(40, boundsWarningModal.newWidth - pad * 2);
    const availH = Math.max(40, boundsWarningModal.newHeight - pad * 2);
    const scale = Math.min(1, availW / Math.max(1, bounds.width), availH / Math.max(1, bounds.height));
    const targetW = bounds.width * scale;
    const targetH = bounds.height * scale;
    const targetBox = {
      x: pad,
      y: pad,
      width: targetW,
      height: targetH,
    };
    const scaled = scaleElementsFromBounds(pageEls, bounds, targetBox, pageEls);
    handleUpdateElements(pageEls, scaled, 'Scale content to fit page');
    setBoundsWarningModal(null);
  };

  const handleApplyTemplate = (templateId: PageTemplateId, paperPatch: Partial<PaperConfig>) => {
    if (isReadOnly || !activePage) return;
    const now = Date.now();
    const nextColour = paperPatch.colour ?? activePage.paper.colour;
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== activePage.id) return p;
        const updated: Page = {
          ...p,
          template: templateId,
          paper: { ...p.paper, ...paperPatch },
          updatedAt: now,
        };
        pendingRef.current.pages.set(updated.id, updated);
        return updated;
      }),
    );
    const inkPatch = getAutoContrastInkPatch(nextColour);
    if (Object.keys(inkPatch).length > 0) {
      updateSettings(inkPatch);
    } else {
      scheduleSave();
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setUndoToast({
        message: 'Browser full screen is restricted inside embedded frames.',
      });
    }
  };

  const handleSaveFavouritePen = () => {
    const tool = settings.activePenStyle ?? 'ballpoint';
    const styleLabel = PEN_STYLE_OPTIONS.find((s) => s.id === tool)?.label ?? 'Pen';
    const preset: FavouritePenPreset = {
      id: crypto.randomUUID(),
      label: `${styleLabel} (${Math.round(settings.defaultPenWidth * 10) / 10})`,
      tool,
      colour: settings.defaultPenColour,
      width: settings.defaultPenWidth,
      opacity: settings.penOpacity ?? 1,
      pressureSensitivity: settings.penPressureSensitivity ?? 0.75,
      smoothing: settings.penSmoothing ?? 0.55,
    };
    const nextList = [...(settings.favouritePens ?? []), preset];
    updateSettings({ favouritePens: nextList });
  };

  const handleApplyFavouritePen = (fav: FavouritePenPreset) => {
    updateSettings({
      activeTool: 'pen',
      activePenStyle: fav.tool,
      defaultPenColour: fav.colour,
      defaultPenWidth: fav.width,
      penOpacity: fav.opacity,
      penPressureSensitivity: fav.pressureSensitivity,
      penSmoothing: fav.smoothing,
    });
  };

  const handleRemoveFavouritePen = (id: string) => {
    const nextList = (settings.favouritePens ?? []).filter((f) => f.id !== id);
    updateSettings({ favouritePens: nextList });
  };

  // Global keyboard shortcuts (Undo/Redo, Cut/Copy/Paste/Duplicate/Group/Delete + PageUp/PageDown)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if ((key === 'z' && e.shiftKey) || key === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (key === 'c') {
          e.preventDefault();
          handleCopySelection();
          return;
        }
        if (key === 'x') {
          e.preventDefault();
          handleCutSelection();
          return;
        }
        if (key === 'v') {
          e.preventDefault();
          handlePasteSelection();
          return;
        }
        if (key === 'd') {
          e.preventDefault();
          handleDuplicateSelection();
          return;
        }
        if (key === 'g' && !e.shiftKey) {
          e.preventDefault();
          handleGroupSelection();
          return;
        }
        if (key === 'g' && e.shiftKey) {
          e.preventDefault();
          handleUngroupSelection();
          return;
        }
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelection();
        return;
      }

      if (e.key === 'Escape' && selectedIds.length > 0) {
        setSelectedIds([]);
        return;
      }

      if (e.key === 'PageUp' && activePage) {
        e.preventDefault();
        const idx = activePages.findIndex((p) => p.id === activePage.id);
        if (idx > 0) selectPage(activePages[idx - 1].id);
      } else if (e.key === 'PageDown' && activePage) {
        e.preventDefault();
        const idx = activePages.findIndex((p) => p.id === activePage.id);
        if (idx >= 0 && idx < activePages.length - 1) {
          selectPage(activePages[idx + 1].id);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activePage,
    activePages,
    handleCopySelection,
    handleCutSelection,
    handleDeleteSelection,
    handleDuplicateSelection,
    handleGroupSelection,
    handlePasteSelection,
    handleRedo,
    handleUndo,
    handleUngroupSelection,
    selectPage,
    selectedIds.length,
  ]);

  // Auto-dismiss undo toast after 8 seconds
  useEffect(() => {
    if (!undoToast) return;
    const timer = window.setTimeout(() => setUndoToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--ink-desk)] text-[var(--ink-text)]">
        <div className="rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] px-6 py-4 text-sm shadow-sm">
          Opening {APP_NAME} workspace…
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--ink-desk)] p-6 text-[var(--ink-text)]">
        <div className="max-w-md rounded-xl border border-[var(--ink-danger)]/40 bg-[var(--ink-surface)] p-6 shadow-lg">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-danger)]" />
            <div>
              <h1 className="text-base font-semibold">Unable to open {APP_NAME}</h1>
              <p className="mt-1.5 text-sm text-[var(--ink-text-muted)]">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadFromStorage()}
                className="mt-4 rounded-lg bg-[var(--ink-accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeViewport = activePage
    ? getViewport(activePage.id)
    : { scrollLeft: 0, scrollTop: 0, zoom: 1 };

  const canUndo = activePage ? undoManagerRef.current.canUndo(activePage.id) : false;
  const canRedo = activePage ? undoManagerRef.current.canRedo(activePage.id) : false;
  const undoLabel = activePage ? undoManagerRef.current.getUndoLabel(activePage.id) : null;
  const redoLabel = activePage ? undoManagerRef.current.getRedoLabel(activePage.id) : null;

  const menus: { id: ActiveMenu; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'insert', label: 'Insert' },
    { id: 'draw', label: 'Draw' },
    { id: 'view', label: 'View' },
    { id: 'page', label: 'Page' },
    { id: 'history', label: 'History' },
    { id: 'settings', label: 'Settings' },
  ];

  const themeOptions: { id: ThemePreset; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
    { id: 'blue', label: 'Blue' },
    { id: 'purple', label: 'Purple' },
    { id: 'neutral', label: 'Neutral' },
    { id: 'system', label: 'Follow system' },
  ];

  const compact = (settings.interfaceDensity ?? 'comfortable') === 'compact';
  const ribbonVisible = settings.ribbonVisible ?? true;
  const drawingBarVisible = settings.drawingBarVisible ?? true;
  const propertiesBarVisible = settings.propertiesBarVisible ?? true;
  const statusBarVisible = settings.statusBarVisible ?? true;

  const commitTypedZoom = () => {
    if (!activePage) return;
    const parsed = parseFloat(zoomInputDraft);
    if (!Number.isFinite(parsed)) {
      setZoomInputDraft(String(activeZoomPercent));
      return;
    }
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(parsed) / 100));
    handleViewportChange(activePage.id, { zoom: clamped });
    setZoomInputDraft(String(Math.round(clamped * 100)));
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--ink-desk)] text-[var(--ink-text)]">
      {/* Top Bar: | name | notebook title | menus | undo redo | save status | */}
      <header
        className={`flex shrink-0 items-center justify-between gap-4 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 ${
          compact ? 'h-10' : 'h-12'
        }`}
      >
        {/* Left: Sidebar toggle + App name + Editable notebook title */}
        <div className="flex min-w-0 items-center gap-2.5">
          {!settings.sidebarOpen && (
            <button
              type="button"
              onClick={() => updateSettings({ sidebarOpen: true })}
              title="Open sidebar"
              aria-label="Open sidebar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <div className="flex shrink-0 items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--ink-accent)]" />
            <span className="text-base font-bold tracking-tight whitespace-nowrap">
              {APP_NAME}
            </span>
          </div>

          <span aria-hidden="true" className="text-[var(--ink-border)]">
            |
          </span>

          {activeNotebook && (
            editingNotebookTitle && !isReadOnly ? (
              <input
                type="text"
                value={notebookTitleDraft}
                autoFocus
                onChange={(e) => setNotebookTitleDraft(e.target.value)}
                onBlur={() => {
                  const trimmed = notebookTitleDraft.trim();
                  if (trimmed.length > 0) {
                    handleRenameNotebook(activeNotebook.id, trimmed);
                  }
                  setEditingNotebookTitle(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const trimmed = notebookTitleDraft.trim();
                    if (trimmed.length > 0) {
                      handleRenameNotebook(activeNotebook.id, trimmed);
                    }
                    setEditingNotebookTitle(false);
                  }
                  if (e.key === 'Escape') setEditingNotebookTitle(false);
                }}
                aria-label="Notebook title"
                className="w-40 rounded border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-2 py-1 text-sm font-medium focus:outline-none"
              />
            ) : (
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  setNotebookTitleDraft(activeNotebook.title);
                  setEditingNotebookTitle(true);
                }}
                title="Click to rename notebook"
                className="group flex max-w-[180px] items-center gap-1.5 truncate rounded px-2 py-1 text-sm font-medium text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)] disabled:cursor-default"
              >
                <span className="truncate">{activeNotebook.title}</span>
                {!isReadOnly && (
                  <Pencil className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
                )}
              </button>
            )
          )}
        </div>

        {/* Center: Working menus only */}
        <nav aria-label="Workspace menus" className="flex items-center gap-1 overflow-x-auto">
          {menus.map((m) => {
            const isActive = activeMenu === m.id && ribbonVisible;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveMenu(m.id);
                  if (!ribbonVisible) updateSettings({ ribbonVisible: true });
                }}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[var(--ink-accent)] text-white'
                    : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Undo / Redo + Save status */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-0.5 border-r border-[var(--ink-border)] pr-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={isReadOnly || !canUndo}
              title={undoLabel ? `Undo ${undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
              aria-label="Undo"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)] disabled:opacity-35"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={isReadOnly || !canRedo}
              title={redoLabel ? `Redo ${redoLabel} (Ctrl+Y)` : 'Redo (Ctrl+Y)'}
              aria-label="Redo"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)] disabled:opacity-35"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
            {saveStatus.kind === 'saving' && (
              <span className="text-[var(--ink-text-muted)]">Saving…</span>
            )}
            {saveStatus.kind === 'saved' && (
              <span className="inline-flex items-center gap-1 text-[var(--ink-text-muted)]">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Saved</span>
              </span>
            )}
            {saveStatus.kind === 'readonly' && (
              <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                <Lock className="h-3.5 w-3.5" />
                <span>Read-only</span>
              </span>
            )}
            {saveStatus.kind === 'error' && (
              <button
                type="button"
                onClick={() => void flushSave()}
                title={saveStatus.message}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Not saved (retry)</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Collapsed ribbon quick restore strip */}
      {!ribbonVisible && (
        <div className="flex h-7 shrink-0 items-center justify-between border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-4 text-xs text-[var(--ink-text-muted)]">
          <span>Ribbon hidden</span>
          <button
            type="button"
            onClick={() => updateSettings({ ribbonVisible: true })}
            className="inline-flex items-center gap-1 font-medium text-[var(--ink-accent)] hover:underline"
          >
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Show ribbon</span>
          </button>
        </div>
      )}

      {/* Contextual Menu Ribbon */}
      {ribbonVisible && (
      <div
        className={`relative flex shrink-0 flex-wrap items-center gap-3 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-4 text-sm ${
          compact ? 'min-h-9 py-1' : 'min-h-11 py-1.5'
        }`}
      >
        {activeMenu === 'home' && activePage && (
          <HomeRibbon
            editor={activeTiptapEditor}
            activeTextElement={activeTextElement}
            hasSelection={selectedIds.length > 0}
            isReadOnly={isReadOnly}
            findQuery={findQuery}
            findMatchCount={findMatchCount}
            onFindQueryChange={setFindQuery}
            onReplaceAllOnPage={handleReplaceAllOnPage}
            onReplaceNextOnPage={handleReplaceNextOnPage}
            onCreateTextBox={() => handleCreateTextBox()}
            onActivateTextTool={() => updateSettings({ activeTool: 'text' })}
            isTextToolActive={(settings.activeTool ?? 'pen') === 'text'}
            onUpdateTextBoxStyle={handleUpdateTextBoxStyle}
            onFlushTextEdits={flushAllPendingTextEdits}
            onDuplicateSelected={handleDuplicateSelection}
            onDeleteSelected={handleDeleteSelection}
            onCopySelected={handleCopySelection}
            onCutSelected={handleCutSelection}
            onPasteSelected={handlePasteSelection}
            onSelectAllPage={handleSelectAllPage}
          />
        )}

        {activeMenu === 'insert' && activePage && (
          <InsertRibbon
            editor={activeTiptapEditor}
            isReadOnly={isReadOnly}
            bookmarks={activeBookmarks}
            onCreateTextBox={(initialText) => handleCreateTextBox(initialText)}
            onInsertTable={handleInsertTable}
            onInsertLink={handleInsertLink}
            onAddBookmark={handleAddBookmark}
            onJumpToBookmark={handleJumpToBookmark}
            onDeleteBookmark={handleDeleteObjectElement}
            onInsertPageBreak={handleInsertPageBreak}
            onInsertTextAtCursor={handleInsertTextAtCursor}
            onOpenEquationModal={() =>
              setEquationModalState({
                open: true,
                editing: null,
              })
            }
            onFlushTextEdits={flushAllPendingTextEdits}
          />
        )}

        {activeMenu === 'draw' && (() => {
          const activeTool: ActiveCanvasTool = settings.activeTool ?? 'pen';
          const activePenStyle = settings.activePenStyle ?? 'ballpoint';
          const penOpacity = settings.penOpacity ?? 1;
          const penPressure = settings.penPressureSensitivity ?? 0.75;
          const penSmoothing = settings.penSmoothing ?? 0.55;
          const hlColour = settings.highlighterColour ?? HIGHLIGHTER_COLOURS[0].value;
          const hlWidth = settings.highlighterWidth ?? HIGHLIGHTER_WIDTH_PRESETS[1].units;
          const hlOpacity = settings.highlighterOpacity ?? 0.38;
          const eraserMode: EraserMode = settings.eraserMode ?? 'partial';
          const eraserSize = settings.eraserSize ?? ERASER_SIZE_PRESETS[0].units;
          const eraserTarget: EraserTarget = settings.eraserTarget ?? 'all';
          const selectionMode: SelectionMode = settings.selectionMode ?? 'lasso';
          const activeShapeKind: ShapeKind = settings.activeShapeKind ?? 'rectangle';
          const shapeStrokeColour = settings.shapeStrokeColour ?? settings.defaultPenColour;
          const shapeFillColour = settings.shapeFillColour ?? 'transparent';
          const shapeStrokeWidth = settings.shapeStrokeWidth ?? 2.6;
          const shapeOpacity = settings.shapeOpacity ?? 1;
          const snapToGrid = settings.snapToGrid ?? false;
          const alignmentGuides = settings.alignmentGuides ?? true;
          const shapeRecognition = settings.shapeRecognition ?? true;
          const fingerAction: FingerAction = settings.fingerAction ?? 'draw';
          const penOnlyMode = settings.penOnlyMode ?? false;
          const favourites = settings.favouritePens ?? [];
          const hasGroupedSelection = selectedElements.some((el) => el.groupId !== null);

          const toolButtons: {
            id: ActiveCanvasTool;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
            title: string;
          }[] = [
            { id: 'pen', label: 'Pen', icon: Pen, title: 'Write with pen' },
            { id: 'highlighter', label: 'Highlighter', icon: Highlighter, title: 'Highlight on dedicated blend layer' },
            { id: 'eraser', label: 'Eraser', icon: Eraser, title: 'Erase ink or shapes' },
            { id: 'select', label: 'Select', icon: Lasso, title: 'Select ink, shapes, text boxes, or equations' },
            { id: 'text', label: 'Text', icon: Type, title: 'Click page to place or edit a text box' },
            { id: 'shape', label: 'Shapes', icon: ShapesIcon, title: 'Draw lines, arrows, connectors, and geometric shapes' },
            { id: 'hand', label: 'Hand', icon: Hand, title: 'Pan canvas (or hold Space + drag)' },
            { id: 'pointer', label: 'Pointer', icon: MousePointer2, title: 'Presentation spotlight pointer (not saved)' },
            { id: 'laser', label: 'Laser', icon: Pointer, title: 'Fading laser trail (never saved)' },
          ];

          if (!drawingBarVisible && !propertiesBarVisible) {
            return (
              <div className="flex w-full items-center justify-between text-xs text-[var(--ink-text-muted)]">
                <span>Drawing bar and properties bar are hidden (toggle them under View).</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ drawingBarVisible: true, propertiesBarVisible: true })}
                  className="font-medium text-[var(--ink-accent)] hover:underline"
                >
                  Restore drawing bars
                </button>
              </div>
            );
          }

          return (
            <div className="flex w-full flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Primary tool selector & instruments */}
                  {drawingBarVisible && (
                    <>
                      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Drawing tools">
                        {toolButtons.map((tb) => {
                          const Icon = tb.icon;
                          const isActive = activeTool === tb.id;
                          return (
                            <button
                              key={tb.id}
                              type="button"
                              onClick={() => updateSettings({ activeTool: tb.id })}
                              title={tb.title}
                              aria-pressed={isActive}
                              style={isActive ? { backgroundColor: 'var(--ink-highlight)' } : undefined}
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                                isActive
                                  ? 'border-black/20 text-[#17233F] shadow-xs'
                                  : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span>{tb.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />
                    </>
                  )}

                  {/* Measuring Instruments & Smart Assists */}
                  <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Measuring instruments and helpers">
                    <button
                      type="button"
                      onClick={() => setRulerState((r) => ({ ...r, visible: !r.visible }))}
                      aria-pressed={rulerState.visible}
                      title="Show or hide centimetre/millimetre ruler"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                        rulerState.visible
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                          : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                      }`}
                    >
                      <RulerIcon className="h-3.5 w-3.5" />
                      <span>Ruler</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProtractorState((p) => ({ ...p, visible: !p.visible }))}
                      aria-pressed={protractorState.visible}
                      title="Show or hide dual-scale protractor"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                        protractorState.visible
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                          : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Protractor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompassState((c) => ({ ...c, visible: !c.visible }))}
                      aria-pressed={compassState.visible}
                      title="Show or hide geometry compass"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                        compassState.visible
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                          : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                      }`}
                    >
                      <CompassIcon className="h-3.5 w-3.5" />
                      <span>Compass</span>
                    </button>

                    <div className="mx-0.5 h-4 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                    <button
                      type="button"
                      onClick={() => updateSettings({ snapToGrid: !snapToGrid })}
                      aria-pressed={snapToGrid}
                      title="Snap shapes and moves to 5 mm grid"
                      className={`rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                        snapToGrid
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                          : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                      }`}
                    >
                      Snap grid
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ alignmentGuides: !alignmentGuides })}
                      aria-pressed={alignmentGuides}
                      title="Show smart alignment guides while moving items"
                      className={`rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                        alignmentGuides
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                          : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                      }`}
                    >
                      Guides
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ shapeRecognition: !shapeRecognition })}
                      aria-pressed={shapeRecognition}
                      title="Hold still at the end of a pen stroke to straighten into a shape (Undo keeps hand-drawn ink)"
                      className={`rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                        shapeRecognition
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                          : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                      }`}
                    >
                      Auto-shape
                    </button>
                  </div>

                  <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                  {/* PEN SUB-CONTROLS */}
                  {propertiesBarVisible && activeTool === 'pen' && (
                    <>
                      <label className="flex items-center gap-1.5 text-xs">
                        <span className="text-[var(--ink-text-muted)]">Style</span>
                        <select
                          value={activePenStyle}
                          onChange={(e) =>
                            updateSettings({
                              activePenStyle: e.target.value as Exclude<PenToolKind, 'highlighter'>,
                            })
                          }
                          aria-label="Pen style"
                          className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] focus:border-[var(--ink-accent)] focus:outline-none"
                        >
                          {PEN_STYLE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex items-center gap-1" role="group" aria-label="Pen colour">
                        {DAY1_PEN_COLOURS.map((c) => {
                          const selected = settings.defaultPenColour.toLowerCase() === c.value.toLowerCase();
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => updateSettings({ defaultPenColour: c.value })}
                              title={c.label}
                              aria-label={c.label}
                              aria-pressed={selected}
                              className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform ${
                                selected
                                  ? 'scale-110 border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)] ring-offset-1 ring-offset-[var(--ink-surface-muted)]'
                                  : 'border-black/25 hover:scale-105'
                              }`}
                              style={{ backgroundColor: c.value }}
                            />
                          );
                        })}
                        <label
                          title="Custom pen colour"
                          className="ml-0.5 flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface)]"
                        >
                          <input
                            type="color"
                            value={settings.defaultPenColour}
                            onChange={(e) => updateSettings({ defaultPenColour: e.target.value })}
                            aria-label="Custom pen colour"
                            className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      </div>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                      <div className="flex items-center gap-1" role="group" aria-label="Pen width">
                        {PEN_WIDTH_PRESETS.map((w) => {
                          const selected = Math.abs(settings.defaultPenWidth - w.units) < 0.15;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => updateSettings({ defaultPenWidth: w.units })}
                              title={`${w.label} (${w.units} units)`}
                              aria-pressed={selected}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                                selected
                                  ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                                  : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="inline-block rounded-full bg-current"
                                style={{
                                  width: `${Math.min(12, Math.max(4, w.units * 1.15))}px`,
                                  height: `${Math.min(12, Math.max(4, w.units * 1.15))}px`,
                                }}
                              />
                              <span className="hidden xl:inline">{w.label}</span>
                            </button>
                          );
                        })}
                        <input
                          type="range"
                          min={1}
                          max={24}
                          step={0.5}
                          value={settings.defaultPenWidth}
                          onChange={(e) =>
                            updateSettings({ defaultPenWidth: parseFloat(e.target.value) })
                          }
                          aria-label="Pen thickness slider"
                          title={`Width: ${settings.defaultPenWidth} units`}
                          className="ml-1 w-20 accent-[var(--ink-accent)]"
                        />
                        <span className="w-8 text-right text-xs tabular-nums text-[var(--ink-text-muted)]">
                          {Math.round(settings.defaultPenWidth * 10) / 10}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPenTuneOpen((o) => !o);
                          setInputSettingsOpen(false);
                        }}
                        aria-expanded={penTuneOpen}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                          penTuneOpen
                            ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                            : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Tune & Favourites</span>
                      </button>
                    </>
                  )}

                  {/* HIGHLIGHTER SUB-CONTROLS */}
                  {propertiesBarVisible && activeTool === 'highlighter' && (
                    <>
                      <div className="flex items-center gap-1.5" role="group" aria-label="Highlighter colour">
                        <span className="text-xs text-[var(--ink-text-muted)]">Colour</span>
                        {HIGHLIGHTER_COLOURS.map((c) => {
                          const selected = hlColour.toLowerCase() === c.value.toLowerCase();
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => updateSettings({ highlighterColour: c.value })}
                              title={c.label}
                              aria-label={`Highlighter ${c.label}`}
                              aria-pressed={selected}
                              className={`h-6 w-6 rounded-full border transition-transform ${
                                selected
                                  ? 'scale-110 border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)] ring-offset-1'
                                  : 'border-black/20 hover:scale-105'
                              }`}
                              style={{ backgroundColor: c.value }}
                            />
                          );
                        })}
                        <label
                          title="Custom highlighter colour"
                          className="flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface)]"
                        >
                          <input
                            type="color"
                            value={hlColour}
                            onChange={(e) => updateSettings({ highlighterColour: e.target.value })}
                            aria-label="Custom highlighter colour"
                            className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      </div>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                      <div className="flex items-center gap-1" role="group" aria-label="Highlighter width">
                        {HIGHLIGHTER_WIDTH_PRESETS.map((w) => {
                          const selected = Math.abs(hlWidth - w.units) < 0.5;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => updateSettings({ highlighterWidth: w.units })}
                              aria-pressed={selected}
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                                selected
                                  ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                                  : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                              }`}
                            >
                              {w.label}
                            </button>
                          );
                        })}
                        <input
                          type="range"
                          min={8}
                          max={48}
                          step={2}
                          value={hlWidth}
                          onChange={(e) =>
                            updateSettings({ highlighterWidth: parseFloat(e.target.value) })
                          }
                          aria-label="Highlighter width slider"
                          className="ml-1 w-20 accent-[var(--ink-accent)]"
                        />
                      </div>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                      <label className="flex items-center gap-1.5 text-xs">
                        <span className="text-[var(--ink-text-muted)]">Opacity</span>
                        <input
                          type="range"
                          min={0.15}
                          max={0.75}
                          step={0.05}
                          value={hlOpacity}
                          onChange={(e) =>
                            updateSettings({ highlighterOpacity: parseFloat(e.target.value) })
                          }
                          aria-label="Highlighter opacity"
                          className="w-20 accent-[var(--ink-accent)]"
                        />
                        <span className="w-8 tabular-nums text-[var(--ink-text-muted)]">
                          {Math.round(hlOpacity * 100)}%
                        </span>
                      </label>
                    </>
                  )}

                  {/* ERASER SUB-CONTROLS */}
                  {propertiesBarVisible && activeTool === 'eraser' && (
                    <>
                      <div className="flex items-center gap-1" role="group" aria-label="Eraser mode">
                        <button
                          type="button"
                          onClick={() => updateSettings({ eraserMode: 'partial' })}
                          aria-pressed={eraserMode === 'partial'}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            eraserMode === 'partial'
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          Partial (split)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSettings({ eraserMode: 'stroke' })}
                          aria-pressed={eraserMode === 'stroke'}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            eraserMode === 'stroke'
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          Whole stroke
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSettings({ eraserMode: 'object' })}
                          aria-pressed={eraserMode === 'object'}
                          title="Erase whole strokes and shapes touched"
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            eraserMode === 'object'
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          Object
                        </button>
                      </div>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                      <div className="flex items-center gap-1" role="group" aria-label="Eraser size">
                        {ERASER_SIZE_PRESETS.map((sz) => {
                          const selected = Math.abs(eraserSize - sz.units) < 0.5;
                          return (
                            <button
                              key={sz.id}
                              type="button"
                              onClick={() => updateSettings({ eraserSize: sz.units })}
                              aria-pressed={selected}
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                                selected
                                  ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                                  : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                              }`}
                            >
                              {sz.label}
                            </button>
                          );
                        })}
                        <input
                          type="range"
                          min={4}
                          max={48}
                          step={1}
                          value={eraserSize}
                          onChange={(e) =>
                            updateSettings({ eraserSize: parseFloat(e.target.value) })
                          }
                          aria-label="Eraser size slider"
                          className="ml-1 w-24 accent-[var(--ink-accent)]"
                        />
                        <span className="w-9 tabular-nums text-xs text-[var(--ink-text-muted)]">
                          {Math.round(eraserSize)} u
                        </span>
                      </div>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                      <div className="flex items-center gap-1" role="group" aria-label="Eraser target">
                        <span className="mr-1 text-xs text-[var(--ink-text-muted)]">Target</span>
                        <button
                          type="button"
                          onClick={() => updateSettings({ eraserTarget: 'all' })}
                          aria-pressed={eraserTarget === 'all'}
                          className={`rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                            eraserTarget === 'all'
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          All ink
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSettings({ eraserTarget: 'highlighter' })}
                          aria-pressed={eraserTarget === 'highlighter'}
                          className={`rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                            eraserTarget === 'highlighter'
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          Highlighter only
                        </button>
                      </div>
                    </>
                  )}

                  {/* SELECT SUB-CONTROLS */}
                  {propertiesBarVisible && activeTool === 'select' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1" role="group" aria-label="Selection mode">
                        <button
                          type="button"
                          onClick={() => updateSettings({ selectionMode: 'lasso' })}
                          aria-pressed={selectionMode === 'lasso'}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            selectionMode === 'lasso'
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          Lasso
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSettings({ selectionMode: 'rect' })}
                          aria-pressed={selectionMode === 'rect'}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            selectionMode === 'rect'
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          Rectangle
                        </button>
                      </div>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                      <button
                        type="button"
                        disabled={isReadOnly || selectedElements.length === 0}
                        onClick={handleCutSelection}
                        title="Cut (Ctrl+X)"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        <span>Cut</span>
                      </button>
                      <button
                        type="button"
                        disabled={selectedElements.length === 0}
                        onClick={handleCopySelection}
                        title="Copy (Ctrl+C)"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly || clipboardElements.length === 0}
                        onClick={handlePasteSelection}
                        title="Paste (Ctrl+V)"
                        className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
                      >
                        Paste
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly || selectedElements.length === 0}
                        onClick={handleDuplicateSelection}
                        title="Duplicate (Ctrl+D)"
                        className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly || selectedElements.length === 0}
                        onClick={handleDeleteSelection}
                        title="Delete selection"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-danger)] hover:border-[var(--ink-danger)] disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>

                      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                      <button
                        type="button"
                        disabled={isReadOnly || selectedElements.length < 2}
                        onClick={handleGroupSelection}
                        title="Group selected items (Ctrl+G)"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
                      >
                        <Group className="h-3.5 w-3.5" />
                        <span>Group</span>
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly || !hasGroupedSelection}
                        onClick={handleUngroupSelection}
                        title="Ungroup (Ctrl+Shift+G)"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
                      >
                        <Ungroup className="h-3.5 w-3.5" />
                        <span>Ungroup</span>
                      </button>

                      {selectedElements.length > 0 && (
                        <>
                          <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />
                          <div className="flex items-center gap-1" aria-label="Change selected colour">
                            {DAY1_PEN_COLOURS.slice(0, 6).map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleRecolourSelection(c.value)}
                                title={`Recolour to ${c.label}`}
                                className="h-5 w-5 rounded-full border border-black/25 hover:scale-110"
                                style={{ backgroundColor: c.value }}
                              />
                            ))}
                            <input
                              type="color"
                              onChange={(e) => handleRecolourSelection(e.target.value)}
                              title="Custom colour for selection"
                              aria-label="Custom colour for selection"
                              className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                            />
                          </div>
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const w = parseFloat(e.target.value);
                              if (Number.isFinite(w)) handleResizeStrokeThickness(w);
                              e.target.value = '';
                            }}
                            aria-label="Change selected thickness"
                            className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs"
                          >
                            <option value="" disabled>
                              Thickness…
                            </option>
                            {PEN_WIDTH_PRESETS.map((w) => (
                              <option key={w.id} value={w.units}>
                                {w.label} ({w.units} u)
                              </option>
                            ))}
                          </select>
                        </>
                      )}
                    </div>
                  )}

                  {/* SHAPES SUB-CONTROLS */}
                  {propertiesBarVisible && activeTool === 'shape' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs">
                        <span className="text-[var(--ink-text-muted)]">Shape</span>
                        <select
                          value={activeShapeKind}
                          onChange={(e) =>
                            updateSettings({ activeShapeKind: e.target.value as ShapeKind })
                          }
                          aria-label="Shape type"
                          className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium"
                        >
                          {SHAPE_TOOL_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex items-center gap-1" role="group" aria-label="Shape outline colour">
                        <span className="text-xs text-[var(--ink-text-muted)]">Line</span>
                        {DAY1_PEN_COLOURS.slice(0, 6).map((c) => {
                          const selected = shapeStrokeColour.toLowerCase() === c.value.toLowerCase();
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => updateSettings({ shapeStrokeColour: c.value })}
                              title={c.label}
                              className={`h-5 w-5 rounded-full border ${
                                selected ? 'scale-110 ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
                              }`}
                              style={{ backgroundColor: c.value }}
                            />
                          );
                        })}
                        <input
                          type="color"
                          value={shapeStrokeColour}
                          onChange={(e) => updateSettings({ shapeStrokeColour: e.target.value })}
                          aria-label="Custom shape outline colour"
                          className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                        />
                      </div>

                      <div className="flex items-center gap-1" role="group" aria-label="Shape fill colour">
                        <span className="text-xs text-[var(--ink-text-muted)]">Fill</span>
                        {SHAPE_FILL_COLOURS.map((c) => {
                          const selected = shapeFillColour.toLowerCase() === c.value.toLowerCase();
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => updateSettings({ shapeFillColour: c.value })}
                              title={c.label}
                              className={`h-5 w-5 rounded border text-[9px] font-bold ${
                                selected ? 'ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
                              }`}
                              style={{
                                backgroundColor: c.value === 'transparent' ? '#FFFFFF' : c.value,
                              }}
                            >
                              {c.value === 'transparent' ? '∅' : ''}
                            </button>
                          );
                        })}
                        <input
                          type="color"
                          value={shapeFillColour === 'transparent' ? '#DBEAFE' : shapeFillColour}
                          onChange={(e) => updateSettings({ shapeFillColour: e.target.value })}
                          title="Custom fill colour"
                          aria-label="Custom shape fill colour"
                          className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                        />
                      </div>

                      <label className="flex items-center gap-1 text-xs">
                        <span className="text-[var(--ink-text-muted)]">Width</span>
                        <input
                          type="range"
                          min={1}
                          max={14}
                          step={0.5}
                          value={shapeStrokeWidth}
                          onChange={(e) =>
                            updateSettings({ shapeStrokeWidth: parseFloat(e.target.value) })
                          }
                          aria-label="Shape thickness"
                          className="w-16 accent-[var(--ink-accent)]"
                        />
                      </label>

                      <label className="flex items-center gap-1 text-xs">
                        <span className="text-[var(--ink-text-muted)]">Opacity</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={shapeOpacity}
                          onChange={(e) =>
                            updateSettings({ shapeOpacity: parseFloat(e.target.value) })
                          }
                          aria-label="Shape opacity"
                          className="w-16 accent-[var(--ink-accent)]"
                        />
                      </label>

                      {activeShapeKind === 'freeform' && (
                        <span className="text-[11px] text-[var(--ink-text-muted)]">
                          Click vertices; click start point or double-click to close.
                        </span>
                      )}
                      {activeShapeKind === 'connector' && (
                        <span className="text-[11px] text-[var(--ink-text-muted)]">
                          Drag between shape connection dots so connectors stay attached.
                        </span>
                      )}
                    </div>
                  )}

                  {/* HAND / POINTER / LASER HINTS */}
                  {propertiesBarVisible && activeTool === 'hand' && (
                    <span className="text-xs text-[var(--ink-text-muted)]">
                      Drag anywhere to pan the page. Tip: hold Space from any tool to pan temporarily.
                    </span>
                  )}
                  {propertiesBarVisible && activeTool === 'pointer' && (
                    <span className="text-xs text-[var(--ink-text-muted)]">
                      Hold and move over the page to highlight an area with a spotlight pointer (not saved).
                    </span>
                  )}
                  {propertiesBarVisible && activeTool === 'laser' && (
                    <span className="text-xs text-[var(--ink-text-muted)]">
                      Draw temporary glowing laser trails that fade out automatically and are never saved.
                    </span>
                  )}
                </div>

                {/* Stylus & Touch input button */}
                <button
                  type="button"
                  onClick={() => {
                    setInputSettingsOpen((o) => !o);
                    setPenTuneOpen(false);
                  }}
                  aria-expanded={inputSettingsOpen}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    inputSettingsOpen || penOnlyMode
                      ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                      : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>{penOnlyMode ? 'Touch: Pen only' : `Finger: ${fingerAction}`}</span>
                </button>
              </div>

              {/* Pen Tune & Saved Favourites drawer */}
              {activeTool === 'pen' && penTuneOpen && (
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ink-border)] pt-2">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-xs">
                      <span className="text-[var(--ink-text-muted)]">Opacity</span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={penOpacity}
                        onChange={(e) =>
                          updateSettings({ penOpacity: parseFloat(e.target.value) })
                        }
                        className="w-20 accent-[var(--ink-accent)]"
                      />
                      <span className="w-9 tabular-nums">{Math.round(penOpacity * 100)}%</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs">
                      <span className="text-[var(--ink-text-muted)]">Pressure</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={penPressure}
                        onChange={(e) =>
                          updateSettings({ penPressureSensitivity: parseFloat(e.target.value) })
                        }
                        className="w-20 accent-[var(--ink-accent)]"
                      />
                      <span className="w-9 tabular-nums">{Math.round(penPressure * 100)}%</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs">
                      <span className="text-[var(--ink-text-muted)]">Smoothing</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={penSmoothing}
                        onChange={(e) =>
                          updateSettings({ penSmoothing: parseFloat(e.target.value) })
                        }
                        className="w-20 accent-[var(--ink-accent)]"
                      />
                      <span className="w-9 tabular-nums">{Math.round(penSmoothing * 100)}%</span>
                    </label>
                  </div>

                  {/* Saved Favourite Pens */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-[var(--ink-text-muted)]">Favourites</span>
                    {favourites.map((fav) => (
                      <div
                        key={fav.id}
                        className="inline-flex items-center rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleApplyFavouritePen(fav)}
                          title={`Use ${fav.label}`}
                          className="inline-flex items-center gap-1.5 px-2 py-1 hover:text-[var(--ink-accent)]"
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-black/20"
                            style={{ backgroundColor: fav.colour }}
                          />
                          <span>{fav.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveFavouritePen(fav.id)}
                          aria-label={`Remove ${fav.label}`}
                          title="Remove favourite"
                          className="px-1.5 py-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-danger)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={handleSaveFavouritePen}
                      className="inline-flex items-center gap-1 rounded-md border border-dashed border-[var(--ink-border)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)]"
                    >
                      <Star className="h-3 w-3" />
                      <span>Save current</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Touch & Stylus settings drawer */}
              {inputSettingsOpen && (
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ink-border)] pt-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5" role="group" aria-label="Single finger action">
                      <span className="text-[var(--ink-text-muted)]">Finger action</span>
                      {(
                        [
                          { id: 'draw', label: 'Draw' },
                          { id: 'erase', label: 'Erase' },
                          { id: 'select', label: 'Select' },
                          { id: 'pan', label: 'Pan' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettings({ fingerAction: opt.id })}
                          aria-pressed={fingerAction === opt.id}
                          className={`rounded-md border px-2.5 py-1 font-medium ${
                            fingerAction === opt.id
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="h-4 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={penOnlyMode}
                        onChange={(e) => updateSettings({ penOnlyMode: e.target.checked })}
                        className="accent-[var(--ink-accent)]"
                      />
                      <span>Pen-only mode (ignore finger touch)</span>
                    </label>
                  </div>

                  <p className="text-[var(--ink-text-muted)]">
                    Two-finger pinch zooms and pans. Stylus eraser end erases automatically. Note: browsers cannot guarantee hardware palm rejection.
                  </p>
                </div>
              )}
            </div>
          );
        })()}

        {activeMenu === 'view' && activePage && (() => {
          const spacingMm = Math.round((activePage.paper.spacing / UNITS_PER_MM) * 10) / 10;
          const lineOpacity = activePage.paper.lineOpacity ?? 0.85;
          const customWidthMm = Math.round(
            ((activePage.customWidth ?? PAGE_SIZES.A4.width) / UNITS_PER_MM),
          );
          const customHeightMm = Math.round(
            ((activePage.customHeight ?? PAGE_SIZES.A4.height) / UNITS_PER_MM),
          );
          const density: InterfaceDensity = settings.interfaceDensity ?? 'comfortable';

          return (
            <div className="flex w-full flex-col gap-2">
              {/* Row 1: Paper colour, pattern, spacing, line colour & contrast, size & orientation */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <div className="flex items-center gap-1" role="group" aria-label="Paper colour">
                  <span className="text-[var(--ink-text-muted)]">Paper</span>
                  {PAPER_COLOUR_OPTIONS.map((opt) => {
                    const selected =
                      activePage.paper.colour.toLowerCase() === opt.colour.toLowerCase();
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() =>
                          handlePaperConfigChange({
                            colour: opt.colour,
                            lineColour: opt.lineColour,
                          })
                        }
                        title={opt.label}
                        aria-label={`Paper ${opt.label}`}
                        aria-pressed={selected}
                        className={`h-5 w-5 rounded-full border transition-transform disabled:opacity-40 ${
                          selected ? 'scale-110 ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
                        }`}
                        style={{
                          backgroundColor: opt.colour === 'transparent' ? '#F8FAFC' : opt.colour,
                        }}
                      >
                        {opt.colour === 'transparent' ? (
                          <span className="block text-[9px] font-bold text-slate-500">∅</span>
                        ) : null}
                      </button>
                    );
                  })}
                  <input
                    type="color"
                    disabled={isReadOnly}
                    value={
                      activePage.paper.colour === 'transparent'
                        ? '#FFFFFF'
                        : activePage.paper.colour
                    }
                    onChange={(e) => handlePaperConfigChange({ colour: e.target.value })}
                    title="Custom paper colour"
                    aria-label="Custom paper colour"
                    className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                  />
                </div>

                <label className="flex items-center gap-1">
                  <span className="text-[var(--ink-text-muted)]">Pattern</span>
                  <select
                    disabled={isReadOnly}
                    value={activePage.paper.pattern}
                    onChange={(e) => {
                      const patId = e.target.value as PaperPattern;
                      const def = PAPER_PATTERN_OPTIONS.find((p) => p.id === patId);
                      handlePaperConfigChange({
                        pattern: patId,
                        spacing:
                          Math.round((def?.defaultSpacingMm ?? 7.1) * UNITS_PER_MM * 100) / 100,
                      });
                    }}
                    aria-label="Paper pattern"
                    className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium text-[var(--ink-text)]"
                  >
                    {PAPER_PATTERN_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-1">
                  <span className="text-[var(--ink-text-muted)]">Spacing</span>
                  <input
                    type="range"
                    disabled={isReadOnly}
                    min={2}
                    max={15}
                    step={0.5}
                    value={spacingMm}
                    onChange={(e) =>
                      handlePaperConfigChange({
                        spacing: Math.round(parseFloat(e.target.value) * UNITS_PER_MM * 100) / 100,
                      })
                    }
                    aria-label="Line or grid spacing in mm"
                    className="w-16 accent-[var(--ink-accent)]"
                  />
                  <span className="w-10 tabular-nums text-[var(--ink-text-muted)]">
                    {spacingMm}mm
                  </span>
                </label>

                <label className="flex items-center gap-1" title="Pattern line colour">
                  <span className="text-[var(--ink-text-muted)]">Lines</span>
                  <input
                    type="color"
                    disabled={isReadOnly}
                    value={activePage.paper.lineColour}
                    onChange={(e) => handlePaperConfigChange({ lineColour: e.target.value })}
                    aria-label="Paper line colour"
                    className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                  />
                </label>

                <label className="flex items-center gap-1">
                  <span className="text-[var(--ink-text-muted)]">Contrast</span>
                  <input
                    type="range"
                    disabled={isReadOnly}
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={lineOpacity}
                    onChange={(e) =>
                      handlePaperConfigChange({ lineOpacity: parseFloat(e.target.value) })
                    }
                    aria-label="Line contrast"
                    className="w-14 accent-[var(--ink-accent)]"
                  />
                </label>

                <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

                <label className="flex items-center gap-1">
                  <span className="text-[var(--ink-text-muted)]">Size</span>
                  <select
                    disabled={isReadOnly}
                    value={activePage.size}
                    onChange={(e) =>
                      handlePageSizeOrientationChange(
                        e.target.value as PageSizePreset,
                        activePage.orientation,
                      )
                    }
                    aria-label="Page size"
                    className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium text-[var(--ink-text)]"
                  >
                    <option value="A4">A4</option>
                    <option value="A3">A3</option>
                    <option value="A5">A5</option>
                    <option value="Letter">Letter</option>
                    <option value="Legal">Legal</option>
                    <option value="Tabloid">Tabloid</option>
                    <option value="custom">Custom</option>
                    <option value="infinite">Infinite canvas</option>
                  </select>
                </label>

                {activePage.size === 'custom' && (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={60}
                      max={1000}
                      disabled={isReadOnly}
                      value={customWidthMm}
                      onChange={(e) => {
                        const mm = Math.max(60, Math.min(1000, Number(e.target.value) || 210));
                        handlePageSizeOrientationChange(
                          'custom',
                          activePage.orientation,
                          Math.round(mm * UNITS_PER_MM),
                          activePage.customHeight ?? PAGE_SIZES.A4.height,
                        );
                      }}
                      aria-label="Custom page width in mm"
                      className="w-14 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-0.5 text-center tabular-nums"
                    />
                    <span>×</span>
                    <input
                      type="number"
                      min={60}
                      max={1200}
                      disabled={isReadOnly}
                      value={customHeightMm}
                      onChange={(e) => {
                        const mm = Math.max(60, Math.min(1200, Number(e.target.value) || 297));
                        handlePageSizeOrientationChange(
                          'custom',
                          activePage.orientation,
                          activePage.customWidth ?? PAGE_SIZES.A4.width,
                          Math.round(mm * UNITS_PER_MM),
                        );
                      }}
                      aria-label="Custom page height in mm"
                      className="w-14 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-0.5 text-center tabular-nums"
                    />
                    <span className="text-[var(--ink-text-muted)]">mm</span>
                  </div>
                )}

                <div className="flex items-center rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] p-0.5">
                  {(['portrait', 'landscape'] as const).map((ori) => (
                    <button
                      key={ori}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => handlePageSizeOrientationChange(activePage.size, ori)}
                      aria-pressed={activePage.orientation === ori}
                      className={`rounded px-2 py-0.5 capitalize font-medium ${
                        activePage.orientation === ori
                          ? 'bg-[var(--ink-accent)] text-white'
                          : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                      }`}
                    >
                      {ori}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 2: Zoom (including typed % & fit content), Interface toggles, Density, Full screen */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ink-border)] pt-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const step = activeViewport.zoom > 1.05 ? 0.25 : 0.1;
                      handleViewportChange(activePage.id, {
                        zoom: Math.max(
                          MIN_ZOOM,
                          Math.round((activeViewport.zoom - step) * 100) / 100,
                        ),
                      });
                    }}
                    title="Zoom out"
                    aria-label="Zoom out"
                    className="rounded-md p-1 hover:bg-[var(--ink-surface)]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitTypedZoom();
                    }}
                    className="inline-flex items-center"
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      value={zoomInputDraft}
                      onChange={(e) => setZoomInputDraft(e.target.value.replace(/[^0-9]/g, ''))}
                      onBlur={commitTypedZoom}
                      aria-label="Typed zoom percentage"
                      title="Type a zoom percentage (25–400%) and press Enter"
                      className="w-12 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1 py-0.5 text-center font-medium tabular-nums focus:border-[var(--ink-accent)] focus:outline-none"
                    />
                    <span className="ml-0.5 text-[var(--ink-text-muted)]">%</span>
                  </form>
                  <button
                    type="button"
                    onClick={() => {
                      const step = activeViewport.zoom >= 1 ? 0.25 : 0.1;
                      handleViewportChange(activePage.id, {
                        zoom: Math.min(
                          MAX_ZOOM,
                          Math.round((activeViewport.zoom + step) * 100) / 100,
                        ),
                      });
                    }}
                    title="Zoom in"
                    aria-label="Zoom in"
                    className="rounded-md p-1 hover:bg-[var(--ink-surface)]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleViewportChange(activePage.id, { zoom: 1 })}
                    className="ml-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    100%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleViewportChange(activePage.id, { zoom: fitMetrics.fitPageZoom })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>Fit page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleViewportChange(activePage.id, { zoom: fitMetrics.fitWidthZoom })
                    }
                    className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    Fit width
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitContentSignal((s) => s + 1)}
                    title="Zoom and centre on all ink and shapes"
                    className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    Fit content
                  </button>
                  <button
                    type="button"
                    onClick={() => handleViewportChange(activePage.id, { zoom: 3 })}
                    className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium tabular-nums hover:border-[var(--ink-accent)]"
                  >
                    300%
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSettings({ sidebarOpen: !settings.sidebarOpen })}
                    aria-pressed={settings.sidebarOpen}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
                      settings.sidebarOpen
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
                    }`}
                  >
                    <Menu className="h-3 w-3" />
                    <span>Sidebar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ ribbonVisible: !ribbonVisible })}
                    className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    Hide ribbon
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ drawingBarVisible: !drawingBarVisible })}
                    aria-pressed={drawingBarVisible}
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      drawingBarVisible
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
                    }`}
                  >
                    Drawing bar
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ propertiesBarVisible: !propertiesBarVisible })}
                    aria-pressed={propertiesBarVisible}
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      propertiesBarVisible
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
                    }`}
                  >
                    Properties bar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        thumbnailsVisible: !(settings.thumbnailsVisible ?? false),
                        sidebarOpen: !(settings.thumbnailsVisible ?? false) ? true : settings.sidebarOpen,
                      })
                    }
                    aria-pressed={settings.thumbnailsVisible ?? false}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
                      settings.thumbnailsVisible
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
                    }`}
                  >
                    <LayoutGrid className="h-3 w-3" />
                    <span>Thumbnails</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ tabStripVisible: !settings.tabStripVisible })}
                    aria-pressed={settings.tabStripVisible}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
                      settings.tabStripVisible
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
                    }`}
                  >
                    <LayoutList className="h-3 w-3" />
                    <span>Page tabs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ statusBarVisible: !statusBarVisible })}
                    aria-pressed={statusBarVisible}
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      statusBarVisible
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
                    }`}
                  >
                    Status bar
                  </button>

                  <select
                    value={density}
                    onChange={(e) =>
                      updateSettings({ interfaceDensity: e.target.value as InterfaceDensity })
                    }
                    aria-label="Interface density"
                    title="Interface density"
                    className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-0.5 font-medium"
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    title={isFullscreen ? 'Exit full screen' : 'Enter browser full screen'}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    {isFullscreen ? <Shrink className="h-3 w-3" /> : <Expand className="h-3 w-3" />}
                    <span>{isFullscreen ? 'Exit full screen' : 'Full screen'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {activeMenu === 'page' && activePage && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={handleAddPageAfterActive}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => handleDuplicatePage(activePage.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                setPageRenameDraft(activePage.title);
                setRenamingActivePageModal(activePage);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                setDescriptionDraft(activePage.description ?? '');
                setEditingDescriptionModal(activePage);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
            >
              <FilePenLine className="h-3.5 w-3.5" />
              <span>Description</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                setMovingPageModal(activePage);
                setMoveTargetSectionId(activePage.sectionId);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
            >
              <FolderInput className="h-3.5 w-3.5" />
              <span>Move…</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => handleToggleFavouritePage(activePage.id)}
              aria-pressed={activePage.favourite}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium disabled:opacity-40 ${
                activePage.favourite
                  ? 'border-amber-400 bg-[var(--ink-surface)] text-amber-600 dark:text-amber-400'
                  : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]'
              }`}
            >
              <Star className="h-3.5 w-3.5" fill={activePage.favourite ? 'currentColor' : 'none'} />
              <span>{activePage.favourite ? 'Favourited' : 'Favourite'}</span>
            </button>

            <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

            <label className="flex items-center gap-1">
              <span className="text-[var(--ink-text-muted)]">Paper</span>
              <select
                disabled={isReadOnly}
                value={activePage.paper.pattern}
                onChange={(e) => {
                  const patId = e.target.value as PaperPattern;
                  const def = PAPER_PATTERN_OPTIONS.find((p) => p.id === patId);
                  handlePaperConfigChange({
                    pattern: patId,
                    spacing:
                      Math.round((def?.defaultSpacingMm ?? 7.1) * UNITS_PER_MM * 100) / 100,
                  });
                }}
                aria-label="Page paper pattern"
                className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium"
              >
                {PAPER_PATTERN_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1">
              <span className="text-[var(--ink-text-muted)]">Size</span>
              <select
                disabled={isReadOnly}
                value={activePage.size}
                onChange={(e) =>
                  handlePageSizeOrientationChange(
                    e.target.value as PageSizePreset,
                    activePage.orientation,
                  )
                }
                aria-label="Page size in Page menu"
                className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium"
              >
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="A5">A5</option>
                <option value="Letter">Letter</option>
                <option value="Legal">Legal</option>
                <option value="Tabloid">Tabloid</option>
                <option value="custom">Custom</option>
                <option value="infinite">Infinite</option>
              </select>
            </label>

            <button
              type="button"
              disabled={isReadOnly}
              onClick={() =>
                handlePageSizeOrientationChange(
                  activePage.size,
                  activePage.orientation === 'portrait' ? 'landscape' : 'portrait',
                )
              }
              title="Toggle portrait / landscape orientation"
              className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium capitalize hover:border-[var(--ink-accent)] disabled:opacity-40"
            >
              {activePage.orientation}
            </button>

            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setTemplateGalleryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-accent)]/60 bg-[var(--ink-surface)] px-2.5 py-1 font-medium text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10 disabled:opacity-40"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span>Template ({getTemplateById(activePage.template).name})</span>
            </button>

            <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setClearTargetPage(activePage)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-danger)] hover:text-[var(--ink-danger)] disabled:opacity-40"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Clear…</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setDeleteTarget({ kind: 'page', item: activePage })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium text-[var(--ink-danger)] hover:border-[var(--ink-danger)] disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete…</span>
            </button>
          </div>
        )}

        {activeMenu === 'history' && (() => {
          const recentPages = (settings.recentPageIds ?? [])
            .map((id) => allActivePages.find((p) => p.id === id))
            .filter((p): p is Page => Boolean(p))
            .slice(0, 6);

          return (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                disabled={isReadOnly || !canUndo}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>{undoLabel ? `Undo: ${undoLabel}` : 'Undo'}</span>
              </button>
              <button
                type="button"
                disabled={isReadOnly || !canRedo}
                onClick={handleRedo}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
              >
                <Redo2 className="h-3.5 w-3.5" />
                <span>{redoLabel ? `Redo: ${redoLabel}` : 'Redo'}</span>
              </button>

              <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[var(--ink-text-muted)]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Recent:</span>
                </span>
                {recentPages.length === 0 ? (
                  <span className="text-[var(--ink-text-muted)]">None yet</span>
                ) : (
                  recentPages.map((rp) => {
                    const isCurr = rp.id === activePage?.id;
                    return (
                      <button
                        key={rp.id}
                        type="button"
                        onClick={() => selectPage(rp.id, true)}
                        className={`max-w-[130px] truncate rounded-md border px-2 py-0.5 font-medium ${
                          isCurr
                            ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                            : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]'
                        }`}
                      >
                        {rp.title}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

              <button
                type="button"
                onClick={() => setRecycleBinOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1 font-medium hover:border-[var(--ink-accent)]"
              >
                <History className="h-3.5 w-3.5" />
                <span>Recycle bin ({recycleBinCount})</span>
              </button>
            </div>
          );
        })()}

        {activeMenu === 'settings' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5" role="group" aria-label="Theme preset">
              <SettingsIcon className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
              <span className="mr-1 text-xs text-[var(--ink-text-muted)]">Theme</span>
              {themeOptions.map((opt) => {
                const selected = settings.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const presetAccent =
                        opt.id === 'system'
                          ? THEME_PRESETS.light.accent
                          : THEME_PRESETS[opt.id].accent;
                      updateSettings({ theme: opt.id, customAccent: presetAccent });
                    }}
                    aria-pressed={selected}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                      selected
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                        : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

            <label className="flex items-center gap-2 text-xs">
              <span className="text-[var(--ink-text-muted)]">Accent colour</span>
              <input
                type="color"
                value={settings.customAccent}
                onChange={(e) => updateSettings({ customAccent: e.target.value })}
                aria-label="Custom accent colour"
                className="h-6 w-8 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
              />
            </label>
          </div>
        )}
      </div>
      )}

      {/* Read-only banner if second tab is open */}
      {isReadOnly && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Inkdesk is open in another browser tab. This tab is read-only so your notes cannot be overwritten.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                tabLockRef.current?.takeOver();
                void loadFromStorage();
              }}
              className="rounded border border-amber-600/40 bg-white px-2.5 py-1 font-medium text-amber-950 hover:bg-amber-100 dark:bg-amber-900 dark:text-amber-50"
            >
              Take over editing
            </button>
          </div>
        </div>
      )}

      {/* Storage error banner if autosave failed */}
      {saveStatus.kind === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ink-danger)]/40 bg-[var(--ink-danger)]/10 px-4 py-2 text-xs text-[var(--ink-danger)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveStatus.message}</span>
          </div>
          <button
            type="button"
            onClick={() => void flushSave()}
            className="rounded border border-[var(--ink-danger)]/50 bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:bg-[var(--ink-surface-muted)]"
          >
            Save now
          </button>
        </div>
      )}

      {/* Main Workspace: Sidebar + Canvas Page + Bottom Index Tabs */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          open={settings.sidebarOpen}
          notebooks={activeNotebooks}
          sections={activeSections}
          allActiveSections={allActiveSections}
          pages={activePages}
          allActivePages={allActivePages}
          elements={elements}
          activeNotebookId={activeNotebook?.id ?? ''}
          activeSectionId={activeSection?.id ?? ''}
          activePageId={activePage?.id ?? ''}
          sortBy={settings.pageSortBy ?? 'custom'}
          recentPageIds={settings.recentPageIds ?? []}
          thumbnailsVisible={settings.thumbnailsVisible ?? false}
          density={settings.interfaceDensity ?? 'comfortable'}
          isReadOnly={isReadOnly}
          onClose={() => updateSettings({ sidebarOpen: false })}
          onSortChange={(sort: PageSortBy) => updateSettings({ pageSortBy: sort })}
          onToggleThumbnails={() =>
            updateSettings({ thumbnailsVisible: !(settings.thumbnailsVisible ?? false) })
          }
          onSelectNotebook={selectNotebook}
          onCreateNotebook={handleCreateNotebook}
          onRenameNotebook={handleRenameNotebook}
          onDuplicateNotebook={handleDuplicateNotebook}
          onReorderNotebooks={handleReorderNotebooks}
          onRequestDeleteNotebook={(nb) => setDeleteTarget({ kind: 'notebook', item: nb })}
          onSelectSection={selectSection}
          onCreateSection={handleCreateSection}
          onRenameSection={handleRenameSection}
          onDuplicateSection={handleDuplicateSection}
          onReorderSections={handleReorderSections}
          onRequestDeleteSection={(sec) => setDeleteTarget({ kind: 'section', item: sec })}
          onSelectPage={selectPage}
          onCreatePage={handleAddPageAfterActive}
          onRenamePage={handleRenamePage}
          onDuplicatePage={handleDuplicatePage}
          onToggleFavouritePage={handleToggleFavouritePage}
          onEditPageDescription={(pg) => {
            setDescriptionDraft(pg.description ?? '');
            setEditingDescriptionModal(pg);
          }}
          onReorderPage={handleMovePage}
          onMovePageToSection={handleMovePageToSection}
          onOpenMovePageModal={(pg) => {
            setMovingPageModal(pg);
            setMoveTargetSectionId(pg.sectionId);
          }}
          onRequestDeletePage={(page) => setDeleteTarget({ kind: 'page', item: page })}
        />

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {activePage ? (
            <>
              <PageCanvas
                page={activePage}
                elements={activePageElements}
                activeTool={settings.activeTool ?? 'pen'}
                penStyle={settings.activePenStyle ?? 'ballpoint'}
                penColour={settings.defaultPenColour}
                penWidth={settings.defaultPenWidth}
                penOpacity={settings.penOpacity ?? 1}
                penPressureSensitivity={settings.penPressureSensitivity ?? 0.75}
                penSmoothing={settings.penSmoothing ?? 0.55}
                highlighterColour={settings.highlighterColour ?? HIGHLIGHTER_COLOURS[0].value}
                highlighterWidth={settings.highlighterWidth ?? HIGHLIGHTER_WIDTH_PRESETS[1].units}
                highlighterOpacity={settings.highlighterOpacity ?? 0.38}
                eraserMode={settings.eraserMode ?? 'partial'}
                eraserSize={settings.eraserSize ?? ERASER_SIZE_PRESETS[0].units}
                eraserTarget={settings.eraserTarget ?? 'all'}
                selectionMode={settings.selectionMode ?? 'lasso'}
                selectedIds={selectedIds}
                activeShapeKind={settings.activeShapeKind ?? 'rectangle'}
                shapeStrokeColour={settings.shapeStrokeColour ?? settings.defaultPenColour}
                shapeFillColour={settings.shapeFillColour ?? 'transparent'}
                shapeStrokeWidth={settings.shapeStrokeWidth ?? 2.6}
                shapeOpacity={settings.shapeOpacity ?? 1}
                snapToGrid={settings.snapToGrid ?? false}
                alignmentGuides={settings.alignmentGuides ?? true}
                shapeRecognition={settings.shapeRecognition ?? true}
                ruler={rulerState}
                protractor={protractorState}
                compass={compassState}
                fingerAction={settings.fingerAction ?? 'draw'}
                penOnlyMode={settings.penOnlyMode ?? false}
                viewport={activeViewport}
                isReadOnly={isReadOnly}
                onSelectIds={setSelectedIds}
                onRulerChange={setRulerState}
                onProtractorChange={setProtractorState}
                onCompassChange={setCompassState}
                onCommitStroke={handleCommitStroke}
                onCommitShape={handleCommitShape}
                onCommitElements={handleCommitElements}
                onCommitRecognizedShape={handleCommitRecognizedShape}
                onUpdateElements={handleUpdateElements}
                onCommitErase={handleCommitErase}
                onViewportChange={handleViewportChange}
                onFitMetricsChange={setFitMetrics}
                fitContentSignal={fitContentSignal}
                editingTextId={editingTextId}
                findQuery={findQuery}
                jumpToYSignal={jumpToYSignal}
                onStartTextEdit={setEditingTextId}
                onCreateTextBoxAt={(pt) => handleCreateTextBox(undefined, pt)}
                onCommitTextContent={handleCommitTextContent}
                onEditEquation={(eq) => setEquationModalState({ open: true, editing: eq })}
                onDeleteObjectElement={handleDeleteObjectElement}
                onRegisterTextHandle={handleRegisterTextHandle}
                onEditorSelectionChange={handleEditorSelectionChange}
                onRequestUndo={handleUndo}
                onRequestRedo={handleRedo}
              />
              <PageTabsBar
                pages={activePages}
                activePageId={activePage.id}
                zoom={activeViewport.zoom}
                visible={settings.tabStripVisible}
                isReadOnly={isReadOnly}
                onSelectPage={selectPage}
                onAddPageAfterActive={handleAddPageAfterActive}
                onRenamePage={handleRenamePage}
                onDuplicatePage={handleDuplicatePage}
                onMovePage={handleMovePage}
                onOpenMovePageModal={(pg) => {
                  setMovingPageModal(pg);
                  setMoveTargetSectionId(pg.sectionId);
                }}
                onToggleFavouritePage={handleToggleFavouritePage}
                onRequestClearPage={(page) => setClearTargetPage(page)}
                onRequestDeletePage={(page) => setDeleteTarget({ kind: 'page', item: page })}
                onToggleVisible={() =>
                  updateSettings({ tabStripVisible: !settings.tabStripVisible })
                }
                onZoomChange={(z) => handleViewportChange(activePage.id, { zoom: z })}
              />
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center">
              <div className="max-w-sm rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-6 shadow-sm">
                <p className="text-base font-semibold">No page open</p>
                <p className="mt-1 text-sm text-[var(--ink-text-muted)]">
                  Create a new page to start writing.
                </p>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={handleAddPageAfterActive}
                  className="mt-4 rounded-lg bg-[var(--ink-accent)] px-4 py-2 text-sm font-medium text-white"
                >
                  New page
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Bottom Status Bar */}
      {statusBarVisible && activePage && (
        <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 text-[11px] text-[var(--ink-text-muted)]">
          <div className="flex min-w-0 items-center gap-3 truncate">
            <span className="font-medium text-[var(--ink-text)] truncate">
              {activeNotebook?.title} / {activeSection?.title} / {activePage.title}
            </span>
            <span>
              {activePage.size === 'infinite'
                ? 'Infinite'
                : `${activePage.size === 'custom' ? 'Custom' : activePage.size} ${activePage.orientation}`}
            </span>
            <span>Template: {getTemplateById(activePage.template).name}</span>
          </div>
          <div className="flex shrink-0 items-center gap-3 tabular-nums">
            <span>{activePageElements.length} items</span>
            {selectedIds.length > 0 && <span>{selectedIds.length} selected</span>}
            <span>{activeZoomPercent}%</span>
          </div>
        </footer>
      )}

      {/* Clear content confirmation modal */}
      <ClearPageDialog
        open={clearTargetPage !== null}
        pageTitle={clearTargetPage?.title ?? ''}
        onConfirm={handleConfirmClearPage}
        onCancel={() => setClearTargetPage(null)}
      />

      {/* Delete confirmation modal */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={
          deleteTarget
            ? `Delete ${deleteTarget.kind} “${deleteTarget.item.title}”?`
            : ''
        }
        message={
          deleteTarget?.kind === 'page'
            ? `“${deleteTarget.item.title}” will move to the Recycle bin (under History).${
                activePages.length <= 1
                  ? ' Because this is the only page in the section, a fresh blank page will be created.'
                  : ''
              }`
            : deleteTarget?.kind === 'section'
              ? `“${deleteTarget.item.title}” and its pages will move to the Recycle bin so you can restore them later.`
              : deleteTarget
                ? `“${deleteTarget.item.title}” will move to the Recycle bin so you can restore it later.`
                : ''
        }
        confirmLabel="Move to Recycle bin"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Rename page dialog (from Page menu) */}
      {renamingActivePageModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-page-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = pageRenameDraft.trim();
              if (trimmed.length > 0) {
                handleRenamePage(renamingActivePageModal.id, trimmed);
              }
              setRenamingActivePageModal(null);
            }}
            className="w-full max-w-sm rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 shadow-2xl"
          >
            <h2 id="rename-page-title" className="text-base font-semibold">
              Rename “{renamingActivePageModal.title}”
            </h2>
            <input
              type="text"
              autoFocus
              value={pageRenameDraft}
              onChange={(e) => setPageRenameDraft(e.target.value)}
              className="mt-3 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-sm focus:border-[var(--ink-accent)] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingActivePageModal(null)}
                className="rounded-lg border border-[var(--ink-border)] px-3.5 py-1.5 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--ink-accent)] px-3.5 py-1.5 text-sm font-medium text-white"
              >
                Save name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Page description dialog */}
      {editingDescriptionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-desc-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUpdatePageDescription(editingDescriptionModal.id, descriptionDraft.trim());
              setEditingDescriptionModal(null);
            }}
            className="w-full max-w-md rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 shadow-2xl"
          >
            <h2 id="edit-desc-title" className="text-base font-semibold">
              Description for “{editingDescriptionModal.title}”
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-text-muted)]">
              Add notes or keywords to make this page easy to find in search.
            </p>
            <textarea
              rows={3}
              autoFocus
              value={descriptionDraft}
              onChange={(e) => setDescriptionDraft(e.target.value)}
              placeholder="e.g. Quadratic equations revision notes and worked examples…"
              className="mt-3 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-sm focus:border-[var(--ink-accent)] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDescriptionModal(null)}
                className="rounded-lg border border-[var(--ink-border)] px-3.5 py-1.5 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--ink-accent)] px-3.5 py-1.5 text-sm font-medium text-white"
              >
                Save description
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move page to section dialog */}
      {movingPageModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="move-page-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (moveTargetSectionId && moveTargetSectionId !== movingPageModal.sectionId) {
                handleMovePageToSection(movingPageModal.id, moveTargetSectionId);
              }
              setMovingPageModal(null);
            }}
            className="w-full max-w-md rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 shadow-2xl"
          >
            <h2 id="move-page-title" className="text-base font-semibold">
              Move “{movingPageModal.title}”
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-text-muted)]">
              Choose the destination section for this page. All ink and shapes stay attached.
            </p>
            <select
              value={moveTargetSectionId}
              onChange={(e) => setMoveTargetSectionId(e.target.value)}
              aria-label="Destination section"
              className="mt-3 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-sm focus:border-[var(--ink-accent)] focus:outline-none"
            >
              {activeNotebooks.map((nb) => {
                const nbSecs = allActiveSections.filter((s) => s.notebookId === nb.id);
                if (nbSecs.length === 0) return null;
                return (
                  <optgroup key={nb.id} label={nb.title}>
                    {nbSecs.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.title}
                        {sec.id === movingPageModal.sectionId ? ' (current)' : ''}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovingPageModal(null)}
                className="rounded-lg border border-[var(--ink-border)] px-3.5 py-1.5 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!moveTargetSectionId || moveTargetSectionId === movingPageModal.sectionId}
                className="rounded-lg bg-[var(--ink-accent)] px-3.5 py-1.5 text-sm font-medium text-white disabled:opacity-40"
              >
                Move page
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Orientation / size overflow warning offering Scale to fit */}
      {boundsWarningModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="bounds-warning-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 shadow-2xl">
            <h2 id="bounds-warning-title" className="text-base font-semibold">
              Some content extends outside {boundsWarningModal.label}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-text-muted)]">
              Changing page size or orientation never deletes your writing. Would you like to scale the page content to fit inside the new bounds, or keep items in their current positions?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBoundsWarningModal(null)}
                className="rounded-lg border border-[var(--ink-border)] px-3.5 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
              >
                Keep positions
              </button>
              <button
                type="button"
                onClick={handleScaleContentToFitBounds}
                className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                Scale to fit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Page Templates Gallery Modal */}
      {activePage && (
        <TemplateGalleryModal
          open={templateGalleryOpen}
          activePage={activePage}
          isReadOnly={isReadOnly}
          onClose={() => setTemplateGalleryOpen(false)}
          onApplyTemplate={handleApplyTemplate}
        />
      )}

      {/* Mathematical Equation Editor Modal (MathLive + KaTeX) */}
      <EquationModal
        open={equationModalState.open}
        initialLatex={equationModalState.editing?.latex ?? ''}
        initialColour={
          equationModalState.editing?.colour ??
          (activePage && isDarkColour(activePage.paper.colour || '#FFFFFF')
            ? '#F8FAFC'
            : '#17233F')
        }
        initialFontSize={equationModalState.editing?.fontSize ?? 22}
        isEditingExisting={Boolean(equationModalState.editing)}
        onSave={handleSaveEquation}
        onClose={() => setEquationModalState({ open: false, editing: null })}
      />

      {/* Recycle Bin modal */}
      <RecycleBinModal
        open={recycleBinOpen}
        deletedNotebooks={deletedNotebooks}
        deletedSections={deletedSections}
        deletedPages={deletedPages}
        allNotebooks={notebooks}
        allSections={sections}
        isReadOnly={isReadOnly}
        onClose={() => setRecycleBinOpen(false)}
        onRestoreNotebook={handleRestoreNotebook}
        onRestoreSection={handleRestoreSection}
        onRestorePage={handleRestorePage}
        onPermanentDeleteNotebook={handlePermanentDeleteNotebook}
        onPermanentDeleteSection={handlePermanentDeleteSection}
        onPermanentDeletePage={handlePermanentDeletePage}
      />

      {/* Toast / Undo notification */}
      {undoToast && (
        <div
          role="status"
          className="fixed right-5 bottom-14 z-40 flex items-center gap-3 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2.5 text-xs font-medium text-[var(--ink-text)] shadow-lg"
        >
          <span>{undoToast.message}</span>
          {undoToast.onUndo && (
            <button
              type="button"
              onClick={undoToast.onUndo}
              className="rounded px-2 py-1 font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setUndoToast(null)}
            className="text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
