import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  GripHorizontal,
  Highlighter,
  Lasso,
  MoreHorizontal,
  Maximize2,
  Minimize2,
  MousePointer2,
  Move,
  Palette,
  Pen,
  Radio,
  Redo2,
  Ruler,
  Shapes,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DAY1_PEN_COLOURS,
  HIGHLIGHTER_COLOURS,
  PEN_WIDTH_PRESETS,
  SHAPE_TOOL_OPTIONS,
} from '../../constants/app';
import type {
  ActiveCanvasTool,
  FloatingToolbarConfig,
  FloatingToolbarDock,
  PenIconStyle,
  PenToolKind,
  SelectionMode,
  ShapeKind,
  ToolbarStyle,
} from '../../types/inkdesk';
import { PenToolIcon } from '../ink/PenIcons';
import type { PdfUndoBridge } from '../pdf/PdfDocumentViewer';
import {
  KEYBOARD_CONTEXT_MENU_EVENT,
  isNativeEditableContextTarget,
  isSecondaryOrBarrelPointerDown,
  useContextMenu,
  type ContextMenuEntry,
  type ContextMenuInputSource,
} from '../contextMenu';

interface FloatingToolbarProps {
  config: FloatingToolbarConfig;
  toolbarStyle?: ToolbarStyle;
  isReadOnly: boolean;
  isPenDown: boolean;
  isReferenceActive: boolean;
  pdfBridge: PdfUndoBridge | null;
  // Board states & actions
  activeTool: ActiveCanvasTool;
  selectionMode: SelectionMode;
  activeShapeKind: ShapeKind;
  penStyle?: Exclude<PenToolKind, 'highlighter'>;
  penIconStyle?: PenIconStyle;
  penColour: string;
  penWidth: number;
  highlighterColour: string;
  highlighterWidth: number;
  rulerVisible: boolean;
  protractorVisible: boolean;
  boardCanUndo: boolean;
  boardCanRedo: boolean;
  boardZoom: number;
  boardPageIndex: number;
  boardPageCount: number;
  onConfigChange: (patch: Partial<FloatingToolbarConfig>) => void;
  onSelectBoardTool: (tool: ActiveCanvasTool, selectionMode?: SelectionMode) => void;
  onSelectBoardShape: (kind: ShapeKind) => void;
  onBoardColourChange: (colour: string) => void;
  onBoardWidthChange: (width: number) => void;
  onToggleRuler: () => void;
  onToggleProtractor: () => void;
  onOpenEquation: () => void;
  onBoardUndo: () => void;
  onBoardRedo: () => void;
  onBoardZoomChange: (zoom: number) => void;
  onBoardFitPage: () => void;
  onPrevBoardPage: () => void;
  onNextBoardPage: () => void;
  onAddBoardPage: () => void;
  onRequestClearPage: () => void;
  trailEnabled?: boolean;
  onToggleTrail?: () => void;
}

type OpenPopover = 'colour' | 'width' | 'shapes' | 'zoom' | 'dock' | 'more' | null;

const PDF_SHAPE_CHOICES: { id: 'rectangle' | 'ellipse' | 'line' | 'arrow'; label: string }[] = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
];

function clampCoords(
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const margin = 8;
  const maxX = Math.max(margin, window.innerWidth - width - margin);
  const maxY = Math.max(margin, window.innerHeight - height - margin);
  return {
    x: Math.round(Math.max(margin, Math.min(maxX, x))),
    y: Math.round(Math.max(margin, Math.min(maxY, y))),
  };
}

export const FloatingToolbar: React.FC<FloatingToolbarProps> = ({
  config,
  toolbarStyle = 'compact',
  isReadOnly,
  isPenDown,
  isReferenceActive,
  pdfBridge,
  activeTool,
  selectionMode,
  activeShapeKind,
  penStyle = 'ballpoint',
  penIconStyle = 'gallery',
  penColour,
  penWidth,
  highlighterColour,
  highlighterWidth,
  rulerVisible,
  protractorVisible,
  boardCanUndo,
  boardCanRedo,
  boardZoom,
  boardPageIndex,
  boardPageCount,
  onConfigChange,
  onSelectBoardTool,
  onSelectBoardShape,
  onBoardColourChange,
  onBoardWidthChange,
  onToggleRuler,
  onToggleProtractor,
  onOpenEquation,
  onBoardUndo,
  onBoardRedo,
  onBoardZoomChange,
  onBoardFitPage,
  onPrevBoardPage,
  onNextBoardPage,
  onAddBoardPage,
  onRequestClearPage,
  trailEnabled = false,
  onToggleTrail,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);

  const { openMenu, registerArea } = useContextMenu();
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [idleHidden, setIdleHidden] = useState(false);
  const [viewportTick, setViewportTick] = useState(0);
  const [isPhoneViewport, setIsPhoneViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  const controlsPdf = Boolean(isReferenceActive && pdfBridge);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchOriginRef.current = null;
  };

  useEffect(() => () => clearLongPress(), []);

  // Stay on screen on window resize or screen rotation
  useEffect(() => {
    const syncBounds = () => {
      setViewportTick((t) => t + 1);
      setIsPhoneViewport(window.innerWidth < 640);
      if (config.dock === 'float' && rootRef.current) {
        const rect = rootRef.current.getBoundingClientRect();
        const clamped = clampCoords(config.x, config.y, rect.width || 320, rect.height || 56);
        if (clamped.x !== config.x || clamped.y !== config.y) {
          onConfigChange(clamped);
        }
      }
    };
    window.addEventListener('resize', syncBounds);
    window.addEventListener('orientationchange', syncBounds);
    return () => {
      window.removeEventListener('resize', syncBounds);
      window.removeEventListener('orientationchange', syncBounds);
    };
  }, [config.dock, config.x, config.y, onConfigChange]);

  // Never auto-hide while pen is down or a popover is open
  useEffect(() => {
    if (!config.visible || !config.autoHide) {
      setIdleHidden(false);
      return;
    }
    if (isPenDown || openPopover !== null) {
      setIdleHidden(false);
      return;
    }

    let timer = window.setTimeout(() => {
      if (!isPenDown && openPopover === null) {
        setIdleHidden(true);
      }
    }, 3500);

    const resetIdle = () => {
      setIdleHidden(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!isPenDown && openPopover === null) {
          setIdleHidden(true);
        }
      }, 3500);
    };

    window.addEventListener('pointerdown', resetIdle, { passive: true });
    window.addEventListener('keydown', resetIdle, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
    };
  }, [config.autoHide, config.visible, isPenDown, openPopover]);

  // Close popovers on outside pointer down
  useEffect(() => {
    if (!openPopover) return;
    const onOutside = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [openPopover]);

  // Recompute clamped float position on viewportTick
  const floatPos = useMemo(() => {
    void viewportTick;
    const rectW = rootRef.current?.offsetWidth ?? (config.collapsed ? 48 : 560);
    const rectH = rootRef.current?.offsetHeight ?? 52;
    return clampCoords(config.x, config.y, rectW, rectH);
  }, [config.collapsed, config.x, config.y, viewportTick]);

  const buildToolbarMenuRequest = (
    x: number,
    y: number,
    source: ContextMenuInputSource = 'mouse',
  ) => {
    const dockOptions: { id: FloatingToolbarDock; label: string; icon: React.ReactNode }[] = [
      { id: 'left', label: 'Dock left', icon: <ArrowLeftToLine className="h-3.5 w-3.5" /> },
      { id: 'right', label: 'Dock right', icon: <ArrowRightToLine className="h-3.5 w-3.5" /> },
      { id: 'top', label: 'Dock top', icon: <ArrowUpToLine className="h-3.5 w-3.5" /> },
      { id: 'bottom', label: 'Dock bottom', icon: <ArrowDownToLine className="h-3.5 w-3.5" /> },
      { id: 'float', label: 'Float freely', icon: <Move className="h-3.5 w-3.5" /> },
    ];

    const items: ContextMenuEntry[] = [
      {
        type: 'submenu',
        id: 'ft-dock-sub',
        label: 'Dock position',
        icon: <Move className="h-3.5 w-3.5" />,
        items: dockOptions.map((opt) => ({
          type: 'action' as const,
          id: `ft-dock-${opt.id}`,
          label: opt.label,
          icon: opt.icon,
          role: 'menuitemradio' as const,
          checked: config.dock === opt.id,
          onSelect: () => {
            setOpenPopover(null);
            onConfigChange({ dock: opt.id });
          },
        })),
      },
      {
        type: 'action',
        id: 'ft-collapse',
        label: config.collapsed ? 'Expand toolbar' : 'Collapse to one button',
        icon: config.collapsed ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />,
        onSelect: () => {
          setOpenPopover(null);
          onConfigChange({ collapsed: !config.collapsed });
        },
      },
      {
        type: 'action',
        id: 'ft-autohide',
        label: 'Auto-hide when idle',
        icon: config.autoHide ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />,
        role: 'menuitemcheckbox',
        checked: config.autoHide,
        keepOpen: true,
        onSelect: () => onConfigChange({ autoHide: !config.autoHide }),
      },
      { type: 'separator', id: 'ft-sep' },
      {
        type: 'action',
        id: 'ft-hide',
        label: 'Hide toolbar',
        icon: <X className="h-3.5 w-3.5" />,
        shortcut: 'F',
        onSelect: () => {
          setOpenPopover(null);
          onConfigChange({ visible: false });
        },
      },
    ];

    return {
      areaId: 'floating-toolbar',
      areaTitle: 'Floating toolbar',
      subtitle: controlsPdf ? 'Controlling Reference panel' : 'Controlling Writing panel',
      x,
      y,
      source,
      items,
    };
  };

  useEffect(() => {
    return registerArea('floating-toolbar', (x, y, source) =>
      buildToolbarMenuRequest(x, y, source),
    );
  });

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onKbMenu = (ev: Event) => {
      const ce = ev as CustomEvent<{ handled: boolean }>;
      ce.detail.handled = true;
      ev.preventDefault();
      const r = el.getBoundingClientRect();
      openMenu(buildToolbarMenuRequest(r.left + 16, r.top + 16, 'keyboard'));
    };
    el.addEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKbMenu);
    return () => el.removeEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKbMenu);
  });

  if (!config.visible) return null;

  // Idle auto-hide handle
  if (config.autoHide && idleHidden && !isPenDown) {
    const handleStyle: React.CSSProperties =
      config.dock === 'left'
        ? { left: 8, top: '50%', transform: 'translateY(-50%)' }
        : config.dock === 'right'
          ? { right: 8, top: '50%', transform: 'translateY(-50%)' }
          : config.dock === 'top'
            ? { top: 8, left: '50%', transform: 'translateX(-50%)' }
            : config.dock === 'bottom'
              ? { bottom: 8, left: '50%', transform: 'translateX(-50%)' }
              : { left: floatPos.x, top: floatPos.y };

    return (
      <button
        type="button"
        onClick={() => setIdleHidden(false)}
        onPointerEnter={() => setIdleHidden(false)}
        style={handleStyle}
        title="Show floating toolbar (F)"
        aria-label="Show floating toolbar"
        className="fixed z-40 inline-flex items-center gap-1.5 rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-text)] shadow-lg hover:border-[var(--ink-accent)]"
      >
        <Eye className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
        <span>Toolbar</span>
      </button>
    );
  }

  const isVertical = config.dock === 'left' || config.dock === 'right';

  const containerPositionStyle: React.CSSProperties =
    config.dock === 'left'
      ? { left: 8, top: '50%', transform: 'translateY(-50%)' }
      : config.dock === 'right'
        ? { right: 8, top: '50%', transform: 'translateY(-50%)' }
        : config.dock === 'top'
          ? { top: 8, left: '50%', transform: 'translateX(-50%)' }
          : config.dock === 'bottom'
            ? { bottom: 12, left: '50%', transform: 'translateX(-50%)' }
            : { left: floatPos.x, top: floatPos.y };

  // Derived active states routed to the active panel
  const isPenActive = controlsPdf
    ? pdfBridge?.activeTool === 'pen'
    : activeTool === 'pen';
  const isHighlighterActive = controlsPdf
    ? pdfBridge?.activeTool === 'freehand-highlighter' ||
      pdfBridge?.activeTool === 'highlight-text'
    : activeTool === 'highlighter';
  const isEraserActive = controlsPdf
    ? pdfBridge?.activeTool === 'eraser'
    : activeTool === 'eraser';
  const isLassoActive = controlsPdf
    ? pdfBridge?.activeTool === 'lasso'
    : activeTool === 'select' && selectionMode === 'lasso';
  const isSelectActive = controlsPdf
    ? pdfBridge?.activeTool === 'select-text'
    : activeTool === 'select' && selectionMode === 'rect';
  const isShapeActive = controlsPdf
    ? pdfBridge?.activeTool === 'shape'
    : activeTool === 'shape';

  const currentColour = controlsPdf
    ? pdfBridge?.toolColour ?? '#2253C8'
    : activeTool === 'highlighter'
      ? highlighterColour
      : penColour;
  const currentWidth = controlsPdf
    ? pdfBridge?.strokeWidth ?? 2.4
    : activeTool === 'highlighter'
      ? highlighterWidth
      : penWidth;

  const currentCanUndo = controlsPdf ? Boolean(pdfBridge?.canUndo) : boardCanUndo;
  const currentCanRedo = controlsPdf ? Boolean(pdfBridge?.canRedo) : boardCanRedo;
  const currentZoom = controlsPdf ? pdfBridge?.zoom ?? 1 : boardZoom;
  const canGoPrevPage = controlsPdf
    ? (pdfBridge?.currentPage ?? 1) > 1
    : boardPageIndex > 0;
  const canGoNextPage = controlsPdf
    ? (pdfBridge?.currentPage ?? 1) < (pdfBridge?.numPages ?? 1)
    : boardPageIndex >= 0 && boardPageIndex < boardPageCount - 1;

  const handleDragPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isSecondaryOrBarrelPointerDown(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = rootRef.current?.getBoundingClientRect();
    const originX = config.dock === 'float' ? floatPos.x : rect?.left ?? 24;
    const originY = config.dock === 'float' ? floatPos.y : rect?.top ?? 96;
    if (config.dock !== 'float') {
      onConfigChange({ dock: 'float', x: originX, y: originY });
    }
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX,
      originY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const ds = dragStateRef.current;
    if (!ds) return;
    e.preventDefault();
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    const rectW = rootRef.current?.offsetWidth ?? 320;
    const rectH = rootRef.current?.offsetHeight ?? 52;
    const next = clampCoords(ds.originX + dx, ds.originY + dy, rectW, rectH);
    onConfigChange({ dock: 'float', ...next });
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleContainerContextMenu = (e: React.MouseEvent) => {
    if (isNativeEditableContextTarget(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    setOpenPopover(null);
    openMenu(buildToolbarMenuRequest(e.clientX, e.clientY, 'mouse'));
  };

  const handleContainerTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) {
      clearLongPress();
      return;
    }
    const touch = e.touches[0];
    clearLongPress();
    touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      touchOriginRef.current = null;
      setOpenPopover(null);
      openMenu(buildToolbarMenuRequest(touch.clientX, touch.clientY, 'touch'));
    }, 500);
  };

  const handleContainerTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    const orig = touchOriginRef.current;
    if (orig && touch && Math.hypot(touch.clientX - orig.x, touch.clientY - orig.y) > 8) {
      clearLongPress();
    }
  };

  const labelled = toolbarStyle === 'labelled' && !isPhoneViewport;
  const toolBtnClass = (active: boolean) =>
    `ink-touch-btn relative flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] disabled:opacity-35 ${
      labelled ? 'px-2 text-[11px] font-medium' : 'w-8'
    } ${
      active
        ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F] shadow-xs'
        : 'border-transparent text-[var(--ink-text)] hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface-muted)]'
    }`;

  // Collapsed to single button
  if (config.collapsed) {
    return (
      <div
        ref={rootRef}
        data-context-area="floating-toolbar"
        onContextMenu={handleContainerContextMenu}
        onTouchStart={handleContainerTouchStart}
        onTouchMove={handleContainerTouchMove}
        onTouchEnd={clearLongPress}
        onTouchCancel={clearLongPress}
        style={containerPositionStyle}
        className="fixed z-40 flex items-center gap-1 rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface)] p-1 shadow-xl"
      >
        <button
          type="button"
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerUp}
          onPointerCancel={handleDragPointerUp}
          title="Drag floating toolbar (right-click for options)"
          aria-label="Drag floating toolbar"
          style={{ touchAction: 'none' }}
          className="flex h-8 w-6 cursor-grab items-center justify-center rounded-full text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] active:cursor-grabbing"
        >
          <Move className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onConfigChange({ collapsed: false })}
          title="Expand floating toolbar"
          aria-label="Expand floating toolbar"
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--ink-accent)] px-3 text-xs font-semibold text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Tools</span>
        </button>
      </div>
    );
  }

  const popoverPlacement = isPhoneViewport
    ? 'bottom-full left-1/2 -translate-x-1/2 mb-2'
    : config.dock === 'left'
      ? 'left-full top-2 ml-2'
      : config.dock === 'right'
        ? 'right-full top-2 mr-2'
        : config.dock === 'top'
          ? 'top-full left-1/2 -translate-x-1/2 mt-2'
          : 'bottom-full left-1/2 -translate-x-1/2 mb-2';

  const swatchPalette = isHighlighterActive ? HIGHLIGHTER_COLOURS : DAY1_PEN_COLOURS;

  return (
    <aside
      ref={rootRef}
      data-context-area="floating-toolbar"
      onContextMenu={handleContainerContextMenu}
      onTouchStart={handleContainerTouchStart}
      onTouchMove={handleContainerTouchMove}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      aria-label={`Floating toolbar (${controlsPdf ? 'controlling Reference PDF' : 'controlling Writing board'})`}
      style={containerPositionStyle}
      className="fixed z-40 flex max-h-[calc(100vh-16px)] max-w-[calc(100vw-16px)] flex-col rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl"
    >
      <div
        className={`flex items-center gap-1 p-1.5 ${
          isVertical
            ? 'max-h-[calc(100vh-20px)] flex-col overflow-y-auto'
            : 'max-w-[calc(100vw-20px)] flex-wrap overflow-x-auto'
        }`}
      >
        {/* Drag Handle + Active Panel tag */}
        <button
          type="button"
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerUp}
          onPointerCancel={handleDragPointerUp}
          style={{ touchAction: 'none' }}
          title={`Drag anywhere · Controlling ${controlsPdf ? 'Reference PDF' : 'Writing board'}`}
          aria-label="Drag floating toolbar"
          className="flex h-8 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] active:cursor-grabbing"
        >
          <GripHorizontal className="h-4 w-4" />
        </button>

        {/* Pen */}
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => {
            if (controlsPdf) pdfBridge?.setTool('pen');
            else onSelectBoardTool('pen');
          }}
          title={`Pen (${penStyle})`}
          aria-label="Pen"
          aria-pressed={isPenActive}
          className={`${toolBtnClass(isPenActive)} ${penIconStyle === 'gallery' ? 'h-10' : ''}`}
        >
          <PenToolIcon
            tool={penStyle}
            colour={penColour}
            width={penWidth}
            style={penIconStyle}
            active={isPenActive}
            compact
          />
          {labelled && <span>Pen</span>}
        </button>

        {/* Colour */}
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => setOpenPopover((p) => (p === 'colour' ? null : 'colour'))}
          title="Colour"
          aria-label="Ink or highlight colour"
          aria-expanded={openPopover === 'colour'}
          className={toolBtnClass(openPopover === 'colour')}
        >
          <Palette className="h-4 w-4" />
          {labelled && <span>Colour</span>}
          <span
            className="absolute right-1 bottom-1 h-2 w-2 rounded-full border border-white/80"
            style={{ backgroundColor: currentColour }}
          />
        </button>

        {/* Width */}
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => setOpenPopover((p) => (p === 'width' ? null : 'width'))}
          title={`Stroke width (${Math.round(currentWidth * 10) / 10})`}
          aria-label="Stroke width"
          aria-expanded={openPopover === 'width'}
          className={toolBtnClass(openPopover === 'width')}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {labelled && <span>Width</span>}
        </button>

        {/* Highlighter */}
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => {
            if (controlsPdf) pdfBridge?.setTool('freehand-highlighter');
            else onSelectBoardTool('highlighter');
          }}
          title="Highlighter"
          aria-label="Highlighter"
          aria-pressed={isHighlighterActive}
          className={`${toolBtnClass(isHighlighterActive)} ${penIconStyle === 'gallery' ? 'h-10' : ''}`}
        >
          <PenToolIcon
            tool="highlighter"
            colour={highlighterColour}
            width={highlighterWidth}
            style={penIconStyle}
            active={isHighlighterActive}
            compact
          />
          {labelled && <span>Highlight</span>}
        </button>

        {/* Eraser */}
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => {
            if (controlsPdf) pdfBridge?.setTool('eraser');
            else onSelectBoardTool('eraser');
          }}
          title="Eraser"
          aria-label="Eraser"
          aria-pressed={isEraserActive}
          className={toolBtnClass(isEraserActive)}
        >
          <Eraser className="h-4 w-4" />
          {labelled && <span>Erase</span>}
        </button>

        {!isPhoneViewport && (
          <>
            {/* Lasso */}
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                if (controlsPdf) pdfBridge?.setTool('lasso');
                else onSelectBoardTool('select', 'lasso');
              }}
              title="Lasso select"
              aria-label="Lasso select"
              aria-pressed={isLassoActive}
              className={toolBtnClass(isLassoActive)}
            >
              <Lasso className="h-4 w-4" />
              {labelled && <span>Lasso</span>}
            </button>

            {/* Select */}
            <button
              type="button"
              onClick={() => {
                if (controlsPdf) pdfBridge?.setTool('select-text');
                else onSelectBoardTool('select', 'rect');
              }}
              title={controlsPdf ? 'Select PDF text' : 'Select objects'}
              aria-label={controlsPdf ? 'Select PDF text' : 'Select objects'}
              aria-pressed={isSelectActive}
              className={toolBtnClass(isSelectActive)}
            >
              <MousePointer2 className="h-4 w-4" />
              {labelled && <span>Select</span>}
            </button>

            <span
              aria-hidden="true"
              className={isVertical ? 'my-0.5 h-px w-6 bg-[var(--ink-border)]' : 'mx-0.5 h-5 w-px bg-[var(--ink-border)]'}
            />

            {/* Shapes */}
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setOpenPopover((p) => (p === 'shapes' ? null : 'shapes'))}
              title="Shapes"
              aria-label="Shapes"
              aria-expanded={openPopover === 'shapes'}
              aria-pressed={isShapeActive || openPopover === 'shapes'}
              className={toolBtnClass(isShapeActive || openPopover === 'shapes')}
            >
              <Shapes className="h-4 w-4" />
              {labelled && <span>Shapes</span>}
            </button>

            {/* Ruler */}
            <button
              type="button"
              onClick={onToggleRuler}
              title={rulerVisible ? 'Hide ruler (board)' : 'Show ruler (board)'}
              aria-label="Toggle ruler"
              aria-pressed={rulerVisible}
              className={toolBtnClass(rulerVisible)}
            >
              <Ruler className="h-4 w-4" />
              {labelled && <span>Ruler</span>}
            </button>

            {/* Protractor */}
            <button
              type="button"
              onClick={onToggleProtractor}
              title={protractorVisible ? 'Hide protractor (board)' : 'Show protractor (board)'}
              aria-label="Toggle protractor"
              aria-pressed={protractorVisible}
              className={toolBtnClass(protractorVisible)}
            >
              <Compass className="h-4 w-4" />
              {labelled && <span>Protractor</span>}
            </button>

            {/* Text */}
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => onSelectBoardTool('text')}
              title="Text box"
              aria-label="Text box"
              aria-pressed={!controlsPdf && activeTool === 'text'}
              className={toolBtnClass(!controlsPdf && activeTool === 'text')}
            >
              <Type className="h-4 w-4" />
              {labelled && <span>Text</span>}
            </button>

            {/* Equation */}
            <button
              type="button"
              disabled={isReadOnly}
              onClick={onOpenEquation}
              title="Insert equation"
              aria-label="Insert equation"
              className={toolBtnClass(false)}
            >
              <Sigma className="h-4 w-4" />
              {labelled && <span>Math</span>}
            </button>

            {/* Laser */}
            <button
              type="button"
              onClick={() => onSelectBoardTool('laser')}
              title="Laser pointer (fading trail, never saved)"
              aria-label="Laser pointer"
              aria-pressed={!controlsPdf && activeTool === 'laser'}
              className={toolBtnClass(!controlsPdf && activeTool === 'laser')}
            >
              <Radio className="h-4 w-4 text-red-500" />
              {labelled && <span>Laser</span>}
            </button>

            {/* Trail line toggle */}
            {onToggleTrail && (
              <button
                type="button"
                onClick={onToggleTrail}
                title={`Trail line: ${trailEnabled ? 'On' : 'Off'}`}
                aria-label={`Trail line: ${trailEnabled ? 'On' : 'Off'}`}
                aria-pressed={trailEnabled}
                className={toolBtnClass(trailEnabled)}
              >
                <Sparkles className="h-4 w-4" />
                {labelled && <span>Trail</span>}
              </button>
            )}

            <span
              aria-hidden="true"
              className={isVertical ? 'my-0.5 h-px w-6 bg-[var(--ink-border)]' : 'mx-0.5 h-5 w-px bg-[var(--ink-border)]'}
            />
          </>
        )}

        {/* Undo & Redo */}
        <button
          type="button"
          disabled={isReadOnly || !currentCanUndo}
          onClick={() => {
            if (controlsPdf) pdfBridge?.undo();
            else onBoardUndo();
          }}
          title={controlsPdf ? 'Undo PDF mark (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
          aria-label="Undo"
          className={toolBtnClass(false)}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={isReadOnly || !currentCanRedo}
          onClick={() => {
            if (controlsPdf) pdfBridge?.redo();
            else onBoardRedo();
          }}
          title={controlsPdf ? 'Redo PDF mark (Ctrl+Y)' : 'Redo (Ctrl+Y)'}
          aria-label="Redo"
          className={toolBtnClass(false)}
        >
          <Redo2 className="h-4 w-4" />
        </button>

        {!isPhoneViewport && (
          <>
            {/* Zoom */}
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'zoom' ? null : 'zoom'))}
              title={`Zoom (${Math.round(currentZoom * 100)}%)`}
              aria-label="Zoom controls"
              aria-expanded={openPopover === 'zoom'}
              className="ink-touch-btn flex h-8 shrink-0 items-center justify-center rounded-lg border border-transparent px-1.5 text-[11px] font-semibold tabular-nums hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface-muted)]"
            >
              {Math.round(currentZoom * 100)}%
            </button>

            {/* Previous / Next / Add / Clear page */}
            <button
              type="button"
              disabled={!canGoPrevPage}
              onClick={() => {
                if (controlsPdf && pdfBridge) pdfBridge.jumpToPage(pdfBridge.currentPage - 1);
                else onPrevBoardPage();
              }}
              title={controlsPdf ? 'Previous PDF page' : 'Previous page (PageUp)'}
              aria-label="Previous page"
              className={toolBtnClass(false)}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canGoNextPage}
              onClick={() => {
                if (controlsPdf && pdfBridge) pdfBridge.jumpToPage(pdfBridge.currentPage + 1);
                else onNextBoardPage();
              }}
              title={controlsPdf ? 'Next PDF page' : 'Next page (PageDown)'}
              aria-label="Next page"
              className={toolBtnClass(false)}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={onAddBoardPage}
              title="Add board page"
              aria-label="Add board page"
              className={toolBtnClass(false)}
            >
              <FilePlus2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={onRequestClearPage}
              title="Clear page (asks confirmation)"
              aria-label="Clear page"
              className="ink-touch-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-[var(--ink-danger)] hover:border-[var(--ink-danger)]/40 hover:bg-red-500/10 disabled:opacity-35"
            >
              <Trash2 className="h-4 w-4" />
            </button>

            <span
              aria-hidden="true"
              className={isVertical ? 'my-0.5 h-px w-6 bg-[var(--ink-border)]' : 'mx-0.5 h-5 w-px bg-[var(--ink-border)]'}
            />

            {/* Dock / Auto-hide settings */}
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'dock' ? null : 'dock'))}
              title="Dock position & auto-hide"
              aria-label="Dock position and auto-hide"
              aria-expanded={openPopover === 'dock'}
              className={toolBtnClass(openPopover === 'dock')}
            >
              <Move className="h-4 w-4" />
            </button>
          </>
        )}

        {isPhoneViewport && (
          <button
            type="button"
            onClick={() => setOpenPopover((p) => (p === 'more' ? null : 'more'))}
            title="More toolbar tools"
            aria-label="More toolbar tools"
            aria-expanded={openPopover === 'more'}
            className={toolBtnClass(openPopover === 'more')}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        )}

        {/* Collapse to one button */}
        <button
          type="button"
          onClick={() => {
            setOpenPopover(null);
            onConfigChange({ collapsed: true });
          }}
          title="Collapse floating toolbar to one button"
          aria-label="Collapse floating toolbar"
          className={toolBtnClass(false)}
        >
          <Minimize2 className="h-4 w-4" />
        </button>

        {/* Hide (F) */}
        <button
          type="button"
          onClick={() => {
            setOpenPopover(null);
            onConfigChange({ visible: false });
          }}
          title="Hide floating toolbar (F)"
          aria-label="Hide floating toolbar"
          className={toolBtnClass(false)}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Phone compact overflow menu */}
      {isPhoneViewport && openPopover === 'more' && (
        <div
          className={`absolute ${popoverPlacement} z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5 text-xs shadow-2xl`}
        >
          <div className="mb-2 flex items-center justify-between font-semibold text-[var(--ink-text-muted)]">
            <span>More tools</span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close more tools"
              className="ink-touch-btn flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--ink-surface-muted)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                if (controlsPdf) pdfBridge?.setTool('lasso');
                else onSelectBoardTool('select', 'lasso');
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Lasso className="h-3.5 w-3.5" />
              <span>Lasso</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (controlsPdf) pdfBridge?.setTool('select-text');
                else onSelectBoardTool('select', 'rect');
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              <span>Select</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setOpenPopover('shapes')}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Shapes className="h-3.5 w-3.5" />
              <span>Shapes</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                onSelectBoardTool('text');
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Type className="h-3.5 w-3.5" />
              <span>Text</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                onOpenEquation();
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Sigma className="h-3.5 w-3.5" />
              <span>Math</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleRuler();
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Ruler className="h-3.5 w-3.5" />
              <span>Ruler</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleProtractor();
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Angle</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectBoardTool('laser');
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Radio className="h-3.5 w-3.5 text-red-500" />
              <span>Laser</span>
            </button>
            <button
              type="button"
              onClick={() => setOpenPopover('zoom')}
              className="ink-touch-row flex items-center justify-center rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-semibold tabular-nums"
            >
              {Math.round(currentZoom * 100)}%
            </button>
            <button
              type="button"
              disabled={!canGoPrevPage}
              onClick={() => {
                if (controlsPdf && pdfBridge) pdfBridge.jumpToPage(pdfBridge.currentPage - 1);
                else onPrevBoardPage();
              }}
              className="ink-touch-row flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={!canGoNextPage}
              onClick={() => {
                if (controlsPdf && pdfBridge) pdfBridge.jumpToPage(pdfBridge.currentPage + 1);
                else onNextBoardPage();
              }}
              className="ink-touch-row flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Next</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                onAddBoardPage();
                setOpenPopover(null);
              }}
              className="ink-touch-row flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium disabled:opacity-40"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                setOpenPopover(null);
                onRequestClearPage();
              }}
              className="ink-touch-row col-span-2 flex items-center justify-center gap-1.5 rounded-lg border border-[var(--ink-danger)]/40 px-2 py-1.5 font-medium text-[var(--ink-danger)] disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear page…</span>
            </button>
            <button
              type="button"
              onClick={() => setOpenPopover('dock')}
              className="ink-touch-row flex items-center justify-center gap-1 rounded-lg border border-[var(--ink-border)] px-2 py-1.5 font-medium"
            >
              <Move className="h-3.5 w-3.5" />
              <span>Dock</span>
            </button>
          </div>
        </div>
      )}

      {/* Contextual Popovers */}
      {openPopover === 'colour' && (
        <div
          className={`absolute ${popoverPlacement} z-50 w-52 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5 text-xs shadow-xl`}
        >
          <p className="mb-2 font-semibold text-[var(--ink-text-muted)]">
            {controlsPdf ? 'PDF mark colour' : isHighlighterActive ? 'Highlighter colour' : 'Pen colour'}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {swatchPalette.map((sw) => (
              <button
                key={sw.id}
                type="button"
                onClick={() => {
                  if (controlsPdf) pdfBridge?.setColour(sw.value);
                  else onBoardColourChange(sw.value);
                  setOpenPopover(null);
                }}
                title={sw.label}
                aria-label={sw.label}
                className={`h-6 w-6 rounded-full border transition-transform ${
                  currentColour.toLowerCase() === sw.value.toLowerCase()
                    ? 'scale-110 border-[var(--ink-accent)] ring-2 ring-[var(--ink-accent)]/40'
                    : 'border-slate-300'
                }`}
                style={{ backgroundColor: sw.value }}
              />
            ))}
            <label
              title="Custom colour"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]"
            >
              <input
                type="color"
                value={currentColour.startsWith('#') ? currentColour : '#2253C8'}
                onChange={(e) => {
                  if (controlsPdf) pdfBridge?.setColour(e.target.value);
                  else onBoardColourChange(e.target.value);
                }}
                aria-label="Custom colour"
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>
        </div>
      )}

      {openPopover === 'width' && (
        <div
          className={`absolute ${popoverPlacement} z-50 w-56 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs shadow-xl`}
        >
          <div className="mb-2 flex items-center justify-between font-semibold">
            <span>Stroke width</span>
            <span className="tabular-nums text-[var(--ink-text-muted)]">
              {Math.round(currentWidth * 10) / 10}
            </span>
          </div>
          <div className="mb-2 flex items-center gap-1">
            {PEN_WIDTH_PRESETS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  if (controlsPdf) pdfBridge?.setWidth(w.units);
                  else onBoardWidthChange(w.units);
                }}
                className={`flex-1 rounded border px-1.5 py-1 text-[11px] font-medium ${
                  Math.abs(currentWidth - w.units) < 0.5
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)]'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={1}
            max={isHighlighterActive ? 36 : 18}
            step={0.5}
            value={currentWidth}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (controlsPdf) pdfBridge?.setWidth(v);
              else onBoardWidthChange(v);
            }}
            aria-label="Continuous stroke width"
            className="w-full accent-[var(--ink-accent)]"
          />
        </div>
      )}

      {openPopover === 'shapes' && (
        <div
          className={`absolute ${popoverPlacement} z-50 w-60 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5 text-xs shadow-xl`}
        >
          <p className="mb-2 font-semibold text-[var(--ink-text-muted)]">
            {controlsPdf ? 'PDF shapes' : 'Board shapes'}
          </p>
          <div className="grid grid-cols-2 gap-1">
            {controlsPdf
              ? PDF_SHAPE_CHOICES.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => {
                      pdfBridge?.setShapeKind(sh.id);
                      pdfBridge?.setTool('shape');
                      setOpenPopover(null);
                    }}
                    className={`rounded-md border px-2 py-1 text-left font-medium ${
                      pdfBridge?.activeTool === 'shape' && pdfBridge.activeShapeKind === sh.id
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                        : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))
              : SHAPE_TOOL_OPTIONS.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => {
                      onSelectBoardShape(sh.id);
                      setOpenPopover(null);
                    }}
                    className={`rounded-md border px-2 py-1 text-left font-medium ${
                      activeTool === 'shape' && activeShapeKind === sh.id
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                        : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
          </div>
        </div>
      )}

      {openPopover === 'zoom' && (
        <div
          className={`absolute ${popoverPlacement} z-50 flex w-52 flex-col gap-2 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5 text-xs shadow-xl`}
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => {
                const next = Math.max(0.25, Math.round((currentZoom - 0.15) * 100) / 100);
                if (controlsPdf) pdfBridge?.setZoom(next);
                else onBoardZoomChange(next);
              }}
              aria-label="Zoom out"
              className="rounded-md border border-[var(--ink-border)] p-1.5 hover:border-[var(--ink-accent)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="font-semibold tabular-nums">{Math.round(currentZoom * 100)}%</span>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(4, Math.round((currentZoom + 0.15) * 100) / 100);
                if (controlsPdf) pdfBridge?.setZoom(next);
                else onBoardZoomChange(next);
              }}
              aria-label="Zoom in"
              className="rounded-md border border-[var(--ink-border)] p-1.5 hover:border-[var(--ink-accent)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (controlsPdf) pdfBridge?.setZoom(1);
                else onBoardZoomChange(1);
              }}
              className="flex-1 rounded-md border border-[var(--ink-border)] py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              100%
            </button>
            <button
              type="button"
              onClick={() => {
                if (controlsPdf) pdfBridge?.fitPage();
                else onBoardFitPage();
              }}
              className="flex-1 rounded-md border border-[var(--ink-border)] py-1 font-medium hover:border-[var(--ink-accent)]"
            >
              Fit page
            </button>
          </div>
        </div>
      )}

      {openPopover === 'dock' && (
        <div
          className={`absolute ${popoverPlacement} z-50 w-56 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs shadow-xl`}
        >
          <p className="mb-2 font-semibold text-[var(--ink-text-muted)]">Dock toolbar</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'left', label: 'Left', icon: <ArrowLeftToLine className="h-3.5 w-3.5" /> },
                { id: 'right', label: 'Right', icon: <ArrowRightToLine className="h-3.5 w-3.5" /> },
                { id: 'top', label: 'Top', icon: <ArrowUpToLine className="h-3.5 w-3.5" /> },
                { id: 'bottom', label: 'Bottom', icon: <ArrowDownToLine className="h-3.5 w-3.5" /> },
                { id: 'float', label: 'Float free', icon: <Move className="h-3.5 w-3.5" /> },
              ] as { id: FloatingToolbarDock; label: string; icon: React.ReactNode }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onConfigChange({ dock: opt.id });
                  setOpenPopover(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1.5 font-medium ${
                  config.dock === opt.id
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <label className="mt-3 flex cursor-pointer items-center justify-between gap-2 border-t border-[var(--ink-border)] pt-2.5">
            <span className="inline-flex items-center gap-1.5 font-medium">
              {config.autoHide ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>Auto-hide when idle</span>
            </span>
            <input
              type="checkbox"
              checked={config.autoHide}
              onChange={(e) => onConfigChange({ autoHide: e.target.checked })}
              className="accent-[var(--ink-accent)]"
            />
          </label>
          <p className="mt-1 text-[11px] text-[var(--ink-text-muted)]">
            Stays visible while your pen is touching the page. Press F anytime to show or hide.
          </p>
        </div>
      )}
    </aside>
  );
};
