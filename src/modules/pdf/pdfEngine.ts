import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { readBlobWithProgress } from '../storage/assetManager';
import { db } from '../storage/db';
import type { PdfDocument } from '../../types/inkdesk';

const resolvePublicUrl = (rel: string): string => {
  const base = import.meta.env.BASE_URL || './';
  const joined = `${base.endsWith('/') ? base : `${base}/`}${rel.replace(/^\/+/, '')}`;
  if (typeof window !== 'undefined') {
    try {
      return new URL(joined, window.location.href).href;
    } catch {
      return joined;
    }
  }
  return joined;
};

// Configure pdfjs-dist to use our locally bundled worker (zero CDN requests)
pdfjsLib.GlobalWorkerOptions.workerSrc = resolvePublicUrl('pdfjs/pdf.worker.min.mjs');

const PDF_SCALE_96_DPI = 96 / 72; // 72 pt PDF -> 96 units/inch Inkdesk page units

export interface PdfPageInfo {
  pageNumber: number;
  width: number; // in Inkdesk page units (96 units = 1 inch)
  height: number;
}

export interface PdfInspectionResult {
  pageCount: number;
  pages: PdfPageInfo[];
}

function hasPdfSignature(buffer: ArrayBuffer): boolean {
  const view = new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength));
  // Look for "%PDF-"
  for (let i = 0; i <= view.length - 5; i++) {
    if (
      view[i] === 0x25 &&
      view[i + 1] === 0x50 &&
      view[i + 2] === 0x44 &&
      view[i + 3] === 0x46 &&
      view[i + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

function formatPdfError(err: unknown, fileName: string): Error {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name?: unknown }).name);
    if (name === 'PasswordException') {
      return new Error(
        `“${fileName}” is password-protected. Unlock or export an unprotected copy before inserting it.`,
      );
    }
    if (name === 'InvalidPDFException') {
      return new Error(
        `“${fileName}” is damaged or not a valid PDF document.`,
      );
    }
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error(`Could not open “${fileName}”. The PDF file may be damaged.`);
}

export async function openPdfDocument(
  blob: Blob,
  fileName: string,
  onProgress?: (percent: number) => void,
): Promise<PDFDocumentProxy> {
  if (blob.size <= 0) {
    throw new Error(`“${fileName}” is empty (0 bytes) and cannot be opened as a PDF.`);
  }
  const buffer = await readBlobWithProgress(blob, onProgress);
  if (!hasPdfSignature(buffer)) {
    throw new Error(
      `“${fileName}” does not appear to be a valid PDF file (missing %PDF header).`,
    );
  }

  try {
    const task = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: resolvePublicUrl('pdfjs/cmaps/'),
      cMapPacked: true,
      standardFontDataUrl: resolvePublicUrl('pdfjs/standard_fonts/'),
    });
    return await task.promise;
  } catch (err) {
    throw formatPdfError(err, fileName);
  }
}

export async function inspectPdfBlob(
  blob: Blob,
  fileName: string,
  onProgress?: (percent: number) => void,
): Promise<PdfInspectionResult> {
  const doc = await openPdfDocument(blob, fileName, onProgress);
  try {
    const pages: PdfPageInfo[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: PDF_SCALE_96_DPI });
      pages.push({
        pageNumber: p,
        width: Math.round(vp.width),
        height: Math.round(vp.height),
      });
      page.cleanup();
    }
    return { pageCount: doc.numPages, pages };
  } catch (err) {
    throw formatPdfError(err, fileName);
  } finally {
    await doc.cleanup();
    await doc.loadingTask.destroy();
  }
}

const renderedPageCache = new Map<string, string>();

export async function renderPdfPageToDataUrl(
  assetId: string,
  blob: Blob,
  fileName: string,
  pageNumber: number,
  targetDisplayWidth: number,
  pixelRatio = 2,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const safeWidth = Math.max(160, Math.round(targetDisplayWidth));
  const cacheKey = `${assetId}:${pageNumber}:${safeWidth}:${pixelRatio}`;
  const cached = renderedPageCache.get(cacheKey);
  if (cached) {
    return { dataUrl: cached, width: safeWidth, height: 0 };
  }

  const doc = await openPdfDocument(blob, fileName);
  try {
    const page = await doc.getPage(pageNumber);
    const unscaledVp = page.getViewport({ scale: 1 });
    const renderScale = (safeWidth / Math.max(1, unscaledVp.width)) * pixelRatio;
    const viewport = page.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not create a 2D canvas context to render the PDF page.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    const dataUrl = canvas.toDataURL('image/png');
    if (renderedPageCache.size > 60) {
      const oldest = renderedPageCache.keys().next().value;
      if (oldest) renderedPageCache.delete(oldest);
    }
    renderedPageCache.set(cacheKey, dataUrl);
    page.cleanup();

    return {
      dataUrl,
      width: Math.round(viewport.width / pixelRatio),
      height: Math.round(viewport.height / pixelRatio),
    };
  } catch (err) {
    throw formatPdfError(err, fileName);
  } finally {
    await doc.cleanup();
    await doc.loadingTask.destroy();
  }
}

export async function registerPdfDocumentRecord(
  assetId: string,
  name: string,
  pageCount: number,
): Promise<PdfDocument> {
  await db.open();
  const existing = await db.pdfDocuments.where('assetId').equals(assetId).first();
  if (existing) return existing;

  const now = Date.now();
  const rec: PdfDocument = {
    id: crypto.randomUUID(),
    assetId,
    name,
    pageCount,
    viewerRotation: 0,
    pageRotations: {},
    viewerZoom: 1,
    lastPage: 1,
    createdAt: now,
    updatedAt: now,
  };
  await db.pdfDocuments.put(rec);
  return rec;
}

export async function updatePdfDocumentViewState(
  pdfDocumentId: string,
  patch: Partial<
    Pick<PdfDocument, 'viewerRotation' | 'pageRotations' | 'viewerZoom' | 'lastPage' | 'pageCount'>
  >,
): Promise<void> {
  await db.open();
  const existing = await db.pdfDocuments.get(pdfDocumentId);
  if (!existing) return;
  await db.pdfDocuments.put({
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  });
}

