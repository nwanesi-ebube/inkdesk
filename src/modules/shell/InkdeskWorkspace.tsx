import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Archive,
  ArrowDown,
  ArrowUp,
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardPaste,
  Clock,
  Columns2,
  Compass as CompassIcon,
  Copy,
  Crop,
  Download,
  Eraser,
  Expand,
  EyeOff,
  FilePenLine,
  FilePlus2,
  FolderInput,
  Group,
  Hand,
  Highlighter,
  History,
  Italic,
  Keyboard,
  Lasso,
  LayoutGrid,
  LayoutList,
  LayoutTemplate,
  Lock,
  Maximize2,
  Menu,
  Minus,
  MousePointer2,
  PanelLeftOpen,
  Pause,
  Pen,
  Pencil,
  Play,
  Pointer,
  Presentation,
  Printer,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Ruler as RulerIcon,
  Scissors,
  Search,
  Settings as SettingsIcon,
  Shapes as ShapesIcon,
  Shrink,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Strikethrough,
  Table2,
  Trash2,
  Type,
  Underline,
  Undo2,
  Ungroup,
  Upload,
  User,
  Video,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  APP_NAME,
  AUTOSAVE_DELAY_MS,
  DAY1_PEN_COLOURS,
  DEFAULT_CUSTOM_PEN,
  DEFAULT_PEN_SLOTS,
  DEFAULT_WRITING_FEEL,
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
  UNITS_PER_CM,
  UNITS_PER_MM,
} from '../../constants/app';
import type {
  ActiveCanvasTool,
  ActiveMenu,
  AppSettings,
  Asset,
  AttachmentElement,
  BookmarkElement,
  CompassState,
  EquationElement,
  EraserMode,
  EraserTarget,
  FavouritePenPreset,
  FingerAction,
  FloatingToolbarConfig,
  ImageElement,
  InterfaceDensity,
  InterfaceFontSize,
  LessonWorkspace,
  MediaElement,
  Notebook,
  Page,
  PageBreakElement,
  PageElement,
  PageOrientation,
  PenSlot,
  PageSizePreset,
  PageSortBy,
  PageTemplateId,
  PageViewportState,
  PaperConfig,
  PaperPattern,
  PenToolKind,
  Point2D,
  PrintoutElement,
  ProtractorState,
  ReferencePageLayout,
  ReferenceTab,
  ReferenceVisibleGroups,
  RulerState,
  SaveStatus,
  Section,
  SelectionMode,
  ShapeElement,
  ShapeKind,
  SplitLayoutConfig,
  SplitViewMode,
  StrokeElement,
  TextElement,
  ThemePreset,
} from '../../types/inkdesk';
import {
  isBlackSpotFinderArmed,
  runBlackSpotInspection,
  setBlackSpotFinderArmed,
  subscribeBlackSpotFinder,
} from '../canvas/blackSpotFinder';
import {
  PageCanvas,
  type PageCanvasContextRequest,
  type PageCanvasFitMetrics,
} from '../canvas/PageCanvas';
import { PageTabsBar } from '../canvas/PageTabsBar';
import {
  useContextMenu,
  type ContextMenuEntry,
  type ContextMenuRequest,
} from '../contextMenu';
import type { BackupImportResult } from '../importExport/backupService';
import { ExportModal, type ExportFormat, type ExportScope } from '../importExport/ExportModal';
import { printPageEntries } from '../importExport/exportService';
import { ImportModal } from '../importExport/ImportModal';
import { DocumentPreviewModal } from '../insert/DocumentPreviewModal';
import {
  buildTipTapTableDocFromCells,
  classifyDocumentFile,
  parseExcelWorkbook,
  parseWordDocx,
} from '../insert/documentParsers';
import { ImageCropModal } from '../insert/ImageCropModal';
import { InsertRibbon } from '../insert/InsertRibbon';
import { PdfInsertChoiceModal } from '../insert/PdfInsertChoiceModal';
import { RecorderModal } from '../insert/RecorderModal';
import { getPageDimensions, isDarkColour } from '../ink/inkRenderer';
import { PenTipMarkerPicker } from '../ink/PenTipMarkerPicker';
import {
  AddElementsCommand,
  ClearElementsCommand,
  PerPageUndoManager,
  ReplaceElementsCommand,
} from '../ink/undoManager';
import { inspectPdfBlob, registerPdfDocumentRecord } from '../pdf/pdfEngine';
import type { PdfUndoBridge } from '../pdf/PdfDocumentViewer';
import { getReferenceKindForAsset, ReferenceViewer } from '../pdf/ReferenceViewer';
import {
  captureReferencePageStates,
  deleteLessonWorkspace,
  listLessons,
  renameLessonWorkspace,
  restoreReferencePageStates,
  saveLessonWorkspace,
} from '../split/lessonRepository';
import { LessonWorkspacesModal } from '../split/LessonWorkspacesModal';
import { SplitScreenView } from '../split/SplitScreenView';
import {
  cloneElementsWithOffset,
  getElementsBounds,
  rotateElementsAroundCenter,
  scaleElementsFromBounds,
} from '../shapes/selectionEngine';
import { buildShapeElement } from '../shapes/shapeEngine';
import { Sidebar } from '../notebooks/Sidebar';
import { SettingsModal, type DeveloperSubTab, type SettingsTab } from '../settings/SettingsModal';
import {
  isTypingTarget,
  matchesShortcutEvent,
  resolveShortcuts,
} from '../settings/shortcuts';
import {
  applyInterfaceFontSize,
  applyThemeToDocument,
  THEME_PRESETS,
} from '../settings/theme';
import {
  estimateStorageHealth,
  getAssetById,
  getFileExtension,
  inferMimeType,
  isSupportedAudioFile,
  isSupportedImageFile,
  isSupportedVideoFile,
  saveFileAsAsset,
  triggerBlobDownload,
  validateImageBlob,
  validateMediaBlob,
} from '../storage/assetManager';
import {
  createDefaultFloatingToolbar,
  createDefaultReferenceVisibleGroups,
  createDefaultSettings,
  createDefaultSplitLayout,
  createDefaultTeachingDefaults,
  createDefaultWorkspaceDefaults,
  createNewNotebook,
  createNewPage,
  createNewSection,
  formatStorageError,
  requestPersistentStorage,
  storageRepository,
} from '../storage/repository';
import { TabLockManager } from '../storage/tabLock';
import { ScreenRecorderBar } from '../teaching/ScreenRecorderBar';
import { isScreenRecordingSupported } from '../teaching/screenRecorder';
import { TeachingModeBar } from '../teaching/TeachingModeBar';
import { TemplateGalleryModal } from '../templates/TemplateGalleryModal';
import { getTemplateById } from '../templates/templatesEngine';
import { EquationModal } from '../text/EquationModal';
import { HomeRibbon } from '../text/HomeRibbon';
import type { ActiveTextBoxHandle } from '../text/TextBoxItem';
import { copyTextToClipboard } from '../text/textHelpers';
import {
  createEmptyTextDocJson,
  createTableDocJson,
  extractPlainTextFromJson,
} from '../text/tiptapExtensions';
import { FloatingToolbar } from '../toolbar/FloatingToolbar';
import { inkDiagnostics } from '../ink/inkDiagnostics';
import { PenGalleryBar } from '../ink/PenGalleryBar';
import { ClearPageDialog, ConfirmDialog, type ClearScope } from './ConfirmDialog';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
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
  const [loadProgress, setLoadProgress] = useState<{ percent: number; stage: string }>({
    percent: 8,
    stage: 'Opening notebook storage…',
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
  const [markerFlyoutOpen, setMarkerFlyoutOpen] = useState(false);
  const [repairSignal, setRepairSignal] = useState(0);
  const [canvasRemountKey, setCanvasRemountKey] = useState(0);
  const [safeModeNotice, setSafeModeNotice] = useState<string | null>(null);
  const [blackSpotArmed, setBlackSpotArmed] = useState(() => isBlackSpotFinderArmed());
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
  const { closeMenu } = useContextMenu();
  const [instrumentValueModal, setInstrumentValueModal] = useState<{
    kind: 'ruler-angle' | 'protractor-angle' | 'compass-radius';
    value: string;
  } | null>(null);
  const replaceImageInputRef = useRef<HTMLInputElement | null>(null);
  const replaceImageTargetRef = useRef<ImageElement | null>(null);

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

  // Day 6: Media, audio/video recording, PDF printouts, document previews & storage safety
  const [recorderModal, setRecorderModal] = useState<{
    open: boolean;
    mode: 'audio' | 'video';
  }>({ open: false, mode: 'audio' });
  const [croppingImage, setCroppingImage] = useState<ImageElement | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<AttachmentElement | null>(null);
  const [pendingPdfChoice, setPendingPdfChoice] = useState<{
    assetId: string;
    fileName: string;
    mimeType: string;
    byteSize: number;
    pageCount: number;
    atPt?: Point2D;
  } | null>(null);
  const [fileProgress, setFileProgress] = useState<{
    label: string;
    percent: number;
  } | null>(null);
  const [fileErrorModal, setFileErrorModal] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  // Day 8: Split Screen & Lesson Workspaces
  const [lessons, setLessons] = useState<LessonWorkspace[]>([]);
  const [lessonsModalOpen, setLessonsModalOpen] = useState(false);
  const [lessonRestoreNonce, setLessonRestoreNonce] = useState(0);
  const [pdfUndoBridge, setPdfUndoBridge] = useState<PdfUndoBridge | null>(null);

  // Day 9: Floating Toolbar, Fullscreen / Teaching Mode & Screen Recording
  const [teachingMode, setTeachingMode] = useState(false);
  const wasNativeFullscreenRef = useRef(false);
  const preTeachingZoomRef = useRef<{ pageId: string; zoom: number } | null>(null);
  const fitMetricsRef = useRef<PageCanvasFitMetrics>(fitMetrics);
  useEffect(() => {
    fitMetricsRef.current = fitMetrics;
  }, [fitMetrics]);
  const [screenRecorderOpen, setScreenRecorderOpen] = useState(false);
  const [isPenDown, setIsPenDown] = useState(false);
  const isPenDownRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [perfSuggestionVisible, setPerfSuggestionVisible] = useState(false);
  const autosaveBackoffMsRef = useRef<number>(AUTOSAVE_DELAY_MS);
  const screenRecordingSupported = useMemo(() => isScreenRecordingSupported(), []);

  // Day 10: Export, Import, Printing & Full Settings
  const [exportModalState, setExportModalState] = useState<{
    open: boolean;
    scope: ExportScope;
    format: ExportFormat;
  }>({ open: false, scope: 'page', format: 'pdf' });
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [settingsModalState, setSettingsModalState] = useState<{
    open: boolean;
    tab: SettingsTab;
  }>({ open: false, tab: 'appearance' });
  const [settingsDevSubTab, setSettingsDevSubTab] = useState<DeveloperSubTab>('ink-test');

  useEffect(() => {
    setBlackSpotArmed(isBlackSpotFinderArmed());
    return subscribeBlackSpotFinder(() => {
      setBlackSpotArmed(isBlackSpotFinderArmed());
    });
  }, []);

  // Autosave machinery
  const pendingRef = useRef<PendingChanges>(createEmptyPending());
  const autosaveTimerRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const isReadOnlyRef = useRef(false);
  const tabLockRef = useRef<TabLockManager | null>(null);

  useEffect(() => {
    isReadOnlyRef.current = isReadOnly;
  }, [isReadOnly]);

  useEffect(() => {
    return inkDiagnostics.onSlowFrames(() => {
      setPerfSuggestionVisible(true);
    });
  }, []);

  // Apply theme and accessible interface font size (>= 14 px) whenever settings change
  useEffect(() => {
    return applyThemeToDocument(settings.theme, settings.customAccent);
  }, [settings.theme, settings.customAccent]);

  useEffect(() => {
    applyInterfaceFontSize(settings.interfaceFontSizePx);
  }, [settings.interfaceFontSizePx]);

  // Track browser fullscreen state (Esc in native fullscreen exits Teaching Mode cleanly)
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && wasNativeFullscreenRef.current) {
        wasNativeFullscreenRef.current = false;
        setTeachingMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const flushSave = useCallback(async () => {
    if (isReadOnlyRef.current) return;
    if (isSavingRef.current) return;
    // Never hit IndexedDB while the stylus/pen is actively down
    if (isPenDownRef.current) {
      if (autosaveTimerRef.current === null) {
        autosaveTimerRef.current = window.setTimeout(() => {
          autosaveTimerRef.current = null;
          void flushSave();
        }, autosaveBackoffMsRef.current);
      }
      return;
    }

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

    const elementsOnly =
      batch.notebooks.size === 0 &&
      batch.sections.size === 0 &&
      batch.pages.size === 0 &&
      batch.permDeletedNotebooks.size === 0 &&
      batch.permDeletedSections.size === 0 &&
      batch.permDeletedPages.size === 0 &&
      batch.settings === null &&
      (batch.elements.size > 0 || batch.deletedElementIds.size > 0);

    // Avoid full workspace React re-render during silent background ink element autosaves
    if (!elementsOnly) {
      setSaveStatus((prev) => ({ ...prev, kind: 'saving', message: 'Saving…' }));
    }

    const saveStartMs = performance.now();
    try {
      let mainThreadMs = 0;
      let commitMs = 0;
      if (elementsOnly) {
        const res = await storageRepository.saveElementsRelaxed(
          Array.from(batch.elements.values()),
          Array.from(batch.deletedElementIds),
        );
        mainThreadMs = res.mainThreadMs;
        commitMs = res.commitMs;
      } else {
        const dispatchStart = performance.now();
        const savePromise = storageRepository.saveSnapshot({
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
        mainThreadMs = performance.now() - dispatchStart;
        await savePromise;
        commitMs = performance.now() - saveStartMs;
      }

      inkDiagnostics.recordSaveDetailed(mainThreadMs, commitMs);
      // Dynamically adjust backoff only if main-thread or commit time is high
      if (commitMs > 180) {
        autosaveBackoffMsRef.current = 4000;
      } else if (commitMs > 80) {
        autosaveBackoffMsRef.current = 2500;
      } else {
        autosaveBackoffMsRef.current = AUTOSAVE_DELAY_MS;
      }

      if (!elementsOnly) {
        const now = Date.now();
        setSaveStatus({ kind: 'saved', message: 'Saved', lastSavedAt: now });
      }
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
        }, autosaveBackoffMsRef.current);
      }
    }
  }, []);

  const scheduleSave = useCallback(() => {
    if (isReadOnlyRef.current) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    const delay = autosaveBackoffMsRef.current;
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      if (isPenDownRef.current) {
        // Defer until pen lifts
        scheduleSave();
        return;
      }
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        win.requestIdleCallback(() => {
          void flushSave();
        }, { timeout: 1500 });
      } else {
        void flushSave();
      }
    }, delay);
  }, [flushSave]);

  const handlePenActivityChange = useCallback(
    (down: boolean) => {
      isPenDownRef.current = down;
      // Only trigger React state update if floating toolbar auto-hide needs it
      if (settingsRef.current.floatingToolbar?.autoHide) {
        setIsPenDown(down);
      }
      if (!down) {
        const p = pendingRef.current;
        if (
          p.elements.size > 0 ||
          p.deletedElementIds.size > 0 ||
          p.settings !== null ||
          p.pages.size > 0
        ) {
          scheduleSave();
        }
      }
    },
    [scheduleSave],
  );

  // Load workspace from IndexedDB + start tab lock + persistent storage
  const loadFromStorage = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setLoadProgress({ percent: 5, stage: 'Opening notebook storage…' });
    try {
      await requestPersistentStorage();
      const snap = await storageRepository.loadWorkspace((percent, stage) => {
        setLoadProgress({ percent, stage });
      });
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

      setLoadProgress({ percent: 94, stage: 'Loading lesson workspaces…' });
      const loadedLessons = await listLessons();
      setLessons(loadedLessons);

      setLoadProgress({ percent: 100, stage: 'Workspace ready' });
      const isPhoneInitial = typeof window !== 'undefined' && window.innerWidth < 768;
      setSettings({
        ...snap.settings,
        sidebarOpen: isPhoneInitial ? false : snap.settings.sidebarOpen,
        activeNotebookId: activeNbId,
        activeSectionId: activeSecId,
        activePageId: activePgId,
      });
      setSaveStatus({ kind: 'saved', message: 'Saved', lastSavedAt: Date.now() });
      void estimateStorageHealth().then((health) => {
        if (health.warningMessage) setStorageWarning(health.warningMessage);
      });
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

  const handleSafeDrawingMode = useCallback(
    (reason: string) => {
      setSettings((prev) => {
        const currentFeel = prev.writingFeel ?? DEFAULT_WRITING_FEEL;
        const nextFeel = {
          ...DEFAULT_WRITING_FEEL,
          ...currentFeel,
          desynchronized: false,
          delegatedInkTrail: false,
          trailMode: currentFeel.trailMode === 'os-sync' ? ('natural' as const) : currentFeel.trailMode,
          preset: 'custom' as const,
        };
        const next: AppSettings = { ...prev, writingFeel: nextFeel };
        if (!isReadOnlyRef.current) {
          pendingRef.current.settings = next;
          scheduleSave();
        }
        return next;
      });
      setCanvasRemountKey((k) => k + 1);
      setRepairSignal((s) => s + 1);
      setSafeModeNotice(reason);
    },
    [scheduleSave],
  );

  const splitLayout: SplitLayoutConfig = useMemo(() => {
    const defaults = createDefaultSplitLayout();
    return {
      ...defaults,
      ...(settings.splitLayout ?? {}),
      referenceVisibleGroups: {
        ...(defaults.referenceVisibleGroups ?? createDefaultReferenceVisibleGroups()),
        ...(settings.splitLayout?.referenceVisibleGroups ?? {}),
      },
    };
  }, [settings.splitLayout]);

  const updateSplitLayout = useCallback(
    (patch: Partial<SplitLayoutConfig>) => {
      setSettings((prev) => {
        const defaults = createDefaultSplitLayout();
        const current: SplitLayoutConfig = {
          ...defaults,
          ...(prev.splitLayout ?? {}),
          referenceVisibleGroups: {
            ...(defaults.referenceVisibleGroups ?? createDefaultReferenceVisibleGroups()),
            ...(prev.splitLayout?.referenceVisibleGroups ?? {}),
          },
        };
        const nextLayout: SplitLayoutConfig = {
          ...current,
          ...patch,
          referenceVisibleGroups: patch.referenceVisibleGroups
            ? {
                ...(current.referenceVisibleGroups ?? createDefaultReferenceVisibleGroups()),
                ...patch.referenceVisibleGroups,
              }
            : current.referenceVisibleGroups,
        };
        const next: AppSettings = {
          ...prev,
          splitLayout: nextLayout,
          referenceViewerOpen: nextLayout.viewMode === 'reference',
        };
        if (!isReadOnlyRef.current) {
          pendingRef.current.settings = next;
          scheduleSave();
        }
        return next;
      });
    },
    [scheduleSave],
  );

  const floatingToolbarConfig: FloatingToolbarConfig = useMemo(
    () => ({
      ...createDefaultFloatingToolbar(),
      ...(settings.floatingToolbar ?? {}),
    }),
    [settings.floatingToolbar],
  );

  const updateFloatingToolbar = useCallback(
    (patch: Partial<FloatingToolbarConfig>) => {
      setSettings((prev) => {
        const current: FloatingToolbarConfig = {
          ...createDefaultFloatingToolbar(),
          ...(prev.floatingToolbar ?? {}),
        };
        const next: AppSettings = {
          ...prev,
          floatingToolbar: { ...current, ...patch },
        };
        if (!isReadOnlyRef.current) {
          pendingRef.current.settings = next;
          scheduleSave();
        }
        return next;
      });
    },
    [scheduleSave],
  );

  const isReferenceUndoActive =
    splitLayout.viewMode === 'reference' ||
    (splitLayout.viewMode === 'split' &&
      (splitLayout.collapsedPane === 'board' ||
        (splitLayout.collapsedPane === 'none' && splitLayout.activePane === 'reference')));

  // Close open context menu when active tool or active panel changes
  const activePdfToolKey = pdfUndoBridge?.activeTool ?? '';
  useEffect(() => {
    closeMenu();
  }, [settings.activeTool, activePdfToolKey, isReferenceUndoActive, closeMenu]);

  const workspaceDefaults = useMemo(
    () => ({
      ...createDefaultWorkspaceDefaults(),
      ...(settings.workspaceDefaults ?? {}),
    }),
    [settings.workspaceDefaults],
  );

  const teachingDefaults = useMemo(
    () => ({
      ...createDefaultTeachingDefaults(),
      ...(settings.teachingDefaults ?? {}),
    }),
    [settings.teachingDefaults],
  );

  const buildDefaultPage = useCallback(
    (sectionId: string, title: string, order: number): Page => ({
      ...createNewPage(sectionId, title, order, { ...workspaceDefaults.paper }),
      size: workspaceDefaults.pageSize,
      orientation: workspaceDefaults.orientation,
      customWidth: workspaceDefaults.customWidth,
      customHeight: workspaceDefaults.customHeight,
    }),
    [workspaceDefaults],
  );

  const getViewport = useCallback(
    (pageId: string): PageViewportState =>
      viewports[pageId] ?? {
        scrollLeft: 0,
        scrollTop: 0,
        zoom: workspaceDefaults.defaultZoom || 1,
      },
    [viewports, workspaceDefaults.defaultZoom],
  );

  const handleViewportChange = useCallback(
    (pageId: string, patch: Partial<PageViewportState>) => {
      setViewports((prev) => ({
        ...prev,
        [pageId]: {
          ...(prev[pageId] ?? {
            scrollLeft: 0,
            scrollTop: 0,
            zoom: workspaceDefaults.defaultZoom || 1,
          }),
          ...patch,
        },
      }));
    },
    [workspaceDefaults.defaultZoom],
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
    const pg = buildDefaultPage(sec.id, 'Page 1', 0);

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
    const pg = buildDefaultPage(sec.id, 'Page 1', 0);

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

  // Page CRUD (adds after active page, inherits current paper/size/orientation/template or workspace defaults)
  const handleAddPageAfterActive = useCallback(() => {
    if (isReadOnly || !activeSection) return;
    const insertAt = activePage
      ? activePages.findIndex((p) => p.id === activePage.id) + 1
      : activePages.length;
    const newNumber = activePages.length + 1;
    const newPg: Page = activePage
      ? {
          ...createNewPage(activeSection.id, `Page ${newNumber}`, insertAt, {
            ...activePage.paper,
          }),
          size: activePage.size,
          customWidth: activePage.customWidth,
          customHeight: activePage.customHeight,
          orientation: activePage.orientation,
          template: activePage.template,
        }
      : buildDefaultPage(activeSection.id, `Page ${newNumber}`, insertAt);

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
  }, [
    activePage,
    activePages,
    activeSection,
    buildDefaultPage,
    isReadOnly,
    pushRecentId,
    settings.recentPageIds,
    updateSettings,
  ]);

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
      inkDiagnostics.recordStrokeCommitted();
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

  const handleApplyWorkspaceDefaultsToActivePage = useCallback(() => {
    if (isReadOnly || !activePage) return;
    const now = Date.now();
    const updated: Page = {
      ...activePage,
      size: workspaceDefaults.pageSize,
      orientation: workspaceDefaults.orientation,
      customWidth: workspaceDefaults.customWidth ?? activePage.customWidth,
      customHeight: workspaceDefaults.customHeight ?? activePage.customHeight,
      paper: { ...workspaceDefaults.paper },
      updatedAt: now,
    };
    setPages((prev) => prev.map((p) => (p.id === activePage.id ? updated : p)));
    pendingRef.current.pages.set(updated.id, updated);
    handleViewportChange(activePage.id, { zoom: workspaceDefaults.defaultZoom || 1 });
    updateSplitLayout({
      orientation: workspaceDefaults.splitOrientation,
      dividerRatio: workspaceDefaults.splitDividerRatio,
    });
    const inkPatch = getAutoContrastInkPatch(updated.paper.colour);
    if (Object.keys(inkPatch).length > 0) {
      updateSettings(inkPatch);
    } else {
      scheduleSave();
    }
    setUndoToast({
      message: 'Applied workspace defaults to the current page.',
    });
  }, [
    activePage,
    getAutoContrastInkPatch,
    handleViewportChange,
    isReadOnly,
    scheduleSave,
    updateSettings,
    updateSplitLayout,
    workspaceDefaults,
  ]);

  const handleQuickPrintActivePage = useCallback(async () => {
    if (!activePage) return;
    flushAllPendingTextEdits();
    try {
      await printPageEntries([{ page: activePage, elements: activePageElements }], {
        title: `${activeNotebook?.title ?? 'Notebook'} — ${activePage.title}`,
        includeBackground: true,
      });
    } catch (err) {
      setFileErrorModal({
        title: 'Could not prepare print layout',
        message:
          err instanceof Error
            ? err.message
            : 'Inkdesk could not render this page for printing.',
      });
    }
  }, [
    activeNotebook?.title,
    activePage,
    activePageElements,
    flushAllPendingTextEdits,
  ]);

  const handleBackupCompleted = useCallback(
    (timestamp: number, filename: string) => {
      updateSettings({
        lastBackupAt: timestamp,
        backupReminderDismissedAt: null,
      });
      setUndoToast({
        message: `Saved notebook backup “${filename}”.`,
      });
    },
    [updateSettings],
  );

  const handleBackupImported = useCallback(
    (result: BackupImportResult) => {
      setNotebooks((prev) => [...prev, result.notebook]);
      setSections((prev) => [...prev, ...result.sections]);
      setPages((prev) => [...prev, ...result.pages]);
      if (result.elements.length > 0) {
        setElements((prev) => {
          const next = [...prev, ...result.elements];
          elementsRef.current = next;
          return next;
        });
      }
      if (result.lessons.length > 0) {
        setLessons((prev) => [...prev, ...result.lessons]);
      }

      const firstSec = [...result.sections].sort((a, b) => a.order - b.order)[0] ?? null;
      const firstPage = firstSec
        ? [...result.pages]
            .filter((p) => p.sectionId === firstSec.id)
            .sort((a, b) => a.order - b.order)[0] ?? result.pages[0] ?? null
        : result.pages[0] ?? null;

      updateSettings({
        activeNotebookId: result.notebook.id,
        activeSectionId: firstSec?.id ?? null,
        activePageId: firstPage?.id ?? null,
        recentPageIds: pushRecentId(settings.recentPageIds, firstPage?.id),
      });
      setUndoToast({
        message: `Imported backup copy “${result.notebook.title}” (${result.counts.pages} pages, ${result.counts.assets} assets).`,
      });
    },
    [pushRecentId, settings.recentPageIds, updateSettings],
  );

  const tryNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        wasNativeFullscreenRef.current = true;
      }
    } catch {
      wasNativeFullscreenRef.current = false;
    }
  }, []);

  const enterTeachingMode = useCallback(async () => {
    if (activePage) {
      const currZoom = getViewport(activePage.id).zoom;
      preTeachingZoomRef.current = { pageId: activePage.id, zoom: currZoom };
    }
    setTeachingMode(true);
    if (teachingDefaults.showFloatingToolbarOnEnter && !floatingToolbarConfig.visible) {
      updateFloatingToolbar({ visible: true });
    }
    if (teachingDefaults.defaultPointerTool === 'laser' || teachingDefaults.defaultPointerTool === 'pointer') {
      updateSettings({ activeTool: teachingDefaults.defaultPointerTool });
    }
    if (activePage && teachingDefaults.defaultBoardPaper === 'graph') {
      handlePaperConfigChange({
        pattern: 'engineering',
        spacing: Math.round(2 * UNITS_PER_MM * 100) / 100,
        colour: '#FFFFFF',
        lineColour: '#94A3B8',
        lineOpacity: 0.85,
      });
    } else if (activePage && teachingDefaults.defaultBoardPaper === 'whiteboard') {
      handlePaperConfigChange({
        pattern: 'blank',
        colour: '#FFFFFF',
      });
    }
    await tryNativeFullscreen();
    if (activePage && teachingDefaults.autoFitOnEnter) {
      const targetId = activePage.id;
      window.setTimeout(() => {
        const bestFit = Math.max(1, fitMetricsRef.current.fitPageZoom);
        handleViewportChange(targetId, { zoom: Math.round(bestFit * 100) / 100 });
      }, 120);
    }
  }, [
    activePage,
    floatingToolbarConfig.visible,
    getViewport,
    handlePaperConfigChange,
    handleViewportChange,
    teachingDefaults,
    tryNativeFullscreen,
    updateFloatingToolbar,
    updateSettings,
  ]);

  const exitTeachingMode = useCallback(() => {
    wasNativeFullscreenRef.current = false;
    setTeachingMode(false);
    const savedZoom = preTeachingZoomRef.current;
    preTeachingZoomRef.current = null;
    if (savedZoom) {
      handleViewportChange(savedZoom.pageId, { zoom: savedZoom.zoom });
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }, [handleViewportChange]);

  const handleToggleFullscreen = async () => {
    if (teachingMode || document.fullscreenElement) {
      exitTeachingMode();
    } else {
      await enterTeachingMode();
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

  // Global keyboard shortcuts (customizable, single-letter disabled while typing, active-panel undo/redo)
  useEffect(() => {
    const shortcuts = resolveShortcuts(settings.shortcuts);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (isTypingTarget(e.target)) return;

      // PageUp / PageDown presentation navigation routed to the active panel
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        const delta = e.key === 'PageUp' ? -1 : 1;
        if (!teachingMode && isReferenceUndoActive && pdfUndoBridge) {
          e.preventDefault();
          const targetPage = Math.max(
            1,
            Math.min(pdfUndoBridge.numPages, pdfUndoBridge.currentPage + delta),
          );
          pdfUndoBridge.jumpToPage(targetPage);
          return;
        }
        if ((teachingMode || !isReferenceUndoActive) && activePage) {
          e.preventDefault();
          const idx = activePages.findIndex((p) => p.id === activePage.id);
          const nextIdx = idx + delta;
          if (nextIdx >= 0 && nextIdx < activePages.length) {
            selectPage(activePages[nextIdx].id);
          }
          return;
        }
      }

      if (e.key === 'Escape') {
        if (selectedIds.length > 0) {
          setSelectedIds([]);
          return;
        }
        if (teachingMode) {
          e.preventDefault();
          exitTeachingMode();
          return;
        }
      }

      if (matchesShortcutEvent(e, shortcuts.toggleReferenceTools)) {
        e.preventDefault();
        updateSplitLayout({ referenceToolsCollapsed: !splitLayout.referenceToolsCollapsed });
        return;
      }

      if (matchesShortcutEvent(e, shortcuts.toggleFloatingToolbar)) {
        e.preventDefault();
        updateFloatingToolbar({ visible: !floatingToolbarConfig.visible });
        return;
      }

      if (matchesShortcutEvent(e, shortcuts.toggleSidebar)) {
        e.preventDefault();
        updateSettings({ sidebarOpen: !settings.sidebarOpen });
        return;
      }

      if (matchesShortcutEvent(e, shortcuts.exportModal)) {
        e.preventDefault();
        setExportModalState({ open: true, scope: 'page', format: 'pdf' });
        return;
      }

      if (matchesShortcutEvent(e, shortcuts.printPage)) {
        e.preventDefault();
        void handleQuickPrintActivePage();
        return;
      }

      if (matchesShortcutEvent(e, shortcuts.openSettings)) {
        e.preventDefault();
        setSettingsModalState({ open: true, tab: 'appearance' });
        return;
      }

      if (matchesShortcutEvent(e, shortcuts.teachingMode)) {
        e.preventDefault();
        if (teachingMode) exitTeachingMode();
        else void enterTeachingMode();
        return;
      }

      if (isReferenceUndoActive) {
        if (matchesShortcutEvent(e, shortcuts.undo)) {
          if (pdfUndoBridge?.canUndo) {
            e.preventDefault();
            pdfUndoBridge.undo();
          }
          return;
        }
        if (
          matchesShortcutEvent(e, shortcuts.redo) ||
          ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && e.shiftKey)
        ) {
          if (pdfUndoBridge?.canRedo) {
            e.preventDefault();
            pdfUndoBridge.redo();
          }
          return;
        }
        return;
      }

      if (matchesShortcutEvent(e, shortcuts.undo)) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (
        matchesShortcutEvent(e, shortcuts.redo) ||
        ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && e.shiftKey)
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.copy)) {
        e.preventDefault();
        handleCopySelection();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.cut)) {
        e.preventDefault();
        handleCutSelection();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.paste)) {
        e.preventDefault();
        handlePasteSelection();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.duplicate)) {
        e.preventDefault();
        handleDuplicateSelection();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.group)) {
        e.preventDefault();
        handleGroupSelection();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.ungroup)) {
        e.preventDefault();
        handleUngroupSelection();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.newPage)) {
        e.preventDefault();
        handleAddPageAfterActive();
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.toolPen)) {
        e.preventDefault();
        updateSettings({ activeTool: 'pen' });
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.toolHighlighter)) {
        e.preventDefault();
        updateSettings({ activeTool: 'highlighter' });
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.toolEraser)) {
        e.preventDefault();
        updateSettings({ activeTool: 'eraser' });
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.toolSelect)) {
        e.preventDefault();
        updateSettings({ activeTool: 'select' });
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.toolText)) {
        e.preventDefault();
        updateSettings({ activeTool: 'text' });
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.toolShape)) {
        e.preventDefault();
        updateSettings({ activeTool: 'shape' });
        return;
      }
      if (matchesShortcutEvent(e, shortcuts.toolLaser)) {
        e.preventDefault();
        updateSettings({ activeTool: 'laser' });
        return;
      }

      if (
        (matchesShortcutEvent(e, shortcuts.deleteSelection) ||
          e.key === 'Delete' ||
          e.key === 'Backspace') &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        handleDeleteSelection();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activePage,
    activePages,
    enterTeachingMode,
    exitTeachingMode,
    floatingToolbarConfig.visible,
    handleAddPageAfterActive,
    handleCopySelection,
    handleCutSelection,
    handleDeleteSelection,
    handleDuplicateSelection,
    handleGroupSelection,
    handlePasteSelection,
    handleQuickPrintActivePage,
    handleRedo,
    handleUndo,
    handleUngroupSelection,
    isReferenceUndoActive,
    pdfUndoBridge,
    selectPage,
    selectedIds.length,
    settings.shortcuts,
    settings.sidebarOpen,
    splitLayout.referenceToolsCollapsed,
    teachingMode,
    updateFloatingToolbar,
    updateSettings,
    updateSplitLayout,
  ]);

  // Auto-dismiss undo toast after 8 seconds
  useEffect(() => {
    if (!undoToast) return;
    const timer = window.setTimeout(() => setUndoToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

  // Day 6: Media & Document handlers
  const handleInsertPdfAsPrintout = useCallback(
    async (assetId: string, fileName: string, atPt?: Point2D) => {
      if (isReadOnlyRef.current || !activePage) return;
      try {
        setFileProgress({ label: `Preparing ${fileName} pages…`, percent: 15 });
        const asset = await getAssetById(assetId);
        if (!asset) {
          throw new Error(`Could not locate stored PDF “${fileName}”.`);
        }
        const info = await inspectPdfBlob(asset.data, fileName, (pct) =>
          setFileProgress({ label: `Reading ${fileName}…`, percent: Math.round(pct * 0.7) }),
        );
        await registerPdfDocumentRecord(asset.id, fileName, info.pageCount);

        const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
        const dims = getPageDimensions(activePage, pageEls);
        const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
        const vp = getViewport(activePage.id);
        const visibleTop = Math.round(vp.scrollTop / (vp.zoom || 1));

        let curY = atPt ? Math.max(24, atPt.y) : Math.max(36, visibleTop + 36);
        const startX = atPt ? Math.max(24, Math.min(dims.width - 320, atPt.x)) : 36;
        const targetWidth = Math.max(360, Math.min(720, dims.width - startX - 36));
        const now = Date.now();
        const created: PrintoutElement[] = [];

        for (let i = 0; i < info.pages.length; i++) {
          const pInfo = info.pages[i];
          const aspect = pInfo.height / Math.max(1, pInfo.width);
          const w = Math.min(targetWidth, Math.max(360, pInfo.width));
          const h = Math.max(240, Math.round(w * aspect));
          created.push({
            id: crypto.randomUUID(),
            type: 'printout',
            pageId: activePage.id,
            position: { x: startX, y: curY },
            size: { width: w, height: h },
            rotation: 0,
            layerOrder: maxLayer + i + 1,
            groupId: null,
            createdAt: now,
            updatedAt: now,
            assetId: asset.id,
            pageNumber: pInfo.pageNumber,
            label: `${fileName} — Page ${pInfo.pageNumber} of ${info.pageCount}`,
            pdfPageWidth: pInfo.width,
            pdfPageHeight: pInfo.height,
          });
          curY += h + 28;
        }

        // Automatically expand page height if stacked PDF pages extend below current fixed page
        const maxBottom = created.reduce(
          (m, el) => Math.max(m, el.position.y + el.size.height),
          0,
        );
        const maxRight = created.reduce(
          (m, el) => Math.max(m, el.position.x + el.size.width),
          0,
        );
        if (activePage.size !== 'infinite' && maxBottom + 48 > dims.height) {
          const expandedPage: Page =
            activePage.orientation === 'landscape'
              ? { ...activePage, size: 'infinite', updatedAt: Date.now() }
              : {
                  ...activePage,
                  size: 'custom',
                  customWidth: Math.max(dims.width, maxRight + 36),
                  customHeight: maxBottom + 64,
                  updatedAt: Date.now(),
                };
          pendingRef.current.pages.set(expandedPage.id, expandedPage);
          setPages((prev) => prev.map((p) => (p.id === expandedPage.id ? expandedPage : p)));
        }

        handleCommitElements(created, `Insert PDF printout (${info.pageCount} pages)`);
        setSelectedIds([]);
        if (settings.activeTool !== 'pen' && settings.activeTool !== 'highlighter') {
          updateSettings({ activeTool: 'pen' });
        }
        setUndoToast({
          message: `Inserted ${info.pageCount} PDF printout page${info.pageCount === 1 ? '' : 's'}. Write or highlight directly over any page.`,
        });
      } catch (err) {
        setFileErrorModal({
          title: 'Could not insert PDF printout',
          message:
            err instanceof Error
              ? err.message
              : `Unable to render pages from “${fileName}”.`,
        });
      } finally {
        setFileProgress(null);
      }
    },
    [activePage, getViewport, handleCommitElements, settings.activeTool, updateSettings],
  );

  const handleAttachFileCard = useCallback(
    (
      assetInfo: { id: string; name: string; mimeType: string; size: number },
      atPt?: Point2D,
      customLabel?: string,
    ) => {
      if (isReadOnlyRef.current || !activePage) return;
      const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
      const dims = getPageDimensions(activePage, pageEls);
      const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const existingAttCount = pageEls.filter((e) => e.type === 'attachment').length;
      const vp = getViewport(activePage.id);
      const visibleTop = Math.round(vp.scrollTop / (vp.zoom || 1));

      const x = atPt
        ? Math.max(20, Math.min(dims.width - 330, atPt.x))
        : 56 + (existingAttCount % 3) * 24;
      const y = atPt
        ? Math.max(20, atPt.y)
        : Math.max(48, visibleTop + 64 + (existingAttCount % 5) * 44);
      const now = Date.now();
      const att: AttachmentElement = {
        id: crypto.randomUUID(),
        type: 'attachment',
        pageId: activePage.id,
        position: { x, y },
        size: { width: 316, height: 112 },
        rotation: 0,
        layerOrder: maxLayer + 1,
        groupId: null,
        createdAt: now,
        updatedAt: now,
        assetId: assetInfo.id,
        fileName: assetInfo.name,
        mimeType: assetInfo.mimeType,
        byteSize: assetInfo.size,
      };
      handleCommitElements([att], customLabel ?? `Attach ${assetInfo.name}`);
      setSelectedIds([att.id]);
      if (settings.activeTool !== 'select') {
        updateSettings({ activeTool: 'select' });
      }
      return att;
    },
    [activePage, getViewport, handleCommitElements, settings.activeTool, updateSettings],
  );

  const ingestSingleFile = useCallback(
    async (
      file: File,
      offsetPt?: Point2D,
      idx = 0,
    ): Promise<{ ok: boolean; message: string }> => {
      if (isReadOnlyRef.current || !activePage) {
        return { ok: false, message: 'Open a writable page before importing files.' };
      }
      const fileName = file.name || `pasted-file-${Date.now()}`;
      const mime = inferMimeType({ name: fileName, type: file.type });
      const ext = getFileExtension(fileName);

      try {
        if (file.size <= 0) {
          throw new Error(`“${fileName}” is empty (0 bytes) and cannot be inserted.`);
        }

        const looksLikeImage =
          mime.startsWith('image/') ||
          ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'tiff', 'tif', 'heic', 'avif'].includes(ext);

        if (looksLikeImage) {
          if (!isSupportedImageFile({ name: fileName, type: mime })) {
            throw new Error(
              `“${fileName}” is not in a supported image format. Inkdesk supports PNG, JPG, WEBP, and animated GIF images.`,
            );
          }
          setFileProgress({ label: `Checking image ${fileName}…`, percent: 15 });
          const natural = await validateImageBlob(file, fileName);
          const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
            setFileProgress({ label: stage ?? `Saving ${fileName}…`, percent: pct }),
          );
          if (saved.storageWarning) setStorageWarning(saved.storageWarning);

          const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
          const dims = getPageDimensions(activePage, pageEls);
          const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
          const vp = getViewport(activePage.id);
          const visibleTop = Math.round(vp.scrollTop / (vp.zoom || 1));

          const maxInitW = Math.min(440, Math.max(180, dims.width - 80));
          const scale = natural.width > maxInitW ? maxInitW / natural.width : 1;
          const width = Math.max(64, Math.round(natural.width * scale));
          const height = Math.max(48, Math.round(natural.height * scale));
          const x = offsetPt
            ? Math.max(16, Math.min(dims.width - width - 16, offsetPt.x))
            : 64 + (idx % 4) * 28;
          const y = offsetPt
            ? Math.max(16, offsetPt.y)
            : Math.max(56, visibleTop + 72 + (idx % 4) * 28);
          const now = Date.now();

          const imgEl: ImageElement = {
            id: crypto.randomUUID(),
            type: 'image',
            pageId: activePage.id,
            position: { x, y },
            size: { width, height },
            rotation: 0,
            layerOrder: maxLayer + 1,
            groupId: null,
            createdAt: now,
            updatedAt: now,
            assetId: saved.asset.id,
            naturalWidth: natural.width,
            naturalHeight: natural.height,
            title: fileName,
          };
          handleCommitElements([imgEl], `Insert image ${fileName}`);
          setSelectedIds([imgEl.id]);
          if (
            settings.activeTool !== 'select' &&
            settings.activeTool !== 'pen' &&
            settings.activeTool !== 'highlighter'
          ) {
            updateSettings({ activeTool: 'select' });
          }
          const msg = saved.deduplicated
            ? `Inserted “${fileName}” (reused stored copy). Choose Select to move/crop, or Pen to write over it.`
            : `Inserted “${fileName}”. Choose Select to move/resize/crop, or Pen to write over it.`;
          setUndoToast({ message: msg });
          return { ok: true, message: msg };
        }

        if (isSupportedAudioFile({ name: fileName, type: mime })) {
          setFileProgress({ label: `Checking audio ${fileName}…`, percent: 15 });
          await validateMediaBlob(file, 'audio', fileName);
          const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
            setFileProgress({ label: stage ?? `Saving ${fileName}…`, percent: pct }),
          );
          if (saved.storageWarning) setStorageWarning(saved.storageWarning);

          const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
          const dims = getPageDimensions(activePage, pageEls);
          const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
          const vp = getViewport(activePage.id);
          const visibleTop = Math.round(vp.scrollTop / (vp.zoom || 1));
          const now = Date.now();
          const med: MediaElement = {
            id: crypto.randomUUID(),
            type: 'media',
            pageId: activePage.id,
            position: {
              x: offsetPt ? Math.max(20, Math.min(dims.width - 360, offsetPt.x)) : 64,
              y: offsetPt ? Math.max(20, offsetPt.y) : Math.max(64, visibleTop + 80),
            },
            size: { width: 340, height: 102 },
            rotation: 0,
            layerOrder: maxLayer + 1,
            groupId: null,
            createdAt: now,
            updatedAt: now,
            assetId: saved.asset.id,
            mediaKind: 'audio',
            title: fileName,
            mimeType: saved.asset.mimeType,
            byteSize: saved.asset.size,
          };
          handleCommitElements([med], `Insert audio ${fileName}`);
          setSelectedIds([med.id]);
          updateSettings({ activeTool: 'select' });
          return { ok: true, message: `Inserted audio player for “${fileName}”.` };
        }

        if (isSupportedVideoFile({ name: fileName, type: mime })) {
          setFileProgress({ label: `Checking video ${fileName}…`, percent: 15 });
          await validateMediaBlob(file, 'video', fileName);
          const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
            setFileProgress({ label: stage ?? `Saving ${fileName}…`, percent: pct }),
          );
          if (saved.storageWarning) setStorageWarning(saved.storageWarning);

          const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
          const dims = getPageDimensions(activePage, pageEls);
          const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
          const vp = getViewport(activePage.id);
          const visibleTop = Math.round(vp.scrollTop / (vp.zoom || 1));
          const now = Date.now();
          const med: MediaElement = {
            id: crypto.randomUUID(),
            type: 'media',
            pageId: activePage.id,
            position: {
              x: offsetPt ? Math.max(20, Math.min(dims.width - 420, offsetPt.x)) : 64,
              y: offsetPt ? Math.max(20, offsetPt.y) : Math.max(64, visibleTop + 80),
            },
            size: { width: 400, height: 268 },
            rotation: 0,
            layerOrder: maxLayer + 1,
            groupId: null,
            createdAt: now,
            updatedAt: now,
            assetId: saved.asset.id,
            mediaKind: 'video',
            title: fileName,
            mimeType: saved.asset.mimeType,
            byteSize: saved.asset.size,
          };
          handleCommitElements([med], `Insert video ${fileName}`);
          setSelectedIds([med.id]);
          updateSettings({ activeTool: 'select' });
          return { ok: true, message: `Inserted video player for “${fileName}”.` };
        }

        const docKind = classifyDocumentFile({ name: fileName, type: mime });
        if (docKind === 'pdf') {
          setFileProgress({ label: `Reading PDF ${fileName}…`, percent: 10 });
          const info = await inspectPdfBlob(file, fileName, (pct) =>
            setFileProgress({ label: `Validating ${fileName}…`, percent: Math.round(pct * 0.5) }),
          );
          const saved = await saveFileAsAsset(file, fileName, 'application/pdf', (pct, stage) =>
            setFileProgress({
              label: stage ?? `Saving ${fileName}…`,
              percent: 50 + Math.round(pct * 0.5),
            }),
          );
          if (saved.storageWarning) setStorageWarning(saved.storageWarning);
          await registerPdfDocumentRecord(saved.asset.id, fileName, info.pageCount);
          setFileProgress(null);
          setPendingPdfChoice({
            assetId: saved.asset.id,
            fileName,
            mimeType: saved.asset.mimeType,
            byteSize: saved.asset.size,
            pageCount: info.pageCount,
            atPt: offsetPt,
          });
          return {
            ok: true,
            message: `Validated PDF “${fileName}” (${info.pageCount} pages). Choose how to open or insert it.`,
          };
        }

        if (docKind === 'docx') {
          setFileProgress({ label: `Checking Word document ${fileName}…`, percent: 20 });
          await parseWordDocx(file, fileName, (pct) =>
            setFileProgress({ label: `Reading ${fileName}…`, percent: Math.round(pct * 0.6) }),
          );
          const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
            setFileProgress({
              label: stage ?? `Saving ${fileName}…`,
              percent: 60 + Math.round(pct * 0.4),
            }),
          );
          if (saved.storageWarning) setStorageWarning(saved.storageWarning);
          const att = handleAttachFileCard(saved.asset, offsetPt);
          if (att) setPreviewAttachment(att);
          return {
            ok: true,
            message: `Attached Word document “${fileName}” (formatting simplified preview ready).`,
          };
        }

        if (docKind === 'xlsx') {
          setFileProgress({ label: `Checking Excel workbook ${fileName}…`, percent: 20 });
          await parseExcelWorkbook(file, fileName, (pct) =>
            setFileProgress({ label: `Reading ${fileName}…`, percent: Math.round(pct * 0.6) }),
          );
          const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
            setFileProgress({
              label: stage ?? `Saving ${fileName}…`,
              percent: 60 + Math.round(pct * 0.4),
            }),
          );
          if (saved.storageWarning) setStorageWarning(saved.storageWarning);
          const att = handleAttachFileCard(saved.asset, offsetPt);
          if (att) setPreviewAttachment(att);
          return {
            ok: true,
            message: `Attached Excel workbook “${fileName}” (sheet preview & cell import ready).`,
          };
        }

        // PowerPoint, legacy .doc/.xls, or general attachment files
        const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
          setFileProgress({ label: stage ?? `Attaching ${fileName}…`, percent: pct }),
        );
        if (saved.storageWarning) setStorageWarning(saved.storageWarning);
        handleAttachFileCard(saved.asset, offsetPt);
        if (docKind === 'ppt') {
          const pptMsg = `Attached “${fileName}”. Tip: Save slides as PDF if you want to insert pages and write on them.`;
          setUndoToast({ message: pptMsg });
          return { ok: true, message: pptMsg };
        }
        return { ok: true, message: `Attached “${fileName}” to the current page.` };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : `“${fileName}” appears to be damaged or in an unsupported format.`,
        };
      } finally {
        setFileProgress(null);
      }
    },
    [
      activePage,
      getViewport,
      handleAttachFileCard,
      handleCommitElements,
      settings.activeTool,
      updateSettings,
    ],
  );

  const handleIngestFiles = useCallback(
    async (fileList: FileList | File[], atPt?: Point2D) => {
      if (isReadOnlyRef.current || !activePage) return;
      const files = Array.from(fileList);
      if (files.length === 0) return;

      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        const fileName = file.name || `pasted-file-${Date.now()}`;
        const offsetPt = atPt
          ? { x: atPt.x + idx * 24, y: atPt.y + idx * 24 }
          : undefined;
        const result = await ingestSingleFile(file, offsetPt, idx);
        if (!result.ok) {
          setFileErrorModal({
            title: `Could not insert “${fileName}”`,
            message: result.message,
          });
        }
      }
    },
    [activePage, ingestSingleFile],
  );

  // Paste images or files directly from clipboard onto the active page
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (isReadOnlyRef.current || !activePage) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isTyping) return;

      const items = e.clipboardData?.items;
      const pastedFiles: File[] = [];
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.kind === 'file') {
            const f = item.getAsFile();
            if (f) {
              const ext = f.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
              const named =
                f.name && f.name !== 'image.png'
                  ? f
                  : new File([f], `pasted-image-${Date.now()}.${ext}`, { type: f.type || 'image/png' });
              pastedFiles.push(named);
            }
          }
        }
      } else if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
        pastedFiles.push(...Array.from(e.clipboardData.files));
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        void handleIngestFiles(pastedFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [activePage, handleIngestFiles]);

  const handleSaveRecording = useCallback(
    async (blob: Blob, kind: 'audio' | 'video', title: string, mimeType: string) => {
      if (isReadOnlyRef.current || !activePage) return;
      const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      const safeFileName = `${title.replace(/[^\w\s-]/g, '').trim() || kind}.${ext}`;
      const saved = await saveFileAsAsset(blob, safeFileName, mimeType, (pct, stage) =>
        setFileProgress({ label: stage ?? 'Saving recording…', percent: pct }),
      );
      setFileProgress(null);
      if (saved.storageWarning) setStorageWarning(saved.storageWarning);

      const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
      const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const vp = getViewport(activePage.id);
      const visibleTop = Math.round(vp.scrollTop / (vp.zoom || 1));
      const now = Date.now();
      const med: MediaElement = {
        id: crypto.randomUUID(),
        type: 'media',
        pageId: activePage.id,
        position: { x: 64, y: Math.max(64, visibleTop + 80) },
        size: kind === 'audio' ? { width: 340, height: 102 } : { width: 400, height: 268 },
        rotation: 0,
        layerOrder: maxLayer + 1,
        groupId: null,
        createdAt: now,
        updatedAt: now,
        assetId: saved.asset.id,
        mediaKind: kind,
        title,
        mimeType: saved.asset.mimeType,
        byteSize: saved.asset.size,
      };
      handleCommitElements([med], `Record ${kind}`);
      setSelectedIds([med.id]);
      updateSettings({ activeTool: 'select' });
    },
    [activePage, getViewport, handleCommitElements, updateSettings],
  );

  const handleApplyImageCrop = useCallback(
    (
      orig: ImageElement,
      crop: { x: number; y: number; width: number; height: number } | undefined,
      nextSize: { width: number; height: number },
    ) => {
      if (isReadOnlyRef.current) return;
      handleUpdateElements(
        [orig],
        [{ ...orig, crop, size: nextSize, updatedAt: Date.now() }],
        'Crop image',
      );
    },
    [handleUpdateElements],
  );

  const handleInsertExcelSelectionAsTable = useCallback(
    (rows: string[][], sheetName: string) => {
      const tableDoc = buildTipTapTableDocFromCells(rows);
      handleCreateTextBox(undefined, undefined, tableDoc);
      if (splitLayout.viewMode === 'split') {
        updateSplitLayout({ activePane: 'board', collapsedPane: 'none' });
      } else {
        updateSplitLayout({ viewMode: 'board', activePane: 'board' });
      }
      setUndoToast({
        message: `Inserted ${rows.length} rows from “${sheetName}” as an editable table (original workbook kept).`,
      });
    },
    [handleCreateTextBox, splitLayout.viewMode, updateSplitLayout],
  );

  // Day 7 & 8: Multi-tab Reference Viewer handlers (opens alongside board in Split mode or stays in current mode)
  const openAssetInReferenceViewer = useCallback(
    (asset: { id: string; name: string; mimeType: string }) => {
      const kind = getReferenceKindForAsset(asset);
      if (!kind) {
        setFileErrorModal({
          title: `Cannot open “${asset.name}” in Reference Viewer`,
          message:
            'The Reference Viewer opens PDFs, images (PNG/JPG/WEBP/GIF), Word (.docx), and Excel (.xlsx) files.',
        });
        return;
      }
      const curTabs = settings.referenceTabs ?? [];
      const exists = curTabs.some((t) => t.id === asset.id);
      const nextTabs: ReferenceTab[] = exists
        ? curTabs
        : [
            ...curTabs,
            {
              id: asset.id,
              assetId: asset.id,
              fileName: asset.name,
              mimeType: asset.mimeType,
              kind,
            },
          ];
      const nextViewMode: SplitViewMode =
        splitLayout.viewMode === 'reference' ? 'reference' : 'split';
      updateSettings({
        referenceTabs: nextTabs,
        activeReferenceTabId: asset.id,
        referenceViewerOpen: nextViewMode === 'reference',
        splitLayout: {
          ...splitLayout,
          viewMode: nextViewMode,
          collapsedPane: 'none',
          activePane: 'reference',
        },
      });
    },
    [settings.referenceTabs, splitLayout, updateSettings],
  );

  const handleCloseReferenceTab = useCallback(
    (tabId: string) => {
      const curTabs = settings.referenceTabs ?? [];
      const idx = curTabs.findIndex((t) => t.id === tabId);
      const nextTabs = curTabs.filter((t) => t.id !== tabId);
      let nextActive = settings.activeReferenceTabId ?? null;
      if (nextActive === tabId) {
        nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)]?.id ?? null;
      }
      updateSettings({
        referenceTabs: nextTabs,
        activeReferenceTabId: nextActive,
      });
    },
    [settings.activeReferenceTabId, settings.referenceTabs, updateSettings],
  );

  const handleCloseOtherReferenceTabs = useCallback(
    (keepTabId: string) => {
      const curTabs = settings.referenceTabs ?? [];
      const kept = curTabs.filter((t) => t.id === keepTabId);
      if (kept.length === 0) return;
      updateSettings({
        referenceTabs: kept,
        activeReferenceTabId: keepTabId,
      });
    },
    [settings.referenceTabs, updateSettings],
  );

  const handleReorderReferenceTab = useCallback(
    (tabId: string, direction: -1 | 1) => {
      const curTabs = [...(settings.referenceTabs ?? [])];
      const idx = curTabs.findIndex((t) => t.id === tabId);
      if (idx === -1) return;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= curTabs.length) return;
      const [moved] = curTabs.splice(idx, 1);
      curTabs.splice(targetIdx, 0, moved);
      updateSettings({ referenceTabs: curTabs });
    },
    [settings.referenceTabs, updateSettings],
  );

  const handleToggleReferenceGroup = useCallback(
    (group: keyof ReferenceVisibleGroups) => {
      const currentGroups =
        splitLayout.referenceVisibleGroups ?? createDefaultReferenceVisibleGroups();
      updateSplitLayout({
        referenceVisibleGroups: {
          ...currentGroups,
          [group]: !currentGroups[group],
        },
      });
    },
    [splitLayout.referenceVisibleGroups, updateSplitLayout],
  );

  const handleChangeReferencePageLayout = useCallback(
    (pageLayout: ReferencePageLayout) => {
      updateSplitLayout({ referencePageLayout: pageLayout });
    },
    [updateSplitLayout],
  );

  const handleOpenFilesInReferenceViewer = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      const addedTabs: ReferenceTab[] = [];

      for (const file of files) {
        const fileName = file.name || `file-${Date.now()}`;
        const mime = inferMimeType({ name: fileName, type: file.type });
        const refKind = getReferenceKindForAsset({ name: fileName, mimeType: mime });
        if (!refKind) {
          setFileErrorModal({
            title: `Unsupported reference file “${fileName}”`,
            message:
              'Please choose a PDF, PNG/JPG/WEBP/GIF image, Word (.docx), or Excel (.xlsx) file.',
          });
          continue;
        }
        try {
          if (file.size <= 0) {
            throw new Error(`“${fileName}” is empty (0 bytes) and cannot be opened.`);
          }
          if (refKind === 'image') {
            await validateImageBlob(file, fileName);
          } else if (refKind === 'pdf') {
            setFileProgress({ label: `Opening PDF ${fileName}…`, percent: 15 });
            const info = await inspectPdfBlob(file, fileName, (pct) =>
              setFileProgress({ label: `Validating ${fileName}…`, percent: Math.round(pct * 0.5) }),
            );
            const saved = await saveFileAsAsset(file, fileName, 'application/pdf', (pct, stage) =>
              setFileProgress({ label: stage ?? `Saving ${fileName}…`, percent: 50 + Math.round(pct * 0.5) }),
            );
            if (saved.storageWarning) setStorageWarning(saved.storageWarning);
            await registerPdfDocumentRecord(saved.asset.id, fileName, info.pageCount);
            addedTabs.push({
              id: saved.asset.id,
              assetId: saved.asset.id,
              fileName,
              mimeType: saved.asset.mimeType,
              kind: 'pdf',
            });
            continue;
          } else if (refKind === 'docx') {
            await parseWordDocx(file, fileName);
          } else if (refKind === 'xlsx') {
            await parseExcelWorkbook(file, fileName);
          }

          const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
            setFileProgress({ label: stage ?? `Saving ${fileName}…`, percent: pct }),
          );
          if (saved.storageWarning) setStorageWarning(saved.storageWarning);
          addedTabs.push({
            id: saved.asset.id,
            assetId: saved.asset.id,
            fileName,
            mimeType: saved.asset.mimeType,
            kind: refKind,
          });
        } catch (err) {
          setFileErrorModal({
            title: `Could not open “${fileName}”`,
            message:
              err instanceof Error
                ? err.message
                : `“${fileName}” appears to be damaged or unreadable.`,
          });
        } finally {
          setFileProgress(null);
        }
      }

      if (addedTabs.length > 0) {
        const curTabs = settings.referenceTabs ?? [];
        const existingIds = new Set(curTabs.map((t) => t.id));
        const merged = [
          ...curTabs,
          ...addedTabs.filter((t) => !existingIds.has(t.id)),
        ];
        const nextViewMode: SplitViewMode =
          splitLayout.viewMode === 'reference' ? 'reference' : 'split';
        updateSettings({
          referenceTabs: merged,
          activeReferenceTabId: addedTabs[addedTabs.length - 1].id,
          referenceViewerOpen: nextViewMode === 'reference',
          splitLayout: {
            ...splitLayout,
            viewMode: nextViewMode,
            collapsedPane: 'none',
            activePane: 'reference',
          },
        });
      }
    },
    [settings.referenceTabs, splitLayout, updateSettings],
  );

  const handleInsertImageAssetToCanvas = useCallback(
    async (asset: Asset) => {
      if (isReadOnlyRef.current || !activePage) return;
      try {
        const natural = await validateImageBlob(asset.data, asset.name);
        const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
        const dims = getPageDimensions(activePage, pageEls);
        const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
        const maxInitW = Math.min(440, Math.max(180, dims.width - 80));
        const scale = natural.width > maxInitW ? maxInitW / natural.width : 1;
        const now = Date.now();
        const imgEl: ImageElement = {
          id: crypto.randomUUID(),
          type: 'image',
          pageId: activePage.id,
          position: { x: 64, y: 72 },
          size: {
            width: Math.max(64, Math.round(natural.width * scale)),
            height: Math.max(48, Math.round(natural.height * scale)),
          },
          rotation: 0,
          layerOrder: maxLayer + 1,
          groupId: null,
          createdAt: now,
          updatedAt: now,
          assetId: asset.id,
          naturalWidth: natural.width,
          naturalHeight: natural.height,
          title: asset.name,
        };
        handleCommitElements([imgEl], `Insert image ${asset.name}`);
        setSelectedIds([imgEl.id]);
        updateSettings({
          activeTool: 'select',
          referenceViewerOpen: false,
          splitLayout: {
            ...splitLayout,
            viewMode: splitLayout.viewMode === 'split' ? 'split' : 'board',
            collapsedPane: 'none',
            activePane: 'board',
          },
        });
      } catch (err) {
        setFileErrorModal({
          title: `Could not insert “${asset.name}”`,
          message: err instanceof Error ? err.message : 'Unable to insert image.',
        });
      }
    },
    [activePage, handleCommitElements, splitLayout, updateSettings],
  );

  // Day 8: Lesson Workspaces save, update, reopen, rename & delete
  const buildLessonRecord = useCallback(
    async (id: string, name: string, createdAt: number): Promise<LessonWorkspace | null> => {
      if (!activeNotebook || !activeSection) return null;
      flushAllPendingTextEdits();
      await flushSave();
      const refTabs = settings.referenceTabs ?? [];
      const refStates = await captureReferencePageStates(refTabs);
      const secPages = pages
        .filter((p) => p.deletedAt === null && p.sectionId === activeSection.id)
        .sort((a, b) => a.order - b.order);
      const pageIdSet = new Set(secPages.map((p) => p.id));
      const secElements = elementsRef.current.filter((el) => pageIdSet.has(el.pageId));
      const vpRecord: Record<string, PageViewportState> = {};
      for (const p of secPages) {
        if (viewports[p.id]) vpRecord[p.id] = { ...viewports[p.id] };
      }
      return {
        id,
        name: name.trim(),
        notebookId: activeNotebook.id,
        sectionId: activeSection.id,
        activePageId: activePage?.id ?? secPages[0]?.id ?? null,
        boardPageIds: secPages.map((p) => p.id),
        referenceTabs: structuredClone(refTabs),
        activeReferenceTabId: settings.activeReferenceTabId ?? null,
        referencePageStates: refStates,
        boardViewports: vpRecord,
        splitLayout: { ...splitLayout },
        snapshot: {
          pages: structuredClone(secPages),
          elements: structuredClone(secElements),
        },
        createdAt,
        updatedAt: Date.now(),
      };
    },
    [
      activeNotebook,
      activePage?.id,
      activeSection,
      flushAllPendingTextEdits,
      flushSave,
      pages,
      settings.activeReferenceTabId,
      settings.referenceTabs,
      splitLayout,
      viewports,
    ],
  );

  const handleSaveNewLesson = useCallback(
    async (name: string) => {
      if (isReadOnlyRef.current) return;
      const now = Date.now();
      const lesson = await buildLessonRecord(crypto.randomUUID(), name, now);
      if (!lesson) return;
      await saveLessonWorkspace(lesson);
      setLessons((prev) => [lesson, ...prev.filter((l) => l.id !== lesson.id)]);
      updateSettings({ activeLessonId: lesson.id });
      window.setTimeout(() => void flushSave(), 20);
      setLessonsModalOpen(false);
      setUndoToast({ message: `Saved lesson “${lesson.name}”.` });
    },
    [buildLessonRecord, flushSave, updateSettings],
  );

  const handleUpdateActiveLesson = useCallback(async () => {
    if (isReadOnlyRef.current || !settings.activeLessonId) return;
    const existing = lessons.find((l) => l.id === settings.activeLessonId);
    if (!existing) return;
    const updated = await buildLessonRecord(existing.id, existing.name, existing.createdAt);
    if (!updated) return;
    await saveLessonWorkspace(updated);
    setLessons((prev) =>
      [updated, ...prev.filter((l) => l.id !== updated.id)].sort(
        (a, b) => b.updatedAt - a.updatedAt,
      ),
    );
    window.setTimeout(() => void flushSave(), 20);
    setLessonsModalOpen(false);
    setUndoToast({ message: `Updated lesson “${updated.name}”.` });
  }, [buildLessonRecord, flushSave, lessons, settings.activeLessonId]);

  const handleOpenLesson = useCallback(
    async (lesson: LessonWorkspace) => {
      flushAllPendingTextEdits();
      setEditingTextId(null);
      setSelectedIds([]);

      // Restore any deleted/missing notebook, section, board pages & elements from snapshot
      const now = Date.now();
      const snapPages = lesson.snapshot?.pages ?? [];
      const snapEls = lesson.snapshot?.elements ?? [];
      const restoredPageIds = new Set(snapPages.map((p) => p.id));

      const nextNotebooks = notebooks.map((n) =>
        n.id === lesson.notebookId && n.deletedAt !== null ? { ...n, deletedAt: null, updatedAt: now } : n,
      );
      const nextSections = sections.map((s) =>
        s.id === lesson.sectionId && s.deletedAt !== null ? { ...s, deletedAt: null, updatedAt: now } : s,
      );

      let nextPages = [...pages];
      if (snapPages.length > 0) {
        const map = new Map(nextPages.map((p) => [p.id, p]));
        for (const sp of snapPages) {
          map.set(sp.id, { ...structuredClone(sp), deletedAt: null });
        }
        nextPages = Array.from(map.values()).sort((a, b) => a.order - b.order);
      }

      let nextElements = [...elementsRef.current];
      const deletedElIds: string[] = [];
      if (snapPages.length > 0) {
        for (const el of nextElements) {
          if (restoredPageIds.has(el.pageId)) {
            deletedElIds.push(el.id);
          }
        }
        nextElements = [
          ...nextElements.filter((el) => !restoredPageIds.has(el.pageId)),
          ...structuredClone(snapEls),
        ];
      }

      await restoreReferencePageStates(lesson.referencePageStates);

      if (!isReadOnlyRef.current) {
        await storageRepository.saveSnapshot({
          notebooks: nextNotebooks.filter((n) => n.id === lesson.notebookId),
          sections: nextSections.filter((s) => s.id === lesson.sectionId),
          pages: snapPages.map((p) => ({ ...p, deletedAt: null })),
          elements: snapEls,
          deletedElementIds: deletedElIds,
        });
      }

      setNotebooks(nextNotebooks);
      setSections(nextSections);
      setPages(nextPages);
      elementsRef.current = nextElements;
      setElements(nextElements);

      if (lesson.boardViewports) {
        setViewports((prev) => ({ ...prev, ...lesson.boardViewports }));
      }

      const targetPageId =
        lesson.activePageId &&
        nextPages.some((p) => p.id === lesson.activePageId && p.deletedAt === null)
          ? lesson.activePageId
          : nextPages.find((p) => p.sectionId === lesson.sectionId && p.deletedAt === null)?.id ??
            activePage?.id ??
            null;

      updateSettings({
        activeNotebookId: lesson.notebookId,
        activeSectionId: lesson.sectionId,
        activePageId: targetPageId,
        referenceTabs: structuredClone(lesson.referenceTabs),
        activeReferenceTabId: lesson.activeReferenceTabId,
        splitLayout: { ...createDefaultSplitLayout(), ...lesson.splitLayout },
        referenceViewerOpen: lesson.splitLayout.viewMode === 'reference',
        activeLessonId: lesson.id,
        recentPageIds: pushRecentId(settings.recentPageIds, targetPageId),
      });
      setLessonRestoreNonce((n) => n + 1);
      window.setTimeout(() => void flushSave(), 20);
      setLessonsModalOpen(false);
      setUndoToast({ message: `Opened lesson “${lesson.name}”.` });
    },
    [
      activePage?.id,
      flushAllPendingTextEdits,
      flushSave,
      notebooks,
      pages,
      pushRecentId,
      sections,
      settings.recentPageIds,
      updateSettings,
    ],
  );

  const handleRenameLesson = useCallback(async (id: string, name: string) => {
    await renameLessonWorkspace(id, name);
    setLessons((prev) =>
      prev.map((l) => (l.id === id ? { ...l, name, updatedAt: Date.now() } : l)),
    );
  }, []);

  const handleDeleteLesson = useCallback(
    async (id: string) => {
      await deleteLessonWorkspace(id);
      setLessons((prev) => prev.filter((l) => l.id !== id));
      if (settings.activeLessonId === id) {
        updateSettings({ activeLessonId: null });
      }
    },
    [settings.activeLessonId, updateSettings],
  );

  const activeViewport = activePage
    ? getViewport(activePage.id)
    : { scrollLeft: 0, scrollTop: 0, zoom: 1 };

  const boardCanUndo = activePage ? undoManagerRef.current.canUndo(activePage.id) : false;
  const boardCanRedo = activePage ? undoManagerRef.current.canRedo(activePage.id) : false;
  const undoLabel = activePage ? undoManagerRef.current.getUndoLabel(activePage.id) : null;
  const redoLabel = activePage ? undoManagerRef.current.getRedoLabel(activePage.id) : null;

  const canUndo = isReferenceUndoActive ? Boolean(pdfUndoBridge?.canUndo) : boardCanUndo;
  const canRedo = isReferenceUndoActive ? Boolean(pdfUndoBridge?.canRedo) : boardCanRedo;
  const handleEffectiveUndo = () => {
    if (isReferenceUndoActive) pdfUndoBridge?.undo();
    else handleUndo();
  };
  const handleEffectiveRedo = () => {
    if (isReferenceUndoActive) pdfUndoBridge?.redo();
    else handleRedo();
  };

  // Add-On A: Writing panel right-click / long-press / keyboard context menu helpers
  const pasteClipboardAtPoint = useCallback(
    (pt: Point2D) => {
      if (isReadOnly || !activePage || clipboardElements.length === 0) return;
      const bounds = getElementsBounds(clipboardElements);
      const maxLayer = activePageElements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const dx = bounds ? pt.x - bounds.x : 22;
      const dy = bounds ? pt.y - bounds.y : 22;
      const pasted = cloneElementsWithOffset(clipboardElements, dx, dy, maxLayer).map((el) => ({
        ...el,
        pageId: activePage.id,
      }));
      handleCommitElements(pasted, 'Paste');
      setSelectedIds(pasted.map((el) => el.id));
    },
    [activePage, activePageElements, clipboardElements, handleCommitElements, isReadOnly],
  );

  const reorderTargetElementsLayer = useCallback(
    (targets: PageElement[], mode: 'front' | 'forward' | 'backward' | 'back') => {
      if (isReadOnly || targets.length === 0) return;
      const targetIds = new Set(targets.map((t) => t.id));
      const now = Date.now();
      const sorted = [...activePageElements].sort((a, b) => a.layerOrder - b.layerOrder);
      let reordered: PageElement[];

      if (mode === 'front') {
        const others = sorted.filter((el) => !targetIds.has(el.id));
        const picked = sorted.filter((el) => targetIds.has(el.id));
        reordered = [...others, ...picked];
      } else if (mode === 'back') {
        const picked = sorted.filter((el) => targetIds.has(el.id));
        const others = sorted.filter((el) => !targetIds.has(el.id));
        reordered = [...picked, ...others];
      } else if (mode === 'forward') {
        reordered = [...sorted];
        for (let i = reordered.length - 2; i >= 0; i--) {
          if (targetIds.has(reordered[i].id) && !targetIds.has(reordered[i + 1].id)) {
            const tmp = reordered[i];
            reordered[i] = reordered[i + 1];
            reordered[i + 1] = tmp;
          }
        }
      } else {
        reordered = [...sorted];
        for (let i = 1; i < reordered.length; i++) {
          if (targetIds.has(reordered[i].id) && !targetIds.has(reordered[i - 1].id)) {
            const tmp = reordered[i];
            reordered[i] = reordered[i - 1];
            reordered[i - 1] = tmp;
          }
        }
      }

      const removed: PageElement[] = [];
      const added: PageElement[] = [];
      reordered.forEach((el, idx) => {
        const nextLayer = idx + 1;
        if (el.layerOrder !== nextLayer) {
          removed.push(el);
          added.push({ ...el, layerOrder: nextLayer, updatedAt: now });
        }
      });
      if (removed.length > 0) {
        handleUpdateElements(removed, added, 'Change layer order');
      }
    },
    [activePageElements, handleUpdateElements, isReadOnly],
  );

  const alignTargetElements = useCallback(
    (targets: PageElement[], align: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
      if (isReadOnly || targets.length < 2) return;
      const groupBounds = getElementsBounds(targets);
      if (!groupBounds) return;
      const now = Date.now();
      const updated = targets.map((el) => {
        let dx = 0;
        let dy = 0;
        if (align === 'left') dx = groupBounds.x - el.position.x;
        else if (align === 'center') {
          dx = groupBounds.x + groupBounds.width / 2 - (el.position.x + el.size.width / 2);
        } else if (align === 'right') {
          dx = groupBounds.x + groupBounds.width - (el.position.x + el.size.width);
        } else if (align === 'top') dy = groupBounds.y - el.position.y;
        else if (align === 'middle') {
          dy = groupBounds.y + groupBounds.height / 2 - (el.position.y + el.size.height / 2);
        } else if (align === 'bottom') {
          dy = groupBounds.y + groupBounds.height - (el.position.y + el.size.height);
        }
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return el;

        if (el.type === 'stroke') {
          const pts = el.points.map((p) => ({
            ...p,
            x: Math.round((p.x + dx) * 100) / 100,
            y: Math.round((p.y + dy) * 100) / 100,
          }));
          return {
            ...el,
            points: pts,
            position: { x: el.position.x + dx, y: el.position.y + dy },
            updatedAt: now,
          };
        }
        if (el.type === 'shape') {
          const nextData = { ...el.data };
          if (nextData.x1 !== undefined) nextData.x1 += dx;
          if (nextData.y1 !== undefined) nextData.y1 += dy;
          if (nextData.x2 !== undefined) nextData.x2 += dx;
          if (nextData.y2 !== undefined) nextData.y2 += dy;
          if (nextData.cx !== undefined) nextData.cx += dx;
          if (nextData.cy !== undefined) nextData.cy += dy;
          return {
            ...el,
            position: { x: el.position.x + dx, y: el.position.y + dy },
            data: nextData,
            updatedAt: now,
          };
        }
        return {
          ...el,
          position: { x: el.position.x + dx, y: el.position.y + dy },
          updatedAt: now,
        };
      });
      handleUpdateElements(targets, updated, `Align ${align}`);
    },
    [handleUpdateElements, isReadOnly],
  );

  const rotateTargetElements90 = useCallback(
    (targets: PageElement[]) => {
      if (isReadOnly || targets.length === 0) return;
      const bounds = getElementsBounds(targets);
      if (!bounds) return;
      const center: Point2D = {
        x: bounds.x + bounds.width / 2,
        y: bounds.y + bounds.height / 2,
      };
      const rotated = rotateElementsAroundCenter(
        targets,
        center,
        Math.PI / 2,
        activePageElements,
      );
      handleUpdateElements(targets, rotated, 'Rotate 90°');
    },
    [activePageElements, handleUpdateElements, isReadOnly],
  );

  const resetImageToNaturalSize = useCallback(
    async (imgEl: ImageElement) => {
      if (isReadOnly) return;
      let natW = imgEl.naturalWidth;
      let natH = imgEl.naturalHeight;
      if (!natW || !natH) {
        const asset = await getAssetById(imgEl.assetId);
        if (asset) {
          const dims = await validateImageBlob(asset.data, asset.name).catch(() => null);
          if (dims) {
            natW = dims.width;
            natH = dims.height;
          }
        }
      }
      if (!natW || !natH) return;
      const srcW = imgEl.crop ? (imgEl.crop.width / 100) * natW : natW;
      const srcH = imgEl.crop ? (imgEl.crop.height / 100) * natH : natH;
      const maxWidth = 600;
      const scale = srcW > maxWidth ? maxWidth / srcW : 1;
      const nextSize = {
        width: Math.max(48, Math.round(srcW * scale)),
        height: Math.max(36, Math.round(srcH * scale)),
      };
      handleUpdateElements(
        [imgEl],
        [{ ...imgEl, size: nextSize, rotation: 0, updatedAt: Date.now() }],
        'Reset image size',
      );
    },
    [handleUpdateElements, isReadOnly],
  );

  const handleReplaceImageFileSelected = useCallback(
    async (file: File) => {
      const target = replaceImageTargetRef.current;
      replaceImageTargetRef.current = null;
      if (!target || isReadOnlyRef.current) return;
      const fileName = file.name || `image-${Date.now()}`;
      const mime = inferMimeType({ name: fileName, type: file.type });
      if (!isSupportedImageFile({ name: fileName, type: mime })) {
        setFileErrorModal({
          title: `Unsupported image “${fileName}”`,
          message: 'Please choose a PNG, JPG, WEBP, or GIF image.',
        });
        return;
      }
      try {
        setFileProgress({ label: `Checking image ${fileName}…`, percent: 15 });
        const natural = await validateImageBlob(file, fileName);
        const saved = await saveFileAsAsset(file, fileName, mime, (pct, stage) =>
          setFileProgress({ label: stage ?? `Saving ${fileName}…`, percent: pct }),
        );
        if (saved.storageWarning) setStorageWarning(saved.storageWarning);
        const currentEl =
          elementsRef.current.find(
            (e): e is ImageElement => e.type === 'image' && e.id === target.id,
          ) ?? target;
        const aspect = natural.height / Math.max(1, natural.width);
        const nextW = currentEl.size.width;
        const nextH = Math.max(36, Math.round(nextW * aspect));
        handleUpdateElements(
          [currentEl],
          [
            {
              ...currentEl,
              assetId: saved.asset.id,
              naturalWidth: natural.width,
              naturalHeight: natural.height,
              crop: undefined,
              size: { width: nextW, height: nextH },
              title: fileName,
              updatedAt: Date.now(),
            },
          ],
          `Replace image (${fileName})`,
        );
        setUndoToast({ message: `Replaced image with “${fileName}”.` });
      } catch (err) {
        setFileErrorModal({
          title: `Could not replace image`,
          message:
            err instanceof Error
              ? err.message
              : `Unable to load “${fileName}” as PNG, JPG, WEBP, or GIF.`,
        });
      } finally {
        setFileProgress(null);
      }
    },
    [handleUpdateElements],
  );

  const toggleMediaPlayback = useCallback((mediaEl: MediaElement) => {
    const wrapper = document.querySelector(`[data-object-id="${mediaEl.id}"]`);
    const player = wrapper?.querySelector(
      mediaEl.mediaKind === 'audio' ? 'audio' : 'video',
    ) as HTMLMediaElement | null;
    if (!player) return;
    if (player.paused) {
      void player.play().catch(() => undefined);
    } else {
      player.pause();
    }
  }, []);

  const downloadElementAsset = useCallback(async (assetId: string, fallbackName: string) => {
    const asset = await getAssetById(assetId);
    if (!asset) return;
    triggerBlobDownload(asset.data, asset.name || fallbackName);
  }, []);

  const addBookmarkAtPageY = useCallback(
    (label: string, pageY: number) => {
      if (isReadOnly || !activePage) return;
      const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
      const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const now = Date.now();
      const bm: BookmarkElement = {
        id: crypto.randomUUID(),
        type: 'bookmark',
        pageId: activePage.id,
        position: { x: 24, y: Math.max(24, Math.round(pageY)) },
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
    [activePage, handleCommitElements, isReadOnly, settings.customAccent],
  );

  const insertPageBreakAtPageY = useCallback(
    (pageY: number) => {
      if (isReadOnly || !activePage) return;
      const pageEls = elementsRef.current.filter((e) => e.pageId === activePage.id);
      const dims = getPageDimensions(activePage, pageEls);
      const maxLayer = pageEls.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const now = Date.now();
      const pb: PageBreakElement = {
        id: crypto.randomUUID(),
        type: 'page-break',
        pageId: activePage.id,
        position: { x: 0, y: Math.max(40, Math.round(pageY)) },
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
    },
    [activePage, handleCommitElements, isReadOnly],
  );

  const handleResolveCanvasContextMenu = useCallback(
    (req: PageCanvasContextRequest): ContextMenuRequest | null => {
      if (!activePage) return null;
      const { target, pagePoint, clientX, clientY, source } = req;

      const normalizeDeg = (deg: number) => {
        const mod = ((deg % 360) + 360) % 360;
        return Math.round((mod > 180 ? mod - 360 : mod) * 10) / 10;
      };

      // 1. Measuring instruments
      if (target.kind === 'instrument') {
        if (target.instrument === 'ruler') {
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: 'Ruler',
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'ruler-rot-plus15',
                label: 'Rotate +15°',
                icon: <RotateCw className="h-4 w-4" />,
                onSelect: () =>
                  setRulerState((r) => ({ ...r, angleDeg: normalizeDeg(r.angleDeg + 15) })),
              },
              {
                type: 'action',
                id: 'ruler-rot-minus15',
                label: 'Rotate -15°',
                icon: <RotateCcw className="h-4 w-4" />,
                onSelect: () =>
                  setRulerState((r) => ({ ...r, angleDeg: normalizeDeg(r.angleDeg - 15) })),
              },
              {
                type: 'action',
                id: 'ruler-snap-0',
                label: 'Snap horizontal (0°)',
                onSelect: () => setRulerState((r) => ({ ...r, angleDeg: 0 })),
              },
              {
                type: 'action',
                id: 'ruler-snap-90',
                label: 'Snap vertical (90°)',
                onSelect: () => setRulerState((r) => ({ ...r, angleDeg: 90 })),
              },
              {
                type: 'action',
                id: 'ruler-exact-angle',
                label: 'Set exact angle…',
                icon: <SlidersHorizontal className="h-4 w-4" />,
                onSelect: () =>
                  setInstrumentValueModal({
                    kind: 'ruler-angle',
                    value: String(Math.round(rulerState.angleDeg * 10) / 10),
                  }),
              },
              { type: 'separator', id: 'ruler-sep-1' },
              {
                type: 'action',
                id: 'ruler-reset',
                label: 'Reset position',
                onSelect: () =>
                  setRulerState((r) => ({ ...r, x: 390, y: 360, angleDeg: 0 })),
              },
              {
                type: 'action',
                id: 'ruler-hide',
                label: 'Hide ruler',
                icon: <EyeOff className="h-4 w-4" />,
                onSelect: () => setRulerState((r) => ({ ...r, visible: false })),
              },
            ],
          };
        }

        if (target.instrument === 'protractor') {
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: 'Protractor',
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'prot-rot-plus15',
                label: 'Rotate +15°',
                icon: <RotateCw className="h-4 w-4" />,
                onSelect: () =>
                  setProtractorState((p) => ({
                    ...p,
                    angleDeg: normalizeDeg(p.angleDeg + 15),
                  })),
              },
              {
                type: 'action',
                id: 'prot-rot-minus15',
                label: 'Rotate -15°',
                icon: <RotateCcw className="h-4 w-4" />,
                onSelect: () =>
                  setProtractorState((p) => ({
                    ...p,
                    angleDeg: normalizeDeg(p.angleDeg - 15),
                  })),
              },
              {
                type: 'action',
                id: 'prot-level',
                label: 'Level baseline (0°)',
                onSelect: () => setProtractorState((p) => ({ ...p, angleDeg: 0 })),
              },
              {
                type: 'action',
                id: 'prot-exact-angle',
                label: 'Set exact angle…',
                icon: <SlidersHorizontal className="h-4 w-4" />,
                onSelect: () =>
                  setInstrumentValueModal({
                    kind: 'protractor-angle',
                    value: String(Math.round(protractorState.angleDeg * 10) / 10),
                  }),
              },
              { type: 'separator', id: 'prot-sep-1' },
              {
                type: 'action',
                id: 'prot-reset',
                label: 'Reset position',
                onSelect: () =>
                  setProtractorState((p) => ({ ...p, x: 390, y: 480, angleDeg: 0 })),
              },
              {
                type: 'action',
                id: 'prot-hide',
                label: 'Hide protractor',
                icon: <EyeOff className="h-4 w-4" />,
                onSelect: () => setProtractorState((p) => ({ ...p, visible: false })),
              },
            ],
          };
        }

        // Compass
        return {
          areaId: 'writing-panel',
          areaTitle: 'Writing panel',
          subtitle: 'Compass',
          x: clientX,
          y: clientY,
          source,
          items: [
            {
              type: 'action',
              id: 'comp-set-radius',
              label: `Set radius (${compassState.radiusCm.toFixed(1)} cm)…`,
              icon: <SlidersHorizontal className="h-4 w-4" />,
              onSelect: () =>
                setInstrumentValueModal({
                  kind: 'compass-radius',
                  value: compassState.radiusCm.toFixed(1),
                }),
            },
            {
              type: 'action',
              id: 'comp-draw-circle',
              label: 'Draw full circle',
              icon: <CompassIcon className="h-4 w-4" />,
              disabled: isReadOnly,
              onSelect: () => {
                const radiusUnits = compassState.radiusCm * UNITS_PER_CM;
                const maxLayer = activePageElements.reduce(
                  (m, el) => Math.max(m, el.layerOrder),
                  0,
                );
                const shape = buildShapeElement({
                  pageId: activePage.id,
                  shapeKind: 'arc',
                  position: {
                    x: compassState.x - radiusUnits,
                    y: compassState.y - radiusUnits,
                  },
                  size: { width: radiusUnits * 2, height: radiusUnits * 2 },
                  strokeColour: settings.defaultPenColour,
                  fillColour: 'transparent',
                  strokeWidth: Math.max(2, settings.shapeStrokeWidth ?? 2.6),
                  opacity: 1,
                  layerOrder: maxLayer + 1,
                  data: {
                    startAngleDeg: 0,
                    endAngleDeg: 360,
                  },
                });
                handleCommitShape(shape);
              },
            },
            { type: 'separator', id: 'comp-sep-1' },
            {
              type: 'action',
              id: 'comp-reset',
              label: 'Reset position',
              onSelect: () =>
                setCompassState((c) => ({ ...c, x: 390, y: 420, armAngleDeg: -35 })),
            },
            {
              type: 'action',
              id: 'comp-hide',
              label: 'Hide compass',
              icon: <EyeOff className="h-4 w-4" />,
              onSelect: () => setCompassState((c) => ({ ...c, visible: false })),
            },
          ],
        };
      }

      // 2. Empty canvas
      if (target.kind === 'empty') {
        const curTool = settings.activeTool ?? 'pen';
        const toolEntries: ContextMenuEntry[] = (
          [
            { id: 'pen', label: 'Pen', icon: <Pen className="h-4 w-4" /> },
            { id: 'highlighter', label: 'Highlighter', icon: <Highlighter className="h-4 w-4" /> },
            { id: 'eraser', label: 'Eraser', icon: <Eraser className="h-4 w-4" /> },
            { id: 'select', label: 'Select', icon: <MousePointer2 className="h-4 w-4" /> },
            { id: 'text', label: 'Text', icon: <Type className="h-4 w-4" /> },
            { id: 'shape', label: 'Shapes', icon: <ShapesIcon className="h-4 w-4" /> },
            { id: 'hand', label: 'Hand / Pan', icon: <Hand className="h-4 w-4" /> },
            { id: 'laser', label: 'Laser pointer', icon: <Sparkles className="h-4 w-4" /> },
          ] as { id: ActiveCanvasTool; label: string; icon: React.ReactNode }[]
        ).map((t) => ({
          type: 'action',
          id: `canvas-tool-${t.id}`,
          label: t.label,
          icon: t.icon,
          role: 'menuitemradio',
          checked: curTool === t.id,
          onSelect: () => updateSettings({ activeTool: t.id }),
        }));

        const paperOptions: { id: PaperPattern; label: string }[] = [
          { id: 'blank', label: 'Blank' },
          { id: 'ruled', label: 'Ruled (7.1 mm)' },
          { id: 'narrow-ruled', label: 'Narrow ruled' },
          { id: 'wide-ruled', label: 'Wide ruled' },
          { id: 'grid', label: 'Grid (5 mm)' },
          { id: 'dotted', label: 'Dotted' },
          { id: 'engineering', label: 'Engineering graph' },
        ];

        return {
          areaId: 'writing-panel',
          areaTitle: 'Writing panel',
          subtitle: activePage.title,
          x: clientX,
          y: clientY,
          source,
          items: [
            {
              type: 'action',
              id: 'canvas-paste',
              label:
                clipboardElements.length > 0
                  ? `Paste (${clipboardElements.length})`
                  : 'Paste',
              icon: <ClipboardPaste className="h-4 w-4" />,
              shortcut: 'Ctrl+V',
              disabled: isReadOnly || clipboardElements.length === 0,
              onSelect: () => pasteClipboardAtPoint(pagePoint),
            },
            {
              type: 'action',
              id: 'canvas-select-all',
              label: 'Select all on page',
              icon: <Lasso className="h-4 w-4" />,
              disabled: activePageElements.length === 0,
              onSelect: () => {
                setSelectedIds(activePageElements.map((e) => e.id));
                if (settings.activeTool !== 'select') {
                  updateSettings({ activeTool: 'select' });
                }
              },
            },
            { type: 'separator', id: 'canvas-sep-1' },
            {
              type: 'submenu',
              id: 'canvas-insert-sub',
              label: 'Insert',
              icon: <FilePlus2 className="h-4 w-4" />,
              disabled: isReadOnly,
              items: [
                {
                  type: 'action',
                  id: 'canvas-ins-text',
                  label: 'Text box here',
                  icon: <Type className="h-4 w-4" />,
                  onSelect: () => handleCreateTextBox(undefined, pagePoint),
                },
                {
                  type: 'action',
                  id: 'canvas-ins-eq',
                  label: 'Equation…',
                  onSelect: () => setEquationModalState({ open: true, editing: null }),
                },
                {
                  type: 'action',
                  id: 'canvas-ins-table',
                  label: 'Table (3×3) here',
                  icon: <Table2 className="h-4 w-4" />,
                  onSelect: () =>
                    handleCreateTextBox(undefined, pagePoint, createTableDocJson(3, 3)),
                },
                {
                  type: 'action',
                  id: 'canvas-ins-bookmark',
                  label: 'Bookmark here',
                  onSelect: () =>
                    addBookmarkAtPageY(
                      `Bookmark ${activePageElements.filter((e) => e.type === 'bookmark').length + 1}`,
                      pagePoint.y,
                    ),
                },
                {
                  type: 'action',
                  id: 'canvas-ins-break',
                  label: 'Page break here',
                  onSelect: () => insertPageBreakAtPageY(pagePoint.y),
                },
                { type: 'separator', id: 'canvas-ins-sep' },
                {
                  type: 'action',
                  id: 'canvas-ins-file',
                  label: 'Import file, image, or PDF…',
                  icon: <Upload className="h-4 w-4" />,
                  onSelect: () => setImportModalOpen(true),
                },
              ],
            },
            {
              type: 'submenu',
              id: 'canvas-tool-sub',
              label: 'Tool',
              icon: <Pen className="h-4 w-4" />,
              items: toolEntries,
            },
            {
              type: 'submenu',
              id: 'canvas-paper-sub',
              label: 'Paper background',
              disabled: isReadOnly,
              items: [
                ...paperOptions.map((opt) => ({
                  type: 'action' as const,
                  id: `canvas-paper-${opt.id}`,
                  label: opt.label,
                  role: 'menuitemradio' as const,
                  checked: activePage.paper.pattern === opt.id,
                  onSelect: () => handlePaperConfigChange({ pattern: opt.id }),
                })),
                { type: 'separator' as const, id: 'canvas-paper-sep' },
                {
                  type: 'action' as const,
                  id: 'canvas-templates',
                  label: 'Templates & colours…',
                  onSelect: () => setTemplateGalleryOpen(true),
                },
              ],
            },
            {
              type: 'submenu',
              id: 'canvas-instruments-sub',
              label: 'Instruments',
              icon: <RulerIcon className="h-4 w-4" />,
              items: [
                {
                  type: 'action',
                  id: 'canvas-inst-ruler',
                  label: 'Ruler',
                  icon: <RulerIcon className="h-4 w-4" />,
                  role: 'menuitemcheckbox',
                  checked: rulerState.visible,
                  keepOpen: true,
                  onSelect: () => setRulerState((r) => ({ ...r, visible: !r.visible })),
                },
                {
                  type: 'action',
                  id: 'canvas-inst-prot',
                  label: 'Protractor',
                  role: 'menuitemcheckbox',
                  checked: protractorState.visible,
                  keepOpen: true,
                  onSelect: () =>
                    setProtractorState((p) => ({ ...p, visible: !p.visible })),
                },
                {
                  type: 'action',
                  id: 'canvas-inst-comp',
                  label: 'Compass',
                  icon: <CompassIcon className="h-4 w-4" />,
                  role: 'menuitemcheckbox',
                  checked: compassState.visible,
                  keepOpen: true,
                  onSelect: () => setCompassState((c) => ({ ...c, visible: !c.visible })),
                },
              ],
            },
            {
              type: 'submenu',
              id: 'canvas-zoom-sub',
              label: `Zoom (${Math.round(activeViewport.zoom * 100)}%)`,
              icon: <ZoomIn className="h-4 w-4" />,
              items: [
                {
                  type: 'action',
                  id: 'canvas-zoom-in',
                  label: 'Zoom in (+15%)',
                  icon: <ZoomIn className="h-4 w-4" />,
                  onSelect: () =>
                    handleViewportChange(activePage.id, {
                      zoom: Math.min(MAX_ZOOM, Math.round((activeViewport.zoom + 0.15) * 100) / 100),
                    }),
                },
                {
                  type: 'action',
                  id: 'canvas-zoom-out',
                  label: 'Zoom out (-15%)',
                  icon: <ZoomOut className="h-4 w-4" />,
                  onSelect: () =>
                    handleViewportChange(activePage.id, {
                      zoom: Math.max(MIN_ZOOM, Math.round((activeViewport.zoom - 0.15) * 100) / 100),
                    }),
                },
                {
                  type: 'action',
                  id: 'canvas-zoom-fit',
                  label: 'Fit page',
                  icon: <Maximize2 className="h-4 w-4" />,
                  onSelect: () =>
                    handleViewportChange(activePage.id, { zoom: fitMetrics.fitPageZoom }),
                },
                {
                  type: 'action',
                  id: 'canvas-zoom-width',
                  label: 'Fit width',
                  onSelect: () =>
                    handleViewportChange(activePage.id, { zoom: fitMetrics.fitWidthZoom }),
                },
                {
                  type: 'action',
                  id: 'canvas-zoom-100',
                  label: '100%',
                  onSelect: () => handleViewportChange(activePage.id, { zoom: 1 }),
                },
              ],
            },
            { type: 'separator', id: 'canvas-sep-2' },
            {
              type: 'action',
              id: 'canvas-repair',
              label: 'Repair canvas',
              icon: <RefreshCw className="h-4 w-4" />,
              onSelect: () => setRepairSignal((s) => s + 1),
            },
            {
              type: 'action',
              id: 'canvas-why-black',
              label: 'Why is this black?',
              icon: <Search className="h-4 w-4" />,
              onSelect: () => {
                runBlackSpotInspection(clientX, clientY);
                setSettingsDevSubTab('black-spot');
                setSettingsModalState({ open: true, tab: 'developer' });
              },
            },
            {
              type: 'action',
              id: 'canvas-clear-page',
              label: 'Clear page…',
              icon: <Trash2 className="h-4 w-4" />,
              danger: true,
              disabled: isReadOnly || activePageElements.length === 0,
              onSelect: () => setClearTargetPage(activePage),
            },
          ],
        };
      }

      // 3. Selection / object context menus
      const els = target.elements;
      if (els.length === 0) return null;

      const copyEls = () => {
        setClipboardElements(els.map((el) => structuredClone(el)));
        setSelectedIds(els.map((el) => el.id));
      };
      const cutEls = () => {
        if (isReadOnly) return;
        setClipboardElements(els.map((el) => structuredClone(el)));
        handleUpdateElements(els, [], 'Cut');
        setSelectedIds([]);
      };
      const dupEls = () => {
        if (isReadOnly) return;
        const maxLayer = activePageElements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
        const cloned = cloneElementsWithOffset(els, 22, 22, maxLayer);
        handleCommitElements(cloned, 'Duplicate');
        setSelectedIds(cloned.map((el) => el.id));
      };
      const deleteEls = () => {
        if (isReadOnly) return;
        if (editingTextId && els.some((e) => e.id === editingTextId)) {
          setEditingTextId(null);
        }
        handleUpdateElements(els, [], 'Delete');
        setSelectedIds([]);
      };

      const orderSubmenu: ContextMenuEntry = {
        type: 'submenu',
        id: 'sel-order-sub',
        label: 'Layer order',
        disabled: isReadOnly || activePageElements.length < 2,
        items: [
          {
            type: 'action',
            id: 'sel-order-front',
            label: 'Bring to front',
            icon: <ArrowUp className="h-4 w-4" />,
            onSelect: () => reorderTargetElementsLayer(els, 'front'),
          },
          {
            type: 'action',
            id: 'sel-order-forward',
            label: 'Bring forward',
            onSelect: () => reorderTargetElementsLayer(els, 'forward'),
          },
          {
            type: 'action',
            id: 'sel-order-backward',
            label: 'Send backward',
            onSelect: () => reorderTargetElementsLayer(els, 'backward'),
          },
          {
            type: 'action',
            id: 'sel-order-back',
            label: 'Send to back',
            icon: <ArrowDown className="h-4 w-4" />,
            onSelect: () => reorderTargetElementsLayer(els, 'back'),
          },
        ],
      };

      const clipboardAndDelete: ContextMenuEntry[] = [
        {
          type: 'action',
          id: 'sel-cut',
          label: 'Cut',
          icon: <Scissors className="h-4 w-4" />,
          shortcut: 'Ctrl+X',
          disabled: isReadOnly,
          onSelect: cutEls,
        },
        {
          type: 'action',
          id: 'sel-copy',
          label: 'Copy',
          icon: <Copy className="h-4 w-4" />,
          shortcut: 'Ctrl+C',
          onSelect: copyEls,
        },
        {
          type: 'action',
          id: 'sel-dup',
          label: 'Duplicate',
          shortcut: 'Ctrl+D',
          disabled: isReadOnly,
          onSelect: dupEls,
        },
        orderSubmenu,
        { type: 'separator', id: 'sel-del-sep' },
        {
          type: 'action',
          id: 'sel-delete',
          label: 'Delete',
          icon: <Trash2 className="h-4 w-4" />,
          shortcut: 'Del',
          danger: true,
          disabled: isReadOnly,
          onSelect: deleteEls,
        },
      ];

      if (els.length === 1) {
        const single = els[0];

        if (single.type === 'text') {
          const handle = textHandlesRef.current.get(single.id);
          const ed = handle?.editor ?? null;
          const inTable = Boolean(ed?.isActive('table'));
          const textMenu: ContextMenuEntry[] = [
            {
              type: 'action',
              id: 'txt-edit',
              label: editingTextId === single.id ? 'Focus editor' : 'Edit text',
              icon: <Pencil className="h-4 w-4" />,
              disabled: isReadOnly,
              onSelect: () => {
                setSelectedIds([single.id]);
                setEditingTextId(single.id);
                window.setTimeout(() => {
                  textHandlesRef.current.get(single.id)?.editor.chain().focus().run();
                }, 20);
              },
            },
            {
              type: 'action',
              id: 'txt-copy-plain',
              label: 'Copy plain text',
              icon: <Copy className="h-4 w-4" />,
              disabled: !single.plainText.trim(),
              onSelect: () => void copyTextToClipboard(single.plainText),
            },
            {
              type: 'submenu',
              id: 'txt-format-sub',
              label: 'Text formatting',
              icon: <Type className="h-4 w-4" />,
              disabled: isReadOnly || !ed,
              items: [
                {
                  type: 'action',
                  id: 'txt-bold',
                  label: 'Bold',
                  icon: <Bold className="h-4 w-4" />,
                  role: 'menuitemcheckbox',
                  checked: Boolean(ed?.isActive('bold')),
                  onSelect: () => {
                    ed?.chain().focus().toggleBold().run();
                    handle?.flushPending();
                  },
                },
                {
                  type: 'action',
                  id: 'txt-italic',
                  label: 'Italic',
                  icon: <Italic className="h-4 w-4" />,
                  role: 'menuitemcheckbox',
                  checked: Boolean(ed?.isActive('italic')),
                  onSelect: () => {
                    ed?.chain().focus().toggleItalic().run();
                    handle?.flushPending();
                  },
                },
                {
                  type: 'action',
                  id: 'txt-underline',
                  label: 'Underline',
                  icon: <Underline className="h-4 w-4" />,
                  role: 'menuitemcheckbox',
                  checked: Boolean(ed?.isActive('underline')),
                  onSelect: () => {
                    ed?.chain().focus().toggleUnderline().run();
                    handle?.flushPending();
                  },
                },
                {
                  type: 'action',
                  id: 'txt-strike',
                  label: 'Strikethrough',
                  icon: <Strikethrough className="h-4 w-4" />,
                  role: 'menuitemcheckbox',
                  checked: Boolean(ed?.isActive('strike')),
                  onSelect: () => {
                    ed?.chain().focus().toggleStrike().run();
                    handle?.flushPending();
                  },
                },
                {
                  type: 'action',
                  id: 'txt-clear-fmt',
                  label: 'Clear formatting',
                  onSelect: () => {
                    ed?.chain().focus().unsetAllMarks().clearNodes().run();
                    handle?.flushPending();
                  },
                },
                { type: 'separator', id: 'txt-align-sep' },
                {
                  type: 'action',
                  id: 'txt-align-left',
                  label: 'Align left',
                  icon: <AlignLeft className="h-4 w-4" />,
                  role: 'menuitemradio',
                  checked: Boolean(ed?.isActive({ textAlign: 'left' })),
                  onSelect: () => {
                    ed?.chain().focus().setTextAlign('left').run();
                    handle?.flushPending();
                  },
                },
                {
                  type: 'action',
                  id: 'txt-align-center',
                  label: 'Align center',
                  icon: <AlignCenter className="h-4 w-4" />,
                  role: 'menuitemradio',
                  checked: Boolean(ed?.isActive({ textAlign: 'center' })),
                  onSelect: () => {
                    ed?.chain().focus().setTextAlign('center').run();
                    handle?.flushPending();
                  },
                },
                {
                  type: 'action',
                  id: 'txt-align-right',
                  label: 'Align right',
                  icon: <AlignRight className="h-4 w-4" />,
                  role: 'menuitemradio',
                  checked: Boolean(ed?.isActive({ textAlign: 'right' })),
                  onSelect: () => {
                    ed?.chain().focus().setTextAlign('right').run();
                    handle?.flushPending();
                  },
                },
                {
                  type: 'action',
                  id: 'txt-align-justify',
                  label: 'Justify',
                  icon: <AlignJustify className="h-4 w-4" />,
                  role: 'menuitemradio',
                  checked: Boolean(ed?.isActive({ textAlign: 'justify' })),
                  onSelect: () => {
                    ed?.chain().focus().setTextAlign('justify').run();
                    handle?.flushPending();
                  },
                },
              ],
            },
            ...(inTable
              ? [
                  {
                    type: 'submenu' as const,
                    id: 'txt-table-sub',
                    label: 'Table rows & columns',
                    icon: <Table2 className="h-4 w-4" />,
                    disabled: isReadOnly,
                    items: [
                      {
                        type: 'action' as const,
                        id: 'tbl-row-before',
                        label: 'Add row above',
                        onSelect: () => {
                          ed?.chain().focus().addRowBefore().run();
                          handle?.flushPending();
                        },
                      },
                      {
                        type: 'action' as const,
                        id: 'tbl-row-after',
                        label: 'Add row below',
                        onSelect: () => {
                          ed?.chain().focus().addRowAfter().run();
                          handle?.flushPending();
                        },
                      },
                      {
                        type: 'action' as const,
                        id: 'tbl-row-del',
                        label: 'Delete row',
                        onSelect: () => {
                          ed?.chain().focus().deleteRow().run();
                          handle?.flushPending();
                        },
                      },
                      { type: 'separator' as const, id: 'tbl-col-sep' },
                      {
                        type: 'action' as const,
                        id: 'tbl-col-before',
                        label: 'Add column left',
                        onSelect: () => {
                          ed?.chain().focus().addColumnBefore().run();
                          handle?.flushPending();
                        },
                      },
                      {
                        type: 'action' as const,
                        id: 'tbl-col-after',
                        label: 'Add column right',
                        onSelect: () => {
                          ed?.chain().focus().addColumnAfter().run();
                          handle?.flushPending();
                        },
                      },
                      {
                        type: 'action' as const,
                        id: 'tbl-col-del',
                        label: 'Delete column',
                        onSelect: () => {
                          ed?.chain().focus().deleteColumn().run();
                          handle?.flushPending();
                        },
                      },
                      { type: 'separator' as const, id: 'tbl-del-sep' },
                      {
                        type: 'action' as const,
                        id: 'tbl-delete',
                        label: 'Delete table',
                        danger: true,
                        onSelect: () => {
                          ed?.chain().focus().deleteTable().run();
                          handle?.flushPending();
                        },
                      },
                    ],
                  },
                ]
              : []),
            {
              type: 'choice-row',
              id: 'txt-dir-row',
              label: 'Direction',
              options: [
                {
                  id: 'ltr',
                  label: 'LTR',
                  active: single.direction !== 'rtl',
                  disabled: isReadOnly,
                  onSelect: () =>
                    handleUpdateTextBoxStyle(single.id, { direction: 'ltr' }, 'Left-to-right text'),
                },
                {
                  id: 'rtl',
                  label: 'RTL',
                  active: single.direction === 'rtl',
                  disabled: isReadOnly,
                  onSelect: () =>
                    handleUpdateTextBoxStyle(single.id, { direction: 'rtl' }, 'Right-to-left text'),
                },
              ],
            },
            { type: 'separator', id: 'txt-sep-end' },
            ...clipboardAndDelete,
          ];
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: 'Text box',
            x: clientX,
            y: clientY,
            source,
            items: textMenu,
          };
        }

        if (single.type === 'image') {
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: single.title || 'Image',
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'img-crop',
                label: 'Crop…',
                icon: <Crop className="h-4 w-4" />,
                disabled: isReadOnly,
                onSelect: () => setCroppingImage(single),
              },
              {
                type: 'action',
                id: 'img-rot-90',
                label: 'Rotate 90°',
                icon: <RotateCw className="h-4 w-4" />,
                disabled: isReadOnly,
                onSelect: () => rotateTargetElements90([single]),
              },
              {
                type: 'action',
                id: 'img-reset-size',
                label: 'Reset size',
                icon: <Maximize2 className="h-4 w-4" />,
                disabled: isReadOnly,
                onSelect: () => void resetImageToNaturalSize(single),
              },
              {
                type: 'action',
                id: 'img-replace',
                label: 'Replace image…',
                icon: <Upload className="h-4 w-4" />,
                disabled: isReadOnly,
                onSelect: () => {
                  replaceImageTargetRef.current = single;
                  replaceImageInputRef.current?.click();
                },
              },
              {
                type: 'action',
                id: 'img-open-ref',
                label: 'Open in Reference Viewer',
                icon: <BookOpen className="h-4 w-4" />,
                onSelect: () => {
                  void getAssetById(single.assetId).then((asset) => {
                    if (asset) openAssetInReferenceViewer(asset);
                  });
                },
              },
              {
                type: 'action',
                id: 'img-download',
                label: 'Download image',
                icon: <Download className="h-4 w-4" />,
                onSelect: () =>
                  void downloadElementAsset(single.assetId, single.title || 'image.png'),
              },
              { type: 'separator', id: 'img-sep-1' },
              ...clipboardAndDelete,
            ],
          };
        }

        if (single.type === 'media') {
          const domMedia = document.querySelector(
            `[data-object-id="${single.id}"] ${single.mediaKind === 'audio' ? 'audio' : 'video'}`,
          ) as HTMLMediaElement | null;
          const isPlaying = Boolean(domMedia && !domMedia.paused);
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: single.title || (single.mediaKind === 'audio' ? 'Audio clip' : 'Video clip'),
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'media-play-pause',
                label: isPlaying ? 'Pause' : 'Play',
                icon: isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />,
                onSelect: () => toggleMediaPlayback(single),
              },
              {
                type: 'action',
                id: 'media-download',
                label: 'Download media',
                icon: <Download className="h-4 w-4" />,
                onSelect: () =>
                  void downloadElementAsset(
                    single.assetId,
                    single.title || (single.mediaKind === 'audio' ? 'audio.webm' : 'video.webm'),
                  ),
              },
              { type: 'separator', id: 'media-sep-1' },
              ...clipboardAndDelete,
            ],
          };
        }

        if (single.type === 'equation') {
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: 'Equation',
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'eq-edit',
                label: 'Edit equation…',
                icon: <Pencil className="h-4 w-4" />,
                disabled: isReadOnly,
                onSelect: () => setEquationModalState({ open: true, editing: single }),
              },
              {
                type: 'action',
                id: 'eq-copy-latex',
                label: 'Copy LaTeX',
                icon: <Copy className="h-4 w-4" />,
                onSelect: () => void copyTextToClipboard(single.latex),
              },
              {
                type: 'swatch-row',
                id: 'eq-colour-row',
                label: 'Colour',
                keepOpen: true,
                options: DAY1_PEN_COLOURS.map((c) => ({
                  id: c.value,
                  label: c.label,
                  colour: c.value,
                  active: single.colour.toLowerCase() === c.value.toLowerCase(),
                  disabled: isReadOnly,
                  onSelect: () =>
                    handleUpdateElements(
                      [single],
                      [{ ...single, colour: c.value, updatedAt: Date.now() }],
                      'Change equation colour',
                    ),
                })),
              },
              { type: 'separator', id: 'eq-sep-1' },
              ...clipboardAndDelete,
            ],
          };
        }

        if (single.type === 'attachment') {
          const isPdf =
            single.mimeType === 'application/pdf' ||
            single.fileName.toLowerCase().endsWith('.pdf');
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: single.fileName || 'Attachment',
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'att-preview',
                label: 'Open / Preview',
                icon: <BookOpen className="h-4 w-4" />,
                onSelect: () => {
                  void getAssetById(single.assetId).then((asset) => {
                    if (asset && getReferenceKindForAsset(asset)) {
                      openAssetInReferenceViewer(asset);
                    } else {
                      setPreviewAttachment(single);
                    }
                  });
                },
              },
              ...(isPdf
                ? [
                    {
                      type: 'action' as const,
                      id: 'att-printout',
                      label: 'Insert as printout pages',
                      disabled: isReadOnly,
                      onSelect: () =>
                        void handleInsertPdfAsPrintout(
                          single.assetId,
                          single.fileName,
                          single.position,
                        ),
                    },
                  ]
                : []),
              {
                type: 'action',
                id: 'att-download',
                label: 'Download file',
                icon: <Download className="h-4 w-4" />,
                onSelect: () =>
                  void downloadElementAsset(single.assetId, single.fileName || 'attachment'),
              },
              { type: 'separator', id: 'att-sep-1' },
              ...clipboardAndDelete,
            ],
          };
        }

        if (single.type === 'printout') {
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: single.label || 'PDF printout',
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'po-open-ref',
                label: 'Open full PDF in Reference Viewer',
                icon: <BookOpen className="h-4 w-4" />,
                onSelect: () => {
                  void getAssetById(single.assetId).then((asset) => {
                    if (asset) openAssetInReferenceViewer(asset);
                  });
                },
              },
              { type: 'separator', id: 'po-sep-1' },
              ...clipboardAndDelete,
            ],
          };
        }

        if (single.type === 'bookmark') {
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: single.label || 'Bookmark',
            x: clientX,
            y: clientY,
            source,
            items: [
              {
                type: 'action',
                id: 'bm-jump',
                label: 'Jump to bookmark',
                onSelect: () => handleJumpToBookmark(single),
              },
              { type: 'separator', id: 'bm-sep-1' },
              ...clipboardAndDelete,
            ],
          };
        }

        if (single.type === 'page-break') {
          return {
            areaId: 'writing-panel',
            areaTitle: 'Writing panel',
            subtitle: 'Page break',
            x: clientX,
            y: clientY,
            source,
            items: clipboardAndDelete,
          };
        }
      }

      // Ink, shapes, or multi-selection
      const strokeOrShapeEls = els.filter(
        (e): e is StrokeElement | ShapeElement => e.type === 'stroke' || e.type === 'shape',
      );
      const shapeEls = els.filter((e): e is ShapeElement => e.type === 'shape');
      const hasAnyGroup = els.some((e) => e.groupId !== null);

      const recolourEls = (colour: string) => {
        if (isReadOnly || strokeOrShapeEls.length === 0) return;
        const now = Date.now();
        const updated = strokeOrShapeEls.map((el) =>
          el.type === 'stroke'
            ? { ...el, colour, updatedAt: now }
            : { ...el, strokeColour: colour, updatedAt: now },
        );
        handleUpdateElements(strokeOrShapeEls, updated, 'Change colour');
      };

      const rewidthEls = (width: number) => {
        if (isReadOnly || strokeOrShapeEls.length === 0) return;
        const now = Date.now();
        const updated = strokeOrShapeEls.map((el) =>
          el.type === 'stroke'
            ? { ...el, width, updatedAt: now }
            : { ...el, strokeWidth: width, updatedAt: now },
        );
        handleUpdateElements(strokeOrShapeEls, updated, 'Change thickness');
      };

      const refillShapes = (fillColour: string) => {
        if (isReadOnly || shapeEls.length === 0) return;
        const now = Date.now();
        const updated = shapeEls.map((el) => ({ ...el, fillColour, updatedAt: now }));
        handleUpdateElements(shapeEls, updated, 'Change shape fill');
      };

      const selectionItems: ContextMenuEntry[] = [];

      if (strokeOrShapeEls.length > 0) {
        const firstColour =
          strokeOrShapeEls[0].type === 'stroke'
            ? strokeOrShapeEls[0].colour
            : strokeOrShapeEls[0].strokeColour;
        const firstWidth =
          strokeOrShapeEls[0].type === 'stroke'
            ? strokeOrShapeEls[0].width
            : strokeOrShapeEls[0].strokeWidth;

        selectionItems.push(
          {
            type: 'swatch-row',
            id: 'sel-colour-row',
            label: 'Colour',
            keepOpen: true,
            options: DAY1_PEN_COLOURS.map((c) => ({
              id: c.value,
              label: c.label,
              colour: c.value,
              active: firstColour.toLowerCase() === c.value.toLowerCase(),
              disabled: isReadOnly,
              onSelect: () => recolourEls(c.value),
            })),
          },
          {
            type: 'choice-row',
            id: 'sel-width-row',
            label: 'Thickness',
            keepOpen: true,
            options: [1.5, 3, 5, 8].map((w) => ({
              id: `w-${w}`,
              label: `${w}`,
              active: Math.abs(firstWidth - w) < 0.6,
              disabled: isReadOnly,
              onSelect: () => rewidthEls(w),
            })),
          },
        );
      }

      if (shapeEls.length > 0) {
        selectionItems.push({
          type: 'swatch-row',
          id: 'sel-fill-row',
          label: 'Fill',
          keepOpen: true,
          options: SHAPE_FILL_COLOURS.slice(0, 7).map((c) => ({
            id: c.value,
            label: c.label,
            colour: c.value,
            active: shapeEls[0].fillColour.toLowerCase() === c.value.toLowerCase(),
            disabled: isReadOnly,
            onSelect: () => refillShapes(c.value),
          })),
        });
      }

      if (selectionItems.length > 0) {
        selectionItems.push({ type: 'separator', id: 'sel-style-sep' });
      }

      if (els.length >= 2) {
        selectionItems.push(
          {
            type: 'action',
            id: 'sel-group',
            label: 'Group selection',
            icon: <Group className="h-4 w-4" />,
            shortcut: 'Ctrl+G',
            disabled: isReadOnly,
            onSelect: () => {
              const gid = crypto.randomUUID();
              const now = Date.now();
              const updated = els.map((el) => ({ ...el, groupId: gid, updatedAt: now }));
              handleUpdateElements(els, updated, 'Group');
              setSelectedIds(els.map((el) => el.id));
            },
          },
          ...(hasAnyGroup
            ? [
                {
                  type: 'action' as const,
                  id: 'sel-ungroup',
                  label: 'Ungroup',
                  icon: <Ungroup className="h-4 w-4" />,
                  shortcut: 'Ctrl+Shift+G',
                  disabled: isReadOnly,
                  onSelect: () => {
                    const grouped = els.filter((el) => el.groupId !== null);
                    if (grouped.length === 0) return;
                    const now = Date.now();
                    handleUpdateElements(
                      grouped,
                      grouped.map((el) => ({ ...el, groupId: null, updatedAt: now })),
                      'Ungroup',
                    );
                  },
                },
              ]
            : []),
          {
            type: 'submenu',
            id: 'sel-align-sub',
            label: 'Align items',
            icon: <AlignLeft className="h-4 w-4" />,
            disabled: isReadOnly,
            items: [
              {
                type: 'action',
                id: 'align-left',
                label: 'Align left',
                icon: <AlignLeft className="h-4 w-4" />,
                onSelect: () => alignTargetElements(els, 'left'),
              },
              {
                type: 'action',
                id: 'align-center',
                label: 'Align center',
                icon: <AlignCenter className="h-4 w-4" />,
                onSelect: () => alignTargetElements(els, 'center'),
              },
              {
                type: 'action',
                id: 'align-right',
                label: 'Align right',
                icon: <AlignRight className="h-4 w-4" />,
                onSelect: () => alignTargetElements(els, 'right'),
              },
              { type: 'separator', id: 'align-sep' },
              {
                type: 'action',
                id: 'align-top',
                label: 'Align top',
                onSelect: () => alignTargetElements(els, 'top'),
              },
              {
                type: 'action',
                id: 'align-middle',
                label: 'Align middle',
                onSelect: () => alignTargetElements(els, 'middle'),
              },
              {
                type: 'action',
                id: 'align-bottom',
                label: 'Align bottom',
                onSelect: () => alignTargetElements(els, 'bottom'),
              },
            ],
          },
        );
      } else if (hasAnyGroup) {
        selectionItems.push({
          type: 'action',
          id: 'sel-ungroup',
          label: 'Ungroup',
          icon: <Ungroup className="h-4 w-4" />,
          disabled: isReadOnly,
          onSelect: () => {
            const now = Date.now();
            handleUpdateElements(
              els,
              els.map((el) => ({ ...el, groupId: null, updatedAt: now })),
              'Ungroup',
            );
          },
        });
      }

      selectionItems.push(
        {
          type: 'action',
          id: 'sel-rotate-90',
          label: 'Rotate 90°',
          icon: <RotateCw className="h-4 w-4" />,
          disabled: isReadOnly,
          onSelect: () => rotateTargetElements90(els),
        },
        ...clipboardAndDelete,
      );

      const singleTypeLabel =
        els.length > 1
          ? `${els.length} items selected`
          : els[0].type === 'stroke'
            ? els[0].tool === 'highlighter'
              ? 'Highlight stroke'
              : 'Ink stroke'
            : 'Shape';

      return {
        areaId: 'writing-panel',
        areaTitle: 'Writing panel',
        subtitle: singleTypeLabel,
        x: clientX,
        y: clientY,
        source,
        items: selectionItems,
      };
    },
    [
      activePage,
      activePageElements,
      activeViewport.zoom,
      addBookmarkAtPageY,
      alignTargetElements,
      clipboardElements.length,
      compassState.radiusCm,
      compassState.x,
      compassState.y,
      downloadElementAsset,
      editingTextId,
      fitMetrics.fitPageZoom,
      fitMetrics.fitWidthZoom,
      handleCommitElements,
      handleCommitShape,
      handleCreateTextBox,
      handleInsertPdfAsPrintout,
      handleJumpToBookmark,
      handlePaperConfigChange,
      handleUpdateElements,
      handleUpdateTextBoxStyle,
      handleViewportChange,
      insertPageBreakAtPageY,
      isReadOnly,
      openAssetInReferenceViewer,
      pasteClipboardAtPoint,
      protractorState.angleDeg,
      protractorState.visible,
      reorderTargetElementsLayer,
      resetImageToNaturalSize,
      rotateTargetElements90,
      rulerState.angleDeg,
      rulerState.visible,
      settings.activeTool,
      settings.defaultPenColour,
      settings.shapeStrokeWidth,
      toggleMediaPlayback,
      updateSettings,
    ],
  );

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

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[var(--ink-desk)] p-4 text-[var(--ink-text)]">
        <div className="w-full max-w-sm rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold">
            <span>Opening {APP_NAME} workspace…</span>
            <span className="tabular-nums text-xs text-[var(--ink-text-muted)]">
              {loadProgress.percent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Workspace loading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={loadProgress.percent}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--ink-surface-muted)]"
          >
            <div
              className="h-full rounded-full bg-[var(--ink-accent)] transition-all duration-150"
              style={{ width: `${Math.max(5, Math.min(100, loadProgress.percent))}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[var(--ink-text-muted)]">{loadProgress.stage}</p>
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

  return (
    <div className="flex h-[100dvh] w-full max-w-full flex-col overflow-hidden bg-[var(--ink-desk)] text-[var(--ink-text)]">
      {/* Teaching Mode Header Bar (replaces menus in Fullscreen / Focus Presentation) */}
      {teachingMode && activePage && (
        <TeachingModeBar
          isFullscreenNative={isFullscreen}
          isReadOnly={isReadOnly}
          activeTool={settings.activeTool ?? 'pen'}
          activeShapeKind={settings.activeShapeKind ?? 'rectangle'}
          rulerVisible={rulerState.visible}
          protractorVisible={protractorState.visible}
          floatingToolbarVisible={floatingToolbarConfig.visible}
          screenRecordingSupported={screenRecordingSupported}
          recorderOpen={screenRecorderOpen}
          pageIndex={activePages.findIndex((p) => p.id === activePage.id)}
          pageCount={activePages.length}
          pageTitle={activePage.title}
          isGraphPaper={
            activePage.paper.pattern === 'engineering' || activePage.paper.pattern === 'grid'
          }
          isBlankWhiteboard={
            activePage.paper.pattern === 'blank' &&
            activePage.paper.colour.toUpperCase() === '#FFFFFF'
          }
          onSelectTool={(tool) => updateSettings({ activeTool: tool })}
          onSelectShape={(kind) =>
            updateSettings({ activeTool: 'shape', activeShapeKind: kind })
          }
          onOpenEquation={() => setEquationModalState({ open: true, editing: null })}
          onInsertSymbol={(ch) => handleInsertTextAtCursor(ch)}
          onToggleRuler={() => setRulerState((r) => ({ ...r, visible: !r.visible }))}
          onToggleProtractor={() =>
            setProtractorState((p) => ({ ...p, visible: !p.visible }))
          }
          onSwitchToGraphBoard={() =>
            handlePaperConfigChange({
              pattern: 'engineering',
              spacing: Math.round(2 * UNITS_PER_MM * 100) / 100,
              colour: '#FFFFFF',
              lineColour: '#94A3B8',
              lineOpacity: 0.85,
            })
          }
          onSwitchToBlankWhiteboard={() =>
            handlePaperConfigChange({
              pattern: 'blank',
              colour: '#FFFFFF',
            })
          }
          onPrevPage={() => {
            const idx = activePages.findIndex((p) => p.id === activePage.id);
            if (idx > 0) selectPage(activePages[idx - 1].id);
          }}
          onNextPage={() => {
            const idx = activePages.findIndex((p) => p.id === activePage.id);
            if (idx >= 0 && idx < activePages.length - 1) selectPage(activePages[idx + 1].id);
          }}
          onToggleFloatingToolbar={() =>
            updateFloatingToolbar({ visible: !floatingToolbarConfig.visible })
          }
          onToggleRecorder={() => setScreenRecorderOpen((o) => !o)}
          onTryNativeFullscreen={() => void tryNativeFullscreen()}
          onExitTeachingMode={exitTeachingMode}
        />
      )}

      {/* Top Bar: | name | notebook title | menus | undo redo | save status | */}
      {!teachingMode && (
      <header
        className={`relative z-30 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 sm:px-3 ${
          compact ? 'min-h-10 py-0.5' : 'min-h-12 py-1'
        }`}
      >
        {/* Left: Sidebar toggle + App name + Editable notebook title */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {!settings.sidebarOpen && (
            <button
              type="button"
              onClick={() => updateSettings({ sidebarOpen: true })}
              title="Open sidebar"
              aria-label="Open sidebar"
              className="ink-touch-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <div className="flex shrink-0 items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-[var(--ink-accent)]" />
            <span className="hidden text-base font-bold tracking-tight whitespace-nowrap lg:inline">
              {APP_NAME}
            </span>
          </div>

          <span aria-hidden="true" className="hidden text-[var(--ink-border)] lg:inline">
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
                className="w-32 rounded border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-2 py-1 text-sm font-medium sm:w-40"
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
                className="ink-touch-row group flex max-w-[125px] items-center gap-1 truncate rounded px-1.5 py-1 text-sm font-medium text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)] disabled:cursor-default sm:max-w-[140px] xl:max-w-[180px]"
              >
                <span className="truncate">{activeNotebook.title}</span>
                {!isReadOnly && (
                  <Pencil className="hidden h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60 sm:block" />
                )}
              </button>
            )
          )}
        </div>

        {/* Center (tablet & desktop >= 640px): Working menus + Canvas / Reference Viewer switch + quick actions */}
        <div className="hidden min-w-0 flex-1 flex-wrap items-center justify-center gap-1.5 sm:flex xl:flex-nowrap xl:gap-2">
          <nav aria-label="Workspace menus" className="flex flex-wrap items-center gap-0.5 xl:gap-1">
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
                  className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors lg:text-sm xl:px-2.5 ${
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

          <div
            role="group"
            aria-label="Workspace view mode"
            className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-0.5 text-xs"
          >
            {(
              [
                { id: 'board', label: 'Board' },
                { id: 'split', label: 'Split' },
                {
                  id: 'reference',
                  label:
                    (settings.referenceTabs?.length ?? 0) > 0
                      ? `Ref (${settings.referenceTabs?.length})`
                      : 'Reference',
                },
              ] as const
            ).map((mode) => {
              const active = splitLayout.viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() =>
                    updateSplitLayout({
                      viewMode: mode.id,
                      collapsedPane: 'none',
                      activePane:
                        mode.id === 'reference'
                          ? 'reference'
                          : mode.id === 'board'
                            ? 'board'
                            : splitLayout.activePane,
                    })
                  }
                  aria-pressed={active}
                  className={`whitespace-nowrap rounded px-2 py-1 font-semibold transition-colors xl:px-2.5 ${
                    active
                      ? 'bg-[var(--ink-highlight)] text-[#17233F] shadow-xs'
                      : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setLessonsModalOpen(true)}
            title="Save or reopen combined Reference + Layout + Board lessons"
            aria-label={`Lessons${lessons.length > 0 ? ` (${lessons.length})` : ''}`}
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] xl:inline-flex"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
            <span className="hidden 2xl:inline">
              Lessons{lessons.length > 0 ? ` (${lessons.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateFloatingToolbar({ visible: !floatingToolbarConfig.visible })}
            aria-pressed={floatingToolbarConfig.visible}
            aria-label="Show or hide floating toolbar"
            title="Show or hide floating toolbar (F)"
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-xs font-medium xl:inline-flex ${
              floatingToolbarConfig.visible
                ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Toolbar</span>
          </button>

          <button
            type="button"
            onClick={() => void enterTeachingMode()}
            aria-label="Enter Teaching Mode & Full Screen"
            title="Enter Teaching Mode & Full Screen (Esc to exit)"
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] xl:inline-flex"
          >
            <Presentation className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
            <span className="hidden 2xl:inline">Teach</span>
          </button>

          {screenRecordingSupported && (
            <button
              type="button"
              onClick={() => setScreenRecorderOpen((o) => !o)}
              aria-pressed={screenRecorderOpen}
              aria-label="Record screen with microphone audio"
              title="Record screen with microphone audio"
              className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-xs font-medium xl:inline-flex ${
                screenRecorderOpen
                  ? 'border-[#C22F2F] bg-red-50 text-[#C22F2F] dark:bg-red-950/50 dark:text-red-200'
                  : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
              }`}
            >
              <Video className="h-3.5 w-3.5 text-[#C22F2F]" />
              <span className="hidden 2xl:inline">Record</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setExportModalState({ open: true, scope: 'page', format: 'pdf' })}
            aria-label="Export page, section, notebook backup, or print"
            title="Export page, section, notebook backup (.inkdesk), or print"
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] xl:inline-flex"
          >
            <Download className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
            <span className="hidden 2xl:inline">Export</span>
          </button>

          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => setImportModalOpen(true)}
            aria-label="Import backup or document"
            title="Import .inkdesk backup, PDF, image, Word, Excel, PowerPoint, audio or video"
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] disabled:opacity-40 xl:inline-flex"
          >
            <Upload className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
            <span className="hidden 2xl:inline">Import</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsModalState({ open: true, tab: 'appearance' })}
            aria-label="Open Inkdesk settings and keyboard shortcuts"
            title="Open Inkdesk settings & keyboard shortcuts"
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] xl:inline-flex"
          >
            {settings.displayName?.trim() ? (
              <>
                <User className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
                <span className="hidden max-w-[96px] truncate 2xl:inline">
                  {settings.displayName.trim()}
                </span>
              </>
            ) : (
              <>
                <SettingsIcon className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
                <span className="hidden 2xl:inline">Settings</span>
              </>
            )}
          </button>

          <PWAInstallButton variant="header" />
        </div>

        {/* Right: Undo / Redo + Save status + Compact Actions menu (< xl) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <div className="flex items-center gap-0.5 sm:border-r sm:border-[var(--ink-border)] sm:pr-2">
            <button
              type="button"
              onClick={handleEffectiveUndo}
              disabled={isReadOnly || !canUndo}
              title={
                isReferenceUndoActive
                  ? 'Undo PDF annotation (Ctrl+Z)'
                  : undoLabel
                    ? `Undo ${undoLabel} (Ctrl+Z)`
                    : 'Undo (Ctrl+Z)'
              }
              aria-label="Undo"
              className="ink-touch-btn flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)] disabled:opacity-35"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleEffectiveRedo}
              disabled={isReadOnly || !canRedo}
              title={
                isReferenceUndoActive
                  ? 'Redo PDF annotation (Ctrl+Y)'
                  : redoLabel
                    ? `Redo ${redoLabel} (Ctrl+Y)`
                    : 'Redo (Ctrl+Y)'
              }
              aria-label="Redo"
              className="ink-touch-btn flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)] disabled:opacity-35"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden items-center gap-1.5 text-xs whitespace-nowrap sm:flex">
            {saveStatus.kind === 'saving' && (
              <span className="text-[var(--ink-text-muted)]">Saving…</span>
            )}
            {saveStatus.kind === 'saved' && (
              <span className="inline-flex items-center gap-1 text-[var(--ink-text-muted)]">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden md:inline">Saved</span>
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
                <span>Retry</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-expanded={mobileMenuOpen}
            aria-label="Workspace tools and menus"
            title="Menus, split view, lessons, export, import & settings"
            className="ink-touch-btn flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)] xl:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {/* Mobile / Tablet Compact Overflow Drawer (< xl) */}
        {mobileMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/25 xl:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label="Workspace menu and actions"
              className="fixed top-12 right-2 left-2 z-50 max-h-[80dvh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-xl sm:left-auto sm:w-80 xl:hidden"
            >
              <div className="mb-2 flex items-center justify-between border-b border-[var(--ink-border)] pb-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-text-muted)]">
                  Workspace menu
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--ink-text-muted)]">{saveStatus.message}</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close workspace menu"
                    className="ink-touch-btn flex items-center justify-center rounded-md p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Menus on small phone viewports */}
              <div className="mb-3 sm:hidden">
                <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-text-muted)]">
                  Ribbon menu
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {menus.map((m) => {
                    const isActive = activeMenu === m.id && ribbonVisible;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setActiveMenu(m.id);
                          if (!ribbonVisible) updateSettings({ ribbonVisible: true });
                          setMobileMenuOpen(false);
                        }}
                        className={`ink-touch-row rounded-lg border px-2 py-1.5 text-xs font-medium ${
                          isActive
                            ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)] text-white'
                            : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)] text-[var(--ink-text)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* View mode on phones */}
              <div className="mb-3 sm:hidden">
                <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-text-muted)]">
                  View panel
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['board', 'split', 'reference'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        updateSplitLayout({
                          viewMode: mode,
                          collapsedPane: 'none',
                          activePane: mode === 'reference' ? 'reference' : 'board',
                        });
                        setMobileMenuOpen(false);
                      }}
                      className={`ink-touch-row rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize ${
                        splitLayout.viewMode === mode
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                          : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)] text-[var(--ink-text)]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <p className="mb-1.5 text-[11px] font-semibold text-[var(--ink-text-muted)]">
                Workspace actions
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setLessonsModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="ink-touch-row flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]"
                >
                  <BookOpen className="h-4 w-4 text-[var(--ink-accent)]" />
                  <span>Lessons{lessons.length > 0 ? ` (${lessons.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateFloatingToolbar({ visible: !floatingToolbarConfig.visible });
                    setMobileMenuOpen(false);
                  }}
                  className="ink-touch-row flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]"
                >
                  <Wrench className="h-4 w-4" />
                  <span>{floatingToolbarConfig.visible ? 'Hide toolbar' : 'Show toolbar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void enterTeachingMode();
                  }}
                  className="ink-touch-row flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]"
                >
                  <Presentation className="h-4 w-4 text-[var(--ink-accent)]" />
                  <span>Teaching mode</span>
                </button>
                {screenRecordingSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      setScreenRecorderOpen((o) => !o);
                      setMobileMenuOpen(false);
                    }}
                    className="ink-touch-row flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]"
                  >
                    <Video className="h-4 w-4 text-[#C22F2F]" />
                    <span>Record screen</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setExportModalState({ open: true, scope: 'page', format: 'pdf' });
                    setMobileMenuOpen(false);
                  }}
                  className="ink-touch-row flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]"
                >
                  <Download className="h-4 w-4 text-[var(--ink-accent)]" />
                  <span>Export / Print</span>
                </button>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => {
                    setImportModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="ink-touch-row flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] disabled:opacity-40"
                >
                  <Upload className="h-4 w-4 text-[var(--ink-accent)]" />
                  <span>Import…</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsModalState({ open: true, tab: 'appearance' });
                    setMobileMenuOpen(false);
                  }}
                  className="ink-touch-row col-span-2 flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]"
                >
                  <SettingsIcon className="h-4 w-4 text-[var(--ink-text-muted)]" />
                  <span>Settings & Keyboard shortcuts</span>
                </button>
                <PWAInstallButton variant="menu" onActionTaken={() => setMobileMenuOpen(false)} />
              </div>
            </div>
          </>
        )}
      </header>
      )}

      {/* Collapsed ribbon quick restore strip */}
      {!teachingMode && !ribbonVisible && (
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
      {!teachingMode && ribbonVisible && (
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
            onUploadFiles={(files) => void handleIngestFiles(files)}
            onOpenRecorder={(mode) => setRecorderModal({ open: true, mode })}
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
            { id: 'pointer', label: 'Spotlight', icon: MousePointer2, title: 'Presentation spotlight pointer (not saved)' },
            { id: 'line-pointer', label: 'Line pointer', icon: Minus, title: 'Straight-line presentation pointer (not saved)' },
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

                      {/* Add-On B: Pen Gallery with original inline SVG icons */}
                      <PenGalleryBar
                        slots={settings.penSlots ?? DEFAULT_PEN_SLOTS}
                        activeSlotId={settings.activePenSlotId ?? null}
                        iconStyle={settings.penIconStyle ?? 'gallery'}
                        isPenOrHighlighterActive={activeTool === 'pen' || activeTool === 'highlighter'}
                        disabled={isReadOnly}
                        onSelectSlot={(slot: PenSlot) => {
                          if (slot.tool === 'highlighter') {
                            updateSettings({
                              activeTool: 'highlighter',
                              activePenSlotId: slot.id,
                              highlighterColour: slot.colour,
                              highlighterWidth: slot.width,
                              highlighterOpacity: slot.opacity,
                            });
                          } else {
                            updateSettings({
                              activeTool: 'pen',
                              activePenSlotId: slot.id,
                              activePenStyle: slot.tool,
                              defaultPenColour: slot.colour,
                              defaultPenWidth: slot.width,
                              penOpacity: slot.opacity,
                              ...(slot.nibAngleDeg !== undefined
                                ? { calligraphyNibAngleDeg: slot.nibAngleDeg }
                                : {}),
                              ...(slot.pressureSensitivity !== undefined
                                ? { penPressureSensitivity: slot.pressureSensitivity }
                                : {}),
                              ...(slot.smoothing !== undefined
                                ? { penSmoothing: slot.smoothing }
                                : {}),
                              ...(slot.custom ? { customPen: { ...slot.custom } } : {}),
                            });
                          }
                        }}
                        onUpdateSlot={(slotId, patch) => {
                          const list = settings.penSlots ?? DEFAULT_PEN_SLOTS;
                          const nextList = list.map((s) => (s.id === slotId ? { ...s, ...patch } : s));
                          const updated = nextList.find((s) => s.id === slotId);
                          const settingsPatch: Partial<AppSettings> = { penSlots: nextList };
                          if (updated && settings.activePenSlotId === slotId) {
                            if (updated.tool === 'highlighter') {
                              settingsPatch.highlighterColour = updated.colour;
                              settingsPatch.highlighterWidth = updated.width;
                              settingsPatch.highlighterOpacity = updated.opacity;
                            } else {
                              settingsPatch.defaultPenColour = updated.colour;
                              settingsPatch.defaultPenWidth = updated.width;
                              settingsPatch.penOpacity = updated.opacity;
                              if (updated.nibAngleDeg !== undefined) {
                                settingsPatch.calligraphyNibAngleDeg = updated.nibAngleDeg;
                              }
                              if (updated.custom) {
                                settingsPatch.customPen = { ...updated.custom };
                              }
                            }
                          }
                          updateSettings(settingsPatch);
                        }}
                        onAddSlot={(created) => {
                          const list = settings.penSlots ?? DEFAULT_PEN_SLOTS;
                          updateSettings({ penSlots: [...list, created] });
                        }}
                        onDuplicateSlot={(src) => {
                          const list = settings.penSlots ?? DEFAULT_PEN_SLOTS;
                          const copy: PenSlot = {
                            ...src,
                            id: `slot-${crypto.randomUUID().slice(0, 8)}`,
                            name: `${src.name} copy`.slice(0, 24),
                            custom: src.custom ? { ...src.custom } : undefined,
                          };
                          updateSettings({ penSlots: [...list, copy], activePenSlotId: copy.id });
                        }}
                        onDeleteSlot={(slotId) => {
                          const list = settings.penSlots ?? DEFAULT_PEN_SLOTS;
                          if (list.length <= 1) return;
                          const nextList = list.filter((s) => s.id !== slotId);
                          updateSettings({
                            penSlots: nextList,
                            activePenSlotId:
                              settings.activePenSlotId === slotId
                                ? nextList[0]?.id ?? null
                                : settings.activePenSlotId,
                          });
                        }}
                        onResetSlots={() => {
                          const defaults = DEFAULT_PEN_SLOTS.map((s) => ({
                            ...s,
                            custom: s.custom ? { ...s.custom } : { ...DEFAULT_CUSTOM_PEN },
                          }));
                          updateSettings({
                            penSlots: defaults,
                            activePenSlotId: defaults[0].id,
                            activePenStyle: 'ballpoint',
                            defaultPenColour: defaults[0].colour,
                            defaultPenWidth: defaults[0].width,
                            penOpacity: defaults[0].opacity,
                          });
                        }}
                      />

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setMarkerFlyoutOpen((v) => !v)}
                          aria-expanded={markerFlyoutOpen}
                          aria-haspopup="dialog"
                          title="Choose pen tip marker style"
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                            markerFlyoutOpen
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                              : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                          }`}
                        >
                          <Pointer className="h-3.5 w-3.5" />
                          <span>Tip</span>
                        </button>
                        {markerFlyoutOpen && (
                          <div
                            role="dialog"
                            aria-label="Pen tip marker"
                            className="absolute top-full left-0 z-50 mt-1.5 w-60 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2 shadow-xl"
                          >
                            <div className="mb-1.5 flex items-center justify-between px-1">
                              <span className="text-[11px] font-semibold">Pen tip marker</span>
                              <button
                                type="button"
                                onClick={() => setMarkerFlyoutOpen(false)}
                                className="rounded p-0.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                                aria-label="Close pen tip marker picker"
                              >
                                ×
                              </button>
                            </div>
                            <PenTipMarkerPicker
                              compact
                              value={settings.writingFeel?.penTipMarker ?? 'dot-in-ring'}
                              penColour={settings.defaultPenColour}
                              penWidth={settings.defaultPenWidth}
                              onChange={(style) => {
                                updateSettings({
                                  writingFeel: {
                                    ...DEFAULT_WRITING_FEEL,
                                    ...(settings.writingFeel ?? {}),
                                    penTipMarker: style,
                                    cursorStyle:
                                      style === 'crosshair'
                                        ? 'crosshair'
                                        : style === 'system'
                                          ? 'system'
                                          : 'pen-tip',
                                    preset: 'custom',
                                  },
                                });
                                setMarkerFlyoutOpen(false);
                              }}
                            />
                          </div>
                        )}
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

                <button
                  type="button"
                  onClick={() => setRepairSignal((s) => s + 1)}
                  title="Redraw all canvas layers from saved data without losing any notes"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Repair canvas</span>
                </button>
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
                    onClick={() =>
                      updateSplitLayout({
                        viewMode: splitLayout.viewMode === 'split' ? 'board' : 'split',
                        collapsedPane: 'none',
                      })
                    }
                    aria-pressed={splitLayout.viewMode === 'split'}
                    title="Toggle split screen between Reference viewer and Writing board"
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
                      splitLayout.viewMode === 'split'
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    <Columns2 className="h-3 w-3" />
                    <span>Split screen</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLessonsModalOpen(true)}
                    title="Open Lesson Workspaces"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    <BookOpen className="h-3 w-3" />
                    <span>Lessons</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateFloatingToolbar({ visible: !floatingToolbarConfig.visible })
                    }
                    aria-pressed={floatingToolbarConfig.visible}
                    title="Show or hide floating toolbar (F)"
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
                      floatingToolbarConfig.visible
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    <Wrench className="h-3 w-3" />
                    <span>Floating toolbar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    title={teachingMode || isFullscreen ? 'Exit teaching mode & full screen' : 'Enter teaching mode & full screen'}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 font-medium hover:border-[var(--ink-accent)]"
                  >
                    {teachingMode || isFullscreen ? <Shrink className="h-3 w-3" /> : <Expand className="h-3 w-3" />}
                    <span>{teachingMode || isFullscreen ? 'Exit teaching mode' : 'Teaching mode / Full screen'}</span>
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
              onClick={() => setExportModalState({ open: true, scope: 'page', format: 'pdf' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export…</span>
            </button>
            <button
              type="button"
              onClick={() => setExportModalState({ open: true, scope: 'notebook', format: 'backup' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Backup (.inkdesk)</span>
            </button>
            <button
              type="button"
              onClick={() => void handleQuickPrintActivePage()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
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
                onClick={handleEffectiveUndo}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>
                  {isReferenceUndoActive
                    ? 'Undo (PDF)'
                    : undoLabel
                      ? `Undo: ${undoLabel}`
                      : 'Undo'}
                </span>
              </button>
              <button
                type="button"
                disabled={isReadOnly || !canRedo}
                onClick={handleEffectiveRedo}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
              >
                <Redo2 className="h-3.5 w-3.5" />
                <span>
                  {isReferenceUndoActive
                    ? 'Redo (PDF)'
                    : redoLabel
                      ? `Redo: ${redoLabel}`
                      : 'Redo'}
                </span>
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
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5" role="group" aria-label="Theme preset">
              <SettingsIcon className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
              <span className="mr-1 text-[var(--ink-text-muted)]">Theme</span>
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
                    className={`rounded-md border px-2.5 py-1 font-medium ${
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

            <label className="flex items-center gap-2">
              <span className="text-[var(--ink-text-muted)]">Accent</span>
              <input
                type="color"
                value={settings.customAccent}
                onChange={(e) => updateSettings({ customAccent: e.target.value })}
                aria-label="Custom accent colour"
                className="h-6 w-8 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
              />
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-[var(--ink-text-muted)]">Text size</span>
              <select
                value={settings.interfaceFontSizePx ?? 14}
                onChange={(e) =>
                  updateSettings({
                    interfaceFontSizePx: Number(e.target.value) as InterfaceFontSize,
                  })
                }
                aria-label="Interface text size"
                className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium"
              >
                <option value={14}>14 px</option>
                <option value={15}>15 px</option>
                <option value={16}>16 px</option>
                <option value={18}>18 px</option>
              </select>
            </label>

            <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setSettingsModalState({ open: true, tab: 'appearance' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-2.5 py-1 font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
            >
              <SettingsIcon className="h-3.5 w-3.5" />
              <span>All settings…</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalState({ open: true, tab: 'shortcuts' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>Shortcuts…</span>
            </button>

            <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setExportModalState({ open: true, scope: 'notebook', format: 'backup' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Backup (.inkdesk)</span>
            </button>
            <button
              type="button"
              onClick={() => setExportModalState({ open: true, scope: 'page', format: 'pdf' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export…</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import…</span>
            </button>
            <button
              type="button"
              onClick={() => void handleQuickPrintActivePage()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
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

      {/* Storage quota warning banner when browser storage is nearly full */}
      {storageWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{storageWarning}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRecycleBinOpen(true)}
              className="rounded border border-amber-600/40 bg-white px-2.5 py-1 font-medium text-amber-950 hover:bg-amber-100 dark:bg-amber-900 dark:text-amber-50"
            >
              Open Recycle bin
            </button>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              aria-label="Dismiss storage warning"
              className="rounded p-1 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 7-day notebook backup reminder banner */}
      {(() => {
        if (isReadOnly || teachingMode || activeNotebooks.length === 0) return null;
        const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
        const ONE_DAY_MS = 24 * 60 * 60 * 1000;
        const now = Date.now();
        const oldestCreated = activeNotebooks.reduce(
          (min, n) => Math.min(min, n.createdAt),
          now,
        );
        const lastBackup = settings.lastBackupAt ?? null;
        const isDue =
          lastBackup !== null
            ? now - lastBackup >= SEVEN_DAYS_MS
            : now - oldestCreated >= SEVEN_DAYS_MS;
        const recentlyDismissed =
          settings.backupReminderDismissedAt !== undefined &&
          settings.backupReminderDismissedAt !== null &&
          now - settings.backupReminderDismissedAt < ONE_DAY_MS;
        if (!isDue || recentlyDismissed) return null;

        return (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ink-accent)]/30 bg-[var(--ink-accent)]/8 px-4 py-2 text-xs text-[var(--ink-text)]"
          >
            <div className="flex items-center gap-2">
              <Archive className="h-4 w-4 shrink-0 text-[var(--ink-accent)]" />
              <span>
                {lastBackup
                  ? 'It has been more than 7 days since your last .inkdesk notebook backup.'
                  : 'You have not saved a .inkdesk backup of your notebooks in the last 7 days.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setExportModalState({ open: true, scope: 'notebook', format: 'backup' })
                }
                className="rounded bg-[var(--ink-accent)] px-2.5 py-1 font-semibold text-white hover:opacity-90"
              >
                Back up now (.inkdesk)
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ backupReminderDismissedAt: Date.now() })}
                className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
              >
                Remind me later
              </button>
            </div>
          </div>
        );
      })()}

      {/* Large file read/save progress strip */}
      {fileProgress && (
        <div
          role="status"
          className="flex items-center gap-3 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-1.5 text-xs text-[var(--ink-text)]"
        >
          <span className="truncate font-medium">{fileProgress.label}</span>
          <div className="h-2 w-44 overflow-hidden rounded-full bg-[var(--ink-surface-muted)]">
            <div
              className="h-full rounded-full bg-[var(--ink-accent)] transition-all duration-150"
              style={{ width: `${Math.max(5, Math.min(100, fileProgress.percent))}%` }}
            />
          </div>
          <span className="tabular-nums text-[var(--ink-text-muted)]">{fileProgress.percent}%</span>
        </div>
      )}

      {/* Main Workspace: Sidebar + Canvas Page + Bottom Index Tabs */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          open={!teachingMode && settings.sidebarOpen}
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
          {blackSpotArmed && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-center gap-2 border-b border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-100"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span>
                Black spot finder active — click or touch anywhere on the page to inspect without drawing.
              </span>
              <button
                type="button"
                onClick={() => setBlackSpotFinderArmed(false)}
                className="rounded border border-amber-700/30 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-slate-900 hover:bg-white"
              >
                Cancel
              </button>
            </div>
          )}
          {safeModeNotice && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-center gap-2 border-b border-[var(--ink-accent)]/35 bg-[var(--ink-accent)]/10 px-3 py-1.5 text-xs text-[var(--ink-text)]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--ink-accent)]" />
              <span>
                <strong>Switched to safe drawing mode</strong> — experimental low-latency canvas hints were turned off and the drawing layers were rebuilt.
              </span>
              <button
                type="button"
                onClick={() => setSafeModeNotice(null)}
                className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 text-[11px] font-semibold hover:bg-[var(--ink-surface-muted)]"
              >
                Dismiss
              </button>
            </div>
          )}
          <SplitScreenView
            layout={splitLayout}
            referenceTitle={
              (settings.referenceTabs ?? []).find(
                (t) => t.id === (settings.activeReferenceTabId ?? settings.referenceTabs?.[0]?.id),
              )?.fileName
            }
            boardTitle={activePage?.title}
            onLayoutChange={updateSplitLayout}
            onResetLayout={() => updateSplitLayout(createDefaultSplitLayout())}
            onDividerDragEnd={() => setRepairSignal((s) => s + 1)}
            referenceNode={
              <ReferenceViewer
                tabs={settings.referenceTabs ?? []}
                activeTabId={settings.activeReferenceTabId ?? null}
                isReadOnly={isReadOnly}
                restoreKey={lessonRestoreNonce}
                toolsCollapsed={Boolean(splitLayout.referenceToolsCollapsed)}
                visibleGroups={
                  splitLayout.referenceVisibleGroups ?? createDefaultReferenceVisibleGroups()
                }
                pageLayout={splitLayout.referencePageLayout ?? 'continuous'}
                onSelectTab={(tabId) => updateSettings({ activeReferenceTabId: tabId })}
                onCloseTab={handleCloseReferenceTab}
                onCloseOtherTabs={handleCloseOtherReferenceTabs}
                onReorderTab={handleReorderReferenceTab}
                onOpenUploadedFiles={(files) => void handleOpenFilesInReferenceViewer(files)}
                onOpenAssetAsTab={(asset) => openAssetInReferenceViewer(asset)}
                onInsertWordText={(plainText) => {
                  handleCreateTextBox(plainText);
                  if (splitLayout.viewMode === 'split') {
                    updateSplitLayout({ activePane: 'board', collapsedPane: 'none' });
                  } else {
                    updateSplitLayout({ viewMode: 'board', activePane: 'board' });
                  }
                }}
                onInsertExcelCells={handleInsertExcelSelectionAsTable}
                onInsertImageToCanvas={(asset) => void handleInsertImageAssetToCanvas(asset)}
                onRegisterUndoBridge={setPdfUndoBridge}
                onToggleToolsCollapsed={() =>
                  updateSplitLayout({
                    referenceToolsCollapsed: !splitLayout.referenceToolsCollapsed,
                  })
                }
                onToggleGroup={handleToggleReferenceGroup}
                onChangePageLayout={handleChangeReferencePageLayout}
                onCloseViewer={
                  splitLayout.viewMode === 'reference'
                    ? () => updateSplitLayout({ viewMode: 'board', activePane: 'board' })
                    : undefined
                }
              />
            }
            boardNode={
              activePage ? (
                <>
                  {isDarkColour(activePage.paper?.colour || '#FFFFFF') &&
                    isDarkColour(settings.defaultPenColour) && (
                      <div
                        role="status"
                        className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200"
                      >
                        <span>Dark paper with dark ink may be hard to see.</span>
                        <button
                          type="button"
                          onClick={() => updateSettings({ defaultPenColour: '#F8FAFC' })}
                          className="rounded border border-amber-600/40 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-slate-900 hover:bg-white"
                        >
                          Switch ink to white
                        </button>
                      </div>
                    )}
                  <PageCanvas
                    layoutKey={`${splitLayout.viewMode}-${splitLayout.orientation}-${splitLayout.swapped}-${splitLayout.collapsedPane}`}
                    theme={settings.theme}
                    repairSignal={repairSignal}
                    canvasRemountKey={canvasRemountKey}
                    onSafeDrawingMode={handleSafeDrawingMode}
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
                    pressureFeel={settings.pressureFeel ?? 'medium'}
                    performanceMode={settings.performanceMode ?? false}
                    writingFeel={settings.writingFeel ?? DEFAULT_WRITING_FEEL}
                    calligraphyNibAngleDeg={settings.calligraphyNibAngleDeg ?? 45}
                    customPen={settings.customPen}
                    viewport={activeViewport}
                    autoFitInitial={
                      viewports[activePage.id]?.zoom === undefined &&
                      (settings.workspaceDefaults?.defaultZoom ?? 1) === 1
                    }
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
                    onCropImage={(imgEl) => setCroppingImage(imgEl)}
                    onOpenImageInViewer={(imgEl) => {
                      void getAssetById(imgEl.assetId).then((asset) => {
                        if (asset) openAssetInReferenceViewer(asset);
                      });
                    }}
                    onPreviewAttachment={(att) => {
                      void getAssetById(att.assetId).then((asset) => {
                        if (asset && getReferenceKindForAsset(asset)) {
                          openAssetInReferenceViewer(asset);
                        } else {
                          setPreviewAttachment(att);
                        }
                      });
                    }}
                    onInsertPdfAsPrintouts={(att) =>
                      void handleInsertPdfAsPrintout(att.assetId, att.fileName, att.position)
                    }
                    onDropFiles={(files, pt) => void handleIngestFiles(files, pt)}
                    onPenActivityChange={handlePenActivityChange}
                    onResolveContextMenu={handleResolveCanvasContextMenu}
                  />
                  <PageTabsBar
                    pages={activePages}
                    activePageId={activePage.id}
                    zoom={activeViewport.zoom}
                    visible={!teachingMode && settings.tabStripVisible}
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
              )
            }
          />
        </main>
      </div>

      {/* Bottom Status Bar */}
      {!teachingMode && statusBarVisible && activePage && (
        <footer className="flex h-7 shrink-0 items-center justify-between gap-2 border-t border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 sm:px-3 text-[11px] text-[var(--ink-text-muted)]">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3 truncate">
            <span className="font-medium text-[var(--ink-text)] truncate">
              {activeNotebook?.title} / {activeSection?.title} / {activePage.title}
            </span>
            <span className="hidden sm:inline shrink-0">
              {activePage.size === 'infinite'
                ? 'Infinite'
                : `${activePage.size === 'custom' ? 'Custom' : activePage.size} ${activePage.orientation}`}
            </span>
            <span className="hidden md:inline shrink-0">
              Template: {getTemplateById(activePage.template).name}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3 tabular-nums">
            <span className="hidden sm:inline">{activePageElements.length} items</span>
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

      {/* Day 6 Modals: Image Crop, Audio/Video Recorder, PDF Choice, Document Preview & Error Alert */}
      <ImageCropModal
        image={croppingImage}
        onApplyCrop={handleApplyImageCrop}
        onClose={() => setCroppingImage(null)}
      />

      <RecorderModal
        open={recorderModal.open}
        initialMode={recorderModal.mode}
        onSaveRecording={handleSaveRecording}
        onClose={() => setRecorderModal((r) => ({ ...r, open: false }))}
      />

      <PdfInsertChoiceModal
        pendingPdf={pendingPdfChoice}
        onOpenInViewer={() => {
          const pending = pendingPdfChoice;
          setPendingPdfChoice(null);
          if (pending) {
            openAssetInReferenceViewer({
              id: pending.assetId,
              name: pending.fileName,
              mimeType: pending.mimeType,
            });
          }
        }}
        onInsertPrintout={() => {
          const pending = pendingPdfChoice;
          setPendingPdfChoice(null);
          if (pending) {
            void handleInsertPdfAsPrintout(pending.assetId, pending.fileName, pending.atPt);
          }
        }}
        onAttachFile={() => {
          const pending = pendingPdfChoice;
          setPendingPdfChoice(null);
          if (pending) {
            handleAttachFileCard(
              {
                id: pending.assetId,
                name: pending.fileName,
                mimeType: pending.mimeType,
                size: pending.byteSize,
              },
              pending.atPt,
            );
          }
        }}
        onCancel={() => setPendingPdfChoice(null)}
      />

      <DocumentPreviewModal
        attachment={previewAttachment}
        isReadOnly={isReadOnly}
        onClose={() => setPreviewAttachment(null)}
        onInsertPdfPrintout={(assetId, fileName) =>
          void handleInsertPdfAsPrintout(assetId, fileName)
        }
        onInsertWordText={(plainText) => handleCreateTextBox(plainText)}
        onInsertExcelCells={handleInsertExcelSelectionAsTable}
      />

      {/* Day 8 Modal: Lesson Workspaces */}
      <LessonWorkspacesModal
        open={lessonsModalOpen}
        lessons={lessons}
        activeLessonId={settings.activeLessonId ?? null}
        currentLayout={splitLayout}
        currentReferenceCount={(settings.referenceTabs ?? []).length}
        currentBoardPageCount={activePages.length}
        defaultLessonName={
          activeSection && activePage
            ? `${activeSection.title} — ${activePage.title}`
            : activeNotebook?.title ?? 'Lesson 1'
        }
        isReadOnly={isReadOnly}
        onClose={() => setLessonsModalOpen(false)}
        onSaveNewLesson={handleSaveNewLesson}
        onUpdateActiveLesson={handleUpdateActiveLesson}
        onOpenLesson={handleOpenLesson}
        onRenameLesson={handleRenameLesson}
        onDeleteLesson={handleDeleteLesson}
      />

      {fileErrorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="file-error-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--ink-danger)]/40 bg-[var(--ink-surface)] p-5 text-[var(--ink-text)] shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-danger)]" />
              <div className="min-w-0 flex-1">
                <h2 id="file-error-title" className="text-sm font-semibold">
                  {fileErrorModal.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-text-muted)]">
                  {fileErrorModal.message}
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setFileErrorModal(null)}
                className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden file picker for Replace Image context menu item */}
      <input
        ref={replaceImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleReplaceImageFileSelected(f);
        }}
      />

      {/* Inline exact angle / radius dialog for Ruler, Protractor & Compass */}
      {instrumentValueModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Set instrument value"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = parseFloat(instrumentValueModal.value);
              if (Number.isFinite(num)) {
                if (instrumentValueModal.kind === 'ruler-angle') {
                  const norm = (((num % 360) + 360) % 360);
                  const signed = Math.round((norm > 180 ? norm - 360 : norm) * 10) / 10;
                  setRulerState((r) => ({ ...r, angleDeg: signed }));
                } else if (instrumentValueModal.kind === 'protractor-angle') {
                  const norm = (((num % 360) + 360) % 360);
                  const signed = Math.round((norm > 180 ? norm - 360 : norm) * 10) / 10;
                  setProtractorState((p) => ({ ...p, angleDeg: signed }));
                } else if (instrumentValueModal.kind === 'compass-radius') {
                  const clamped = Math.max(0.5, Math.min(20, Math.round(num * 10) / 10));
                  setCompassState((c) => ({ ...c, radiusCm: clamped }));
                }
              }
              setInstrumentValueModal(null);
            }}
            className="w-full max-w-xs rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-[var(--ink-text)]">
              {instrumentValueModal.kind === 'ruler-angle'
                ? 'Set ruler angle (°)'
                : instrumentValueModal.kind === 'protractor-angle'
                  ? 'Set protractor angle (°)'
                  : 'Set compass radius (cm)'}
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-text-muted)]">
              {instrumentValueModal.kind === 'compass-radius'
                ? 'Enter a radius between 0.5 and 20 cm.'
                : 'Enter an angle in degrees (0° is horizontal).'}
            </p>
            <input
              type="number"
              step={0.1}
              min={instrumentValueModal.kind === 'compass-radius' ? 0.5 : -360}
              max={instrumentValueModal.kind === 'compass-radius' ? 20 : 360}
              autoFocus
              value={instrumentValueModal.value}
              onChange={(e) =>
                setInstrumentValueModal((m) => (m ? { ...m, value: e.target.value } : null))
              }
              className="mt-3 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-2)] px-3 py-2 text-sm text-[var(--ink-text)] focus:border-[var(--ink-accent)] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInstrumentValueModal(null)}
                className="rounded-lg border border-[var(--ink-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--ink-surface-2)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Day 9: Floating Toolbar (active-panel aware, 4-side dockable, Key F) */}
      {activePage && (
        <FloatingToolbar
          config={floatingToolbarConfig}
          toolbarStyle={settings.toolbarStyle ?? 'compact'}
          isReadOnly={isReadOnly}
          isPenDown={isPenDown}
          isReferenceActive={isReferenceUndoActive}
          pdfBridge={pdfUndoBridge}
          activeTool={settings.activeTool ?? 'pen'}
          selectionMode={settings.selectionMode ?? 'lasso'}
          activeShapeKind={settings.activeShapeKind ?? 'rectangle'}
          penStyle={settings.activePenStyle ?? 'ballpoint'}
          penIconStyle={settings.penIconStyle ?? 'gallery'}
          penColour={settings.defaultPenColour}
          penWidth={settings.defaultPenWidth}
          highlighterColour={settings.highlighterColour ?? HIGHLIGHTER_COLOURS[0].value}
          highlighterWidth={settings.highlighterWidth ?? HIGHLIGHTER_WIDTH_PRESETS[1].units}
          rulerVisible={rulerState.visible}
          protractorVisible={protractorState.visible}
          boardCanUndo={boardCanUndo}
          boardCanRedo={boardCanRedo}
          boardZoom={activeViewport.zoom}
          boardPageIndex={activePages.findIndex((p) => p.id === activePage.id)}
          boardPageCount={activePages.length}
          onConfigChange={updateFloatingToolbar}
          onSelectBoardTool={(tool, selMode) => {
            const patch: Partial<AppSettings> = { activeTool: tool };
            if (selMode) patch.selectionMode = selMode;
            updateSettings(patch);
          }}
          onSelectBoardShape={(kind) =>
            updateSettings({ activeTool: 'shape', activeShapeKind: kind })
          }
          onBoardColourChange={(colour) => {
            if ((settings.activeTool ?? 'pen') === 'highlighter') {
              updateSettings({ highlighterColour: colour });
            } else {
              updateSettings({ defaultPenColour: colour, shapeStrokeColour: colour });
            }
          }}
          onBoardWidthChange={(width) => {
            if ((settings.activeTool ?? 'pen') === 'highlighter') {
              updateSettings({ highlighterWidth: width });
            } else {
              updateSettings({ defaultPenWidth: width });
            }
          }}
          onToggleRuler={() => setRulerState((r) => ({ ...r, visible: !r.visible }))}
          onToggleProtractor={() =>
            setProtractorState((p) => ({ ...p, visible: !p.visible }))
          }
          onOpenEquation={() => setEquationModalState({ open: true, editing: null })}
          onBoardUndo={handleUndo}
          onBoardRedo={handleRedo}
          onBoardZoomChange={(z) => handleViewportChange(activePage.id, { zoom: z })}
          onBoardFitPage={() =>
            handleViewportChange(activePage.id, { zoom: fitMetrics.fitPageZoom })
          }
          onPrevBoardPage={() => {
            const idx = activePages.findIndex((p) => p.id === activePage.id);
            if (idx > 0) selectPage(activePages[idx - 1].id);
          }}
          onNextBoardPage={() => {
            const idx = activePages.findIndex((p) => p.id === activePage.id);
            if (idx >= 0 && idx < activePages.length - 1) selectPage(activePages[idx + 1].id);
          }}
          onAddBoardPage={handleAddPageAfterActive}
          onRequestClearPage={() => setClearTargetPage(activePage)}
        />
      )}

      {/* Day 9: Screen & Microphone Recorder (mounted only while open) */}
      {screenRecorderOpen && (
        <ScreenRecorderBar
          open
          onClose={() => setScreenRecorderOpen(false)}
        />
      )}

      {/* Day 10 Modals: Export & Backup, Import, and Full Settings & Shortcuts */}
      <ExportModal
        open={exportModalState.open}
        initialScope={exportModalState.scope}
        initialFormat={exportModalState.format}
        activeNotebook={activeNotebook}
        activeSection={activeSection}
        activePage={activePage}
        sectionPages={activePages}
        notebookPages={allActivePages}
        allElements={elements}
        displayName={settings.displayName?.trim() || undefined}
        referencePdfTabs={(settings.referenceTabs ?? []).filter((t) => t.kind === 'pdf')}
        activeReferenceTabId={settings.activeReferenceTabId ?? null}
        onClose={() => setExportModalState((s) => ({ ...s, open: false }))}
        onFlushPending={flushSave}
        onBackupCompleted={handleBackupCompleted}
      />

      <ImportModal
        open={importModalOpen}
        isReadOnly={isReadOnly}
        onClose={() => setImportModalOpen(false)}
        onBackupImported={handleBackupImported}
        onImportDocumentOrMedia={(file) => ingestSingleFile(file)}
      />

      <SettingsModal
        open={settingsModalState.open}
        initialTab={settingsModalState.tab}
        initialDevSubTab={settingsDevSubTab}
        settings={settings}
        onUpdateSettings={updateSettings}
        onApplyWorkspaceDefaultsToActivePage={handleApplyWorkspaceDefaultsToActivePage}
        onOpenBackupExport={() =>
          setExportModalState({ open: true, scope: 'notebook', format: 'backup' })
        }
        onClose={() => {
          setSettingsDevSubTab('ink-test');
          setSettingsModalState((s) => ({ ...s, open: false }));
        }}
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
      {perfSuggestionVisible && !settings.performanceMode && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 flex-wrap items-center gap-3 rounded-xl border border-amber-500/50 bg-[var(--ink-surface)] px-4 py-2.5 text-xs shadow-2xl"
        >
          <span>
            Slow ink frames detected (&gt;12 ms). Turn on <strong>Performance mode</strong> for smoother writing?
          </span>
          <button
            type="button"
            onClick={() => {
              updateSettings({
                performanceMode: true,
                writingFeel: {
                  ...DEFAULT_WRITING_FEEL,
                  ...(settings.writingFeel ?? {}),
                  performanceMode: true,
                  preset: 'custom',
                },
              });
              setPerfSuggestionVisible(false);
            }}
            className="rounded-md bg-[var(--ink-accent)] px-2.5 py-1 font-semibold text-white"
          >
            Enable
          </button>
          <button
            type="button"
            onClick={() => {
              setPerfSuggestionVisible(false);
              inkDiagnostics.resetSlowFrameNotification();
            }}
            className="rounded-md border border-[var(--ink-border)] px-2 py-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
          >
            Dismiss
          </button>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
};
