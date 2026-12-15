import React, { useRef } from 'react';
import { Download, Film, GripHorizontal, Mic, Trash2 } from 'lucide-react';
import type { ActiveCanvasTool, MediaElement, Point2D } from '../../types/inkdesk';
import { formatBytes, triggerBlobDownload, useAssetResource } from '../storage/assetManager';
import { isSecondaryOrBarrelPointerDown } from '../contextMenu';

interface MediaItemProps {
  element: MediaElement;
  zoom: number;
  activeTool: ActiveCanvasTool;
  isSelected: boolean;
  isReadOnly: boolean;
  snapToGrid: boolean;
  gridSize: number;
  onSelect: (id: string, additive: boolean) => void;
  onUpdateGeometry: (
    orig: MediaElement,
    nextPos: Point2D,
    nextSize: { width: number; height: number },
    label: string,
  ) => void;
  onDelete: (el: MediaElement) => void;
}

export const MediaItem: React.FC<MediaItemProps> = ({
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
  const { url, asset, loading, missing } = useAssetResource(element.assetId);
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
      const nextW = Math.max(240, snap(ds.origSize.width + dx));
      const nextH =
        element.mediaKind === 'audio'
          ? Math.max(88, snap(ds.origSize.height + dy))
          : Math.max(170, snap(ds.origSize.height + dy));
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
        ds.kind === 'move' ? 'Move media' : 'Resize media',
      );
    }
  };

  const displaySize = element.byteSize ?? asset?.size ?? 0;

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
      className={`absolute flex flex-col overflow-hidden rounded-xl border bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-sm transition-shadow ${
        isSelected && isInteractive
          ? 'border-[var(--ink-accent)] ring-2 ring-[var(--ink-accent)]/40 shadow-md'
          : 'border-[var(--ink-border)]'
      }`}
    >
      {/* Header / Drag handle */}
      <div
        onPointerDown={(e) => startDrag(e, 'move')}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={`flex h-8 shrink-0 items-center justify-between gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2.5 text-xs ${
          isInteractive && !isReadOnly ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {isInteractive && !isReadOnly && (
            <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--ink-text-muted)]" />
          )}
          {element.mediaKind === 'audio' ? (
            <Mic className="h-3.5 w-3.5 shrink-0 text-[var(--ink-accent)]" />
          ) : (
            <Film className="h-3.5 w-3.5 shrink-0 text-[var(--ink-accent)]" />
          )}
          <span className="truncate font-semibold">{element.title}</span>
          {displaySize > 0 && (
            <span className="shrink-0 text-[11px] text-[var(--ink-text-muted)]">
              ({formatBytes(displaySize)})
            </span>
          )}
        </div>

        {isInteractive && (
          <div className="flex shrink-0 items-center gap-1">
            {asset && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerBlobDownload(asset.data, asset.name || element.title);
                }}
                title="Download media file"
                aria-label="Download media file"
                className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-black/5 hover:text-[var(--ink-text)]"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            )}
            {!isReadOnly && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(element);
                }}
                title="Delete media"
                aria-label="Delete media"
                className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-red-500/15 hover:text-[var(--ink-danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Player body */}
      <div
        onPointerDown={(e) => {
          if (isSecondaryOrBarrelPointerDown(e)) return;
          e.stopPropagation();
        }}
        className="flex flex-1 items-center justify-center overflow-hidden bg-black/5 p-2"
      >
        {loading && (
          <span className="text-xs text-[var(--ink-text-muted)]">Loading media…</span>
        )}
        {missing && !loading && (
          <span className="text-xs text-[var(--ink-danger)]">
            Media recording could not be found in storage.
          </span>
        )}
        {url && element.mediaKind === 'audio' && (
          <audio
            controls
            preload="metadata"
            src={url}
            className="w-full"
          />
        )}
        {url && element.mediaKind === 'video' && (
          <video
            controls
            playsInline
            preload="metadata"
            src={url}
            className="h-full max-h-full w-full rounded bg-black object-contain"
          />
        )}
      </div>

      {/* SE resize handle */}
      {isInteractive && !isReadOnly && isSelected && (
        <div
          onPointerDown={(e) => startDrag(e, 'resize-se')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          title="Resize media player"
          className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-[var(--ink-accent)] bg-white shadow-xs"
        />
      )}
    </div>
  );
};
