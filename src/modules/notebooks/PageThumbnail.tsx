import React, { useEffect, useRef, useState } from 'react';
import type { Page, PageElement } from '../../types/inkdesk';
import { inkDiagnostics } from '../ink/inkDiagnostics';
import {
  drawPaperBackground,
  getPageDimensions,
  renderPageElementsVisible,
} from '../ink/inkRenderer';

const THUMBNAIL_IDLE_DELAY_MS = 2000;

interface PageThumbnailProps {
  page: Page;
  elements?: readonly PageElement[];
  width?: number;
  height?: number;
  className?: string;
}

export const PageThumbnail: React.FC<PageThumbnailProps> = ({
  page,
  elements = [],
  width = 88,
  height = 112,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hasBeenVisible, setHasBeenVisible] = useState(
    () => typeof IntersectionObserver === 'undefined',
  );

  useEffect(() => {
    if (hasBeenVisible) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setHasBeenVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasBeenVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasBeenVisible]);

  useEffect(() => {
    if (!hasBeenVisible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let rafId: number | null = null;
    let deferTimerId: number | null = null;

    const performRender = () => {
      if (cancelled) return;
      const elapsedSinceStroke = Date.now() - inkDiagnostics.getLastStrokeTimeMs();
      if (inkDiagnostics.getLastStrokeTimeMs() > 0 && elapsedSinceStroke < THUMBNAIL_IDLE_DELAY_MS) {
        const waitMs = Math.max(120, THUMBNAIL_IDLE_DELAY_MS - elapsedSinceStroke + 50);
        deferTimerId = window.setTimeout(performRender, waitMs);
        return;
      }

      rafId = window.requestAnimationFrame(() => {
        if (cancelled) return;
        const rawDims = getPageDimensions(page, elements);
        const viewW = page.size === 'infinite' ? Math.min(rawDims.width, 1400) : rawDims.width;
        const viewH = page.size === 'infinite' ? Math.min(rawDims.height, 1800) : rawDims.height;

        const scale = Math.min(width / viewW, height / viewH);
        const drawCssW = Math.max(12, Math.round(viewW * scale));
        const drawCssH = Math.max(12, Math.round(viewH * scale));

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const pixelW = Math.max(1, Math.round(drawCssW * dpr));
        const pixelH = Math.max(1, Math.round(drawCssH * dpr));

        canvas.width = pixelW;
        canvas.height = pixelH;
        canvas.style.width = `${drawCssW}px`;
        canvas.style.height = `${drawCssH}px`;

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, pixelW, pixelH);

        if (page.paper.colour === 'transparent') {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(0, 0, pixelW, pixelH);
        }

        const dprScale = dpr * scale;
        ctx.setTransform(dprScale, 0, 0, dprScale, 0, 0);
        const bounds = { minX: 0, minY: 0, maxX: viewW, maxY: viewH };
        drawPaperBackground(ctx, page, viewW, viewH, bounds);
        ctx.restore();

        if (elements.length > 0) {
          renderPageElementsVisible(
            ctx,
            elements,
            page,
            bounds,
            pixelW,
            pixelH,
            dprScale,
            0,
            0,
            dpr,
          );
        }
      });
    };

    const elapsedNow = Date.now() - inkDiagnostics.getLastStrokeTimeMs();
    if (inkDiagnostics.getLastStrokeTimeMs() > 0 && elapsedNow < THUMBNAIL_IDLE_DELAY_MS) {
      deferTimerId = window.setTimeout(
        performRender,
        Math.max(120, THUMBNAIL_IDLE_DELAY_MS - elapsedNow + 50),
      );
    } else {
      performRender();
    }

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (deferTimerId !== null) window.clearTimeout(deferTimerId);
    };
  }, [elements, hasBeenVisible, height, page, width]);

  return (
    <div
      ref={containerRef}
      className={`flex items-center justify-center overflow-hidden rounded border border-[var(--ink-border)] bg-[var(--ink-desk)] p-1 ${className}`}
      style={{ width: `${width + 8}px`, height: `${height + 8}px` }}
    >
      {hasBeenVisible ? (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="block rounded-[2px] shadow-xs ring-1 ring-black/10"
        />
      ) : (
        <div
          aria-hidden="true"
          className="h-full w-full rounded-[2px] ring-1 ring-black/10"
          style={{
            backgroundColor:
              page.paper.colour === 'transparent' ? '#F8FAFC' : page.paper.colour || '#FFFFFF',
          }}
        />
      )}
    </div>
  );
};

