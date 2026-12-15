import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Clock,
  Copy,
  FilePenLine,
  FileText,
  FolderInput,
  FolderOpen,
  LayoutGrid,
  List,
  MoreVertical,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  InterfaceDensity,
  Notebook,
  Page,
  PageElement,
  PageSortBy,
  Section,
} from '../../types/inkdesk';
import { PageThumbnail } from './PageThumbnail';
import {
  isNativeEditableContextTarget,
  useContextMenu,
  type ContextMenuEntry,
  type ContextMenuInputSource,
} from '../contextMenu';

interface SidebarProps {
  open: boolean;
  notebooks: Notebook[];
  sections: Section[];
  allActiveSections: Section[];
  pages: Page[];
  allActivePages: Page[];
  elements: PageElement[];
  activeNotebookId: string;
  activeSectionId: string;
  activePageId: string;
  sortBy: PageSortBy;
  recentPageIds: string[];
  thumbnailsVisible: boolean;
  density: InterfaceDensity;
  isReadOnly: boolean;
  onClose: () => void;
  onSortChange: (sort: PageSortBy) => void;
  onToggleThumbnails: () => void;
  onSelectNotebook: (notebookId: string) => void;
  onCreateNotebook: (title: string) => void;
  onRenameNotebook: (notebookId: string, title: string) => void;
  onDuplicateNotebook: (notebookId: string) => void;
  onReorderNotebooks: (dragId: string, targetIndex: number) => void;
  onRequestDeleteNotebook: (notebook: Notebook) => void;
  onSelectSection: (sectionId: string) => void;
  onCreateSection: (title: string) => void;
  onRenameSection: (sectionId: string, title: string) => void;
  onDuplicateSection: (sectionId: string) => void;
  onReorderSections: (dragId: string, targetIndex: number) => void;
  onRequestDeleteSection: (section: Section) => void;
  onSelectPage: (pageId: string, jumpToContext?: boolean) => void;
  onCreatePage: () => void;
  onRenamePage: (pageId: string, title: string) => void;
  onDuplicatePage: (pageId: string) => void;
  onToggleFavouritePage: (pageId: string) => void;
  onEditPageDescription: (page: Page) => void;
  onReorderPage: (pageId: string, targetIndex: number) => void;
  onMovePageToSection: (pageId: string, targetSectionId: string) => void;
  onOpenMovePageModal: (page: Page) => void;
  onRequestDeletePage: (page: Page) => void;
}

type PageFilterTab = 'section' | 'favourites' | 'recent';

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  notebooks,
  sections,
  allActiveSections,
  pages,
  allActivePages,
  elements,
  activeNotebookId,
  activeSectionId,
  activePageId,
  sortBy,
  recentPageIds,
  thumbnailsVisible,
  density,
  isReadOnly,
  onClose,
  onSortChange,
  onToggleThumbnails,
  onSelectNotebook,
  onCreateNotebook,
  onRenameNotebook,
  onDuplicateNotebook,
  onReorderNotebooks,
  onRequestDeleteNotebook,
  onSelectSection,
  onCreateSection,
  onRenameSection,
  onDuplicateSection,
  onReorderSections,
  onRequestDeleteSection,
  onSelectPage,
  onCreatePage,
  onRenamePage,
  onDuplicatePage,
  onToggleFavouritePage,
  onEditPageDescription,
  onReorderPage,
  onMovePageToSection,
  onOpenMovePageModal,
  onRequestDeletePage,
}) => {
  const [editing, setEditing] = useState<{
    kind: 'notebook' | 'section' | 'page';
    id: string;
    value: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<PageFilterTab>('section');

  // Drag state
  const [dragPayload, setDragPayload] = useState<{
    kind: 'notebook' | 'section' | 'page';
    id: string;
  } | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  // Unified right-click / 500ms long-press / 3-dot / keyboard context menu
  const longPressTimerRef = useRef<number | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const sidebarRootRef = useRef<HTMLElement | null>(null);
  const { activeMenu, openMenu, closeMenu } = useContextMenu();

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setIsMobileViewport(window.innerWidth < 768);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  useEffect(() => {
    if (!open || !isMobileViewport) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeMenu) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMenu, isMobileViewport, onClose, open]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchOriginRef.current = null;
  };

  useEffect(() => () => clearLongPress(), []);

  const handleRowTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    const orig = touchOriginRef.current;
    if (orig && touch && Math.hypot(touch.clientX - orig.x, touch.clientY - orig.y) > 8) {
      clearLongPress();
    }
  };

  const handleSelectPageItem = (pageId: string, jumpToContext?: boolean) => {
    onSelectPage(pageId, jumpToContext);
    if (isMobileViewport) {
      onClose();
    }
  };

  const elementsByPage = useMemo(() => {
    const map = new Map<string, PageElement[]>();
    for (const el of elements) {
      const arr = map.get(el.pageId);
      if (arr) arr.push(el);
      else map.set(el.pageId, [el]);
    }
    return map;
  }, [elements]);

  const sortedSectionPages = useMemo(() => {
    const copy = [...pages];
    if (sortBy === 'az') {
      copy.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'created') {
      copy.sort((a, b) => b.createdAt - a.createdAt);
    } else if (sortBy === 'modified') {
      copy.sort((a, b) => b.updatedAt - a.updatedAt);
    } else {
      copy.sort((a, b) => a.order - b.order);
    }
    return copy;
  }, [pages, sortBy]);

  const favouritePages = useMemo(
    () => allActivePages.filter((p) => p.favourite),
    [allActivePages],
  );

  const recentPages = useMemo(() => {
    const byId = new Map(allActivePages.map((p) => [p.id, p]));
    const list: Page[] = [];
    for (const id of recentPageIds) {
      const p = byId.get(id);
      if (p) list.push(p);
    }
    return list;
  }, [allActivePages, recentPageIds]);

  const searchableTextByPage = useMemo(() => {
    const map = new Map<string, string>();
    for (const [pageId, els] of elementsByPage.entries()) {
      const parts: string[] = [];
      for (const el of els) {
        if (el.type === 'text' && el.plainText) parts.push(el.plainText);
        else if (el.type === 'equation' && el.latex) parts.push(el.latex);
        else if (el.type === 'bookmark' && el.label) parts.push(el.label);
        else if (el.type === 'table') parts.push(el.rows.flat().join(' '));
        else if (el.type === 'media' && el.title) parts.push(el.title);
        else if (el.type === 'attachment' && el.fileName) parts.push(el.fileName);
        else if (el.type === 'printout' && el.label) parts.push(el.label);
        else if (el.type === 'image' && el.title) parts.push(el.title);
      }
      if (parts.length > 0) {
        map.set(pageId, parts.join('\n'));
      }
    }
    return map;
  }, [elementsByPage]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    return allActivePages.filter((p) => {
      if (p.title.toLowerCase().includes(trimmedQuery)) return true;
      if ((p.description ?? '').toLowerCase().includes(trimmedQuery)) return true;
      const body = searchableTextByPage.get(p.id);
      return body ? body.toLowerCase().includes(trimmedQuery) : false;
    });
  }, [allActivePages, searchableTextByPage, trimmedQuery]);

  if (!open) return null;

  const compact = density === 'compact';
  const rowPad = compact ? 'px-1.5 py-1' : 'px-2 py-1.5';

  const startEdit = (kind: 'notebook' | 'section' | 'page', id: string, value: string) => {
    if (isReadOnly) return;
    closeMenu();
    setEditing({ kind, id, value });
  };

  const commitEdit = () => {
    if (!editing) return;
    const trimmed = editing.value.trim();
    if (trimmed.length > 0) {
      if (editing.kind === 'notebook') onRenameNotebook(editing.id, trimmed);
      if (editing.kind === 'section') onRenameSection(editing.id, trimmed);
      if (editing.kind === 'page') onRenamePage(editing.id, trimmed);
    }
    setEditing(null);
  };

  const getPageBreadcrumb = (page: Page): string => {
    const sec = allActiveSections.find((s) => s.id === page.sectionId);
    const nb = sec ? notebooks.find((n) => n.id === sec.notebookId) : undefined;
    return `${nb?.title ?? 'Notebook'} / ${sec?.title ?? 'Section'}`;
  };

  const displayedPages = trimmedQuery
    ? searchResults
    : filterTab === 'favourites'
      ? favouritePages
      : filterTab === 'recent'
        ? recentPages
        : sortedSectionPages;

  const openContextAt = (
    item:
      | { kind: 'notebook'; notebook: Notebook; index: number }
      | { kind: 'section'; section: Section; index: number }
      | { kind: 'page'; page: Page; index: number },
    clientX: number,
    clientY: number,
    source: ContextMenuInputSource = 'mouse',
  ) => {
    if (item.kind === 'notebook') {
      const { notebook, index } = item;
      const items: ContextMenuEntry[] = [
        {
          type: 'action',
          id: 'nb-rename',
          label: 'Rename notebook',
          icon: <Pencil className="h-3.5 w-3.5" />,
          disabled: isReadOnly,
          onSelect: () => startEdit('notebook', notebook.id, notebook.title),
        },
        {
          type: 'action',
          id: 'nb-duplicate',
          label: 'Duplicate notebook',
          icon: <Copy className="h-3.5 w-3.5" />,
          disabled: isReadOnly,
          onSelect: () => onDuplicateNotebook(notebook.id),
        },
        {
          type: 'action',
          id: 'nb-up',
          label: 'Move up',
          icon: <ArrowUp className="h-3.5 w-3.5" />,
          disabled: isReadOnly || index <= 0,
          onSelect: () => {
            if (index > 0) onReorderNotebooks(notebook.id, index - 1);
          },
        },
        {
          type: 'action',
          id: 'nb-down',
          label: 'Move down',
          icon: <ArrowDown className="h-3.5 w-3.5" />,
          disabled: isReadOnly || index >= notebooks.length - 1,
          onSelect: () => {
            if (index < notebooks.length - 1) onReorderNotebooks(notebook.id, index + 1);
          },
        },
        { type: 'separator', id: 'nb-sep' },
        {
          type: 'action',
          id: 'nb-delete',
          label: 'Delete notebook…',
          icon: <Trash2 className="h-3.5 w-3.5" />,
          danger: true,
          disabled: isReadOnly,
          onSelect: () => onRequestDeleteNotebook(notebook),
        },
      ];
      openMenu({
        areaId: 'sidebar',
        areaTitle: 'Sidebar',
        subtitle: notebook.title,
        x: clientX,
        y: clientY,
        source,
        items,
      });
      return;
    }

    if (item.kind === 'section') {
      const { section, index } = item;
      const items: ContextMenuEntry[] = [
        {
          type: 'action',
          id: 'sec-rename',
          label: 'Rename section',
          icon: <Pencil className="h-3.5 w-3.5" />,
          disabled: isReadOnly,
          onSelect: () => startEdit('section', section.id, section.title),
        },
        {
          type: 'action',
          id: 'sec-duplicate',
          label: 'Duplicate section',
          icon: <Copy className="h-3.5 w-3.5" />,
          disabled: isReadOnly,
          onSelect: () => onDuplicateSection(section.id),
        },
        {
          type: 'action',
          id: 'sec-up',
          label: 'Move up',
          icon: <ArrowUp className="h-3.5 w-3.5" />,
          disabled: isReadOnly || index <= 0,
          onSelect: () => {
            if (index > 0) onReorderSections(section.id, index - 1);
          },
        },
        {
          type: 'action',
          id: 'sec-down',
          label: 'Move down',
          icon: <ArrowDown className="h-3.5 w-3.5" />,
          disabled: isReadOnly || index >= sections.length - 1,
          onSelect: () => {
            if (index < sections.length - 1) onReorderSections(section.id, index + 1);
          },
        },
        { type: 'separator', id: 'sec-sep' },
        {
          type: 'action',
          id: 'sec-delete',
          label: 'Delete section…',
          icon: <Trash2 className="h-3.5 w-3.5" />,
          danger: true,
          disabled: isReadOnly,
          onSelect: () => onRequestDeleteSection(section),
        },
      ];
      openMenu({
        areaId: 'sidebar',
        areaTitle: 'Sidebar',
        subtitle: section.title,
        x: clientX,
        y: clientY,
        source,
        items,
      });
      return;
    }

    const { page, index } = item;
    const canMoveOrder = !trimmedQuery && filterTab === 'section' && sortBy === 'custom';
    const items: ContextMenuEntry[] = [
      {
        type: 'action',
        id: 'pg-rename',
        label: 'Rename page',
        icon: <Pencil className="h-3.5 w-3.5" />,
        disabled: isReadOnly,
        onSelect: () => startEdit('page', page.id, page.title),
      },
      {
        type: 'action',
        id: 'pg-desc',
        label: 'Edit description…',
        icon: <FilePenLine className="h-3.5 w-3.5" />,
        disabled: isReadOnly,
        onSelect: () => onEditPageDescription(page),
      },
      {
        type: 'action',
        id: 'pg-duplicate',
        label: 'Duplicate',
        icon: <Copy className="h-3.5 w-3.5" />,
        disabled: isReadOnly,
        onSelect: () => onDuplicatePage(page.id),
      },
      {
        type: 'action',
        id: 'pg-favourite',
        label: page.favourite ? 'Unfavourite' : 'Favourite',
        icon: (
          <Star
            className="h-3.5 w-3.5 text-amber-500"
            fill={page.favourite ? 'currentColor' : 'none'}
          />
        ),
        disabled: isReadOnly,
        onSelect: () => onToggleFavouritePage(page.id),
      },
      {
        type: 'action',
        id: 'pg-move-sec',
        label: 'Move to section…',
        icon: <FolderInput className="h-3.5 w-3.5" />,
        disabled: isReadOnly,
        onSelect: () => onOpenMovePageModal(page),
      },
      ...(canMoveOrder
        ? [
            {
              type: 'action' as const,
              id: 'pg-up',
              label: 'Move up',
              icon: <ArrowUp className="h-3.5 w-3.5" />,
              disabled: isReadOnly || index <= 0,
              onSelect: () => {
                if (index > 0) onReorderPage(page.id, index - 1);
              },
            },
            {
              type: 'action' as const,
              id: 'pg-down',
              label: 'Move down',
              icon: <ArrowDown className="h-3.5 w-3.5" />,
              disabled: isReadOnly || index >= displayedPages.length - 1,
              onSelect: () => {
                if (index < displayedPages.length - 1) onReorderPage(page.id, index + 1);
              },
            },
          ]
        : []),
      { type: 'separator', id: 'pg-sep' },
      {
        type: 'action',
        id: 'pg-delete',
        label: 'Delete page…',
        icon: <Trash2 className="h-3.5 w-3.5" />,
        danger: true,
        disabled: isReadOnly,
        onSelect: () => onRequestDeletePage(page),
      },
    ];
    openMenu({
      areaId: 'sidebar',
      areaTitle: 'Sidebar',
      subtitle: page.title,
      x: clientX,
      y: clientY,
      source,
      items,
    });
  };

  return (
    <>
      {isMobileViewport && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] md:hidden"
        />
      )}
      <aside
        ref={sidebarRootRef}
        data-context-area="sidebar"
        aria-label="Notebooks, sections, and pages"
        role={isMobileViewport ? 'dialog' : undefined}
        aria-modal={isMobileViewport ? true : undefined}
        onKeyDownCapture={(e) => {
          if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
            if (isNativeEditableContextTarget(e.target)) return;
            const rowEl = (e.target as HTMLElement | null)?.closest?.('[data-sidebar-row]') as
              | HTMLElement
              | null;
            if (!rowEl) return;
            const kind = rowEl.dataset.sidebarKind as 'notebook' | 'section' | 'page' | undefined;
            const id = rowEl.dataset.sidebarId;
            if (!kind || !id) return;
            e.preventDefault();
            e.stopPropagation();
            const r = rowEl.getBoundingClientRect();
            if (kind === 'notebook') {
              const index = notebooks.findIndex((n) => n.id === id);
              if (index >= 0) openContextAt({ kind: 'notebook', notebook: notebooks[index], index }, r.left + 20, r.bottom, 'keyboard');
            } else if (kind === 'section') {
              const index = sections.findIndex((s) => s.id === id);
              if (index >= 0) openContextAt({ kind: 'section', section: sections[index], index }, r.left + 20, r.bottom, 'keyboard');
            } else {
              const index = displayedPages.findIndex((p) => p.id === id);
              if (index >= 0) openContextAt({ kind: 'page', page: displayedPages[index], index }, r.left + 20, r.bottom, 'keyboard');
            }
          }
        }}
        className="fixed inset-y-0 left-0 z-50 flex h-full w-[min(86vw,320px)] shrink-0 flex-col border-r border-[var(--ink-border)] bg-[var(--ink-surface)] text-sm text-[var(--ink-text)] shadow-2xl md:static md:z-auto md:w-72 md:shadow-none"
      >
      {/* Sidebar header */}
      <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-3 py-2">
        <span className="text-xs font-semibold tracking-wide text-[var(--ink-text-muted)]">
          Workspace
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleThumbnails}
            title={thumbnailsVisible ? 'Switch to list view' : 'Show page thumbnails'}
            aria-label={thumbnailsVisible ? 'Switch to list view' : 'Show page thumbnails'}
            aria-pressed={thumbnailsVisible}
            className={`ink-touch-btn flex h-7 w-7 items-center justify-center rounded ${
              thumbnailsVisible
                ? 'bg-[var(--ink-accent)]/12 text-[var(--ink-accent)]'
                : 'text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[var(--ink-text)]'
            }`}
          >
            {thumbnailsVisible ? <List className="h-3.5 w-3.5" /> : <LayoutGrid className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="ink-touch-btn flex h-7 w-7 items-center justify-center rounded text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[var(--ink-text)] focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)]"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search titles and descriptions */}
      <div className="border-b border-[var(--ink-border)] px-2.5 py-2">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search titles & descriptions…"
            aria-label="Search page titles and descriptions"
            className="w-full rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] py-1 pr-7 pl-8 text-xs text-[var(--ink-text)] placeholder:text-[var(--ink-text-muted)] focus:border-[var(--ink-accent)] focus:bg-[var(--ink-surface)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 rounded p-0.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-4">
        {!trimmedQuery && (
          <>
            {/* Notebooks */}
            <div>
              <div className="mb-1 flex items-center justify-between px-1.5">
                <span className="text-xs font-semibold text-[var(--ink-text-muted)]">
                  Notebooks
                </span>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => onCreateNotebook(`Notebook ${notebooks.length + 1}`)}
                  title="New notebook"
                  aria-label="New notebook"
                  className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[var(--ink-accent)] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-0.5">
                {notebooks.map((nb, index) => {
                  const active = nb.id === activeNotebookId;
                  const isEditing = editing?.kind === 'notebook' && editing.id === nb.id;
                  const isDragTarget = dragOverKey === `nb:${nb.id}`;
                  return (
                    <div
                      key={nb.id}
                      draggable={!isReadOnly && !isEditing}
                      onDragStart={(e) => {
                        setDragPayload({ kind: 'notebook', id: nb.id });
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', nb.id);
                      }}
                      onDragOver={(e) => {
                        if (dragPayload?.kind === 'notebook' && dragPayload.id !== nb.id) {
                          e.preventDefault();
                          setDragOverKey(`nb:${nb.id}`);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverKey === `nb:${nb.id}`) setDragOverKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragPayload?.kind === 'notebook' && dragPayload.id !== nb.id) {
                          onReorderNotebooks(dragPayload.id, index);
                        }
                        setDragPayload(null);
                        setDragOverKey(null);
                      }}
                      onDragEnd={() => {
                        setDragPayload(null);
                        setDragOverKey(null);
                      }}
                      data-sidebar-row="true"
                      data-sidebar-kind="notebook"
                      data-sidebar-id={nb.id}
                      onContextMenu={(e) => {
                        if (isNativeEditableContextTarget(e.target)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        openContextAt({ kind: 'notebook', notebook: nb, index }, e.clientX, e.clientY, 'mouse');
                      }}
                      onTouchStart={(e) => {
                        const touch = e.touches[0];
                        if (!touch) return;
                        clearLongPress();
                        touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
                        longPressTimerRef.current = window.setTimeout(() => {
                          touchOriginRef.current = null;
                          openContextAt(
                            { kind: 'notebook', notebook: nb, index },
                            touch.clientX,
                            touch.clientY,
                            'touch',
                          );
                        }, 500);
                      }}
                      onTouchEnd={clearLongPress}
                      onTouchCancel={clearLongPress}
                      onTouchMove={handleRowTouchMove}
                      className={`ink-touch-row group flex items-center gap-2 rounded-md ${rowPad} ${
                        active
                          ? 'bg-[var(--ink-accent)]/12 text-[var(--ink-accent)] font-semibold'
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      } ${isDragTarget ? 'ring-2 ring-[var(--ink-accent)]' : ''}`}
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0" />
                      {isEditing ? (
                        <input
                          type="text"
                          value={editing.value}
                          autoFocus
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          onBlur={commitEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            if (e.key === 'Escape') setEditing(null);
                          }}
                          className="min-w-0 flex-1 rounded border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-1.5 py-0.5 text-xs text-[var(--ink-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectNotebook(nb.id)}
                          onDoubleClick={() => startEdit('notebook', nb.id, nb.title)}
                          className="min-w-0 flex-1 truncate py-1 text-left text-xs"
                        >
                          {nb.title}
                        </button>
                      )}
                      {!isReadOnly && !isEditing && (
                        <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-90">
                          <button
                            type="button"
                            onClick={() => onDuplicateNotebook(nb.id)}
                            title={`Duplicate ${nb.title}`}
                            aria-label={`Duplicate ${nb.title}`}
                            className="hidden sm:inline-flex rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit('notebook', nb.id, nb.title)}
                            title={`Rename ${nb.title}`}
                            aria-label={`Rename ${nb.title}`}
                            className="hidden sm:inline-flex rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDeleteNotebook(nb)}
                            title={`Delete ${nb.title}`}
                            aria-label={`Delete ${nb.title}`}
                            className="hidden sm:inline-flex rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-danger)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              openContextAt({ kind: 'notebook', notebook: nb, index }, rect.left, rect.bottom);
                            }}
                            title={`More actions for ${nb.title}`}
                            aria-label={`More actions for ${nb.title}`}
                            className="rounded p-1.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sections */}
            <div>
              <div className="mb-1 flex items-center justify-between px-1.5">
                <span className="text-xs font-semibold text-[var(--ink-text-muted)]">
                  Sections
                </span>
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => onCreateSection(`Section ${sections.length + 1}`)}
                  title="New section"
                  aria-label="New section"
                  className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[var(--ink-accent)] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-0.5">
                {sections.map((sec, index) => {
                  const active = sec.id === activeSectionId;
                  const isEditing = editing?.kind === 'section' && editing.id === sec.id;
                  const isDragTarget = dragOverKey === `sec:${sec.id}`;
                  return (
                    <div
                      key={sec.id}
                      draggable={!isReadOnly && !isEditing}
                      onDragStart={(e) => {
                        setDragPayload({ kind: 'section', id: sec.id });
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', sec.id);
                      }}
                      onDragOver={(e) => {
                        if (
                          (dragPayload?.kind === 'section' && dragPayload.id !== sec.id) ||
                          dragPayload?.kind === 'page'
                        ) {
                          e.preventDefault();
                          setDragOverKey(`sec:${sec.id}`);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverKey === `sec:${sec.id}`) setDragOverKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragPayload?.kind === 'section' && dragPayload.id !== sec.id) {
                          onReorderSections(dragPayload.id, index);
                        } else if (dragPayload?.kind === 'page') {
                          onMovePageToSection(dragPayload.id, sec.id);
                        }
                        setDragPayload(null);
                        setDragOverKey(null);
                      }}
                      onDragEnd={() => {
                        setDragPayload(null);
                        setDragOverKey(null);
                      }}
                      data-sidebar-row="true"
                      data-sidebar-kind="section"
                      data-sidebar-id={sec.id}
                      onContextMenu={(e) => {
                        if (isNativeEditableContextTarget(e.target)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        openContextAt({ kind: 'section', section: sec, index }, e.clientX, e.clientY, 'mouse');
                      }}
                      onTouchStart={(e) => {
                        const touch = e.touches[0];
                        if (!touch) return;
                        clearLongPress();
                        touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
                        longPressTimerRef.current = window.setTimeout(() => {
                          touchOriginRef.current = null;
                          openContextAt(
                            { kind: 'section', section: sec, index },
                            touch.clientX,
                            touch.clientY,
                            'touch',
                          );
                        }, 500);
                      }}
                      onTouchEnd={clearLongPress}
                      onTouchCancel={clearLongPress}
                      onTouchMove={handleRowTouchMove}
                      className={`ink-touch-row group flex items-center gap-2 rounded-md ${rowPad} ${
                        active
                          ? 'bg-[var(--ink-accent)]/12 text-[var(--ink-accent)] font-semibold'
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      } ${isDragTarget ? 'ring-2 ring-[var(--ink-accent)]' : ''}`}
                    >
                      <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                      {isEditing ? (
                        <input
                          type="text"
                          value={editing.value}
                          autoFocus
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          onBlur={commitEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            if (e.key === 'Escape') setEditing(null);
                          }}
                          className="min-w-0 flex-1 rounded border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-1.5 py-0.5 text-xs text-[var(--ink-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterTab('section');
                            onSelectSection(sec.id);
                          }}
                          onDoubleClick={() => startEdit('section', sec.id, sec.title)}
                          title="Click to open section, or drop a page here to move it"
                          className="min-w-0 flex-1 truncate py-1 text-left text-xs"
                        >
                          {sec.title}
                        </button>
                      )}
                      {!isReadOnly && !isEditing && (
                        <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-90">
                          <button
                            type="button"
                            onClick={() => onDuplicateSection(sec.id)}
                            title={`Duplicate ${sec.title}`}
                            aria-label={`Duplicate ${sec.title}`}
                            className="hidden sm:inline-flex rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit('section', sec.id, sec.title)}
                            title={`Rename ${sec.title}`}
                            aria-label={`Rename ${sec.title}`}
                            className="hidden sm:inline-flex rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDeleteSection(sec)}
                            title={`Delete ${sec.title}`}
                            aria-label={`Delete ${sec.title}`}
                            className="hidden sm:inline-flex rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-danger)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              openContextAt({ kind: 'section', section: sec, index }, rect.left, rect.bottom);
                            }}
                            title={`More actions for ${sec.title}`}
                            aria-label={`More actions for ${sec.title}`}
                            className="rounded p-1.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Pages section: All / Favourites / Recent + Sort */}
        <div>
          {!trimmedQuery ? (
            <>
              <div className="mb-1.5 flex items-center justify-between gap-1 px-1">
                <div className="flex items-center gap-0.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setFilterTab('section')}
                    className={`rounded px-2 py-0.5 font-medium ${
                      filterTab === 'section'
                        ? 'bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-xs'
                        : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                    }`}
                  >
                    Pages ({pages.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab('favourites')}
                    title="Favourite pages"
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                      filterTab === 'favourites'
                        ? 'bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-xs'
                        : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                    }`}
                  >
                    <Star className="h-3 w-3" />
                    <span>{favouritePages.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab('recent')}
                    title="Recent pages"
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                      filterTab === 'recent'
                        ? 'bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-xs'
                        : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    <span>{recentPages.length}</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={onCreatePage}
                  title="New page"
                  aria-label="New page"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[var(--ink-accent)] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {filterTab === 'section' && (
                <div className="mb-2 flex items-center justify-between px-1.5 text-[11px]">
                  <span className="text-[var(--ink-text-muted)]">Sort</span>
                  <select
                    value={sortBy}
                    onChange={(e) => onSortChange(e.target.value as PageSortBy)}
                    aria-label="Sort pages"
                    className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-text)] focus:border-[var(--ink-accent)] focus:outline-none"
                  >
                    <option value="custom">Custom order</option>
                    <option value="modified">Last modified</option>
                    <option value="created">Date created</option>
                    <option value="az">A to Z</option>
                  </select>
                </div>
              )}
            </>
          ) : (
            <div className="mb-2 px-1.5 text-xs font-semibold text-[var(--ink-text-muted)]">
              Search results ({searchResults.length})
            </div>
          )}

          {displayedPages.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--ink-border)] px-3 py-5 text-center text-xs text-[var(--ink-text-muted)]">
              {trimmedQuery
                ? 'No pages match your search.'
                : filterTab === 'favourites'
                  ? 'Star any page to keep it in Favourites.'
                  : filterTab === 'recent'
                    ? 'Recently visited pages will appear here.'
                    : 'No pages in this section.'}
            </div>
          ) : thumbnailsVisible && !trimmedQuery && filterTab === 'section' ? (
            <div className="grid grid-cols-2 gap-2">
              {displayedPages.map((page, index) => {
                const active = page.id === activePageId;
                const isDragTarget = dragOverKey === `pg:${page.id}`;
                return (
                  <div
                    key={page.id}
                    draggable={!isReadOnly}
                    onDragStart={(e) => {
                      setDragPayload({ kind: 'page', id: page.id });
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', page.id);
                    }}
                    onDragOver={(e) => {
                      if (dragPayload?.kind === 'page' && dragPayload.id !== page.id) {
                        e.preventDefault();
                        setDragOverKey(`pg:${page.id}`);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverKey === `pg:${page.id}`) setDragOverKey(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragPayload?.kind === 'page' && dragPayload.id !== page.id) {
                        onReorderPage(dragPayload.id, index);
                      }
                      setDragPayload(null);
                      setDragOverKey(null);
                    }}
                    onDragEnd={() => {
                      setDragPayload(null);
                      setDragOverKey(null);
                    }}
                    data-sidebar-row="true"
                    data-sidebar-kind="page"
                    data-sidebar-id={page.id}
                    onContextMenu={(e) => {
                      if (isNativeEditableContextTarget(e.target)) return;
                      e.preventDefault();
                      e.stopPropagation();
                      openContextAt({ kind: 'page', page, index }, e.clientX, e.clientY, 'mouse');
                    }}
                    onTouchStart={(e) => {
                      const touch = e.touches[0];
                      if (!touch) return;
                      clearLongPress();
                      touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
                      longPressTimerRef.current = window.setTimeout(() => {
                        touchOriginRef.current = null;
                        openContextAt({ kind: 'page', page, index }, touch.clientX, touch.clientY, 'touch');
                      }, 500);
                    }}
                    onTouchEnd={clearLongPress}
                    onTouchCancel={clearLongPress}
                    onTouchMove={handleRowTouchMove}
                    className={`group relative flex flex-col items-center rounded-lg border p-1.5 text-center transition-colors ${
                      active
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10'
                        : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]/50'
                    } ${isDragTarget ? 'ring-2 ring-[var(--ink-accent)]' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPageItem(page.id)}
                      className="flex flex-col items-center"
                    >
                      <PageThumbnail
                        page={page}
                        elements={elementsByPage.get(page.id) ?? []}
                        width={92}
                        height={116}
                      />
                      <span className="mt-1.5 w-24 truncate text-[11px] font-medium">
                        {page.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => onToggleFavouritePage(page.id)}
                      aria-label={page.favourite ? 'Remove favourite' : 'Mark favourite'}
                      className={`absolute top-2 right-2 rounded bg-[var(--ink-surface)]/85 p-1 ${
                        page.favourite
                          ? 'text-amber-500'
                          : 'text-[var(--ink-text-muted)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-90'
                      }`}
                    >
                      <Star className="h-3 w-3" fill={page.favourite ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-0.5">
              {displayedPages.map((page, index) => {
                const active = page.id === activePageId;
                const isEditing = editing?.kind === 'page' && editing.id === page.id;
                const isDragTarget = dragOverKey === `pg:${page.id}`;
                const showBreadcrumb = Boolean(trimmedQuery) || filterTab !== 'section';
                const canDragReorder = !trimmedQuery && filterTab === 'section';

                return (
                  <div
                    key={page.id}
                    draggable={!isReadOnly && !isEditing}
                    onDragStart={(e) => {
                      setDragPayload({ kind: 'page', id: page.id });
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', page.id);
                    }}
                    onDragOver={(e) => {
                      if (canDragReorder && dragPayload?.kind === 'page' && dragPayload.id !== page.id) {
                        e.preventDefault();
                        setDragOverKey(`pg:${page.id}`);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverKey === `pg:${page.id}`) setDragOverKey(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (canDragReorder && dragPayload?.kind === 'page' && dragPayload.id !== page.id) {
                        onReorderPage(dragPayload.id, index);
                      }
                      setDragPayload(null);
                      setDragOverKey(null);
                    }}
                    onDragEnd={() => {
                      setDragPayload(null);
                      setDragOverKey(null);
                    }}
                    data-sidebar-row="true"
                    data-sidebar-kind="page"
                    data-sidebar-id={page.id}
                    onContextMenu={(e) => {
                      if (isNativeEditableContextTarget(e.target)) return;
                      e.preventDefault();
                      e.stopPropagation();
                      openContextAt({ kind: 'page', page, index }, e.clientX, e.clientY, 'mouse');
                    }}
                    onTouchStart={(e) => {
                      const touch = e.touches[0];
                      if (!touch) return;
                      clearLongPress();
                      touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
                      longPressTimerRef.current = window.setTimeout(() => {
                        touchOriginRef.current = null;
                        openContextAt({ kind: 'page', page, index }, touch.clientX, touch.clientY, 'touch');
                      }, 500);
                    }}
                    onTouchEnd={clearLongPress}
                    onTouchCancel={clearLongPress}
                    onTouchMove={handleRowTouchMove}
                    className={`ink-touch-row group flex items-start gap-1.5 rounded-md ${rowPad} ${
                      active
                        ? 'bg-[var(--ink-accent)]/12 text-[var(--ink-accent)] font-semibold'
                        : 'hover:bg-black/5 dark:hover:bg-white/5'
                    } ${isDragTarget ? 'ring-2 ring-[var(--ink-accent)]' : ''}`}
                  >
                    <FileText className="mt-1 h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editing.value}
                          autoFocus
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          onBlur={commitEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            if (e.key === 'Escape') setEditing(null);
                          }}
                          className="w-full rounded border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-1.5 py-0.5 text-xs text-[var(--ink-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectPageItem(page.id, showBreadcrumb)}
                          onDoubleClick={() => startEdit('page', page.id, page.title)}
                          className="w-full truncate py-0.5 text-left text-xs"
                        >
                          {page.title}
                        </button>
                      )}
                      {showBreadcrumb && (
                        <div className="truncate text-[10px] font-normal text-[var(--ink-text-muted)]">
                          {getPageBreadcrumb(page)}
                        </div>
                      )}
                      {page.description && !isEditing && (
                        <div className="line-clamp-1 text-[10px] font-normal text-[var(--ink-text-muted)]">
                          {page.description}
                        </div>
                      )}
                      {trimmedQuery && !isEditing && (() => {
                        const body = searchableTextByPage.get(page.id);
                        if (!body) return null;
                        const idx = body.toLowerCase().indexOf(trimmedQuery);
                        if (idx === -1) return null;
                        const start = Math.max(0, idx - 18);
                        const snippet = `${start > 0 ? '…' : ''}${body.slice(start, idx + 42).replace(/\s+/g, ' ')}`;
                        return (
                          <div className="line-clamp-1 text-[10px] font-normal text-[var(--ink-accent)]">
                            {snippet}
                          </div>
                        );
                      })()}
                    </div>

                    {!isReadOnly && !isEditing && (
                      <div className="flex shrink-0 items-center">
                        <button
                          type="button"
                          onClick={() => onToggleFavouritePage(page.id)}
                          title={page.favourite ? 'Remove from favourites' : 'Add to favourites'}
                          aria-label={page.favourite ? 'Remove from favourites' : 'Add to favourites'}
                          className={`rounded p-1 ${
                            page.favourite
                              ? 'text-amber-500 opacity-100'
                              : 'text-[var(--ink-text-muted)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-85'
                          }`}
                        >
                          <Star className="h-3 w-3" fill={page.favourite ? 'currentColor' : 'none'} />
                        </button>
                        <div className="flex items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-90">
                          <button
                            type="button"
                            onClick={() => onEditPageDescription(page)}
                            title="Edit description"
                            aria-label={`Edit description for ${page.title}`}
                            className="hidden sm:inline-flex rounded p-0.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenMovePageModal(page)}
                            title="Move to section…"
                            aria-label={`Move ${page.title} to another section`}
                            className="hidden sm:inline-flex rounded p-0.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <FolderInput className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicatePage(page.id)}
                            title={`Duplicate ${page.title}`}
                            aria-label={`Duplicate ${page.title}`}
                            className="hidden sm:inline-flex rounded p-0.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestDeletePage(page)}
                            title={`Delete ${page.title}`}
                            aria-label={`Delete ${page.title}`}
                            className="hidden sm:inline-flex rounded p-0.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-danger)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              openContextAt({ kind: 'page', page, index }, rect.left, rect.bottom);
                            }}
                            title={`More actions for ${page.title}`}
                            aria-label={`More actions for ${page.title}`}
                            className="rounded p-1.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
    </>
  );
};
