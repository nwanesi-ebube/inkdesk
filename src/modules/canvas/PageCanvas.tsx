import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_WRITING_FEEL,
  MAX_ZOOM,
  MIN_ZOOM,
  UNITS_PER_CM,
  UNITS_PER_MM,
} from '../../constants/app';
import type {
  ActiveCanvasTool,
  AttachmentElement,
  BookmarkElement,
  CompassState,
  ConnectorEndpointAnchor,
  CustomPenSettings,
  EquationElement,
  EraserMode,
  EraserTarget,
  FingerAction,
  ImageElement,
  MediaElement,
  Page,
  PageBreakElement,
  PageElement,
  PageViewportState,
  PenToolKind,
  Point2D,
  PressureFeel,
  PrintoutElement,
  ProtractorState,
  RulerState,
  SelectionMode,
  ShapeElement,
  ShapeKind,
  StrokeElement,
  StrokeInputType,
  StrokePoint,
  TextElement,
  WritingFeelConfig,
} from '../../types/inkdesk';
import { applyEraserSegment } from '../ink/eraserEngine';
import { inkDiagnostics } from '../ink/inkDiagnostics';
import {
  appendStrokeToCanvas,
  buildStrokeElement,
  clampCanvasSize,
  drawBufferIncrementalSegment,
  getPageDimensions,
  isDarkColour,
  isIncrementalSegmentTool,
  normalizePaperColour,
  parseColourToRgb,
  renderPageElementsVisible,
  renderSingleStroke,
  warmInkResources,
  type VisiblePageBounds,
} from '../ink/inkRenderer';
import {
  isBlackSpotFinderArmed,
  runBlackSpotInspection,
} from './blackSpotFinder';
import {
  isLayerHiddenByInspector,
  recordCanvasSelfCheckEvent,
  setLayerAlphaSetting,
  subscribeLayerInspector,
} from './layerInspector';
import { PaperBackground } from './PaperBackground';
import { OneEuroFilter2D, applyPressureFeelCurve } from '../ink/oneEuroFilter';
import { StrokePointBuffer } from '../ink/strokeBuffer';
import {
  getCurrentPressureDiameterPx,
  getLighterGlowColour,
  getTrailCometMaxCount,
  getTrailDotMaxCount,
  getTrailFadeDurationMs,
  getTrailHairlineLengthPx,
  getTrailPredictionLimits,
  getTrailStyleEligibility,
  isVisualOnlyTrailStyle,
  resolveEffectiveTrailMode,
  resolveTrailColour,
  resolveTrailConfig,
  type GlowTrailPoint,
} from '../ink/trailPolicy';
import {
  type AlignmentGuideLine,
  type BoundingBox,
  computeAlignmentGuides,
  expandSelectionWithGroups,
  getElementsBounds,
  hitTestElement,
  moveElementsByDelta,
  rotateElementsAroundCenter,
  scaleElementsFromBounds,
  selectByLasso,
  selectByRect,
  snapValueToGrid,
} from '../shapes/selectionEngine';
import {
  buildShapeElement,
  findNearestShapePort,
  getShapePorts,
  renderShapeElement,
} from '../shapes/shapeEngine';
import { recognizeStrokeAsShape } from '../shapes/shapeRecognition';
import { AttachmentItem } from '../insert/AttachmentItem';
import { BookmarkItem, PageBreakItem } from '../insert/BookmarkPageBreakItem';
import { ImageItem } from '../insert/ImageItem';
import { MediaItem } from '../insert/MediaItem';
import { PrintoutItem } from '../insert/PrintoutItem';
import { EquationItem } from '../text/EquationItem';
import { type ActiveTextBoxHandle, TextBoxItem } from '../text/TextBoxItem';
import { InstrumentsOverlay, snapPointToRuler } from './InstrumentsOverlay';
import {
  KEYBOARD_CONTEXT_MENU_EVENT,
  isNativeEditableContextTarget,
  isSecondaryOrBarrelPointerDown,
  useContextMenu,
  type ContextMenuInputSource,
  type ContextMenuRequest,
} from '../contextMenu';

export interface PageCanvasContextRequest {
  clientX: number;
  clientY: number;
  pagePoint: Point2D;
  source: ContextMenuInputSource;
  target:
    | { kind: 'empty' }
    | { kind: 'selection'; elements: PageElement[] }
    | { kind: 'instrument'; instrument: 'ruler' | 'protractor' | 'compass' };
}

export interface PageCanvasFitMetrics {
  fitPageZoom: number;
  fitWidthZoom: number;
  fitContentZoom: number;
}

interface PageCanvasProps {
  page: Page;
  elements: PageElement[];
  activeTool: ActiveCanvasTool;
  penStyle: Exclude<PenToolKind, 'highlighter'>;
  penColour: string;
  penWidth: number;
  penOpacity: number;
  penPressureSensitivity: number;
  penSmoothing: number;
  highlighterColour: string;
  highlighterWidth: number;
  highlighterOpacity: number;
  eraserMode: EraserMode;
  eraserSize: number;
  eraserTarget: EraserTarget;
  selectionMode: SelectionMode;
  selectedIds: string[];
  activeShapeKind: ShapeKind;
  shapeStrokeColour: string;
  shapeFillColour: string;
  shapeStrokeWidth: number;
  shapeOpacity: number;
  snapToGrid: boolean;
  alignmentGuides: boolean;
  shapeRecognition: boolean;
  ruler: RulerState;
  protractor: ProtractorState;
  compass: CompassState;
  fingerAction: FingerAction;
  penOnlyMode: boolean;
  pressureFeel?: PressureFeel;
  performanceMode?: boolean;
  writingFeel?: WritingFeelConfig;
  calligraphyNibAngleDeg?: number;
  customPen?: CustomPenSettings;
  viewport: PageViewportState;
  isReadOnly: boolean;
  onSelectIds: (ids: string[]) => void;
  onRulerChange: (next: RulerState) => void;
  onProtractorChange: (next: ProtractorState) => void;
  onCompassChange: (next: CompassState) => void;
  onCommitStroke: (stroke: StrokeElement) => void;
  onCommitShape: (shape: ShapeElement) => void;
  onCommitElements: (added: PageElement[], label: string) => void;
  onCommitRecognizedShape: (rawStroke: StrokeElement, shape: ShapeElement) => void;
  onUpdateElements: (removed: PageElement[], added: PageElement[], label: string) => void;
  onCommitErase: (removed: PageElement[], added: StrokeElement[]) => void;
  onViewportChange: (pageId: string, viewport: Partial<PageViewportState>) => void;
  onFitMetricsChange?: (metrics: PageCanvasFitMetrics) => void;
  fitContentSignal?: number;
  autoFitInitial?: boolean;
  editingTextId: string | null;
  findQuery?: string;
  jumpToYSignal?: { y: number; key: number } | null;
  onStartTextEdit: (id: string | null) => void;
  onCreateTextBoxAt: (pt: Point2D) => void;
  onCommitTextContent: (
    elementId: string,
    nextJson: Record<string, unknown>,
    nextPlainText: string,
    label?: string,
  ) => void;
  onEditEquation: (el: EquationElement) => void;
  onDeleteObjectElement: (el: PageElement) => void;
  onRegisterTextHandle: (id: string, handle: ActiveTextBoxHandle | null) => void;
  onEditorSelectionChange: (id: string) => void;
  onRequestUndo: () => void;
  onRequestRedo: () => void;
  onCropImage: (el: ImageElement) => void;
  onOpenImageInViewer?: (el: ImageElement) => void;
  onPreviewAttachment: (el: AttachmentElement) => void;
  onInsertPdfAsPrintouts: (el: AttachmentElement) => void;
  onDropFiles: (files: FileList | File[], atPt?: Point2D) => void;
  onPenActivityChange?: (penDown: boolean) => void;
  onResolveContextMenu?: (request: PageCanvasContextRequest) => ContextMenuRequest | null;
  layoutKey?: string;
  theme?: string;
  repairSignal?: number;
  canvasRemountKey?: number;
  onSafeDrawingMode?: (reason: string) => void;
  pointerColour?: string;
  pointerSize?: number;
}

interface VisibleRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type TransformKind = 'move' | 'rotate' | ResizeHandle;

const GRID_SNAP_UNITS = Math.round(5 * UNITS_PER_MM * 100) / 100;
const LASER_TRAIL_MS = 850;
const MAX_CANVAS_DIM_PX = 8192;

interface DelegatedInkPresenter {
  updateInkTrailStartPoint(
    event: PointerEvent,
    style: { color: string; diameter: number },
  ): void;
}

interface NavigatorWithInk extends Navigator {
  ink?: {
    requestPresenter(options: {
      presentationArea: HTMLElement | null;
    }): Promise<DelegatedInkPresenter>;
  };
}

interface DirtyRectPx {
  x: number;
  y: number;
  w: number;
  h: number;
}

function unionDirtyRect(a: DirtyRectPx | null, b: DirtyRectPx | null): DirtyRectPx | null {
  if (!a) return b;
  if (!b) return a;
  const x1 = Math.min(a.x, b.x);
  const y1 = Math.min(a.y, b.y);
  const x2 = Math.max(a.x + a.w, b.x + b.w);
  const y2 = Math.max(a.y + a.h, b.y + b.h);
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

function smoothingLevelToAmount(level: WritingFeelConfig['smoothing'], fallback: number): number {
  switch (level) {
    case 'off':
      return 0;
    case 'light':
      return 0.25;
    case 'medium':
      return 0.55;
    case 'strong':
      return 0.82;
    default:
      return fallback;
  }
}

export const PageCanvas: React.FC<PageCanvasProps> = ({
  page,
  elements,
  activeTool,
  penStyle,
  penColour,
  penWidth,
  penOpacity,
  penPressureSensitivity,
  penSmoothing,
  highlighterColour,
  highlighterWidth,
  highlighterOpacity,
  eraserMode,
  eraserSize,
  eraserTarget,
  selectionMode,
  selectedIds,
  activeShapeKind,
  shapeStrokeColour,
  shapeFillColour,
  shapeStrokeWidth,
  shapeOpacity,
  snapToGrid,
  alignmentGuides,
  shapeRecognition,
  ruler,
  protractor,
  compass,
  fingerAction,
  penOnlyMode,
  pressureFeel = 'medium',
  performanceMode = false,
  writingFeel = DEFAULT_WRITING_FEEL,
  calligraphyNibAngleDeg = 45,
  customPen,
  viewport,
  isReadOnly,
  onSelectIds,
  onRulerChange,
  onProtractorChange,
  onCompassChange,
  onCommitStroke,
  onCommitShape,
  onCommitElements,
  onCommitRecognizedShape,
  onUpdateElements,
  onCommitErase,
  onViewportChange,
  onFitMetricsChange,
  fitContentSignal = 0,
  autoFitInitial = false,
  editingTextId,
  findQuery,
  jumpToYSignal,
  onStartTextEdit,
  onCreateTextBoxAt,
  onCommitTextContent,
  onEditEquation,
  onDeleteObjectElement,
  onRegisterTextHandle,
  onEditorSelectionChange,
  onRequestUndo,
  onRequestRedo,
  onCropImage,
  onOpenImageInViewer,
  onPreviewAttachment,
  onInsertPdfAsPrintouts,
  onDropFiles,
  onPenActivityChange,
  onResolveContextMenu,
  layoutKey = 'default',
  theme = 'light',
  repairSignal = 0,
  canvasRemountKey = 0,
  onSafeDrawingMode,
  pointerColour = '#EF4444',
  pointerSize = 1,
}) => {
  const pointerColourRef = useRef(pointerColour);
  pointerColourRef.current = pointerColour;
  const pointerSizeRef = useRef(pointerSize);
  pointerSizeRef.current = pointerSize;
  const { openMenu, registerArea } = useContextMenu();
  const [fileDragOver, setFileDragOver] = useState(false);
  const [inspectorVersion, setInspectorVersion] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pageWrapperRef = useRef<HTMLDivElement | null>(null);
  const highlighterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const eraserCursorRef = useRef<HTMLDivElement | null>(null);
  const rulerReadoutRef = useRef<HTMLDivElement | null>(null);

  const dims = useMemo(() => getPageDimensions(page, elements), [page, elements]);
  const zoom = viewport.zoom || 1;
  const displayWidth = Math.round(dims.width * zoom);
  const displayHeight = Math.round(dims.height * zoom);
  const validatedPaperColour = useMemo(
    () => normalizePaperColour(page.paper?.colour),
    [page.paper?.colour],
  );
  const darkPaper = useMemo(
    () => isDarkColour(validatedPaperColour),
    [validatedPaperColour],
  );
  const effectiveMarkerStyle =
    writingFeel.penTipMarker ??
    (writingFeel.cursorStyle === 'crosshair'
      ? 'crosshair'
      : writingFeel.cursorStyle === 'system'
        ? 'system'
        : 'dot-in-ring');
  const usesCanvasMarker =
    effectiveMarkerStyle !== 'system' &&
    effectiveMarkerStyle !== 'none' &&
    effectiveMarkerStyle !== 'crosshair';
  const delegatedInkDisabledBySelfCheckRef = useRef(false);

  // Subscribe to Layer Inspector visibility toggles
  useEffect(() => {
    return subscribeLayerInspector(() => setInspectorVersion((v) => v + 1));
  }, []);

  // Apply Layer Inspector visibility overrides to writing-area layers
  useEffect(() => {
    const wrapper = pageWrapperRef.current;
    if (!wrapper) return;
    const layerIds = [
      'paper',
      'objects',
      'highlighter',
      'static',
      'live',
      'selection-svg',
      'instruments',
    ];
    for (const id of layerIds) {
      const nodes = wrapper.querySelectorAll<HTMLElement>(`[data-ink-layer="${id}"]`);
      const hidden = isLayerHiddenByInspector(id);
      nodes.forEach((node) => {
        node.style.visibility = hidden ? 'hidden' : 'visible';
      });
    }
  }, [inspectorVersion, page.id, elements.length, canvasRemountKey]);

  // Visible sub-rectangle state (kept in ref for zero-lag canvas redraws)
  const visRectRef = useRef<VisibleRect>({ left: 0, top: 0, width: 800, height: 600 });

  // Active gesture refs (no React re-render on pointermove)
  const gestureModeRef = useRef<
    | 'none'
    | 'draw'
    | 'erase'
    | 'pan'
    | 'pinch'
    | 'select'
    | 'transform'
    | 'shape'
    | 'pointer'
    | 'line-pointer'
    | 'laser'
  >('none');
  const activePointerIdRef = useRef<number | null>(null);
  const activeInputTypeRef = useRef<StrokeInputType>('mouse');
  const activeStrokeToolRef = useRef<PenToolKind>('ballpoint');
  const activeStrokeBufferRef = useRef<StrokePointBuffer>(new StrokePointBuffer(4096));
  const oneEuroFilterRef = useRef<OneEuroFilter2D>(new OneEuroFilter2D());
  const predictedPointsRef = useRef<Point2D[]>([]);
  const lastDrawnBufferIdxRef = useRef<number>(0);
  const lastDrawHadIncrementalBaseRef = useRef<boolean>(false);
  const sawRawUpdateForStrokeRef = useRef<boolean>(false);
  const liveCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const cachedWrapperRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const cachedScrollerRectRef = useRef<{ left: number; top: number; right: number; bottom: number } | null>(null);
  const isPenDownSurfaceRef = useRef<boolean>(false);
  const lastElementsSnapshotRef = useRef<PageElement[]>(elements);
  const pendingAppendedStrokeIdsRef = useRef<Set<string>>(new Set());
  const lastRenderedPageIdRef = useRef<string>(page.id);
  const lastRenderedZoomRef = useRef<number>(zoom);
  const lastRenderedPerfModeRef = useRef<boolean>(performanceMode);
  const lastPointerEventTimeRef = useRef<number>(0);
  const lastTrustedDrawEventRef = useRef<PointerEvent | null>(null);
  const latestRawPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastLiveDirtyRectRef = useRef<DirtyRectPx | null>(null);
  const hoverPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastHoverPointerTypeRef = useRef<StrokeInputType>('mouse');
  const [activePointerKind, setActivePointerKind] = useState<StrokeInputType>('mouse');
  const delegatedInkPresenterRef = useRef<DelegatedInkPresenter | null>(null);
  const delegatedInkInitAttemptedRef = useRef<boolean>(false);
  const glowTrailRef = useRef<GlowTrailPoint[]>([]);
  const glowFadeRafRef = useRef<number | null>(null);
  const lastSamplePressureRef = useRef<number>(0.5);
  const writingFeelRef = useRef<WritingFeelConfig>(writingFeel);
  writingFeelRef.current = writingFeel;
  const effectivePerfMode = performanceMode || writingFeel.performanceMode;
  const effectiveTrailMode = resolveEffectiveTrailMode(writingFeel);
  const lastErasePtRef = useRef<Point2D | null>(null);
  const workingElementsRef = useRef<PageElement[]>(elements);
  const baselineElementsRef = useRef<PageElement[]>(elements);
  const eraseDirtyRef = useRef(false);

  // Ruler snap state per stroke
  const rulerEdgeLockRef = useRef<'top' | 'bottom' | null>(null);
  const rulerStartCmRef = useRef<number | null>(null);
  const rulerStartPtRef = useRef<Point2D | null>(null);

  // Hold-still shape recognition state
  const stillTimerRef = useRef<number | null>(null);
  const stillAnchorRef = useRef<Point2D | null>(null);
  const recognizedShapeRef = useRef<ShapeElement | null>(null);

  // Marquee / Lasso selection state
  const selectPointsRef = useRef<Point2D[]>([]);
  const selectModeRef = useRef<SelectionMode>('lasso');
  const selectShiftRef = useRef(false);

  // Transform state (move, resize, rotate)
  const transformStateRef = useRef<{
    kind: TransformKind;
    startPt: Point2D;
    originBounds: BoundingBox;
    targetOriginals: PageElement[];
    targetIdsSet: Set<string>;
    startAngleRad: number;
    dirty: boolean;
  } | null>(null);
  const [liveGuides, setLiveGuides] = useState<AlignmentGuideLine[]>([]);
  const [liveSelBounds, setLiveSelBounds] = useState<BoundingBox | null>(null);

  // Shape drawing state
  const shapeDraftRef = useRef<{
    kind: ShapeKind;
    start: Point2D;
    end: Point2D;
    startAnchor: ConnectorEndpointAnchor | null;
    endAnchor: ConnectorEndpointAnchor | null;
    hoveredPortPoint: Point2D | null;
  } | null>(null);
  const freeformPointsRef = useRef<Point2D[]>([]);
  const freeformHoverPtRef = useRef<Point2D | null>(null);

  // Pointer & Laser transient overlay state
  const pointerSpotRef = useRef<Point2D | null>(null);
  const linePointerRef = useRef<{ start: Point2D; end: Point2D } | null>(null);
  const laserTrailRef = useRef<{ x: number; y: number; time: number }[]>([]);
  const laserRafRef = useRef<number | null>(null);

  // Panning / Spacebar state
  const [spacePressed, setSpacePressed] = useState(false);
  const spacePressedRef = useRef(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  // Two-finger pinch/pan tracking + 500ms touch long-press context menu
  const activeTouchesRef = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());
  const pinchStateRef = useRef<{
    lastDist: number;
    lastMidX: number;
    lastMidY: number;
    currentZoom: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    targetEl: EventTarget | null;
  } | null>(null);

  const staticRafRef = useRef<number | null>(null);
  const liveRafRef = useRef<number | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedElements = useMemo(
    () => elements.filter((e) => selectedSet.has(e.id)),
    [elements, selectedSet],
  );
  const selectionBounds = useMemo(
    () => liveSelBounds ?? getElementsBounds(selectedElements),
    [liveSelBounds, selectedElements],
  );

  // Sync workingElements when not in the middle of erase or transform
  useEffect(() => {
    if (gestureModeRef.current !== 'erase' && gestureModeRef.current !== 'transform') {
      workingElementsRef.current = elements;
      baselineElementsRef.current = elements;
    }
  }, [elements]);

  // Clear freeform in progress when switching tool/shape
  useEffect(() => {
    if (activeTool !== 'shape' || activeShapeKind !== 'freeform') {
      freeformPointsRef.current = [];
      freeformHoverPtRef.current = null;
    }
  }, [activeShapeKind, activeTool]);

  // Spacebar temporary hand-pan tool
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const target = e.target as HTMLElement | null;
        if (
          target?.tagName === 'INPUT' ||
          target?.tagName === 'TEXTAREA' ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        if (!spacePressedRef.current) {
          spacePressedRef.current = true;
          setSpacePressed(true);
        }
      }
      if (e.key === 'Escape' && freeformPointsRef.current.length > 0) {
        freeformPointsRef.current = [];
        freeformHoverPtRef.current = null;
        const live = liveCanvasRef.current;
        if (live) live.getContext('2d')?.clearRect(0, 0, live.width, live.height);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePressedRef.current = false;
        setSpacePressed(false);
      }
    };
    const onBlur = () => {
      spacePressedRef.current = false;
      setSpacePressed(false);
      predictedPointsRef.current = [];
      glowTrailRef.current = [];
      if (glowFadeRafRef.current !== null) {
        cancelAnimationFrame(glowFadeRafRef.current);
        glowFadeRafRef.current = null;
      }
      hoverPointRef.current = null;
      lastLiveDirtyRectRef.current = null;
      const live = liveCanvasRef.current;
      if (live) {
        const lctx = live.getContext('2d', { alpha: true });
        if (lctx) {
          lctx.save();
          lctx.setTransform(1, 0, 0, 1, 0, 0);
          lctx.clearRect(0, 0, live.width, live.height);
          lctx.restore();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Restore scroll position when switching pages
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = viewport.scrollLeft;
    el.scrollTop = viewport.scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id]);

  // Smooth jump to bookmark vertical position
  useEffect(() => {
    if (!jumpToYSignal || !scrollRef.current) return;
    const targetTop = Math.max(0, Math.round(jumpToYSignal.y * zoom - 48));
    scrollRef.current.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [jumpToYSignal, zoom]);

  // Report fitPage, fitWidth, and fitContent zoom metrics to parent
  const updateFitMetrics = useCallback(() => {
    const scroller = scrollRef.current;
    if (!scroller || !onFitMetricsChange) return;
    const availW = Math.max(120, scroller.clientWidth - 48);
    const availH = Math.max(120, scroller.clientHeight - 48);
    const fitWidthZoom = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Math.round((availW / dims.width) * 100) / 100),
    );
    const fitPageZoom = Math.max(
      MIN_ZOOM,
      Math.min(
        MAX_ZOOM,
        Math.round(Math.min(availW / dims.width, availH / dims.height) * 100) / 100,
      ),
    );
    const contentBounds = getElementsBounds(elements);
    const fitContentZoom = contentBounds
      ? Math.max(
          MIN_ZOOM,
          Math.min(
            MAX_ZOOM,
            Math.round(
              Math.min(
                availW / Math.max(60, contentBounds.width + 64),
                availH / Math.max(60, contentBounds.height + 64),
              ) * 100,
            ) / 100,
          ),
        )
      : fitPageZoom;
    onFitMetricsChange?.({ fitPageZoom, fitWidthZoom, fitContentZoom });
    if (autoFitInitial && !autoFittedPagesRef.current.has(page.id)) {
      autoFittedPagesRef.current.add(page.id);
      if (availW < dims.width - 12) {
        onViewportChange(page.id, { zoom: Math.max(0.35, Math.min(1, fitWidthZoom)) });
      } else if (availW >= 1500 && dims.width < availW * 0.65) {
        const ultraZoom = Math.min(
          1.65,
          Math.max(1, Math.round(((availW * 0.72) / dims.width) * 100) / 100),
        );
        if (ultraZoom > 1.05) {
          onViewportChange(page.id, { zoom: ultraZoom });
        }
      }
    }
  }, [autoFitInitial, dims.height, dims.width, elements, onFitMetricsChange, onViewportChange, page.id]);

  // Triggered when user clicks "Fit content" in View menu
  useEffect(() => {
    if (!fitContentSignal) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const availW = Math.max(120, scroller.clientWidth - 48);
    const availH = Math.max(120, scroller.clientHeight - 48);
    const bounds = getElementsBounds(elements);
    if (!bounds) {
      const targetZoom = Math.max(
        MIN_ZOOM,
        Math.min(
          MAX_ZOOM,
          Math.round(Math.min(availW / dims.width, availH / dims.height) * 100) / 100,
        ),
      );
      onViewportChange(page.id, { zoom: targetZoom, scrollLeft: 0, scrollTop: 0 });
      scroller.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
      return;
    }
    const targetZoom = Math.max(
      MIN_ZOOM,
      Math.min(
        MAX_ZOOM,
        Math.round(
          Math.min(
            availW / Math.max(60, bounds.width + 64),
            availH / Math.max(60, bounds.height + 64),
          ) * 100,
        ) / 100,
      ),
    );
    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;
    const targetScrollLeft = Math.max(0, Math.round(centerX * targetZoom - scroller.clientWidth / 2 + 24));
    const targetScrollTop = Math.max(0, Math.round(centerY * targetZoom - scroller.clientHeight / 2 + 24));
    onViewportChange(page.id, {
      zoom: targetZoom,
      scrollLeft: targetScrollLeft,
      scrollTop: targetScrollTop,
    });
    requestAnimationFrame(() => {
      scroller.scrollTo({ left: targetScrollLeft, top: targetScrollTop });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitContentSignal]);

  const refreshCachedRects = useCallback(() => {
    const wrapper = pageWrapperRef.current;
    const scroller = scrollRef.current;
    if (wrapper) {
      const r = wrapper.getBoundingClientRect();
      cachedWrapperRectRef.current = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
    if (scroller) {
      const sr = scroller.getBoundingClientRect();
      cachedScrollerRectRef.current = { left: sr.left, top: sr.top, right: sr.right, bottom: sr.bottom };
    }
  }, []);

  const getEffectiveDpr = useCallback(
    (cssWidth?: number, cssHeight?: number): number => {
      const raw = window.devicePixelRatio || 1;
      if (cssWidth && cssHeight && cssWidth > 0 && cssHeight > 0) {
        return clampCanvasSize(cssWidth, cssHeight, raw).dpr;
      }
      return Math.min(2, Math.max(0.5, raw));
    },
    [],
  );

  const getLiveCtx = useCallback((): CanvasRenderingContext2D | null => {
    const live = liveCanvasRef.current;
    if (!live) return null;
    if (liveCtxRef.current && liveCtxRef.current.canvas === live) {
      return liveCtxRef.current;
    }
    let ctx: CanvasRenderingContext2D | null = null;
    const wantDesync = Boolean(writingFeelRef.current.desynchronized);
    if (wantDesync) {
      try {
        ctx = live.getContext('2d', { alpha: true, desynchronized: true });
        inkDiagnostics.desynchronizedActive = Boolean(ctx);
      } catch {
        inkDiagnostics.desynchronizedActive = false;
      }
    } else {
      inkDiagnostics.desynchronizedActive = false;
    }
    if (!ctx) {
      ctx = live.getContext('2d', { alpha: true });
    }
    setLayerAlphaSetting('live', true);
    liveCtxRef.current = ctx;
    return ctx;
  }, []);

  // Reset cached live context whenever desynchronized option toggles (canvas element remounts via key)
  useEffect(() => {
    liveCtxRef.current = null;
    delegatedInkInitAttemptedRef.current = false;
    delegatedInkPresenterRef.current = null;
  }, [writingFeel.desynchronized]);

  // Keep inkDiagnostics snapshot in sync whenever Writing Feel settings change
  useEffect(() => {
    inkDiagnostics.setWritingFeelSnapshot(writingFeel);
  }, [writingFeel]);

  // Delegated ink trail setup (active strictly when Trail mode is "OS sync")
  useEffect(() => {
    if (effectiveTrailMode !== 'os-sync' || delegatedInkDisabledBySelfCheckRef.current) {
      delegatedInkPresenterRef.current = null;
      delegatedInkInitAttemptedRef.current = false;
      inkDiagnostics.setDelegatedInkTrailStatus(
        false,
        delegatedInkDisabledBySelfCheckRef.current
          ? 'disabled after layer self-check detected opaque live layer'
          : `inactive (trail mode: ${effectiveTrailMode})`,
      );
      return;
    }
    if (delegatedInkInitAttemptedRef.current) return;
    const live = liveCanvasRef.current;
    const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithInk) : null;
    if (!live || !nav?.ink || typeof nav.ink.requestPresenter !== 'function') {
      delegatedInkInitAttemptedRef.current = true;
      inkDiagnostics.setDelegatedInkTrailStatus(false, 'navigator.ink not supported by browser');
      return;
    }
    delegatedInkInitAttemptedRef.current = true;
    let cancelled = false;
    nav.ink
      .requestPresenter({ presentationArea: live })
      .then((presenter) => {
        if (cancelled) return;
        delegatedInkPresenterRef.current = presenter;
        inkDiagnostics.setDelegatedInkTrailStatus(true, 'active (OS sync)');
      })
      .catch((err) => {
        if (cancelled) return;
        delegatedInkPresenterRef.current = null;
        const msg = err instanceof Error ? err.message : 'unavailable';
        inkDiagnostics.setDelegatedInkTrailStatus(false, `fallback (${msg})`);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveTrailMode, writingFeel.desynchronized]);

  // Clear transient visual trail & live canvas whenever trail settings, tool, page, or Performance mode change
  useEffect(() => {
    const cfg = resolveTrailConfig(writingFeel);
    const keepVisual = cfg.enabled && isVisualOnlyTrailStyle(cfg.style) && !effectivePerfMode;
    if (!keepVisual) {
      glowTrailRef.current = [];
      if (glowFadeRafRef.current !== null) {
        cancelAnimationFrame(glowFadeRafRef.current);
        glowFadeRafRef.current = null;
      }
    }
    if (!cfg.enabled || cfg.style !== 'match-ink') {
      predictedPointsRef.current = [];
    }
    const live = liveCanvasRef.current;
    if (live && gestureModeRef.current === 'none') {
      const lctx = live.getContext('2d', { alpha: true });
      if (lctx) {
        lctx.save();
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, live.width, live.height);
        lctx.restore();
      }
      lastLiveDirtyRectRef.current = null;
    }
    return () => {
      if (glowFadeRafRef.current !== null) {
        cancelAnimationFrame(glowFadeRafRef.current);
        glowFadeRafRef.current = null;
      }
    };
  }, [
    effectivePerfMode,
    effectiveTrailMode,
    writingFeel,
    activeTool,
    page.id,
  ]);

  // Pre-warm ink patterns and perfect-freehand at startup so first stroke has zero delay
  useEffect(() => {
    warmInkResources();
    inkDiagnostics.pointerRawUpdateActive =
      typeof window !== 'undefined' && 'onpointerrawupdate' in window;
    inkDiagnostics.predictedEventsActive =
      typeof PointerEvent !== 'undefined' && 'getPredictedEvents' in PointerEvent.prototype;
  }, []);

  const computeVisibleRect = useCallback((): VisibleRect => {
    const scroller = scrollRef.current;
    const wrapper = pageWrapperRef.current;
    if (!scroller || !wrapper) {
      return { left: 0, top: 0, width: displayWidth, height: displayHeight };
    }
    refreshCachedRects();
    const sRect = cachedScrollerRectRef.current;
    const wRect = cachedWrapperRectRef.current;
    if (!sRect || !wRect) {
      return { left: 0, top: 0, width: displayWidth, height: displayHeight };
    }
    const overscan = 32;

    const rawLeft = Math.max(0, Math.floor(sRect.left - wRect.left - overscan));
    const rawTop = Math.max(0, Math.floor(sRect.top - wRect.top - overscan));
    const rawRight = Math.min(displayWidth, Math.ceil(sRect.right - wRect.left + overscan));
    const rawBottom = Math.min(displayHeight, Math.ceil(sRect.bottom - wRect.top + overscan));

    return {
      left: rawLeft,
      top: rawTop,
      width: Math.max(1, rawRight - rawLeft),
      height: Math.max(1, rawBottom - rawTop),
    };
  }, [displayHeight, displayWidth, refreshCachedRects]);

  const safeModeTriggeredRef = useRef(false);

  const runLayerSelfCheck = useCallback(() => {
    // Never sample pixels while the user is actively writing.
    if (gestureModeRef.current === 'draw' || gestureModeRef.current === 'erase') return;
    const highlighterCanvas = highlighterCanvasRef.current;
    const staticCanvas = staticCanvasRef.current;
    const liveCanvas = liveCanvasRef.current;
    if (!highlighterCanvas || !staticCanvas || !liveCanvas) return;
    if (staticCanvas.width < 4 || staticCanvas.height < 4) return;

    const sampleX = Math.floor(staticCanvas.width / 2);
    const sampleY = Math.floor(staticCanvas.height / 2);

    // Check transparent layers via a tiny 1x1 transparent scratch canvas copy
    // (never direct readback from a potentially desynchronized canvas).
    const isEmptyPage = workingElementsRef.current.length === 0;
    const readCenterPixelViaScratch = (canvas: HTMLCanvasElement): Uint8ClampedArray | null => {
      try {
        const scratch = document.createElement('canvas');
        scratch.width = 1;
        scratch.height = 1;
        const sctx = scratch.getContext('2d', { alpha: true });
        if (!sctx) return null;
        sctx.clearRect(0, 0, 1, 1);
        sctx.drawImage(canvas, sampleX, sampleY, 1, 1, 0, 0, 1, 1);
        return sctx.getImageData(0, 0, 1, 1).data;
      } catch {
        return null;
      }
    };

    const checkTransparent = (canvas: HTMLCanvasElement, name: 'highlighter' | 'static' | 'live') => {
      if (name !== 'live' && !isEmptyPage) return;
      if (name === 'live' && hoverPointRef.current !== null) return;
      const px = readCenterPixelViaScratch(canvas);
      if (!px) return;
      if (px[3] > 8) {
        const reason = `${name} layer had unexpected opaque pixel rgba(${px[0]},${px[1]},${px[2]},${px[3]})`;
        recordCanvasSelfCheckEvent(
          name,
          reason,
          'cleared layer and switched to safe drawing mode',
        );
        try {
          const ctx = canvas.getContext('2d', { alpha: true });
          if (ctx) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
          }
        } catch {
          // Ignore clear errors during recovery.
        }
        if (delegatedInkPresenterRef.current) {
          delegatedInkDisabledBySelfCheckRef.current = true;
          delegatedInkPresenterRef.current = null;
          inkDiagnostics.setDelegatedInkTrailStatus(false, 'disabled after self-check');
        }
        if (!safeModeTriggeredRef.current) {
          safeModeTriggeredRef.current = true;
          onSafeDrawingMode?.(reason);
        }
      }
    };

    checkTransparent(highlighterCanvas, 'highlighter');
    checkTransparent(staticCanvas, 'static');
    checkTransparent(liveCanvas, 'live');
  }, [onSafeDrawingMode]);

  const selfCheckTimerRef = useRef<number | null>(null);
  const scheduleLayerSelfCheck = useCallback(() => {
    if (selfCheckTimerRef.current !== null) {
      window.clearTimeout(selfCheckTimerRef.current);
    }
    selfCheckTimerRef.current = window.setTimeout(() => {
      selfCheckTimerRef.current = null;
      runLayerSelfCheck();
    }, 120);
  }, [runLayerSelfCheck]);

  useEffect(() => {
    return () => {
      if (selfCheckTimerRef.current !== null) {
        window.clearTimeout(selfCheckTimerRef.current);
      }
    };
  }, []);

  // Reset safe-mode guard whenever canvasRemountKey or page changes
  useEffect(() => {
    safeModeTriggeredRef.current = false;
  }, [canvasRemountKey, page.id]);

  // Ensure fileDragOver overlay is always cleared if drag is cancelled or window blurs
  useEffect(() => {
    if (!fileDragOver) return;
    const clear = () => setFileDragOver(false);
    window.addEventListener('dragend', clear);
    window.addEventListener('drop', clear);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('dragend', clear);
      window.removeEventListener('drop', clear);
      window.removeEventListener('blur', clear);
    };
  }, [fileDragOver]);

  // Unified renderAll() routine painting transparent highlighter, static ink, and resetting live overlay.
  // Paper is pure CSS/SVG (<PaperBackground />) and never a canvas.
  const redrawStaticImmediate = useCallback(() => {
    staticRafRef.current = null;
    const scroller = scrollRef.current;
    const highlighterCanvas = highlighterCanvasRef.current;
    const staticCanvas = staticCanvasRef.current;
    const liveCanvas = liveCanvasRef.current;
    if (!highlighterCanvas || !staticCanvas || !liveCanvas) return;

    // Zero-size container guard: defer sizing/painting until visible
    if (scroller && (scroller.clientWidth < 16 || scroller.clientHeight < 16)) {
      return;
    }

    const vr = computeVisibleRect();
    if (vr.width < 16 || vr.height < 16) return;
    visRectRef.current = vr;

    const { dpr, pixelW, pixelH } = clampCanvasSize(vr.width, vr.height, window.devicePixelRatio || 1);

    const syncBox = (c: HTMLCanvasElement) => {
      c.style.left = `${vr.left}px`;
      c.style.top = `${vr.top}px`;
      c.style.width = `${vr.width}px`;
      c.style.height = `${vr.height}px`;
      if (c.width !== pixelW || c.height !== pixelH) {
        c.width = pixelW;
        c.height = pixelH;
      }
    };

    syncBox(highlighterCanvas);
    syncBox(staticCanvas);
    syncBox(liveCanvas);

    const visiblePageBounds: VisiblePageBounds = {
      minX: vr.left / zoom,
      minY: vr.top / zoom,
      maxX: (vr.left + vr.width) / zoom,
      maxY: (vr.top + vr.height) / zoom,
    };

    const dprZoom = dpr * zoom;
    const safePage: Page =
      page.paper?.colour === validatedPaperColour
        ? page
        : { ...page, paper: { ...page.paper, colour: validatedPaperColour } };

    // 1. Highlighter layer (explicitly transparent)
    const hCtx = highlighterCanvas.getContext('2d', { alpha: true });
    setLayerAlphaSetting('highlighter', true);
    if (hCtx) {
      hCtx.save();
      hCtx.setTransform(1, 0, 0, 1, 0, 0);
      hCtx.clearRect(0, 0, pixelW, pixelH);
      hCtx.restore();
      renderPageElementsVisible(
        hCtx,
        workingElementsRef.current,
        safePage,
        visiblePageBounds,
        pixelW,
        pixelH,
        dprZoom,
        vr.left,
        vr.top,
        dpr,
        'highlighter-only',
        true,
        effectivePerfMode,
      );
    }

    // 2. Foreground ink & shapes layer (explicitly transparent)
    const sCtx = staticCanvas.getContext('2d', { alpha: true });
    setLayerAlphaSetting('static', true);
    if (sCtx) {
      sCtx.save();
      sCtx.setTransform(1, 0, 0, 1, 0, 0);
      sCtx.clearRect(0, 0, pixelW, pixelH);
      sCtx.restore();
      renderPageElementsVisible(
        sCtx,
        workingElementsRef.current,
        safePage,
        visiblePageBounds,
        pixelW,
        pixelH,
        dprZoom,
        vr.left,
        vr.top,
        dpr,
        'foreground-only',
        false,
        effectivePerfMode,
      );
    }

    // 3. Live overlay layer (explicitly transparent; clear immediately after resize)
    const lCtx = getLiveCtx();
    if (lCtx && gestureModeRef.current === 'none') {
      lCtx.save();
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.clearRect(0, 0, pixelW, pixelH);
      lCtx.restore();
    }

    pendingAppendedStrokeIdsRef.current.clear();
    lastElementsSnapshotRef.current = workingElementsRef.current;
    lastRenderedPageIdRef.current = page.id;
    lastRenderedZoomRef.current = zoom;
    lastRenderedPerfModeRef.current = effectivePerfMode;
    lastLiveDirtyRectRef.current = null;
    scheduleLayerSelfCheck();
  }, [
    computeVisibleRect,
    effectivePerfMode,
    getLiveCtx,
    page,
    scheduleLayerSelfCheck,
    validatedPaperColour,
    zoom,
  ]);

  const scheduleStaticRedraw = useCallback(() => {
    if (staticRafRef.current === null) {
      staticRafRef.current = requestAnimationFrame(redrawStaticImmediate);
    }
  }, [redrawStaticImmediate]);

  useEffect(() => {
    // Fast O(1) commit path: if the ONLY change since the last static render is a stroke
    // we already appended directly to the cached canvas on pen-up, skip full redraw!
    const pageUnchanged = lastRenderedPageIdRef.current === page.id;
    const zoomUnchanged = lastRenderedZoomRef.current === zoom;
    const perfUnchanged = lastRenderedPerfModeRef.current === effectivePerfMode;
    const pendingIds = pendingAppendedStrokeIdsRef.current;

    if (pageUnchanged && zoomUnchanged && perfUnchanged && pendingIds.size > 0) {
      const prevEls = lastElementsSnapshotRef.current;
      const prevIds = new Set(prevEls.map((el) => el.id));
      let onlyPendingAdded = elements.length === prevEls.length + pendingIds.size;
      if (onlyPendingAdded) {
        let matchedPending = 0;
        for (let i = 0; i < elements.length; i += 1) {
          const id = elements[i].id;
          if (!prevIds.has(id)) {
            if (pendingIds.has(id)) matchedPending += 1;
            else {
              onlyPendingAdded = false;
              break;
            }
          }
        }
        if (matchedPending !== pendingIds.size) onlyPendingAdded = false;
      }
      if (onlyPendingAdded) {
        pendingIds.clear();
        lastElementsSnapshotRef.current = elements;
        return;
      }
    }
    redrawStaticImmediate();
  }, [redrawStaticImmediate, elements, page.id, zoom, effectivePerfMode, layoutKey, theme, repairSignal, canvasRemountKey]);

  // Recover cleanly from browser tab visibility changes & canvas context loss/restore
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        predictedPointsRef.current = [];
        glowTrailRef.current = [];
        if (glowFadeRafRef.current !== null) {
          cancelAnimationFrame(glowFadeRafRef.current);
          glowFadeRafRef.current = null;
        }
        hoverPointRef.current = null;
        lastLiveDirtyRectRef.current = null;
        const live = liveCanvasRef.current;
        if (live) {
          const lctx = live.getContext('2d', { alpha: true });
          if (lctx) {
            lctx.save();
            lctx.setTransform(1, 0, 0, 1, 0, 0);
            lctx.clearRect(0, 0, live.width, live.height);
            lctx.restore();
          }
        }
      } else {
        redrawStaticImmediate();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const canvases = [
      highlighterCanvasRef.current,
      staticCanvasRef.current,
      liveCanvasRef.current,
    ].filter((c): c is HTMLCanvasElement => Boolean(c));

    const handleLost = (e: Event) => {
      e.preventDefault();
    };
    const handleRestored = () => {
      liveCtxRef.current = null;
      redrawStaticImmediate();
    };

    for (const c of canvases) {
      c.addEventListener('contextlost', handleLost);
      c.addEventListener('contextrestored', handleRestored);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      for (const c of canvases) {
        c.removeEventListener('contextlost', handleLost);
        c.removeEventListener('contextrestored', handleRestored);
      }
    };
  }, [redrawStaticImmediate, writingFeel.desynchronized, canvasRemountKey]);

  const wasCollapsedRef = useRef(false);
  const autoFittedPagesRef = useRef<Set<string>>(new Set());
  const latestViewportRef = useRef(viewport);
  latestViewportRef.current = viewport;

  // ResizeObserver + DPR monitor change listener
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    if (scroller.clientWidth >= 16 && scroller.clientHeight >= 16) {
      updateFitMetrics();
      redrawStaticImmediate();
    }
    const ro = new ResizeObserver(() => {
      if (scroller.clientWidth < 16 || scroller.clientHeight < 16) {
        wasCollapsedRef.current = true;
        return;
      }
      if (wasCollapsedRef.current) {
        wasCollapsedRef.current = false;
        scroller.scrollLeft = latestViewportRef.current.scrollLeft;
        scroller.scrollTop = latestViewportRef.current.scrollTop;
      }
      updateFitMetrics();
      // Paint immediately on resize so canvases are never shown cleared for a frame
      redrawStaticImmediate();
    });
    ro.observe(scroller);

    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const onDprChange = () => redrawStaticImmediate();
    mq.addEventListener?.('change', onDprChange);
    window.addEventListener('resize', onDprChange);

    return () => {
      ro.disconnect();
      mq.removeEventListener?.('change', onDprChange);
      window.removeEventListener('resize', onDprChange);
    };
  }, [redrawStaticImmediate, updateFitMetrics]);

  // Helper to construct preview ShapeElement from start/end drag
  const buildDraftShape = useCallback(
    (
      kind: ShapeKind,
      start: Point2D,
      end: Point2D,
      startAnchor: ConnectorEndpointAnchor | null,
      endAnchor: ConnectorEndpointAnchor | null,
    ): ShapeElement => {
      const minX = Math.min(start.x, end.x);
      const minY = Math.min(start.y, end.y);
      const w = Math.max(1, Math.abs(end.x - start.x));
      const h = Math.max(1, Math.abs(end.y - start.y));

      if (kind === 'line' || kind === 'arrow' || kind === 'connector') {
        return buildShapeElement({
          pageId: page.id,
          shapeKind: kind,
          position: { x: minX, y: minY },
          size: { width: w, height: h },
          strokeColour: shapeStrokeColour,
          fillColour: 'transparent',
          strokeWidth: shapeStrokeWidth,
          opacity: shapeOpacity,
          layerOrder: 0,
          data: {
            x1: start.x,
            y1: start.y,
            x2: end.x,
            y2: end.y,
            startAnchor: kind === 'connector' ? startAnchor : null,
            endAnchor: kind === 'connector' ? endAnchor : null,
          },
        });
      }

      if (kind === 'curve') {
        const midX = (start.x + end.x) / 2;
        const midY = Math.min(start.y, end.y) - Math.max(36, h * 0.55);
        return buildShapeElement({
          pageId: page.id,
          shapeKind: 'curve',
          position: { x: minX, y: Math.min(minY, midY) },
          size: { width: w, height: Math.max(h, Math.max(start.y, end.y) - midY) },
          strokeColour: shapeStrokeColour,
          fillColour: 'transparent',
          strokeWidth: shapeStrokeWidth,
          opacity: shapeOpacity,
          layerOrder: 0,
          data: {
            x1: start.x,
            y1: start.y,
            x2: end.x,
            y2: end.y,
            cx: midX,
            cy: midY,
          },
        });
      }

      let fx = minX;
      let fy = minY;
      let fw = w;
      let fh = h;
      if (kind === 'square' || kind === 'circle') {
        const side = Math.max(w, h);
        fx = end.x >= start.x ? start.x : start.x - side;
        fy = end.y >= start.y ? start.y : start.y - side;
        fw = side;
        fh = side;
      }

      return buildShapeElement({
        pageId: page.id,
        shapeKind: kind,
        position: { x: fx, y: fy },
        size: { width: fw, height: fh },
        strokeColour: shapeStrokeColour,
        fillColour: shapeFillColour,
        strokeWidth: shapeStrokeWidth,
        opacity: shapeOpacity,
        layerOrder: 0,
      });
    },
    [page.id, shapeFillColour, shapeOpacity, shapeStrokeColour, shapeStrokeWidth],
  );

  // Helper to draw the synchronized pen tip marker on the SAME live canvas as ink
  const drawPenTipMarker = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      pageX: number,
      pageY: number,
      isHighlighter: boolean,
      dpr: number,
      vr: VisibleRect,
    ): DirtyRectPx => {
      const feel = writingFeelRef.current;
      const style =
        feel.penTipMarker ??
        (feel.cursorStyle === 'crosshair'
          ? 'crosshair'
          : feel.cursorStyle === 'system'
            ? 'system'
            : 'dot-in-ring');

      if (style === 'system' || style === 'none' || style === 'crosshair') {
        return { x: 0, y: 0, w: 0, h: 0 };
      }

      const baseUnits = isHighlighter ? highlighterWidth : penWidth;
      const strokeScreenDia = Math.max(6, Math.min(48, baseUnits * zoom));
      const strokeRadiusPage = strokeScreenDia / 2 / zoom;
      const colour = isHighlighter ? highlighterColour : penColour;
      const contrastOutline = darkPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)';
      const lightHalo = darkPaper ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.95)';
      const u = 1 / zoom;
      let dirtyRadiusScreen = Math.max(18, strokeScreenDia / 2 + 8);

      ctx.save();
      if (style === 'dot') {
        const r = Math.max(2.5, Math.min(10, (baseUnits * zoom) / 2)) * u;
        ctx.beginPath();
        ctx.arc(pageX, pageY, r + 1.2 * u, 0, Math.PI * 2);
        ctx.fillStyle = lightHalo;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pageX, pageY, r, 0, Math.PI * 2);
        ctx.fillStyle = colour;
        ctx.fill();
        ctx.lineWidth = 0.9 * u;
        ctx.strokeStyle = contrastOutline;
        ctx.stroke();
      } else if (style === 'ring') {
        ctx.beginPath();
        ctx.arc(pageX, pageY, strokeRadiusPage + 0.8 * u, 0, Math.PI * 2);
        ctx.lineWidth = 2.4 * u;
        ctx.strokeStyle = lightHalo;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pageX, pageY, strokeRadiusPage, 0, Math.PI * 2);
        ctx.lineWidth = 1.4 * u;
        ctx.strokeStyle = contrastOutline;
        ctx.stroke();
      } else if (style === 'dot-in-ring') {
        const ringR = Math.max(5 * u, strokeRadiusPage);
        ctx.beginPath();
        ctx.arc(pageX, pageY, ringR + 0.7 * u, 0, Math.PI * 2);
        ctx.lineWidth = 2.2 * u;
        ctx.strokeStyle = lightHalo;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pageX, pageY, ringR, 0, Math.PI * 2);
        ctx.lineWidth = 1.2 * u;
        ctx.strokeStyle = contrastOutline;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pageX, pageY, 2.2 * u, 0, Math.PI * 2);
        ctx.fillStyle = colour;
        ctx.fill();
        ctx.lineWidth = 0.7 * u;
        ctx.strokeStyle = lightHalo;
        ctx.stroke();
      } else if (style === 'pen-nib') {
        // Point lands exactly at (pageX, pageY), shaft extends bottom-right
        dirtyRadiusScreen = 28;
        ctx.translate(pageX, pageY);
        ctx.rotate(-Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(14 * u, -4.5 * u);
        ctx.lineTo(20 * u, -3.5 * u);
        ctx.lineTo(20 * u, 3.5 * u);
        ctx.lineTo(14 * u, 4.5 * u);
        ctx.closePath();
        ctx.fillStyle = lightHalo;
        ctx.fill();
        ctx.lineWidth = 1.2 * u;
        ctx.strokeStyle = contrastOutline;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(8 * u, -2.5 * u);
        ctx.lineTo(8 * u, 2.5 * u);
        ctx.closePath();
        ctx.fillStyle = colour;
        ctx.fill();
      } else if (style === 'pencil-tip') {
        dirtyRadiusScreen = 30;
        ctx.translate(pageX, pageY);
        ctx.rotate(-Math.PI / 4);
        // Wood cone
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(13 * u, -4.5 * u);
        ctx.lineTo(22 * u, -4.5 * u);
        ctx.lineTo(22 * u, 4.5 * u);
        ctx.lineTo(13 * u, 4.5 * u);
        ctx.closePath();
        ctx.fillStyle = '#F3D2A2';
        ctx.fill();
        ctx.lineWidth = 1.1 * u;
        ctx.strokeStyle = contrastOutline;
        ctx.stroke();
        // Graphite lead tip
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(5.5 * u, -1.9 * u);
        ctx.lineTo(5.5 * u, 1.9 * u);
        ctx.closePath();
        ctx.fillStyle = colour;
        ctx.fill();
        // Pencil body collar
        ctx.fillStyle = colour;
        ctx.fillRect(13 * u, -4.5 * u, 9 * u, 9 * u);
        ctx.strokeRect(13 * u, -4.5 * u, 9 * u, 9 * u);
      } else if (style === 'fountain-nib') {
        dirtyRadiusScreen = 30;
        ctx.translate(pageX, pageY);
        ctx.rotate(-Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(8 * u, -5.5 * u, 15 * u, -5.5 * u);
        ctx.lineTo(21 * u, -3.5 * u);
        ctx.lineTo(21 * u, 3.5 * u);
        ctx.lineTo(15 * u, 5.5 * u);
        ctx.quadraticCurveTo(8 * u, 5.5 * u, 0, 0);
        ctx.closePath();
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();
        ctx.lineWidth = 1.2 * u;
        ctx.strokeStyle = contrastOutline;
        ctx.stroke();
        // Center tine slit & breather hole
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(10.5 * u, 0);
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1.1 * u;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(11 * u, 0, 1.7 * u, 0, Math.PI * 2);
        ctx.fillStyle = colour;
        ctx.fill();
      }
      ctx.restore();

      const cx = (pageX - vr.left / zoom) * zoom * dpr;
      const cy = (pageY - vr.top / zoom) * zoom * dpr;
      const pad = Math.ceil(dirtyRadiusScreen * dpr);
      return {
        x: Math.floor(cx - pad),
        y: Math.floor(cy - pad),
        w: pad * 2,
        h: pad * 2,
      };
    },
    [darkPaper, highlighterColour, highlighterWidth, penColour, penWidth, zoom],
  );

  // Live overlay rendering via requestAnimationFrame or raw-handler immediate draw
  // Uses dirty-rectangle clearing, always reaches newest raw point, renders pen tip marker, and feeds delegated ink trail.
  const drawLiveImmediate = useCallback(() => {
    const frameStartMs = performance.now();
    if (liveRafRef.current !== null) {
      cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    const live = liveCanvasRef.current;
    if (!live) return;
    const ctx = getLiveCtx();
    if (!ctx) return;

    const vr = visRectRef.current;
    const dpr = getEffectiveDpr(vr.width, vr.height);
    const feel = writingFeelRef.current;
    const markerStyle =
      feel.penTipMarker ??
      (feel.cursorStyle === 'crosshair'
        ? 'crosshair'
        : feel.cursorStyle === 'system'
          ? 'system'
          : 'dot-in-ring');
    const wantsPenTip =
      !isReadOnly &&
      !spacePressedRef.current &&
      (activeTool === 'pen' || activeTool === 'highlighter') &&
      markerStyle !== 'system' &&
      markerStyle !== 'none' &&
      markerStyle !== 'crosshair' &&
      (lastHoverPointerTypeRef.current === 'pen' || feel.applyCursorToMouse);

    const clearRectClamped = (r: DirtyRectPx | null) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (!r) {
        ctx.clearRect(0, 0, live.width, live.height);
        return;
      }
      const x = Math.max(0, Math.floor(r.x));
      const y = Math.max(0, Math.floor(r.y));
      const right = Math.min(live.width, Math.ceil(r.x + r.w));
      const bottom = Math.min(live.height, Math.ceil(r.y + r.h));
      if (right > x && bottom > y) {
        ctx.clearRect(x, y, right - x, bottom - y);
      }
    };

    // Fast path: live active ink stroke
    if (gestureModeRef.current === 'draw' && !recognizedShapeRef.current) {
      const buf = activeStrokeBufferRef.current;
      const tool = activeStrokeToolRef.current;
      const inputType = activeInputTypeRef.current;
      const isHl = tool === 'highlighter';
      const canIncremental = isIncrementalSegmentTool(tool, inputType);
      const trailCfg = resolveTrailConfig(feel);
      const trailCol = resolveTrailColour(feel, isHl ? highlighterColour : penColour);
      const trailFadeMs = getTrailFadeDurationMs(trailCfg.length);
      const isReferenceFeel = feel.preset === 'reference';
      const trailCheck = getTrailStyleEligibility(
        trailCfg.enabled && !isReferenceFeel,
        trailCfg.style,
        tool,
        isHl ? highlighterOpacity : penOpacity,
        inputType,
        penPressureSensitivity,
        effectivePerfMode,
        customPen,
      );
      const predicted =
        trailCfg.enabled &&
        !isReferenceFeel &&
        trailCfg.style === 'match-ink' &&
        trailCheck.allowed
          ? predictedPointsRef.current
          : [];
      const nowGlowMs = performance.now();
      const wantsVisualTrail =
        trailCfg.enabled &&
        !isReferenceFeel &&
        isVisualOnlyTrailStyle(trailCfg.style) &&
        trailCheck.allowed;
      if (wantsVisualTrail && glowTrailRef.current.length > 0) {
        glowTrailRef.current = glowTrailRef.current.filter(
          (gp) => nowGlowMs - gp.time < trailFadeMs,
        );
      } else if (!wantsVisualTrail) {
        glowTrailRef.current = [];
      }
      const hasGlow = wantsVisualTrail && glowTrailRef.current.length > 1;
      const rawPt = latestRawPointRef.current;
      const lastBufX = buf.count > 0 ? buf.x[buf.count - 1] : 0;
      const lastBufY = buf.count > 0 ? buf.y[buf.count - 1] : 0;
      // Only bridge smoothed buffer to raw hardware tip when trail is explicitly enabled and not in Reference feel mode.
      // When Trail is Off or in "Same as reference panel", never draw anything past the newest real sample.
      const needRawBridge =
        !isReferenceFeel &&
        trailCfg.enabled &&
        rawPt !== null &&
        buf.count > 0 &&
        Math.hypot(rawPt.x - lastBufX, rawPt.y - lastBufY) * zoom > 0.35;

      const useIncremental =
        canIncremental &&
        buf.count > 0 &&
        predicted.length === 0 &&
        !hasGlow &&
        !isHl &&
        !wantsPenTip &&
        !needRawBridge;

      let drawnEndX = lastBufX;
      let drawnEndY = lastBufY;

      if (useIncremental) {
        ctx.save();
        ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -vr.left * dpr, -vr.top * dpr);
        const startIdx = lastDrawHadIncrementalBaseRef.current
          ? lastDrawnBufferIdxRef.current
          : 1;
        drawBufferIncrementalSegment(
          ctx,
          buf,
          startIdx,
          tool,
          penColour,
          penWidth,
          penOpacity,
          inputType,
        );
        ctx.restore();
        lastDrawnBufferIdxRef.current = buf.count;
        lastDrawHadIncrementalBaseRef.current = true;
      } else {
        // Compute tight dirty rect covering active sliding window + raw tip + predicted tail + visual trail + pen tip marker
        const WINDOW = canIncremental ? Math.min(buf.count, 48) : Math.min(buf.count, 32);
        const startIdx = Math.max(0, buf.count - WINDOW);
        let nextDirty: DirtyRectPx | null = null;
        if (buf.count > 0 || hasGlow) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (let i = startIdx; i < buf.count; i += 1) {
            const x = buf.x[i];
            const y = buf.y[i];
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
          if (rawPt) {
            if (rawPt.x < minX) minX = rawPt.x;
            if (rawPt.y < minY) minY = rawPt.y;
            if (rawPt.x > maxX) maxX = rawPt.x;
            if (rawPt.y > maxY) maxY = rawPt.y;
          }
          for (let i = 0; i < predicted.length; i += 1) {
            const px = predicted[i].x;
            const py = predicted[i].y;
            if (px < minX) minX = px;
            if (py < minY) minY = py;
            if (px > maxX) maxX = px;
            if (py > maxY) maxY = py;
          }
          if (hasGlow) {
            for (let i = 0; i < glowTrailRef.current.length; i += 1) {
              const gp = glowTrailRef.current[i];
              if (gp.x < minX) minX = gp.x;
              if (gp.y < minY) minY = gp.y;
              if (gp.x > maxX) maxX = gp.x;
              if (gp.y > maxY) maxY = gp.y;
            }
          }
          const extraPad =
            trailCfg.style === 'hairline' && wantsVisualTrail
              ? getTrailHairlineLengthPx(trailCfg.length) + 28
              : hasGlow
                ? 42
                : 28;
          const padPx = Math.ceil(((isHl ? highlighterWidth : penWidth) * zoom + extraPad) * dpr);
          const dx = (minX * zoom - vr.left) * dpr - padPx;
          const dy = (minY * zoom - vr.top) * dpr - padPx;
          const dr = (maxX * zoom - vr.left) * dpr + padPx;
          const db = (maxY * zoom - vr.top) * dpr + padPx;
          nextDirty = { x: dx, y: dy, w: Math.max(1, dr - dx), h: Math.max(1, db - dy) };
        }

        const shouldClearFull =
          lastDrawHadIncrementalBaseRef.current || (canIncremental && buf.count > WINDOW);

        ctx.save();
        if (shouldClearFull) {
          clearRectClamped(null);
        } else {
          clearRectClamped(unionDirtyRect(lastLiveDirtyRectRef.current, nextDirty));
        }
        ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -vr.left * dpr, -vr.top * dpr);

        // Draw transient visual-only trails (never saved, off in Performance mode)
        if (hasGlow) {
          const gPts = glowTrailRef.current;
          ctx.save();
          if (trailCfg.style === 'glow') {
            ctx.strokeStyle = getLighterGlowColour(trailCol);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let i = 1; i < gPts.length; i += 1) {
              const p0 = gPts[i - 1];
              const p1 = gPts[i];
              const age = nowGlowMs - p1.time;
              if (age >= trailFadeMs) continue;
              const life = Math.max(0, 1 - age / trailFadeMs);
              ctx.globalAlpha = life * life * 0.36;
              ctx.lineWidth = Math.max(2, p1.width * (1.35 + life * 1.1));
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }
          } else if (trailCfg.style === 'comet') {
            ctx.strokeStyle = trailCol;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let i = 1; i < gPts.length; i += 1) {
              const p0 = gPts[i - 1];
              const p1 = gPts[i];
              const age = nowGlowMs - p1.time;
              if (age >= trailFadeMs) continue;
              const life = Math.max(0, 1 - age / trailFadeMs);
              const tPos = i / Math.max(1, gPts.length - 1);
              ctx.globalAlpha = life * tPos * 0.65;
              ctx.lineWidth = Math.max(0.6, p1.width * (0.2 + 0.9 * tPos * life));
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }
          } else if (trailCfg.style === 'dots') {
            ctx.fillStyle = trailCol;
            const maxDots = getTrailDotMaxCount(trailCfg.length);
            const startDot = Math.max(0, gPts.length - maxDots);
            for (let i = startDot; i < gPts.length; i += 1) {
              const gp = gPts[i];
              const age = nowGlowMs - gp.time;
              if (age >= trailFadeMs) continue;
              const life = Math.max(0, 1 - age / trailFadeMs);
              ctx.globalAlpha = life * 0.65;
              const radius = Math.max(1.1, gp.width * 0.48 * life);
              ctx.beginPath();
              ctx.arc(gp.x, gp.y, radius, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (trailCfg.style === 'hairline' && gPts.length >= 2) {
            const p0 = gPts[Math.max(0, gPts.length - 3)];
            const p1 = gPts[gPts.length - 1];
            const vx = p1.x - p0.x;
            const vy = p1.y - p0.y;
            const vlen = Math.hypot(vx, vy);
            if (vlen > 0.5) {
              const leadPx = getTrailHairlineLengthPx(trailCfg.length) / zoom;
              ctx.strokeStyle = trailCol;
              ctx.globalAlpha = 0.5;
              ctx.lineWidth = Math.max(0.8, 1 / zoom);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(p1.x, p1.y);
              ctx.lineTo(p1.x + (vx / vlen) * leadPx, p1.y + (vy / vlen) * leadPx);
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        if (buf.count > 0) {
          // Single continuous stroke call: append optional raw bridge + Match-ink predicted points right inside
          // renderSingleStroke so colour, width, opacity, style, and end shape match identically with zero seam.
          const windowPts = buf.materializeRange(startIdx, buf.count);
          const lastReal = windowPts[windowPts.length - 1];
          if (rawPt && needRawBridge) {
            windowPts.push({
              x: rawPt.x,
              y: rawPt.y,
              pressure: lastReal?.pressure ?? 0.5,
              tiltX: lastReal?.tiltX ?? 0,
              tiltY: lastReal?.tiltY ?? 0,
              twist: lastReal?.twist ?? 0,
              time: lastReal?.time ?? nowGlowMs,
            });
            drawnEndX = rawPt.x;
            drawnEndY = rawPt.y;
          }
          if (predicted.length > 0) {
            const tailAnchor = windowPts[windowPts.length - 1];
            for (let i = 0; i < predicted.length; i += 1) {
              windowPts.push({
                x: predicted[i].x,
                y: predicted[i].y,
                pressure: tailAnchor?.pressure ?? 0.5,
                tiltX: tailAnchor?.tiltX ?? 0,
                tiltY: tailAnchor?.tiltY ?? 0,
                twist: tailAnchor?.twist ?? 0,
                time: (tailAnchor?.time ?? nowGlowMs) + (i + 1) * 4,
              });
            }
          }

          renderSingleStroke(
            ctx,
            {
              tool,
              colour: isHl ? highlighterColour : penColour,
              width: isHl ? highlighterWidth : penWidth,
              opacity: isHl ? highlighterOpacity : penOpacity,
              points: windowPts,
              smoothing: isReferenceFeel ? 0 : penSmoothing,
              pressureSensitivity: penPressureSensitivity,
              inputType,
              nibAngleDeg: calligraphyNibAngleDeg,
              customParams: customPen,
            },
            {
              overrideAlpha: isHl ? highlighterOpacity : undefined,
              performanceMode: effectivePerfMode,
              suppressStartTaper: startIdx > 0,
              suppressEndTaper: true,
            },
          );
        }

        // Draw synchronized Pen tip marker right on the same live canvas
        let markerDirty: DirtyRectPx | null = null;
        if (wantsPenTip && rawPt) {
          markerDirty = drawPenTipMarker(ctx, rawPt.x, rawPt.y, isHl, dpr, vr);
        }
        ctx.restore();
        lastLiveDirtyRectRef.current = unionDirtyRect(nextDirty, markerDirty);
        lastDrawHadIncrementalBaseRef.current = false;
      }

      // Report ink-behind-pen distance in screen pixels
      if (rawPt && buf.count > 0) {
        const behindPx = Math.hypot(rawPt.x - drawnEndX, rawPt.y - drawnEndY) * zoom;
        inkDiagnostics.recordInkBehindPen(behindPx);
      }

      // Update OS delegated ink trail strictly when Trail is ON + style is "OS sync" and pen is opaque & uniform width
      const presenter = delegatedInkPresenterRef.current;
      const lastEvt = lastTrustedDrawEventRef.current;
      if (
        trailCfg.enabled &&
        !isReferenceFeel &&
        trailCfg.style === 'os-sync' &&
        trailCheck.allowed &&
        presenter &&
        lastEvt
      ) {
        try {
          presenter.updateInkTrailStartPoint(lastEvt, {
            color: trailCol,
            diameter: getCurrentPressureDiameterPx(
              penWidth,
              tool,
              lastSamplePressureRef.current,
              penPressureSensitivity,
              inputType,
              zoom,
              customPen,
            ),
          });
        } catch {
          // Silent fallback — never interrupt drawing
        }
      }

      if (lastPointerEventTimeRef.current > 0) {
        inkDiagnostics.recordPointerEvent(lastPointerEventTimeRef.current, performance.now());
      }
      const nowDone = performance.now();
      inkDiagnostics.recordFrame(nowDone - frameStartMs, nowDone);
      return;
    }

    ctx.save();
    // Always clear the FULL live overlay when idle so no stale pixels or stray lines can ever persist.
    clearRectClamped(null);
    lastLiveDirtyRectRef.current = null;
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -vr.left * dpr, -vr.top * dpr);

    // Every visual trail clears cleanly on pen-up (per Add-On I safety rule).
    glowTrailRef.current = [];
    if (glowFadeRafRef.current !== null) {
      cancelAnimationFrame(glowFadeRafRef.current);
      glowFadeRafRef.current = null;
    }

    // Draw hover pen tip marker when idle over page
    if (gestureModeRef.current === 'none' && wantsPenTip && hoverPointRef.current) {
      const markerDirty = drawPenTipMarker(
        ctx,
        hoverPointRef.current.x,
        hoverPointRef.current.y,
        activeTool === 'highlighter',
        dpr,
        vr,
      );
      lastLiveDirtyRectRef.current = unionDirtyRect(lastLiveDirtyRectRef.current, markerDirty);
      ctx.restore();
      return;
    }

    // 1. Recognized shape preview
    if (gestureModeRef.current === 'draw' && recognizedShapeRef.current) {
      renderShapeElement(ctx, recognizedShapeRef.current);
    }

    // 2. Live shape creation preview
    if (gestureModeRef.current === 'shape' && shapeDraftRef.current) {
      const sd = shapeDraftRef.current;
      // Show connector ports on nearby shapes when drawing connectors
      if (sd.kind === 'connector') {
        for (const el of elements) {
          if (el.type !== 'shape') continue;
          if (el.shapeKind === 'connector' || el.shapeKind === 'line' || el.shapeKind === 'arrow') {
            continue;
          }
          const ports = getShapePorts(el);
          ctx.save();
          ctx.fillStyle = '#2253C8';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2 / zoom;
          for (const pt of Object.values(ports)) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4 / zoom, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
        if (sd.hoveredPortPoint) {
          ctx.save();
          ctx.strokeStyle = '#16A34A';
          ctx.lineWidth = 2 / zoom;
          ctx.beginPath();
          ctx.arc(sd.hoveredPortPoint.x, sd.hoveredPortPoint.y, 8 / zoom, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      const previewShape = buildDraftShape(
        sd.kind,
        sd.start,
        sd.end,
        sd.startAnchor,
        sd.endAnchor,
      );
      renderShapeElement(ctx, previewShape);
    }

    // 3. Freeform polygon in progress
    if (freeformPointsRef.current.length > 0) {
      const fpts = freeformPointsRef.current;
      ctx.save();
      ctx.strokeStyle = shapeStrokeColour;
      ctx.lineWidth = shapeStrokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(fpts[0].x, fpts[0].y);
      for (let i = 1; i < fpts.length; i++) {
        ctx.lineTo(fpts[i].x, fpts[i].y);
      }
      if (freeformHoverPtRef.current) {
        ctx.lineTo(freeformHoverPtRef.current.x, freeformHoverPtRef.current.y);
      }
      ctx.stroke();
      for (let i = 0; i < fpts.length; i++) {
        ctx.fillStyle = i === 0 ? '#16A34A' : '#2253C8';
        ctx.beginPath();
        ctx.arc(fpts[i].x, fpts[i].y, (i === 0 ? 5.5 : 3.5) / zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Marquee / Lasso selection outline
    if (gestureModeRef.current === 'select' && selectPointsRef.current.length > 0) {
      const spts = selectPointsRef.current;
      ctx.save();
      ctx.strokeStyle = '#2253C8';
      ctx.fillStyle = 'rgba(34, 83, 200, 0.1)';
      ctx.lineWidth = 1.6 / zoom;
      ctx.setLineDash([5 / zoom, 4 / zoom]);

      if (selectModeRef.current === 'lasso') {
        ctx.beginPath();
        ctx.moveTo(spts[0].x, spts[0].y);
        for (let i = 1; i < spts.length; i++) {
          ctx.lineTo(spts[i].x, spts[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (spts.length >= 2) {
        const a = spts[0];
        const b = spts[spts.length - 1];
        const rx = Math.min(a.x, b.x);
        const ry = Math.min(a.y, b.y);
        const rw = Math.abs(b.x - a.x);
        const rh = Math.abs(b.y - a.y);
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }
      ctx.restore();
    }

    const pColour = pointerColourRef.current || '#EF4444';
    const pScale = Math.max(0.5, Math.min(2.5, pointerSizeRef.current || 1));
    const [pr, pg, pb] = parseColourToRgb(pColour);

    // 5. Presentation Spotlight ring + subtle dim surround
    if (gestureModeRef.current === 'pointer' && pointerSpotRef.current) {
      const sp = pointerSpotRef.current;
      const vr = visRectRef.current;
      const radius = (58 * pScale) / zoom;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.beginPath();
      ctx.rect(vr.left / zoom, vr.top / zoom, vr.width / zoom, vr.height / zoom);
      ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2, true);
      ctx.fill('evenodd');

      ctx.strokeStyle = pColour;
      ctx.lineWidth = (3 * Math.max(0.8, pScale * 0.85)) / zoom;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, 0.9)`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, (4.5 * Math.max(0.8, pScale * 0.85)) / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5b. Straight-line pointer (transient, never saved)
    if (gestureModeRef.current === 'line-pointer' && linePointerRef.current) {
      const { start, end } = linePointerRef.current;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const len = Math.hypot(dx, dy);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.35)`;
      ctx.lineWidth = (9 * pScale) / zoom;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      ctx.strokeStyle = pColour;
      ctx.lineWidth = (3 * pScale) / zoom;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      if (len > 8 / zoom) {
        const angle = Math.atan2(dy, dx);
        const head = (14 * Math.max(0.85, pScale * 0.9)) / zoom;
        ctx.fillStyle = pColour;
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(end.x - head * Math.cos(angle - Math.PI / 6), end.y - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(end.x - head * Math.cos(angle + Math.PI / 6), end.y - head * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = pColour;
        ctx.beginPath();
        ctx.arc(end.x, end.y, (5 * pScale) / zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Laser pointer fading trail
    if (laserTrailRef.current.length > 0) {
      const now = Date.now();
      const fresh = laserTrailRef.current.filter((p) => now - p.time <= LASER_TRAIL_MS);
      laserTrailRef.current = fresh;
      if (fresh.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < fresh.length; i++) {
          const p0 = fresh[i - 1];
          const p1 = fresh[i];
          const age = (now - p1.time) / LASER_TRAIL_MS;
          const alpha = Math.max(0, 1 - age);
          // Outer coloured glow
          ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${alpha * 0.45})`;
          ctx.lineWidth = ((11 * pScale) / zoom) * (0.35 + 0.65 * alpha);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          // Bright core
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
          ctx.lineWidth = ((4 * pScale) / zoom) * (0.35 + 0.65 * alpha);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      } else if (fresh.length === 1) {
        const alpha = Math.max(0, 1 - (now - fresh[0].time) / LASER_TRAIL_MS);
        ctx.save();
        ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(fresh[0].x, fresh[0].y, (6 * pScale) / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }, [
    activeTool,
    buildDraftShape,
    calligraphyNibAngleDeg,
    customPen,
    drawPenTipMarker,
    effectivePerfMode,
    elements,
    getEffectiveDpr,
    getLiveCtx,
    highlighterColour,
    highlighterOpacity,
    highlighterWidth,
    isReadOnly,
    penColour,
    penOpacity,
    penPressureSensitivity,
    penSmoothing,
    penWidth,
    shapeStrokeColour,
    shapeStrokeWidth,
    zoom,
  ]);

  const scheduleLiveDraw = useCallback(() => {
    if (liveRafRef.current === null) {
      liveRafRef.current = requestAnimationFrame(drawLiveImmediate);
    }
  }, [drawLiveImmediate]);

  // Continuous fade loop while laser trail has active points
  const ensureLaserFadeLoop = useCallback(() => {
    if (laserRafRef.current !== null) return;
    const step = () => {
      laserRafRef.current = null;
      drawLiveImmediate();
      if (laserTrailRef.current.length > 0) {
        laserRafRef.current = requestAnimationFrame(step);
      }
    };
    laserRafRef.current = requestAnimationFrame(step);
  }, [drawLiveImmediate]);

  useEffect(() => {
    return () => {
      if (stillTimerRef.current !== null) window.clearTimeout(stillTimerRef.current);
      if (laserRafRef.current !== null) cancelAnimationFrame(laserRafRef.current);
      if (liveRafRef.current !== null) cancelAnimationFrame(liveRafRef.current);
      if (staticRafRef.current !== null) cancelAnimationFrame(staticRafRef.current);
    };
  }, []);

  const toPagePoint = useCallback(
    (
      clientX: number,
      clientY: number,
      e: { pointerType?: string; pressure?: number; tiltX?: number; tiltY?: number; twist?: number },
    ): StrokePoint => {
      const rect = cachedWrapperRectRef.current;
      if (!rect) {
        return { x: 0, y: 0, pressure: 0.5, tiltX: 0, tiltY: 0, twist: 0, time: performance.now() };
      }
      const isPen = e.pointerType === 'pen';
      const rawP = isPen && e.pressure && e.pressure > 0 ? e.pressure : 0.5;
      return {
        x: Math.round(((clientX - rect.left) / zoom) * 100) / 100,
        y: Math.round(((clientY - rect.top) / zoom) * 100) / 100,
        pressure: isPen ? applyPressureFeelCurve(rawP, pressureFeel) : 0.5,
        tiltX: isPen ? e.tiltX ?? 0 : 0,
        tiltY: isPen ? e.tiltY ?? 0 : 0,
        twist: isPen ? e.twist ?? 0 : 0,
        time: performance.now(),
      };
    },
    [pressureFeel, zoom],
  );

  const maybeSnapPoint = useCallback(
    (pt: Point2D): Point2D => {
      if (!snapToGrid) return pt;
      return {
        x: Math.round(snapValueToGrid(pt.x, GRID_SNAP_UNITS) * 100) / 100,
        y: Math.round(snapValueToGrid(pt.y, GRID_SNAP_UNITS) * 100) / 100,
      };
    },
    [snapToGrid],
  );

  // Hit-test selection bounding box & handles (in page units)
  const hitTestSelectionHandle = useCallback(
    (pt: Point2D, box: BoundingBox): TransformKind | null => {
      const tol = 11 / zoom;
      const rotHandle: Point2D = { x: box.x + box.width / 2, y: box.y - 24 / zoom };
      if (Math.hypot(pt.x - rotHandle.x, pt.y - rotHandle.y) <= tol * 1.2) {
        return 'rotate';
      }

      const handles: { kind: ResizeHandle; x: number; y: number }[] = [
        { kind: 'nw', x: box.x, y: box.y },
        { kind: 'n', x: box.x + box.width / 2, y: box.y },
        { kind: 'ne', x: box.x + box.width, y: box.y },
        { kind: 'e', x: box.x + box.width, y: box.y + box.height / 2 },
        { kind: 'se', x: box.x + box.width, y: box.y + box.height },
        { kind: 's', x: box.x + box.width / 2, y: box.y + box.height },
        { kind: 'sw', x: box.x, y: box.y + box.height },
        { kind: 'w', x: box.x, y: box.y + box.height / 2 },
      ];
      for (const h of handles) {
        if (Math.hypot(pt.x - h.x, pt.y - h.y) <= tol) {
          return h.kind;
        }
      }

      if (
        pt.x >= box.x - 4 / zoom &&
        pt.x <= box.x + box.width + 4 / zoom &&
        pt.y >= box.y - 4 / zoom &&
        pt.y <= box.y + box.height + 4 / zoom
      ) {
        return 'move';
      }
      return null;
    },
    [zoom],
  );

  // Update visual eraser size cursor without React re-renders or layout thrash
  const updateEraserCursor = useCallback(
    (clientX: number | null, clientY: number | null, show: boolean) => {
      const el = eraserCursorRef.current;
      const rect = cachedWrapperRectRef.current;
      if (!el || !rect) return;
      if (!show || clientX === null || clientY === null) {
        el.style.display = 'none';
        return;
      }
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const diameter = Math.max(8, eraserSize * zoom);
      el.style.display = 'block';
      el.style.width = `${diameter}px`;
      el.style.height = `${diameter}px`;
      el.style.transform = `translate3d(${x - diameter / 2}px, ${y - diameter / 2}px, 0)`;
    },
    [eraserSize, zoom],
  );

  const updateRulerReadout = useCallback(
    (clientX: number | null, clientY: number | null, text: string | null) => {
      const el = rulerReadoutRef.current;
      const rect = cachedWrapperRectRef.current;
      if (!el || !rect) return;
      if (!text || clientX === null || clientY === null) {
        el.style.display = 'none';
        return;
      }
      el.style.display = 'block';
      el.textContent = text;
      el.style.transform = `translate3d(${clientX - rect.left + 12}px, ${clientY - rect.top - 28}px, 0)`;
    },
    [],
  );

  const clearStillTimer = () => {
    if (stillTimerRef.current !== null) {
      window.clearTimeout(stillTimerRef.current);
      stillTimerRef.current = null;
    }
    stillAnchorRef.current = null;
  };

  const resetStillnessWatch = useCallback(
    (pt: Point2D) => {
      if (!shapeRecognition || rulerEdgeLockRef.current !== null || activeTool !== 'pen') return;
      if (
        stillAnchorRef.current &&
        Math.hypot(pt.x - stillAnchorRef.current.x, pt.y - stillAnchorRef.current.y) <= 4
      ) {
        return;
      }
      stillAnchorRef.current = pt;
      recognizedShapeRef.current = null;
      if (stillTimerRef.current !== null) {
        window.clearTimeout(stillTimerRef.current);
      }
      stillTimerRef.current = window.setTimeout(() => {
        stillTimerRef.current = null;
        const buf = activeStrokeBufferRef.current;
        if (gestureModeRef.current !== 'draw' || buf.count < 6) return;
        const rawStroke = buildStrokeElement(
          page.id,
          buf.materializeAll(),
          activeStrokeToolRef.current,
          penColour,
          penWidth,
          penOpacity,
          0,
          {
            smoothing: penSmoothing,
            pressureSensitivity: penPressureSensitivity,
            inputType: activeInputTypeRef.current,
            nibAngleDeg: calligraphyNibAngleDeg,
            customParams: customPen,
            pressureFeel,
          },
        );
        const recognized = recognizeStrokeAsShape(rawStroke);
        if (recognized) {
          recognizedShapeRef.current = recognized;
          scheduleLiveDraw();
        }
      }, 450);
    },
    [
      activeTool,
      calligraphyNibAngleDeg,
      customPen,
      page.id,
      penColour,
      penOpacity,
      penPressureSensitivity,
      penSmoothing,
      penWidth,
      pressureFeel,
      scheduleLiveDraw,
      shapeRecognition,
    ],
  );

  const cancelInProgressGesture = useCallback(() => {
    const mode = gestureModeRef.current;
    gestureModeRef.current = 'none';
    activePointerIdRef.current = null;
    activeStrokeBufferRef.current.clear();
    predictedPointsRef.current = [];
    lastDrawnBufferIdxRef.current = 0;
    lastDrawHadIncrementalBaseRef.current = false;
    isPenDownSurfaceRef.current = false;
    inkDiagnostics.setPenDown(false);
    if (pageWrapperRef.current) {
      pageWrapperRef.current.style.userSelect = '';
    }
    lastErasePtRef.current = null;
    panStartRef.current = null;
    rulerEdgeLockRef.current = null;
    rulerStartCmRef.current = null;
    rulerStartPtRef.current = null;
    recognizedShapeRef.current = null;
    shapeDraftRef.current = null;
    selectPointsRef.current = [];
    transformStateRef.current = null;
    pointerSpotRef.current = null;
    linePointerRef.current = null;
    onPenActivityChange?.(false);
    clearStillTimer();
    updateRulerReadout(null, null, null);
    setLiveGuides([]);
    setLiveSelBounds(null);

    if (liveRafRef.current !== null) {
      cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    const live = liveCanvasRef.current;
    if (live) {
      live.getContext('2d')?.clearRect(0, 0, live.width, live.height);
    }
    lastLiveDirtyRectRef.current = null;
    latestRawPointRef.current = null;
    lastTrustedDrawEventRef.current = null;

    if ((mode === 'erase' && eraseDirtyRef.current) || mode === 'transform') {
      workingElementsRef.current = baselineElementsRef.current;
      eraseDirtyRef.current = false;
      scheduleStaticRedraw();
    }
  }, [onPenActivityChange, scheduleStaticRedraw, updateRulerReadout]);

  const commitFreeformPolygon = useCallback(
    (pts: Point2D[]) => {
      if (pts.length < 3 || isReadOnly) {
        freeformPointsRef.current = [];
        freeformHoverPtRef.current = null;
        scheduleLiveDraw();
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const maxLayer = elements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const shape = buildShapeElement({
        pageId: page.id,
        shapeKind: 'freeform',
        position: { x: minX, y: minY },
        size: { width: Math.max(4, maxX - minX), height: Math.max(4, maxY - minY) },
        strokeColour: shapeStrokeColour,
        fillColour: shapeFillColour,
        strokeWidth: shapeStrokeWidth,
        opacity: shapeOpacity,
        layerOrder: maxLayer + 1,
        data: {
          points: pts.map((p) => ({ x: p.x - minX, y: p.y - minY })),
        },
      });
      freeformPointsRef.current = [];
      freeformHoverPtRef.current = null;
      scheduleLiveDraw();
      onCommitShape(shape);
    },
    [
      elements,
      isReadOnly,
      onCommitShape,
      page.id,
      scheduleLiveDraw,
      shapeFillColour,
      shapeOpacity,
      shapeStrokeColour,
      shapeStrokeWidth,
    ],
  );

  const clearTouchLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => () => clearTouchLongPress(), [clearTouchLongPress]);

  const resolveContextTarget = useCallback(
    (
      clientX: number,
      clientY: number,
      eventTarget: EventTarget | null,
      preferSelection = false,
    ): {
      pagePoint: Point2D;
      target: PageCanvasContextRequest['target'];
    } => {
      const el = eventTarget instanceof HTMLElement ? eventTarget : null;
      const instrEl = el?.closest?.('[data-instrument]') as HTMLElement | null;
      const pagePoint = toPagePoint(clientX, clientY, {});
      const instrKind = instrEl?.dataset.instrument;
      if (instrKind === 'ruler' || instrKind === 'protractor' || instrKind === 'compass') {
        return { pagePoint, target: { kind: 'instrument', instrument: instrKind } };
      }

      if (preferSelection && selectedElements.length > 0) {
        return { pagePoint, target: { kind: 'selection', elements: selectedElements } };
      }

      const objEl = el?.closest?.('[data-object-id]') as HTMLElement | null;
      const domObjId = objEl?.dataset.objectId ?? null;
      if (domObjId) {
        if (selectedSet.has(domObjId) && selectedElements.length > 0) {
          return { pagePoint, target: { kind: 'selection', elements: selectedElements } };
        }
        const hitObj = elements.find((item) => item.id === domObjId);
        if (hitObj) {
          const groupIds = new Set(expandSelectionWithGroups(new Set([hitObj.id]), elements));
          return {
            pagePoint,
            target: {
              kind: 'selection',
              elements: elements.filter((item) => groupIds.has(item.id)),
            },
          };
        }
      }

      if (selectedElements.length > 0) {
        const hitSelected = selectedElements.some((item) =>
          hitTestElement(item, pagePoint, 10 / zoom),
        );
        if (hitSelected) {
          return { pagePoint, target: { kind: 'selection', elements: selectedElements } };
        }
      }

      const orderedDesc = [...elements].sort((a, b) => b.layerOrder - a.layerOrder);
      const hit = orderedDesc.find((item) => hitTestElement(item, pagePoint, 10 / zoom));
      if (hit) {
        if (selectedSet.has(hit.id) && selectedElements.length > 0) {
          return { pagePoint, target: { kind: 'selection', elements: selectedElements } };
        }
        const groupIds = new Set(expandSelectionWithGroups(new Set([hit.id]), elements));
        return {
          pagePoint,
          target: {
            kind: 'selection',
            elements: elements.filter((item) => groupIds.has(item.id)),
          },
        };
      }

      return { pagePoint, target: { kind: 'empty' } };
    },
    [elements, selectedElements, selectedSet, toPagePoint, zoom],
  );

  const openCanvasContextMenu = useCallback(
    (
      clientX: number,
      clientY: number,
      source: ContextMenuInputSource,
      eventTarget: EventTarget | null,
      forcedInstrument?: 'ruler' | 'protractor' | 'compass',
      preferSelection = false,
    ): boolean => {
      if (!onResolveContextMenu) return false;
      const resolved = forcedInstrument
        ? {
            pagePoint: toPagePoint(clientX, clientY, {}),
            target: { kind: 'instrument' as const, instrument: forcedInstrument },
          }
        : resolveContextTarget(clientX, clientY, eventTarget, preferSelection);
      const req = onResolveContextMenu({
        clientX,
        clientY,
        pagePoint: resolved.pagePoint,
        source,
        target: resolved.target,
      });
      if (!req) return false;
      openMenu(req);
      return true;
    },
    [onResolveContextMenu, openMenu, resolveContextTarget, toPagePoint],
  );

  useEffect(() => {
    return registerArea('writing-panel', (x, y, source) => {
      if (!onResolveContextMenu) return null;
      const resolved = resolveContextTarget(x, y, null, source === 'keyboard');
      return onResolveContextMenu({
        clientX: x,
        clientY: y,
        pagePoint: resolved.pagePoint,
        source,
        target: resolved.target,
      });
    });
  }, [onResolveContextMenu, registerArea, resolveContextTarget]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onKbMenu = (ev: Event) => {
      const ce = ev as CustomEvent<{ handled: boolean }>;
      if (!onResolveContextMenu) return;
      const wrapper = pageWrapperRef.current;
      const targetEl = ev.target;
      let cx = Math.round(window.innerWidth / 2);
      let cy = Math.round(window.innerHeight / 2);
      if (wrapper && selectionBounds && selectedElements.length > 0) {
        const wr = wrapper.getBoundingClientRect();
        cx = Math.round(wr.left + (selectionBounds.x + selectionBounds.width / 2) * zoom);
        cy = Math.round(wr.top + (selectionBounds.y + selectionBounds.height / 2) * zoom);
      } else if (editingTextId && wrapper) {
        const editEl = elements.find((item) => item.id === editingTextId);
        if (editEl) {
          const wr = wrapper.getBoundingClientRect();
          cx = Math.round(wr.left + (editEl.position.x + 40) * zoom);
          cy = Math.round(wr.top + (editEl.position.y + 24) * zoom);
        }
      } else {
        const sr = scroller.getBoundingClientRect();
        cx = Math.round(sr.left + sr.width / 2);
        cy = Math.round(sr.top + sr.height / 2);
      }
      if (openCanvasContextMenu(cx, cy, 'keyboard', targetEl, undefined, true)) {
        ce.detail.handled = true;
        ev.preventDefault();
      }
    };
    scroller.addEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKbMenu);
    return () => scroller.removeEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKbMenu);
  }, [
    editingTextId,
    elements,
    onResolveContextMenu,
    openCanvasContextMenu,
    selectedElements.length,
    selectionBounds,
    zoom,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Black spot finder intercepts the next click/pen touch without drawing anything.
    if (isBlackSpotFinderArmed()) {
      e.preventDefault();
      e.stopPropagation();
      runBlackSpotInspection(e.clientX, e.clientY);
      return;
    }

    // Secondary mouse button or stylus barrel button must never draw, erase, select, or leave a dot.
    if (isSecondaryOrBarrelPointerDown(e)) return;

    const pointerType = (e.pointerType || 'mouse') as StrokeInputType;

    // Two-finger pinch & pan + single-finger 500ms long-press context menu
    if (pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, {
        clientX: e.clientX,
        clientY: e.clientY,
      });

      if (activeTouchesRef.current.size === 1 && !spacePressedRef.current) {
        clearTouchLongPress();
        const originTarget = e.target;
        const clientX = e.clientX;
        const clientY = e.clientY;
        const pId = e.pointerId;
        longPressOriginRef.current = {
          pointerId: pId,
          clientX,
          clientY,
          targetEl: originTarget,
        };
        longPressTimerRef.current = window.setTimeout(() => {
          clearTouchLongPress();
          cancelInProgressGesture();
          activeTouchesRef.current.clear();
          openCanvasContextMenu(clientX, clientY, 'touch', originTarget);
        }, 500);
      }

      if (activeTouchesRef.current.size === 2) {
        clearTouchLongPress();
        cancelInProgressGesture();
        gestureModeRef.current = 'pinch';
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY);
        pinchStateRef.current = {
          lastDist: Math.max(10, dist),
          lastMidX: (pts[0].clientX + pts[1].clientX) / 2,
          lastMidY: (pts[0].clientY + pts[1].clientY) / 2,
          currentZoom: zoom,
        };
        e.preventDefault();
        return;
      }
      if (activeTouchesRef.current.size > 2) {
        clearTouchLongPress();
        return;
      }
    }

    if (activePointerIdRef.current !== null) return;
    if (pointerType === 'mouse' && e.button !== 0 && e.button !== 5 && e.button !== 1) return;

    const scroller = scrollRef.current;
    const isHandGesture =
      spacePressedRef.current ||
      activeTool === 'hand' ||
      e.button === 1 ||
      (pointerType === 'touch' && !penOnlyMode && fingerAction === 'pan');

    if (isHandGesture && scroller) {
      e.preventDefault();
      pageWrapperRef.current?.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;
      gestureModeRef.current = 'pan';
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        scrollLeft: scroller.scrollLeft,
        scrollTop: scroller.scrollTop,
      };
      return;
    }

    // Presentation pointer, straight-line pointer & laser work even in read-only mode
    if (activeTool === 'pointer') {
      e.preventDefault();
      pageWrapperRef.current?.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;
      gestureModeRef.current = 'pointer';
      pointerSpotRef.current = toPagePoint(e.clientX, e.clientY, e);
      onPenActivityChange?.(true);
      scheduleLiveDraw();
      return;
    }

    if (activeTool === 'line-pointer') {
      e.preventDefault();
      pageWrapperRef.current?.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;
      gestureModeRef.current = 'line-pointer';
      const pt = toPagePoint(e.clientX, e.clientY, e);
      linePointerRef.current = { start: pt, end: pt };
      onPenActivityChange?.(true);
      scheduleLiveDraw();
      return;
    }

    if (activeTool === 'laser') {
      e.preventDefault();
      pageWrapperRef.current?.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;
      gestureModeRef.current = 'laser';
      const pt = toPagePoint(e.clientX, e.clientY, e);
      laserTrailRef.current.push({ x: pt.x, y: pt.y, time: Date.now() });
      onPenActivityChange?.(true);
      ensureLaserFadeLoop();
      return;
    }

    if (isReadOnly) return;
    if (pointerType === 'touch' && penOnlyMode) return;

    // Text tool: clicking empty space places a new text box right where clicked
    if (activeTool === 'text') {
      e.preventDefault();
      const pt = toPagePoint(e.clientX, e.clientY, e);
      onCreateTextBoxAt(pt);
      return;
    }

    if (editingTextId) {
      onStartTextEdit(null);
    }

    const isStylusEraser =
      pointerType === 'pen' && ((e.buttons & 32) !== 0 || e.button === 5);
    const isFingerEraser = pointerType === 'touch' && fingerAction === 'erase';
    const isFingerSelect = pointerType === 'touch' && fingerAction === 'select';
    const isErasing = isStylusEraser || isFingerEraser || activeTool === 'eraser';
    const isSelecting = !isErasing && (activeTool === 'select' || isFingerSelect);

    e.preventDefault();
    pageWrapperRef.current?.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    activeInputTypeRef.current = pointerType;
    onPenActivityChange?.(true);

    // 1. ERASER
    if (isErasing) {
      gestureModeRef.current = 'erase';
      baselineElementsRef.current = elements;
      workingElementsRef.current = elements;
      eraseDirtyRef.current = false;

      const pt = toPagePoint(e.clientX, e.clientY, e);
      lastErasePtRef.current = pt;
      updateEraserCursor(e.clientX, e.clientY, true);

      const step = applyEraserSegment(
        workingElementsRef.current,
        pt,
        pt,
        eraserSize / 2,
        eraserMode,
        eraserTarget,
      );
      if (step.removedIds.length > 0 || step.addedStrokes.length > 0) {
        const removedSet = new Set(step.removedIds);
        workingElementsRef.current = [
          ...workingElementsRef.current.filter((el) => !removedSet.has(el.id)),
          ...step.addedStrokes,
        ].sort((a, b) => a.layerOrder - b.layerOrder);
        eraseDirtyRef.current = true;
        scheduleStaticRedraw();
      }
      return;
    }

    // 2. SELECTION & TRANSFORM
    if (isSelecting) {
      const pt = toPagePoint(e.clientX, e.clientY, e);
      if (selectionBounds && selectedElements.length > 0 && !e.shiftKey) {
        const handleHit = hitTestSelectionHandle(pt, selectionBounds);
        if (handleHit) {
          gestureModeRef.current = 'transform';
          baselineElementsRef.current = elements;
          workingElementsRef.current = elements;
          const cx = selectionBounds.x + selectionBounds.width / 2;
          const cy = selectionBounds.y + selectionBounds.height / 2;
          transformStateRef.current = {
            kind: handleHit,
            startPt: pt,
            originBounds: { ...selectionBounds },
            targetOriginals: selectedElements,
            targetIdsSet: new Set(selectedIds),
            startAngleRad: Math.atan2(pt.y - cy, pt.x - cx),
            dirty: false,
          };
          setLiveSelBounds({ ...selectionBounds });
          return;
        }
      }

      gestureModeRef.current = 'select';
      selectPointsRef.current = [pt];
      selectModeRef.current = selectionMode;
      selectShiftRef.current = e.shiftKey;
      scheduleLiveDraw();
      return;
    }

    // 3. SHAPES
    if (activeTool === 'shape') {
      const rawPt = toPagePoint(e.clientX, e.clientY, e);
      if (activeShapeKind === 'freeform') {
        const pt = maybeSnapPoint(rawPt);
        const existing = freeformPointsRef.current;
        if (
          existing.length >= 3 &&
          Math.hypot(pt.x - existing[0].x, pt.y - existing[0].y) <= 14 / zoom
        ) {
          activePointerIdRef.current = null;
          if (pageWrapperRef.current?.hasPointerCapture(e.pointerId)) {
            pageWrapperRef.current.releasePointerCapture(e.pointerId);
          }
          commitFreeformPolygon(existing);
          return;
        }
        freeformPointsRef.current = [...existing, pt];
        freeformHoverPtRef.current = pt;
        activePointerIdRef.current = null;
        if (pageWrapperRef.current?.hasPointerCapture(e.pointerId)) {
          pageWrapperRef.current.releasePointerCapture(e.pointerId);
        }
        scheduleLiveDraw();
        return;
      }

      let startPt = maybeSnapPoint(rawPt);
      let startAnchor: ConnectorEndpointAnchor | null = null;
      if (activeShapeKind === 'connector') {
        const hit = findNearestShapePort(elements, rawPt, 24 / zoom);
        if (hit) {
          startPt = hit.point;
          startAnchor = hit.anchor;
        }
      }
      gestureModeRef.current = 'shape';
      shapeDraftRef.current = {
        kind: activeShapeKind,
        start: startPt,
        end: startPt,
        startAnchor,
        endAnchor: null,
        hoveredPortPoint: null,
      };
      scheduleLiveDraw();
      return;
    }

    // 4. PEN / HIGHLIGHTER DRAWING (zero-allocation typed-array buffer + One Euro filter)
    refreshCachedRects();
    gestureModeRef.current = 'draw';
    const nextTool: PenToolKind = activeTool === 'highlighter' ? 'highlighter' : penStyle;
    activeStrokeToolRef.current = nextTool;
    recognizedShapeRef.current = null;
    rulerEdgeLockRef.current = null;
    rulerStartCmRef.current = null;
    rulerStartPtRef.current = null;

    isPenDownSurfaceRef.current = true;
    inkDiagnostics.setPenDown(true);
    if (pageWrapperRef.current) {
      pageWrapperRef.current.style.userSelect = 'none';
    }

    const buf = activeStrokeBufferRef.current;
    buf.clear();
    predictedPointsRef.current = [];
    lastDrawnBufferIdxRef.current = 0;
    lastDrawHadIncrementalBaseRef.current = false;
    sawRawUpdateForStrokeRef.current = false;
    const liveCtx = getLiveCtx();
    if (liveCtx && liveCanvasRef.current) {
      liveCtx.save();
      liveCtx.setTransform(1, 0, 0, 1, 0, 0);
      liveCtx.clearRect(0, 0, liveCanvasRef.current.width, liveCanvasRef.current.height);
      liveCtx.restore();
    }

    lastLiveDirtyRectRef.current = null;
    const feel = writingFeelRef.current;
    const effectiveSmooth = smoothingLevelToAmount(
      feel.smoothing,
      nextTool === 'custom' && customPen ? customPen.smoothing : penSmoothing,
    );
    const filter = oneEuroFilterRef.current;
    filter.configure(effectiveSmooth);
    filter.reset();

    const wRect = cachedWrapperRectRef.current;
    const nowPerf = performance.now();
    const isPenInput = pointerType === 'pen';
    lastHoverPointerTypeRef.current = pointerType;
    if (pointerType !== activePointerKind) {
      setActivePointerKind(pointerType);
    }
    let px = wRect ? (e.clientX - wRect.left) / zoom : 0;
    let py = wRect ? (e.clientY - wRect.top) / zoom : 0;
    const pPress = isPenInput
      ? applyPressureFeelCurve(e.pressure && e.pressure > 0 ? e.pressure : 0.5, pressureFeel)
      : 0.5;
    const pTiltX = isPenInput ? e.tiltX ?? 0 : 0;
    const pTiltY = isPenInput ? e.tiltY ?? 0 : 0;
    const pTwist = isPenInput ? e.twist ?? 0 : 0;

    if (activeTool === 'pen' && ruler.visible) {
      const snap = snapPointToRuler(ruler, { x: px, y: py }, null, 20);
      if (snap) {
        rulerEdgeLockRef.current = snap.edge;
        rulerStartCmRef.current = snap.cmFromZero;
        rulerStartPtRef.current = snap.point;
        px = snap.point.x;
        py = snap.point.y;
        updateRulerReadout(
          e.clientX,
          e.clientY,
          `0.0 cm (mark ${snap.cmFromZero.toFixed(1)} cm)`,
        );
      }
    }

    const useFilter =
      feel.preset !== 'reference' &&
      feel.smoothing !== 'off' &&
      nextTool !== 'fineliner' &&
      rulerEdgeLockRef.current === null;
    filter.filter(px, py, nowPerf, useFilter);
    buf.push(filter.outX, filter.outY, pPress, pTiltX, pTiltY, pTwist, nowPerf);
    latestRawPointRef.current = { x: px, y: py };
    lastPointerEventTimeRef.current = e.nativeEvent.timeStamp || nowPerf;
    lastTrustedDrawEventRef.current = e.nativeEvent as PointerEvent;

    resetStillnessWatch({ x: px, y: py });
    if (feel.drawTiming === 'raw') {
      drawLiveImmediate();
    } else {
      scheduleLiveDraw();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pointerType = (e.pointerType || 'mouse') as StrokeInputType;

    if (
      pointerType === 'touch' &&
      longPressOriginRef.current &&
      longPressOriginRef.current.pointerId === e.pointerId
    ) {
      const orig = longPressOriginRef.current;
      if (Math.hypot(e.clientX - orig.clientX, e.clientY - orig.clientY) > 8) {
        clearTouchLongPress();
      }
    }

    // Two-finger pinch & pan
    if (pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, {
        clientX: e.clientX,
        clientY: e.clientY,
      });

      if (gestureModeRef.current === 'pinch' && activeTouchesRef.current.size === 2) {
        e.preventDefault();
        const scroller = scrollRef.current;
        const ps = pinchStateRef.current;
        if (!scroller || !ps) return;

        const pts = Array.from(activeTouchesRef.current.values());
        const newDist = Math.max(
          10,
          Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY),
        );
        const newMidX = (pts[0].clientX + pts[1].clientX) / 2;
        const newMidY = (pts[0].clientY + pts[1].clientY) / 2;

        scroller.scrollLeft -= newMidX - ps.lastMidX;
        scroller.scrollTop -= newMidY - ps.lastMidY;

        const ratio = newDist / ps.lastDist;
        const nextZoom = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, Math.round(ps.currentZoom * ratio * 100) / 100),
        );
        if (Math.abs(nextZoom - ps.currentZoom) >= 0.01) {
          onViewportChange(page.id, { zoom: nextZoom });
          ps.currentZoom = nextZoom;
          ps.lastDist = newDist;
        }
        ps.lastMidX = newMidX;
        ps.lastMidY = newMidY;
        return;
      }
    }

    // Hover rubber-band for freeform polygon
    if (activeTool === 'shape' && activeShapeKind === 'freeform' && freeformPointsRef.current.length > 0) {
      freeformHoverPtRef.current = maybeSnapPoint(toPagePoint(e.clientX, e.clientY, e));
      scheduleLiveDraw();
    }

    // Track hover pointer type (only updates React state on pen <-> mouse change) and draw hover pen tip marker
    if (pointerType !== lastHoverPointerTypeRef.current) {
      lastHoverPointerTypeRef.current = pointerType;
      setActivePointerKind(pointerType);
    }
    const hoverMarkerStyle =
      writingFeelRef.current.penTipMarker ??
      (writingFeelRef.current.cursorStyle === 'crosshair'
        ? 'crosshair'
        : writingFeelRef.current.cursorStyle === 'system'
          ? 'system'
          : 'dot-in-ring');
    if (
      gestureModeRef.current === 'none' &&
      !isReadOnly &&
      !spacePressedRef.current &&
      (activeTool === 'pen' || activeTool === 'highlighter') &&
      hoverMarkerStyle !== 'system' &&
      hoverMarkerStyle !== 'none' &&
      hoverMarkerStyle !== 'crosshair' &&
      (pointerType === 'pen' || writingFeelRef.current.applyCursorToMouse)
    ) {
      if (!cachedWrapperRectRef.current) refreshCachedRects();
      const wRect = cachedWrapperRectRef.current;
      if (wRect) {
        hoverPointRef.current = {
          x: (e.clientX - wRect.left) / zoom,
          y: (e.clientY - wRect.top) / zoom,
        };
        scheduleLiveDraw();
      }
    } else if (hoverPointRef.current !== null && gestureModeRef.current === 'none') {
      hoverPointRef.current = null;
      scheduleLiveDraw();
    }

    // Update hover eraser cursor
    const hoveringStylusEraser = pointerType === 'pen' && (e.buttons & 32) !== 0;
    if (
      (activeTool === 'eraser' || hoveringStylusEraser || gestureModeRef.current === 'erase') &&
      !spacePressedRef.current
    ) {
      updateEraserCursor(e.clientX, e.clientY, true);
    } else {
      updateEraserCursor(null, null, false);
    }

    if (activePointerIdRef.current !== e.pointerId) return;

    if (gestureModeRef.current === 'pan') {
      const scroller = scrollRef.current;
      const start = panStartRef.current;
      if (scroller && start) {
        e.preventDefault();
        scroller.scrollLeft = start.scrollLeft - (e.clientX - start.clientX);
        scroller.scrollTop = start.scrollTop - (e.clientY - start.clientY);
      }
      return;
    }

    if (gestureModeRef.current === 'pointer') {
      e.preventDefault();
      pointerSpotRef.current = toPagePoint(e.clientX, e.clientY, e);
      scheduleLiveDraw();
      return;
    }

    if (gestureModeRef.current === 'line-pointer' && linePointerRef.current) {
      e.preventDefault();
      linePointerRef.current = {
        ...linePointerRef.current,
        end: toPagePoint(e.clientX, e.clientY, e),
      };
      scheduleLiveDraw();
      return;
    }

    if (gestureModeRef.current === 'laser') {
      e.preventDefault();
      const pt = toPagePoint(e.clientX, e.clientY, e);
      laserTrailRef.current.push({ x: pt.x, y: pt.y, time: Date.now() });
      ensureLaserFadeLoop();
      return;
    }

    if (gestureModeRef.current === 'erase') {
      e.preventDefault();
      const nativeEvt = e.nativeEvent as PointerEvent;
      const events = nativeEvt.getCoalescedEvents?.();
      const list = events && events.length > 0 ? events : [e];
      let changed = false;

      for (const evt of list) {
        const pt = toPagePoint(evt.clientX, evt.clientY, evt);
        const prev = lastErasePtRef.current ?? pt;
        const step = applyEraserSegment(
          workingElementsRef.current,
          prev,
          pt,
          eraserSize / 2,
          eraserMode,
          eraserTarget,
        );
        lastErasePtRef.current = pt;
        if (step.removedIds.length > 0 || step.addedStrokes.length > 0) {
          const removedSet = new Set(step.removedIds);
          workingElementsRef.current = [
            ...workingElementsRef.current.filter((el) => !removedSet.has(el.id)),
            ...step.addedStrokes,
          ].sort((a, b) => a.layerOrder - b.layerOrder);
          changed = true;
        }
      }
      if (changed) {
        eraseDirtyRef.current = true;
        scheduleStaticRedraw();
      }
      return;
    }

    if (gestureModeRef.current === 'select') {
      e.preventDefault();
      const pt = toPagePoint(e.clientX, e.clientY, e);
      if (selectModeRef.current === 'lasso') {
        selectPointsRef.current.push(pt);
      } else {
        selectPointsRef.current = [selectPointsRef.current[0], pt];
      }
      scheduleLiveDraw();
      return;
    }

    if (gestureModeRef.current === 'transform' && transformStateRef.current) {
      e.preventDefault();
      const ts = transformStateRef.current;
      const pt = toPagePoint(e.clientX, e.clientY, e);
      let updated: PageElement[] = [];

      if (ts.kind === 'move') {
        let dx = pt.x - ts.startPt.x;
        let dy = pt.y - ts.startPt.y;
        if (snapToGrid) {
          const snappedX = snapValueToGrid(ts.originBounds.x + dx, GRID_SNAP_UNITS);
          const snappedY = snapValueToGrid(ts.originBounds.y + dy, GRID_SNAP_UNITS);
          dx = snappedX - ts.originBounds.x;
          dy = snappedY - ts.originBounds.y;
        }
        if (alignmentGuides) {
          const movedBox: BoundingBox = {
            ...ts.originBounds,
            x: ts.originBounds.x + dx,
            y: ts.originBounds.y + dy,
          };
          const res = computeAlignmentGuides(
            movedBox,
            baselineElementsRef.current,
            ts.targetIdsSet,
            6 / zoom,
          );
          dx += res.dx;
          dy += res.dy;
          setLiveGuides(res.guides);
        } else {
          setLiveGuides([]);
        }
        updated = moveElementsByDelta(ts.targetOriginals, dx, dy, baselineElementsRef.current);
        setLiveSelBounds({
          ...ts.originBounds,
          x: ts.originBounds.x + dx,
          y: ts.originBounds.y + dy,
        });
      } else if (ts.kind === 'rotate') {
        const cx = ts.originBounds.x + ts.originBounds.width / 2;
        const cy = ts.originBounds.y + ts.originBounds.height / 2;
        const currAngle = Math.atan2(pt.y - cy, pt.x - cx);
        let deltaRad = currAngle - ts.startAngleRad;
        if (e.shiftKey) {
          const deg = Math.round(((deltaRad * 180) / Math.PI) / 15) * 15;
          deltaRad = (deg * Math.PI) / 180;
        }
        updated = rotateElementsAroundCenter(
          ts.targetOriginals,
          { x: cx, y: cy },
          deltaRad,
          baselineElementsRef.current,
        );
        const targetMoved = updated.filter((u) => ts.targetIdsSet.has(u.id));
        setLiveSelBounds(getElementsBounds(targetMoved));
      } else {
        // Resize handles
        const ob = ts.originBounds;
        let x1 = ob.x;
        let y1 = ob.y;
        let x2 = ob.x + ob.width;
        let y2 = ob.y + ob.height;
        const dx = pt.x - ts.startPt.x;
        const dy = pt.y - ts.startPt.y;

        if (ts.kind.includes('w')) x1 = Math.min(x2 - 12, ob.x + dx);
        if (ts.kind.includes('e')) x2 = Math.max(x1 + 12, ob.x + ob.width + dx);
        if (ts.kind.includes('n')) y1 = Math.min(y2 - 12, ob.y + dy);
        if (ts.kind.includes('s')) y2 = Math.max(y1 + 12, ob.y + ob.height + dy);

        if (snapToGrid) {
          if (ts.kind.includes('w')) x1 = Math.min(x2 - 12, snapValueToGrid(x1, GRID_SNAP_UNITS));
          if (ts.kind.includes('e')) x2 = Math.max(x1 + 12, snapValueToGrid(x2, GRID_SNAP_UNITS));
          if (ts.kind.includes('n')) y1 = Math.min(y2 - 12, snapValueToGrid(y1, GRID_SNAP_UNITS));
          if (ts.kind.includes('s')) y2 = Math.max(y1 + 12, snapValueToGrid(y2, GRID_SNAP_UNITS));
        }

        const newBounds: BoundingBox = {
          x: x1,
          y: y1,
          width: Math.max(12, x2 - x1),
          height: Math.max(12, y2 - y1),
        };
        updated = scaleElementsFromBounds(
          ts.targetOriginals,
          ob,
          newBounds,
          baselineElementsRef.current,
        );
        setLiveSelBounds(newBounds);
      }

      ts.dirty = true;
      const updatedMap = new Map(updated.map((u) => [u.id, u]));
      workingElementsRef.current = baselineElementsRef.current
        .map((el) => updatedMap.get(el.id) ?? el)
        .sort((a, b) => a.layerOrder - b.layerOrder);
      scheduleStaticRedraw();
      return;
    }

    if (gestureModeRef.current === 'shape' && shapeDraftRef.current) {
      e.preventDefault();
      const rawPt = toPagePoint(e.clientX, e.clientY, e);
      const sd = shapeDraftRef.current;
      let endPt = maybeSnapPoint(rawPt);
      let endAnchor: ConnectorEndpointAnchor | null = null;
      let hoveredPort: Point2D | null = null;

      if (sd.kind === 'connector') {
        const hit = findNearestShapePort(elements, rawPt, 24 / zoom);
        if (hit) {
          endPt = hit.point;
          endAnchor = hit.anchor;
          hoveredPort = hit.point;
        }
      }

      sd.end = endPt;
      sd.endAnchor = endAnchor;
      sd.hoveredPortPoint = hoveredPort;
      scheduleLiveDraw();
      return;
    }

    if (gestureModeRef.current === 'draw') {
      e.preventDefault();
      if (!sawRawUpdateForStrokeRef.current) {
        ingestDrawPointerEvent(e.nativeEvent as PointerEvent);
      }
    }
  };

  // Hot path: ingest raw/coalesced/predicted pointer samples into preallocated typed-array buffer
  // Zero allocations per point, zero getBoundingClientRect(), zero React state updates.
  const ingestDrawPointerEvent = useCallback(
    (nativeEvt: PointerEvent) => {
      if (gestureModeRef.current !== 'draw') return;
      if (activePointerIdRef.current !== nativeEvt.pointerId) return;
      const wRect = cachedWrapperRectRef.current;
      if (!wRect) return;

      const buf = activeStrokeBufferRef.current;
      const filter = oneEuroFilterRef.current;
      const tool = activeStrokeToolRef.current;
      const feel = writingFeelRef.current;
      const useFilter =
        feel.preset !== 'reference' &&
        feel.smoothing !== 'off' &&
        tool !== 'fineliner' &&
        rulerEdgeLockRef.current === null;
      const isPenInput = nativeEvt.pointerType === 'pen';
      const nowPerf = performance.now();

      const coalesced =
        typeof nativeEvt.getCoalescedEvents === 'function'
          ? nativeEvt.getCoalescedEvents()
          : null;
      const count = coalesced && coalesced.length > 0 ? coalesced.length : 1;

      let latestRawX = 0;
      let latestRawY = 0;

      for (let i = 0; i < count; i += 1) {
        const evt = coalesced && coalesced.length > 0 ? coalesced[i] : nativeEvt;
        let px = (evt.clientX - wRect.left) / zoom;
        let py = (evt.clientY - wRect.top) / zoom;

        if (rulerEdgeLockRef.current && ruler.visible) {
          const snap = snapPointToRuler(ruler, { x: px, y: py }, rulerEdgeLockRef.current, 9999);
          if (snap) {
            px = snap.point.x;
            py = snap.point.y;
            if (i === count - 1) {
              const startPt = rulerStartPtRef.current;
              const lenCm = startPt
                ? Math.hypot(px - startPt.x, py - startPt.y) / UNITS_PER_CM
                : 0;
              const startMark = rulerStartCmRef.current ?? 0;
              updateRulerReadout(
                evt.clientX,
                evt.clientY,
                `${lenCm.toFixed(1)} cm (${startMark.toFixed(1)} → ${snap.cmFromZero.toFixed(1)} cm)`,
              );
            }
          }
        }

        const pr = isPenInput
          ? applyPressureFeelCurve(evt.pressure && evt.pressure > 0 ? evt.pressure : 0.5, pressureFeel)
          : 0.5;
        const tx = isPenInput ? evt.tiltX ?? 0 : 0;
        const ty = isPenInput ? evt.tiltY ?? 0 : 0;
        const tw = isPenInput ? evt.twist ?? 0 : 0;

        filter.filter(px, py, nowPerf + i * 0.1, useFilter);
        buf.push(filter.outX, filter.outY, pr, tx, ty, tw, nowPerf);
        latestRawX = px;
        latestRawY = py;
      }

      latestRawPointRef.current = { x: latestRawX, y: latestRawY };
      lastTrustedDrawEventRef.current = nativeEvt;
      if (buf.count > 0) {
        lastSamplePressureRef.current = buf.pressure[buf.count - 1];
      }

      const trailCfg = resolveTrailConfig(feel);
      const isReferenceFeel = feel.preset === 'reference';
      const activeToolNow = activeStrokeToolRef.current;
      const activeTrailCheck = getTrailStyleEligibility(
        trailCfg.enabled && !isReferenceFeel,
        trailCfg.style,
        activeToolNow,
        activeToolNow === 'highlighter' ? highlighterOpacity : penOpacity,
        activeInputTypeRef.current,
        penPressureSensitivity,
        effectivePerfMode,
        customPen,
      );

      // Visual-only trails (Hairline, Comet, Glow, Dots — never saved, off in Performance mode)
      if (
        trailCfg.enabled &&
        !isReferenceFeel &&
        isVisualOnlyTrailStyle(trailCfg.style) &&
        activeTrailCheck.allowed
      ) {
        const gTime = performance.now();
        glowTrailRef.current.push({
          x: latestRawX,
          y: latestRawY,
          time: gTime,
          width: activeToolNow === 'highlighter' ? highlighterWidth : penWidth,
        });
        const maxKeep =
          trailCfg.style === 'comet'
            ? getTrailCometMaxCount(trailCfg.length)
            : trailCfg.style === 'dots'
              ? getTrailDotMaxCount(trailCfg.length)
              : 64;
        if (glowTrailRef.current.length > maxKeep) {
          glowTrailRef.current.splice(0, glowTrailRef.current.length - maxKeep);
        }
      } else {
        glowTrailRef.current = [];
      }

      // Match-ink trail: short predicted tail scaled by trailLength with sharp-turn, slowdown & overshoot guards
      if (
        trailCfg.enabled &&
        !isReferenceFeel &&
        trailCfg.style === 'match-ink' &&
        activeTrailCheck.allowed &&
        typeof nativeEvt.getPredictedEvents === 'function'
      ) {
        const limits = getTrailPredictionLimits(trailCfg.length);
        const predicted = nativeEvt.getPredictedEvents();
        const predArr: Point2D[] = [];
        let suppress = false;
        let maxDistPage = (limits.maxDistPx * 0.7) / zoom;

        // Sharp curve (>28 deg) or slowdown (>40%) guard to prevent jump or overshoot
        if (buf.count >= 4) {
          const i3 = buf.count - 1;
          const i2 = buf.count - 2;
          const i1 = buf.count - 4;
          const v1x = buf.x[i2] - buf.x[i1];
          const v1y = buf.y[i2] - buf.y[i1];
          const v2x = buf.x[i3] - buf.x[i2];
          const v2y = buf.y[i3] - buf.y[i2];
          const len1 = Math.hypot(v1x, v1y);
          const len2 = Math.hypot(v2x, v2y);
          if (len1 > 0.6 && len2 > 0.4) {
            const cosAngle = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)));
            const angleDeg = (Math.acos(cosAngle) * 180) / Math.PI;
            const prevStep = len1 / 2;
            maxDistPage = Math.min(limits.maxDistPx / zoom, Math.max(4 / zoom, len2 * 1.5));
            if (angleDeg > 28 || len2 < prevStep * 0.6) {
              suppress = true;
            }
          }
        }

        if (!suppress && predicted.length > 0) {
          const maxHorizonMs = Math.min(
            limits.maxMs,
            Math.max(8, inkDiagnostics.getRecentAvgDelayMs()),
          );
          const baseTs = nativeEvt.timeStamp || 0;
          for (let i = 0; i < Math.min(limits.maxCount, predicted.length); i += 1) {
            const pe = predicted[i];
            if (baseTs > 0 && pe.timeStamp > baseTs && pe.timeStamp - baseTs > maxHorizonMs) {
              break;
            }
            const px = (pe.clientX - wRect.left) / zoom;
            const py = (pe.clientY - wRect.top) / zoom;
            if (Math.hypot(px - latestRawX, py - latestRawY) > maxDistPage) {
              break;
            }
            predArr.push({ x: px, y: py });
          }
        }
        predictedPointsRef.current = predArr;
      } else {
        predictedPointsRef.current = [];
      }

      lastPointerEventTimeRef.current = nativeEvt.timeStamp || nowPerf;
      if (shapeRecognition && rulerEdgeLockRef.current === null && activeTool === 'pen') {
        resetStillnessWatch({ x: latestRawX, y: latestRawY });
      }

      if (feel.drawTiming === 'raw') {
        drawLiveImmediate();
      } else {
        scheduleLiveDraw();
      }
    },
    [
      activeTool,
      drawLiveImmediate,
      effectivePerfMode,
      pressureFeel,
      resetStillnessWatch,
      ruler,
      scheduleLiveDraw,
      shapeRecognition,
      updateRulerReadout,
      zoom,
    ],
  );

  // Attach native pointerrawupdate listener where supported (bypasses vsync event coalescing delay)
  useEffect(() => {
    const wrapper = pageWrapperRef.current;
    if (!wrapper || !('onpointerrawupdate' in window)) return;
    const onRaw = (ev: Event) => {
      if (gestureModeRef.current !== 'draw') return;
      sawRawUpdateForStrokeRef.current = true;
      ingestDrawPointerEvent(ev as PointerEvent);
    };
    wrapper.addEventListener('pointerrawupdate', onRaw, { passive: true });
    return () => {
      wrapper.removeEventListener('pointerrawupdate', onRaw);
    };
  }, [ingestDrawPointerEvent]);

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (e.pointerType === 'touch') {
      if (longPressOriginRef.current?.pointerId === e.pointerId) {
        clearTouchLongPress();
      }
      activeTouchesRef.current.delete(e.pointerId);
      if (gestureModeRef.current === 'pinch' && activeTouchesRef.current.size < 2) {
        pinchStateRef.current = null;
        gestureModeRef.current = 'none';
      }
    }

    if (activePointerIdRef.current !== e.pointerId) return;

    const wrapper = pageWrapperRef.current;
    const live = liveCanvasRef.current;
    if (wrapper && wrapper.hasPointerCapture(e.pointerId)) {
      wrapper.releasePointerCapture(e.pointerId);
    }

    const mode = gestureModeRef.current;
    gestureModeRef.current = 'none';
    activePointerIdRef.current = null;
    panStartRef.current = null;
    lastErasePtRef.current = null;
    clearStillTimer();
    updateRulerReadout(null, null, null);
    onPenActivityChange?.(false);

    if (mode === 'pointer') {
      pointerSpotRef.current = null;
      scheduleLiveDraw();
      return;
    }

    if (mode === 'line-pointer') {
      linePointerRef.current = null;
      scheduleLiveDraw();
      return;
    }

    if (mode === 'laser') {
      ensureLaserFadeLoop();
      return;
    }

    if (mode === 'erase') {
      updateEraserCursor(e.clientX, e.clientY, activeTool === 'eraser');
      if (cancelled) {
        workingElementsRef.current = baselineElementsRef.current;
        eraseDirtyRef.current = false;
        scheduleStaticRedraw();
        return;
      }
      if (eraseDirtyRef.current) {
        eraseDirtyRef.current = false;
        const baseMap = new Map(baselineElementsRef.current.map((el) => [el.id, el]));
        const workMap = new Map(workingElementsRef.current.map((el) => [el.id, el]));
        const removed = baselineElementsRef.current.filter((el) => !workMap.has(el.id));
        const added = workingElementsRef.current.filter(
          (el): el is StrokeElement => !baseMap.has(el.id) && el.type === 'stroke',
        );
        if (removed.length > 0 || added.length > 0) {
          onCommitErase(removed, added);
        }
      }
      return;
    }

    if (mode === 'transform') {
      const ts = transformStateRef.current;
      transformStateRef.current = null;
      setLiveGuides([]);
      setLiveSelBounds(null);

      if (cancelled || !ts || !ts.dirty) {
        workingElementsRef.current = baselineElementsRef.current;
        scheduleStaticRedraw();
        return;
      }

      const workMap = new Map(workingElementsRef.current.map((el) => [el.id, el]));
      const changedOld: PageElement[] = [];
      const changedNew: PageElement[] = [];
      for (const orig of baselineElementsRef.current) {
        const next = workMap.get(orig.id);
        if (next && next !== orig) {
          changedOld.push(orig);
          changedNew.push(next);
        }
      }
      if (changedOld.length > 0) {
        const label =
          ts.kind === 'move' ? 'Move selection' : ts.kind === 'rotate' ? 'Rotate selection' : 'Resize selection';
        onUpdateElements(changedOld, changedNew, label);
      }
      return;
    }

    if (mode === 'select') {
      const pts = selectPointsRef.current;
      const selMode = selectModeRef.current;
      const additive = selectShiftRef.current;
      selectPointsRef.current = [];
      if (live) live.getContext('2d')?.clearRect(0, 0, live.width, live.height);

      if (cancelled || pts.length === 0) return;

      const start = pts[0];
      const end = pts[pts.length - 1];
      let maxSpread = 0;
      for (const p of pts) {
        maxSpread = Math.max(maxSpread, Math.hypot(p.x - start.x, p.y - start.y));
      }

      let pickedIds: string[] = [];
      if (maxSpread < 6 / zoom) {
        // Click select (topmost hit element)
        const orderedDesc = [...elements].sort((a, b) => b.layerOrder - a.layerOrder);
        const hit = orderedDesc.find((el) => hitTestElement(el, start, 8 / zoom));
        if (hit) {
          const hitGroupIds = expandSelectionWithGroups(new Set([hit.id]), elements);
          if (additive) {
            const next = new Set(selectedIds);
            const allPresent = hitGroupIds.every((id) => next.has(id));
            if (allPresent) hitGroupIds.forEach((id) => next.delete(id));
            else hitGroupIds.forEach((id) => next.add(id));
            pickedIds = Array.from(next);
          } else {
            pickedIds = hitGroupIds;
          }
        } else if (additive) {
          pickedIds = selectedIds;
        }
      } else if (selMode === 'lasso') {
        const ids = selectByLasso(elements, pts);
        pickedIds = additive ? Array.from(new Set([...selectedIds, ...ids])) : ids;
      } else {
        const rect: BoundingBox = {
          x: Math.min(start.x, end.x),
          y: Math.min(start.y, end.y),
          width: Math.abs(end.x - start.x),
          height: Math.abs(end.y - start.y),
        };
        const ids = selectByRect(elements, rect);
        pickedIds = additive ? Array.from(new Set([...selectedIds, ...ids])) : ids;
      }

      onSelectIds(pickedIds);
      return;
    }

    if (mode === 'shape') {
      const sd = shapeDraftRef.current;
      shapeDraftRef.current = null;
      if (live) live.getContext('2d')?.clearRect(0, 0, live.width, live.height);
      if (cancelled || !sd) return;
      const dist = Math.hypot(sd.end.x - sd.start.x, sd.end.y - sd.start.y);
      if (dist < 6) return;

      const maxLayer = elements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
      const shape = buildDraftShape(sd.kind, sd.start, sd.end, sd.startAnchor, sd.endAnchor);
      shape.layerOrder = maxLayer + 1;
      onCommitShape(shape);
      return;
    }

    if (mode === 'draw') {
      if (liveRafRef.current !== null) {
        cancelAnimationFrame(liveRafRef.current);
        liveRafRef.current = null;
      }
      const buf = activeStrokeBufferRef.current;
      const points = !cancelled && buf.count > 0 ? buf.materializeAll() : [];
      // Flush exact raw final point at pen-up so committed ink matches the final stylus position
      const finalRaw = latestRawPointRef.current;
      if (!cancelled && finalRaw && points.length > 0) {
        const lastP = points[points.length - 1];
        if (Math.hypot(finalRaw.x - lastP.x, finalRaw.y - lastP.y) > 0.2) {
          points.push({
            x: finalRaw.x,
            y: finalRaw.y,
            pressure: lastP.pressure,
            tiltX: lastP.tiltX,
            tiltY: lastP.tiltY,
            twist: lastP.twist,
            time: performance.now(),
          });
        }
      }
      buf.clear();
      predictedPointsRef.current = [];
      lastDrawnBufferIdxRef.current = 0;
      lastDrawHadIncrementalBaseRef.current = false;
      lastLiveDirtyRectRef.current = null;
      latestRawPointRef.current = null;
      lastTrustedDrawEventRef.current = null;
      isPenDownSurfaceRef.current = false;
      inkDiagnostics.setPenDown(false);
      if (pageWrapperRef.current) {
        pageWrapperRef.current.style.userSelect = '';
      }

      const recognized = recognizedShapeRef.current;
      recognizedShapeRef.current = null;
      rulerEdgeLockRef.current = null;
      rulerStartCmRef.current = null;
      rulerStartPtRef.current = null;

      const liveCtx = getLiveCtx();
      if (live && liveCtx) {
        liveCtx.save();
        liveCtx.setTransform(1, 0, 0, 1, 0, 0);
        liveCtx.clearRect(0, 0, live.width, live.height);
        liveCtx.restore();
      }
      // Every trail clears cleanly on pen-up / cancel
      glowTrailRef.current = [];
      if (glowFadeRafRef.current !== null) {
        cancelAnimationFrame(glowFadeRafRef.current);
        glowFadeRafRef.current = null;
      }

      if (!cancelled && points.length > 0) {
        const maxLayer = elements.reduce((max, el) => Math.max(max, el.layerOrder), 0);
        const tool = activeStrokeToolRef.current;
        const isHl = tool === 'highlighter';
        const stroke = buildStrokeElement(
          page.id,
          points,
          tool,
          isHl ? highlighterColour : penColour,
          isHl ? highlighterWidth : penWidth,
          isHl ? highlighterOpacity : penOpacity,
          maxLayer + 1,
          {
            smoothing: tool === 'custom' && customPen ? customPen.smoothing : penSmoothing,
            pressureSensitivity: penPressureSensitivity,
            inputType: activeInputTypeRef.current,
            nibAngleDeg: tool === 'calligraphy' ? calligraphyNibAngleDeg : undefined,
            customParams: tool === 'custom' ? customPen : undefined,
            pressureFeel,
          },
        );

        if (recognized && !isHl) {
          recognized.layerOrder = maxLayer + 1;
          onCommitRecognizedShape(stroke, recognized);
        } else {
          // O(1) commit: stamp directly onto cached layer canvas so existing strokes are NEVER redrawn!
          const targetCanvas = isHl ? highlighterCanvasRef.current : staticCanvasRef.current;
          const tCtx = targetCanvas?.getContext('2d');
          const vr = visRectRef.current;
          const dpr = getEffectiveDpr(vr.width, vr.height);
          if (targetCanvas && tCtx) {
            appendStrokeToCanvas(
              tCtx,
              stroke,
              page,
              targetCanvas.width,
              targetCanvas.height,
              dpr * zoom,
              vr.left,
              vr.top,
              dpr,
              {
                useDirectAlphaForHighlighter: true,
                performanceMode: effectivePerfMode,
              },
            );
            pendingAppendedStrokeIdsRef.current.add(stroke.id);
          }
          onCommitStroke(stroke);
        }
      }
    }
  };

  // Double-click finishes freeform polygon
  const handleDoubleClick = () => {
    if (activeTool === 'shape' && activeShapeKind === 'freeform' && freeformPointsRef.current.length >= 3) {
      commitFreeformPolygon(freeformPointsRef.current);
    }
  };

  // Ctrl + wheel / trackpad pinch zoom centered on pointer
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();

    const scroller = scrollRef.current;
    const wrapper = pageWrapperRef.current;
    if (!scroller || !wrapper) return;

    const factor = Math.exp(-e.deltaY * 0.003);
    const nextZoom = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Math.round(zoom * factor * 100) / 100),
    );
    if (nextZoom === zoom) return;

    const sRect = scroller.getBoundingClientRect();
    const wRect = wrapper.getBoundingClientRect();
    const pointerInPageX = (e.clientX - wRect.left) / zoom;
    const pointerInPageY = (e.clientY - wRect.top) / zoom;
    const pointerInScrollerX = e.clientX - sRect.left;
    const pointerInScrollerY = e.clientY - sRect.top;

    onViewportChange(page.id, { zoom: nextZoom });

    requestAnimationFrame(() => {
      const nextWRect = wrapper.getBoundingClientRect();
      const currentOffsetX = nextWRect.left - sRect.left + scroller.scrollLeft;
      const currentOffsetY = nextWRect.top - sRect.top + scroller.scrollTop;
      const nextScrollLeft = Math.max(0, currentOffsetX + pointerInPageX * nextZoom - pointerInScrollerX);
      const nextScrollTop = Math.max(0, currentOffsetY + pointerInPageY * nextZoom - pointerInScrollerY);
      scroller.scrollLeft = nextScrollLeft;
      scroller.scrollTop = nextScrollTop;
      scheduleStaticRedraw();
    });
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    scheduleStaticRedraw();
    onViewportChange(page.id, {
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    });
  };

  const wantsCustomCursorForActiveInput =
    (activeTool === 'pen' || activeTool === 'highlighter') &&
    (activePointerKind === 'pen' || writingFeel.applyCursorToMouse);

  const cursorStyle = spacePressed || activeTool === 'hand'
    ? gestureModeRef.current === 'pan'
      ? 'grabbing'
      : 'grab'
    : activeTool === 'pointer' || activeTool === 'laser'
      ? 'none'
      : activeTool === 'line-pointer'
        ? 'default'
        : isReadOnly
          ? 'not-allowed'
          : activeTool === 'eraser'
            ? 'none'
            : activeTool === 'text'
              ? 'text'
              : activeTool === 'select'
                ? 'default'
                : activeTool === 'pen' || activeTool === 'highlighter'
                  ? effectiveMarkerStyle === 'crosshair'
                    ? 'crosshair'
                    : effectiveMarkerStyle === 'system'
                      ? 'default'
                      : effectiveMarkerStyle === 'none'
                        ? 'none'
                        : wantsCustomCursorForActiveInput && usesCanvasMarker
                          ? 'none'
                          : 'default'
                  : 'default';

  const hasElements = elements.length > 0;
  const isObjectMode = activeTool === 'select' || activeTool === 'text';

  const textElements = useMemo(
    () =>
      elements
        .filter((e): e is TextElement => e.type === 'text')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );
  const equationElements = useMemo(
    () =>
      elements
        .filter((e): e is EquationElement => e.type === 'equation')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );
  const bookmarkElements = useMemo(
    () =>
      elements
        .filter((e): e is BookmarkElement => e.type === 'bookmark')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );
  const pageBreakElements = useMemo(
    () =>
      elements
        .filter((e): e is PageBreakElement => e.type === 'page-break')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );

  const printoutElements = useMemo(
    () =>
      elements
        .filter((e): e is PrintoutElement => e.type === 'printout')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );
  const imageElements = useMemo(
    () =>
      elements
        .filter((e): e is ImageElement => e.type === 'image')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );
  const mediaElements = useMemo(
    () =>
      elements
        .filter((e): e is MediaElement => e.type === 'media')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );
  const attachmentElements = useMemo(
    () =>
      elements
        .filter((e): e is AttachmentElement => e.type === 'attachment')
        .sort((a, b) => a.layerOrder - b.layerOrder),
    [elements],
  );

  const handleCanvasDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (isReadOnly) return;
    if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!fileDragOver) setFileDragOver(true);
    }
  };

  const handleCanvasDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setFileDragOver(false);
    }
  };

  const handleCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    setFileDragOver(false);
    if (isReadOnly) return;
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    const wrapper = pageWrapperRef.current;
    let dropPt: Point2D | undefined;
    if (wrapper) {
      const rect = wrapper.getBoundingClientRect();
      dropPt = {
        x: Math.max(16, Math.round((e.clientX - rect.left) / zoom)),
        y: Math.max(16, Math.round((e.clientY - rect.top) / zoom)),
      };
    }
    onDropFiles(files, dropPt);
  };

  return (
    <div
      ref={scrollRef}
      data-context-area="writing-panel"
      onScroll={handleScroll}
      onWheel={handleWheel}
      onDragOver={handleCanvasDragOver}
      onDragLeave={handleCanvasDragLeave}
      onDrop={handleCanvasDrop}
      onContextMenu={(e) => {
        if (isPenDownSurfaceRef.current) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (isNativeEditableContextTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        openCanvasContextMenu(e.clientX, e.clientY, 'mouse', e.target);
      }}
      onDragStart={(e) => {
        if (isPenDownSurfaceRef.current) {
          e.preventDefault();
        }
      }}
      className="relative flex-1 overflow-auto bg-[var(--ink-desk)] p-2 sm:p-5 2xl:p-6 focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)] focus-visible:outline-offset-[-2px]"
      tabIndex={0}
      aria-label={`Canvas workspace for ${page.title}`}
    >
      {fileDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink-accent)]/12">
          <div className="rounded-2xl border-2 border-dashed border-[var(--ink-accent)] bg-[var(--ink-surface)] px-6 py-4 text-sm font-semibold text-[var(--ink-accent)] shadow-xl">
            Drop images, audio, video, PDF, or documents onto “{page.title}”
          </div>
        </div>
      )}
      <div className="mx-auto flex min-h-full items-start justify-center">
        <div
          ref={pageWrapperRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishGesture(e, false)}
          onPointerCancel={(e) => finishGesture(e, true)}
          onPointerLeave={() => {
            updateEraserCursor(null, null, false);
            predictedPointsRef.current = [];
            glowTrailRef.current = [];
            if (glowFadeRafRef.current !== null) {
              cancelAnimationFrame(glowFadeRafRef.current);
              glowFadeRafRef.current = null;
            }
            hoverPointRef.current = null;
            if (gestureModeRef.current === 'none') {
              lastLiveDirtyRectRef.current = null;
              const live = liveCanvasRef.current;
              if (live) {
                const lctx = live.getContext('2d', { alpha: true });
                if (lctx) {
                  lctx.save();
                  lctx.setTransform(1, 0, 0, 1, 0, 0);
                  lctx.clearRect(0, 0, live.width, live.height);
                  lctx.restore();
                }
              }
            }
          }}
          onPointerOut={() => {
            if (gestureModeRef.current === 'none') {
              predictedPointsRef.current = [];
              glowTrailRef.current = [];
              hoverPointRef.current = null;
            }
          }}
          onDoubleClick={handleDoubleClick}
          className="isolate relative shrink-0 overflow-hidden shadow-[0_4px_24px_rgba(15,23,42,0.12)] ring-1 ring-black/10"
          style={{
            width: `${displayWidth}px`,
            height: `${displayHeight}px`,
            backgroundColor: validatedPaperColour,
            cursor: cursorStyle,
            touchAction: isObjectMode || activeTool === 'hand' ? 'pan-x pan-y' : 'none',
          }}
        >
          {/* Layer 1: Paper & template pattern (pure CSS/SVG — never a canvas) */}
          <PaperBackground
            page={page}
            width={dims.width}
            height={dims.height}
            zoom={zoom}
          />

          {/* Layer 2: Inserted Objects (Printouts, Images, Media, Attachments, Text, Equations, Bookmarks, Page breaks) */}
          <div
            data-ink-layer="objects"
            className="pointer-events-none absolute top-0 left-0 z-10"
            style={{
              width: `${dims.width}px`,
              height: `${dims.height}px`,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
            }}
          >
            {printoutElements.map((po) => (
              <PrintoutItem
                key={po.id}
                element={po}
                zoom={zoom}
                activeTool={activeTool}
                isSelected={selectedSet.has(po.id)}
                isReadOnly={isReadOnly}
                snapToGrid={snapToGrid}
                gridSize={GRID_SNAP_UNITS}
                onSelect={(id, additive) => {
                  onStartTextEdit(null);
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onUpdateGeometry={(orig, nextPos, nextSize, label) =>
                  onUpdateElements(
                    [orig],
                    [{ ...orig, position: nextPos, size: nextSize, updatedAt: Date.now() }],
                    label,
                  )
                }
                onDelete={onDeleteObjectElement}
              />
            ))}

            {imageElements.map((imgEl) => (
              <ImageItem
                key={imgEl.id}
                element={imgEl}
                zoom={zoom}
                activeTool={activeTool}
                isSelected={selectedSet.has(imgEl.id)}
                isReadOnly={isReadOnly}
                snapToGrid={snapToGrid}
                gridSize={GRID_SNAP_UNITS}
                onSelect={(id, additive) => {
                  onStartTextEdit(null);
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onCropImage={onCropImage}
                onOpenInViewer={onOpenImageInViewer}
                onUpdateGeometry={(orig, nextPos, nextSize, label) =>
                  onUpdateElements(
                    [orig],
                    [{ ...orig, position: nextPos, size: nextSize, updatedAt: Date.now() }],
                    label,
                  )
                }
                onDelete={onDeleteObjectElement}
              />
            ))}

            {mediaElements.map((med) => (
              <MediaItem
                key={med.id}
                element={med}
                zoom={zoom}
                activeTool={activeTool}
                isSelected={selectedSet.has(med.id)}
                isReadOnly={isReadOnly}
                snapToGrid={snapToGrid}
                gridSize={GRID_SNAP_UNITS}
                onSelect={(id, additive) => {
                  onStartTextEdit(null);
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onUpdateGeometry={(orig, nextPos, nextSize, label) =>
                  onUpdateElements(
                    [orig],
                    [{ ...orig, position: nextPos, size: nextSize, updatedAt: Date.now() }],
                    label,
                  )
                }
                onDelete={onDeleteObjectElement}
              />
            ))}

            {attachmentElements.map((att) => (
              <AttachmentItem
                key={att.id}
                element={att}
                zoom={zoom}
                activeTool={activeTool}
                isSelected={selectedSet.has(att.id)}
                isReadOnly={isReadOnly}
                snapToGrid={snapToGrid}
                gridSize={GRID_SNAP_UNITS}
                onSelect={(id, additive) => {
                  onStartTextEdit(null);
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onPreviewAttachment={onPreviewAttachment}
                onInsertPdfAsPrintouts={onInsertPdfAsPrintouts}
                onUpdatePosition={(orig, nextPos) =>
                  onUpdateElements(
                    [orig],
                    [{ ...orig, position: nextPos, updatedAt: Date.now() }],
                    'Move attachment',
                  )
                }
                onDelete={onDeleteObjectElement}
              />
            ))}

            {pageBreakElements.map((pb) => (
              <PageBreakItem
                key={pb.id}
                element={pb}
                pageWidth={dims.width}
                zoom={zoom}
                activeTool={activeTool}
                isSelected={selectedSet.has(pb.id)}
                isReadOnly={isReadOnly}
                onSelect={(id, additive) => {
                  onStartTextEdit(null);
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onUpdatePageBreak={(orig, next, label) => onUpdateElements([orig], [next], label)}
                onDelete={onDeleteObjectElement}
              />
            ))}

            {textElements.map((tb) => (
              <TextBoxItem
                key={tb.id}
                element={tb}
                zoom={zoom}
                darkPaper={darkPaper}
                isSelected={selectedSet.has(tb.id)}
                isEditing={editingTextId === tb.id}
                activeTool={activeTool}
                isReadOnly={isReadOnly}
                snapToGrid={snapToGrid}
                gridSize={GRID_SNAP_UNITS}
                findQuery={findQuery}
                onSelect={(id, additive) => {
                  if (editingTextId && editingTextId !== id) {
                    onStartTextEdit(null);
                  }
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onStartEdit={(id) => onStartTextEdit(id)}
                onStopEdit={() => onStartTextEdit(null)}
                onCommitContent={onCommitTextContent}
                onUpdateGeometry={(orig, nextPos, nextSize, label) =>
                  onUpdateElements(
                    [orig],
                    [{ ...orig, position: nextPos, size: nextSize, updatedAt: Date.now() }],
                    label,
                  )
                }
                onDeleteElement={onDeleteObjectElement}
                onRegisterHandle={onRegisterTextHandle}
                onEditorSelectionChange={onEditorSelectionChange}
                onRequestUndo={onRequestUndo}
                onRequestRedo={onRequestRedo}
              />
            ))}

            {equationElements.map((eq) => (
              <EquationItem
                key={eq.id}
                element={eq}
                zoom={zoom}
                darkPaper={darkPaper}
                isSelected={selectedSet.has(eq.id)}
                activeTool={activeTool}
                isReadOnly={isReadOnly}
                snapToGrid={snapToGrid}
                gridSize={GRID_SNAP_UNITS}
                onSelect={(id, additive) => {
                  onStartTextEdit(null);
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onEditEquation={onEditEquation}
                onUpdateGeometry={(orig, nextPos, nextSize, nextFontSize, label) =>
                  onUpdateElements(
                    [orig],
                    [
                      {
                        ...orig,
                        position: nextPos,
                        size: nextSize,
                        fontSize: nextFontSize,
                        updatedAt: Date.now(),
                      },
                    ],
                    label,
                  )
                }
                onDeleteElement={onDeleteObjectElement}
              />
            ))}

            {bookmarkElements.map((bm) => (
              <BookmarkItem
                key={bm.id}
                element={bm}
                zoom={zoom}
                activeTool={activeTool}
                isSelected={selectedSet.has(bm.id)}
                isReadOnly={isReadOnly}
                snapToGrid={snapToGrid}
                gridSize={GRID_SNAP_UNITS}
                onSelect={(id, additive) => {
                  onStartTextEdit(null);
                  if (additive) {
                    const next = new Set(selectedIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    onSelectIds(Array.from(next));
                  } else {
                    onSelectIds([id]);
                  }
                }}
                onUpdateBookmark={(orig, next, label) => onUpdateElements([orig], [next], label)}
                onDelete={onDeleteObjectElement}
              />
            ))}
          </div>

          {/* Layer 3a: Highlighter layer (sits above text & objects; alpha blended inside canvas — no CSS mix-blend-mode) */}
          <canvas
            key={`hl-${canvasRemountKey}`}
            ref={highlighterCanvasRef}
            data-ink-layer="highlighter"
            className="pointer-events-none absolute z-20 block bg-transparent"
          />

          {/* Layer 3b: Static ink strokes & shapes */}
          <canvas
            key={`st-${canvasRemountKey}`}
            ref={staticCanvasRef}
            data-ink-layer="static"
            className="pointer-events-none absolute z-[25] block bg-transparent"
          />

          {/* Layer 3c: Live ink stroke / pen tip marker / shape preview / selection marquee / laser */}
          <canvas
            key={`live-${canvasRemountKey}-${writingFeel.desynchronized ? 'desync' : 'std'}`}
            ref={liveCanvasRef}
            data-ink-layer="live"
            style={{
              touchAction: 'none',
              pointerEvents: isObjectMode ? 'none' : 'auto',
              cursor: cursorStyle,
              backgroundColor: 'transparent',
            }}
            className="absolute z-30 block bg-transparent"
            aria-label={`Drawing surface for ${page.title}`}
          />

          {/* Selection bounding box, handles & alignment guides (non-interactive SVG overlay) */}
          {(selectionBounds || liveGuides.length > 0) && (
            <svg
              data-ink-layer="selection-svg"
              width={displayWidth}
              height={displayHeight}
              viewBox={`0 0 ${dims.width} ${dims.height}`}
              className="pointer-events-none absolute inset-0 z-[35] overflow-visible"
            >
              {/* Smart alignment guides */}
              {liveGuides.map((g, i) =>
                g.orientation === 'vertical' ? (
                  <line
                    key={`vg-${i}`}
                    x1={g.pos}
                    y1={0}
                    x2={g.pos}
                    y2={dims.height}
                    stroke="#EA580C"
                    strokeWidth={1 / zoom}
                    strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                  />
                ) : (
                  <line
                    key={`hg-${i}`}
                    x1={0}
                    y1={g.pos}
                    x2={dims.width}
                    y2={g.pos}
                    stroke="#EA580C"
                    strokeWidth={1 / zoom}
                    strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                  />
                ),
              )}

              {/* Selection bounding frame & resize/rotate handles */}
              {selectionBounds && !isReadOnly && (
                <g>
                  <rect
                    x={selectionBounds.x}
                    y={selectionBounds.y}
                    width={selectionBounds.width}
                    height={selectionBounds.height}
                    fill="rgba(34, 83, 200, 0.04)"
                    stroke="#2253C8"
                    strokeWidth={1.5 / zoom}
                    strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                  />
                  {/* Rotation stem & handle */}
                  <line
                    x1={selectionBounds.x + selectionBounds.width / 2}
                    y1={selectionBounds.y}
                    x2={selectionBounds.x + selectionBounds.width / 2}
                    y2={selectionBounds.y - 24 / zoom}
                    stroke="#2253C8"
                    strokeWidth={1.2 / zoom}
                  />
                  <circle
                    cx={selectionBounds.x + selectionBounds.width / 2}
                    cy={selectionBounds.y - 24 / zoom}
                    r={5 / zoom}
                    fill="#FFFFFF"
                    stroke="#2253C8"
                    strokeWidth={1.6 / zoom}
                  />
                  {/* 8 resize handles */}
                  {[
                    [selectionBounds.x, selectionBounds.y],
                    [selectionBounds.x + selectionBounds.width / 2, selectionBounds.y],
                    [selectionBounds.x + selectionBounds.width, selectionBounds.y],
                    [selectionBounds.x + selectionBounds.width, selectionBounds.y + selectionBounds.height / 2],
                    [selectionBounds.x + selectionBounds.width, selectionBounds.y + selectionBounds.height],
                    [selectionBounds.x + selectionBounds.width / 2, selectionBounds.y + selectionBounds.height],
                    [selectionBounds.x, selectionBounds.y + selectionBounds.height],
                    [selectionBounds.x, selectionBounds.y + selectionBounds.height / 2],
                  ].map(([hx, hy], idx) => (
                    <rect
                      key={idx}
                      x={hx - 4 / zoom}
                      y={hy - 4 / zoom}
                      width={8 / zoom}
                      height={8 / zoom}
                      rx={1.5 / zoom}
                      fill="#FFFFFF"
                      stroke="#2253C8"
                      strokeWidth={1.5 / zoom}
                    />
                  ))}
                </g>
              )}
            </svg>
          )}

          {/* Mathematical Measuring Instruments: Ruler, Protractor, Compass */}
          <InstrumentsOverlay
            zoom={zoom}
            ruler={ruler}
            protractor={protractor}
            compass={compass}
            isReadOnly={isReadOnly}
            onRulerChange={onRulerChange}
            onProtractorChange={onProtractorChange}
            onCompassChange={onCompassChange}
            onOpenInstrumentContextMenu={(instrument, cx, cy, src) => {
              openCanvasContextMenu(cx, cy, src, null, instrument);
            }}
            onDrawProtractorRay={(start, end, includeBaseline, baselineEnd) => {
              const maxLayer = elements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
              const created: PageElement[] = [];
              if (includeBaseline && baselineEnd) {
                created.push(
                  buildShapeElement({
                    pageId: page.id,
                    shapeKind: 'line',
                    position: {
                      x: Math.min(start.x, baselineEnd.x),
                      y: Math.min(start.y, baselineEnd.y),
                    },
                    size: {
                      width: Math.max(1, Math.abs(baselineEnd.x - start.x)),
                      height: Math.max(1, Math.abs(baselineEnd.y - start.y)),
                    },
                    strokeColour: penColour,
                    fillColour: 'transparent',
                    strokeWidth: Math.max(2, shapeStrokeWidth),
                    opacity: 1,
                    layerOrder: maxLayer + 1,
                    data: {
                      x1: start.x,
                      y1: start.y,
                      x2: baselineEnd.x,
                      y2: baselineEnd.y,
                    },
                  }),
                );
              }
              created.push(
                buildShapeElement({
                  pageId: page.id,
                  shapeKind: 'arrow',
                  position: {
                    x: Math.min(start.x, end.x),
                    y: Math.min(start.y, end.y),
                  },
                  size: {
                    width: Math.max(1, Math.abs(end.x - start.x)),
                    height: Math.max(1, Math.abs(end.y - start.y)),
                  },
                  strokeColour: penColour,
                  fillColour: 'transparent',
                  strokeWidth: Math.max(2, shapeStrokeWidth),
                  opacity: 1,
                  layerOrder: maxLayer + created.length + 1,
                  data: {
                    x1: start.x,
                    y1: start.y,
                    x2: end.x,
                    y2: end.y,
                  },
                }),
              );
              onCommitElements(created, 'Draw protractor ray');
            }}
            onDrawCompassArc={(center, radiusUnits, startAngleDeg, endAngleDeg) => {
              const maxLayer = elements.reduce((m, el) => Math.max(m, el.layerOrder), 0);
              const shape = buildShapeElement({
                pageId: page.id,
                shapeKind: 'arc',
                position: { x: center.x - radiusUnits, y: center.y - radiusUnits },
                size: { width: radiusUnits * 2, height: radiusUnits * 2 },
                strokeColour: penColour,
                fillColour: 'transparent',
                strokeWidth: Math.max(2, shapeStrokeWidth),
                opacity: 1,
                layerOrder: maxLayer + 1,
                data: {
                  startAngleDeg,
                  endAngleDeg,
                },
              });
              onCommitShape(shape);
            }}
          />

          {/* Eraser size cursor */}
          <div
            ref={eraserCursorRef}
            aria-hidden="true"
            style={{ display: 'none' }}
            className="pointer-events-none absolute top-0 left-0 z-[38] rounded-full border-2 border-[#17233F] bg-white/25 ring-1 ring-white/80"
          />

          {/* Live ruler length readout badge */}
          <div
            ref={rulerReadoutRef}
            aria-hidden="true"
            style={{ display: 'none' }}
            className="pointer-events-none absolute top-0 left-0 z-40 rounded-md border border-slate-700 bg-slate-900/90 px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap text-white shadow-sm"
          />

          {!hasElements && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
              <div className="max-w-sm rounded-lg border border-slate-200 bg-white px-5 py-4 text-center shadow-sm">
                <p className="text-sm font-medium text-[#17233F]">
                  {page.title} is blank
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {isReadOnly
                    ? 'This tab is read-only while another tab is editing.'
                    : 'Use a stylus, mouse, or finger to write. Hold Space and drag to pan, or Ctrl+wheel to zoom.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
