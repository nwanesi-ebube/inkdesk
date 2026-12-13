import type { PageElement, Point2D, ShapeElement, StrokeElement } from '../../types/inkdesk';
import { computePointsBounds } from '../ink/inkRenderer';
import { updateConnectorsForMovedElements } from './shapeEngine';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AlignmentGuideLine {
  orientation: 'vertical' | 'horizontal';
  pos: number;
}

export function pointInPolygon(pt: Point2D, polygon: readonly Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function boxesIntersect(a: BoundingBox, b: BoundingBox): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

function distToSegment(pt: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

export function hitTestElement(
  el: PageElement,
  pt: Point2D,
  tolerance = 8,
): boolean {
  if (el.type === 'stroke') {
    const pad = el.width / 2 + tolerance;
    if (
      pt.x < el.position.x - pad ||
      pt.x > el.position.x + el.size.width + pad ||
      pt.y < el.position.y - pad ||
      pt.y > el.position.y + el.size.height + pad
    ) {
      return false;
    }
    if (el.points.length === 1) {
      return Math.hypot(pt.x - el.points[0].x, pt.y - el.points[0].y) <= pad;
    }
    for (let i = 1; i < el.points.length; i++) {
      if (distToSegment(pt, el.points[i - 1], el.points[i]) <= pad) {
        return true;
      }
    }
    return false;
  }

  if (el.type === 'shape') {
    if (
      el.shapeKind === 'line' ||
      el.shapeKind === 'arrow' ||
      el.shapeKind === 'connector'
    ) {
      const a = { x: el.data.x1 ?? el.position.x, y: el.data.y1 ?? el.position.y };
      const b = {
        x: el.data.x2 ?? el.position.x + el.size.width,
        y: el.data.y2 ?? el.position.y + el.size.height,
      };
      return distToSegment(pt, a, b) <= el.strokeWidth / 2 + tolerance;
    }

    const cx = el.position.x + el.size.width / 2;
    const cy = el.position.y + el.size.height / 2;
    const cos = Math.cos(-el.rotation);
    const sin = Math.sin(-el.rotation);
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    const localX = cx + dx * cos - dy * sin;
    const localY = cy + dx * sin + dy * cos;

    if (el.shapeKind === 'curve') {
      const x1 = el.data.x1 ?? el.position.x;
      const y1 = el.data.y1 ?? el.position.y + el.size.height;
      const x2 = el.data.x2 ?? el.position.x + el.size.width;
      const y2 = el.data.y2 ?? el.position.y;
      const qx = el.data.cx ?? (x1 + x2) / 2;
      const qy = el.data.cy ?? Math.min(y1, y2) - Math.max(30, el.size.height * 0.45);
      const localPt = { x: localX, y: localY };
      let prev = { x: x1, y: y1 };
      for (let i = 1; i <= 16; i++) {
        const t = i / 16;
        const mt = 1 - t;
        const next = {
          x: mt * mt * x1 + 2 * mt * t * qx + t * t * x2,
          y: mt * mt * y1 + 2 * mt * t * qy + t * t * y2,
        };
        if (distToSegment(localPt, prev, next) <= el.strokeWidth / 2 + tolerance) {
          return true;
        }
        prev = next;
      }
      return false;
    }

    if (el.shapeKind === 'arc' && (!el.fillColour || el.fillColour === 'transparent')) {
      const r = Math.max(1, Math.min(el.size.width / 2, el.size.height / 2));
      const dist = Math.hypot(localX - cx, localY - cy);
      if (Math.abs(dist - r) > el.strokeWidth / 2 + tolerance) return false;
      const startDeg = el.data.startAngleDeg ?? 0;
      const endDeg = el.data.endAngleDeg ?? 360;
      if (Math.abs(endDeg - startDeg) >= 359) return true;
      let deg = (Math.atan2(localY - cy, localX - cx) * 180) / Math.PI;
      const norm = (a: number) => ((a % 360) + 360) % 360;
      const s = norm(startDeg);
      const e = norm(endDeg);
      deg = norm(deg);
      const span = e >= s ? e - s : 360 - s + e;
      const offset = deg >= s ? deg - s : 360 - s + deg;
      return offset <= span + 4;
    }

    return (
      localX >= el.position.x - tolerance &&
      localX <= el.position.x + el.size.width + tolerance &&
      localY >= el.position.y - tolerance &&
      localY <= el.position.y + el.size.height + tolerance
    );
  }

  return (
    pt.x >= el.position.x - tolerance &&
    pt.x <= el.position.x + el.size.width + tolerance &&
    pt.y >= el.position.y - tolerance &&
    pt.y <= el.position.y + el.size.height + tolerance
  );
}

export function expandSelectionWithGroups(
  selectedIds: Set<string>,
  elements: readonly PageElement[],
): string[] {
  const groupIds = new Set<string>();
  for (const el of elements) {
    if (selectedIds.has(el.id) && el.groupId) {
      groupIds.add(el.groupId);
    }
  }
  const finalIds = new Set<string>(selectedIds);
  if (groupIds.size > 0) {
    for (const el of elements) {
      if (el.groupId && groupIds.has(el.groupId)) {
        finalIds.add(el.id);
      }
    }
  }
  return Array.from(finalIds);
}

export function selectByLasso(
  elements: readonly PageElement[],
  polygon: readonly Point2D[],
): string[] {
  const picked = new Set<string>();
  for (const el of elements) {
    if (el.type === 'stroke') {
      const anyInside = el.points.some((p) => pointInPolygon(p, polygon));
      if (anyInside) picked.add(el.id);
    } else {
      const center = {
        x: el.position.x + el.size.width / 2,
        y: el.position.y + el.size.height / 2,
      };
      const corners: Point2D[] = [
        center,
        el.position,
        { x: el.position.x + el.size.width, y: el.position.y },
        { x: el.position.x + el.size.width, y: el.position.y + el.size.height },
        { x: el.position.x, y: el.position.y + el.size.height },
      ];
      if (corners.some((c) => pointInPolygon(c, polygon))) {
        picked.add(el.id);
      }
    }
  }
  return expandSelectionWithGroups(picked, elements);
}

export function selectByRect(
  elements: readonly PageElement[],
  rect: BoundingBox,
): string[] {
  const picked = new Set<string>();
  for (const el of elements) {
    const elBox: BoundingBox = {
      x: el.position.x,
      y: el.position.y,
      width: el.size.width,
      height: el.size.height,
    };
    if (boxesIntersect(rect, elBox)) {
      if (el.type === 'stroke') {
        const hitPt = el.points.some(
          (p) =>
            p.x >= rect.x &&
            p.x <= rect.x + rect.width &&
            p.y >= rect.y &&
            p.y <= rect.y + rect.height,
        );
        if (hitPt) picked.add(el.id);
      } else {
        picked.add(el.id);
      }
    }
  }
  return expandSelectionWithGroups(picked, elements);
}

export function getElementsBounds(elements: readonly PageElement[]): BoundingBox | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const pad = el.type === 'stroke' ? el.width / 2 : el.type === 'shape' ? el.strokeWidth / 2 : 0;
    minX = Math.min(minX, el.position.x - pad);
    minY = Math.min(minY, el.position.y - pad);
    maxX = Math.max(maxX, el.position.x + el.size.width + pad);
    maxY = Math.max(maxY, el.position.y + el.size.height + pad);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(8, maxX - minX),
    height: Math.max(8, maxY - minY),
  };
}

export function moveElementsByDelta(
  targets: readonly PageElement[],
  dx: number,
  dy: number,
  allPageElements: readonly PageElement[],
): PageElement[] {
  const now = Date.now();
  const movedMap = new Map<string, PageElement>();

  for (const el of targets) {
    if (el.type === 'stroke') {
      const nextPts = el.points.map((p) => ({
        ...p,
        x: Math.round((p.x + dx) * 100) / 100,
        y: Math.round((p.y + dy) * 100) / 100,
      }));
      const { position, size } = computePointsBounds(nextPts);
      movedMap.set(el.id, {
        ...el,
        points: nextPts,
        position,
        size,
        updatedAt: now,
      });
    } else if (el.type === 'shape') {
      const nextData = { ...el.data };
      if (nextData.x1 !== undefined) nextData.x1 += dx;
      if (nextData.y1 !== undefined) nextData.y1 += dy;
      if (nextData.x2 !== undefined) nextData.x2 += dx;
      if (nextData.y2 !== undefined) nextData.y2 += dy;
      if (nextData.cx !== undefined) nextData.cx += dx;
      if (nextData.cy !== undefined) nextData.cy += dy;
      movedMap.set(el.id, {
        ...el,
        position: { x: el.position.x + dx, y: el.position.y + dy },
        data: nextData,
        updatedAt: now,
      });
    } else {
      movedMap.set(el.id, {
        ...el,
        position: { x: el.position.x + dx, y: el.position.y + dy },
        updatedAt: now,
      });
    }
  }

  const connectors = updateConnectorsForMovedElements(movedMap, allPageElements);
  for (const conn of connectors) {
    movedMap.set(conn.id, conn);
  }

  return Array.from(movedMap.values());
}

export function scaleElementsFromBounds(
  targets: readonly PageElement[],
  oldBounds: BoundingBox,
  newBounds: BoundingBox,
  allPageElements: readonly PageElement[],
): PageElement[] {
  const now = Date.now();
  const sx = newBounds.width / Math.max(1, oldBounds.width);
  const sy = newBounds.height / Math.max(1, oldBounds.height);
  const avgScale = (Math.abs(sx) + Math.abs(sy)) / 2;

  const mapPt = (x: number, y: number): Point2D => ({
    x: Math.round((newBounds.x + (x - oldBounds.x) * sx) * 100) / 100,
    y: Math.round((newBounds.y + (y - oldBounds.y) * sy) * 100) / 100,
  });

  const updatedMap = new Map<string, PageElement>();

  for (const el of targets) {
    if (el.type === 'stroke') {
      const nextPts = el.points.map((p) => {
        const mapped = mapPt(p.x, p.y);
        return { ...p, x: mapped.x, y: mapped.y };
      });
      const { position, size } = computePointsBounds(nextPts);
      updatedMap.set(el.id, {
        ...el,
        width: Math.max(0.8, Math.round(el.width * avgScale * 100) / 100),
        points: nextPts,
        position,
        size,
        updatedAt: now,
      });
    } else if (el.type === 'shape') {
      const topLeft = mapPt(el.position.x, el.position.y);
      const nextData = { ...el.data };
      if (nextData.x1 !== undefined && nextData.y1 !== undefined) {
        const p1 = mapPt(nextData.x1, nextData.y1);
        nextData.x1 = p1.x;
        nextData.y1 = p1.y;
      }
      if (nextData.x2 !== undefined && nextData.y2 !== undefined) {
        const p2 = mapPt(nextData.x2, nextData.y2);
        nextData.x2 = p2.x;
        nextData.y2 = p2.y;
      }
      if (nextData.cx !== undefined && nextData.cy !== undefined) {
        const pc = mapPt(nextData.cx, nextData.cy);
        nextData.cx = pc.x;
        nextData.cy = pc.y;
      }
      if (nextData.points) {
        nextData.points = nextData.points.map((p) => ({
          x: p.x * sx,
          y: p.y * sy,
        }));
      }
      updatedMap.set(el.id, {
        ...el,
        position: topLeft,
        size: {
          width: Math.max(4, el.size.width * sx),
          height: Math.max(4, el.size.height * sy),
        },
        data: nextData,
        updatedAt: now,
      });
    } else {
      updatedMap.set(el.id, {
        ...el,
        position: mapPt(el.position.x, el.position.y),
        size: {
          width: Math.max(8, el.size.width * sx),
          height: Math.max(8, el.size.height * sy),
        },
        updatedAt: now,
      });
    }
  }

  const connectors = updateConnectorsForMovedElements(updatedMap, allPageElements);
  for (const conn of connectors) {
    updatedMap.set(conn.id, conn);
  }

  return Array.from(updatedMap.values());
}

export function rotateElementsAroundCenter(
  targets: readonly PageElement[],
  center: Point2D,
  angleDeltaRad: number,
  allPageElements: readonly PageElement[],
): PageElement[] {
  const now = Date.now();
  const cos = Math.cos(angleDeltaRad);
  const sin = Math.sin(angleDeltaRad);

  const rotatePoint = (x: number, y: number): Point2D => {
    const dx = x - center.x;
    const dy = y - center.y;
    return {
      x: Math.round((center.x + dx * cos - dy * sin) * 100) / 100,
      y: Math.round((center.y + dx * sin + dy * cos) * 100) / 100,
    };
  };

  const updatedMap = new Map<string, PageElement>();

  for (const el of targets) {
    if (el.type === 'stroke') {
      const nextPts = el.points.map((p) => {
        const rp = rotatePoint(p.x, p.y);
        return { ...p, x: rp.x, y: rp.y };
      });
      const { position, size } = computePointsBounds(nextPts);
      updatedMap.set(el.id, {
        ...el,
        points: nextPts,
        position,
        size,
        updatedAt: now,
      });
    } else if (el.type === 'shape') {
      const elCenter = {
        x: el.position.x + el.size.width / 2,
        y: el.position.y + el.size.height / 2,
      };
      const newCenter = rotatePoint(elCenter.x, elCenter.y);
      const nextData = { ...el.data };
      if (
        (el.shapeKind === 'line' ||
          el.shapeKind === 'arrow' ||
          el.shapeKind === 'connector' ||
          el.shapeKind === 'curve') &&
        nextData.x1 !== undefined &&
        nextData.y1 !== undefined &&
        nextData.x2 !== undefined &&
        nextData.y2 !== undefined
      ) {
        const p1 = rotatePoint(nextData.x1, nextData.y1);
        const p2 = rotatePoint(nextData.x2, nextData.y2);
        nextData.x1 = p1.x;
        nextData.y1 = p1.y;
        nextData.x2 = p2.x;
        nextData.y2 = p2.y;
        if (nextData.cx !== undefined && nextData.cy !== undefined) {
          const pc = rotatePoint(nextData.cx, nextData.cy);
          nextData.cx = pc.x;
          nextData.cy = pc.y;
        }
        const minX = Math.min(p1.x, p2.x);
        const minY = Math.min(p1.y, p2.y);
        updatedMap.set(el.id, {
          ...el,
          position: { x: minX, y: minY },
          size: {
            width: Math.max(1, Math.abs(p2.x - p1.x)),
            height: Math.max(1, Math.abs(p2.y - p1.y)),
          },
          rotation: 0,
          data: nextData,
          updatedAt: now,
        });
      } else {
        updatedMap.set(el.id, {
          ...el,
          position: {
            x: newCenter.x - el.size.width / 2,
            y: newCenter.y - el.size.height / 2,
          },
          rotation: el.rotation + angleDeltaRad,
          updatedAt: now,
        });
      }
    } else {
      const elCenter = {
        x: el.position.x + el.size.width / 2,
        y: el.position.y + el.size.height / 2,
      };
      const newCenter = rotatePoint(elCenter.x, elCenter.y);
      updatedMap.set(el.id, {
        ...el,
        position: {
          x: newCenter.x - el.size.width / 2,
          y: newCenter.y - el.size.height / 2,
        },
        rotation: el.rotation + angleDeltaRad,
        updatedAt: now,
      });
    }
  }

  const connectors = updateConnectorsForMovedElements(updatedMap, allPageElements);
  for (const conn of connectors) {
    updatedMap.set(conn.id, conn);
  }

  return Array.from(updatedMap.values());
}

export function snapValueToGrid(val: number, gridSize: number): number {
  return Math.round(val / gridSize) * gridSize;
}

export function computeAlignmentGuides(
  movingBox: BoundingBox,
  otherElements: readonly PageElement[],
  selectedIds: Set<string>,
  threshold = 6,
): { dx: number; dy: number; guides: AlignmentGuideLine[] } {
  const mLeft = movingBox.x;
  const mCenterX = movingBox.x + movingBox.width / 2;
  const mRight = movingBox.x + movingBox.width;
  const mTop = movingBox.y;
  const mCenterY = movingBox.y + movingBox.height / 2;
  const mBottom = movingBox.y + movingBox.height;

  let bestDx = 0;
  let bestDistX = threshold + 1;
  let guideX: number | null = null;

  let bestDy = 0;
  let bestDistY = threshold + 1;
  let guideY: number | null = null;

  for (const el of otherElements) {
    if (selectedIds.has(el.id)) continue;
    const oLeft = el.position.x;
    const oCenterX = el.position.x + el.size.width / 2;
    const oRight = el.position.x + el.size.width;
    const oTop = el.position.y;
    const oCenterY = el.position.y + el.size.height / 2;
    const oBottom = el.position.y + el.size.height;

    const xCandidates = [
      [mLeft, oLeft],
      [mCenterX, oCenterX],
      [mRight, oRight],
      [mLeft, oRight],
      [mRight, oLeft],
    ];
    for (const [m, o] of xCandidates) {
      const d = Math.abs(o - m);
      if (d < bestDistX) {
        bestDistX = d;
        bestDx = o - m;
        guideX = o;
      }
    }

    const yCandidates = [
      [mTop, oTop],
      [mCenterY, oCenterY],
      [mBottom, oBottom],
      [mTop, oBottom],
      [mBottom, oTop],
    ];
    for (const [m, o] of yCandidates) {
      const d = Math.abs(o - m);
      if (d < bestDistY) {
        bestDistY = d;
        bestDy = o - m;
        guideY = o;
      }
    }
  }

  const guides: AlignmentGuideLine[] = [];
  if (guideX !== null) guides.push({ orientation: 'vertical', pos: guideX });
  if (guideY !== null) guides.push({ orientation: 'horizontal', pos: guideY });
  return { dx: bestDx, dy: bestDy, guides };
}

export function cloneElementsWithOffset(
  targets: readonly PageElement[],
  dx: number,
  dy: number,
  baseLayerOrder: number,
): PageElement[] {
  const now = Date.now();
  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();

  for (const el of targets) {
    idMap.set(el.id, crypto.randomUUID());
    if (el.groupId && !groupMap.has(el.groupId)) {
      groupMap.set(el.groupId, crypto.randomUUID());
    }
  }

  return targets.map((el, idx) => {
    const newId = idMap.get(el.id)!;
    const newGroupId = el.groupId ? (groupMap.get(el.groupId) ?? null) : null;

    if (el.type === 'stroke') {
      const nextPts = el.points.map((p) => ({
        ...p,
        x: Math.round((p.x + dx) * 100) / 100,
        y: Math.round((p.y + dy) * 100) / 100,
      }));
      const { position, size } = computePointsBounds(nextPts);
      return {
        ...el,
        id: newId,
        groupId: newGroupId,
        layerOrder: baseLayerOrder + idx + 1,
        points: nextPts,
        position,
        size,
        createdAt: now,
        updatedAt: now,
      } satisfies StrokeElement;
    }

    if (el.type === 'shape') {
      const nextData = { ...el.data };
      if (nextData.x1 !== undefined) nextData.x1 += dx;
      if (nextData.y1 !== undefined) nextData.y1 += dy;
      if (nextData.x2 !== undefined) nextData.x2 += dx;
      if (nextData.y2 !== undefined) nextData.y2 += dy;
      if (nextData.cx !== undefined) nextData.cx += dx;
      if (nextData.cy !== undefined) nextData.cy += dy;
      if (nextData.startAnchor) {
        const mappedTarget = idMap.get(nextData.startAnchor.elementId);
        nextData.startAnchor = mappedTarget
          ? { ...nextData.startAnchor, elementId: mappedTarget }
          : null;
      }
      if (nextData.endAnchor) {
        const mappedTarget = idMap.get(nextData.endAnchor.elementId);
        nextData.endAnchor = mappedTarget
          ? { ...nextData.endAnchor, elementId: mappedTarget }
          : null;
      }
      return {
        ...el,
        id: newId,
        groupId: newGroupId,
        layerOrder: baseLayerOrder + idx + 1,
        position: { x: el.position.x + dx, y: el.position.y + dy },
        data: nextData,
        createdAt: now,
        updatedAt: now,
      } satisfies ShapeElement;
    }

    return {
      ...el,
      id: newId,
      groupId: newGroupId,
      layerOrder: baseLayerOrder + idx + 1,
      position: { x: el.position.x + dx, y: el.position.y + dy },
      createdAt: now,
      updatedAt: now,
    };
  });
}
