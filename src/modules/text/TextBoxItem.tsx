import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { GripHorizontal, Trash2 } from 'lucide-react';
import type { ActiveCanvasTool, Point2D, TextElement } from '../../types/inkdesk';
import {
  createInkdeskTiptapExtensions,
  extractPlainTextFromJson,
  isSafeLinkUrl,
} from './tiptapExtensions';
import { isSecondaryOrBarrelPointerDown } from '../contextMenu';

export interface ActiveTextBoxHandle {
  elementId: string;
  editor: Editor;
  flushPending: () => void;
}

interface TextBoxItemProps {
  element: TextElement;
  zoom: number;
  darkPaper: boolean;
  isSelected: boolean;
  isEditing: boolean;
  activeTool: ActiveCanvasTool;
  isReadOnly: boolean;
  snapToGrid: boolean;
  gridSize: number;
  findQuery?: string;
  onSelect: (id: string, additive: boolean) => void;
  onStartEdit: (id: string) => void;
  onStopEdit: (id: string) => void;
  onCommitContent: (
    elementId: string,
    nextJson: Record<string, unknown>,
    nextPlainText: string,
    label?: string,
  ) => void;
  onUpdateGeometry: (
    original: TextElement,
    nextPos: Point2D,
    nextSize: { width: number; height: number },
    label: string,
  ) => void;
  onDeleteElement: (element: TextElement) => void;
  onRegisterHandle: (id: string, handle: ActiveTextBoxHandle | null) => void;
  onEditorSelectionChange: (id: string) => void;
  onRequestUndo: () => void;
  onRequestRedo: () => void;
}

export const TextBoxItem: React.FC<TextBoxItemProps> = ({
  element,
  zoom,
  darkPaper,
  isSelected,
  isEditing,
  activeTool,
  isReadOnly,
  snapToGrid,
  gridSize,
  findQuery,
  onSelect,
  onStartEdit,
  onStopEdit,
  onCommitContent,
  onUpdateGeometry,
  onDeleteElement,
  onRegisterHandle,
  onEditorSelectionChange,
  onRequestUndo,
  onRequestRedo,
}) => {
  const extensions = useMemo(() => createInkdeskTiptapExtensions(), []);
  const lastCommittedRef = useRef<string>(JSON.stringify(element.contentJson));
  const pendingTimerRef = useRef<number | null>(null);
  const latestDraftRef = useRef<{ json: Record<string, unknown>; text: string } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    kind: 'move' | 'resize-r' | 'resize-b' | 'resize-se';
    startClientX: number;
    startClientY: number;
    origPos: Point2D;
    origSize: { width: number; height: number };
    curPos: Point2D;
    curSize: { width: number; height: number };
    moved: boolean;
  } | null>(null);

  const commitDraftNow = useCallback(
    (label = 'Edit text') => {
      if (pendingTimerRef.current !== null) {
        window.clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }
      const draft = latestDraftRef.current;
      if (!draft) return;
      latestDraftRef.current = null;
      const serialized = JSON.stringify(draft.json);
      if (serialized === lastCommittedRef.current) return;
      lastCommittedRef.current = serialized;
      onCommitContent(element.id, draft.json, draft.text, label);
    },
    [element.id, onCommitContent],
  );

  const editor = useEditor(
    {
      extensions,
      content: element.contentJson,
      editable: isEditing && !isReadOnly,
      editorProps: {
        attributes: {
          class: 'inkdesk-prosemirror',
          dir: element.direction ?? 'ltr',
          'data-placeholder': 'Type text here…',
        },
        handleKeyDown: (_view, event) => {
          if ((event.ctrlKey || event.metaKey) && !event.altKey) {
            const k = event.key.toLowerCase();
            if (k === 'z' && !event.shiftKey) {
              event.preventDefault();
              commitDraftNow('Edit text');
              onRequestUndo();
              return true;
            }
            if ((k === 'z' && event.shiftKey) || k === 'y') {
              event.preventDefault();
              commitDraftNow('Edit text');
              onRequestRedo();
              return true;
            }
          }
          if (event.key === 'Escape') {
            commitDraftNow('Edit text');
            onStopEdit(element.id);
            return true;
          }
          return false;
        },
        handleClick: (_view, _pos, event) => {
          const target = event.target as HTMLElement | null;
          const anchor = target?.closest('a');
          if (anchor) {
            const href = anchor.getAttribute('href') ?? '';
            if (!isSafeLinkUrl(href)) {
              event.preventDefault();
              return true;
            }
            if (event.ctrlKey || event.metaKey || !isEditing) {
              // Allow native anchor target="_blank" opening
              return false;
            }
          }
          return false;
        },
      },
      onUpdate: ({ editor: ed }) => {
        const json = ed.getJSON() as Record<string, unknown>;
        const text = extractPlainTextFromJson(json);
        latestDraftRef.current = { json, text };
        if (pendingTimerRef.current !== null) {
          window.clearTimeout(pendingTimerRef.current);
        }
        pendingTimerRef.current = window.setTimeout(() => {
          commitDraftNow('Edit text');
        }, 420);
      },
      onSelectionUpdate: () => {
        onEditorSelectionChange(element.id);
      },
      onFocus: () => {
        onEditorSelectionChange(element.id);
      },
      onBlur: () => {
        commitDraftNow('Edit text');
      },
    },
    [],
  );

  // Sync editable mode
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(isEditing && !isReadOnly);
    if (isEditing && !isReadOnly) {
      window.setTimeout(() => {
        if (!editor.isDestroyed && !editor.isFocused) {
          editor.commands.focus('end');
        }
      }, 10);
    }
  }, [editor, isEditing, isReadOnly]);

  // Sync external content updates (from Undo / Redo / Find & Replace)
  useEffect(() => {
    if (!editor) return;
    const incoming = JSON.stringify(element.contentJson);
    if (incoming !== lastCommittedRef.current) {
      lastCommittedRef.current = incoming;
      latestDraftRef.current = null;
      if (pendingTimerRef.current !== null) {
        window.clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }
      editor.commands.setContent(element.contentJson, { emitUpdate: false });
    }
  }, [editor, element.contentJson]);

  // Register handle so ribbon / Undo can flush pending text edits
  useEffect(() => {
    if (!editor) return;
    onRegisterHandle(element.id, {
      elementId: element.id,
      editor,
      flushPending: () => commitDraftNow('Edit text'),
    });
    return () => {
      commitDraftNow('Edit text');
      onRegisterHandle(element.id, null);
    };
  }, [commitDraftNow, editor, element.id, onRegisterHandle]);

  // Interactive when Select or Text tool is active (drawing tools pass straight over!)
  const isInteractiveTool = activeTool === 'select' || activeTool === 'text';

  const startDrag = (
    e: React.PointerEvent,
    kind: 'move' | 'resize-r' | 'resize-b' | 'resize-se',
  ) => {
    if (isSecondaryOrBarrelPointerDown(e)) return;
    if (isReadOnly || !isInteractiveTool) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      kind,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPos: { ...element.position },
      origSize: { ...element.size },
      curPos: { ...element.position },
      curSize: { ...element.size },
      moved: false,
    };
  };

  const handleDragMove = (e: React.PointerEvent) => {
    const ds = dragStateRef.current;
    if (!ds || !containerRef.current) return;
    e.stopPropagation();
    const dx = (e.clientX - ds.startClientX) / zoom;
    const dy = (e.clientY - ds.startClientY) / zoom;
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
      const nextW =
        ds.kind === 'resize-r' || ds.kind === 'resize-se'
          ? Math.max(120, snap(ds.origSize.width + dx))
          : ds.origSize.width;
      const nextH =
        ds.kind === 'resize-b' || ds.kind === 'resize-se'
          ? Math.max(48, snap(ds.origSize.height + dy))
          : ds.origSize.height;
      ds.curSize = { width: nextW, height: nextH };
      containerRef.current.style.width = `${nextW}px`;
      containerRef.current.style.minHeight = `${nextH}px`;
    }
  };

  const finishDrag = (e: React.PointerEvent) => {
    const ds = dragStateRef.current;
    if (!ds) return;
    e.stopPropagation();
    dragStateRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if not captured
    }
    if (ds.moved) {
      onUpdateGeometry(
        element,
        ds.curPos,
        ds.curSize,
        ds.kind === 'move' ? 'Move text box' : 'Resize text box',
      );
    }
  };

  const hasMatch =
    Boolean(findQuery && findQuery.trim().length > 0) &&
    element.plainText.toLowerCase().includes(findQuery!.trim().toLowerCase());

  const defaultTextColor = darkPaper ? '#F8FAFC' : '#17233F';
  const boxBg =
    element.backgroundColour && element.backgroundColour !== 'transparent'
      ? element.backgroundColour
      : 'transparent';

  return (
    <div
      ref={containerRef}
      data-object-id={element.id}
      onPointerDown={(e) => {
        if (isSecondaryOrBarrelPointerDown(e)) return;
        if (!isInteractiveTool) return;
        e.stopPropagation();
        if (activeTool === 'text' && !isReadOnly) {
          onSelect(element.id, false);
          onStartEdit(element.id);
        } else {
          onSelect(element.id, e.shiftKey);
        }
      }}
      onDoubleClick={(e) => {
        if (!isInteractiveTool || isReadOnly) return;
        e.stopPropagation();
        onSelect(element.id, false);
        onStartEdit(element.id);
      }}
      style={{
        left: `${element.position.x}px`,
        top: `${element.position.y}px`,
        width: `${element.size.width}px`,
        minHeight: `${element.size.height}px`,
        backgroundColor: boxBg,
        color: defaultTextColor,
        transform: element.rotation ? `rotate(${element.rotation}rad)` : undefined,
        transformOrigin: 'center center',
        pointerEvents: isInteractiveTool ? 'auto' : 'none',
        ['--ink-line-height' as string]: String(element.lineSpacing ?? 1.4),
        ['--ink-para-spacing' as string]: `${element.paragraphSpacing ?? 6}px`,
      }}
      dir={element.direction ?? 'ltr'}
      className={`group inkdesk-tiptap absolute rounded-md p-2.5 text-[15px] transition-shadow ${
        isEditing
          ? 'ring-2 ring-[var(--ink-accent)] shadow-md'
          : isSelected && isInteractiveTool
            ? 'ring-2 ring-[var(--ink-accent)]/75'
            : hasMatch
              ? 'ring-2 ring-amber-400'
              : isInteractiveTool
                ? 'hover:ring-1 hover:ring-[var(--ink-accent)]/40'
                : ''
      }`}
    >
      {/* Top move / actions bar shown when selected or editing */}
      {isInteractiveTool && !isReadOnly && (isSelected || isEditing) && (
        <div
          onPointerDown={(e) => startDrag(e, 'move')}
          onPointerMove={handleDragMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          title="Drag to move text box"
          className="absolute -top-6 left-0 flex h-5 cursor-grab items-center gap-1.5 rounded-t-md border border-b-0 border-[var(--ink-accent)]/60 bg-[var(--ink-surface)] px-2 text-[11px] font-medium text-[var(--ink-text)] shadow-xs active:cursor-grabbing"
        >
          <GripHorizontal className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
          <span>{isEditing ? 'Editing text' : 'Text box'}</span>
          {!isEditing && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onStartEdit(element.id);
              }}
              className="rounded bg-[var(--ink-accent)]/12 px-1.5 py-0.2 text-[10px] font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/20"
            >
              Edit
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteElement(element);
            }}
            title="Delete text box"
            aria-label="Delete text box"
            className="ml-1 rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-red-500/15 hover:text-[var(--ink-danger)]"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      <EditorContent editor={editor} />

      {/* Resize handles when selected or editing */}
      {isInteractiveTool && !isReadOnly && (isSelected || isEditing) && (
        <>
          <div
            onPointerDown={(e) => startDrag(e, 'resize-r')}
            onPointerMove={handleDragMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            title="Resize width"
            className="absolute top-2 -right-1.5 bottom-2 w-3 cursor-ew-resize"
          />
          <div
            onPointerDown={(e) => startDrag(e, 'resize-b')}
            onPointerMove={handleDragMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            title="Resize height"
            className="absolute right-2 -bottom-1.5 left-2 h-3 cursor-ns-resize"
          />
          <div
            onPointerDown={(e) => startDrag(e, 'resize-se')}
            onPointerMove={handleDragMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            title="Resize text box"
            className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-[var(--ink-accent)] bg-white shadow-xs"
          />
        </>
      )}
    </div>
  );
};
