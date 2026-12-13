import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Eraser,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  FolderInput,
  Star,
} from 'lucide-react';
import { MAX_ZOOM, MIN_ZOOM } from '../../constants/app';
import type { Page } from '../../types/inkdesk';

interface PageTabsBarProps {
  pages: Page[];
  activePageId: string;
  zoom: number;
  visible: boolean;
  isReadOnly: boolean;
  onSelectPage: (pageId: string) => void;
  onAddPageAfterActive: () => void;
  onRenamePage: (pageId: string, newTitle: string) => void;
  onDuplicatePage: (pageId: string) => void;
  onMovePage: (pageId: string, targetIndex: number) => void;
  onOpenMovePageModal: (page: Page) => void;
  onToggleFavouritePage: (pageId: string) => void;
  onRequestClearPage: (page: Page) => void;
  onRequestDeletePage: (page: Page) => void;
  onToggleVisible: () => void;
  onZoomChange: (zoom: number) => void;
}

export const PageTabsBar: React.FC<PageTabsBarProps> = ({
  pages,
  activePageId,
  zoom,
  visible,
  isReadOnly,
  onSelectPage,
  onAddPageAfterActive,
  onRenamePage,
  onDuplicatePage,
  onMovePage,
  onOpenMovePageModal,
  onToggleFavouritePage,
  onRequestClearPage,
  onRequestDeletePage,
  onToggleVisible,
  onZoomChange,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const longPressTimerRef = useRef<number | null>(null);

  const [menuState, setMenuState] = useState<{
    page: Page;
    x: number;
    y: number;
  } | null>(null);
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dragOverPageId, setDragOverPageId] = useState<string | null>(null);

  const activeIndex = Math.max(
    0,
    pages.findIndex((p) => p.id === activePageId),
  );

  // Keep active tab scrolled into view
  useEffect(() => {
    const el = tabRefs.current.get(activePageId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [activePageId, pages.length]);

  // Close context menu on outside click or Escape
  useEffect(() => {
    if (!menuState) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-tab-context-menu]')) return;
      setMenuState(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuState(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuState]);

  const openMenuAt = (page: Page, clientX: number, clientY: number) => {
    const clampedX = Math.min(clientX, window.innerWidth - 210);
    const clampedY = Math.max(12, clientY - 240);
    setMenuState({ page, x: Math.max(12, clampedX), y: clampedY });
  };

  const openMenuFromButton = (page: Page, buttonEl: HTMLElement) => {
    const rect = buttonEl.getBoundingClientRect();
    openMenuAt(page, rect.left, rect.top);
  };

  const startRename = (page: Page) => {
    setMenuState(null);
    setRenamingPageId(page.id);
    setRenameValue(page.title);
  };

  const commitRename = () => {
    if (renamingPageId) {
      const trimmed = renameValue.trim();
      if (trimmed.length > 0) {
        onRenamePage(renamingPageId, trimmed);
      }
      setRenamingPageId(null);
    }
  };

  const goPrev = () => {
    if (activeIndex > 0) {
      onSelectPage(pages[activeIndex - 1].id);
    }
  };

  const goNext = () => {
    if (activeIndex < pages.length - 1) {
      onSelectPage(pages[activeIndex + 1].id);
    }
  };

  if (!visible) {
    return (
      <div className="flex h-8 items-center justify-between border-t border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 text-xs text-[var(--ink-text-muted)]">
        <button
          type="button"
          onClick={onToggleVisible}
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 font-medium text-[var(--ink-text)] hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)]"
          title="Show page tabs"
        >
          <ChevronUp className="h-3.5 w-3.5" />
          <span>Show page tabs</span>
        </button>
        <div className="flex items-center gap-4 tabular-nums">
          <span>
            {pages.length > 0 ? `${activeIndex + 1} of ${pages.length}` : '0 of 0'}
          </span>
          <span>{Math.round(zoom * 100)}%</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex h-11 select-none items-end justify-between border-t border-[var(--ink-border)] bg-[var(--ink-desk)] px-2 pt-1 text-sm"
      role="region"
      aria-label="Canvas page tabs"
    >
      {/* Left: Previous / Next + Scrollable Exercise-Book Index Tabs + Add Page */}
      <div className="flex min-w-0 flex-1 items-end gap-1">
        <div className="mb-1 flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={goPrev}
            disabled={activeIndex <= 0}
            title="Previous page (PageUp)"
            aria-label="Previous page"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-text)] hover:bg-[var(--ink-surface)] disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        <div
          ref={scrollContainerRef}
          className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto overflow-y-hidden pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Pages"
        >
          {pages.map((page, index) => {
            const isActive = page.id === activePageId;
            const isRenaming = renamingPageId === page.id;
            const isDragTarget = dragOverPageId === page.id && draggedPageId !== page.id;

            return (
              <div
                key={page.id}
                ref={(node) => {
                  if (node) tabRefs.current.set(page.id, node);
                  else tabRefs.current.delete(page.id);
                }}
                draggable={!isReadOnly && !isRenaming}
                onDragStart={(e) => {
                  if (isReadOnly) return;
                  setDraggedPageId(page.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', page.id);
                }}
                onDragOver={(e) => {
                  if (!draggedPageId || draggedPageId === page.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDragOverPageId(page.id);
                }}
                onDragLeave={() => {
                  if (dragOverPageId === page.id) setDragOverPageId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedPageId && draggedPageId !== page.id) {
                    onMovePage(draggedPageId, index);
                  }
                  setDraggedPageId(null);
                  setDragOverPageId(null);
                }}
                onDragEnd={() => {
                  setDraggedPageId(null);
                  setDragOverPageId(null);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openMenuAt(page, e.clientX, e.clientY);
                }}
                onTouchStart={(e) => {
                  const touch = e.touches[0];
                  if (!touch) return;
                  longPressTimerRef.current = window.setTimeout(() => {
                    openMenuAt(page, touch.clientX, touch.clientY);
                  }, 500);
                }}
                onTouchEnd={() => {
                  if (longPressTimerRef.current !== null) {
                    window.clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = null;
                  }
                }}
                onTouchMove={() => {
                  if (longPressTimerRef.current !== null) {
                    window.clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = null;
                  }
                }}
                className={`group relative flex h-9 shrink-0 items-center transition-colors ${
                  isDragTarget ? 'ring-2 ring-[var(--ink-accent)] rounded-t-lg' : ''
                }`}
              >
                {/* Exercise-book index tab silhouette */}
                <div
                  className={`relative flex h-full items-center gap-1.5 rounded-t-[10px] border border-b-0 px-3 pr-1.5 transition-all ${
                    isActive
                      ? 'z-10 border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] font-semibold shadow-[0_-2px_6px_rgba(15,23,42,0.06)]'
                      : 'border-transparent bg-[var(--ink-surface-muted)]/75 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)]/80 hover:text-[var(--ink-text)]'
                  }`}
                  style={{
                    clipPath: 'polygon(6px 0%, calc(100% - 6px) 0%, 100% 100%, 0% 100%)',
                    paddingLeft: '14px',
                    paddingRight: '10px',
                  }}
                >
                  {/* Active top index colour stripe */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 top-0 h-[2.5px] rounded-b bg-[var(--ink-accent)]"
                    />
                  )}

                  {isRenaming ? (
                    <input
                      type="text"
                      value={renameValue}
                      autoFocus
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setRenamingPageId(null);
                      }}
                      className="w-28 rounded border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-1.5 py-0.5 text-xs text-[var(--ink-text)] focus:outline-none"
                      aria-label="Page title"
                    />
                  ) : (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => onSelectPage(page.id)}
                      onDoubleClick={() => !isReadOnly && startRename(page)}
                      title={`${page.title} (Right-click or drag to reorder)`}
                      className="inline-flex max-w-[148px] items-center gap-1 truncate whitespace-nowrap text-left text-xs leading-none py-1.5 focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)]"
                    >
                      {page.favourite && (
                        <Star className="h-3 w-3 shrink-0 text-amber-500" fill="currentColor" />
                      )}
                      <span className="truncate">{page.title}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openMenuFromButton(page, e.currentTarget);
                    }}
                    title={`Options for ${page.title}`}
                    aria-label={`Options for ${page.title}`}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded transition-opacity hover:bg-black/8 dark:hover:bg-white/10 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)] ${
                      isActive ? 'opacity-80' : 'opacity-0 group-hover:opacity-80'
                    }`}
                  >
                    <MoreVertical className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onAddPageAfterActive}
            disabled={isReadOnly}
            title="Add new page after current page"
            aria-label="Add new page"
            className="mb-1 ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-1 flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={goNext}
            disabled={activeIndex >= pages.length - 1}
            title="Next page (PageDown)"
            aria-label="Next page"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-text)] hover:bg-[var(--ink-surface)] disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Right: Page counter + Zoom + Hide tab strip */}
      <div className="mb-1 flex shrink-0 items-center gap-3 pl-3 text-xs text-[var(--ink-text-muted)]">
        <span className="whitespace-nowrap tabular-nums font-medium text-[var(--ink-text)]">
          {pages.length > 0 ? `${activeIndex + 1} of ${pages.length}` : '0 of 0'}
        </span>

        <div className="hidden sm:flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-0.5">
          <button
            type="button"
            onClick={() => {
              const step = zoom > 1.05 ? 0.25 : 0.1;
              onZoomChange(Math.max(MIN_ZOOM, Math.round((zoom - step) * 100) / 100));
            }}
            title="Zoom out"
            aria-label="Zoom out"
            className="px-1 text-[var(--ink-text)] hover:text-[var(--ink-accent)]"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(1)}
            title="Reset zoom to 100%"
            className="min-w-[44px] text-center tabular-nums font-medium text-[var(--ink-text)] hover:text-[var(--ink-accent)]"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => {
              const step = zoom >= 1 ? 0.25 : 0.1;
              onZoomChange(Math.min(MAX_ZOOM, Math.round((zoom + step) * 100) / 100));
            }}
            title="Zoom in"
            aria-label="Zoom in"
            className="px-1 text-[var(--ink-text)] hover:text-[var(--ink-accent)]"
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleVisible}
          title="Hide page tabs strip"
          aria-label="Hide page tabs strip"
          className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--ink-surface)] text-[var(--ink-text-muted)] hover:text-[var(--ink-text)] focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)]"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {/* Tab context menu */}
      {menuState && (
        <div
          data-tab-context-menu
          role="menu"
          aria-label={`Actions for ${menuState.page.title}`}
          style={{ left: `${menuState.x}px`, top: `${menuState.y}px` }}
          className="fixed z-50 w-48 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] py-1.5 text-sm text-[var(--ink-text)] shadow-xl"
        >
          {(() => {
            const idx = pages.findIndex((p) => p.id === menuState.page.id);
            return (
              <>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly}
                  onClick={() => startRename(menuState.page)}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Rename</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly}
                  onClick={() => {
                    onDuplicatePage(menuState.page.id);
                    setMenuState(null);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly}
                  onClick={() => {
                    onToggleFavouritePage(menuState.page.id);
                    setMenuState(null);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <Star
                    className="h-3.5 w-3.5 text-amber-500"
                    fill={menuState.page.favourite ? 'currentColor' : 'none'}
                  />
                  <span>{menuState.page.favourite ? 'Unfavourite' : 'Favourite'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly}
                  onClick={() => {
                    const target = menuState.page;
                    setMenuState(null);
                    onOpenMovePageModal(target);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <FolderInput className="h-3.5 w-3.5" />
                  <span>Move to section…</span>
                </button>
                <div className="my-1 border-t border-[var(--ink-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly || idx <= 0}
                  onClick={() => {
                    if (idx > 0) onMovePage(menuState.page.id, idx - 1);
                    setMenuState(null);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Move left</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly || idx >= pages.length - 1}
                  onClick={() => {
                    if (idx < pages.length - 1) onMovePage(menuState.page.id, idx + 1);
                    setMenuState(null);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>Move right</span>
                </button>
                <div className="my-1 border-t border-[var(--ink-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly}
                  onClick={() => {
                    const target = menuState.page;
                    setMenuState(null);
                    onRequestClearPage(target);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Clear content…</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isReadOnly}
                  onClick={() => {
                    const target = menuState.page;
                    setMenuState(null);
                    onRequestDeletePage(target);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-[var(--ink-danger)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete page…</span>
                </button>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
};
