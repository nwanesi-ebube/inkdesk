import React, { useRef } from 'react';
import { Crop, Download, Eye, GripHorizontal, ImageOff, Trash2 } from 'lucide-react';
import type { ActiveCanvasTool, ImageElement, Point2D } from '../../types/inkdesk';
import { triggerBlobDownload, useAssetResource } from '../storage/assetManager';
import { isSecondaryOrBarrelPointerDown } from '../contextMenu';

interface ImageItemProps {
  element: ImageElement;
  zoom: number;
  activeTool: ActiveCanvasTool;
  isSelected: boolean;
  isReadOnly: boolean;
  snapToGrid: boolean;
  gridSize: number;
  onSelect: (id: string, additive: boolean) => void;
  onCropImage: (el: ImageElement) => void;
  onOpenInViewer?: (el: ImageElement) => void;
  onUpdateGeometry: (
    orig: ImageElement,
    nextPos: Point2D,
    nextSize: { width: number; height: number },
    label: string,
  ) => void;
  onDelete: (el: ImageElement) => void;
}

export const ImageItem: React.FC<ImageItemProps> = ({
  element,
  zoom,
  activeTool,
  isSelected,
  isReadOnly,
  snapToGrid,
  gridSize,
  onSelect,
  onCropImage,
  onOpenInViewer,
  onUpdateGeometry,
  onDelete,
}) => {
  const { url, asset, loading, missing } = useAssetResource(element.assetId);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    kind: 'move' | 'resize-r' | 'resize-b' | 'resize-se';
    startX: number;
    startY: number;
    origPos: Point2D;
    origSize: { width: number; height: number };
    curPos: Point2D;
    curSize: { width: number; height: number };
    moved: boolean;
  } | null>(null);

  const isInteractive = activeTool === 'select' || activeTool === 'text';

  const startDrag = (
    e: React.PointerEvent,
    kind: 'move' | 'resize-r' | 'resize-b' | 'resize-se',
  ) => {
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
    } else if (ds.kind === 'resize-se') {
      // Preserve aspect ratio by default unless Shift is held
      const ratio = ds.origSize.width / Math.max(1, ds.origSize.height);
      let nextW = Math.max(48, snap(ds.origSize.width + dx));
      let nextH = e.shiftKey
        ? Math.max(48, snap(ds.origSize.height + dy))
        : Math.max(36, Math.round(nextW / ratio));
      if (!e.shiftKey && Math.abs(dy) > Math.abs(dx)) {
        nextH = Math.max(36, snap(ds.origSize.height + dy));
        nextW = Math.max(48, Math.round(nextH * ratio));
      }
      ds.curSize = { width: nextW, height: nextH };
      containerRef.current.style.width = `${nextW}px`;
      containerRef.current.style.height = `${nextH}px`;
    } else {
      const nextW =
        ds.kind === 'resize-r'
          ? Math.max(48, snap(ds.origSize.width + dx))
          : ds.origSize.width;
      const nextH =
        ds.kind === 'resize-b'
          ? Math.max(36, snap(ds.origSize.height + dy))
          : ds.origSize.height;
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
        ds.kind === 'move' ? 'Move image' : 'Resize image',
      );
    }
  };

  const crop = element.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const safeCropW = Math.max(0.05, Math.min(1, crop.width));
  const safeCropH = Math.max(0.05, Math.min(1, crop.height));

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
      className={`group absolute select-none rounded transition-shadow ${
        isSelected && isInteractive
          ? 'ring-2 ring-[var(--ink-accent)] shadow-md'
          : isInteractive
            ? 'hover:ring-1 hover:ring-[var(--ink-accent)]/45'
            : ''
      }`}
    >
      {/* Floating controls when selected */}
      {isInteractive && !isReadOnly && isSelected && (
        <div
          onPointerDown={(e) => startDrag(e, 'move')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute -top-7 left-0 z-20 flex h-6 cursor-grab items-center gap-1 rounded-t-md border border-b-0 border-[var(--ink-accent)]/60 bg-[var(--ink-surface)] px-2 text-[11px] font-medium text-[var(--ink-text)] shadow-sm active:cursor-grabbing whitespace-nowrap"
        >
          <GripHorizontal className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
          <span className="max-w-[120px] truncate">{element.title || asset?.name || 'Image'}</span>
          {url && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onCropImage(element);
              }}
              title="Crop image"
              className="ml-1 inline-flex items-center gap-0.5 rounded bg-[var(--ink-accent)]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/20"
            >
              <Crop className="h-3 w-3" />
              <span>Crop</span>
            </button>
          )}
          {url && onOpenInViewer && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onOpenInViewer(element);
              }}
              title="Open in Reference Viewer"
              aria-label="Open image in Reference Viewer"
              className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-black/5 hover:text-[var(--ink-accent)]"
            >
              <Eye className="h-3 w-3" />
            </button>
          )}
          {asset && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                triggerBlobDownload(asset.data, asset.name);
              }}
              title="Download original image"
              aria-label="Download original image"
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
            title="Delete image"
            aria-label="Delete image"
            className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-red-500/15 hover:text-[var(--ink-danger)]"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Image surface (keeps animated GIFs playing and applies non-destructive CSS crop) */}
      <div className="relative h-full w-full overflow-hidden rounded">
        {loading && (
          <div className="flex h-full w-full items-center justify-center bg-slate-100/80 text-xs text-slate-500">
            Loading image…
          </div>
        )}
        {missing && !loading && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 border border-dashed border-slate-300 bg-slate-50 p-2 text-center text-xs text-slate-500">
            <ImageOff className="h-5 w-5" />
            <span>Image file unavailable</span>
          </div>
        )}
        {url && (
          <img
            src={url}
            alt={element.title || asset?.name || 'Inserted image'}
            draggable={false}
            style={{
              position: 'absolute',
              maxWidth: 'none',
              width: `${(100 / safeCropW).toFixed(4)}%`,
              height: `${(100 / safeCropH).toFixed(4)}%`,
              left: `${(-(crop.x / safeCropW) * 100).toFixed(4)}%`,
              top: `${(-(crop.y / safeCropH) * 100).toFixed(4)}%`,
            }}
            className="pointer-events-none select-none object-fill"
          />
        )}
      </div>

      {/* Resize handles when selected */}
      {isInteractive && !isReadOnly && isSelected && (
        <>
          <div
            onPointerDown={(e) => startDrag(e, 'resize-r')}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            title="Resize width"
            className="absolute top-2 -right-1.5 bottom-2 w-3 cursor-ew-resize"
          />
          <div
            onPointerDown={(e) => startDrag(e, 'resize-b')}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            title="Resize height"
            className="absolute right-2 -bottom-1.5 left-2 h-3 cursor-ns-resize"
          />
          <div
            onPointerDown={(e) => startDrag(e, 'resize-se')}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            title="Resize image (hold Shift to unlock aspect ratio)"
            className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-[var(--ink-accent)] bg-white shadow-xs"
          />
        </>
      )}
    </div>
  );
};
