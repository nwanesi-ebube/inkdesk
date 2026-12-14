import type { PageViewport } from 'pdfjs-dist/types/src/display/page_viewport';
import type { PdfAnnotation, Point2D } from '../../types/inkdesk';
import { db } from '../storage/db';

export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PdfStrokePoint {
  x: number;
  y: number;
  pressure: number;
}

export type PdfShapeKind = 'rectangle' | 'ellipse' | 'line' | 'arrow';

export interface PdfCommentReply {
  id: string;
  text: string;
  createdAt: number;
}

export function viewportRectToPdfRect(
  vpRect: { left: number; top: number; right: number; bottom: number },
  viewport: PageViewport,
): PdfRect {
  const p1 = viewport.convertToPdfPoint(vpRect.left, vpRect.top) as [number, number];
  const p2 = viewport.convertToPdfPoint(vpRect.right, vpRect.bottom) as [number, number];
  const minX = Math.min(p1[0], p2[0]);
  const maxX = Math.max(p1[0], p2[0]);
  const minY = Math.min(p1[1], p2[1]);
  const maxY = Math.max(p1[1], p2[1]);
  return {
    x: minX,
    y: minY,
    width: Math.max(0.5, maxX - minX),
    height: Math.max(0.5, maxY - minY),
  };
}

export function pdfRectToViewportBox(
  pdfRect: PdfRect,
  viewport: PageViewport,
): { left: number; top: number; width: number; height: number } {
  const p1 = viewport.convertToViewportPoint(pdfRect.x, pdfRect.y) as [number, number];
  const p2 = viewport.convertToViewportPoint(
    pdfRect.x + pdfRect.width,
    pdfRect.y + pdfRect.height,
  ) as [number, number];
  const left = Math.min(p1[0], p2[0]);
  const top = Math.min(p1[1], p2[1]);
  return {
    left,
    top,
    width: Math.abs(p2[0] - p1[0]),
    height: Math.abs(p2[1] - p1[1]),
  };
}

export function computeUnionPdfRect(rects: readonly PdfRect[]): PdfRect {
  if (rects.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(0.5, maxX - minX),
    height: Math.max(0.5, maxY - minY),
  };
}

export function computePointsPdfBounds(
  points: readonly { x: number; y: number }[],
  pad = 2,
): PdfRect {
  if (points.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of points) {
    minX = Math.min(minX, pt.x);
    minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x);
    maxY = Math.max(maxY, pt.y);
  }
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(1, maxX - minX + pad * 2),
    height: Math.max(1, maxY - minY + pad * 2),
  };
}

function distToSegment(pt: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

export function hitTestPdfAnnotation(
  ann: PdfAnnotation,
  pdfPt: Point2D,
  tolerancePdf = 8,
): boolean {
  const b = ann.bounds;
  if (
    pdfPt.x < b.x - tolerancePdf ||
    pdfPt.x > b.x + b.width + tolerancePdf ||
    pdfPt.y < b.y - tolerancePdf ||
    pdfPt.y > b.y + b.height + tolerancePdf
  ) {
    return false;
  }

  if (ann.kind === 'pen' || ann.kind === 'highlighter') {
    const pts = (ann.payload.points as PdfStrokePoint[] | undefined) ?? [];
    const width = Number(ann.payload.strokeWidth ?? 2);
    const pad = width / 2 + tolerancePdf;
    if (pts.length === 1) {
      return Math.hypot(pdfPt.x - pts[0].x, pdfPt.y - pts[0].y) <= pad;
    }
    for (let i = 1; i < pts.length; i++) {
      if (distToSegment(pdfPt, pts[i - 1], pts[i]) <= pad) {
        return true;
      }
    }
    return false;
  }

  if (ann.kind === 'underline' || ann.kind === 'strikethrough') {
    const lines = (ann.payload.lines as PdfLine[] | undefined) ?? [];
    for (const ln of lines) {
      if (distToSegment(pdfPt, { x: ln.x1, y: ln.y1 }, { x: ln.x2, y: ln.y2 }) <= tolerancePdf + 3) {
        return true;
      }
    }
    return false;
  }

  if (ann.kind === 'highlight') {
    const rects = (ann.payload.rects as PdfRect[] | undefined) ?? [b];
    return rects.some(
      (r) =>
        pdfPt.x >= r.x - tolerancePdf &&
        pdfPt.x <= r.x + r.width + tolerancePdf &&
        pdfPt.y >= r.y - tolerancePdf &&
        pdfPt.y <= r.y + r.height + tolerancePdf,
    );
  }

  if (ann.kind === 'shape') {
    const shapeKind = ann.payload.shapeKind as PdfShapeKind | undefined;
    if (shapeKind === 'line' || shapeKind === 'arrow') {
      const x1 = Number(ann.payload.x1 ?? b.x);
      const y1 = Number(ann.payload.y1 ?? b.y);
      const x2 = Number(ann.payload.x2 ?? b.x + b.width);
      const y2 = Number(ann.payload.y2 ?? b.y + b.height);
      const sw = Number(ann.payload.strokeWidth ?? 2);
      return distToSegment(pdfPt, { x: x1, y: y1 }, { x: x2, y: y2 }) <= sw / 2 + tolerancePdf;
    }
    return true;
  }

  return true;
}

export function pointInPolygon(pt: Point2D, poly: readonly Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function annotationIntersectsPdfLasso(
  ann: PdfAnnotation,
  pdfPolygon: readonly Point2D[],
): boolean {
  if (ann.kind === 'pen' || ann.kind === 'highlighter') {
    const pts = (ann.payload.points as PdfStrokePoint[] | undefined) ?? [];
    return pts.some((p) => pointInPolygon(p, pdfPolygon));
  }
  if (ann.kind === 'sticky-note' || ann.kind === 'comment') {
    const ax = Number(ann.payload.anchorX ?? ann.bounds.x + ann.bounds.width / 2);
    const ay = Number(ann.payload.anchorY ?? ann.bounds.y + ann.bounds.height / 2);
    return pointInPolygon({ x: ax, y: ay }, pdfPolygon);
  }
  const b = ann.bounds;
  const corners: Point2D[] = [
    { x: b.x + b.width / 2, y: b.y + b.height / 2 },
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x + b.width, y: b.y + b.height },
    { x: b.x, y: b.y + b.height },
  ];
  return corners.some((c) => pointInPolygon(c, pdfPolygon));
}

export function translatePdfAnnotation(
  ann: PdfAnnotation,
  dxPdf: number,
  dyPdf: number,
): PdfAnnotation {
  const payload = structuredClone(ann.payload);

  if (Array.isArray(payload.rects)) {
    payload.rects = (payload.rects as PdfRect[]).map((r) => ({
      ...r,
      x: r.x + dxPdf,
      y: r.y + dyPdf,
    }));
  }
  if (Array.isArray(payload.lines)) {
    payload.lines = (payload.lines as PdfLine[]).map((ln) => ({
      x1: ln.x1 + dxPdf,
      y1: ln.y1 + dyPdf,
      x2: ln.x2 + dxPdf,
      y2: ln.y2 + dyPdf,
    }));
  }
  if (Array.isArray(payload.points)) {
    payload.points = (payload.points as PdfStrokePoint[]).map((pt) => ({
      ...pt,
      x: pt.x + dxPdf,
      y: pt.y + dyPdf,
    }));
  }
  if (typeof payload.x1 === 'number') payload.x1 += dxPdf;
  if (typeof payload.y1 === 'number') payload.y1 += dyPdf;
  if (typeof payload.x2 === 'number') payload.x2 += dxPdf;
  if (typeof payload.y2 === 'number') payload.y2 += dyPdf;
  if (typeof payload.anchorX === 'number') payload.anchorX += dxPdf;
  if (typeof payload.anchorY === 'number') payload.anchorY += dyPdf;

  return {
    ...ann,
    bounds: {
      ...ann.bounds,
      x: ann.bounds.x + dxPdf,
      y: ann.bounds.y + dyPdf,
    },
    payload,
    updatedAt: Date.now(),
  };
}

export function renderPdfAnnotationOnCanvas(
  ctx: CanvasRenderingContext2D,
  ann: PdfAnnotation,
  viewport: PageViewport,
  isSelected = false,
): void {
  const toVp = (px: number, py: number) =>
    viewport.convertToViewportPoint(px, py) as [number, number];

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, ann.opacity));

  if (ann.kind === 'highlight') {
    const rects = (ann.payload.rects as PdfRect[] | undefined) ?? [ann.bounds];
    ctx.fillStyle = ann.colour;
    ctx.globalCompositeOperation = 'multiply';
    for (const r of rects) {
      const box = pdfRectToViewportBox(r, viewport);
      ctx.fillRect(box.left, box.top, box.width, box.height);
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if (ann.kind === 'underline' || ann.kind === 'strikethrough') {
    const lines = (ann.payload.lines as PdfLine[] | undefined) ?? [];
    const sw = Number(ann.payload.strokeWidth ?? 1.5) * viewport.scale;
    ctx.strokeStyle = ann.colour;
    ctx.lineWidth = Math.max(1.2, sw);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const ln of lines) {
      const [x1, y1] = toVp(ln.x1, ln.y1);
      const [x2, y2] = toVp(ln.x2, ln.y2);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  } else if (ann.kind === 'pen' || ann.kind === 'highlighter') {
    const pts = (ann.payload.points as PdfStrokePoint[] | undefined) ?? [];
    if (pts.length > 0) {
      const baseWidth = Number(ann.payload.strokeWidth ?? (ann.kind === 'highlighter' ? 14 : 2.2));
      const strokeCssW = Math.max(1, baseWidth * viewport.scale);
      ctx.strokeStyle = ann.colour;
      ctx.fillStyle = ann.colour;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = strokeCssW;
      if (ann.kind === 'highlighter') {
        ctx.globalCompositeOperation = 'multiply';
      }

      const vpPts = pts.map((p) => {
        const [vx, vy] = toVp(p.x, p.y);
        return { x: vx, y: vy, pressure: p.pressure };
      });

      if (vpPts.length === 1) {
        ctx.beginPath();
        ctx.arc(vpPts[0].x, vpPts[0].y, strokeCssW / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(vpPts[0].x, vpPts[0].y);
        for (let i = 1; i < vpPts.length - 1; i++) {
          const midX = (vpPts[i].x + vpPts[i + 1].x) / 2;
          const midY = (vpPts[i].y + vpPts[i + 1].y) / 2;
          ctx.quadraticCurveTo(vpPts[i].x, vpPts[i].y, midX, midY);
        }
        const last = vpPts[vpPts.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  } else if (ann.kind === 'shape') {
    const shapeKind = (ann.payload.shapeKind as PdfShapeKind | undefined) ?? 'rectangle';
    const x1Pdf = Number(ann.payload.x1 ?? ann.bounds.x);
    const y1Pdf = Number(ann.payload.y1 ?? ann.bounds.y);
    const x2Pdf = Number(ann.payload.x2 ?? ann.bounds.x + ann.bounds.width);
    const y2Pdf = Number(ann.payload.y2 ?? ann.bounds.y + ann.bounds.height);
    const sw = Math.max(1, Number(ann.payload.strokeWidth ?? 2) * viewport.scale);
    const fillColour = ann.payload.fillColour as string | undefined;

    const [vx1, vy1] = toVp(x1Pdf, y1Pdf);
    const [vx2, vy2] = toVp(x2Pdf, y2Pdf);

    ctx.strokeStyle = ann.colour;
    ctx.lineWidth = sw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (fillColour && fillColour !== 'transparent') {
      ctx.fillStyle = fillColour;
    }

    if (shapeKind === 'line' || shapeKind === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(vx1, vy1);
      ctx.lineTo(vx2, vy2);
      ctx.stroke();
      if (shapeKind === 'arrow') {
        const angle = Math.atan2(vy2 - vy1, vx2 - vx1);
        const headLen = Math.max(9, sw * 3.6);
        const spread = Math.PI / 6.5;
        ctx.beginPath();
        ctx.moveTo(vx2, vy2);
        ctx.lineTo(vx2 - headLen * Math.cos(angle - spread), vy2 - headLen * Math.sin(angle - spread));
        ctx.moveTo(vx2, vy2);
        ctx.lineTo(vx2 - headLen * Math.cos(angle + spread), vy2 - headLen * Math.sin(angle + spread));
        ctx.stroke();
      }
    } else if (shapeKind === 'ellipse') {
      const cx = (vx1 + vx2) / 2;
      const cy = (vy1 + vy2) / 2;
      const rx = Math.max(1, Math.abs(vx2 - vx1) / 2);
      const ry = Math.max(1, Math.abs(vy2 - vy1) / 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (fillColour && fillColour !== 'transparent') ctx.fill();
      ctx.stroke();
    } else {
      const left = Math.min(vx1, vx2);
      const top = Math.min(vy1, vy2);
      const w = Math.abs(vx2 - vx1);
      const h = Math.abs(vy2 - vy1);
      ctx.beginPath();
      ctx.rect(left, top, w, h);
      if (fillColour && fillColour !== 'transparent') ctx.fill();
      ctx.stroke();
    }
  }

  if (isSelected) {
    const selBox = pdfRectToViewportBox(ann.bounds, viewport);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#2253C8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(selBox.left - 3, selBox.top - 3, selBox.width + 6, selBox.height + 6);
  }

  ctx.restore();
}

// Persistence helpers for PDF Annotations
export async function loadAnnotationsForPdfDocument(
  pdfDocumentId: string,
): Promise<PdfAnnotation[]> {
  await db.open();
  return db.pdfAnnotations.where('pdfDocumentId').equals(pdfDocumentId).toArray();
}

export async function persistAnnotationUpsert(items: readonly PdfAnnotation[]): Promise<void> {
  if (items.length === 0) return;
  await db.open();
  await db.pdfAnnotations.bulkPut([...items]);
}

export async function persistAnnotationDelete(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.open();
  await db.pdfAnnotations.bulkDelete([...ids]);
}

// Per-PDF-Document Undo / Redo Command System
export interface PdfAnnotationCommand {
  readonly label: string;
  redo(current: PdfAnnotation[]): {
    next: PdfAnnotation[];
    upserts: PdfAnnotation[];
    deletes: string[];
  };
  undo(current: PdfAnnotation[]): {
    next: PdfAnnotation[];
    upserts: PdfAnnotation[];
    deletes: string[];
  };
}

export class AddPdfAnnotationsCommand implements PdfAnnotationCommand {
  readonly label: string;
  private readonly added: PdfAnnotation[];

  constructor(added: PdfAnnotation[], label = 'Add PDF annotation') {
    this.added = added;
    this.label = label;
  }

  redo(current: PdfAnnotation[]) {
    const ids = new Set(this.added.map((a) => a.id));
    return {
      next: [...current.filter((a) => !ids.has(a.id)), ...this.added],
      upserts: this.added,
      deletes: [],
    };
  }

  undo(current: PdfAnnotation[]) {
    const ids = new Set(this.added.map((a) => a.id));
    return {
      next: current.filter((a) => !ids.has(a.id)),
      upserts: [],
      deletes: this.added.map((a) => a.id),
    };
  }
}

export class ReplacePdfAnnotationsCommand implements PdfAnnotationCommand {
  readonly label: string;
  private readonly removed: PdfAnnotation[];
  private readonly added: PdfAnnotation[];

  constructor(
    removed: PdfAnnotation[],
    added: PdfAnnotation[],
    label = 'Edit PDF annotations',
  ) {
    this.removed = removed;
    this.added = added;
    this.label = label;
  }

  redo(current: PdfAnnotation[]) {
    const remIds = new Set(this.removed.map((a) => a.id));
    const addIds = new Set(this.added.map((a) => a.id));
    return {
      next: [
        ...current.filter((a) => !remIds.has(a.id) && !addIds.has(a.id)),
        ...this.added,
      ],
      upserts: this.added,
      deletes: this.removed.map((a) => a.id),
    };
  }

  undo(current: PdfAnnotation[]) {
    const remIds = new Set(this.removed.map((a) => a.id));
    const addIds = new Set(this.added.map((a) => a.id));
    return {
      next: [
        ...current.filter((a) => !remIds.has(a.id) && !addIds.has(a.id)),
        ...this.removed,
      ],
      upserts: this.removed,
      deletes: this.added.map((a) => a.id),
    };
  }
}

export class PdfUndoManager {
  private stacks = new Map<
    string,
    { undo: PdfAnnotationCommand[]; redo: PdfAnnotationCommand[] }
  >();

  private getStack(docId: string) {
    let st = this.stacks.get(docId);
    if (!st) {
      st = { undo: [], redo: [] };
      this.stacks.set(docId, st);
    }
    return st;
  }

  execute(docId: string, cmd: PdfAnnotationCommand, current: PdfAnnotation[]) {
    const res = cmd.redo(current);
    const st = this.getStack(docId);
    st.undo.push(cmd);
    if (st.undo.length > 200) st.undo.shift();
    st.redo = [];
    return res;
  }

  undo(docId: string, current: PdfAnnotation[]) {
    const st = this.getStack(docId);
    const cmd = st.undo.pop();
    if (!cmd) return null;
    const res = cmd.undo(current);
    st.redo.push(cmd);
    return res;
  }

  redo(docId: string, current: PdfAnnotation[]) {
    const st = this.getStack(docId);
    const cmd = st.redo.pop();
    if (!cmd) return null;
    const res = cmd.redo(current);
    st.undo.push(cmd);
    return res;
  }

  canUndo(docId: string): boolean {
    return (this.stacks.get(docId)?.undo.length ?? 0) > 0;
  }

  canRedo(docId: string): boolean {
    return (this.stacks.get(docId)?.redo.length ?? 0) > 0;
  }
}
