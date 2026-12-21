import katex from 'katex';
import { PAGE_SIZES } from '../../constants/app';
import type {
  Asset,
  AttachmentElement,
  BookmarkElement,
  EquationElement,
  ImageElement,
  MediaElement,
  Page,
  PageElement,
  PrintoutElement,
  ShapeElement,
  StrokeElement,
  TableElement,
  TextElement,
} from '../../types/inkdesk';
import {
  drawPaperBackground,
  getPageDimensions,
  isDarkColour,
  renderSingleStroke,
} from '../ink/inkRenderer';
import { renderPdfPageToDataUrl } from '../pdf/pdfEngine';
import { getElementsBounds } from '../shapes/selectionEngine';
import { renderShapeElement } from '../shapes/shapeEngine';

export interface ExportSlice {
  x: number;
  y: number;
  width: number;
  height: number;
  pageLabel: string;
}

export interface CompositorOptions {
  includeBackground: boolean;
  transparentPng: boolean;
  scale?: number; // default 2 (~192 DPI)
}

/**
 * Compute printable / exportable slices for a page:
 * - Infinite canvas: crops to the used content area (plus margin) and splits
 *   into page-sized vertical slices, also honouring manual page breaks.
 * - Fixed-size pages: honours explicit PageBreakElements if present, otherwise 1 full page.
 */
export function computeExportSlices(
  page: Page,
  elements: readonly PageElement[],
): ExportSlice[] {
  const pageBreaks = elements
    .filter((el) => el.type === 'page-break')
    .sort((a, b) => a.position.y - b.position.y);

  if (page.size === 'infinite') {
    const contentEls = elements.filter((el) => el.type !== 'page-break');
    const bounds = getElementsBounds(contentEls.length > 0 ? contentEls : elements);
    const a4W = page.orientation === 'landscape' ? PAGE_SIZES.A4.height : PAGE_SIZES.A4.width;
    const a4H = page.orientation === 'landscape' ? PAGE_SIZES.A4.width : PAGE_SIZES.A4.height;

    if (!bounds) {
      return [{ x: 0, y: 0, width: a4W, height: a4H, pageLabel: page.title }];
    }

    const pad = 36;
    const left = Math.max(0, Math.floor(bounds.x - pad));
    const top = Math.max(0, Math.floor(bounds.y - pad));
    const right = Math.ceil(bounds.x + bounds.width + pad);
    const bottom = Math.ceil(bounds.y + bounds.height + pad);
    const width = Math.max(320, right - left);
    // Keep exported slice height proportional to A4 aspect when width is wider than A4
    const maxSliceHeight = Math.max(a4H, Math.round(width * (a4H / a4W)));

    const splitYs: number[] = [top];
    for (const pb of pageBreaks) {
      const py = Math.round(pb.position.y + pb.size.height / 2);
      if (py > top + 40 && py < bottom - 20) {
        splitYs.push(py);
      }
    }
    splitYs.push(bottom);

    const uniqueSortedYs = Array.from(new Set(splitYs)).sort((a, b) => a - b);
    const slices: ExportSlice[] = [];
    for (let i = 0; i < uniqueSortedYs.length - 1; i++) {
      let segStart = uniqueSortedYs[i];
      const segEnd = uniqueSortedYs[i + 1];
      while (segStart < segEnd) {
        const nextEnd = Math.min(segEnd, segStart + maxSliceHeight);
        const h = Math.max(120, nextEnd - segStart);
        slices.push({
          x: left,
          y: segStart,
          width,
          height: h,
          pageLabel: `${page.title} (${slices.length + 1})`,
        });
        segStart = nextEnd;
      }
    }

    return slices.length > 0
      ? slices
      : [{ x: left, y: top, width, height: Math.max(200, bottom - top), pageLabel: page.title }];
  }

  const dims = getPageDimensions(page, elements);
  const validBreaks = pageBreaks
    .map((pb) => Math.round(pb.position.y + pb.size.height / 2))
    .filter((y) => y > 32 && y < dims.height - 32);

  if (validBreaks.length === 0) {
    return [{ x: 0, y: 0, width: dims.width, height: dims.height, pageLabel: page.title }];
  }

  const ys = [0, ...Array.from(new Set(validBreaks)).sort((a, b) => a - b), dims.height];
  const slices: ExportSlice[] = [];
  for (let i = 0; i < ys.length - 1; i++) {
    const h = Math.max(80, ys[i + 1] - ys[i]);
    slices.push({
      x: 0,
      y: ys[i],
      width: dims.width,
      height: h,
      pageLabel: `${page.title} (${i + 1}/${ys.length - 1})`,
    });
  }
  return slices;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to decode for export.'));
    img.src = src;
  });
}

async function drawImageElementToCanvas(
  ctx: CanvasRenderingContext2D,
  el: ImageElement,
  asset: Asset | undefined,
): Promise<void> {
  if (!asset) {
    ctx.save();
    ctx.fillStyle = '#F1F5F9';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(el.position.x, el.position.y, el.size.width, el.size.height);
    ctx.strokeRect(el.position.x, el.position.y, el.size.width, el.size.height);
    ctx.fillStyle = '#64748B';
    ctx.font = '13px "Atkinson Hyperlegible", sans-serif';
    ctx.fillText(el.title || 'Missing image', el.position.x + 12, el.position.y + 24);
    ctx.restore();
    return;
  }

  const url = URL.createObjectURL(asset.data);
  try {
    const img = await loadHtmlImage(url);
    const crop = el.crop ?? { x: 0, y: 0, width: 1, height: 1 };
    const sx = Math.max(0, crop.x * img.naturalWidth);
    const sy = Math.max(0, crop.y * img.naturalHeight);
    const sw = Math.max(1, Math.min(img.naturalWidth - sx, crop.width * img.naturalWidth));
    const sh = Math.max(1, Math.min(img.naturalHeight - sy, crop.height * img.naturalHeight));

    ctx.save();
    const cx = el.position.x + el.size.width / 2;
    const cy = el.position.y + el.size.height / 2;
    ctx.translate(cx, cy);
    if (el.rotation) ctx.rotate(el.rotation);
    ctx.beginPath();
    ctx.rect(-el.size.width / 2, -el.size.height / 2, el.size.width, el.size.height);
    ctx.clip();
    ctx.drawImage(
      img,
      sx,
      sy,
      sw,
      sh,
      -el.size.width / 2,
      -el.size.height / 2,
      el.size.width,
      el.size.height,
    );
    ctx.restore();
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function drawPrintoutElementToCanvas(
  ctx: CanvasRenderingContext2D,
  el: PrintoutElement,
  asset: Asset | undefined,
): Promise<void> {
  ctx.save();
  const cx = el.position.x + el.size.width / 2;
  const cy = el.position.y + el.size.height / 2;
  ctx.translate(cx, cy);
  if (el.rotation) ctx.rotate(el.rotation);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-el.size.width / 2, -el.size.height / 2, el.size.width, el.size.height);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(-el.size.width / 2, -el.size.height / 2, el.size.width, el.size.height);

  if (asset) {
    try {
      const rendered = await renderPdfPageToDataUrl(
        el.assetId,
        asset.data,
        asset.name,
        el.pageNumber,
        Math.max(480, el.size.width),
        2,
      );
      const img = await loadHtmlImage(rendered.dataUrl);
      ctx.drawImage(
        img,
        -el.size.width / 2,
        -el.size.height / 2,
        el.size.width,
        el.size.height,
      );
    } catch {
      ctx.fillStyle = '#64748B';
      ctx.font = '13px "Atkinson Hyperlegible", sans-serif';
      ctx.fillText(el.label, -el.size.width / 2 + 12, -el.size.height / 2 + 24);
    }
  }
  ctx.restore();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawMediaPlaceholderToCanvas(
  ctx: CanvasRenderingContext2D,
  el: MediaElement,
  darkPaper: boolean,
): void {
  ctx.save();
  const cx = el.position.x + el.size.width / 2;
  const cy = el.position.y + el.size.height / 2;
  ctx.translate(cx, cy);
  if (el.rotation) ctx.rotate(el.rotation);

  const x = -el.size.width / 2;
  const y = -el.size.height / 2;
  const w = el.size.width;
  const h = el.size.height;

  drawRoundedRectPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = darkPaper ? '#1E293B' : '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = darkPaper ? '#475569' : '#CBD5E1';
  ctx.stroke();

  // Badge circle on left
  const badgeX = x + 28;
  const badgeY = y + h / 2;
  ctx.beginPath();
  ctx.arc(badgeX, badgeY, 16, 0, Math.PI * 2);
  ctx.fillStyle = el.mediaKind === 'video' ? '#DBEAFE' : '#EDE9FE';
  ctx.fill();
  ctx.fillStyle = el.mediaKind === 'video' ? '#1D4ED8' : '#6D28D9';
  ctx.font = 'bold 12px "Atkinson Hyperlegible", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(el.mediaKind === 'video' ? '▶' : '♪', badgeX, badgeY + 0.5);

  // Label text
  const textX = x + 54;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = darkPaper ? '#F8FAFC' : '#17233F';
  ctx.font = 'bold 13px "Atkinson Hyperlegible", sans-serif';
  const prefix = el.mediaKind === 'video' ? 'Video: ' : 'Audio: ';
  const maxChars = Math.max(14, Math.floor((w - 68) / 7.2));
  const titleLine = `${prefix}${el.title}`.slice(0, maxChars);
  ctx.fillText(titleLine, textX, y + h / 2 - 4);

  ctx.fillStyle = darkPaper ? '#94A3B8' : '#52607A';
  ctx.font = '11px "Atkinson Hyperlegible", sans-serif';
  const sizeStr =
    typeof el.byteSize === 'number' && el.byteSize > 0
      ? ` · ${(el.byteSize / (1024 * 1024) >= 1 ? `${(el.byteSize / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(el.byteSize / 1024)} KB`)}`
      : '';
  ctx.fillText(
    `${el.mediaKind === 'video' ? 'Video' : 'Audio'} placeholder${sizeStr}`,
    textX,
    y + h / 2 + 14,
  );
  ctx.restore();
}

function drawAttachmentToCanvas(
  ctx: CanvasRenderingContext2D,
  el: AttachmentElement,
  darkPaper: boolean,
): void {
  ctx.save();
  const cx = el.position.x + el.size.width / 2;
  const cy = el.position.y + el.size.height / 2;
  ctx.translate(cx, cy);
  if (el.rotation) ctx.rotate(el.rotation);

  const x = -el.size.width / 2;
  const y = -el.size.height / 2;
  const w = el.size.width;
  const h = el.size.height;

  drawRoundedRectPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = darkPaper ? '#1E293B' : '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = darkPaper ? '#475569' : '#CBD5E1';
  ctx.stroke();

  ctx.fillStyle = darkPaper ? '#F8FAFC' : '#17233F';
  ctx.font = 'bold 13px "Atkinson Hyperlegible", sans-serif';
  ctx.fillText(`Attachment: ${el.fileName}`.slice(0, 42), x + 16, y + 36);
  ctx.fillStyle = darkPaper ? '#94A3B8' : '#52607A';
  ctx.font = '12px "Atkinson Hyperlegible", sans-serif';
  const kb = Math.max(1, Math.round(el.byteSize / 1024));
  ctx.fillText(`${el.mimeType || 'File'} · ${kb} KB`, x + 16, y + 60);
  ctx.restore();
}

function drawBookmarkToCanvas(
  ctx: CanvasRenderingContext2D,
  el: BookmarkElement,
  darkPaper: boolean,
): void {
  ctx.save();
  const colour = el.colour || '#2253C8';
  const x = el.position.x;
  const y = el.position.y;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 16, y);
  ctx.lineTo(x + 16, y + 22);
  ctx.lineTo(x + 8, y + 16);
  ctx.lineTo(x, y + 22);
  ctx.closePath();
  ctx.fill();

  ctx.font = 'bold 12px "Atkinson Hyperlegible", sans-serif';
  ctx.fillStyle = darkPaper ? '#F8FAFC' : '#17233F';
  ctx.fillText(el.label || 'Bookmark', x + 22, y + 15);
  ctx.restore();
}

function drawTableElementToCanvas(
  ctx: CanvasRenderingContext2D,
  el: TableElement,
  darkPaper: boolean,
): void {
  const rows = el.rows ?? [];
  if (rows.length === 0) return;
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const rowH = Math.max(24, el.size.height / rows.length);
  const colW = Math.max(40, el.size.width / cols);

  ctx.save();
  const cx = el.position.x + el.size.width / 2;
  const cy = el.position.y + el.size.height / 2;
  ctx.translate(cx, cy);
  if (el.rotation) ctx.rotate(el.rotation);
  const ox = -el.size.width / 2;
  const oy = -el.size.height / 2;

  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols; c++) {
      const cellX = ox + c * colW;
      const cellY = oy + r * rowH;
      if (r === 0) {
        ctx.fillStyle = 'rgba(148,163,184,0.16)';
        ctx.fillRect(cellX, cellY, colW, rowH);
      }
      ctx.strokeStyle = el.borderColour || 'rgba(100,116,139,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cellX, cellY, colW, rowH);

      const text = rows[r]?.[c] ?? '';
      ctx.fillStyle = darkPaper ? '#F8FAFC' : '#17233F';
      ctx.font = `${r === 0 ? 'bold ' : ''}13px "Atkinson Hyperlegible", sans-serif`;
      ctx.fillText(text.slice(0, Math.max(4, Math.floor((colW - 10) / 7))), cellX + 6, cellY + 18);
    }
  }
  ctx.restore();
}

// TipTap JSON Canvas renderer
interface TipTapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: TipTapNode[];
}

interface TextSpanRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  link: boolean;
  superscript: boolean;
  subscript: boolean;
  colour?: string;
  highlight?: string;
  fontFamily: string;
  fontSizePx: number;
}

function collectInlineRuns(
  nodes: TipTapNode[] | undefined,
  baseFontSize: number,
  defaultColour: string,
): TextSpanRun[] {
  const runs: TextSpanRun[] = [];
  if (!nodes) return runs;
  for (const n of nodes) {
    if (n.type === 'hardBreak') {
      runs.push({
        text: '\n',
        bold: false,
        italic: false,
        underline: false,
        strike: false,
        link: false,
        superscript: false,
        subscript: false,
        colour: defaultColour,
        fontFamily: '"Atkinson Hyperlegible", sans-serif',
        fontSizePx: baseFontSize,
      });
      continue;
    }
    if (n.type === 'text' && typeof n.text === 'string') {
      let bold = false;
      let italic = false;
      let underline = false;
      let strike = false;
      let link = false;
      let superscript = false;
      let subscript = false;
      let colour = defaultColour;
      let highlight: string | undefined;
      let fontFamily = '"Atkinson Hyperlegible", system-ui, sans-serif';
      let fontSizePx = baseFontSize;

      for (const m of n.marks ?? []) {
        if (m.type === 'bold') bold = true;
        else if (m.type === 'italic') italic = true;
        else if (m.type === 'underline') underline = true;
        else if (m.type === 'strike') strike = true;
        else if (m.type === 'link') {
          link = true;
          underline = true;
          colour = '#2253C8';
        } else if (m.type === 'superscript') {
          superscript = true;
          fontSizePx = Math.round(baseFontSize * 0.72);
        } else if (m.type === 'subscript') {
          subscript = true;
          fontSizePx = Math.round(baseFontSize * 0.72);
        } else if (m.type === 'highlight' && m.attrs?.color) {
          highlight = String(m.attrs.color);
        } else if (m.type === 'textStyle' && m.attrs) {
          if (m.attrs.color) colour = String(m.attrs.color);
          if (m.attrs.fontFamily) fontFamily = String(m.attrs.fontFamily);
          if (m.attrs.fontSize) {
            const parsed = parseFloat(String(m.attrs.fontSize));
            if (Number.isFinite(parsed) && parsed > 4) fontSizePx = parsed;
          }
        }
      }
      runs.push({
        text: n.text,
        bold,
        italic,
        underline,
        strike,
        link,
        superscript,
        subscript,
        colour,
        highlight,
        fontFamily,
        fontSizePx,
      });
    } else if (n.content) {
      runs.push(...collectInlineRuns(n.content, baseFontSize, defaultColour));
    }
  }
  return runs;
}

function makeCanvasFont(run: TextSpanRun): string {
  const style = run.italic ? 'italic ' : '';
  const weight = run.bold ? 'bold ' : '';
  return `${style}${weight}${run.fontSizePx}px ${run.fontFamily}`;
}

interface PositionedLine {
  segments: Array<{ run: TextSpanRun; text: string; width: number }>;
  totalWidth: number;
  lineHeightPx: number;
  align: 'left' | 'center' | 'right' | 'justify';
}

function layoutRunsIntoLines(
  ctx: CanvasRenderingContext2D,
  runs: TextSpanRun[],
  maxWidth: number,
  lineSpacing: number,
  align: 'left' | 'center' | 'right' | 'justify',
): PositionedLine[] {
  const lines: PositionedLine[] = [];
  let curSegs: Array<{ run: TextSpanRun; text: string; width: number }> = [];
  let curW = 0;
  let maxFs = 15;

  const pushLine = () => {
    lines.push({
      segments: curSegs,
      totalWidth: curW,
      lineHeightPx: Math.max(16, maxFs * lineSpacing),
      align,
    });
    curSegs = [];
    curW = 0;
    maxFs = 15;
  };

  for (const run of runs) {
    if (run.text === '\n') {
      pushLine();
      continue;
    }
    ctx.font = makeCanvasFont(run);
    maxFs = Math.max(maxFs, run.fontSizePx);
    const tokens = run.text.split(/(\s+)/).filter((t) => t.length > 0);
    for (const tok of tokens) {
      const tokW = ctx.measureText(tok).width;
      if (curW > 0 && curW + tokW > maxWidth && tok.trim().length > 0) {
        pushLine();
      }
      if (curSegs.length === 0 && tok.trim().length === 0) {
        continue;
      }
      curSegs.push({ run, text: tok, width: tokW });
      curW += tokW;
    }
  }
  if (curSegs.length > 0 || lines.length === 0) {
    pushLine();
  }
  return lines;
}

function drawLinesInBox(
  ctx: CanvasRenderingContext2D,
  lines: PositionedLine[],
  startX: number,
  startY: number,
  boxWidth: number,
  isRtl: boolean,
): number {
  let y = startY;
  for (const line of lines) {
    let x = startX;
    const effAlign =
      line.align === 'left' && isRtl
        ? 'right'
        : line.align;
    if (effAlign === 'center') {
      x = startX + Math.max(0, (boxWidth - line.totalWidth) / 2);
    } else if (effAlign === 'right') {
      x = startX + Math.max(0, boxWidth - line.totalWidth);
    }

    const baseLineY = y + line.lineHeightPx * 0.76;
    for (const seg of line.segments) {
      ctx.font = makeCanvasFont(seg.run);
      const drawY = seg.run.superscript
        ? baseLineY - seg.run.fontSizePx * 0.35
        : seg.run.subscript
          ? baseLineY + seg.run.fontSizePx * 0.25
          : baseLineY;

      if (seg.run.highlight) {
        ctx.fillStyle = seg.run.highlight;
        ctx.fillRect(
          x,
          drawY - seg.run.fontSizePx * 0.85,
          seg.width,
          seg.run.fontSizePx * 1.15,
        );
      }

      ctx.fillStyle = seg.run.colour || '#17233F';
      ctx.fillText(seg.text, x, drawY);

      if (seg.run.underline) {
        ctx.strokeStyle = seg.run.colour || '#2253C8';
        ctx.lineWidth = Math.max(1, seg.run.fontSizePx * 0.07);
        ctx.beginPath();
        ctx.moveTo(x, drawY + 2);
        ctx.lineTo(x + seg.width, drawY + 2);
        ctx.stroke();
      }
      if (seg.run.strike) {
        ctx.strokeStyle = seg.run.colour || '#17233F';
        ctx.lineWidth = Math.max(1, seg.run.fontSizePx * 0.07);
        ctx.beginPath();
        ctx.moveTo(x, drawY - seg.run.fontSizePx * 0.3);
        ctx.lineTo(x + seg.width, drawY - seg.run.fontSizePx * 0.3);
        ctx.stroke();
      }

      x += seg.width;
    }
    y += line.lineHeightPx;
  }
  return y;
}

function drawTextElementToCanvas(
  ctx: CanvasRenderingContext2D,
  el: TextElement,
  darkPaper: boolean,
): void {
  ctx.save();
  const cx = el.position.x + el.size.width / 2;
  const cy = el.position.y + el.size.height / 2;
  ctx.translate(cx, cy);
  if (el.rotation) ctx.rotate(el.rotation);

  const ox = -el.size.width / 2;
  const oy = -el.size.height / 2;

  if (el.backgroundColour && el.backgroundColour !== 'transparent') {
    drawRoundedRectPath(ctx, ox, oy, el.size.width, el.size.height, 6);
    ctx.fillStyle = el.backgroundColour;
    ctx.fill();
  }

  const padding = 10;
  const innerW = Math.max(40, el.size.width - padding * 2);
  let curY = oy + padding;
  const isRtl = el.direction === 'rtl';
  const lineSpacing = el.lineSpacing ?? 1.4;
  const paraSpacing = el.paragraphSpacing ?? 6;
  const defaultColour = darkPaper ? '#F8FAFC' : '#17233F';

  const doc = el.contentJson as unknown as TipTapNode;
  const blocks = doc?.content ?? [];

  const renderBlock = (block: TipTapNode, indentPx = 0, prefix = ''): void => {
    const t = block.type ?? 'paragraph';
    if (t === 'paragraph' || t === 'heading') {
      const level = Number(block.attrs?.level ?? 1);
      const baseFs =
        t === 'heading'
          ? level === 1
            ? 24
            : level === 2
              ? 19.5
              : 17
          : 15;
      const blockIndent = Number(block.attrs?.indent ?? 0) * 24 + indentPx;
      const align = (block.attrs?.textAlign as 'left' | 'center' | 'right' | 'justify' | undefined) ?? 'left';
      const runs = collectInlineRuns(block.content, baseFs, defaultColour);
      if (t === 'heading') {
        for (const r of runs) r.bold = true;
      }
      if (prefix) {
        ctx.fillStyle = defaultColour;
        ctx.font = `${baseFs}px "Atkinson Hyperlegible", sans-serif`;
        ctx.fillText(prefix, ox + padding + Math.max(0, blockIndent - 16), curY + baseFs * 1.02);
      }
      const lines = layoutRunsIntoLines(
        ctx,
        runs,
        Math.max(40, innerW - blockIndent),
        lineSpacing,
        align,
      );
      curY = drawLinesInBox(
        ctx,
        lines,
        ox + padding + blockIndent,
        curY,
        Math.max(40, innerW - blockIndent),
        isRtl,
      );
      curY += paraSpacing;
    } else if (t === 'bulletList' || t === 'orderedList') {
      const items = block.content ?? [];
      items.forEach((li, idx) => {
        const marker = t === 'bulletList' ? '•' : `${idx + 1}.`;
        const children = li.content ?? [];
        children.forEach((child, cIdx) => {
          renderBlock(child, indentPx + 22, cIdx === 0 ? marker : '');
        });
      });
    } else if (t === 'blockquote') {
      const startY = curY;
      for (const child of block.content ?? []) {
        renderBlock(child, indentPx + 14);
      }
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(ox + padding + indentPx + 2, startY, 3, Math.max(12, curY - startY - 4));
    } else if (t === 'table') {
      const tableRows = (block.content ?? []).filter((r) => r.type === 'tableRow');
      if (tableRows.length === 0) return;
      const colCount = Math.max(1, ...tableRows.map((r) => (r.content ?? []).length));
      const colW = Math.max(36, innerW / colCount);
      for (const row of tableRows) {
        const cells = row.content ?? [];
        let rowHeight = 28;
        const cellLayouts: Array<{ lines: PositionedLine[]; isHeader: boolean }> = [];
        for (let c = 0; c < colCount; c++) {
          const cell = cells[c];
          const isHeader = cell?.type === 'tableHeader';
          const cellRuns: TextSpanRun[] = [];
          for (const p of cell?.content ?? []) {
            const pRuns = collectInlineRuns(p.content, 14, defaultColour);
            if (isHeader) pRuns.forEach((r) => (r.bold = true));
            cellRuns.push(...pRuns);
            cellRuns.push({
              text: '\n',
              bold: false,
              italic: false,
              underline: false,
              strike: false,
              link: false,
              superscript: false,
              subscript: false,
              fontFamily: '"Atkinson Hyperlegible", sans-serif',
              fontSizePx: 14,
            });
          }
          if (cellRuns.length > 0 && cellRuns[cellRuns.length - 1].text === '\n') {
            cellRuns.pop();
          }
          const cLines = layoutRunsIntoLines(ctx, cellRuns, Math.max(24, colW - 12), 1.3, 'left');
          const neededH = Math.max(26, cLines.reduce((s, ln) => s + ln.lineHeightPx, 8));
          rowHeight = Math.max(rowHeight, neededH);
          cellLayouts.push({ lines: cLines, isHeader });
        }

        for (let c = 0; c < colCount; c++) {
          const cxCell = ox + padding + c * colW;
          const info = cellLayouts[c];
          if (info?.isHeader) {
            ctx.fillStyle = 'rgba(148,163,184,0.16)';
            ctx.fillRect(cxCell, curY, colW, rowHeight);
          }
          ctx.strokeStyle = 'rgba(100,116,139,0.55)';
          ctx.lineWidth = 1;
          ctx.strokeRect(cxCell, curY, colW, rowHeight);
          if (info) {
            drawLinesInBox(ctx, info.lines, cxCell + 6, curY + 4, colW - 12, isRtl);
          }
        }
        curY += rowHeight;
      }
      curY += paraSpacing;
    } else if (block.content) {
      for (const child of block.content) renderBlock(child, indentPx);
    }
  };

  if (blocks.length > 0) {
    for (const block of blocks) {
      renderBlock(block, 0);
    }
  } else if (el.plainText) {
    const runs = [
      {
        text: el.plainText,
        bold: false,
        italic: false,
        underline: false,
        strike: false,
        link: false,
        superscript: false,
        subscript: false,
        colour: defaultColour,
        fontFamily: '"Atkinson Hyperlegible", sans-serif',
        fontSizePx: 15,
      },
    ];
    const lines = layoutRunsIntoLines(ctx, runs, innerW, lineSpacing, 'left');
    drawLinesInBox(ctx, lines, ox + padding, curY, innerW, isRtl);
  }

  ctx.restore();
}

/**
 * Renders a KaTeX equation onto the export canvas using offscreen KaTeX layout
 * measurements + vector SVG drawing so fractions, roots, sums, and matrices
 * match the live screen exactly without foreignObject font/CORS issues.
 */
async function drawEquationElementToCanvas(
  ctx: CanvasRenderingContext2D,
  el: EquationElement,
  darkPaper: boolean,
): Promise<void> {
  if (typeof document === 'undefined') return;
  try {
    await document.fonts.ready;
  } catch {
    // ignore
  }

  const displayColour =
    el.colour && el.colour !== '#17233F'
      ? el.colour
      : darkPaper
        ? '#F8FAFC'
        : '#17233F';

  ctx.save();
  const cx = el.position.x + el.size.width / 2;
  const cy = el.position.y + el.size.height / 2;
  ctx.translate(cx, cy);
  if (el.rotation) ctx.rotate(el.rotation);

  const ox = -el.size.width / 2;
  const oy = -el.size.height / 2;

  if (el.backgroundColour && el.backgroundColour !== 'transparent') {
    drawRoundedRectPath(ctx, ox, oy, el.size.width, el.size.height, 6);
    ctx.fillStyle = el.backgroundColour;
    ctx.fill();
  }

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.visibility = 'hidden';
  host.style.width = `${el.size.width}px`;
  host.style.minHeight = `${el.size.height}px`;
  host.style.padding = '8px 12px';
  host.style.display = 'flex';
  host.style.alignItems = 'center';
  host.style.justifyContent = 'center';
  host.style.fontSize = `${el.fontSize ?? 20}px`;
  host.style.color = displayColour;
  document.body.appendChild(host);

  try {
    katex.render(el.latex || '\\text{Equation}', host, {
      throwOnError: false,
      displayMode: true,
      strict: 'ignore',
    });

    const hostRect = host.getBoundingClientRect();

    // 1. Draw any inline KaTeX SVGs (square roots, wide accents, stretchy delimiters)
    const svgs = Array.from(host.querySelectorAll('svg'));
    for (const svg of svgs) {
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(rect.width));
      clone.setAttribute('height', String(rect.height));
      if (!clone.getAttribute('fill')) {
        clone.setAttribute('fill', displayColour);
      }
      clone.querySelectorAll('path, rect, line, polygon').forEach((node) => {
        if (node.getAttribute('fill') === 'currentColor' || !node.getAttribute('fill')) {
          node.setAttribute('fill', displayColour);
        }
        if (node.getAttribute('stroke') === 'currentColor') {
          node.setAttribute('stroke', displayColour);
        }
      });
      const svgXml = new XMLSerializer().serializeToString(clone);
      const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgXml)}`;
      try {
        const img = await loadHtmlImage(svgUrl);
        ctx.drawImage(
          img,
          ox + (rect.left - hostRect.left),
          oy + (rect.top - hostRect.top),
          rect.width,
          rect.height,
        );
      } catch {
        // ignore fallback
      }
    }

    // 2. Draw fraction bars, sqrt overlines, and CSS borders
    const katexRoot = host.querySelector('.katex-html') ?? host;
    const styledEls = Array.from(katexRoot.querySelectorAll<HTMLElement>('span'));
    for (const span of styledEls) {
      const style = window.getComputedStyle(span);
      const r = span.getBoundingClientRect();
      if (r.width <= 0 && r.height <= 0) continue;
      const borderTop = parseFloat(style.borderTopWidth) || 0;
      const borderBottom = parseFloat(style.borderBottomWidth) || 0;
      if (borderTop > 0 && r.width > 0) {
        ctx.fillStyle = style.borderTopColor || displayColour;
        ctx.fillRect(
          ox + (r.left - hostRect.left),
          oy + (r.top - hostRect.top),
          r.width,
          Math.max(1, borderTop),
        );
      }
      if (borderBottom > 0 && r.width > 0) {
        ctx.fillStyle = style.borderBottomColor || displayColour;
        ctx.fillRect(
          ox + (r.left - hostRect.left),
          oy + (r.bottom - hostRect.top) - Math.max(1, borderBottom),
          r.width,
          Math.max(1, borderBottom),
        );
      }
    }

    // 3. Draw every visible KaTeX text run at its computed baseline
    const walker = document.createTreeWalker(katexRoot, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const raw = node.textContent;
      if (!raw || raw.trim().length === 0) continue;
      const parentEl = node.parentElement;
      if (!parentEl) continue;
      const pStyle = window.getComputedStyle(parentEl);
      if (pStyle.opacity === '0' || pStyle.visibility === 'hidden') continue;
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      const fs = parseFloat(pStyle.fontSize) || 18;
      const fWeight = pStyle.fontWeight || 'normal';
      const fStyle = pStyle.fontStyle || 'normal';
      const fFamily = pStyle.fontFamily || 'KaTeX_Main, serif';
      ctx.font = `${fStyle} ${fWeight} ${fs}px ${fFamily}`;
      ctx.fillStyle = pStyle.color || displayColour;
      ctx.textBaseline = 'alphabetic';
      const baselineY = oy + (rect.top - hostRect.top) + rect.height * 0.78;
      ctx.fillText(raw, ox + (rect.left - hostRect.left), baselineY);
    }
  } finally {
    document.body.removeChild(host);
    ctx.restore();
  }
}

export async function renderPageSliceToCanvas(
  page: Page,
  elements: readonly PageElement[],
  slice: ExportSlice,
  assetMap: ReadonlyMap<string, Asset>,
  options: CompositorOptions,
): Promise<HTMLCanvasElement> {
  const scale = options.scale ?? 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(slice.width * scale));
  canvas.height = Math.max(1, Math.round(slice.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create canvas context for exporting.');
  }

  try {
    await document.fonts.ready;
  } catch {
    // ignore
  }

  const darkPaper =
    options.includeBackground && isDarkColour(page.paper.colour || '#FFFFFF');

  // 1. Background / Paper layer
  if (options.includeBackground) {
    if (page.paper.colour === 'transparent' && !options.transparentPng) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, -slice.x * scale, -slice.y * scale);
    const fullDims = getPageDimensions(page, elements);
    const drawPage: Page =
      options.transparentPng
        ? page
        : page.paper.colour === 'transparent'
          ? { ...page, paper: { ...page.paper, colour: '#FFFFFF' } }
          : page;
    drawPaperBackground(
      ctx,
      drawPage,
      fullDims.width,
      fullDims.height,
      {
        minX: slice.x,
        minY: slice.y,
        maxX: slice.x + slice.width,
        maxY: slice.y + slice.height,
      },
      options.transparentPng,
    );
    ctx.restore();
  } else if (!options.transparentPng) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const ordered = [...elements].sort((a, b) => a.layerOrder - b.layerOrder);
  const clipBounds = {
    minX: slice.x - 40,
    minY: slice.y - 40,
    maxX: slice.x + slice.width + 40,
    maxY: slice.y + slice.height + 40,
  };
  const inSlice = (el: PageElement) =>
    el.position.x + el.size.width >= clipBounds.minX &&
    el.position.x <= clipBounds.maxX &&
    el.position.y + el.size.height >= clipBounds.minY &&
    el.position.y <= clipBounds.maxY;

  const highlighterStrokes: StrokeElement[] = [];
  const foregroundInkAndShapes: Array<StrokeElement | ShapeElement> = [];
  const objectElements: PageElement[] = [];

  for (const el of ordered) {
    if (!inSlice(el)) continue;
    if (el.type === 'stroke') {
      if (el.tool === 'highlighter') highlighterStrokes.push(el);
      else foregroundInkAndShapes.push(el);
    } else if (el.type === 'shape') {
      foregroundInkAndShapes.push(el);
    } else if (el.type !== 'page-break') {
      objectElements.push(el);
    }
  }

  // 2. Object layer (Printouts, Images, Text/Tables, Equations, Media placeholders, Attachments, Bookmarks)
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, -slice.x * scale, -slice.y * scale);
  for (const obj of objectElements) {
    if (obj.type === 'printout') {
      await drawPrintoutElementToCanvas(ctx, obj, assetMap.get(obj.assetId));
    } else if (obj.type === 'image') {
      await drawImageElementToCanvas(ctx, obj, assetMap.get(obj.assetId));
    } else if (obj.type === 'text') {
      drawTextElementToCanvas(ctx, obj, darkPaper);
    } else if (obj.type === 'table') {
      drawTableElementToCanvas(ctx, obj, darkPaper);
    } else if (obj.type === 'equation') {
      await drawEquationElementToCanvas(ctx, obj, darkPaper);
    } else if (obj.type === 'media') {
      drawMediaPlaceholderToCanvas(ctx, obj, darkPaper);
    } else if (obj.type === 'attachment') {
      drawAttachmentToCanvas(ctx, obj, darkPaper);
    } else if (obj.type === 'bookmark') {
      drawBookmarkToCanvas(ctx, obj, darkPaper);
    }
  }
  ctx.restore();

  // 3. Highlighter layer (multiply on light, screen on dark; source-over on pure transparent background)
  if (highlighterStrokes.length > 0) {
    const scratch = document.createElement('canvas');
    scratch.width = canvas.width;
    scratch.height = canvas.height;
    const sctx = scratch.getContext('2d');
    if (sctx) {
      const directAlpha = !options.includeBackground && options.transparentPng;
      for (const hl of highlighterStrokes) {
        sctx.save();
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, scratch.width, scratch.height);
        sctx.setTransform(scale, 0, 0, scale, -slice.x * scale, -slice.y * scale);
        renderSingleStroke(sctx, hl, { overrideAlpha: 1 });
        sctx.restore();

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = hl.opacity;
        ctx.globalCompositeOperation = directAlpha
          ? 'source-over'
          : darkPaper
            ? 'screen'
            : 'multiply';
        ctx.drawImage(scratch, 0, 0);
        ctx.restore();
      }
    }
  }

  // 4. Pen Ink & Shapes layer (top)
  if (foregroundInkAndShapes.length > 0) {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, -slice.x * scale, -slice.y * scale);
    for (const el of foregroundInkAndShapes) {
      if (el.type === 'shape') renderShapeElement(ctx, el);
      else renderSingleStroke(ctx, el);
    }
    ctx.restore();
  }

  return canvas;
}
