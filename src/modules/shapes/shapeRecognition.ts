import type { Point2D, ShapeElement, StrokeElement } from '../../types/inkdesk';
import { buildShapeElement } from './shapeEngine';

function perpDistance(pt: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return Math.hypot(pt.x - a.x, pt.y - a.y);
  return Math.abs(dy * pt.x - dx * pt.y + b.x * a.y - b.y * a.x) / len;
}

function rdpSimplify(points: readonly Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 2) return [...points];
  let maxDist = 0;
  let idx = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, idx + 1), epsilon);
    const right = rdpSimplify(points.slice(idx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

export function recognizeStrokeAsShape(stroke: StrokeElement): ShapeElement | null {
  const pts = stroke.points;
  if (pts.length < 5) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let totalLen = 0;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      totalLen += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    }
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const diag = Math.hypot(width, height);
  if (diag < 20 || totalLen < 20) return null;

  const first = pts[0];
  const last = pts[pts.length - 1];
  const endDist = Math.hypot(last.x - first.x, last.y - first.y);

  // 1. Straight line check (open stroke, minimal deviation from chord)
  if (endDist > diag * 0.72) {
    let maxDev = 0;
    for (const p of pts) {
      const d = perpDistance(p, first, last);
      if (d > maxDev) maxDev = d;
    }
    if (maxDev <= Math.max(6, endDist * 0.075)) {
      return buildShapeElement({
        pageId: stroke.pageId,
        shapeKind: 'line',
        position: { x: Math.min(first.x, last.x), y: Math.min(first.y, last.y) },
        size: {
          width: Math.max(1, Math.abs(last.x - first.x)),
          height: Math.max(1, Math.abs(last.y - first.y)),
        },
        strokeColour: stroke.colour,
        fillColour: 'transparent',
        strokeWidth: stroke.width,
        opacity: stroke.opacity,
        layerOrder: stroke.layerOrder,
        data: { x1: first.x, y1: first.y, x2: last.x, y2: last.y },
      });
    }
  }

  // 2. Closed shape recognition (circle, ellipse, triangle, square, rectangle)
  const isClosed = endDist <= Math.max(32, diag * 0.28);
  if (!isClosed) return null;

  // Check radial variance for circle/ellipse
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(1, width / 2);
  const ry = Math.max(1, height / 2);

  let normRadiusSum = 0;
  const normRadii: number[] = [];
  for (const p of pts) {
    const nx = (p.x - cx) / rx;
    const ny = (p.y - cy) / ry;
    const nr = Math.hypot(nx, ny);
    normRadii.push(nr);
    normRadiusSum += nr;
  }
  const meanNr = normRadiusSum / normRadii.length;
  let variance = 0;
  for (const nr of normRadii) {
    variance += (nr - meanNr) * (nr - meanNr);
  }
  const stdNr = Math.sqrt(variance / normRadii.length);

  // Simplify to count vertices
  const simplified = rdpSimplify(pts, Math.max(8, diag * 0.075));
  const corners =
    simplified.length > 2 &&
    Math.hypot(
      simplified[0].x - simplified[simplified.length - 1].x,
      simplified[0].y - simplified[simplified.length - 1].y,
    ) < Math.max(24, diag * 0.22)
      ? simplified.length - 1
      : simplified.length;

  const aspect = Math.max(width, height) / Math.max(1, Math.min(width, height));

  if (corners === 3 && stdNr > 0.14) {
    return buildShapeElement({
      pageId: stroke.pageId,
      shapeKind: 'triangle',
      position: { x: minX, y: minY },
      size: { width, height },
      strokeColour: stroke.colour,
      fillColour: 'transparent',
      strokeWidth: stroke.width,
      opacity: stroke.opacity,
      layerOrder: stroke.layerOrder,
    });
  }

  if (stdNr < 0.17) {
    if (aspect <= 1.24) {
      const side = (width + height) / 2;
      return buildShapeElement({
        pageId: stroke.pageId,
        shapeKind: 'circle',
        position: { x: cx - side / 2, y: cy - side / 2 },
        size: { width: side, height: side },
        strokeColour: stroke.colour,
        fillColour: 'transparent',
        strokeWidth: stroke.width,
        opacity: stroke.opacity,
        layerOrder: stroke.layerOrder,
      });
    }
    return buildShapeElement({
      pageId: stroke.pageId,
      shapeKind: 'ellipse',
      position: { x: minX, y: minY },
      size: { width, height },
      strokeColour: stroke.colour,
      fillColour: 'transparent',
      strokeWidth: stroke.width,
      opacity: stroke.opacity,
      layerOrder: stroke.layerOrder,
    });
  }

  if (corners === 4 || corners === 5) {
    if (aspect <= 1.18) {
      const side = (width + height) / 2;
      return buildShapeElement({
        pageId: stroke.pageId,
        shapeKind: 'square',
        position: { x: cx - side / 2, y: cy - side / 2 },
        size: { width: side, height: side },
        strokeColour: stroke.colour,
        fillColour: 'transparent',
        strokeWidth: stroke.width,
        opacity: stroke.opacity,
        layerOrder: stroke.layerOrder,
      });
    }
    return buildShapeElement({
      pageId: stroke.pageId,
      shapeKind: 'rectangle',
      position: { x: minX, y: minY },
      size: { width, height },
      strokeColour: stroke.colour,
      fillColour: 'transparent',
      strokeWidth: stroke.width,
      opacity: stroke.opacity,
      layerOrder: stroke.layerOrder,
    });
  }

  return null;
}
