import {
  degrees,
  LineCapStyle,
  PDFDocument,
  rgb,
  StandardFonts,
  type PDFPage,
  type RGB,
} from 'pdf-lib';
import type { PdfAnnotation } from '../../types/inkdesk';
import type { PdfLine, PdfRect, PdfShapeKind, PdfStrokePoint } from './pdfAnnotations';

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return rgb(r, g, b);
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return rgb(r, g, b);
    }
  }
  return rgb(0.13, 0.33, 0.78);
}

function toWinAnsiSafe(text: string): string {
  // Replace non-WinAnsi characters cleanly so StandardFonts.Helvetica never throws
  return text
    .replace(/[\r\n]+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function drawQuadraticStrokeInPdf(
  pdfPage: PDFPage,
  points: readonly PdfStrokePoint[],
  colour: RGB,
  thickness: number,
  opacity: number,
): void {
  if (points.length === 0) return;

  if (points.length === 1) {
    pdfPage.drawCircle({
      x: points[0].x,
      y: points[0].y,
      size: Math.max(0.6, thickness / 2),
      color: colour,
      opacity,
    });
    return;
  }

  const drawSeg = (x1: number, y1: number, x2: number, y2: number) => {
    pdfPage.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: Math.max(0.5, thickness),
      color: colour,
      opacity,
      lineCap: LineCapStyle.Round,
    });
  };

  if (points.length === 2) {
    drawSeg(points[0].x, points[0].y, points[1].x, points[1].y);
    return;
  }

  let prevX = points[0].x;
  let prevY = points[0].y;
  for (let i = 1; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    // Subdivide quadratic curve into 3 clean segments
    for (let s = 1; s <= 3; s++) {
      const t = s / 3;
      const mt = 1 - t;
      const nx = mt * mt * prevX + 2 * mt * t * p1.x + t * t * midX;
      const ny = mt * mt * prevY + 2 * mt * t * p1.y + t * t * midY;
      const px =
        s === 1
          ? prevX
          : ((3 - s + 1) / 3) ** 2 * prevX +
            2 * ((3 - s + 1) / 3) * ((s - 1) / 3) * p1.x +
            ((s - 1) / 3) ** 2 * midX;
      const py =
        s === 1
          ? prevY
          : ((3 - s + 1) / 3) ** 2 * prevY +
            2 * ((3 - s + 1) / 3) * ((s - 1) / 3) * p1.y +
            ((s - 1) / 3) ** 2 * midY;
      drawSeg(px, py, nx, ny);
    }
    prevX = midX;
    prevY = midY;
  }

  const last = points[points.length - 1];
  drawSeg(prevX, prevY, last.x, last.y);
}

export async function exportAnnotatedPdf(params: {
  sourcePdfBlob: Blob;
  fileName: string;
  annotations: readonly PdfAnnotation[];
  viewerRotationDeg: number;
  pageRotations?: Record<number, number>;
}): Promise<Uint8Array> {
  const bytes = new Uint8Array(await params.sourcePdfBlob.arrayBuffer());

  let pdfDoc: PDFDocument;
  try {
    pdfDoc = await PDFDocument.load(bytes);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/encrypt|password/i.test(msg)) {
      throw new Error(
        `“${params.fileName}” is password-protected or encrypted, so Inkdesk cannot write annotations into an exported copy. Your original file and saved annotations remain safe inside Inkdesk.`,
      );
    }
    throw new Error(
      `Could not export “${params.fileName}” (${msg || 'the PDF structure could not be modified'}).`,
    );
  }

  if (pdfDoc.isEncrypted) {
    throw new Error(
      `“${params.fileName}” is protected/encrypted, so an annotated copy cannot be exported. Your original file and saved annotations remain safe inside Inkdesk.`,
    );
  }

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const byPage = new Map<number, PdfAnnotation[]>();
  for (const ann of params.annotations) {
    const list = byPage.get(ann.pageNumber) ?? [];
    list.push(ann);
    byPage.set(ann.pageNumber, list);
  }

  const totalPages = pdfDoc.getPageCount();
  for (let i = 0; i < totalPages; i++) {
    const pdfPage = pdfDoc.getPage(i);
    const origAngle = pdfPage.getRotation().angle;
    const perPageRot = params.pageRotations?.[i + 1] ?? 0;
    const extraRot = params.viewerRotationDeg + perPageRot;
    const finalAngle = ((origAngle + extraRot) % 360 + 360) % 360;
    if (extraRot !== 0) {
      pdfPage.setRotation(degrees(finalAngle));
    }

    const pageAnns = byPage.get(i + 1) ?? [];
    if (pageAnns.length === 0) continue;

    for (const ann of pageAnns) {
      const colour = hexToRgb(ann.colour || '#FFE14D');
      const alpha = Math.max(0.05, Math.min(1, ann.opacity));

      if (ann.kind === 'highlight') {
        const rects = (ann.payload.rects as PdfRect[] | undefined) ?? [ann.bounds];
        for (const r of rects) {
          pdfPage.drawRectangle({
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            color: colour,
            opacity: Math.min(0.45, alpha),
          });
        }
      } else if (ann.kind === 'underline' || ann.kind === 'strikethrough') {
        const lines = (ann.payload.lines as PdfLine[] | undefined) ?? [];
        const sw = Math.max(1, Number(ann.payload.strokeWidth ?? 1.5));
        for (const ln of lines) {
          pdfPage.drawLine({
            start: { x: ln.x1, y: ln.y1 },
            end: { x: ln.x2, y: ln.y2 },
            thickness: sw,
            color: colour,
            opacity: alpha,
            lineCap: LineCapStyle.Round,
          });
        }
      } else if (ann.kind === 'pen' || ann.kind === 'highlighter') {
        const pts = (ann.payload.points as PdfStrokePoint[] | undefined) ?? [];
        const sw = Number(ann.payload.strokeWidth ?? (ann.kind === 'highlighter' ? 14 : 2.2));
        drawQuadraticStrokeInPdf(
          pdfPage,
          pts,
          colour,
          sw,
          ann.kind === 'highlighter' ? Math.min(0.42, alpha) : alpha,
        );
      } else if (ann.kind === 'shape') {
        const shapeKind = (ann.payload.shapeKind as PdfShapeKind | undefined) ?? 'rectangle';
        const x1 = Number(ann.payload.x1 ?? ann.bounds.x);
        const y1 = Number(ann.payload.y1 ?? ann.bounds.y);
        const x2 = Number(ann.payload.x2 ?? ann.bounds.x + ann.bounds.width);
        const y2 = Number(ann.payload.y2 ?? ann.bounds.y + ann.bounds.height);
        const sw = Math.max(0.8, Number(ann.payload.strokeWidth ?? 2));
        const fillHex = ann.payload.fillColour as string | undefined;
        const hasFill = Boolean(fillHex && fillHex !== 'transparent');

        if (shapeKind === 'line' || shapeKind === 'arrow') {
          pdfPage.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: sw,
            color: colour,
            opacity: alpha,
            lineCap: LineCapStyle.Round,
          });
          if (shapeKind === 'arrow') {
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const headLen = Math.max(7, sw * 3.4);
            const spread = Math.PI / 6.5;
            pdfPage.drawLine({
              start: { x: x2, y: y2 },
              end: {
                x: x2 - headLen * Math.cos(angle - spread),
                y: y2 - headLen * Math.sin(angle - spread),
              },
              thickness: sw,
              color: colour,
              opacity: alpha,
              lineCap: LineCapStyle.Round,
            });
            pdfPage.drawLine({
              start: { x: x2, y: y2 },
              end: {
                x: x2 - headLen * Math.cos(angle + spread),
                y: y2 - headLen * Math.sin(angle + spread),
              },
              thickness: sw,
              color: colour,
              opacity: alpha,
              lineCap: LineCapStyle.Round,
            });
          }
        } else if (shapeKind === 'ellipse') {
          pdfPage.drawEllipse({
            x: (x1 + x2) / 2,
            y: (y1 + y2) / 2,
            xScale: Math.max(1, Math.abs(x2 - x1) / 2),
            yScale: Math.max(1, Math.abs(y2 - y1) / 2),
            borderColor: colour,
            borderWidth: sw,
            borderOpacity: alpha,
            color: hasFill && fillHex ? hexToRgb(fillHex) : undefined,
            opacity: hasFill ? Math.min(0.35, alpha) : undefined,
          });
        } else {
          pdfPage.drawRectangle({
            x: Math.min(x1, x2),
            y: Math.min(y1, y2),
            width: Math.max(1, Math.abs(x2 - x1)),
            height: Math.max(1, Math.abs(y2 - y1)),
            borderColor: colour,
            borderWidth: sw,
            borderOpacity: alpha,
            color: hasFill && fillHex ? hexToRgb(fillHex) : undefined,
            opacity: hasFill ? Math.min(0.35, alpha) : undefined,
          });
        }
      } else if (ann.kind === 'sticky-note' || ann.kind === 'comment') {
        const ax = Number(ann.payload.anchorX ?? ann.bounds.x + ann.bounds.width / 2);
        const ay = Number(ann.payload.anchorY ?? ann.bounds.y + ann.bounds.height / 2);
        const rawText = String(ann.payload.text ?? '').trim();
        const safeText = toWinAnsiSafe(rawText || (ann.kind === 'sticky-note' ? 'Note' : 'Comment'));

        // Draw pin marker at exact PDF point
        pdfPage.drawCircle({
          x: ax,
          y: ay,
          size: 7,
          color: colour,
          borderColor: rgb(0.1, 0.14, 0.25),
          borderWidth: 1,
          opacity: 0.95,
        });

        // Draw compact upright callout card respecting page rotation
        const textSnippet = safeText.length > 72 ? `${safeText.slice(0, 69)}...` : safeText;
        const cardWidth = Math.min(200, Math.max(84, textSnippet.length * 4.8 + 18));
        const cardHeight = 22;
        const rad = (finalAngle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        // Offset slightly from the pin along rotated right/down
        const localDx = 10;
        const localDy = -cardHeight / 2;
        const originX = ax + localDx * cos - localDy * sin;
        const originY = ay + localDx * sin + localDy * cos;

        pdfPage.drawRectangle({
          x: originX,
          y: originY,
          width: cardWidth,
          height: cardHeight,
          rotate: degrees(finalAngle),
          color: rgb(1, 0.98, 0.86),
          borderColor: colour,
          borderWidth: 1,
          opacity: 0.94,
        });

        const textLocalX = 6;
        const textLocalY = 7;
        const textX = originX + textLocalX * cos - textLocalY * sin;
        const textY = originY + textLocalX * sin + textLocalY * cos;

        pdfPage.drawText(textSnippet, {
          x: textX,
          y: textY,
          size: 8.5,
          font: ann.kind === 'sticky-note' ? fontBold : font,
          color: rgb(0.09, 0.14, 0.25),
          rotate: degrees(finalAngle),
        });
      }
    }
  }

  return pdfDoc.save();
}
