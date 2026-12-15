import React, { useEffect, useRef } from 'react';
import katex from 'katex';
import { GripHorizontal, Pencil, Trash2 } from 'lucide-react';
import type { ActiveCanvasTool, EquationElement, Point2D } from '../../types/inkdesk';
import { isSecondaryOrBarrelPointerDown } from '../contextMenu';

interface EquationItemProps {
  element: EquationElement;
  zoom: number;
  darkPaper: boolean;
  isSelected: boolean;
  activeTool: ActiveCanvasTool;
  isReadOnly: boolean;
  snapToGrid: boolean;
  gridSize: number;
  onSelect: (id: string, additive: boolean) => void;
  onEditEquation: (element: EquationElement) => void;
  onUpdateGeometry: (
    original: EquationElement,
    nextPos: Point2D,
    nextSize: { width: number; height: number },
    nextFontSize: number,
    label: string,
  ) => void;
  onDeleteElement: (element: EquationElement) => void;
}

export const EquationItem: React.FC<EquationItemProps> = ({
  element,
  zoom,
  darkPaper,
  isSelected,
  activeTool,
  isReadOnly,
  snapToGrid,
  gridSize,
  onSelect,
  onEditEquation,
  onUpdateGeometry,
  onDeleteElement,
}) => {
  const katexRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    kind: 'move' | 'resize-se';
    startClientX: number;
    startClientY: number;
    origPos: Point2D;
    origSize: { width: number; height: number };
    origFontSize: number;
    curPos: Point2D;
    curSize: { width: number; height: number };
    curFontSize: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const el = katexRef.current;
    if (!el) return;
    try {
      katex.render(element.latex || '\\text{Empty equation}', el, {
        throwOnError: false,
        displayMode: true,
        strict: 'ignore',
      });
    } catch {
      el.textContent = element.latex || 'Equation';
    }
  }, [element.latex]);

  const isInteractive = activeTool === 'select' || activeTool === 'text';

  const startDrag = (e: React.PointerEvent, kind: 'move' | 'resize-se') => {
    if (isSecondaryOrBarrelPointerDown(e)) return;
    if (isReadOnly || !isInteractive) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPos: { ...element.position },
      origSize: { ...element.size },
      origFontSize: element.fontSize ?? 20,
      curPos: { ...element.position },
      curSize: { ...element.size },
      curFontSize: element.fontSize ?? 20,
      moved: false,
    };
  };

  const handleMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !containerRef.current) return;
    e.stopPropagation();
    const dx = (e.clientX - d.startClientX) / zoom;
    const dy = (e.clientY - d.startClientY) / zoom;
    if (Math.hypot(dx, dy) > 1.5) d.moved = true;
    const snap = (v: number) => (snapToGrid ? Math.round(v / gridSize) * gridSize : v);

    if (d.kind === 'move') {
      d.curPos = { x: Math.max(0, snap(d.origPos.x + dx)), y: Math.max(0, snap(d.origPos.y + dy)) };
      containerRef.current.style.left = `${d.curPos.x}px`;
      containerRef.current.style.top = `${d.curPos.y}px`;
    } else {
      const nextW = Math.max(80, snap(d.origSize.width + dx));
      const nextH = Math.max(44, snap(d.origSize.height + dy));
      const scale = Math.max(0.65, Math.min(2.8, nextH / Math.max(44, d.origSize.height)));
      d.curSize = { width: nextW, height: nextH };
      d.curFontSize = Math.round(Math.max(12, Math.min(64, d.origFontSize * scale)));
      containerRef.current.style.width = `${nextW}px`;
      containerRef.current.style.minHeight = `${nextH}px`;
      containerRef.current.style.fontSize = `${d.curFontSize}px`;
    }
  };

  const finishDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (d.moved) {
      onUpdateGeometry(
        element,
        d.curPos,
        d.curSize,
        d.curFontSize,
        d.kind === 'move' ? 'Move equation' : 'Resize equation',
      );
    }
  };

  const displayColour =
    element.colour && element.colour !== '#17233F'
      ? element.colour
      : darkPaper
        ? '#F8FAFC'
        : '#17233F';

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
      onDoubleClick={(e) => {
        if (!isInteractive || isReadOnly) return;
        e.stopPropagation();
        onEditEquation(element);
      }}
      style={{
        left: `${element.position.x}px`,
        top: `${element.position.y}px`,
        width: `${element.size.width}px`,
        minHeight: `${element.size.height}px`,
        color: displayColour,
        fontSize: `${element.fontSize ?? 20}px`,
        backgroundColor: element.backgroundColour || 'transparent',
        transform: element.rotation ? `rotate(${element.rotation}rad)` : undefined,
        transformOrigin: 'center center',
        pointerEvents: isInteractive ? 'auto' : 'none',
      }}
      className={`group absolute flex items-center justify-center rounded-md px-3 py-2 transition-shadow select-none ${
        isSelected && isInteractive
          ? 'ring-2 ring-[var(--ink-accent)] bg-blue-500/5'
          : isInteractive
            ? 'hover:ring-1 hover:ring-[var(--ink-accent)]/40'
            : ''
      }`}
    >
      {isInteractive && !isReadOnly && isSelected && (
        <div
          onPointerDown={(e) => startDrag(e, 'move')}
          onPointerMove={handleMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="absolute -top-6 left-0 flex h-5 cursor-grab items-center gap-1.5 rounded-t-md border border-b-0 border-[var(--ink-accent)]/60 bg-[var(--ink-surface)] px-2 text-[11px] font-medium text-[var(--ink-text)] shadow-xs active:cursor-grabbing"
        >
          <GripHorizontal className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
          <span>Equation</span>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onEditEquation(element);
            }}
            className="inline-flex items-center gap-0.5 rounded bg-[var(--ink-accent)]/12 px-1.5 py-0.2 text-[10px] font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/20"
          >
            <Pencil className="h-2.5 w-2.5" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteElement(element);
            }}
            aria-label="Delete equation"
            className="ml-0.5 rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-red-500/15 hover:text-[var(--ink-danger)]"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      <div ref={katexRef} className="max-w-full overflow-x-auto" />

      {isInteractive && !isReadOnly && isSelected && (
        <div
          onPointerDown={(e) => startDrag(e, 'resize-se')}
          onPointerMove={handleMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          title="Resize equation"
          className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-[var(--ink-accent)] bg-white shadow-xs"
        />
      )}
    </div>
  );
};
