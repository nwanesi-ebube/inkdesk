import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import type { Asset, Page, PageElement } from '../../types/inkdesk';
import { getStorageAdapter } from '../storage/repository';
import { triggerBlobDownload } from '../storage/assetManager';
import { computeExportSlices, renderPageSliceToCanvas } from './pageCompositor';

export interface PageExportEntry {
  page: Page;
  elements: PageElement[];
}

export interface ExportFileResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  pageCount: number;
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]+/g, '-').trim();
  return cleaned.length > 0 ? cleaned : 'Inkdesk-Export';
}

async function loadAssetMapForEntries(
  entries: readonly PageExportEntry[],
): Promise<Map<string, Asset>> {
  const needed = new Set<string>();
  for (const entry of entries) {
    for (const el of entry.elements) {
      if (
        el.type === 'image' ||
        el.type === 'media' ||
        el.type === 'attachment' ||
        el.type === 'printout'
      ) {
        needed.add(el.assetId);
      }
    }
  }
  const assets = await getStorageAdapter().getAssetsByIds(Array.from(needed));
  return new Map(assets.map((a) => [a.id, a]));
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg',
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode image data for export.'));
      },
      mimeType,
      quality,
    );
  });
}

export async function exportPageAsImage(
  entry: PageExportEntry,
  options: {
    format: 'png' | 'jpeg';
    includeBackground: boolean;
  },
): Promise<ExportFileResult> {
  const assetMap = await loadAssetMapForEntries([entry]);
  const slices = computeExportSlices(entry.page, entry.elements);
  const firstSlice = slices[0];
  const transparentPng =
    options.format === 'png' &&
    (!options.includeBackground || entry.page.paper.colour === 'transparent');

  const canvas = await renderPageSliceToCanvas(
    entry.page,
    entry.elements,
    firstSlice,
    assetMap,
    {
      includeBackground: options.includeBackground,
      transparentPng,
      scale: 2,
    },
  );

  const mimeType = options.format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = options.format === 'png' ? 'png' : 'jpg';
  const blob = await canvasToBlob(canvas, mimeType, options.format === 'jpeg' ? 0.92 : undefined);
  return {
    blob,
    filename: `${sanitizeFileName(entry.page.title)}.${ext}`,
    mimeType,
    pageCount: 1,
  };
}

export async function exportEntriesAsPdf(
  entries: readonly PageExportEntry[],
  options: {
    title: string;
    includeBackground: boolean;
    displayName?: string;
    onProgress?: (percent: number, label: string) => void;
  },
): Promise<ExportFileResult> {
  if (entries.length === 0) {
    throw new Error('There are no pages to export.');
  }

  options.onProgress?.(5, 'Loading stored assets…');
  const assetMap = await loadAssetMapForEntries(entries);
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(options.title);
  pdfDoc.setCreator('Inkdesk');
  if (options.displayName?.trim()) {
    pdfDoc.setAuthor(options.displayName.trim());
  }

  const footerFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const allWork: Array<{ entry: PageExportEntry; slice: ReturnType<typeof computeExportSlices>[number] }> = [];
  for (const entry of entries) {
    const slices = computeExportSlices(entry.page, entry.elements);
    for (const slice of slices) {
      allWork.push({ entry, slice });
    }
  }

  for (let i = 0; i < allWork.length; i++) {
    const { entry, slice } = allWork[i];
    const pct = 10 + Math.round(((i + 0.5) / Math.max(1, allWork.length)) * 80);
    options.onProgress?.(pct, `Rendering ${slice.pageLabel}…`);

    const canvas = await renderPageSliceToCanvas(
      entry.page,
      entry.elements,
      slice,
      assetMap,
      {
        includeBackground: options.includeBackground,
        transparentPng: false,
        scale: 2,
      },
    );

    const pngBlob = await canvasToBlob(canvas, 'image/png');
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const embeddedPng = await pdfDoc.embedPng(pngBytes);

    // Convert 96 units/inch Inkdesk page coordinates to 72 pt/inch PDF points
    const ptWidth = Math.max(72, (slice.width * 72) / 96);
    const ptHeight = Math.max(72, (slice.height * 72) / 96);
    const pdfPage = pdfDoc.addPage([ptWidth, ptHeight]);
    pdfPage.drawImage(embeddedPng, {
      x: 0,
      y: 0,
      width: ptWidth,
      height: ptHeight,
    });

    if (options.displayName?.trim()) {
      const safeAuthor = options.displayName
        .trim()
        .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
      if (safeAuthor) {
        pdfPage.drawText(`${safeAuthor}  ·  ${slice.pageLabel.replace(/[^\x20-\x7E\xA0-\xFF]/g, '')}`, {
          x: 16,
          y: 10,
          size: 8,
          font: footerFont,
          color: rgb(0.42, 0.48, 0.56),
          opacity: 0.75,
        });
      }
    }
  }

  options.onProgress?.(94, 'Assembling PDF file…');
  const bytes = await pdfDoc.save();
  const ab = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(ab).set(bytes);
  const blob = new Blob([ab], { type: 'application/pdf' });
  options.onProgress?.(100, 'Ready');

  return {
    blob,
    filename: `${sanitizeFileName(options.title)}.pdf`,
    mimeType: 'application/pdf',
    pageCount: allWork.length,
  };
}

export function exportTypedTextAsTxt(
  entries: readonly PageExportEntry[],
  title: string,
): ExportFileResult {
  const parts: string[] = [];
  for (const entry of entries) {
    const blocks: string[] = [];
    const sorted = [...entry.elements].sort((a, b) => a.position.y - b.position.y);
    for (const el of sorted) {
      if (el.type === 'text' && el.plainText.trim()) {
        blocks.push(el.plainText.trim());
      } else if (el.type === 'table' && el.rows.length > 0) {
        blocks.push(el.rows.map((r) => r.join('\t')).join('\n'));
      } else if (el.type === 'equation' && el.latex.trim()) {
        blocks.push(`[Equation: ${el.latex.trim()}]`);
      } else if (el.type === 'bookmark' && el.label.trim()) {
        blocks.push(`[Bookmark: ${el.label.trim()}]`);
      }
    }
    if (entries.length > 1 || blocks.length > 0) {
      parts.push(`=== ${entry.page.title} ===`);
      if (entry.page.description?.trim()) {
        parts.push(entry.page.description.trim());
      }
      if (blocks.length > 0) {
        parts.push(blocks.join('\n\n'));
      } else {
        parts.push('(No typed text on this page)');
      }
      parts.push('');
    }
  }

  const content =
    parts.length > 0
      ? parts.join('\n')
      : `${title}\n\n(No typed text, tables, or equations found.)\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  return {
    blob,
    filename: `${sanitizeFileName(title)}.txt`,
    mimeType: 'text/plain;charset=utf-8',
    pageCount: entries.length,
  };
}

/**
 * Prints pages cleanly via an offscreen same-origin iframe (avoids window.open popup blocks).
 */
export async function printPageEntries(
  entries: readonly PageExportEntry[],
  options: {
    title: string;
    includeBackground: boolean;
    onProgress?: (percent: number, label: string) => void;
  },
): Promise<void> {
  if (entries.length === 0) {
    throw new Error('There are no pages to print.');
  }

  options.onProgress?.(5, 'Preparing print layout…');
  const assetMap = await loadAssetMapForEntries(entries);
  const dataUrls: string[] = [];

  for (let pIdx = 0; pIdx < entries.length; pIdx++) {
    const entry = entries[pIdx];
    const slices = computeExportSlices(entry.page, entry.elements);
    for (const slice of slices) {
      const pct = 10 + Math.round(((pIdx + 0.5) / Math.max(1, entries.length)) * 80);
      options.onProgress?.(pct, `Rendering ${slice.pageLabel}…`);
      const canvas = await renderPageSliceToCanvas(
        entry.page,
        entry.elements,
        slice,
        assetMap,
        {
          includeBackground: options.includeBackground,
          transparentPng: false,
          scale: 2,
        },
      );
      dataUrls.push(canvas.toDataURL('image/png'));
    }
  }

  options.onProgress?.(95, 'Opening print dialog…');

  const imgsHtml = dataUrls
    .map(
      (url, idx) =>
        `<div class="print-sheet"><img src="${url}" alt="Page ${idx + 1}" /></div>`,
    )
    .join('\n');

  const safeTitle = options.title.replace(/[<>&"]/g, '');
  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
    <style>
      @page { margin: 8mm; }
      html, body { margin: 0; padding: 0; background: #fff; }
      .print-sheet {
        display: flex;
        align-items: center;
        justify-content: center;
        page-break-after: always;
        break-after: page;
        min-height: 98vh;
      }
      .print-sheet:last-child { page-break-after: auto; break-after: auto; }
      img { max-width: 100%; max-height: 96vh; object-fit: contain; display: block; }
    </style>
  </head>
  <body>
    ${imgsHtml}
  </body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    throw new Error('The browser blocked creating the print frame. Check browser print permissions.');
  }

  doc.open();
  doc.write(html);
  doc.close();

  await new Promise<void>((resolve) => {
    const imgs = Array.from(doc.images);
    if (imgs.length === 0) {
      resolve();
      return;
    }
    let remaining = imgs.length;
    const done = () => {
      remaining -= 1;
      if (remaining <= 0) resolve();
    };
    imgs.forEach((img) => {
      if (img.complete) done();
      else {
        img.onload = done;
        img.onerror = done;
      }
    });
    window.setTimeout(resolve, 2500);
  });

  try {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  } finally {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 60000);
  }
  options.onProgress?.(100, 'Print ready');
}

export function canShareFile(filename: string, mimeType: string): boolean {
  try {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function'
    ) {
      return false;
    }
    const probe = new File([new Uint8Array([0])], filename, { type: mimeType });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function shareOrDownloadFile(
  blob: Blob,
  filename: string,
  mimeType: string,
  preferShare: boolean,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (preferShare && canShareFile(filename, mimeType)) {
    try {
      const file = new File([blob], filename, { type: mimeType });
      await navigator.share({
        title: filename,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to standard browser download if share fails
    }
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
