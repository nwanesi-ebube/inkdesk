import React, { useEffect, useRef } from 'react';
import type { Page, PageElement } from '../../types/inkdesk';
import {
  drawPaperBackground,
  getPageDimensions,
  renderPageElementsVisible,
} from '../ink/inkRenderer';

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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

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
  }, [elements, height, page, width]);

  return (
    <div
      className={`flex items-center justify-center overflow-hidden rounded border border-[var(--ink-border)] bg-[var(--ink-desk)] p-1 ${className}`}
      style={{ width: `${width + 8}px`, height: `${height + 8}px` }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block rounded-[2px] shadow-xs ring-1 ring-black/10"
      />
    </div>
  );
};
