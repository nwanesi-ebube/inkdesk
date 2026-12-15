import React, { useRef, useState } from 'react';
import { Bookmark, GripVertical, Scissors, Trash2 } from 'lucide-react';
import type {
  ActiveCanvasTool,
  BookmarkElement,
  PageBreakElement,
  Point2D,
} from '../../types/inkdesk';
import { isSecondaryOrBarrelPointerDown } from '../contextMenu';

interface BookmarkItemProps {
  element: BookmarkElement;
  zoom: number;
  activeTool: ActiveCanvasTool;
  isSelected: boolean;
  isReadOnly: boolean;
  snapToGrid: boolean;
  gridSize: number;
  onSelect: (id: string, additive: boolean) => void;
  onUpdateBookmark: (original: BookmarkElement, next: BookmarkElement, label: string) => void;
  onDelete: (el: BookmarkElement) => void;
}

export const BookmarkItem: React.FC<BookmarkItemProps> = ({
  element,
  zoom,
  activeTool,
  isSelected,
  isReadOnly,
  snapToGrid,
  gridSize,
  onSelect,
  onUpdateBookmark,
  onDelete,
}) => {
  const [editingLabel, setEditingLabel] = useState(false);
  const [draft, setDraft] = useState(element.label);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origPos: Point2D;
    curPos: Point2D;
    moved: boolean;
  } | null>(null);

  const isInteractive = activeTool === 'select' || activeTool === 'text';

  const commitLabel = () => {
    setEditingLabel(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== element.label) {
      onUpdateBookmark(
        element,
        { ...element, label: trimmed, updatedAt: Date.now() },
        'Rename bookmark',
      );
    } else {
      setDraft(element.label);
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
        if (isReadOnly || editingLabel) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        dragRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          origPos: { ...element.position },
          curPos: { ...element.position },
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d || !containerRef.current) return;
        e.stopPropagation();
        const dx = (e.clientX - d.startClientX) / zoom;
        const dy = (e.clientY - d.startClientY) / zoom;
        if (Math.hypot(dx, dy) > 1.5) d.moved = true;
        const snap = (v: number) => (snapToGrid ? Math.round(v / gridSize) * gridSize : v);
        d.curPos = { x: Math.max(0, snap(d.origPos.x + dx)), y: Math.max(0, snap(d.origPos.y + dy)) };
        containerRef.current.style.left = `${d.curPos.x}px`;
        containerRef.current.style.top = `${d.curPos.y}px`;
      }}
      onPointerUp={(e) => {
        const d = dragRef.current;
        if (!d) return;
        dragRef.current = null;
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (d.moved) {
          onUpdateBookmark(
            element,
            { ...element, position: d.curPos, updatedAt: Date.now() },
            'Move bookmark',
          );
        }
      }}
      onDoubleClick={(e) => {
        if (!isInteractive || isReadOnly) return;
        e.stopPropagation();
        setDraft(element.label);
        setEditingLabel(true);
      }}
      style={{
        left: `${element.position.x}px`,
        top: `${element.position.y}px`,
        pointerEvents: isInteractive ? 'auto' : 'none',
      }}
      className={`absolute inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-sm select-none ${
        isSelected && isInteractive
          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)] ring-2 ring-[var(--ink-accent)]/30'
          : 'border-blue-300 bg-blue-50/95 text-blue-900'
      }`}
    >
      <Bookmark className="h-3.5 w-3.5 shrink-0 fill-current" style={{ color: element.colour }} />
      {editingLabel ? (
        <input
          type="text"
          value={draft}
          autoFocus
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitLabel}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitLabel();
            if (e.key === 'Escape') {
              setDraft(element.label);
              setEditingLabel(false);
            }
          }}
          className="w-28 rounded border border-[var(--ink-accent)] bg-white px-1 py-0.5 text-xs text-[#17233F] focus:outline-none"
        />
      ) : (
        <span>{element.label}</span>
      )}
      {isSelected && isInteractive && !isReadOnly && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(element);
          }}
          title="Delete bookmark"
          aria-label="Delete bookmark"
          className="ml-0.5 rounded-full p-0.5 text-slate-500 hover:bg-red-500/15 hover:text-red-600"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}
    </div>
  );
};

interface PageBreakItemProps {
  element: PageBreakElement;
  pageWidth: number;
  zoom: number;
  activeTool: ActiveCanvasTool;
  isSelected: boolean;
  isReadOnly: boolean;
  onSelect: (id: string, additive: boolean) => void;
  onUpdatePageBreak: (original: PageBreakElement, next: PageBreakElement, label: string) => void;
  onDelete: (el: PageBreakElement) => void;
}

export const PageBreakItem: React.FC<PageBreakItemProps> = ({
  element,
  pageWidth,
  zoom,
  activeTool,
  isSelected,
  isReadOnly,
  onSelect,
  onUpdatePageBreak,
  onDelete,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startClientY: number;
    origY: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const isInteractive = activeTool === 'select' || activeTool === 'text';

  return (
    <div
      ref={containerRef}
      data-object-id={element.id}
      onPointerDown={(e) => {
        if (isSecondaryOrBarrelPointerDown(e)) return;
        if (!isInteractive) return;
        e.stopPropagation();
        onSelect(element.id, e.shiftKey);
        if (isReadOnly) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        dragRef.current = {
          startClientY: e.clientY,
          origY: element.position.y,
          curY: element.position.y,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d || !containerRef.current) return;
        e.stopPropagation();
        const dy = (e.clientY - d.startClientY) / zoom;
        if (Math.abs(dy) > 1.5) d.moved = true;
        d.curY = Math.max(24, Math.round(d.origY + dy));
        containerRef.current.style.top = `${d.curY}px`;
      }}
      onPointerUp={(e) => {
        const d = dragRef.current;
        if (!d) return;
        dragRef.current = null;
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (d.moved) {
          onUpdatePageBreak(
            element,
            { ...element, position: { x: 0, y: d.curY }, updatedAt: Date.now() },
            'Move page break',
          );
        }
      }}
      style={{
        left: '16px',
        top: `${element.position.y}px`,
        width: `${Math.max(200, pageWidth - 32)}px`,
        height: '24px',
        pointerEvents: isInteractive ? 'auto' : 'none',
      }}
      className={`absolute flex cursor-ns-resize items-center select-none ${
        isSelected && isInteractive ? 'ring-1 ring-[var(--ink-accent)] rounded' : ''
      }`}
    >
      <div className="w-full border-t-2 border-dashed border-[var(--ink-accent)]/70" />
      <div className="absolute left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-[var(--ink-accent)]/40 bg-[var(--ink-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-accent)] shadow-xs">
        <GripVertical className="h-3 w-3" />
        <Scissors className="h-3 w-3" />
        <span>{element.label || 'Page break (export split)'}</span>
        {isInteractive && !isReadOnly && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(element);
            }}
            title="Remove page break"
            aria-label="Remove page break"
            className="ml-0.5 rounded-full p-0.5 text-[var(--ink-text-muted)] hover:bg-red-500/15 hover:text-red-600"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
