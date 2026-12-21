import { getStroke } from 'perfect-freehand';
import { PAGE_SIZES, UNITS_PER_MM } from '../../constants/app';
import type {
  AttachmentElement,
  BookmarkElement,
  CustomPenSettings,
  EquationElement,
  ImageElement,
  MediaElement,
  Page,
  PageBreakElement,
  PageElement,
  PenToolKind,
  PressureFeel,
  PrintoutElement,
  ShapeElement,
  StrokeElement,
  StrokeInputType,
  StrokePoint,
  TextElement,
} from '../../types/inkdesk';
import { DAY1_PEN_COLOURS, DEFAULT_CUSTOM_PEN } from '../../constants/app';
import { renderShapeElement } from '../shapes/shapeEngine';
import { drawTemplateOverlay } from '../templates/templatesEngine';
import type { StrokePointBuffer } from './strokeBuffer';

export interface VisiblePageBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function getPageDimensions(
  page: Page,
  elements?: readonly PageElement[],
): { width: number; height: number } {
  if (page.size === 'custom' && page.customWidth && page.customHeight) {
    return page.orientation === 'landscape'
      ? {
          width: Math.max(page.customWidth, page.customHeight),
          height: Math.min(page.customWidth, page.customHeight),
        }
      : {
          width: Math.min(page.customWidth, page.customHeight),
          height: Math.max(page.customWidth, page.customHeight),
        };
  }
  if (page.size === 'infinite') {
    let maxW = page.orientation === 'landscape' ? 2200 : 1800;
    let maxH = page.orientation === 'landscape' ? 1800 : 2400;
    if (elements) {
      for (const el of elements) {
        if (el.pageId !== page.id) continue;
        maxW = Math.max(maxW, Math.ceil(el.position.x + el.size.width + 240));
        maxH = Math.max(maxH, Math.ceil(el.position.y + el.size.height + 240));
      }
    }
    return { width: maxW, height: maxH };
  }
  const preset =
    page.size === 'custom' ? PAGE_SIZES.A4 : (PAGE_SIZES[page.size] ?? PAGE_SIZES.A4);
  if (page.orientation === 'landscape') {
    return { width: preset.height, height: preset.width };
  }
  return { width: preset.width, height: preset.height };
}

export const MAX_CANVAS_SIDE_PX = 8192;
export const MAX_CANVAS_AREA_PX = 15_900_000;

export function clampCanvasSize(
  cssWidth: number,
  cssHeight: number,
  rawDpr: number,
): { dpr: number; pixelW: number; pixelH: number } {
  const safeW = Math.max(1, cssWidth);
  const safeH = Math.max(1, cssHeight);
  let dpr = Math.min(2, Math.max(0.5, rawDpr || 1));

  if (safeW * dpr > MAX_CANVAS_SIDE_PX) {
    dpr = Math.min(dpr, MAX_CANVAS_SIDE_PX / safeW);
  }
  if (safeH * dpr > MAX_CANVAS_SIDE_PX) {
    dpr = Math.min(dpr, MAX_CANVAS_SIDE_PX / safeH);
  }
  const area = safeW * dpr * (safeH * dpr);
  if (area > MAX_CANVAS_AREA_PX) {
    dpr *= Math.sqrt(MAX_CANVAS_AREA_PX / area);
  }
  dpr = Math.max(0.25, dpr);

  return {
    dpr,
    pixelW: Math.min(MAX_CANVAS_SIDE_PX, Math.max(1, Math.round(safeW * dpr))),
    pixelH: Math.min(MAX_CANVAS_SIDE_PX, Math.max(1, Math.round(safeH * dpr))),
  };
}

const HEX_COLOUR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const FUNC_COLOUR_RE = /^(rgb|rgba|hsl|hsla)\(\s*[0-9.%\s,/+-]+\)$/i;

export function isValidPaperColour(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'transparent') return false;
  return HEX_COLOUR_RE.test(trimmed) || FUNC_COLOUR_RE.test(trimmed);
}

export function normalizePaperColour(raw: string | undefined | null): string {
  if (!isValidPaperColour(raw)) return '#FFFFFF';
  return raw!.trim();
}

export function parseColourToRgb(raw: string): [number, number, number] {
  const safe = normalizePaperColour(raw);
  if (safe.startsWith('#')) {
    const clean = safe.slice(1);
    const full =
      clean.length === 3
        ? clean
            .split('')
            .map((c) => c + c)
            .join('')
        : clean;
    return [
      parseInt(full.slice(0, 2), 16) || 0,
      parseInt(full.slice(2, 4), 16) || 0,
      parseInt(full.slice(4, 6), 16) || 0,
    ];
  }
  const m = safe.match(/rgb\w?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (m) {
    return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
  }
  return [255, 255, 255];
}

export function isDarkColour(hex: string): boolean {
  if (!hex || hex === 'transparent') return false;
  const [rRaw, gRaw, bRaw] = parseColourToRgb(hex);
  const r = rRaw / 255;
  const g = gRaw / 255;
  const b = bRaw / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum < 0.42;
}

export function drawPaperBackground(
  ctx: CanvasRenderingContext2D,
  page: Page,
  width: number,
  height: number,
  visibleBounds?: VisiblePageBounds,
  preserveTransparent = false,
): void {
  ctx.save();
  const minX = visibleBounds ? Math.max(0, visibleBounds.minX) : 0;
  const minY = visibleBounds ? Math.max(0, visibleBounds.minY) : 0;
  const maxX = visibleBounds ? Math.min(width, visibleBounds.maxX) : width;
  const maxY = visibleBounds ? Math.min(height, visibleBounds.maxY) : height;

  const isTransparent = preserveTransparent && page.paper?.colour?.trim().toLowerCase() === 'transparent';
  const paperColour = isTransparent ? 'transparent' : normalizePaperColour(page.paper?.colour);
  const darkPaper = isTransparent ? false : isDarkColour(paperColour);

  if (!isTransparent) {
    ctx.fillStyle = paperColour;
    ctx.fillRect(minX, minY, Math.max(0, maxX - minX), Math.max(0, maxY - minY));
  }

  const pattern = page.paper.pattern;
  const lineColour = page.paper.lineColour || (darkPaper ? '#334155' : '#CBD5E1');
  const lineAlpha = Math.max(0.2, Math.min(1, page.paper.lineOpacity ?? 0.85));
  const rawSpacing = page.paper.spacing > 3 ? page.paper.spacing : Math.round(7.1 * UNITS_PER_MM * 100) / 100;

  ctx.globalAlpha = lineAlpha;

  if (pattern === 'ruled' || pattern === 'wide-ruled' || pattern === 'narrow-ruled') {
    const defaultGap =
      pattern === 'wide-ruled'
        ? 8.7 * UNITS_PER_MM
        : pattern === 'narrow-ruled'
          ? 6.35 * UNITS_PER_MM
          : 7.1 * UNITS_PER_MM;
    const spacing = page.paper.spacing > 3 ? rawSpacing : Math.round(defaultGap * 100) / 100;
    const topMargin = Math.round(24 * UNITS_PER_MM);
    const leftMargin = Math.round(26 * UNITS_PER_MM);

    ctx.strokeStyle = lineColour;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    const startY =
      minY <= topMargin
        ? topMargin
        : topMargin + Math.ceil((minY - topMargin) / spacing) * spacing;
    for (let y = startY; y <= Math.min(height - 16, maxY); y += spacing) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();

    if (
      (page.template === 'ruled' || page.template === 'college-ruled' || page.template === 'wide-ruled' || page.template === 'narrow-ruled') &&
      leftMargin >= minX &&
      leftMargin <= maxX
    ) {
      ctx.strokeStyle = darkPaper ? '#F87171' : '#E6A8A8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftMargin, minY);
      ctx.lineTo(leftMargin, maxY);
      ctx.stroke();
    }
  } else if (pattern === 'grid' || pattern === 'small-grid' || pattern === 'large-grid') {
    const defaultGrid =
      pattern === 'small-grid'
        ? 4 * UNITS_PER_MM
        : pattern === 'large-grid'
          ? 10 * UNITS_PER_MM
          : 5 * UNITS_PER_MM;
    const gridSpacing = page.paper.spacing > 3 ? rawSpacing : Math.round(defaultGrid * 100) / 100;
    ctx.strokeStyle = lineColour;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    const startX = Math.max(gridSpacing, Math.ceil(minX / gridSpacing) * gridSpacing);
    const startY = Math.max(gridSpacing, Math.ceil(minY / gridSpacing) * gridSpacing);
    for (let x = startX; x <= maxX; x += gridSpacing) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = startY; y <= maxY; y += gridSpacing) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();
  } else if (pattern === 'engineering') {
    // 2 mm minor squares, bold every 1 cm (5 minor squares)
    const minor = Math.max(4, Math.min(18, rawSpacing > 12 ? 2 * UNITS_PER_MM : rawSpacing));
    const major = minor * 5;

    ctx.strokeStyle = lineColour;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    const startX = Math.max(0, Math.floor(minX / minor) * minor);
    const startY = Math.max(0, Math.floor(minY / minor) * minor);
    for (let x = startX; x <= maxX; x += minor) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = startY; y <= maxY; y += minor) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();

    ctx.lineWidth = 1.25;
    ctx.beginPath();
    const startMajorX = Math.max(0, Math.floor(minX / major) * major);
    const startMajorY = Math.max(0, Math.floor(minY / major) * major);
    for (let x = startMajorX; x <= maxX; x += major) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = startMajorY; y <= maxY; y += major) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();
  } else if (pattern === 'dotted') {
    const dotGap = Math.max(8, rawSpacing);
    const startX = Math.max(dotGap, Math.ceil(minX / dotGap) * dotGap);
    const startY = Math.max(dotGap, Math.ceil(minY / dotGap) * dotGap);
    ctx.fillStyle = lineColour;
    for (let y = startY; y <= maxY; y += dotGap) {
      for (let x = startX; x <= maxX; x += dotGap) {
        ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
      }
    }
  } else if (pattern === 'isometric') {
    const isoGap = Math.max(12, rawSpacing);
    const tan30 = Math.tan(Math.PI / 6);
    const hStep = isoGap * Math.cos(Math.PI / 6);
    const vSpan = width * tan30;

    ctx.strokeStyle = lineColour;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    // Vertical grid lines
    const startX = Math.max(0, Math.floor(minX / hStep) * hStep);
    for (let x = startX; x <= maxX; x += hStep) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    // Diagonal +30 deg & -30 deg lines
    const stepY = isoGap;
    for (let y = -vSpan; y <= height + vSpan; y += stepY) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y + vSpan);
      ctx.moveTo(0, y + vSpan);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  drawTemplateOverlay(ctx, page, width, height, darkPaper);

  ctx.restore();
}

// Cache procedural graphite pencil patterns keyed by colour
const pencilPatternCache = new Map<string, CanvasPattern>();
const softGrainPatternCache = new Map<string, CanvasPattern>();
let inkResourcesWarmed = false;

function buildGrainTile(colour: string, variant: 'pencil' | 'soft'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  tctx.fillStyle = colour;
  tctx.fillRect(0, 0, 64, 64);

  const img = tctx.getImageData(0, 0, 64, 64);
  const data = img.data;
  let seed = variant === 'pencil' ? 1337 : 4242;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const r = (seed & 0xff) / 255;
    if (variant === 'pencil') {
      if (r < 0.24) {
        data[i + 3] = Math.round(data[i + 3] * 0.26);
      } else if (r < 0.46) {
        data[i + 3] = Math.round(data[i + 3] * 0.66);
      }
    } else if (r < 0.28) {
      data[i + 3] = Math.round(data[i + 3] * 0.58);
    }
  }
  tctx.putImageData(img, 0, 0);
  return tile;
}

function getPencilPattern(
  ctx: CanvasRenderingContext2D,
  colour: string,
  variant: 'pencil' | 'soft' = 'pencil',
): CanvasPattern | null {
  const cache = variant === 'pencil' ? pencilPatternCache : softGrainPatternCache;
  const cached = cache.get(colour);
  if (cached) return cached;

  const tile = buildGrainTile(colour, variant);
  if (!tile) return null;

  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    if (cache.size >= 32) {
      const firstKey = cache.keys().next().value;
      if (firstKey !== undefined) cache.delete(firstKey);
    }
    cache.set(colour, pattern);
  }
  return pattern;
}

/**
 * Pre-warms pencil/custom grain patterns and runs a tiny dummy stroke so the first
 * real pen stroke on a tablet pays zero compilation or texture-build latency.
 */
export function warmInkResources(): void {
  if (inkResourcesWarmed || typeof document === 'undefined') return;
  inkResourcesWarmed = true;
  const scratch = document.createElement('canvas');
  scratch.width = 16;
  scratch.height = 16;
  const ctx = scratch.getContext('2d');
  if (!ctx) return;

  for (const c of DAY1_PEN_COLOURS) {
    getPencilPattern(ctx, c.value, 'pencil');
  }
  getPencilPattern(ctx, '#475569', 'soft');
  getPencilPattern(ctx, '#17233F', 'soft');

  // Warm up perfect-freehand code path once
  try {
    getStroke(
      [
        [2, 2, 0.4],
        [6, 6, 0.6],
        [10, 8, 0.5],
      ],
      { size: 3, simulatePressure: false },
    );
  } catch {
    // ignore
  }
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  outline: number[][],
): void {
  if (outline.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) {
    const p0 = outline[i - 1];
    const p1 = outline[i];
    const midX = (p0[0] + p1[0]) / 2;
    const midY = (p0[1] + p1[1]) / 2;
    ctx.quadraticCurveTo(p0[0], p0[1], midX, midY);
  }
  ctx.closePath();
  ctx.fill();
}

function drawUniformSpline(
  ctx: CanvasRenderingContext2D,
  points: readonly StrokePoint[],
  width: number,
  lineCap: CanvasLineCap = 'round',
): void {
  if (points.length === 0) return;

  ctx.lineCap = lineCap;
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, Math.max(width / 2, 0.75), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
    ctx.stroke();
    return;
  }

  for (let i = 1; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
  }

  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawCalligraphyRibbon(
  ctx: CanvasRenderingContext2D,
  points: readonly StrokePoint[],
  width: number,
  isPen: boolean,
  pressureSensitivity: number,
  nibAngleDeg = 45,
): void {
  if (points.length === 0) return;
  const nibAngle = -(nibAngleDeg * Math.PI) / 180;
  if (points.length === 1) {
    ctx.save();
    ctx.translate(points[0].x, points[0].y);
    ctx.rotate(nibAngle);
    ctx.beginPath();
    ctx.ellipse(0, 0, width * 0.78, width * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Smooth spine points first via midpoint pass
  const smoothed: StrokePoint[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    smoothed.push({
      ...points[i],
      x: (points[i - 1].x + 2 * points[i].x + points[i + 1].x) / 4,
      y: (points[i - 1].y + 2 * points[i].y + points[i + 1].y) / 4,
    });
  }
  smoothed.push(points[points.length - 1]);

  const halfLen = width * 0.8;
  const dxBase = Math.cos(nibAngle) * halfLen;
  const dyBase = Math.sin(nibAngle) * halfLen;

  const leftSide: { x: number; y: number }[] = [];
  const rightSide: { x: number; y: number }[] = [];

  for (const pt of smoothed) {
    const scale = isPen
      ? 0.58 + (0.42 + pt.pressure * 0.8) * pressureSensitivity + (1 - pressureSensitivity) * 0.42
      : 1;
    const dx = dxBase * scale;
    const dy = dyBase * scale;
    leftSide.push({ x: pt.x - dx, y: pt.y - dy });
    rightSide.push({ x: pt.x + dx, y: pt.y + dy });
  }

  ctx.beginPath();
  ctx.moveTo(leftSide[0].x, leftSide[0].y);
  for (let i = 1; i < leftSide.length; i++) {
    ctx.lineTo(leftSide[i].x, leftSide[i].y);
  }
  for (let i = rightSide.length - 1; i >= 0; i--) {
    ctx.lineTo(rightSide[i].x, rightSide[i].y);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Computes speed-adjusted fountain pen pressure samples (slower = slightly thicker)
 * while preserving caller-applied stylus pressure feel.
 */
function buildFountainPfPoints(
  points: readonly StrokePoint[],
  sens: number,
): number[][] {
  const out = new Array<number[]>(points.length);
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    let speedFactor = 0.5;
    if (i > 0) {
      const prev = points[i - 1];
      const dt = Math.max(1, p.time - prev.time);
      const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
      const speed = dist / dt; // page units per ms
      // Slower (< 0.25) blooms thicker; fast (> 1.4) thins slightly
      speedFactor = 1 - Math.min(1, speed / 1.45);
    }
    const baseP = 0.5 + (p.pressure - 0.5) * Math.max(0.2, sens * 1.1);
    const modulated = baseP * 0.72 + (0.28 + speedFactor * 0.52) * 0.28;
    out[i] = [p.x, p.y, Math.max(0.06, Math.min(1, modulated))];
  }
  return out;
}

export interface RenderStrokeOptions {
  overrideAlpha?: number;
  performanceMode?: boolean;
  /** Disable start/end taper for mid-stroke sliding window draws */
  suppressEndTaper?: boolean;
  suppressStartTaper?: boolean;
}

export function renderSingleStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Pick<
    StrokeElement,
    | 'tool'
    | 'colour'
    | 'width'
    | 'opacity'
    | 'points'
    | 'smoothing'
    | 'pressureSensitivity'
    | 'inputType'
    | 'nibAngleDeg'
    | 'customParams'
  >,
  options?: RenderStrokeOptions,
): void {
  const { points, tool, colour, width } = stroke;
  if (points.length === 0) return;

  const isPen = stroke.inputType === 'pen';
  const sens = stroke.pressureSensitivity ?? 0.75;
  const smooth = stroke.smoothing ?? 0.55;
  const effectiveAlpha = options?.overrideAlpha ?? stroke.opacity;
  const perfMode = Boolean(options?.performanceMode);

  ctx.save();
  ctx.globalAlpha = effectiveAlpha;
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;

  // Highlighter: crisp uniform stroke (caller handles offscreen self-crossing & layer blend)
  if (tool === 'highlighter') {
    drawUniformSpline(ctx, points, width, 'round');
    ctx.restore();
    return;
  }

  // Fineliner: strictly thin, uniform, crisp, ZERO pressure effect
  if (tool === 'fineliner') {
    drawUniformSpline(ctx, points, Math.max(0.8, width * 0.82), 'round');
    ctx.restore();
    return;
  }

  // Gel pen: smooth, slightly bolder than ballpoint, vivid colour, no taper, round ends
  if (tool === 'gel') {
    drawUniformSpline(ctx, points, width * 1.18, 'round');
    ctx.restore();
    return;
  }

  // Calligraphy: adjustable flat nib angle (default 45°)
  if (tool === 'calligraphy') {
    drawCalligraphyRibbon(
      ctx,
      points,
      width,
      isPen,
      sens,
      stroke.nibAngleDeg ?? 45,
    );
    ctx.restore();
    return;
  }

  // Pencil: textured graphite pattern, opacity & width rise with pressure, tilt widens it
  if (tool === 'pencil') {
    if (!perfMode) {
      const pattern = getPencilPattern(ctx, colour, 'pencil');
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.strokeStyle = pattern;
      }
    }

    if (!isPen) {
      ctx.globalAlpha = effectiveAlpha * (perfMode ? 0.62 : 0.78);
      drawUniformSpline(ctx, points, width * 0.95, 'round');
    } else {
      let sumP = 0;
      const pfInput = new Array<number[]>(points.length);
      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        const tiltMag = Math.min(70, Math.hypot(p.tiltX || 0, p.tiltY || 0));
        const tiltFactor = 1 + (tiltMag / 70) * 1.15; // tilting pencil widens shading stroke
        const pr = 0.5 + (p.pressure - 0.5) * sens;
        sumP += p.pressure;
        pfInput[i] = [p.x, p.y, Math.max(0.08, Math.min(1, pr * tiltFactor))];
      }
      const avgP = sumP / points.length;
      const pressureAlpha = 0.34 + Math.min(1, avgP) * 0.62;
      ctx.globalAlpha = effectiveAlpha * (perfMode ? pressureAlpha * 0.9 : pressureAlpha);

      const outline = getStroke(pfInput, {
        size: width * 1.16,
        thinning: 0.42 * sens,
        smoothing: 0.32 + smooth * 0.38,
        streamline: 0.22 + smooth * 0.32,
        simulatePressure: false,
        start: { taper: options?.suppressStartTaper ? 0 : width * 0.35, cap: true },
        end: { taper: options?.suppressEndTaper ? 0 : width * 0.35, cap: true },
      });
      drawPolygonPath(ctx, outline);
    }
    ctx.restore();
    return;
  }

  // Custom pen: user controls width range, pressure response, taper, opacity, smoothing, texture
  if (tool === 'custom') {
    const cp: CustomPenSettings = stroke.customParams ?? DEFAULT_CUSTOM_PEN;
    const baseOpacity = options?.overrideAlpha ?? cp.opacity;
    ctx.globalAlpha = baseOpacity;
    if (!perfMode && cp.texture !== 'none') {
      const pattern = getPencilPattern(
        ctx,
        colour,
        cp.texture === 'grain' ? 'pencil' : 'soft',
      );
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.strokeStyle = pattern;
      }
    }
    if (!isPen) {
      drawUniformSpline(ctx, points, width * ((cp.minWidthFactor + cp.maxWidthFactor) * 0.5), 'round');
      ctx.restore();
      return;
    }
    const prResp = cp.pressureResponse;
    const pfCustom = points.map((p) => {
      const mapped = cp.minWidthFactor + (cp.maxWidthFactor - cp.minWidthFactor) * p.pressure;
      const blended = 1 + (mapped - 1) * prResp;
      return [p.x, p.y, Math.max(0.06, Math.min(1, blended * 0.55))];
    });
    const taperPx = width * cp.taper * 1.4;
    const outline = getStroke(pfCustom, {
      size: width * Math.max(1, cp.maxWidthFactor * 0.8),
      thinning: Math.max(0, Math.min(0.95, 0.25 + prResp * 0.65)),
      smoothing: 0.15 + cp.smoothing * 0.78,
      streamline: 0.1 + cp.smoothing * 0.68,
      simulatePressure: false,
      start: { taper: options?.suppressStartTaper ? 0 : taperPx, cap: true },
      end: { taper: options?.suppressEndTaper ? 0 : taperPx, cap: true },
    });
    drawPolygonPath(ctx, outline);
    ctx.restore();
    return;
  }

  // Mouse / touch on ballpoint, fountain, brush -> guaranteed even thickness (zero pressure!)
  if (!isPen) {
    const mouseWidth = tool === 'brush' ? width * 1.25 : width;
    drawUniformSpline(ctx, points, mouseWidth, 'round');
    if (tool === 'fountain' && !options?.suppressStartTaper && points.length >= 2) {
      // Subtle ink bloom dots at start/end for fountain authenticity
      const first = points[0];
      const last = points[points.length - 1];
      ctx.beginPath();
      ctx.arc(first.x, first.y, width * 0.54, 0, Math.PI * 2);
      ctx.fill();
      if (!options?.suppressEndTaper) {
        ctx.beginPath();
        ctx.arc(last.x, last.y, width * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // Pen / graphics tablet pressure-sensitive rendering via perfect-freehand
  if (tool === 'fountain') {
    const pfFountain = buildFountainPfPoints(points, sens);
    const outline = getStroke(pfFountain, {
      size: width * 1.26,
      thinning: Math.min(0.88, 0.66 * Math.max(0.35, sens)),
      smoothing: 0.45 + smooth * 0.42,
      streamline: 0.32 + smooth * 0.36,
      simulatePressure: false,
      start: { taper: options?.suppressStartTaper ? 0 : width * 0.68, cap: true },
      end: { taper: options?.suppressEndTaper ? 0 : width * 0.95, cap: true },
    });
    drawPolygonPath(ctx, outline);
    // Soft ink bloom at start/end of completed fountain stroke
    if (!options?.suppressStartTaper) {
      const startPt = points[0];
      ctx.globalAlpha = effectiveAlpha * 0.24;
      ctx.beginPath();
      ctx.arc(startPt.x, startPt.y, Math.max(1.2, width * (0.45 + startPt.pressure * 0.35)), 0, Math.PI * 2);
      ctx.fill();
    }
    if (!options?.suppressEndTaper && points.length > 2) {
      const endPt = points[points.length - 1];
      ctx.globalAlpha = effectiveAlpha * 0.2;
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, Math.max(1.1, width * (0.42 + endPt.pressure * 0.32)), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tool === 'brush') {
    const pfPoints = points.map((p) => {
      const centered = 0.5 + (p.pressure - 0.5) * Math.max(0.25, sens * 1.25);
      return [p.x, p.y, Math.max(0.04, Math.min(1, centered))];
    });
    const outline = getStroke(pfPoints, {
      size: width * 1.65,
      thinning: Math.min(0.95, 0.88 * Math.max(0.4, sens)),
      smoothing: 0.5 + smooth * 0.42,
      streamline: 0.38 + smooth * 0.4,
      simulatePressure: false,
      start: { taper: options?.suppressStartTaper ? 0 : width * 1.7, cap: true },
      end: { taper: options?.suppressEndTaper ? 0 : width * 2.0, cap: true },
    });
    drawPolygonPath(ctx, outline);
  } else {
    // Ballpoint: even line, light pressure response, opaque, round ends
    const pfPoints = points.map((p) => {
      const centered = 0.5 + (p.pressure - 0.5) * Math.min(0.55, sens * 0.45);
      return [p.x, p.y, Math.max(0.25, Math.min(0.85, centered))];
    });
    const outline = getStroke(pfPoints, {
      size: width * 1.04,
      thinning: 0.26 * Math.min(0.75, sens),
      smoothing: 0.38 + smooth * 0.42,
      streamline: 0.28 + smooth * 0.36,
      simulatePressure: false,
      start: { taper: 0, cap: true },
      end: { taper: 0, cap: true },
    });
    drawPolygonPath(ctx, outline);
  }

  ctx.restore();
}

/**
 * Returns true when a live stroke can be appended strictly segment-by-segment
 * without clearing or redrawing previous points.
 */
export function isIncrementalSegmentTool(
  tool: PenToolKind,
  inputType: StrokeInputType,
): boolean {
  if (tool === 'highlighter' || tool === 'fineliner' || tool === 'gel') return true;
  if (inputType !== 'pen' && tool !== 'calligraphy') return true;
  return false;
}

/**
 * Draws only the newest quadratic segment from a StrokePointBuffer onto the live canvas.
 */
export function drawBufferIncrementalSegment(
  ctx: CanvasRenderingContext2D,
  buffer: StrokePointBuffer,
  fromIndex: number,
  tool: PenToolKind,
  colour: string,
  width: number,
  opacity: number,
  inputType: StrokeInputType,
): void {
  const n = buffer.count;
  if (n === 0) return;

  const drawWidth =
    tool === 'fineliner'
      ? Math.max(0.8, width * 0.82)
      : tool === 'gel'
        ? width * 1.18
        : tool === 'brush' && inputType !== 'pen'
          ? width * 1.25
          : tool === 'pencil' && inputType !== 'pen'
            ? width * 0.95
            : width;

  ctx.save();
  ctx.globalAlpha = tool === 'highlighter' ? 1 : opacity;
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = drawWidth;

  if (n === 1) {
    ctx.beginPath();
    ctx.arc(buffer.x[0], buffer.y[0], Math.max(drawWidth * 0.5, 0.75), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const start = Math.max(1, fromIndex);
  ctx.beginPath();
  for (let i = start; i < n; i += 1) {
    if (i === 1) {
      const midX = (buffer.x[0] + buffer.x[1]) * 0.5;
      const midY = (buffer.y[0] + buffer.y[1]) * 0.5;
      ctx.moveTo(buffer.x[0], buffer.y[0]);
      ctx.lineTo(n === 2 ? buffer.x[1] : midX, n === 2 ? buffer.y[1] : midY);
    } else {
      const prevMidX = (buffer.x[i - 2] + buffer.x[i - 1]) * 0.5;
      const prevMidY = (buffer.y[i - 2] + buffer.y[i - 1]) * 0.5;
      const curMidX = (buffer.x[i - 1] + buffer.x[i]) * 0.5;
      const curMidY = (buffer.y[i - 1] + buffer.y[i]) * 0.5;
      ctx.moveTo(prevMidX, prevMidY);
      ctx.quadraticCurveTo(buffer.x[i - 1], buffer.y[i - 1], curMidX, curMidY);
      if (i === n - 1) {
        ctx.lineTo(buffer.x[i], buffer.y[i]);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Stamps a completed stroke directly onto the cached static or highlighter layer canvas
 * in O(1) without clearing or redrawing existing strokes.
 */
export function appendStrokeToCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeElement,
  page: Page,
  canvasPixelWidth: number,
  canvasPixelHeight: number,
  dprZoom: number,
  visLeftCss: number,
  visTopCss: number,
  dpr: number,
  options?: {
    useDirectAlphaForHighlighter?: boolean;
    performanceMode?: boolean;
  },
): void {
  if (stroke.tool === 'highlighter') {
    const scratch = getHighlighterScratch(canvasPixelWidth, canvasPixelHeight);
    const sctx = scratch?.getContext('2d');
    if (scratch && sctx) {
      sctx.save();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, scratch.width, scratch.height);
      sctx.setTransform(dprZoom, 0, 0, dprZoom, -visLeftCss * dpr, -visTopCss * dpr);
      renderSingleStroke(sctx, stroke, {
        overrideAlpha: 1,
        performanceMode: options?.performanceMode,
      });
      sctx.restore();

      const darkPaper = isDarkColour(page.paper.colour || '#FFFFFF');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = stroke.opacity;
      ctx.globalCompositeOperation = options?.useDirectAlphaForHighlighter
        ? 'source-over'
        : darkPaper
          ? 'screen'
          : 'multiply';
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
    }
    return;
  }

  ctx.save();
  ctx.setTransform(dprZoom, 0, 0, dprZoom, -visLeftCss * dpr, -visTopCss * dpr);
  renderSingleStroke(ctx, stroke, { performanceMode: options?.performanceMode });
  ctx.restore();
}

// Reusable offscreen scratch canvas so single highlighter strokes never darken where they cross themselves
let hlScratchCanvas: HTMLCanvasElement | null = null;

function getHighlighterScratch(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  let safeW = Math.min(MAX_CANVAS_SIDE_PX, Math.max(1, Math.round(w)));
  let safeH = Math.min(MAX_CANVAS_SIDE_PX, Math.max(1, Math.round(h)));
  const area = safeW * safeH;
  if (area > MAX_CANVAS_AREA_PX) {
    const scale = Math.sqrt(MAX_CANVAS_AREA_PX / area);
    safeW = Math.max(1, Math.floor(safeW * scale));
    safeH = Math.max(1, Math.floor(safeH * scale));
  }
  if (!hlScratchCanvas) {
    hlScratchCanvas = document.createElement('canvas');
  }
  if (hlScratchCanvas.width !== safeW || hlScratchCanvas.height !== safeH) {
    hlScratchCanvas.width = safeW;
    hlScratchCanvas.height = safeH;
  }
  return hlScratchCanvas;
}

export type RenderLayerMode = 'all' | 'highlighter-only' | 'foreground-only';

export function renderPageElementsVisible(
  ctx: CanvasRenderingContext2D,
  elements: readonly PageElement[],
  page: Page,
  visibleBounds: VisiblePageBounds,
  canvasPixelWidth: number,
  canvasPixelHeight: number,
  dprZoom: number,
  visLeftCss: number,
  visTopCss: number,
  dpr: number,
  mode: RenderLayerMode = 'all',
  useDirectAlphaForHighlighter = false,
  performanceMode = false,
): void {
  const ordered = [...elements].sort((a, b) => a.layerOrder - b.layerOrder);
  const highlighterStrokes: StrokeElement[] = [];
  const foregroundElements: (StrokeElement | ShapeElement)[] = [];
  const domPreviewElements: (
    | TextElement
    | EquationElement
    | BookmarkElement
    | PageBreakElement
    | ImageElement
    | MediaElement
    | AttachmentElement
    | PrintoutElement
  )[] = [];

  for (const el of ordered) {
    if (el.type === 'stroke') {
      const pad = el.width * 1.5 + 8;
      if (
        el.position.x + el.size.width + pad < visibleBounds.minX ||
        el.position.x - pad > visibleBounds.maxX ||
        el.position.y + el.size.height + pad < visibleBounds.minY ||
        el.position.y - pad > visibleBounds.maxY
      ) {
        continue;
      }
      if (el.tool === 'highlighter') {
        highlighterStrokes.push(el);
      } else {
        foregroundElements.push(el);
      }
    } else if (el.type === 'shape') {
      const pad = el.strokeWidth * 2 + 28;
      if (
        el.position.x + el.size.width + pad < visibleBounds.minX ||
        el.position.x - pad > visibleBounds.maxX ||
        el.position.y + el.size.height + pad < visibleBounds.minY ||
        el.position.y - pad > visibleBounds.maxY
      ) {
        continue;
      }
      foregroundElements.push(el);
    } else if (
      mode === 'all' &&
      (el.type === 'text' ||
        el.type === 'equation' ||
        el.type === 'bookmark' ||
        el.type === 'page-break' ||
        el.type === 'image' ||
        el.type === 'media' ||
        el.type === 'attachment' ||
        el.type === 'printout')
    ) {
      domPreviewElements.push(el);
    }
  }

  // 0. Thumbnail preview for DOM-backed objects (text boxes, equations, bookmarks, page breaks)
  if (mode === 'all' && domPreviewElements.length > 0) {
    ctx.save();
    ctx.setTransform(dprZoom, 0, 0, dprZoom, -visLeftCss * dpr, -visTopCss * dpr);
    const darkPaper = isDarkColour(page.paper.colour || '#FFFFFF');
    for (const obj of domPreviewElements) {
      if (obj.type === 'page-break') {
        ctx.save();
        ctx.strokeStyle = '#2253C8';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(16, obj.position.y + obj.size.height / 2);
        ctx.lineTo(16 + obj.size.width, obj.position.y + obj.size.height / 2);
        ctx.stroke();
        ctx.restore();
      } else if (obj.type === 'bookmark') {
        ctx.save();
        ctx.fillStyle = obj.colour || '#2253C8';
        ctx.fillRect(obj.position.x, obj.position.y, 16, 22);
        ctx.restore();
      } else if (obj.type === 'printout') {
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.5;
        ctx.fillRect(obj.position.x, obj.position.y, obj.size.width, obj.size.height);
        ctx.strokeRect(obj.position.x, obj.position.y, obj.size.width, obj.size.height);
        ctx.fillStyle = '#64748B';
        ctx.font = '14px sans-serif';
        ctx.fillText(obj.label.slice(0, 24), obj.position.x + 12, obj.position.y + 24);
        ctx.restore();
      } else if (obj.type === 'image') {
        ctx.save();
        ctx.fillStyle = darkPaper ? 'rgba(148,163,184,0.22)' : 'rgba(226,232,240,0.9)';
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.5;
        ctx.fillRect(obj.position.x, obj.position.y, obj.size.width, obj.size.height);
        ctx.strokeRect(obj.position.x, obj.position.y, obj.size.width, obj.size.height);
        ctx.restore();
      } else if (obj.type === 'media' || obj.type === 'attachment') {
        ctx.save();
        ctx.fillStyle = darkPaper ? '#1E293B' : '#F1F5F9';
        ctx.strokeStyle = '#2253C8';
        ctx.lineWidth = 1.5;
        ctx.fillRect(obj.position.x, obj.position.y, obj.size.width, obj.size.height);
        ctx.strokeRect(obj.position.x, obj.position.y, obj.size.width, obj.size.height);
        ctx.restore();
      } else if (obj.type === 'text' || obj.type === 'equation') {
        ctx.save();
        if (obj.backgroundColour && obj.backgroundColour !== 'transparent') {
          ctx.fillStyle = obj.backgroundColour;
          ctx.fillRect(obj.position.x, obj.position.y, obj.size.width, obj.size.height);
        }
        ctx.fillStyle =
          obj.type === 'equation'
            ? obj.colour || (darkPaper ? '#F8FAFC' : '#17233F')
            : darkPaper
              ? '#E2E8F0'
              : '#17233F';
        ctx.font = '14px sans-serif';
        const preview = obj.type === 'text' ? obj.plainText || 'Text' : obj.latex;
        ctx.fillText(preview.slice(0, 28), obj.position.x + 8, obj.position.y + 22);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 1. Highlighter layer (multiply on light paper, screen on dark paper; each stroke drawn opaque to scratch so self-crossing never darkens)
  if (
    (mode === 'all' || mode === 'highlighter-only') &&
    highlighterStrokes.length > 0 &&
    canvasPixelWidth > 0 &&
    canvasPixelHeight > 0
  ) {
    const scratch = getHighlighterScratch(canvasPixelWidth, canvasPixelHeight);
    const sctx = scratch?.getContext('2d');
    const darkPaper = isDarkColour(page.paper.colour || '#FFFFFF');

    if (scratch && sctx) {
      for (const hl of highlighterStrokes) {
        sctx.save();
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, scratch.width, scratch.height);
        sctx.setTransform(dprZoom, 0, 0, dprZoom, -visLeftCss * dpr, -visTopCss * dpr);
        renderSingleStroke(sctx, hl, { overrideAlpha: 1, performanceMode });
        sctx.restore();

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = hl.opacity;
        ctx.globalCompositeOperation = useDirectAlphaForHighlighter
          ? 'source-over'
          : darkPaper
            ? 'screen'
            : 'multiply';
        ctx.drawImage(scratch, 0, 0);
        ctx.restore();
      }
    }
  }

  // 2. Shapes and normal ink strokes rendered in layerOrder so highlighted writing stays readable
  if (mode === 'all' || mode === 'foreground-only') {
    ctx.save();
    ctx.setTransform(dprZoom, 0, 0, dprZoom, -visLeftCss * dpr, -visTopCss * dpr);
    for (const el of foregroundElements) {
      if (el.type === 'shape') {
        renderShapeElement(ctx, el);
      } else {
        renderSingleStroke(ctx, el, { performanceMode });
      }
    }
    ctx.restore();
  }
}

export function computePointsBounds(points: readonly StrokePoint[]): {
  position: { x: number; y: number };
  size: { width: number; height: number };
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }

  if (!Number.isFinite(minX)) {
    return { position: { x: 0, y: 0 }, size: { width: 1, height: 1 } };
  }

  return {
    position: { x: minX, y: minY },
    size: {
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    },
  };
}

export function buildStrokeElement(
  pageId: string,
  points: StrokePoint[],
  tool: PenToolKind,
  colour: string,
  width: number,
  opacity: number,
  layerOrder: number,
  options?: {
    smoothing?: number;
    pressureSensitivity?: number;
    inputType?: StrokeInputType;
    nibAngleDeg?: number;
    customParams?: CustomPenSettings;
    pressureFeel?: PressureFeel;
  },
): StrokeElement {
  const { position, size } = computePointsBounds(points);
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    pageId,
    type: 'stroke',
    tool,
    colour,
    width,
    opacity,
    points,
    smoothing: options?.smoothing ?? 0.55,
    pressureSensitivity: options?.pressureSensitivity ?? 0.75,
    inputType: options?.inputType ?? 'mouse',
    nibAngleDeg: options?.nibAngleDeg,
    customParams: options?.customParams ? { ...options.customParams } : undefined,
    pressureFeel: options?.pressureFeel,
    position,
    size,
    rotation: 0,
    layerOrder,
    groupId: null,
    createdAt: now,
    updatedAt: now,
  };
}
