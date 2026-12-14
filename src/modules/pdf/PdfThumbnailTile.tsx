import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';

interface PdfThumbnailTileProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  isActive: boolean;
  viewerRotation: number;
  annotationCount: number;
  onJumpToPage: (pageNumber: number) => void;
}

export const PdfThumbnailTile: React.FC<PdfThumbnailTileProps> = ({
  pdfDoc,
  pageNumber,
  isActive,
  viewerRotation,
  annotationCount,
  onJumpToPage,
}) => {
  const hostRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { rootMargin: '220px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let pageProxy: PDFPageProxy | null = null;

    const run = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }

      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) {
          page.cleanup();
          return;
        }
        pageProxy = page;
        const rot = (page.rotate + viewerRotation) % 360;
        const unscaled = page.getViewport({ scale: 1, rotation: rot });
        const targetW = 108;
        const scale = targetW / Math.max(1, unscaled.width);
        const vp = page.getViewport({ scale, rotation: rot });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx || cancelled) return;

        const task = page.render({ canvas, canvasContext: ctx, viewport: vp });
        renderTaskRef.current = task;
        await task.promise.catch(() => undefined);
        if (renderTaskRef.current === task) renderTaskRef.current = null;
      } catch {
        // ignore thumbnail render errors
      }
    };

    void run();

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
      if (pageProxy) {
        try {
          pageProxy.cleanup();
        } catch {
          // ignore
        }
      }
    };
  }, [isVisible, pageNumber, pdfDoc, viewerRotation]);

  return (
    <button
      ref={hostRef}
      type="button"
      onClick={() => onJumpToPage(pageNumber)}
      className={`group flex w-full flex-col items-center gap-1 rounded-lg border p-1.5 text-[11px] transition-colors ${
        isActive
          ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 font-semibold text-[var(--ink-accent)]'
          : 'border-transparent hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface-muted)] text-[var(--ink-text-muted)]'
      }`}
    >
      <div className="relative flex min-h-[120px] w-[108px] items-center justify-center overflow-hidden rounded border border-slate-300 bg-white shadow-xs">
        <canvas ref={canvasRef} className="block max-w-full" />
        {annotationCount > 0 && (
          <span
            title={`${annotationCount} annotation${annotationCount === 1 ? '' : 's'}`}
            className="absolute top-1 right-1 rounded bg-[var(--ink-accent)] px-1 py-0.5 text-[9px] font-bold text-white"
          >
            {annotationCount}
          </span>
        )}
      </div>
      <span className="tabular-nums">{pageNumber}</span>
    </button>
  );
};
