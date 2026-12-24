import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus,
  FileX,
  Highlighter,
  Lasso,
  Maximize2,
  MessageSquare,
  Minus,
  MousePointer2,
  PanelLeft,
  Pen,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Square,
  StickyNote,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  PdfAnnotation,
  PdfDocument,
  ReferencePageLayout,
  ReferenceTab,
  ReferenceVisibleGroups,
  WritingFeelConfig,
} from '../../types/inkdesk';
import {
  isNativeEditableContextTarget,
  useContextMenu,
  type ContextMenuEntry,
  type ContextMenuInputSource,
} from '../contextMenu';
import { copyTextToClipboard } from '../text/textHelpers';
import { triggerBlobDownload, useAssetResource } from '../storage/assetManager';
import { OverflowBar, type OverflowBarItem } from '../toolbar/OverflowBar';
import {
  openPdfDocument,
  registerPdfDocumentRecord,
  updatePdfDocumentViewState,
} from './pdfEngine';
import {
  AddPdfAnnotationsCommand,
  loadAnnotationsForPdfDocument,
  PdfUndoManager,
  persistAnnotationDelete,
  persistAnnotationUpsert,
  ReplacePdfAnnotationsCommand,
  translatePdfAnnotation,
  type PdfCommentReply,
  type PdfShapeKind,
} from './pdfAnnotations';
import { exportAnnotatedPdf } from './pdfExport';
import {
  PdfPageSlot,
  type PdfPageContextMenuPayload,
  type PdfViewerTool,
} from './PdfPageSlot';
import { PdfThumbnailTile } from './PdfThumbnailTile';

export interface PdfUndoBridge {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  activeTool: PdfViewerTool;
  activeShapeKind: PdfShapeKind;
  toolColour: string;
  strokeWidth: number;
  zoom: number;
  currentPage: number;
  numPages: number;
  setTool: (tool: PdfViewerTool) => void;
  setShapeKind: (kind: PdfShapeKind) => void;
  setColour: (colour: string) => void;
  setWidth: (width: number) => void;
  setZoom: (zoom: number) => void;
  fitWidth: () => void;
  fitPage: () => void;
  jumpToPage: (pageNumber: number) => void;
}

const sharedPdfUndoManager = new PdfUndoManager();
const pdfScrollTopCache = new Map<string, number>();

const DEFAULT_REF_GROUPS: ReferenceVisibleGroups = {
  fileTabs: true,
  pageBar: true,
  annotationTools: true,
  searchBar: false,
  thumbnails: true,
};

interface PdfDocumentViewerProps {
  assetId: string;
  fileName: string;
  isReadOnly: boolean;
  restoreKey?: number;
  tabs?: ReferenceTab[];
  activeTabId?: string | null;
  toolsCollapsed?: boolean;
  visibleGroups?: ReferenceVisibleGroups;
  pageLayout?: ReferencePageLayout;
  peekingTools?: boolean;
  onSelectTab?: (tabId: string) => void;
  onOpenFilePicker?: () => void;
  onCloseActiveTab?: () => void;
  onToggleToolsCollapsed?: () => void;
  onToggleGroup?: (group: keyof ReferenceVisibleGroups) => void;
  onChangePageLayout?: (layout: ReferencePageLayout) => void;
  onRegisterUndoBridge?: (bridge: PdfUndoBridge | null) => void;
  writingFeel?: WritingFeelConfig;
  performanceMode?: boolean;
}

const PDF_TOOL_COLOURS = [
  '#FFE14D',
  '#4ADE80',
  '#60A5FA',
  '#F472B6',
  '#17233F',
  '#2253C8',
  '#C22F2F',
  '#0F766E',
];

const PDF_TOOL_LABELS: Record<PdfViewerTool, string> = {
  'select-text': 'Select text',
  'highlight-text': 'Highlight text',
  'underline-text': 'Underline text',
  'strikethrough-text': 'Strike through',
  'freehand-highlighter': 'Freehand highlighter',
  pen: 'Pen',
  shape: 'Shape',
  lasso: 'Lasso',
  eraser: 'Eraser',
  'sticky-note': 'Sticky note',
  comment: 'Comment',
};

export const PdfDocumentViewer: React.FC<PdfDocumentViewerProps> = ({
  assetId,
  fileName,
  isReadOnly,
  restoreKey = 0,
  tabs = [],
  activeTabId = null,
  toolsCollapsed = false,
  visibleGroups = DEFAULT_REF_GROUPS,
  pageLayout = 'continuous',
  peekingTools = false,
  onSelectTab,
  onOpenFilePicker,
  onCloseActiveTab,
  onToggleToolsCollapsed,
  onToggleGroup,
  onChangePageLayout,
  onRegisterUndoBridge,
  writingFeel,
  performanceMode,
}) => {
  const { openMenu, registerArea } = useContextMenu();
  const { asset, loading: assetLoading, missing } = useAssetResource(assetId);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfRecord, setPdfRecord] = useState<PdfDocument | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [docLoading, setDocLoading] = useState(true);

  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageJumpDraft, setPageJumpDraft] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [zoomDraft, setZoomDraft] = useState('100');
  const [viewerRotation, setViewerRotation] = useState(0); // 0 | 90 | 180 | 270
  const [pageRotations, setPageRotations] = useState<Record<number, number>>({});
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [localSearchOpen, setLocalSearchOpen] = useState(false);

  // Promptless inline dialogs for Go to page and Custom zoom %
  const [inlinePrompt, setInlinePrompt] = useState<
    | { kind: 'goto-page'; value: string }
    | { kind: 'custom-zoom'; value: string }
    | null
  >(null);

  // Auto-fading Page X / Y pill while pageBar / tools are hidden
  const [pageHudVisible, setPageHudVisible] = useState(false);
  const pageHudTimerRef = useRef<number | null>(null);

  // Reading-line preservation across toolbar collapse/expand
  const lastScrollerTopRef = useRef<number | null>(null);
  const lastLayoutSigRef = useRef<string>('');

  // Page sizes map (pageNumber -> unrotated PDF width/height at scale 1 with intrinsic page.rotate)
  const [baseSizes, setBaseSizes] = useState<Record<number, { width: number; height: number }>>({});
  const [defaultPageSize, setDefaultPageSize] = useState({ width: 595, height: 842 });

  // Virtualized scroll window
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const [visibleRange, setVisibleRange] = useState<{ start: number; end: number }>({
    start: 1,
    end: 3,
  });

  // Annotations & Undo/Redo
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const annotationsRef = useRef<PdfAnnotation[]>([]);
  useEffect(() => {
    annotationsRef.current = annotations;
  }, [annotations]);

  const undoManagerRef = useRef(sharedPdfUndoManager);
  const [, setHistoryRev] = useState(0);
  const wasCollapsedRef = useRef(false);

  const [activeTool, setActiveTool] = useState<PdfViewerTool>('select-text');
  const [activeShapeKind, setActiveShapeKind] = useState<PdfShapeKind>('rectangle');
  const [toolColour, setToolColour] = useState('#FFE14D');
  const [strokeWidth, setStrokeWidth] = useState(2.2);
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<string[]>([]);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState('');

  // Scanned PDF detection
  const [pageTextMap, setPageTextMap] = useState<Record<number, boolean>>({});

  // Incremental search
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<{ pageNumber: number; count: number }[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchRunIdRef = useRef(0);

  // Derived toolbar visibility (normal vs peek overlay)
  const searchOpen = localSearchOpen || (!toolsCollapsed && visibleGroups.searchBar);
  const setSearchOpen = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) => {
      setLocalSearchOpen((prev) => {
        const cur = prev || (!toolsCollapsed && visibleGroups.searchBar);
        const next = typeof updater === 'function' ? updater(cur) : updater;
        if (!next && !toolsCollapsed && visibleGroups.searchBar && onToggleGroup) {
          onToggleGroup('searchBar');
        }
        return next;
      });
    },
    [onToggleGroup, toolsCollapsed, visibleGroups.searchBar],
  );
  const thumbnailsOpen = !toolsCollapsed && visibleGroups.thumbnails;

  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<{
    kind: 'error' | 'success';
    text: string;
  } | null>(null);

  // Load PDF document proxy, PdfDocument metadata, and existing PdfAnnotations
  useEffect(() => {
    if (assetLoading) return;
    if (missing || !asset) {
      setDocLoading(false);
      setLoadError('The stored PDF file could not be found in browser storage.');
      return;
    }

    let cancelled = false;
    let openedProxy: PDFDocumentProxy | null = null;

    setDocLoading(true);
    setLoadError(null);
    setPdfDoc(null);
    setAnnotations([]);
    setSelectedAnnotationIds([]);
    setPageTextMap({});
    setSearchMatches([]);

    const loadAll = async () => {
      try {
        const proxy = await openPdfDocument(asset.data, fileName);
        if (cancelled) {
          await proxy.cleanup();
          await proxy.loadingTask.destroy();
          return;
        }
        openedProxy = proxy;

        // Measure page 1 immediately for instant slot sizing across giant textbooks
        const page1 = await proxy.getPage(1);
        const vp1 = page1.getViewport({ scale: 1, rotation: page1.rotate });
        const p1Size = {
          width: Math.max(100, Math.round(vp1.width)),
          height: Math.max(100, Math.round(vp1.height)),
        };
        page1.cleanup();
        if (cancelled) return;

        const record = await registerPdfDocumentRecord(assetId, fileName, proxy.numPages);
        const existingAnns = await loadAnnotationsForPdfDocument(record.id);
        if (cancelled) return;

        setDefaultPageSize(p1Size);
        setBaseSizes({ 1: p1Size });
        setNumPages(proxy.numPages);
        setPdfRecord(record);
        setAnnotations(existingAnns);

        const initialZoom = record.viewerZoom ?? 1;
        const initialRot = record.viewerRotation ?? 0;
        const initialPageRotations = record.pageRotations ?? {};
        const initialPage = Math.max(1, Math.min(proxy.numPages, record.lastPage ?? 1));
        setZoom(initialZoom);
        setZoomDraft(String(Math.round(initialZoom * 100)));
        setViewerRotation(initialRot);
        setPageRotations(initialPageRotations);
        setCurrentPage(initialPage);
        setPageJumpDraft(String(initialPage));
        setVisibleRange({
          start: Math.max(1, initialPage - 1),
          end: Math.min(proxy.numPages, initialPage + 2),
        });
        setPdfDoc(proxy);
        setDocLoading(false);

        const cachedTop = restoreKey > 0 ? undefined : pdfScrollTopCache.get(assetId);
        if (cachedTop !== undefined && cachedTop > 0) {
          window.requestAnimationFrame(() => {
            if (scrollContainerRef.current) {
              scrollContainerRef.current.scrollTop = cachedTop;
            }
          });
        } else if (initialPage > 1) {
          window.requestAnimationFrame(() => {
            const el = pageElementsRef.current.get(initialPage);
            if (el && scrollContainerRef.current) {
              scrollContainerRef.current.scrollTop = Math.max(0, el.offsetTop - 16);
            }
          });
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to open PDF.');
          setDocLoading(false);
        }
      }
    };

    void loadAll();

    return () => {
      cancelled = true;
      if (openedProxy) {
        void openedProxy.cleanup().then(() => openedProxy?.loadingTask.destroy()).catch(() => undefined);
      }
    };
  }, [asset, assetId, assetLoading, fileName, missing, restoreKey]);

  // Persist viewerRotation, pageRotations, viewerZoom, lastPage onto PdfDocument (debounced)
  useEffect(() => {
    if (!pdfRecord) return;
    const timer = window.setTimeout(() => {
      void updatePdfDocumentViewState(pdfRecord.id, {
        viewerRotation,
        pageRotations,
        viewerZoom: zoom,
        lastPage: currentPage,
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [currentPage, pageRotations, pdfRecord, viewerRotation, zoom]);

  // Show auto-fading page X / Y pill whenever currentPage changes while pageBar is hidden
  const isPageBarVisibleNow = !toolsCollapsed && visibleGroups.pageBar;
  useEffect(() => {
    if (isPageBarVisibleNow || numPages <= 0) {
      setPageHudVisible(false);
      return;
    }
    setPageHudVisible(true);
    if (pageHudTimerRef.current !== null) {
      window.clearTimeout(pageHudTimerRef.current);
    }
    pageHudTimerRef.current = window.setTimeout(() => {
      setPageHudVisible(false);
      pageHudTimerRef.current = null;
    }, 1700);
    return () => {
      if (pageHudTimerRef.current !== null) {
        window.clearTimeout(pageHudTimerRef.current);
        pageHudTimerRef.current = null;
      }
    };
  }, [currentPage, isPageBarVisibleNow, numPages]);

  // Preserve exact reading line on screen when Reference toolbars collapse/expand (never adjust zoom)
  const layoutSig = `${toolsCollapsed}|${visibleGroups.fileTabs}|${visibleGroups.pageBar}|${visibleGroups.annotationTools}|${searchOpen}`;
  useLayoutEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const nextTop = scroller.getBoundingClientRect().top;
    const prevTop = lastScrollerTopRef.current;
    if (
      prevTop !== null &&
      lastLayoutSigRef.current !== '' &&
      lastLayoutSigRef.current !== layoutSig &&
      Math.abs(nextTop - prevTop) > 0.5
    ) {
      const delta = nextTop - prevTop;
      if (scroller.scrollTop > 0) {
        scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
      }
    }
    lastLayoutSigRef.current = layoutSig;
    lastScrollerTopRef.current = scroller.getBoundingClientRect().top;
  });

  const registerPageElement = useCallback((pageNumber: number, el: HTMLDivElement | null) => {
    if (el) {
      pageElementsRef.current.set(pageNumber, el);
    } else {
      pageElementsRef.current.delete(pageNumber);
    }
  }, []);

  const handleMeasurePage = useCallback((pageNumber: number, w: number, h: number) => {
    setBaseSizes((prev) => {
      const cur = prev[pageNumber];
      if (cur && Math.abs(cur.width - w) < 1 && Math.abs(cur.height - h) < 1) {
        return prev;
      }
      return { ...prev, [pageNumber]: { width: w, height: h } };
    });
  }, []);

  const handleTextDetected = useCallback((pageNumber: number, hasText: boolean) => {
    setPageTextMap((prev) => (prev[pageNumber] === hasText ? prev : { ...prev, [pageNumber]: hasText }));
  }, []);

  // Recompute visible range & active currentPage on scroll/zoom/resize
  const updateVisibleWindow = useCallback(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller || numPages === 0) return;
    if (scroller.clientWidth < 16 || scroller.clientHeight < 16) return;

    if (pageLayout === 'single') {
      pdfScrollTopCache.set(assetId, scroller.scrollTop);
      setVisibleRange((prev) =>
        prev.start === currentPage && prev.end === currentPage
          ? prev
          : { start: currentPage, end: currentPage },
      );
      return;
    }

    const scrollTop = scroller.scrollTop;
    pdfScrollTopCache.set(assetId, scrollTop);
    const viewH = scroller.clientHeight || 600;
    const scrollBottom = scrollTop + viewH;
    const midY = scrollTop + viewH * 0.35;
    const gap = 16;

    let y = 16; // top padding
    let start = numPages;
    let end = 1;
    let bestPage = 1;
    let bestDist = Infinity;

    for (let p = 1; p <= numPages; p++) {
      const raw = baseSizes[p] ?? defaultPageSize;
      const rotated = (viewerRotation + (pageRotations[p] ?? 0)) % 180 !== 0;
      const h = Math.round((rotated ? raw.width : raw.height) * zoom);
      const top = y;
      const bottom = y + h;

      if (bottom >= scrollTop && top <= scrollBottom) {
        if (p < start) start = p;
        if (p > end) end = p;
      }

      const center = (top + bottom) / 2;
      const dist = Math.abs(center - midY);
      if (dist < bestDist) {
        bestDist = dist;
        bestPage = p;
      }
      y = bottom + gap;
    }

    if (start > end) {
      start = bestPage;
      end = bestPage;
    }

    setVisibleRange((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end },
    );
    setCurrentPage((prev) => {
      if (prev !== bestPage) setPageJumpDraft(String(bestPage));
      return bestPage;
    });
  }, [
    assetId,
    baseSizes,
    currentPage,
    defaultPageSize,
    numPages,
    pageLayout,
    pageRotations,
    viewerRotation,
    zoom,
  ]);

  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    let raf = 0;
    const onScroll = () => {
      if (scroller.clientWidth >= 16 && scroller.clientHeight >= 16) {
        pdfScrollTopCache.set(assetId, scroller.scrollTop);
      }
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        updateVisibleWindow();
      });
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(() => {
      if (scroller.clientWidth < 16 || scroller.clientHeight < 16) {
        wasCollapsedRef.current = true;
        return;
      }
      if (wasCollapsedRef.current) {
        wasCollapsedRef.current = false;
        const cached = pdfScrollTopCache.get(assetId);
        if (cached !== undefined) {
          scroller.scrollTop = cached;
        }
      }
      updateVisibleWindow();
    });
    ro.observe(scroller);
    updateVisibleWindow();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      ro.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [assetId, updateVisibleWindow]);

  const jumpToPage = useCallback(
    (target: number) => {
      if (numPages <= 0) return;
      const clamped = Math.max(1, Math.min(numPages, Math.round(target)));
      setCurrentPage(clamped);
      setPageJumpDraft(String(clamped));

      const scroller = scrollContainerRef.current;
      if (pageLayout === 'single') {
        setVisibleRange({ start: clamped, end: clamped });
        if (scroller) scroller.scrollTop = 0;
        return;
      }

      setVisibleRange({
        start: Math.max(1, clamped - 1),
        end: Math.min(numPages, clamped + 2),
      });

      if (!scroller) return;
      const el = pageElementsRef.current.get(clamped);
      if (el) {
        scroller.scrollTop = Math.max(0, el.offsetTop - 16);
      } else {
        // Compute deterministic offset from page sizes
        let offset = 16;
        for (let p = 1; p < clamped; p++) {
          const raw = baseSizes[p] ?? defaultPageSize;
          const rotated = (viewerRotation + (pageRotations[p] ?? 0)) % 180 !== 0;
          offset += Math.round((rotated ? raw.width : raw.height) * zoom) + 16;
        }
        scroller.scrollTop = Math.max(0, offset - 16);
      }
    },
    [
      baseSizes,
      defaultPageSize,
      numPages,
      pageLayout,
      pageRotations,
      viewerRotation,
      zoom,
    ],
  );

  const applyZoom = useCallback((nextZoom: number) => {
    const clamped = Math.max(0.25, Math.min(4, Math.round(nextZoom * 100) / 100));
    setZoom(clamped);
    setZoomDraft(String(Math.round(clamped * 100)));
  }, []);

  const handleFitWidth = useCallback(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const raw = baseSizes[currentPage] ?? defaultPageSize;
    const rotated = (viewerRotation + (pageRotations[currentPage] ?? 0)) % 180 !== 0;
    const baseW = rotated ? raw.height : raw.width;
    const availW = Math.max(200, scroller.clientWidth - 48);
    applyZoom(availW / baseW);
  }, [applyZoom, baseSizes, currentPage, defaultPageSize, pageRotations, viewerRotation]);

  const handleFitPage = useCallback(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const raw = baseSizes[currentPage] ?? defaultPageSize;
    const rotated = (viewerRotation + (pageRotations[currentPage] ?? 0)) % 180 !== 0;
    const baseW = rotated ? raw.height : raw.width;
    const baseH = rotated ? raw.width : raw.height;
    const availW = Math.max(200, scroller.clientWidth - 48);
    const availH = Math.max(200, scroller.clientHeight - 40);
    applyZoom(Math.min(availW / baseW, availH / baseH));
  }, [applyZoom, baseSizes, currentPage, defaultPageSize, pageRotations, viewerRotation]);

  const rotateSinglePage90 = useCallback((pageNum: number) => {
    setPageRotations((prev) => ({
      ...prev,
      [pageNum]: ((prev[pageNum] ?? 0) + 90) % 360,
    }));
  }, []);

  // Annotation command handlers
  const handleAddAnnotation = useCallback(
    (ann: PdfAnnotation, label: string) => {
      if (!pdfRecord || isReadOnly) return;
      const res = undoManagerRef.current.execute(
        pdfRecord.id,
        new AddPdfAnnotationsCommand([ann], label),
        annotationsRef.current,
      );
      setAnnotations(res.next);
      setHistoryRev((r) => r + 1);
      void persistAnnotationUpsert(res.upserts);
    },
    [isReadOnly, pdfRecord],
  );

  const handleDeleteAnnotations = useCallback(
    (anns: PdfAnnotation[], label: string) => {
      if (!pdfRecord || isReadOnly || anns.length === 0) return;
      const res = undoManagerRef.current.execute(
        pdfRecord.id,
        new ReplacePdfAnnotationsCommand(anns, [], label),
        annotationsRef.current,
      );
      setAnnotations(res.next);
      setSelectedAnnotationIds([]);
      setHistoryRev((r) => r + 1);
      void persistAnnotationDelete(res.deletes);
    },
    [isReadOnly, pdfRecord],
  );

  const handleUpdateAnnotations = useCallback(
    (prevAnns: PdfAnnotation[], nextAnns: PdfAnnotation[], label: string) => {
      if (!pdfRecord || isReadOnly || prevAnns.length === 0) return;
      const res = undoManagerRef.current.execute(
        pdfRecord.id,
        new ReplacePdfAnnotationsCommand(prevAnns, nextAnns, label),
        annotationsRef.current,
      );
      setAnnotations(res.next);
      setHistoryRev((r) => r + 1);
      void persistAnnotationUpsert(res.upserts);
    },
    [isReadOnly, pdfRecord],
  );

  const handlePdfUndo = useCallback(() => {
    if (!pdfRecord || isReadOnly) return;
    const res = undoManagerRef.current.undo(pdfRecord.id, annotationsRef.current);
    if (!res) return;
    setAnnotations(res.next);
    setSelectedAnnotationIds([]);
    setHistoryRev((r) => r + 1);
    void persistAnnotationUpsert(res.upserts);
    void persistAnnotationDelete(res.deletes);
  }, [isReadOnly, pdfRecord]);

  const handlePdfRedo = useCallback(() => {
    if (!pdfRecord || isReadOnly) return;
    const res = undoManagerRef.current.redo(pdfRecord.id, annotationsRef.current);
    if (!res) return;
    setAnnotations(res.next);
    setSelectedAnnotationIds([]);
    setHistoryRev((r) => r + 1);
    void persistAnnotationUpsert(res.upserts);
    void persistAnnotationDelete(res.deletes);
  }, [isReadOnly, pdfRecord]);

  const canUndo = pdfRecord ? undoManagerRef.current.canUndo(pdfRecord.id) : false;
  const canRedo = pdfRecord ? undoManagerRef.current.canRedo(pdfRecord.id) : false;

  useEffect(() => {
    if (!onRegisterUndoBridge) return;
    onRegisterUndoBridge({
      canUndo,
      canRedo,
      undo: handlePdfUndo,
      redo: handlePdfRedo,
      activeTool,
      activeShapeKind,
      toolColour,
      strokeWidth,
      zoom,
      currentPage,
      numPages,
      setTool: (tool) => setActiveTool(tool),
      setShapeKind: (kind) => setActiveShapeKind(kind),
      setColour: (colour) => setToolColour(colour),
      setWidth: (width) => setStrokeWidth(width),
      setZoom: (nextZoom) => applyZoom(nextZoom),
      fitWidth: handleFitWidth,
      fitPage: handleFitPage,
      jumpToPage,
    });
    return () => onRegisterUndoBridge(null);
  }, [
    activeShapeKind,
    activeTool,
    applyZoom,
    canRedo,
    canUndo,
    currentPage,
    handleFitPage,
    handleFitWidth,
    handlePdfRedo,
    handlePdfUndo,
    jumpToPage,
    numPages,
    onRegisterUndoBridge,
    strokeWidth,
    toolColour,
    zoom,
  ]);

  // Incremental, non-blocking search across all pages
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    const runId = ++searchRunIdRef.current;
    if (!q || !pdfDoc) {
      setSearchMatches([]);
      setActiveMatchIdx(0);
      setSearching(false);
      return;
    }

    setSearching(true);
    setSearchMatches([]);
    setActiveMatchIdx(0);

    const runSearch = async () => {
      const found: { pageNumber: number; count: number }[] = [];
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        if (searchRunIdRef.current !== runId) return;
        try {
          const page = await pdfDoc.getPage(p);
          const content = await page.getTextContent();
          let pageText = '';
          for (const item of content.items) {
            if ('str' in item) pageText += `${item.str} `;
          }
          page.cleanup();

          const lower = pageText.toLowerCase();
          let count = 0;
          let idx = lower.indexOf(q);
          while (idx !== -1) {
            count++;
            idx = lower.indexOf(q, idx + q.length);
          }
          if (count > 0) {
            found.push({ pageNumber: p, count });
            if (searchRunIdRef.current === runId) {
              setSearchMatches([...found]);
            }
          }
        } catch {
          // skip page on transient search error
        }

        // Yield every 4 pages so giant textbooks never freeze the browser
        if (p % 4 === 0) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }
      if (searchRunIdRef.current === runId) {
        setSearching(false);
        if (found.length > 0) {
          jumpToPage(found[0].pageNumber);
        }
      }
    };

    const debounce = window.setTimeout(() => void runSearch(), 180);
    return () => {
      window.clearTimeout(debounce);
      searchRunIdRef.current++;
    };
  }, [jumpToPage, pdfDoc, searchQuery]);

  const goToMatchOffset = (delta: number) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    jumpToPage(searchMatches[nextIdx].pageNumber);
  };

  // Export annotated PDF with pdf-lib
  const handleExportAnnotatedPdf = useCallback(async () => {
    if (!asset || exporting) return;
    setExporting(true);
    setExportMessage(null);
    try {
      const bytes = await exportAnnotatedPdf({
        sourcePdfBlob: asset.data,
        fileName,
        annotations,
        viewerRotationDeg: viewerRotation,
        pageRotations,
      });
      const outName = fileName.toLowerCase().endsWith('.pdf')
        ? `${fileName.slice(0, -4)}-annotated.pdf`
        : `${fileName}-annotated.pdf`;
      const arrayBuf = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
      triggerBlobDownload(new Blob([arrayBuf], { type: 'application/pdf' }), outName);
      setExportMessage({
        kind: 'success',
        text: `Exported “${outName}” with ${annotations.length} annotation${
          annotations.length === 1 ? '' : 's'
        }.`,
      });
    } catch (err) {
      setExportMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to export annotated PDF.',
      });
    } finally {
      setExporting(false);
    }
  }, [annotations, asset, exporting, fileName, pageRotations, viewerRotation]);

  // Annotations grouped by page
  const annotationsByPage = useMemo(() => {
    const map = new Map<number, PdfAnnotation[]>();
    for (const ann of annotations) {
      const list = map.get(ann.pageNumber) ?? [];
      list.push(ann);
      map.set(ann.pageNumber, list);
    }
    return map;
  }, [annotations]);

  const commentsAndNotes = useMemo(
    () =>
      annotations
        .filter((a) => a.kind === 'comment' || a.kind === 'sticky-note')
        .sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt),
    [annotations],
  );

  const activeComment = useMemo(
    () => commentsAndNotes.find((c) => c.id === activeCommentId) ?? null,
    [activeCommentId, commentsAndNotes],
  );

  useEffect(() => {
    if (activeComment) {
      setCommentDraft(String(activeComment.payload.text ?? ''));
      setReplyDraft('');
    }
  }, [activeComment]);

  const currentPageScanned = pageTextMap[currentPage] === false;

  // Keyboard shortcuts scoped to viewer container
  const viewerRootRef = useRef<HTMLDivElement | null>(null);
  const handleViewerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const isInput =
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.isContentEditable;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      e.stopPropagation();
      setSearchOpen(true);
      window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return;
    }

    if (isInput) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) handlePdfRedo();
      else handlePdfUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      e.stopPropagation();
      handlePdfRedo();
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationIds.length > 0) {
      e.preventDefault();
      const set = new Set(selectedAnnotationIds);
      handleDeleteAnnotations(
        annotations.filter((a) => set.has(a.id)),
        'Delete selected annotations',
      );
    }
  };

  // Switch sensible default colour when changing between highlighter and pen
  const handleSelectTool = (tool: PdfViewerTool) => {
    setActiveTool(tool);
    if (tool === 'highlight-text' || tool === 'freehand-highlighter') {
      if (toolColour === '#17233F') setToolColour('#FFE14D');
    } else if (
      tool === 'pen' ||
      tool === 'underline-text' ||
      tool === 'strikethrough-text' ||
      tool === 'shape'
    ) {
      if (toolColour === '#FFE14D') setToolColour('#2253C8');
    }
  };

  const buildEmptyReferenceMenuItems = useCallback(
    (targetPage: number): ContextMenuEntry[] => {
      const toolEntries: ContextMenuEntry[] = (
        Object.keys(PDF_TOOL_LABELS) as PdfViewerTool[]
      ).map((toolKey) => ({
        type: 'action',
        id: `pdf-tool-${toolKey}`,
        label: PDF_TOOL_LABELS[toolKey],
        role: 'menuitemradio',
        checked: activeTool === toolKey,
        disabled: isReadOnly && toolKey !== 'select-text',
        onSelect: () => handleSelectTool(toolKey),
      }));

      const switchFileItems: ContextMenuEntry[] = tabs.map((t) => ({
        type: 'action',
        id: `ref-switch-${t.id}`,
        label: t.fileName,
        role: 'menuitemradio',
        checked: t.id === activeTabId,
        onSelect: () => onSelectTab?.(t.id),
      }));

      const showGroupsItems: ContextMenuEntry[] = [
        {
          type: 'action',
          id: 'ref-grp-fileTabs',
          label: 'File tabs',
          role: 'menuitemcheckbox',
          checked: visibleGroups.fileTabs,
          keepOpen: true,
          onSelect: () => onToggleGroup?.('fileTabs'),
        },
        {
          type: 'action',
          id: 'ref-grp-pageBar',
          label: 'Page bar',
          role: 'menuitemcheckbox',
          checked: visibleGroups.pageBar,
          keepOpen: true,
          onSelect: () => onToggleGroup?.('pageBar'),
        },
        {
          type: 'action',
          id: 'ref-grp-annotationTools',
          label: 'Annotation tools',
          role: 'menuitemcheckbox',
          checked: visibleGroups.annotationTools,
          keepOpen: true,
          onSelect: () => onToggleGroup?.('annotationTools'),
        },
        {
          type: 'action',
          id: 'ref-grp-searchBar',
          label: 'Search bar',
          role: 'menuitemcheckbox',
          checked: visibleGroups.searchBar,
          keepOpen: true,
          onSelect: () => onToggleGroup?.('searchBar'),
        },
        {
          type: 'action',
          id: 'ref-grp-thumbnails',
          label: 'Thumbnails',
          role: 'menuitemcheckbox',
          checked: visibleGroups.thumbnails,
          keepOpen: true,
          onSelect: () => onToggleGroup?.('thumbnails'),
        },
      ];

      return [
        {
          type: 'submenu',
          id: 'ref-zoom-sub',
          label: `Zoom (${Math.round(zoom * 100)}%)`,
          icon: <ZoomIn className="h-3.5 w-3.5" />,
          items: [
            {
              type: 'action',
              id: 'ref-zoom-fit-width',
              label: 'Fit width',
              onSelect: handleFitWidth,
            },
            {
              type: 'action',
              id: 'ref-zoom-fit-page',
              label: 'Fit page',
              onSelect: handleFitPage,
            },
            {
              type: 'action',
              id: 'ref-zoom-refit-width',
              label: 'Refit to width',
              onSelect: handleFitWidth,
            },
            { type: 'separator', id: 'ref-zoom-sep-1' },
            ...[1, 1.25, 1.5, 2].map((zVal) => ({
              type: 'action' as const,
              id: `ref-zoom-${Math.round(zVal * 100)}`,
              label: `${Math.round(zVal * 100)}%`,
              role: 'menuitemradio' as const,
              checked: Math.abs(zoom - zVal) < 0.02,
              onSelect: () => applyZoom(zVal),
            })),
            {
              type: 'action',
              id: 'ref-zoom-custom',
              label: 'Custom zoom…',
              onSelect: () =>
                setInlinePrompt({
                  kind: 'custom-zoom',
                  value: String(Math.round(zoom * 100)),
                }),
            },
          ],
        },
        {
          type: 'submenu',
          id: 'ref-rotate-sub',
          label: 'Rotate',
          icon: <RotateCw className="h-3.5 w-3.5" />,
          items: [
            {
              type: 'action',
              id: 'ref-rot-right',
              label: 'Rotate right 90°',
              icon: <RotateCw className="h-3.5 w-3.5" />,
              onSelect: () => setViewerRotation((r) => (r + 90) % 360),
            },
            {
              type: 'action',
              id: 'ref-rot-left',
              label: 'Rotate left 90°',
              icon: <RotateCcw className="h-3.5 w-3.5" />,
              onSelect: () => setViewerRotation((r) => (r + 270) % 360),
            },
            {
              type: 'action',
              id: 'ref-rot-page',
              label: `Rotate page ${targetPage} 90°`,
              icon: <RotateCw className="h-3.5 w-3.5" />,
              onSelect: () => rotateSinglePage90(targetPage),
            },
          ],
        },
        {
          type: 'action',
          id: 'ref-prev-page',
          label: 'Previous page',
          icon: <ChevronLeft className="h-3.5 w-3.5" />,
          disabled: currentPage <= 1,
          onSelect: () => jumpToPage(currentPage - 1),
        },
        {
          type: 'action',
          id: 'ref-next-page',
          label: 'Next page',
          icon: <ChevronRight className="h-3.5 w-3.5" />,
          disabled: currentPage >= numPages,
          onSelect: () => jumpToPage(currentPage + 1),
        },
        {
          type: 'action',
          id: 'ref-goto-page',
          label: 'Go to page…',
          onSelect: () =>
            setInlinePrompt({ kind: 'goto-page', value: String(currentPage) }),
        },
        {
          type: 'action',
          id: 'ref-find',
          label: 'Find in document',
          icon: <Search className="h-3.5 w-3.5" />,
          shortcut: 'Ctrl+F',
          onSelect: () => {
            setSearchOpen(true);
            window.setTimeout(() => searchInputRef.current?.focus(), 20);
          },
        },
        {
          type: 'submenu',
          id: 'ref-layout-sub',
          label: 'Page layout',
          items: [
            {
              type: 'action',
              id: 'ref-layout-continuous',
              label: 'Continuous',
              role: 'menuitemradio',
              checked: pageLayout === 'continuous',
              onSelect: () => onChangePageLayout?.('continuous'),
            },
            {
              type: 'action',
              id: 'ref-layout-single',
              label: 'Single page',
              role: 'menuitemradio',
              checked: pageLayout === 'single',
              onSelect: () => onChangePageLayout?.('single'),
            },
          ],
        },
        { type: 'separator', id: 'ref-sep-files' },
        {
          type: 'action',
          id: 'ref-open-file',
          label: 'Open file…',
          icon: <FilePlus className="h-3.5 w-3.5" />,
          disabled: !onOpenFilePicker,
          onSelect: () => onOpenFilePicker?.(),
        },
        ...(switchFileItems.length > 0
          ? [
              {
                type: 'submenu' as const,
                id: 'ref-switch-file',
                label: 'Switch file',
                items: switchFileItems,
              },
            ]
          : []),
        {
          type: 'action',
          id: 'ref-close-file',
          label: 'Close file',
          icon: <FileX className="h-3.5 w-3.5" />,
          disabled: !onCloseActiveTab,
          onSelect: () => onCloseActiveTab?.(),
        },
        {
          type: 'action',
          id: 'ref-export-pdf',
          label: 'Export annotated PDF',
          icon: <Download className="h-3.5 w-3.5" />,
          disabled: exporting,
          onSelect: () => void handleExportAnnotatedPdf(),
        },
        { type: 'separator', id: 'ref-sep-tools' },
        {
          type: 'submenu',
          id: 'ref-annot-tools-sub',
          label: 'Annotation tool',
          icon: <Highlighter className="h-3.5 w-3.5" />,
          items: toolEntries,
        },
        {
          type: 'action',
          id: 'ref-toggle-focus',
          label: toolsCollapsed ? 'Show tools' : 'Hide tools',
          icon: toolsCollapsed ? (
            <Eye className="h-3.5 w-3.5" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          ),
          shortcut: 'Alt+R',
          disabled: !onToggleToolsCollapsed,
          onSelect: () => onToggleToolsCollapsed?.(),
        },
        {
          type: 'submenu',
          id: 'ref-show-groups-sub',
          label: 'Show in reference panel',
          items: showGroupsItems,
        },
      ];
    },
    [
      activeTabId,
      activeTool,
      applyZoom,
      currentPage,
      exporting,
      handleExportAnnotatedPdf,
      handleFitPage,
      handleFitWidth,
      isReadOnly,
      jumpToPage,
      numPages,
      onChangePageLayout,
      onCloseActiveTab,
      onOpenFilePicker,
      onSelectTab,
      onToggleGroup,
      onToggleToolsCollapsed,
      pageLayout,
      rotateSinglePage90,
      setSearchOpen,
      tabs,
      toolsCollapsed,
      visibleGroups.annotationTools,
      visibleGroups.fileTabs,
      visibleGroups.pageBar,
      visibleGroups.searchBar,
      visibleGroups.thumbnails,
      zoom,
    ],
  );

  const handleOpenPageContextMenu = useCallback(
    (payload: PdfPageContextMenuPayload) => {
      const { hitAnnotation, textSelection, x, y, source, pageNumber } = payload;

      if (hitAnnotation) {
        const isPin = hitAnnotation.kind === 'sticky-note' || hitAnnotation.kind === 'comment';
        const quoteOrText = String(
          hitAnnotation.payload.text ?? hitAnnotation.payload.selectedText ?? '',
        ).trim();

        const items: ContextMenuEntry[] = [
          {
            type: 'swatch-row',
            id: 'pdf-ann-colour',
            label: 'Change colour',
            options: PDF_TOOL_COLOURS.map((c) => ({
              id: `ann-col-${c}`,
              label: `Colour ${c}`,
              colour: c,
              active: hitAnnotation.colour.toLowerCase() === c.toLowerCase(),
              disabled: isReadOnly,
              onSelect: () =>
                handleUpdateAnnotations(
                  [hitAnnotation],
                  [{ ...hitAnnotation, colour: c, updatedAt: Date.now() }],
                  'Change annotation colour',
                ),
            })),
          },
          ...(isPin
            ? [
                {
                  type: 'action' as const,
                  id: 'pdf-ann-edit',
                  label:
                    hitAnnotation.kind === 'sticky-note' ? 'Edit note' : 'Edit comment',
                  icon: <MessageSquare className="h-3.5 w-3.5" />,
                  disabled: isReadOnly,
                  onSelect: () => payload.openPinEditor(hitAnnotation),
                },
              ]
            : []),
          {
            type: 'action',
            id: 'pdf-ann-copy',
            label: quoteOrText ? 'Copy text' : 'Duplicate mark',
            icon: <Copy className="h-3.5 w-3.5" />,
            disabled: !quoteOrText && isReadOnly,
            onSelect: () => {
              if (quoteOrText) {
                void copyTextToClipboard(quoteOrText);
              } else {
                const clone: PdfAnnotation = {
                  ...translatePdfAnnotation(hitAnnotation, 14, -14),
                  id: crypto.randomUUID(),
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                };
                handleAddAnnotation(clone, 'Duplicate annotation');
              }
            },
          },
          { type: 'separator', id: 'pdf-ann-sep' },
          {
            type: 'action',
            id: 'pdf-ann-delete',
            label: 'Delete',
            icon: <Trash2 className="h-3.5 w-3.5" />,
            danger: true,
            disabled: isReadOnly,
            onSelect: () => handleDeleteAnnotations([hitAnnotation], 'Delete annotation'),
          },
        ];

        openMenu({
          areaId: 'reference-panel',
          areaTitle: 'Reference panel',
          subtitle: `Page ${pageNumber} mark`,
          x,
          y,
          source,
          items,
        });
        return;
      }

      if (textSelection) {
        const items: ContextMenuEntry[] = [
          {
            type: 'action',
            id: 'pdf-sel-copy',
            label: 'Copy',
            icon: <Copy className="h-3.5 w-3.5" />,
            shortcut: 'Ctrl+C',
            onSelect: () => void copyTextToClipboard(textSelection.selectedText),
          },
          {
            type: 'action',
            id: 'pdf-sel-highlight',
            label: 'Highlight',
            icon: <Highlighter className="h-3.5 w-3.5" />,
            disabled: isReadOnly,
            onSelect: () => payload.applyTextAction(textSelection, 'highlight'),
          },
          {
            type: 'swatch-row',
            id: 'pdf-sel-hl-colours',
            label: 'Highlight colour',
            options: ['#FFE14D', '#4ADE80', '#60A5FA', '#F472B6'].map((c) => ({
              id: `sel-hl-${c}`,
              label: `Highlight ${c}`,
              colour: c,
              disabled: isReadOnly,
              onSelect: () => payload.applyTextAction(textSelection, 'highlight', c),
            })),
          },
          {
            type: 'action',
            id: 'pdf-sel-underline',
            label: 'Underline',
            icon: <Underline className="h-3.5 w-3.5" />,
            disabled: isReadOnly,
            onSelect: () => payload.applyTextAction(textSelection, 'underline'),
          },
          {
            type: 'action',
            id: 'pdf-sel-strike',
            label: 'Strikethrough',
            icon: <Strikethrough className="h-3.5 w-3.5" />,
            disabled: isReadOnly,
            onSelect: () => payload.applyTextAction(textSelection, 'strikethrough'),
          },
          {
            type: 'action',
            id: 'pdf-sel-comment',
            label: 'Add comment',
            icon: <MessageSquare className="h-3.5 w-3.5" />,
            disabled: isReadOnly,
            onSelect: () => payload.applyTextAction(textSelection, 'comment'),
          },
          { type: 'separator', id: 'pdf-sel-sep' },
          {
            type: 'action',
            id: 'pdf-sel-search',
            label: 'Search document',
            icon: <Search className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSearchOpen(true);
              setSearchQuery(textSelection.selectedText.slice(0, 80));
              window.setTimeout(() => searchInputRef.current?.focus(), 20);
            },
          },
        ];

        openMenu({
          areaId: 'reference-panel',
          areaTitle: 'Reference panel',
          subtitle: 'Selected text',
          x,
          y,
          source,
          items,
        });
        return;
      }

      openMenu({
        areaId: 'reference-panel',
        areaTitle: 'Reference panel',
        subtitle: `Page ${pageNumber} of ${numPages}`,
        x,
        y,
        source,
        items: buildEmptyReferenceMenuItems(pageNumber),
      });
    },
    [
      buildEmptyReferenceMenuItems,
      handleAddAnnotation,
      handleDeleteAnnotations,
      handleUpdateAnnotations,
      isReadOnly,
      numPages,
      openMenu,
      setSearchOpen,
    ],
  );

  const handleOpenThumbnailContextMenu = useCallback(
    (pageNum: number, x: number, y: number, source: ContextMenuInputSource) => {
      openMenu({
        areaId: 'reference-panel',
        areaTitle: 'Reference panel',
        subtitle: `Thumbnail · Page ${pageNum}`,
        x,
        y,
        source,
        items: [
          {
            type: 'action',
            id: 'thumb-goto',
            label: `Go to page ${pageNum}`,
            onSelect: () => jumpToPage(pageNum),
          },
          {
            type: 'action',
            id: 'thumb-rotate-90',
            label: 'Rotate page 90°',
            icon: <RotateCw className="h-3.5 w-3.5" />,
            onSelect: () => rotateSinglePage90(pageNum),
          },
        ],
      });
    },
    [jumpToPage, openMenu, rotateSinglePage90],
  );

  useEffect(() => {
    return registerArea('reference-panel', (x, y, source) => ({
      areaId: 'reference-panel',
      areaTitle: 'Reference panel',
      subtitle: numPages > 0 ? `Page ${currentPage} of ${numPages}` : fileName,
      x,
      y,
      source,
      items: buildEmptyReferenceMenuItems(currentPage),
    }));
  }, [buildEmptyReferenceMenuItems, currentPage, fileName, numPages, registerArea]);

  if (assetLoading || docLoading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[var(--ink-desk)] p-6 text-sm text-[var(--ink-text-muted)]">
        Opening PDF document…
      </div>
    );
  }

  if (loadError || !pdfDoc) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[var(--ink-desk)] p-6">
        <div className="max-w-md rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Unable to open “{fileName}”</p>
              <p className="mt-1 text-xs leading-relaxed">
                {loadError ?? 'The PDF could not be decoded.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pageNumbers =
    pageLayout === 'single'
      ? [Math.max(1, Math.min(numPages, currentPage))]
      : Array.from({ length: numPages }, (_, i) => i + 1);
  const allThumbnailPages = Array.from({ length: numPages }, (_, i) => i + 1);
  const totalSearchHits = searchMatches.reduce((sum, m) => sum + m.count, 0);

  const showPageGroup = visibleGroups.pageBar;
  const showAnnotationGroup = visibleGroups.annotationTools;
  const renderAnyTopToolbar =
    (!toolsCollapsed && (showPageGroup || showAnnotationGroup)) ||
    (toolsCollapsed && peekingTools);

  return (
    <div
      ref={viewerRootRef}
      tabIndex={-1}
      data-context-area="reference-panel"
      onKeyDown={handleViewerKeyDown}
      onContextMenu={(e) => {
        if (isNativeEditableContextTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        const nativeEvt = e.nativeEvent as PointerEvent;
        const src: ContextMenuInputSource =
          nativeEvt && 'pointerType' in nativeEvt && nativeEvt.pointerType === 'pen'
            ? 'pen'
            : 'mouse';
        openMenu({
          areaId: 'reference-panel',
          areaTitle: 'Reference panel',
          subtitle: `Page ${currentPage} of ${numPages}`,
          x: e.clientX,
          y: e.clientY,
          source: src,
          items: buildEmptyReferenceMenuItems(currentPage),
        });
      }}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--ink-desk)] text-[var(--ink-text)] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)] focus-visible:outline-offset-[-2px]"
    >
      {/* Top Viewer & Annotation Toolbar (in-flow normally, absolute overlay when peeking in Focus View) */}
      {renderAnyTopToolbar && (() => {
        const pdfBarItems: OverflowBarItem[] = [];

        if (showPageGroup || peekingTools) {
          pdfBarItems.push({
            id: 'pages',
            label: 'Pages',
            priority: 4,
            canOverflow: true,
            hasLabel: true,
            render: ({ compact }) => (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggleGroup?.('thumbnails')}
                  title="Toggle page thumbnails"
                  aria-pressed={thumbnailsOpen}
                  className={`ink-bar-btn ink-touch-btn rounded-md border px-2 py-1 ${
                    thumbnailsOpen
                      ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                      : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                  }`}
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                  {!compact && <span>Pages</span>}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => jumpToPage(currentPage - 1)}
                    title="Previous page"
                    aria-label="Previous PDF page"
                    className="ink-bar-btn ink-touch-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const parsed = parseInt(pageJumpDraft, 10);
                      if (!Number.isNaN(parsed)) jumpToPage(parsed);
                    }}
                    className="flex shrink-0 items-center gap-1"
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Jump to page number"
                      value={pageJumpDraft}
                      onChange={(e) => setPageJumpDraft(e.target.value)}
                      onBlur={() => {
                        const parsed = parseInt(pageJumpDraft, 10);
                        if (!Number.isNaN(parsed)) jumpToPage(parsed);
                        else setPageJumpDraft(String(currentPage));
                      }}
                      className="w-11 shrink-0 rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-1.5 py-0.5 text-center text-xs tabular-nums focus:border-[var(--ink-accent)]"
                    />
                    <span className="shrink-0 whitespace-nowrap text-[var(--ink-text-muted)] tabular-nums">
                      / {numPages}
                    </span>
                  </form>
                  <button
                    type="button"
                    disabled={currentPage >= numPages}
                    onClick={() => jumpToPage(currentPage + 1)}
                    title="Next page"
                    aria-label="Next PDF page"
                    className="ink-bar-btn ink-touch-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)] disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ),
          });

          pdfBarItems.push({
            id: 'zoom',
            label: 'Zoom & rotate',
            priority: 3,
            canOverflow: true,
            hasLabel: true,
            dividerBefore: true,
            render: ({ compact, inMenu }) => (
              <div className={`flex shrink-0 items-center gap-1 ${inMenu ? 'flex-wrap' : ''}`}>
                <button
                  type="button"
                  onClick={() => applyZoom(zoom - 0.15)}
                  title="Zoom out"
                  aria-label="Zoom out PDF"
                  className="ink-bar-btn ink-touch-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const pct = parseFloat(zoomDraft);
                    if (!Number.isNaN(pct)) applyZoom(pct / 100);
                  }}
                >
                  <input
                    type="text"
                    aria-label="PDF zoom percentage"
                    value={zoomDraft}
                    onChange={(e) => setZoomDraft(e.target.value)}
                    onBlur={() => {
                      const pct = parseFloat(zoomDraft);
                      if (!Number.isNaN(pct)) applyZoom(pct / 100);
                      else setZoomDraft(String(Math.round(zoom * 100)));
                    }}
                    className="w-12 shrink-0 rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-1 py-0.5 text-center text-xs tabular-nums focus:border-[var(--ink-accent)]"
                  />
                </form>
                <span className="shrink-0 whitespace-nowrap text-[11px] text-[var(--ink-text-muted)]">%</span>
                <button
                  type="button"
                  onClick={() => applyZoom(zoom + 0.15)}
                  title="Zoom in"
                  aria-label="Zoom in PDF"
                  className="ink-bar-btn ink-touch-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleFitWidth}
                  title="Refit document to current panel width"
                  className="ink-bar-btn ink-touch-row rounded border border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)]"
                >
                  <span>{compact ? 'Width' : 'Refit width'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleFitPage}
                  title="Fit whole page"
                  className="ink-bar-btn ink-touch-row rounded border border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)]"
                >
                  <Maximize2 className="h-3 w-3" />
                  {!compact && <span>Fit page</span>}
                </button>
                <button
                  type="button"
                  onClick={() => setViewerRotation((r) => (r + 270) % 360)}
                  title="Rotate 90° left"
                  aria-label="Rotate PDF left"
                  className="ink-bar-btn ink-touch-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewerRotation((r) => (r + 90) % 360)}
                  title={`Rotate 90° right (${viewerRotation}°)`}
                  aria-label="Rotate PDF right"
                  className="ink-bar-btn ink-touch-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              </div>
            ),
          });
        }

        if (showAnnotationGroup || peekingTools) {
          const annotationToolDefs = [
            { id: 'select-text' as const, label: 'Select', icon: MousePointer2, tip: 'Select PDF text' },
            {
              id: 'highlight-text' as const,
              label: 'Highlight',
              icon: Highlighter,
              tip: 'Drag across text to highlight',
            },
            {
              id: 'underline-text' as const,
              label: 'Underline',
              icon: Underline,
              tip: 'Drag across text to underline',
            },
            {
              id: 'strikethrough-text' as const,
              label: 'Strike',
              icon: Strikethrough,
              tip: 'Drag across text to strike through',
            },
            {
              id: 'freehand-highlighter' as const,
              label: 'Free HL',
              icon: Highlighter,
              tip: 'Freehand highlighter (works on scanned pages too)',
            },
            { id: 'pen' as const, label: 'Pen', icon: Pen, tip: 'Freehand pen' },
            { id: 'shape' as const, label: 'Shape', icon: Square, tip: 'Draw shape on PDF' },
            { id: 'lasso' as const, label: 'Lasso', icon: Lasso, tip: 'Lasso select & move marks' },
            { id: 'eraser' as const, label: 'Eraser', icon: Eraser, tip: 'Erase PDF annotations' },
            { id: 'sticky-note' as const, label: 'Note', icon: StickyNote, tip: 'Drop a sticky note' },
            { id: 'comment' as const, label: 'Comment', icon: MessageSquare, tip: 'Add a comment' },
          ];

          pdfBarItems.push({
            id: 'annotations',
            label: 'Annotations',
            priority: 2,
            canOverflow: true,
            hasLabel: true,
            dividerBefore: true,
            render: ({ compact, inMenu }) => (
              <div className={`flex shrink-0 items-center gap-1 ${inMenu ? 'flex-wrap' : ''}`}>
                {annotationToolDefs.map((tool) => {
                  const Icon = tool.icon;
                  const active = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      disabled={isReadOnly && tool.id !== 'select-text'}
                      onClick={() => handleSelectTool(tool.id)}
                      title={tool.tip}
                      aria-label={tool.label}
                      className={`ink-bar-btn rounded-md border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                        active
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F] shadow-xs'
                          : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {(!compact || inMenu) && <span>{tool.label}</span>}
                    </button>
                  );
                })}

                {activeTool === 'shape' && (
                  <div className="flex shrink-0 items-center gap-0.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-0.5">
                    {(
                      [
                        { id: 'rectangle', icon: Square, label: 'Rectangle' },
                        { id: 'ellipse', icon: Circle, label: 'Ellipse' },
                        { id: 'line', icon: Minus, label: 'Line' },
                        { id: 'arrow', icon: ArrowRight, label: 'Arrow' },
                      ] as const
                    ).map((sk) => {
                      const Icon = sk.icon;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          onClick={() => setActiveShapeKind(sk.id)}
                          title={sk.label}
                          aria-label={sk.label}
                          className={`ink-bar-btn rounded p-1 ${
                            activeShapeKind === sk.id
                              ? 'bg-[var(--ink-accent)] text-white'
                              : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ),
          });

          pdfBarItems.push({
            id: 'annotation-style',
            label: 'Ink colour & width',
            priority: 1,
            canOverflow: true,
            dividerBefore: true,
            render: ({ inMenu }) => (
              <div className={`flex shrink-0 items-center gap-1 ${inMenu ? 'flex-wrap py-1' : 'pl-0.5'}`}>
                {PDF_TOOL_COLOURS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setToolColour(c)}
                    title={`Colour ${c}`}
                    aria-label={`Select colour ${c}`}
                    style={{ backgroundColor: c }}
                    className={`h-4 w-4 shrink-0 rounded-full border ${
                      toolColour === c
                        ? 'scale-110 border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)]'
                        : 'border-slate-300'
                    }`}
                  />
                ))}
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(parseFloat(e.target.value))}
                  title={`Stroke thickness (${strokeWidth} pt)`}
                  aria-label="PDF annotation stroke thickness"
                  className="ml-1 w-14 shrink-0 accent-[var(--ink-accent)]"
                />
              </div>
            ),
          });
        }

        const pdfRightCluster = (
          <div className="flex shrink-0 items-center gap-1">
            {selectedAnnotationIds.length > 0 && !isReadOnly && (
              <button
                type="button"
                onClick={() => {
                  const set = new Set(selectedAnnotationIds);
                  handleDeleteAnnotations(
                    annotations.filter((a) => set.has(a.id)),
                    'Delete selected',
                  );
                }}
                title="Delete selected marks"
                className="ink-bar-btn rounded border border-[var(--ink-danger)]/50 px-2 py-1 text-[11px] font-medium text-[var(--ink-danger)] hover:bg-red-500/10"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete ({selectedAnnotationIds.length})</span>
              </button>
            )}
            <button
              type="button"
              disabled={isReadOnly || !canUndo}
              onClick={handlePdfUndo}
              title="Undo PDF annotation (Ctrl+Z)"
              aria-label="Undo PDF annotation"
              className="ink-bar-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)] disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={isReadOnly || !canRedo}
              onClick={handlePdfRedo}
              title="Redo PDF annotation (Ctrl+Y)"
              aria-label="Redo PDF annotation"
              className="ink-bar-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)] disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen((o) => !o);
                window.setTimeout(() => searchInputRef.current?.focus(), 20);
              }}
              title="Search inside PDF (Ctrl+F)"
              aria-label="Find in PDF"
              aria-pressed={searchOpen}
              className={`ink-bar-btn rounded border px-2 py-1 text-[11px] font-medium ${
                searchOpen
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Find</span>
            </button>
            <button
              type="button"
              onClick={() => setCommentsOpen((o) => !o)}
              title="Toggle sticky notes and comments list"
              aria-pressed={commentsOpen}
              className={`ink-bar-btn rounded border px-2 py-1 text-[11px] font-medium ${
                commentsOpen
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Notes ({commentsAndNotes.length})</span>
            </button>
            {onToggleToolsCollapsed && (
              <button
                type="button"
                onClick={onToggleToolsCollapsed}
                title={toolsCollapsed ? 'Show reference tools (Alt+R)' : 'Hide reference tools (Alt+R)'}
                aria-label={toolsCollapsed ? 'Show reference tools' : 'Hide reference tools'}
                className="ink-bar-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
              >
                {toolsCollapsed ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
            )}
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportAnnotatedPdf()}
              title="Export a new annotated PDF copy with pdf-lib"
              className="ink-bar-btn rounded-md bg-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exporting ? 'Exporting…' : 'Export PDF'}</span>
            </button>
          </div>
        );

        return (
          <OverflowBar
            barId="reference-pdf-bar"
            ariaLabel="PDF viewer tools"
            items={pdfBarItems}
            rightCluster={pdfRightCluster}
            moreButtonClassName="ink-bar-btn rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
            showMoreLabel={true}
            gapPx={4}
            measureKey={`${showPageGroup}-${showAnnotationGroup}-${peekingTools}-${activeTool}-${thumbnailsOpen}-${selectedAnnotationIds.length}-${commentsAndNotes.length}-${exporting}-${numPages}-${currentPage}-${viewerRotation}`}
            className={
              toolsCollapsed && peekingTools
                ? 'absolute inset-x-0 top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1.5 text-xs shadow-lg sm:px-3'
                : 'shrink-0 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1.5 text-xs sm:px-3'
            }
          />
        );
      })()}

      {/* Search bar (Ctrl+F) */}
      {searchOpen && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-4 py-1.5 text-xs">
          <Search className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                goToMatchOffset(e.shiftKey ? -1 : 1);
              }
              if (e.key === 'Escape') {
                setSearchOpen(false);
              }
            }}
            placeholder="Search text in this PDF…"
            className="w-60 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
          />
          <span className="text-[11px] text-[var(--ink-text-muted)] tabular-nums">
            {searching
              ? `Searching… (${searchMatches.length} pages matched)`
              : searchQuery.trim()
                ? searchMatches.length > 0
                  ? `Page ${searchMatches[activeMatchIdx]?.pageNumber} (${activeMatchIdx + 1}/${searchMatches.length} pages, ${totalSearchHits} hits)`
                  : 'No matches found'
                : 'Type to search'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={searchMatches.length === 0}
              onClick={() => goToMatchOffset(-1)}
              aria-label="Previous search match"
              className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] p-1 disabled:opacity-40"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={searchMatches.length === 0}
              onClick={() => goToMatchOffset(1)}
              aria-label="Next search match"
              className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] p-1 disabled:opacity-40"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery('');
            }}
            aria-label="Close PDF search"
            className="ml-auto rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Scanned PDF notice (non-blocking; keeps Freehand Highlighter available) */}
      {currentPageScanned && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              Page {currentPage} appears to be a scanned image (no selectable text). Use the{' '}
              <strong>Freehand highlighter</strong>, <strong>Pen</strong>, shapes, or notes to mark it up.
            </span>
          </div>
          {activeTool !== 'freehand-highlighter' && !isReadOnly && (
            <button
              type="button"
              onClick={() => handleSelectTool('freehand-highlighter')}
              className="shrink-0 rounded border border-amber-400 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              Switch to Freehand highlighter
            </button>
          )}
        </div>
      )}

      {/* Export status / Protected PDF explanation */}
      {exportMessage && (
        <div
          role={exportMessage.kind === 'error' ? 'alert' : 'status'}
          className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-xs ${
            exportMessage.kind === 'error'
              ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {exportMessage.kind === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{exportMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportMessage(null)}
            aria-label="Dismiss export notification"
            className="rounded p-0.5 hover:bg-black/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Content: Thumbnails + Virtualized Continuous PDF Pages + Comments Panel */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Thumbnails Rail */}
        {thumbnailsOpen && (
          <aside
            aria-label="PDF page thumbnails"
            className="flex w-36 shrink-0 flex-col gap-2 overflow-y-auto border-r border-[var(--ink-border)] bg-[var(--ink-surface)] p-2"
          >
            {allThumbnailPages.map((p) => (
              <PdfThumbnailTile
                key={p}
                pdfDoc={pdfDoc}
                pageNumber={p}
                isActive={p === currentPage}
                viewerRotation={viewerRotation}
                pageRotationOverride={pageRotations[p] ?? 0}
                annotationCount={annotationsByPage.get(p)?.length ?? 0}
                onJumpToPage={jumpToPage}
                onOpenContextMenu={handleOpenThumbnailContextMenu}
              />
            ))}
          </aside>
        )}

        {/* Scrollable PDF Canvas */}
        <div
          ref={scrollContainerRef}
          className="relative min-h-0 flex-1 overflow-auto bg-[var(--ink-desk)] p-4"
        >
          <div className="flex flex-col items-center gap-4">
            {pageNumbers.map((p) => {
              const isNear =
                pageLayout === 'single' ||
                (p >= Math.max(1, visibleRange.start - 2) &&
                  p <= Math.min(numPages, visibleRange.end + 2));
              return (
                <PdfPageSlot
                  key={p}
                  pdfDocumentId={pdfRecord?.id ?? assetId}
                  pdfDoc={pdfDoc}
                  pageNumber={p}
                  fallbackSize={baseSizes[p] ?? defaultPageSize}
                  zoom={zoom}
                  viewerRotation={viewerRotation}
                  pageRotationOverride={pageRotations[p] ?? 0}
                  isNearViewport={isNear}
                  activeTool={activeTool}
                  activeShapeKind={activeShapeKind}
                  toolColour={toolColour}
                  strokeWidth={strokeWidth}
                  annotations={annotationsByPage.get(p) ?? []}
                  selectedAnnotationIds={selectedAnnotationIds}
                  searchQuery={searchQuery}
                  activeSearchMatchPage={searchMatches[activeMatchIdx]?.pageNumber ?? null}
                  isReadOnly={isReadOnly}
                  onMeasurePage={handleMeasurePage}
                  onTextDetected={handleTextDetected}
                  onAddAnnotation={handleAddAnnotation}
                  onDeleteAnnotations={handleDeleteAnnotations}
                  onUpdateAnnotations={handleUpdateAnnotations}
                  onSelectAnnotationIds={setSelectedAnnotationIds}
                  onOpenComment={(ann) => {
                    setActiveCommentId(ann.id);
                    setCommentsOpen(true);
                  }}
                  onOpenPageContextMenu={handleOpenPageContextMenu}
                  registerPageElement={registerPageElement}
                  writingFeel={writingFeel}
                  performanceMode={performanceMode}
                />
              );
            })}
          </div>

          {/* Subtle active-tool badge when annotation tools are hidden in Focus View */}
          {(toolsCollapsed || !visibleGroups.annotationTools) && (
            <button
              type="button"
              onClick={() => onToggleToolsCollapsed?.()}
              title="Active PDF tool — click or press Alt+R to show tools"
              className="sticky bottom-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface)]/90 px-2.5 py-1 text-[11px] font-medium text-[var(--ink-text)] shadow-sm backdrop-blur-xs hover:border-[var(--ink-accent)]"
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-black/20"
                style={{ backgroundColor: toolColour }}
              />
              <span>{PDF_TOOL_LABELS[activeTool]}</span>
            </button>
          )}

          {/* Auto-fading Page X / Y pill while page bar is hidden */}
          {pageHudVisible && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none sticky bottom-3 float-right mr-3 z-20 rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface)]/92 px-3 py-1 text-[11px] font-semibold tabular-nums text-[var(--ink-text)] shadow-sm"
            >
              Page {currentPage} / {numPages}
            </div>
          )}

          {/* Inline Go to Page / Custom Zoom prompt (promptless replacement for window.prompt) */}
          {inlinePrompt && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={inlinePrompt.kind === 'goto-page' ? 'Go to page' : 'Custom zoom percentage'}
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = parseFloat(inlinePrompt.value);
                  if (!Number.isNaN(num)) {
                    if (inlinePrompt.kind === 'goto-page') {
                      jumpToPage(num);
                    } else {
                      applyZoom(num / 100);
                    }
                  }
                  setInlinePrompt(null);
                }}
                className="w-72 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-4 text-xs shadow-xl"
              >
                <p className="mb-2 font-semibold text-[var(--ink-text)]">
                  {inlinePrompt.kind === 'goto-page'
                    ? `Go to page (1–${numPages})`
                    : 'Custom zoom (%)'}
                </p>
                <input
                  type="number"
                  autoFocus
                  min={inlinePrompt.kind === 'goto-page' ? 1 : 25}
                  max={inlinePrompt.kind === 'goto-page' ? numPages : 400}
                  value={inlinePrompt.value}
                  onChange={(e) =>
                    setInlinePrompt({ ...inlinePrompt, value: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setInlinePrompt(null);
                  }}
                  className="mb-3 w-full rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2.5 py-1.5 text-sm focus:border-[var(--ink-accent)] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setInlinePrompt(null)}
                    className="rounded-md border border-[var(--ink-border)] px-3 py-1 font-medium hover:border-[var(--ink-accent)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-[var(--ink-accent)] px-3 py-1 font-semibold text-white"
                  >
                    Apply
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Sticky Notes & Comments Drawer */}
        {commentsOpen && (
          <aside
            aria-label="PDF sticky notes and comments"
            className="flex w-72 shrink-0 flex-col border-l border-[var(--ink-border)] bg-[var(--ink-surface)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-3 py-2.5">
              <span className="text-xs font-semibold">Notes & Comments ({commentsAndNotes.length})</span>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                aria-label="Close comments panel"
                className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs">
              {commentsAndNotes.length === 0 ? (
                <p className="py-6 text-center text-[var(--ink-text-muted)]">
                  Select text and choose <strong>Comment</strong>, or use the{' '}
                  <strong>Note</strong> / <strong>Comment</strong> tool to drop pins on any page.
                </p>
              ) : (
                commentsAndNotes.map((item) => {
                  const isActive = item.id === activeCommentId;
                  const quote = item.payload.quote ? String(item.payload.quote) : '';
                  const text = String(item.payload.text ?? '');
                  const replies = (item.payload.replies as PdfCommentReply[] | undefined) ?? [];
                  const resolved = Boolean(item.payload.resolved);

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setActiveCommentId(item.id);
                        jumpToPage(item.pageNumber);
                      }}
                      className={`cursor-pointer rounded-xl border p-2.5 transition-colors ${
                        isActive
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/5'
                          : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/60 hover:border-[var(--ink-accent)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: item.colour }}
                          />
                          {item.kind === 'sticky-note' ? 'Sticky note' : 'Comment'} • p.{item.pageNumber}
                          {resolved && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800">
                              Resolved
                            </span>
                          )}
                        </span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAnnotations([item], 'Delete comment');
                              if (isActive) setActiveCommentId(null);
                            }}
                            aria-label="Delete comment"
                            className="rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-danger)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      {quote && (
                        <blockquote className="mt-1.5 border-l-2 border-[var(--ink-accent)] pl-2 text-[11px] italic text-[var(--ink-text-muted)] line-clamp-2">
                          “{quote}”
                        </blockquote>
                      )}

                      {isActive && !isReadOnly ? (
                        <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                          <textarea
                            rows={2}
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            placeholder="Write your note or comment…"
                            className="w-full resize-none rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
                          />
                          <div className="flex items-center justify-between gap-1.5">
                            {item.kind === 'comment' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateAnnotations(
                                    [item],
                                    [
                                      {
                                        ...item,
                                        payload: { ...item.payload, resolved: !resolved },
                                        updatedAt: Date.now(),
                                      },
                                    ],
                                    resolved ? 'Reopen comment' : 'Resolve comment',
                                  )
                                }
                                className="rounded border border-[var(--ink-border)] px-2 py-1 text-[11px] hover:border-[var(--ink-accent)]"
                              >
                                {resolved ? 'Reopen' : 'Resolve'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAnnotations(
                                  [item],
                                  [
                                    {
                                      ...item,
                                      payload: { ...item.payload, text: commentDraft.trim() },
                                      updatedAt: Date.now(),
                                    },
                                  ],
                                  'Update comment',
                                )
                              }
                              className="ml-auto rounded bg-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              Save
                            </button>
                          </div>

                          {item.kind === 'comment' && (
                            <div className="space-y-1.5 border-t border-[var(--ink-border)] pt-2">
                              {replies.map((rep) => (
                                <div
                                  key={rep.id}
                                  className="rounded bg-[var(--ink-surface)] px-2 py-1 text-[11px]"
                                >
                                  {rep.text}
                                </div>
                              ))}
                              <div className="flex gap-1">
                                <input
                                  type="text"
                                  value={replyDraft}
                                  onChange={(e) => setReplyDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && replyDraft.trim()) {
                                      e.preventDefault();
                                      const nextReplies: PdfCommentReply[] = [
                                        ...replies,
                                        {
                                          id: crypto.randomUUID(),
                                          text: replyDraft.trim(),
                                          createdAt: Date.now(),
                                        },
                                      ];
                                      handleUpdateAnnotations(
                                        [item],
                                        [
                                          {
                                            ...item,
                                            payload: { ...item.payload, replies: nextReplies },
                                            updatedAt: Date.now(),
                                          },
                                        ],
                                        'Add comment reply',
                                      );
                                      setReplyDraft('');
                                    }
                                  }}
                                  placeholder="Reply…"
                                  className="min-w-0 flex-1 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px]"
                                />
                                <button
                                  type="button"
                                  disabled={!replyDraft.trim()}
                                  onClick={() => {
                                    if (!replyDraft.trim()) return;
                                    const nextReplies: PdfCommentReply[] = [
                                      ...replies,
                                      {
                                        id: crypto.randomUUID(),
                                        text: replyDraft.trim(),
                                        createdAt: Date.now(),
                                      },
                                    ];
                                    handleUpdateAnnotations(
                                      [item],
                                      [
                                        {
                                          ...item,
                                          payload: { ...item.payload, replies: nextReplies },
                                          updatedAt: Date.now(),
                                        },
                                      ],
                                      'Add comment reply',
                                    );
                                    setReplyDraft('');
                                  }}
                                  className="rounded border border-[var(--ink-border)] px-2 py-1 text-[11px] font-medium disabled:opacity-40"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="mt-1.5 text-[11px] text-[var(--ink-text)]">
                          {text || <span className="italic text-[var(--ink-text-muted)]">Click to add note…</span>}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
