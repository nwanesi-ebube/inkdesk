import React, { useEffect, useRef, useState } from 'react';
import { Download, FileWarning, GripHorizontal, Trash2 } from 'lucide-react';
import type { ActiveCanvasTool, Point2D, PrintoutElement } from '../../types/inkdesk';
import { renderPdfPageToDataUrl } from '../pdf/pdfEngine';
import { triggerBlobDownload, useAssetResource } from '../storage/assetManager';
import { isSecondaryOrBarrelPointerDown } from '../contextMenu';

interface PrintoutItemProps {
  element: PrintoutElement;
  zoom: number;
  activeTool: ActiveCanvasTool;
  isSelected: boolean;
  isReadOnly: boolean;
  snapToGrid: boolean;
  gridSize: number;
  onSelect: (id: string, additive: boolean) => void;
  onUpdateGeometry: (
    orig: PrintoutElement,
    nextPos: Point2D,
    nextSize: { width: number; height: number },
    label: string,
  ) => void;
  onDelete: (el: PrintoutElement) => void;
}

export const PrintoutItem: React.FC<PrintoutItemProps> = ({
  element,
  zoom,
  activeTool,
  isSelected,
  isReadOnly,
  snapToGrid,
  gridSize,
  onSelect,
  onUpdateGeometry,
  onDelete,
}) => {
  const { asset, loading: assetLoading, missing } = useAssetResource(element.assetId);
  const [renderedSrc, setRenderedSrc] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    kind: 'move' | 'resize-se';
    startX: number;
    startY: number;
    origPos: Point2D;
    origSize: { width: number; height: number };
    curPos: Point2D;
    curSize: { width: number; height: number };
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!asset) return;
    let active = true;
    setRenderError(null);
    void renderPdfPageToDataUrl(
      element.assetId,
      asset.data,
      asset.name,
      element.pageNumber,
      Math.max(480, element.size.width),
      2,
    )
      .then((res) => {
        if (active) setRenderedSrc(res.dataUrl);
      })
      .catch((err) => {
        if (active) {
          setRenderError(
            err instanceof Error ? err.message : 'Could not render this PDF page.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [asset, element.assetId, element.pageNumber, element.size.width]);

  const isInteractive = activeTool === 'select' || activeTool === 'text';

  const startDrag = (e: React.PointerEvent, kind: 'move' | 'resize-se') => {
    if (isSecondaryOrBarrelPointerDown(e)) return;
    if (isReadOnly || !isInteractive) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      origPos: { ...element.position },
      origSize: { ...element.size },
      curPos: { ...element.position },
      curSize: { ...element.size },
      moved: false,
    };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const ds = dragRef.current;
    if (!ds || !containerRef.current) return;
    e.stopPropagation();
    const dx = (e.clientX - ds.startX) / zoom;
    const dy = (e.clientY - ds.startY) / zoom;
    if (Math.hypot(dx, dy) > 1.5) ds.moved = true;
    const snap = (v: number) => (snapToGrid ? Math.round(v / gridSize) * gridSize : v);

    if (ds.kind === 'move') {
      ds.curPos = {
        x: Math.max(0, snap(ds.origPos.x + dx)),
        y: Math.max(0, snap(ds.origPos.y + dy)),
      };
      containerRef.current.style.left = `${ds.curPos.x}px`;
      containerRef.current.style.top = `${ds.curPos.y}px`;
    } else {
      const ratio = ds.origSize.width / Math.max(1, ds.origSize.height);
      const nextW = Math.max(180, snap(ds.origSize.width + dx));
      const nextH = e.shiftKey
        ? Math.max(180, snap(ds.origSize.height + dy))
        : Math.max(180, Math.round(nextW / ratio));
      ds.curSize = { width: nextW, height: nextH };
      containerRef.current.style.width = `${nextW}px`;
      containerRef.current.style.height = `${nextH}px`;
    }
  };

  const endDrag = (e: React.PointerEvent) => {
    const ds = dragRef.current;
    if (!ds) return;
    e.stopPropagation();
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (ds.moved) {
      onUpdateGeometry(
        element,
        ds.curPos,
        ds.curSize,
        ds.kind === 'move' ? 'Move PDF printout' : 'Resize PDF printout',
      );
    }
  };

  return (
    <div
      ref={containerRef}
      data-object-id={element.id}
      onPointerDown={(e) => {
        if (isSecondaryOrBarrelPointerDown(e)) return;
        if (!isInteractive) return;
        e.stopPropagation();
        onSelect(element.id, e.shiftKey);
      }}
      style={{
        left: `${element.position.x}px`,
        top: `${element.position.y}px`,
        width: `${element.size.width}px`,
        height: `${element.size.height}px`,
        transform: element.rotation ? `rotate(${element.rotation}rad)` : undefined,
        transformOrigin: 'center center',
        pointerEvents: isInteractive ? 'auto' : 'none',
      }}
      className={`absolute rounded bg-white shadow-sm ring-1 transition-shadow ${
        isSelected && isInteractive
          ? 'ring-2 ring-[var(--ink-accent)] shadow-md'
          : 'ring-slate-300/80'
      }`}
    >
      {/* Subtle page label badge in top-right */}
      <div className="pointer-events-none absolute top-1.5 right-2 z-10 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
        {element.label}
      </div>

      {/* Interactive move/delete header when selected */}
      {isInteractive && !isReadOnly && isSelected && (
        <div
          onPointerDown={(e) => startDrag(e, 'move')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute -top-7 left-0 z-20 flex h-6 cursor-grab items-center gap-1.5 rounded-t-md border border-b-0 border-[var(--ink-accent)]/60 bg-[var(--ink-surface)] px-2 text-[11px] font-medium text-[var(--ink-text)] shadow-sm active:cursor-grabbing whitespace-nowrap"
        >
          <GripHorizontal className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
          <span className="max-w-[160px] truncate">{element.label}</span>
          {asset && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                triggerBlobDownload(asset.data, asset.name);
              }}
              title="Download original PDF"
              aria-label="Download original PDF"
              className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-black/5 hover:text-[var(--ink-text)]"
            >
              <Download className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(element);
            }}
            title="Delete printout page"
            aria-label="Delete printout page"
            className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-red-500/15 hover:text-[var(--ink-danger)]"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Rendered PDF page surface */}
      <div className="relative h-full w-full overflow-hidden rounded bg-white">
        {(assetLoading || (!renderedSrc && !renderError && !missing)) && (
          <div className="flex h-full w-full items-center justify-center bg-slate-50 text-xs text-slate-500">
            Rendering {element.label}…
          </div>
        )}
        {(missing || renderError) && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center text-xs text-red-600">
            <FileWarning className="h-5 w-5" />
            <span>{renderError ?? 'PDF file unavailable in storage.'}</span>
          </div>
        )}
        {renderedSrc && (
          <img
            src={renderedSrc}
            alt={element.label}
            draggable={false}
            className="pointer-events-none h-full w-full select-none object-contain"
          />
        )}
      </div>

      {isInteractive && !isReadOnly && isSelected && (
        <div
          onPointerDown={(e) => startDrag(e, 'resize-se')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          title="Resize printout page"
          className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-[var(--ink-accent)] bg-white shadow-xs"
        />
      )}
    </div>
  );
};
