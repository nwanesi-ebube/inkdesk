import type {
  EraserMode,
  EraserTarget,
  PageElement,
  Point2D,
  StrokeElement,
  StrokePoint,
} from '../../types/inkdesk';
import { hitTestElement } from '../shapes/selectionEngine';
import { computePointsBounds } from './inkRenderer';

function distPointToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}

function segmentsIntersectOrClose(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D,
  threshold: number,
): boolean {
  const threshSq = threshold * threshold;
  if (distPointToSegmentSq(a1.x, a1.y, b1.x, b1.y, b2.x, b2.y) <= threshSq) return true;
  if (distPointToSegmentSq(a2.x, a2.y, b1.x, b1.y, b2.x, b2.y) <= threshSq) return true;
  if (distPointToSegmentSq(b1.x, b1.y, a1.x, a1.y, a2.x, a2.y) <= threshSq) return true;
  if (distPointToSegmentSq(b2.x, b2.y, a1.x, a1.y, a2.x, a2.y) <= threshSq) return true;

  // Also check proper segment intersection
  const d1x = a2.x - a1.x;
  const d1y = a2.y - a1.y;
  const d2x = b2.x - b1.x;
  const d2y = b2.y - b1.y;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) > 1e-6) {
    const t = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / denom;
    const u = ((b1.x - a1.x) * d1y - (b1.y - a1.y) * d1x) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
  }
  return false;
}

function subdivideStrokePoints(points: readonly StrokePoint[], maxStep = 3): StrokePoint[] {
  if (points.length <= 1) return [...points];
  const out: StrokePoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    if (dist > maxStep) {
      const steps = Math.ceil(dist / maxStep);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push({
          x: prev.x + (curr.x - prev.x) * t,
          y: prev.y + (curr.y - prev.y) * t,
          pressure: prev.pressure + (curr.pressure - prev.pressure) * t,
          tiltX: prev.tiltX + (curr.tiltX - prev.tiltX) * t,
          tiltY: prev.tiltY + (curr.tiltY - prev.tiltY) * t,
          time: prev.time + (curr.time - prev.time) * t,
        });
      }
    }
    out.push(curr);
  }
  return out;
}

export interface EraserStepResult {
  removedIds: string[];
  addedStrokes: StrokeElement[];
}

export function applyEraserSegment(
  elements: readonly PageElement[],
  eraserStart: Point2D,
  eraserEnd: Point2D,
  eraserRadius: number,
  mode: EraserMode,
  target: EraserTarget,
): EraserStepResult {
  const minEx = Math.min(eraserStart.x, eraserEnd.x) - eraserRadius;
  const maxEx = Math.max(eraserStart.x, eraserEnd.x) + eraserRadius;
  const minEy = Math.min(eraserStart.y, eraserEnd.y) - eraserRadius;
  const maxEy = Math.max(eraserStart.y, eraserEnd.y) + eraserRadius;

  const removedIds: string[] = [];
  const addedStrokes: StrokeElement[] = [];

  for (const el of elements) {
    if (el.type === 'shape') {
      if (mode !== 'object' || target === 'highlighter') continue;
      const pad = el.strokeWidth + 6;
      if (
        el.position.x + el.size.width + pad < minEx ||
        el.position.x - pad > maxEx ||
        el.position.y + el.size.height + pad < minEy ||
        el.position.y - pad > maxEy
      ) {
        continue;
      }
      const midPt: Point2D = {
        x: (eraserStart.x + eraserEnd.x) / 2,
        y: (eraserStart.y + eraserEnd.y) / 2,
      };
      if (
        hitTestElement(el, eraserStart, eraserRadius) ||
        hitTestElement(el, eraserEnd, eraserRadius) ||
        hitTestElement(el, midPt, eraserRadius)
      ) {
        removedIds.push(el.id);
      }
      continue;
    }

    if (el.type !== 'stroke') continue;
    if (target === 'highlighter' && el.tool !== 'highlighter') continue;

    const pad = el.width * 0.75 + 2;
    if (
      el.position.x + el.size.width + pad < minEx ||
      el.position.x - pad > maxEx ||
      el.position.y + el.size.height + pad < minEy ||
      el.position.y - pad > maxEy
    ) {
      continue;
    }

    const hitThreshold = eraserRadius + el.width * 0.35;

    if (mode === 'stroke' || mode === 'object') {
      let hit = false;
      const pts = el.points;
      if (pts.length === 1) {
        hit =
          distPointToSegmentSq(
            pts[0].x,
            pts[0].y,
            eraserStart.x,
            eraserStart.y,
            eraserEnd.x,
            eraserEnd.y,
          ) <=
          hitThreshold * hitThreshold;
      } else {
        for (let i = 1; i < pts.length; i++) {
          if (
            segmentsIntersectOrClose(
              pts[i - 1],
              pts[i],
              eraserStart,
              eraserEnd,
              hitThreshold,
            )
          ) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        removedIds.push(el.id);
      }
      continue;
    }

    // Partial eraser: split stroke cleanly at erased segments
    const dense = subdivideStrokePoints(el.points, 3);
    const thresholdSq = hitThreshold * hitThreshold;
    const keptChunks: StrokePoint[][] = [];
    let currentChunk: StrokePoint[] = [];
    let anyRemoved = false;

    for (const pt of dense) {
      const distSq = distPointToSegmentSq(
        pt.x,
        pt.y,
        eraserStart.x,
        eraserStart.y,
        eraserEnd.x,
        eraserEnd.y,
      );
      if (distSq <= thresholdSq) {
        anyRemoved = true;
        if (currentChunk.length >= 2 || (dense.length === 1 && currentChunk.length === 1)) {
          keptChunks.push(currentChunk);
        }
        currentChunk = [];
      } else {
        currentChunk.push(pt);
      }
    }

    if (currentChunk.length >= 2 || (dense.length === 1 && currentChunk.length === 1)) {
      keptChunks.push(currentChunk);
    }

    if (!anyRemoved) continue;

    removedIds.push(el.id);
    const now = Date.now();
    for (const chunk of keptChunks) {
      const { position, size } = computePointsBounds(chunk);
      addedStrokes.push({
        ...el,
        id: crypto.randomUUID(),
        points: chunk,
        position,
        size,
        updatedAt: now,
      });
    }
  }

  return { removedIds, addedStrokes };
}
