import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';
import type { PageViewport } from 'pdfjs-dist/types/src/display/page_viewport';
import { MessageSquare, StickyNote, Trash2 } from 'lucide-react';
import type { PdfAnnotation, Point2D, WritingFeelConfig } from '../../types/inkdesk';
import {
  getLighterGlowColour,
  getTrailCometMaxCount,
  getTrailDotMaxCount,
  getTrailFadeDurationMs,
  getTrailHairlineLengthPx,
  getTrailStyleEligibility,
  isVisualOnlyTrailStyle,
  resolveTrailColour,
  resolveTrailConfig,
} from '../ink/trailPolicy';
import {
  annotationIntersectsPdfLasso,
  computePointsPdfBounds,
  computeUnionPdfRect,
  hitTestPdfAnnotation,
  pdfRectToViewportBox,
  renderPdfAnnotationOnCanvas,
  translatePdfAnnotation,
  viewportRectToPdfRect,
  type PdfLine,
  type PdfRect,
  type PdfShapeKind,
  type PdfStrokePoint,
} from './pdfAnnotations';
import {
  isNativeEditableContextTarget,
  isSecondaryOrBarrelPointerDown,
  KEYBOARD_CONTEXT_MENU_EVENT,
  type ContextMenuInputSource,
  type KeyboardContextMenuDetail,
} from '../contextMenu';

export type PdfViewerTool =
  | 'select-text'
  | 'highlight-text'
  | 'underline-text'
  | 'strikethrough-text'
  | 'freehand-highlighter'
  | 'pen'
  | 'shape'
  | 'eraser'
  | 'lasso'
  | 'sticky-note'
  | 'comment';

interface SelectionActionPopup {
  x: number;
  y: number;
  rects: PdfRect[];
  underlineLines: PdfLine[];
  strikeLines: PdfLine[];
  anchorPdf: Point2D;
  selectedText: string;
}

export interface PdfPageContextMenuSelection {
  rects: PdfRect[];
  underlineLines: PdfLine[];
  strikeLines: PdfLine[];
  anchorPdf: Point2D;
  selectedText: string;
}

export interface PdfPageContextMenuPayload {
  pageNumber: number;
  x: number;
  y: number;
  source: ContextMenuInputSource;
  hitAnnotation: PdfAnnotation | null;
  textSelection: PdfPageContextMenuSelection | null;
  applyTextAction: (
    sel: PdfPageContextMenuSelection,
    action: 'highlight' | 'underline' | 'strikethrough' | 'comment',
    colourOverride?: string,
  ) => void;
  openPinEditor: (ann: PdfAnnotation) => void;
}

interface PdfPageSlotProps {
  pdfDocumentId: string;
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  fallbackSize: { width: number; height: number };
  zoom: number;
  viewerRotation: number;
  pageRotationOverride?: number;
  isNearViewport: boolean;
  activeTool: PdfViewerTool;
  activeShapeKind: PdfShapeKind;
  toolColour: string;
  strokeWidth: number;
  annotations: PdfAnnotation[];
  selectedAnnotationIds: string[];
  searchQuery: string;
  activeSearchMatchPage: number | null;
  isReadOnly: boolean;
  onMeasurePage: (pageNumber: number, baseWidth: number, baseHeight: number) => void;
  onTextDetected: (pageNumber: number, hasText: boolean) => void;
  onAddAnnotation: (ann: PdfAnnotation, label: string) => void;
  onDeleteAnnotations: (anns: PdfAnnotation[], label: string) => void;
  onUpdateAnnotations: (
    prevAnns: PdfAnnotation[],
    nextAnns: PdfAnnotation[],
    label: string,
  ) => void;
  onSelectAnnotationIds: (ids: string[]) => void;
  onOpenComment: (ann: PdfAnnotation) => void;
  onOpenPageContextMenu?: (payload: PdfPageContextMenuPayload) => void;
  registerPageElement: (pageNumber: number, el: HTMLDivElement | null) => void;
  writingFeel?: WritingFeelConfig;
  performanceMode?: boolean;
}

function mergeLineRects(
  rawRects: { left: number; top: number; right: number; bottom: number }[],
): { left: number; top: number; right: number; bottom: number }[] {
  const valid = rawRects.filter((r) => r.right - r.left >= 1.5 && r.bottom - r.top >= 2);
  if (valid.length <= 1) return valid;

  const sorted = [...valid].sort((a, b) => a.top - b.top || a.left - b.left);
  const merged: { left: number; top: number; right: number; bottom: number }[] = [];
  for (const r of sorted) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Math.abs(prev.top - r.top) < 4 &&
      Math.abs(prev.bottom - r.bottom) < 4 &&
      r.left <= prev.right + 8
    ) {
      prev.left = Math.min(prev.left, r.left);
      prev.top = Math.min(prev.top, r.top);
      prev.right = Math.max(prev.right, r.right);
      prev.bottom = Math.max(prev.bottom, r.bottom);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

export const PdfPageSlot: React.FC<PdfPageSlotProps> = ({
  pdfDocumentId,
  pdfDoc,
  pageNumber,
  fallbackSize,
  zoom,
  viewerRotation,
  pageRotationOverride = 0,
  isNearViewport,
  activeTool,
  activeShapeKind,
  toolColour,
  strokeWidth,
  annotations,
  selectedAnnotationIds,
  searchQuery,
  activeSearchMatchPage,
  isReadOnly,
  onMeasurePage,
  onTextDetected,
  onAddAnnotation,
  onDeleteAnnotations,
  onUpdateAnnotations,
  onSelectAnnotationIds,
  onOpenComment,
  onOpenPageContextMenu,
  registerPageElement,
  writingFeel,
  performanceMode = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const annotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const trailPointsRef = useRef<Array<{ x: number; y: number; time: number; width: number }>>([]);

  const renderTaskRef = useRef<RenderTask | null>(null);
  const textLayerInstanceRef = useRef<pdfjsLib.TextLayer | null>(null);

  const [viewportState, setViewportState] = useState<PageViewport | null>(null);
  const [pageCssSize, setPageCssSize] = useState<{ width: number; height: number }>(() => {
    const rotated = (viewerRotation + pageRotationOverride) % 180 !== 0;
    return {
      width: Math.round((rotated ? fallbackSize.height : fallbackSize.width) * zoom),
      height: Math.round((rotated ? fallbackSize.width : fallbackSize.height) * zoom),
    };
  });

  const [selectionPopup, setSelectionPopup] = useState<SelectionActionPopup | null>(null);
  const [openStickyNoteId, setOpenStickyNoteId] = useState<string | null>(null);
  const [stickyDraft, setStickyDraft] = useState('');

  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const activeTouchIdsRef = useRef<Set<number>>(new Set());

  // Drawing / interaction refs (zero React re-renders during pointer move)
  const interactionRef = useRef<{
    mode: 'stroke' | 'shape' | 'eraser' | 'lasso' | 'move-selected' | 'move-pin';
    pointsVp: { x: number; y: number; pressure: number }[];
    pointsPdf: PdfStrokePoint[];
    startVp: Point2D;
    lastVp: Point2D;
    startPdf: Point2D;
    erasedIds: Set<string>;
    movingAnns: PdfAnnotation[];
    movingPinAnn: PdfAnnotation | null;
    moved: boolean;
  } | null>(null);

  const setContainerNode = useCallback(
    (node: HTMLDivElement | null) => {
      containerRef.current = node;
      registerPageElement(pageNumber, node);
    },
    [pageNumber, registerPageElement],
  );

  // Keep container dimensions synced synchronously on zoom/rotation changes
  useEffect(() => {
    const rotated = (viewerRotation + pageRotationOverride) % 180 !== 0;
    setPageCssSize({
      width: Math.round((rotated ? fallbackSize.height : fallbackSize.width) * zoom),
      height: Math.round((rotated ? fallbackSize.width : fallbackSize.height) * zoom),
    });
  }, [fallbackSize.height, fallbackSize.width, pageRotationOverride, viewerRotation, zoom]);

  // Render PDF page + TextLayer ONLY when inside visible buffer, cancelling outdated tasks
  useEffect(() => {
    if (!isNearViewport) {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      if (textLayerInstanceRef.current) {
        textLayerInstanceRef.current.cancel();
        textLayerInstanceRef.current = null;
      }
      setViewportState(null);
      return;
    }

    let cancelled = false;
    let activePageProxy: PDFPageProxy | null = null;

    const runRender = async () => {
      // Cancel any previous render task before touching the canvas
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (textLayerInstanceRef.current) {
        try {
          textLayerInstanceRef.current.cancel();
        } catch {
          // ignore
        }
        textLayerInstanceRef.current = null;
      }

      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) {
          page.cleanup();
          return;
        }
        activePageProxy = page;

        const baseVp = page.getViewport({ scale: 1, rotation: page.rotate });
        onMeasurePage(pageNumber, baseVp.width, baseVp.height);

        const totalRotation = (page.rotate + viewerRotation + pageRotationOverride) % 360;
        const vp = page.getViewport({ scale: zoom, rotation: totalRotation });
        const cssW = Math.max(1, Math.round(vp.width));
        const cssH = Math.max(1, Math.round(vp.height));
        setPageCssSize({ width: cssW, height: cssH });
        setViewportState(vp);

        const canvas = pdfCanvasRef.current;
        if (!canvas || cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.max(1, Math.round(vp.width * dpr));
        canvas.height = Math.max(1, Math.round(vp.height * dpr));
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx || cancelled) return;

        const renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport: vp,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        renderTaskRef.current = renderTask;

        try {
          await renderTask.promise;
        } catch (err) {
          if (
            err &&
            typeof err === 'object' &&
            'name' in err &&
            String((err as { name?: unknown }).name) === 'RenderingCancelledException'
          ) {
            return;
          }
          throw err;
        } finally {
          if (renderTaskRef.current === renderTask) {
            renderTaskRef.current = null;
          }
        }

        if (cancelled) return;

        // Render TextLayer for accurate text selection & scanned-PDF detection
        const textContent = await page.getTextContent();
        if (cancelled) return;

        const hasText = textContent.items.some(
          (item) => 'str' in item && item.str.trim().length > 0,
        );
        onTextDetected(pageNumber, hasText);

        const textEl = textLayerRef.current;
        if (textEl) {
          textEl.innerHTML = '';
          textEl.style.width = `${cssW}px`;
          textEl.style.height = `${cssH}px`;
          textEl.style.setProperty('--total-scale-factor', String(vp.scale));

          const textLayer = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textEl,
            viewport: vp,
          });
          textLayerInstanceRef.current = textLayer;
          await textLayer.render().catch(() => undefined);
          if (textLayerInstanceRef.current === textLayer) {
            textLayerInstanceRef.current = null;
          }
        }
      } catch {
        // Rendered defensively; parent handles document-level load failures
      }
    };

    void runRender();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (textLayerInstanceRef.current) {
        try {
          textLayerInstanceRef.current.cancel();
        } catch {
          // ignore
        }
        textLayerInstanceRef.current = null;
      }
      if (activePageProxy) {
        try {
          activePageProxy.cleanup();
        } catch {
          // ignore
        }
      }
    };
  }, [
    isNearViewport,
    onMeasurePage,
    onTextDetected,
    pageNumber,
    pageRotationOverride,
    pdfDoc,
    viewerRotation,
    zoom,
  ]);

  // Highlight search matches in rendered textLayer spans
  useEffect(() => {
    const textEl = textLayerRef.current;
    if (!textEl || !isNearViewport || !viewportState) return;

    const q = searchQuery.trim().toLowerCase();
    const spans = textEl.querySelectorAll('span');
    spans.forEach((span) => {
      span.classList.remove('inkdesk-pdf-search-hit', 'inkdesk-pdf-search-hit-active');
      if (!q) return;
      const txt = (span.textContent ?? '').toLowerCase();
      if (txt.includes(q)) {
        span.classList.add(
          activeSearchMatchPage === pageNumber
            ? 'inkdesk-pdf-search-hit-active'
            : 'inkdesk-pdf-search-hit',
        );
      }
    });
  }, [activeSearchMatchPage, isNearViewport, pageNumber, searchQuery, viewportState]);

  // Redraw annotation canvas
  const redrawAnnotations = useCallback(() => {
    const canvas = annotCanvasRef.current;
    if (!canvas || !viewportState) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = Math.max(1, Math.round(viewportState.width));
    const cssH = Math.max(1, Math.round(viewportState.height));
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const selectedSet = new Set(selectedAnnotationIds);
    const inter = interactionRef.current;
    const movingDeltaPdf =
      inter?.mode === 'move-selected' && inter.moved
        ? (() => {
            const [lx, ly] = viewportState.convertToPdfPoint(inter.lastVp.x, inter.lastVp.y) as [
              number,
              number,
            ];
            return { dx: lx - inter.startPdf.x, dy: ly - inter.startPdf.y };
          })()
        : null;

    for (const ann of annotations) {
      if (inter?.mode === 'eraser' && inter.erasedIds.has(ann.id)) continue;
      if (ann.kind === 'sticky-note' || ann.kind === 'comment') continue;
      if (movingDeltaPdf && selectedSet.has(ann.id)) {
        const previewAnn = translatePdfAnnotation(ann, movingDeltaPdf.dx, movingDeltaPdf.dy);
        renderPdfAnnotationOnCanvas(ctx, previewAnn, viewportState, true);
        continue;
      }
      renderPdfAnnotationOnCanvas(ctx, ann, viewportState, selectedSet.has(ann.id));
    }

    // Live interaction preview (stroke / shape / lasso)
    if (inter) {
      if (inter.mode === 'stroke' && inter.pointsVp.length > 0) {
        ctx.save();
        const isHl = activeTool === 'freehand-highlighter';
        ctx.globalAlpha = isHl ? 0.36 : 0.96;
        if (isHl) ctx.globalCompositeOperation = 'multiply';
        ctx.strokeStyle = toolColour;
        ctx.fillStyle = toolColour;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1.2, (isHl ? Math.max(10, strokeWidth * 4) : strokeWidth) * zoom);
        if (inter.pointsVp.length === 1) {
          ctx.beginPath();
          ctx.arc(inter.pointsVp[0].x, inter.pointsVp[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(inter.pointsVp[0].x, inter.pointsVp[0].y);
          for (let i = 1; i < inter.pointsVp.length - 1; i++) {
            const mx = (inter.pointsVp[i].x + inter.pointsVp[i + 1].x) / 2;
            const my = (inter.pointsVp[i].y + inter.pointsVp[i + 1].y) / 2;
            ctx.quadraticCurveTo(inter.pointsVp[i].x, inter.pointsVp[i].y, mx, my);
          }
          const last = inter.pointsVp[inter.pointsVp.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.stroke();
        }
        // Optional visual-only trail when "Apply to" includes Reference annotations
        if (writingFeel && writingFeel.preset !== 'reference') {
          const cfg = resolveTrailConfig(writingFeel);
          const check = getTrailStyleEligibility(
            cfg.enabled,
            cfg.style,
            isHl ? 'highlighter' : 'ballpoint',
            isHl ? 0.36 : 0.96,
            'pen',
            0,
            Boolean(performanceMode || writingFeel.performanceMode),
          );
          if (
            cfg.enabled &&
            isVisualOnlyTrailStyle(cfg.style) &&
            check.allowed &&
            trailPointsRef.current.length > 1
          ) {
            const now = performance.now();
            const fadeMs = getTrailFadeDurationMs(cfg.length);
            const tCol = resolveTrailColour(writingFeel, toolColour);
            const gPts = trailPointsRef.current.filter((pt) => now - pt.time < fadeMs);
            trailPointsRef.current = gPts;
            if (cfg.style === 'glow' && gPts.length > 1) {
              ctx.globalCompositeOperation = 'source-over';
              ctx.strokeStyle = getLighterGlowColour(tCol);
              for (let i = 1; i < gPts.length; i += 1) {
                const p0 = gPts[i - 1];
                const p1 = gPts[i];
                const life = Math.max(0, 1 - (now - p1.time) / fadeMs);
                ctx.globalAlpha = life * life * 0.36;
                ctx.lineWidth = Math.max(2, p1.width * (1.35 + life * 1.1));
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();
              }
            } else if (cfg.style === 'comet' && gPts.length > 1) {
              ctx.globalCompositeOperation = 'source-over';
              ctx.strokeStyle = tCol;
              for (let i = 1; i < gPts.length; i += 1) {
                const p0 = gPts[i - 1];
                const p1 = gPts[i];
                const life = Math.max(0, 1 - (now - p1.time) / fadeMs);
                const tPos = i / Math.max(1, gPts.length - 1);
                ctx.globalAlpha = life * tPos * 0.65;
                ctx.lineWidth = Math.max(0.6, p1.width * (0.2 + 0.9 * tPos * life));
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y);
                ctx.lineTo(p1.x, p1.y);
                ctx.stroke();
              }
            } else if (cfg.style === 'dots' && gPts.length > 0) {
              ctx.globalCompositeOperation = 'source-over';
              ctx.fillStyle = tCol;
              const startDot = Math.max(0, gPts.length - getTrailDotMaxCount(cfg.length));
              for (let i = startDot; i < gPts.length; i += 1) {
                const gp = gPts[i];
                const life = Math.max(0, 1 - (now - gp.time) / fadeMs);
                ctx.globalAlpha = life * 0.65;
                ctx.beginPath();
                ctx.arc(gp.x, gp.y, Math.max(1.1, gp.width * 0.48 * life), 0, Math.PI * 2);
                ctx.fill();
              }
            } else if (cfg.style === 'hairline' && gPts.length >= 2) {
              ctx.globalCompositeOperation = 'source-over';
              const p0 = gPts[Math.max(0, gPts.length - 3)];
              const p1 = gPts[gPts.length - 1];
              const vx = p1.x - p0.x;
              const vy = p1.y - p0.y;
              const vlen = Math.hypot(vx, vy);
              if (vlen > 0.5) {
                const leadPx = getTrailHairlineLengthPx(cfg.length);
                ctx.strokeStyle = tCol;
                ctx.globalAlpha = 0.5;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p1.x + (vx / vlen) * leadPx, p1.y + (vy / vlen) * leadPx);
                ctx.stroke();
              }
            }
          }
        }
        ctx.restore();
      } else if (inter.mode === 'shape') {
        ctx.save();
        ctx.strokeStyle = toolColour;
        ctx.lineWidth = Math.max(1.5, strokeWidth * zoom);
        ctx.lineCap = 'round';
        const { x: x1, y: y1 } = inter.startVp;
        const { x: x2, y: y2 } = inter.lastVp;
        if (activeShapeKind === 'line' || activeShapeKind === 'arrow') {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          if (activeShapeKind === 'arrow') {
            const a = Math.atan2(y2 - y1, x2 - x1);
            const hl = Math.max(9, ctx.lineWidth * 3.5);
            const sp = Math.PI / 6.5;
            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(x2 - hl * Math.cos(a - sp), y2 - hl * Math.sin(a - sp));
            ctx.moveTo(x2, y2);
            ctx.lineTo(x2 - hl * Math.cos(a + sp), y2 - hl * Math.sin(a + sp));
            ctx.stroke();
          }
        } else if (activeShapeKind === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(
            (x1 + x2) / 2,
            (y1 + y2) / 2,
            Math.max(1, Math.abs(x2 - x1) / 2),
            Math.max(1, Math.abs(y2 - y1) / 2),
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        } else {
          ctx.strokeRect(
            Math.min(x1, x2),
            Math.min(y1, y2),
            Math.abs(x2 - x1),
            Math.abs(y2 - y1),
          );
        }
        ctx.restore();
      } else if (inter.mode === 'lasso' && inter.pointsVp.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#2253C8';
        ctx.fillStyle = 'rgba(34, 83, 200, 0.1)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(inter.pointsVp[0].x, inter.pointsVp[0].y);
        for (let i = 1; i < inter.pointsVp.length; i++) {
          ctx.lineTo(inter.pointsVp[i].x, inter.pointsVp[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [
    activeShapeKind,
    activeTool,
    annotations,
    selectedAnnotationIds,
    strokeWidth,
    toolColour,
    viewportState,
    zoom,
  ]);

  useEffect(() => {
    if (isNearViewport) {
      redrawAnnotations();
    }
  }, [isNearViewport, redrawAnnotations]);

  // Text selection -> highlight / underline / strikethrough / popup
  const handleTextLayerMouseUp = () => {
    if (isReadOnly || !viewportState || !containerRef.current || !textLayerRef.current) return;
    if (
      activeTool !== 'select-text' &&
      activeTool !== 'highlight-text' &&
      activeTool !== 'underline-text' &&
      activeTool !== 'strikethrough-text'
    ) {
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSelectionPopup(null);
      return;
    }

    const range = sel.getRangeAt(0);
    if (!textLayerRef.current.contains(range.commonAncestorContainer)) {
      setSelectionPopup(null);
      return;
    }

    const selectedText = sel.toString().trim();
    if (!selectedText) {
      setSelectionPopup(null);
      return;
    }

    const containerRect = containerRef.current.getBoundingClientRect();
    const rawRects = Array.from(range.getClientRects()).map((r) => ({
      left: r.left - containerRect.left,
      top: r.top - containerRect.top,
      right: r.right - containerRect.left,
      bottom: r.bottom - containerRect.top,
    }));

    const lineRects = mergeLineRects(rawRects);
    if (lineRects.length === 0) {
      setSelectionPopup(null);
      return;
    }

    const pdfRects: PdfRect[] = lineRects.map((lr) => viewportRectToPdfRect(lr, viewportState));
    const underlineLines: PdfLine[] = lineRects.map((lr) => {
      const p1 = viewportState.convertToPdfPoint(lr.left, lr.bottom - 1) as [number, number];
      const p2 = viewportState.convertToPdfPoint(lr.right, lr.bottom - 1) as [number, number];
      return { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] };
    });
    const strikeLines: PdfLine[] = lineRects.map((lr) => {
      const midY = lr.top + (lr.bottom - lr.top) * 0.52;
      const p1 = viewportState.convertToPdfPoint(lr.left, midY) as [number, number];
      const p2 = viewportState.convertToPdfPoint(lr.right, midY) as [number, number];
      return { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] };
    });

    const first = lineRects[0];
    const [ax, ay] = viewportState.convertToPdfPoint(first.right, first.top) as [number, number];

    if (activeTool === 'highlight-text') {
      const now = Date.now();
      onAddAnnotation(
        {
          id: crypto.randomUUID(),
          pdfDocumentId,
          pageNumber,
          kind: 'highlight',
          colour: toolColour,
          opacity: 0.38,
          bounds: computeUnionPdfRect(pdfRects),
          payload: { rects: pdfRects, selectedText },
          createdAt: now,
          updatedAt: now,
        },
        'Highlight text',
      );
      sel.removeAllRanges();
      setSelectionPopup(null);
      return;
    }

    if (activeTool === 'underline-text') {
      const now = Date.now();
      onAddAnnotation(
        {
          id: crypto.randomUUID(),
          pdfDocumentId,
          pageNumber,
          kind: 'underline',
          colour: toolColour,
          opacity: 0.95,
          bounds: computeUnionPdfRect(pdfRects),
          payload: { lines: underlineLines, strokeWidth: 1.5, selectedText },
          createdAt: now,
          updatedAt: now,
        },
        'Underline text',
      );
      sel.removeAllRanges();
      setSelectionPopup(null);
      return;
    }

    if (activeTool === 'strikethrough-text') {
      const now = Date.now();
      onAddAnnotation(
        {
          id: crypto.randomUUID(),
          pdfDocumentId,
          pageNumber,
          kind: 'strikethrough',
          colour: toolColour,
          opacity: 0.95,
          bounds: computeUnionPdfRect(pdfRects),
          payload: { lines: strikeLines, strokeWidth: 1.5, selectedText },
          createdAt: now,
          updatedAt: now,
        },
        'Strikethrough text',
      );
      sel.removeAllRanges();
      setSelectionPopup(null);
      return;
    }

    setSelectionPopup({
      x: Math.max(8, Math.min(pageCssSize.width - 240, first.left)),
      y: Math.max(8, first.top - 42),
      rects: pdfRects,
      underlineLines,
      strikeLines,
      anchorPdf: { x: ax, y: ay },
      selectedText,
    });
  };

  const extractCurrentTextSelection = useCallback((): PdfPageContextMenuSelection | null => {
    if (!viewportState || !containerRef.current || !textLayerRef.current) return null;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    if (!textLayerRef.current.contains(range.commonAncestorContainer)) return null;
    const selectedText = sel.toString().trim();
    if (!selectedText) return null;

    const containerRect = containerRef.current.getBoundingClientRect();
    const rawRects = Array.from(range.getClientRects()).map((r) => ({
      left: r.left - containerRect.left,
      top: r.top - containerRect.top,
      right: r.right - containerRect.left,
      bottom: r.bottom - containerRect.top,
    }));
    const lineRects = mergeLineRects(rawRects);
    if (lineRects.length === 0) return null;

    const rects: PdfRect[] = lineRects.map((lr) => viewportRectToPdfRect(lr, viewportState));
    const underlineLines: PdfLine[] = lineRects.map((lr) => {
      const p1 = viewportState.convertToPdfPoint(lr.left, lr.bottom - 1) as [number, number];
      const p2 = viewportState.convertToPdfPoint(lr.right, lr.bottom - 1) as [number, number];
      return { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] };
    });
    const strikeLines: PdfLine[] = lineRects.map((lr) => {
      const midY = lr.top + (lr.bottom - lr.top) * 0.52;
      const p1 = viewportState.convertToPdfPoint(lr.left, midY) as [number, number];
      const p2 = viewportState.convertToPdfPoint(lr.right, midY) as [number, number];
      return { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] };
    });
    const first = lineRects[0];
    const [ax, ay] = viewportState.convertToPdfPoint(first.right, first.top) as [number, number];
    return {
      rects,
      underlineLines,
      strikeLines,
      anchorPdf: { x: ax, y: ay },
      selectedText,
    };
  }, [viewportState]);

  const applySelectionPayloadAction = useCallback(
    (
      selPayload: PdfPageContextMenuSelection,
      action: 'highlight' | 'underline' | 'strikethrough' | 'comment',
      colourOverride?: string,
    ) => {
      if (isReadOnly) return;
      const now = Date.now();
      const chosenColour =
        colourOverride ??
        (action === 'highlight' && toolColour === '#17233F' ? '#FFE14D' : toolColour);

      if (action === 'highlight') {
        onAddAnnotation(
          {
            id: crypto.randomUUID(),
            pdfDocumentId,
            pageNumber,
            kind: 'highlight',
            colour: chosenColour,
            opacity: 0.38,
            bounds: computeUnionPdfRect(selPayload.rects),
            payload: {
              rects: selPayload.rects,
              selectedText: selPayload.selectedText,
            },
            createdAt: now,
            updatedAt: now,
          },
          'Highlight text',
        );
      } else if (action === 'underline') {
        onAddAnnotation(
          {
            id: crypto.randomUUID(),
            pdfDocumentId,
            pageNumber,
            kind: 'underline',
            colour: chosenColour,
            opacity: 0.95,
            bounds: computeUnionPdfRect(selPayload.rects),
            payload: {
              lines: selPayload.underlineLines,
              strokeWidth: 1.5,
              selectedText: selPayload.selectedText,
            },
            createdAt: now,
            updatedAt: now,
          },
          'Underline text',
        );
      } else if (action === 'strikethrough') {
        onAddAnnotation(
          {
            id: crypto.randomUUID(),
            pdfDocumentId,
            pageNumber,
            kind: 'strikethrough',
            colour: chosenColour,
            opacity: 0.95,
            bounds: computeUnionPdfRect(selPayload.rects),
            payload: {
              lines: selPayload.strikeLines,
              strokeWidth: 1.5,
              selectedText: selPayload.selectedText,
            },
            createdAt: now,
            updatedAt: now,
          },
          'Strikethrough text',
        );
      } else {
        const commentAnn: PdfAnnotation = {
          id: crypto.randomUUID(),
          pdfDocumentId,
          pageNumber,
          kind: 'comment',
          colour: '#2253C8',
          opacity: 1,
          bounds: {
            x: selPayload.anchorPdf.x - 10,
            y: selPayload.anchorPdf.y - 10,
            width: 20,
            height: 20,
          },
          payload: {
            anchorX: selPayload.anchorPdf.x,
            anchorY: selPayload.anchorPdf.y,
            text: '',
            quote: selPayload.selectedText,
            replies: [],
            resolved: false,
          },
          createdAt: now,
          updatedAt: now,
        };
        onAddAnnotation(commentAnn, 'Add comment');
        onOpenComment(commentAnn);
      }
      window.getSelection()?.removeAllRanges();
      setSelectionPopup(null);
    },
    [isReadOnly, onAddAnnotation, onOpenComment, pageNumber, pdfDocumentId, toolColour],
  );

  const applySelectionAction = (action: 'highlight' | 'underline' | 'strikethrough' | 'comment') => {
    if (!selectionPopup || isReadOnly) return;
    applySelectionPayloadAction(selectionPopup, action);
  };

  const openPinEditor = useCallback(
    (ann: PdfAnnotation) => {
      if (ann.kind === 'sticky-note') {
        setStickyDraft(String(ann.payload.text ?? ''));
        setOpenStickyNoteId(ann.id);
      } else {
        onOpenComment(ann);
      }
    },
    [onOpenComment],
  );

  const dispatchContextMenuAt = useCallback(
    (clientX: number, clientY: number, source: ContextMenuInputSource) => {
      if (!onOpenPageContextMenu || !containerRef.current) return;

      // Cancel any live ink/lasso/eraser gesture without committing a dot or mark
      if (interactionRef.current) {
        interactionRef.current = null;
        redrawAnnotations();
      }

      let hitAnnotation: PdfAnnotation | null = null;
      if (viewportState) {
        const rect = containerRef.current.getBoundingClientRect();
        const lx = Math.max(0, Math.min(rect.width, clientX - rect.left));
        const ly = Math.max(0, Math.min(rect.height, clientY - rect.top));
        const [px, py] = viewportState.convertToPdfPoint(lx, ly) as [number, number];
        const tolPdf = Math.max(8, 12 / viewportState.scale);
        hitAnnotation =
          [...annotations]
            .reverse()
            .find((a) => hitTestPdfAnnotation(a, { x: px, y: py }, tolPdf)) ?? null;
      }

      const textSelection = hitAnnotation ? null : extractCurrentTextSelection();
      if (hitAnnotation && !selectedAnnotationIds.includes(hitAnnotation.id)) {
        onSelectAnnotationIds([hitAnnotation.id]);
      }

      onOpenPageContextMenu({
        pageNumber,
        x: clientX,
        y: clientY,
        source,
        hitAnnotation,
        textSelection,
        applyTextAction: applySelectionPayloadAction,
        openPinEditor,
      });
    },
    [
      annotations,
      applySelectionPayloadAction,
      extractCurrentTextSelection,
      onOpenPageContextMenu,
      onSelectAnnotationIds,
      openPinEditor,
      pageNumber,
      redrawAnnotations,
      selectedAnnotationIds,
      viewportState,
    ],
  );

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onOpenPageContextMenu) return;
    const onKeyboardContextMenu = (ev: Event) => {
      const custom = ev as CustomEvent<KeyboardContextMenuDetail>;
      if (custom.detail?.handled) return;
      if (isNativeEditableContextTarget(ev.target)) return;
      if (custom.detail) custom.detail.handled = true;
      ev.preventDefault();
      const rect = el.getBoundingClientRect();
      dispatchContextMenuAt(
        Math.round(rect.left + Math.min(rect.width / 2, 180)),
        Math.round(rect.top + Math.min(rect.height / 2, 160)),
        'keyboard',
      );
    };
    el.addEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKeyboardContextMenu);
    return () => el.removeEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKeyboardContextMenu);
  }, [dispatchContextMenuAt, onOpenPageContextMenu]);

  // Drawing / Lasso / Eraser / Sticky Note / Comment pointer handlers
  const isCanvasOverlayInteractive =
    !isReadOnly &&
    (activeTool === 'pen' ||
      activeTool === 'freehand-highlighter' ||
      activeTool === 'shape' ||
      activeTool === 'eraser' ||
      activeTool === 'lasso' ||
      activeTool === 'sticky-note' ||
      activeTool === 'comment');

  const getLocalVpPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
    };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isSecondaryOrBarrelPointerDown(e)) return;
    if (!isCanvasOverlayInteractive || !viewportState) return;
    e.stopPropagation();
    e.preventDefault();

    const vp = getLocalVpPoint(e);
    const [px, py] = viewportState.convertToPdfPoint(vp.x, vp.y) as [number, number];
    const pdfPt = { x: px, y: py };

    if (activeTool === 'sticky-note') {
      const now = Date.now();
      const noteAnn: PdfAnnotation = {
        id: crypto.randomUUID(),
        pdfDocumentId,
        pageNumber,
        kind: 'sticky-note',
        colour: '#F59E0B',
        opacity: 1,
        bounds: { x: px - 12, y: py - 12, width: 24, height: 24 },
        payload: { anchorX: px, anchorY: py, text: '' },
        createdAt: now,
        updatedAt: now,
      };
      onAddAnnotation(noteAnn, 'Add sticky note');
      setOpenStickyNoteId(noteAnn.id);
      setStickyDraft('');
      return;
    }

    if (activeTool === 'comment') {
      const now = Date.now();
      const commentAnn: PdfAnnotation = {
        id: crypto.randomUUID(),
        pdfDocumentId,
        pageNumber,
        kind: 'comment',
        colour: '#2253C8',
        opacity: 1,
        bounds: { x: px - 12, y: py - 12, width: 24, height: 24 },
        payload: { anchorX: px, anchorY: py, text: '', replies: [], resolved: false },
        createdAt: now,
        updatedAt: now,
      };
      onAddAnnotation(commentAnn, 'Add comment');
      onOpenComment(commentAnn);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'pen' || activeTool === 'freehand-highlighter') {
      const pressure = e.pointerType === 'pen' ? Math.max(0.1, e.pressure || 0.5) : 0.5;
      interactionRef.current = {
        mode: 'stroke',
        pointsVp: [{ x: vp.x, y: vp.y, pressure }],
        pointsPdf: [{ x: px, y: py, pressure }],
        startVp: vp,
        lastVp: vp,
        startPdf: pdfPt,
        erasedIds: new Set(),
        movingAnns: [],
        movingPinAnn: null,
        moved: false,
      };
      redrawAnnotations();
      return;
    }

    if (activeTool === 'shape') {
      interactionRef.current = {
        mode: 'shape',
        pointsVp: [],
        pointsPdf: [],
        startVp: vp,
        lastVp: vp,
        startPdf: pdfPt,
        erasedIds: new Set(),
        movingAnns: [],
        movingPinAnn: null,
        moved: false,
      };
      return;
    }

    if (activeTool === 'eraser') {
      const erased = new Set<string>();
      const tolPdf = Math.max(6, 10 / viewportState.scale);
      for (const ann of annotations) {
        if (hitTestPdfAnnotation(ann, pdfPt, tolPdf)) {
          erased.add(ann.id);
        }
      }
      interactionRef.current = {
        mode: 'eraser',
        pointsVp: [ { ...vp, pressure: 0.5 } ],
        pointsPdf: [],
        startVp: vp,
        lastVp: vp,
        startPdf: pdfPt,
        erasedIds: erased,
        movingAnns: [],
        movingPinAnn: null,
        moved: false,
      };
      redrawAnnotations();
      return;
    }

    if (activeTool === 'lasso') {
      const tolPdf = Math.max(6, 8 / viewportState.scale);
      const selectedSet = new Set(selectedAnnotationIds);
      const hitSelected = annotations.some(
        (ann) => selectedSet.has(ann.id) && hitTestPdfAnnotation(ann, pdfPt, tolPdf),
      );
      if (hitSelected) {
        interactionRef.current = {
          mode: 'move-selected',
          pointsVp: [],
          pointsPdf: [],
          startVp: vp,
          lastVp: vp,
          startPdf: pdfPt,
          erasedIds: new Set(),
          movingAnns: annotations.filter((a) => selectedSet.has(a.id)),
          movingPinAnn: null,
          moved: false,
        };
      } else {
        interactionRef.current = {
          mode: 'lasso',
          pointsVp: [{ ...vp, pressure: 0.5 }],
          pointsPdf: [{ x: px, y: py, pressure: 0.5 }],
          startVp: vp,
          lastVp: vp,
          startPdf: pdfPt,
          erasedIds: new Set(),
          movingAnns: [],
          movingPinAnn: null,
          moved: false,
        };
      }
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const inter = interactionRef.current;
    if (!inter || !viewportState) return;
    e.stopPropagation();

    const vp = getLocalVpPoint(e);
    const [px, py] = viewportState.convertToPdfPoint(vp.x, vp.y) as [number, number];

    if (inter.mode === 'stroke') {
      const pressure = e.pointerType === 'pen' ? Math.max(0.1, e.pressure || 0.5) : 0.5;
      const last = inter.pointsVp[inter.pointsVp.length - 1];
      if (!last || Math.hypot(vp.x - last.x, vp.y - last.y) >= 1.5) {
        inter.pointsVp.push({ x: vp.x, y: vp.y, pressure });
        inter.pointsPdf.push({ x: px, y: py, pressure });
        if (writingFeel && writingFeel.preset !== 'reference') {
          const cfg = resolveTrailConfig(writingFeel);
          if (cfg.enabled && isVisualOnlyTrailStyle(cfg.style)) {
            const maxKeep =
              cfg.style === 'comet'
                ? getTrailCometMaxCount(cfg.length)
                : cfg.style === 'dots'
                  ? getTrailDotMaxCount(cfg.length)
                  : 64;
            const w = Math.max(
              1.2,
              (activeTool === 'freehand-highlighter' ? Math.max(10, strokeWidth * 4) : strokeWidth) *
                zoom,
            );
            trailPointsRef.current.push({ x: vp.x, y: vp.y, time: performance.now(), width: w });
            if (trailPointsRef.current.length > maxKeep) {
              trailPointsRef.current.splice(0, trailPointsRef.current.length - maxKeep);
            }
          } else {
            trailPointsRef.current = [];
          }
        }
        inter.moved = true;
        redrawAnnotations();
      }
    } else if (inter.mode === 'shape') {
      inter.lastVp = vp;
      if (Math.hypot(vp.x - inter.startVp.x, vp.y - inter.startVp.y) > 3) {
        inter.moved = true;
      }
      redrawAnnotations();
    } else if (inter.mode === 'eraser') {
      const tolPdf = Math.max(6, 10 / viewportState.scale);
      const pdfPt = { x: px, y: py };
      let addedAny = false;
      for (const ann of annotations) {
        if (!inter.erasedIds.has(ann.id) && hitTestPdfAnnotation(ann, pdfPt, tolPdf)) {
          inter.erasedIds.add(ann.id);
          addedAny = true;
        }
      }
      if (addedAny) redrawAnnotations();
    } else if (inter.mode === 'lasso') {
      const last = inter.pointsVp[inter.pointsVp.length - 1];
      if (!last || Math.hypot(vp.x - last.x, vp.y - last.y) >= 3) {
        inter.pointsVp.push({ x: vp.x, y: vp.y, pressure: 0.5 });
        inter.pointsPdf.push({ x: px, y: py, pressure: 0.5 });
        if (Math.hypot(vp.x - inter.startVp.x, vp.y - inter.startVp.y) > 4) {
          inter.moved = true;
        }
        redrawAnnotations();
      }
    } else if (inter.mode === 'move-selected') {
      inter.lastVp = vp;
      if (Math.hypot(vp.x - inter.startVp.x, vp.y - inter.startVp.y) > 2) {
        inter.moved = true;
      }
      redrawAnnotations();
    }
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const inter = interactionRef.current;
    if (!inter || !viewportState) return;
    e.stopPropagation();
    interactionRef.current = null;
    trailPointsRef.current = [];
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const vp = getLocalVpPoint(e);
    const [px, py] = viewportState.convertToPdfPoint(vp.x, vp.y) as [number, number];
    const now = Date.now();

    if (inter.mode === 'stroke' && inter.pointsPdf.length > 0) {
      const isHl = activeTool === 'freehand-highlighter';
      const pdfStrokeWidth = isHl
        ? Math.max(10, strokeWidth * 4)
        : Math.max(1, strokeWidth);
      const ann: PdfAnnotation = {
        id: crypto.randomUUID(),
        pdfDocumentId,
        pageNumber,
        kind: isHl ? 'highlighter' : 'pen',
        colour: toolColour,
        opacity: isHl ? 0.36 : 0.96,
        bounds: computePointsPdfBounds(inter.pointsPdf, pdfStrokeWidth / 2 + 2),
        payload: {
          points: inter.pointsPdf,
          strokeWidth: pdfStrokeWidth,
          inputType: e.pointerType,
        },
        createdAt: now,
        updatedAt: now,
      };
      onAddAnnotation(ann, isHl ? 'Freehand highlight' : 'Pen stroke');
    } else if (inter.mode === 'shape' && inter.moved) {
      const ann: PdfAnnotation = {
        id: crypto.randomUUID(),
        pdfDocumentId,
        pageNumber,
        kind: 'shape',
        colour: toolColour,
        opacity: 0.95,
        bounds: computePointsPdfBounds(
          [inter.startPdf, { x: px, y: py }],
          Math.max(2, strokeWidth),
        ),
        payload: {
          shapeKind: activeShapeKind,
          x1: inter.startPdf.x,
          y1: inter.startPdf.y,
          x2: px,
          y2: py,
          strokeWidth: Math.max(1.2, strokeWidth),
          fillColour: 'transparent',
        },
        createdAt: now,
        updatedAt: now,
      };
      onAddAnnotation(ann, 'Draw shape');
    } else if (inter.mode === 'eraser') {
      if (inter.erasedIds.size > 0) {
        const toDelete = annotations.filter((a) => inter.erasedIds.has(a.id));
        onDeleteAnnotations(toDelete, 'Erase PDF annotations');
      }
    } else if (inter.mode === 'lasso') {
      if (inter.moved && inter.pointsPdf.length >= 3) {
        const hits = annotations
          .filter((a) => annotationIntersectsPdfLasso(a, inter.pointsPdf))
          .map((a) => a.id);
        onSelectAnnotationIds(hits);
      } else {
        const tolPdf = Math.max(6, 8 / viewportState.scale);
        const hit = [...annotations]
          .reverse()
          .find((a) => hitTestPdfAnnotation(a, { x: px, y: py }, tolPdf));
        onSelectAnnotationIds(hit ? [hit.id] : []);
      }
    } else if (inter.mode === 'move-selected' && inter.moved) {
      const dxPdf = px - inter.startPdf.x;
      const dyPdf = py - inter.startPdf.y;
      if (Math.hypot(dxPdf, dyPdf) > 0.5) {
        const moved = inter.movingAnns.map((a) => translatePdfAnnotation(a, dxPdf, dyPdf));
        onUpdateAnnotations(inter.movingAnns, moved, 'Move PDF annotations');
      }
    }

    redrawAnnotations();
  };

  // Pin markers (sticky notes & comments) rendered in DOM aligned via viewport.convertToViewportPoint
  const pinAnnotations = annotations.filter(
    (a) => a.kind === 'sticky-note' || a.kind === 'comment',
  );

  return (
    <div
      ref={setContainerNode}
      data-pdf-page={pageNumber}
      tabIndex={-1}
      onContextMenu={(e) => {
        if (isNativeEditableContextTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        const nativeEvt = e.nativeEvent as PointerEvent;
        const src: ContextMenuInputSource =
          nativeEvt && 'pointerType' in nativeEvt && nativeEvt.pointerType === 'pen'
            ? 'pen'
            : 'mouse';
        dispatchContextMenuAt(e.clientX, e.clientY, src);
      }}
      onPointerDownCapture={(e) => {
        if (e.pointerType !== 'touch') return;
        if (isNativeEditableContextTarget(e.target)) return;
        activeTouchIdsRef.current.add(e.pointerId);
        if (activeTouchIdsRef.current.size > 1) {
          clearLongPress();
          return;
        }
        clearLongPress();
        const startX = e.clientX;
        const startY = e.clientY;
        const pointerId = e.pointerId;
        longPressOriginRef.current = { x: startX, y: startY, pointerId };
        longPressTimerRef.current = window.setTimeout(() => {
          clearLongPress();
          dispatchContextMenuAt(startX, startY, 'touch');
        }, 500);
      }}
      onPointerMoveCapture={(e) => {
        if (e.pointerType !== 'touch') return;
        const origin = longPressOriginRef.current;
        if (!origin || origin.pointerId !== e.pointerId) return;
        if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 8) {
          clearLongPress();
        }
      }}
      onPointerUpCapture={(e) => {
        if (e.pointerType !== 'touch') return;
        activeTouchIdsRef.current.delete(e.pointerId);
        if (longPressOriginRef.current?.pointerId === e.pointerId) {
          clearLongPress();
        }
      }}
      onPointerCancelCapture={(e) => {
        if (e.pointerType !== 'touch') return;
        activeTouchIdsRef.current.delete(e.pointerId);
        if (longPressOriginRef.current?.pointerId === e.pointerId) {
          clearLongPress();
        }
      }}
      style={{
        width: `${pageCssSize.width}px`,
        height: `${pageCssSize.height}px`,
      }}
      className="relative mx-auto shrink-0 overflow-hidden rounded-sm border border-slate-300 bg-white shadow-md"
    >
      {!isNearViewport ? (
        <div className="flex h-full w-full items-center justify-center bg-white text-xs text-slate-400">
          Page {pageNumber}
        </div>
      ) : (
        <>
          <canvas
            ref={pdfCanvasRef}
            className="pointer-events-none block select-none"
          />

          <div
            ref={textLayerRef}
            onMouseUp={handleTextLayerMouseUp}
            style={{
              zIndex: isCanvasOverlayInteractive ? 1 : 3,
              pointerEvents: isCanvasOverlayInteractive ? 'none' : 'auto',
            }}
            className="inkdesk-pdf-textlayer textLayer"
          />

          <canvas
            ref={annotCanvasRef}
            onPointerDown={handleOverlayPointerDown}
            onPointerMove={handleOverlayPointerMove}
            onPointerUp={handleOverlayPointerUp}
            onPointerCancel={handleOverlayPointerUp}
            onPointerLeave={() => {
              trailPointsRef.current = [];
            }}
            style={{
              zIndex: isCanvasOverlayInteractive ? 4 : 2,
              pointerEvents: isCanvasOverlayInteractive ? 'auto' : 'none',
              touchAction: isCanvasOverlayInteractive ? 'none' : 'auto',
              cursor:
                activeTool === 'eraser'
                  ? 'cell'
                  : activeTool === 'sticky-note' || activeTool === 'comment'
                    ? 'crosshair'
                    : isCanvasOverlayInteractive
                      ? 'crosshair'
                      : 'default',
            }}
            className="absolute inset-0 block"
          />

          {/* Sticky note & Comment pins */}
          {viewportState &&
            pinAnnotations.map((pin) => {
              const ax = Number(pin.payload.anchorX ?? pin.bounds.x + 12);
              const ay = Number(pin.payload.anchorY ?? pin.bounds.y + 12);
              const [vx, vy] = viewportState.convertToViewportPoint(ax, ay) as [number, number];
              const isSelected = selectedAnnotationIds.includes(pin.id);
              const isSticky = pin.kind === 'sticky-note';
              const isOpen = openStickyNoteId === pin.id;
              const noteText = String(pin.payload.text ?? '');

              return (
                <div
                  key={pin.id}
                  style={{
                    left: `${vx}px`,
                    top: `${vy}px`,
                    zIndex: isOpen ? 20 : 6,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (activeTool === 'eraser' && !isReadOnly) {
                        onDeleteAnnotations([pin], 'Delete note');
                        return;
                      }
                      if (isSticky) {
                        if (isOpen) {
                          setOpenStickyNoteId(null);
                        } else {
                          setStickyDraft(noteText);
                          setOpenStickyNoteId(pin.id);
                        }
                      } else {
                        onOpenComment(pin);
                      }
                    }}
                    title={noteText || (isSticky ? 'Open sticky note' : 'Open comment')}
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-md transition-transform hover:scale-110 ${
                      isSelected ? 'ring-2 ring-[var(--ink-accent)]' : ''
                    }`}
                    style={{ backgroundColor: pin.colour }}
                  >
                    {isSticky ? (
                      <StickyNote className="h-3.5 w-3.5 text-slate-900" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5 text-white" />
                    )}
                  </button>

                  {isSticky && isOpen && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="mt-1.5 w-60 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-slate-900 shadow-xl"
                    >
                      <div className="mb-1.5 flex items-center justify-between font-semibold text-amber-950">
                        <span>Sticky note (Page {pageNumber})</span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteAnnotations([pin], 'Delete sticky note');
                              setOpenStickyNoteId(null);
                            }}
                            aria-label="Delete sticky note"
                            className="rounded p-1 text-amber-800 hover:bg-amber-200/70 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        readOnly={isReadOnly}
                        value={stickyDraft}
                        onChange={(e) => setStickyDraft(e.target.value)}
                        placeholder="Type a note…"
                        className="w-full resize-none rounded border border-amber-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                      />
                      <div className="mt-2 flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setOpenStickyNoteId(null)}
                          className="rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium"
                        >
                          Close
                        </button>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated: PdfAnnotation = {
                                ...pin,
                                payload: { ...pin.payload, text: stickyDraft.trim() },
                                updatedAt: Date.now(),
                              };
                              onUpdateAnnotations([pin], [updated], 'Edit sticky note');
                              setOpenStickyNoteId(null);
                            }}
                            className="rounded bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                          >
                            Save
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

          {/* Floating text selection markup bar */}
          {selectionPopup && !isReadOnly && (
            <div
              onMouseDown={(e) => e.preventDefault()}
              style={{
                left: `${selectionPopup.x}px`,
                top: `${selectionPopup.y}px`,
                zIndex: 30,
              }}
              className="absolute flex items-center gap-1 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-1 text-[11px] font-medium text-[var(--ink-text)] shadow-xl"
            >
              <button
                type="button"
                onClick={() => applySelectionAction('highlight')}
                className="rounded px-2 py-1 hover:bg-yellow-200/70 dark:hover:bg-yellow-500/25"
              >
                Highlight
              </button>
              <button
                type="button"
                onClick={() => applySelectionAction('underline')}
                className="rounded px-2 py-1 underline hover:bg-[var(--ink-surface-muted)]"
              >
                Underline
              </button>
              <button
                type="button"
                onClick={() => applySelectionAction('strikethrough')}
                className="rounded px-2 py-1 line-through hover:bg-[var(--ink-surface-muted)]"
              >
                Strike
              </button>
              <button
                type="button"
                onClick={() => applySelectionAction('comment')}
                className="rounded px-2 py-1 text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
              >
                Comment
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
