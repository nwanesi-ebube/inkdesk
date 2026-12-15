import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight } from 'lucide-react';
import type { ContextMenuEntry, ContextMenuRequest } from './types';

interface ContextMenuProps {
  request: ContextMenuRequest;
  onClose: () => void;
}

function getFocusableMenuButtons(root: HTMLElement | null): HTMLButtonElement[] {
  if (!root) return [];
  return Array.from(
    root.querySelectorAll<HTMLButtonElement>(
      'button[data-cm-focusable="true"]:not(:disabled)',
    ),
  );
}

const MenuEntryList: React.FC<{
  entries: ContextMenuEntry[];
  isTouch: boolean;
  isNarrow: boolean;
  openSubmenuId: string | null;
  onOpenSubmenu: (id: string | null, triggerEl?: HTMLElement | null) => void;
  onClose: () => void;
  parentContainerRef: React.RefObject<HTMLDivElement | null>;
}> = ({
  entries,
  isTouch,
  isNarrow,
  openSubmenuId,
  onOpenSubmenu,
  onClose,
  parentContainerRef,
}) => {
  const rowMinH = isTouch ? 'min-h-[44px] py-2' : 'min-h-[34px] py-1.5';

  return (
    <>
      {entries.map((entry) => {
        if (entry.type === 'separator') {
          return (
            <div
              key={entry.id}
              role="separator"
              className="my-1 border-t border-[var(--ink-border)]"
            />
          );
        }

        if (entry.type === 'swatch-row') {
          return (
            <div key={entry.id} className="px-3 py-1.5" role="group" aria-label={entry.label}>
              <div className="mb-1 text-[11px] font-medium text-[var(--ink-text-muted)]">
                {entry.label}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {entry.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={Boolean(opt.active)}
                    aria-label={opt.label}
                    title={opt.label}
                    disabled={opt.disabled}
                    data-cm-focusable="true"
                    onClick={() => {
                      opt.onSelect();
                      if (!entry.keepOpen) onClose();
                    }}
                    className={`flex items-center justify-center rounded-full border transition-transform focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)] disabled:opacity-40 ${
                      isTouch ? 'h-9 w-9' : 'h-6 w-6'
                    } ${
                      opt.active
                        ? 'scale-110 border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)]'
                        : 'border-slate-300 hover:scale-105'
                    }`}
                    style={{
                      backgroundColor:
                        opt.colour === 'transparent' ? '#FFFFFF' : opt.colour,
                    }}
                  >
                    {opt.colour === 'transparent' ? (
                      <span className="text-[10px] font-bold text-slate-500">∅</span>
                    ) : opt.active ? (
                      <Check className="h-3 w-3 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]" />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          );
        }

        if (entry.type === 'choice-row') {
          return (
            <div key={entry.id} className="px-3 py-1.5" role="group" aria-label={entry.label}>
              <div className="mb-1 text-[11px] font-medium text-[var(--ink-text-muted)]">
                {entry.label}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {entry.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={Boolean(opt.active)}
                    title={opt.title ?? opt.label}
                    disabled={opt.disabled}
                    data-cm-focusable="true"
                    onClick={() => {
                      opt.onSelect();
                      if (!entry.keepOpen) onClose();
                    }}
                    className={`rounded-md border px-2 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)] disabled:opacity-40 ${
                      isTouch ? 'min-h-[38px] text-xs' : 'py-1 text-[11px]'
                    } ${
                      opt.active
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] font-semibold text-[#17233F]'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)] text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          );
        }

        if (entry.type === 'submenu') {
          const isOpen = openSubmenuId === entry.id;
          return (
            <div key={entry.id} className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={isOpen}
                data-cm-submenu-id={entry.id}
                data-cm-focusable="true"
                disabled={entry.disabled}
                onMouseEnter={(e) => {
                  if (!isTouch && !isNarrow && !entry.disabled) {
                    onOpenSubmenu(entry.id, e.currentTarget);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (entry.disabled) return;
                  onOpenSubmenu(isOpen ? null : entry.id, e.currentTarget);
                }}
                className={`ink-touch-row flex w-full items-center justify-between gap-2.5 px-3 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)] disabled:cursor-not-allowed disabled:opacity-40 ${rowMinH} ${
                  isOpen
                    ? 'bg-[var(--ink-accent)]/12 text-[var(--ink-accent)] font-medium'
                    : 'hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {entry.icon && <span className="shrink-0 opacity-85">{entry.icon}</span>}
                  <span className="truncate">{entry.label}</span>
                </span>
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    isNarrow && isOpen ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {/* Inline expanded submenu on narrow mobile screens (< 640px) */}
              {isNarrow && isOpen && (
                <div
                  role="menu"
                  aria-label={entry.label}
                  className="ml-3 border-l-2 border-[var(--ink-accent)]/35 bg-[var(--ink-surface-muted)]/60 py-1 pl-1"
                >
                  <MenuEntryList
                    entries={entry.items}
                    isTouch={isTouch}
                    isNarrow={isNarrow}
                    openSubmenuId={null}
                    onOpenSubmenu={() => undefined}
                    onClose={onClose}
                    parentContainerRef={parentContainerRef}
                  />
                </div>
              )}
            </div>
          );
        }

        // Standard action / checkbox / radio
        const role = entry.role ?? (entry.checked !== undefined ? 'menuitemcheckbox' : 'menuitem');
        return (
          <button
            key={entry.id}
            type="button"
            role={role}
            aria-checked={entry.checked !== undefined ? entry.checked : undefined}
            disabled={entry.disabled}
            data-cm-focusable="true"
            onMouseEnter={() => {
              if (!isTouch && !isNarrow) {
                onOpenSubmenu(null);
              }
            }}
            onClick={() => {
              if (entry.disabled) return;
              entry.onSelect();
              if (!entry.keepOpen) onClose();
            }}
            className={`ink-touch-row flex w-full items-center justify-between gap-3 px-3 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-[var(--ink-accent)] disabled:cursor-not-allowed disabled:opacity-40 ${rowMinH} ${
              entry.danger
                ? 'text-[var(--ink-danger)] hover:bg-red-500/10'
                : 'text-[var(--ink-text)] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              {entry.checked !== undefined ? (
                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                  {entry.checked ? (
                    <Check className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
                  ) : null}
                </span>
              ) : entry.icon ? (
                <span className="shrink-0 opacity-85">{entry.icon}</span>
              ) : null}
              <span className="truncate">{entry.label}</span>
            </span>
            {entry.shortcut && (
              <kbd className="shrink-0 text-[10px] font-medium text-[var(--ink-text-muted)]">
                {entry.shortcut}
              </kbd>
            )}
          </button>
        );
      })}
    </>
  );
};

export const ContextMenu: React.FC<ContextMenuProps> = ({ request, onClose }) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const submenuRef = useRef<HTMLDivElement | null>(null);

  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: request.x,
    top: request.y,
  });
  const [submenuState, setSubmenuState] = useState<{
    id: string;
    anchorRect: DOMRect;
  } | null>(null);
  const [submenuPos, setSubmenuPos] = useState<{ left: number; top: number }>({
    left: request.x + 220,
    top: request.y,
  });

  const isNarrow = typeof window !== 'undefined' ? window.innerWidth < 640 : false;
  const isTouch =
    request.source === 'touch' ||
    (typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768));

  // Reset submenu when request changes
  useEffect(() => {
    setSubmenuState(null);
  }, [request]);

  // Measure and clamp main menu within viewport
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;
    const margin = 8;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = request.x;
    let top = request.y;

    if (left + rect.width > vw - margin) {
      left = Math.max(margin, request.x - rect.width);
    }
    if (left < margin) left = margin;

    if (top + rect.height > vh - margin) {
      const flippedTop = request.y - rect.height;
      top = flippedTop >= margin ? flippedTop : Math.max(margin, vh - rect.height - margin);
    }
    if (top < margin) top = margin;

    setPos({ left: Math.round(left), top: Math.round(top) });
  }, [request]);

  // Active submenu entry (desktop flyout)
  const activeSubmenuEntry = useMemo(() => {
    if (!submenuState) return null;
    return (
      request.items.find(
        (it): it is Extract<ContextMenuEntry, { type: 'submenu' }> =>
          it.type === 'submenu' && it.id === submenuState.id,
      ) ?? null
    );
  }, [request.items, submenuState]);

  // Position flyout submenu without leaving screen
  useLayoutEffect(() => {
    if (isNarrow || !activeSubmenuEntry || !submenuState || !submenuRef.current) return;
    const el = submenuRef.current;
    const margin = 8;
    const subRect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const anchor = submenuState.anchorRect;

    let left = anchor.right - 2;
    if (left + subRect.width > vw - margin) {
      left = Math.max(margin, anchor.left - subRect.width + 2);
    }

    let top = anchor.top - 4;
    if (top + subRect.height > vh - margin) {
      top = Math.max(margin, vh - subRect.height - margin);
    }
    if (top < margin) top = margin;

    setSubmenuPos({ left: Math.round(left), top: Math.round(top) });
  }, [activeSubmenuEntry, isNarrow, submenuState]);

  // Focus first item when menu mounts
  useEffect(() => {
    const t = window.setTimeout(() => {
      const buttons = getFocusableMenuButtons(menuRef.current);
      buttons[0]?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(t);
  }, [request]);

  // Dismiss on outside pointerdown
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (menuRef.current?.contains(target)) return;
      if (submenuRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [onClose]);

  const handleOpenSubmenu = (id: string | null, triggerEl?: HTMLElement | null) => {
    if (!id) {
      setSubmenuState(null);
      return;
    }
    const anchorRect = triggerEl?.getBoundingClientRect();
    if (!anchorRect) {
      setSubmenuState(null);
      return;
    }
    setSubmenuState({ id, anchorRect });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const inSubmenu = Boolean(
      submenuRef.current && submenuRef.current.contains(document.activeElement),
    );
    const activeContainer = inSubmenu ? submenuRef.current : menuRef.current;
    const buttons = getFocusableMenuButtons(activeContainer);
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (inSubmenu && submenuState) {
        const trigger = menuRef.current?.querySelector<HTMLButtonElement>(
          `button[data-cm-submenu-id="${submenuState.id}"]`,
        );
        setSubmenuState(null);
        trigger?.focus({ preventScroll: true });
      } else {
        onClose();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (buttons.length === 0) return;
      const next = buttons[(currentIndex + 1 + buttons.length) % buttons.length];
      next?.focus({ preventScroll: true });
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (buttons.length === 0) return;
      const prev = buttons[(currentIndex - 1 + buttons.length) % buttons.length];
      prev?.focus({ preventScroll: true });
      return;
    }

    if (e.key === 'Home') {
      e.preventDefault();
      buttons[0]?.focus({ preventScroll: true });
      return;
    }

    if (e.key === 'End') {
      e.preventDefault();
      buttons[buttons.length - 1]?.focus({ preventScroll: true });
      return;
    }

    if (e.key === 'ArrowRight' && !inSubmenu) {
      const activeBtn = document.activeElement as HTMLButtonElement | null;
      const subId = activeBtn?.dataset.cmSubmenuId;
      if (subId && activeBtn) {
        e.preventDefault();
        handleOpenSubmenu(subId, activeBtn);
        if (!isNarrow) {
          window.setTimeout(() => {
            const subButtons = getFocusableMenuButtons(submenuRef.current);
            subButtons[0]?.focus({ preventScroll: true });
          }, 10);
        }
      }
      return;
    }

    if (e.key === 'ArrowLeft' && inSubmenu && submenuState) {
      e.preventDefault();
      const trigger = menuRef.current?.querySelector<HTMLButtonElement>(
        `button[data-cm-submenu-id="${submenuState.id}"]`,
      );
      setSubmenuState(null);
      trigger?.focus({ preventScroll: true });
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div onKeyDown={handleKeyDown} className="fixed inset-0 z-[120] pointer-events-none">
      <div
        ref={menuRef}
        data-ink-context-menu="true"
        role="menu"
        aria-label={request.areaTitle}
        style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
        onContextMenu={(e) => e.preventDefault()}
        className="pointer-events-auto fixed max-h-[calc(100dvh-16px)] w-64 max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] py-1.5 text-[var(--ink-text)] shadow-2xl"
      >
        {/* Area header naming where the menu was opened */}
        <div className="mb-1 flex items-center justify-between gap-2 border-b border-[var(--ink-border)] px-3 py-1.5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-bold tracking-wide text-[var(--ink-text-muted)] uppercase">
              {request.areaTitle}
            </div>
            {request.subtitle && (
              <div className="truncate text-[10px] text-[var(--ink-text-muted)]">
                {request.subtitle}
              </div>
            )}
          </div>
        </div>

        <MenuEntryList
          entries={request.items}
          isTouch={isTouch}
          isNarrow={isNarrow}
          openSubmenuId={submenuState?.id ?? null}
          onOpenSubmenu={handleOpenSubmenu}
          onClose={onClose}
          parentContainerRef={menuRef}
        />
      </div>

      {/* Desktop flyout submenu */}
      {!isNarrow && activeSubmenuEntry && (
        <div
          ref={submenuRef}
          data-ink-context-menu="true"
          role="menu"
          aria-label={activeSubmenuEntry.label}
          style={{ left: `${submenuPos.left}px`, top: `${submenuPos.top}px` }}
          onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-auto fixed max-h-[calc(100dvh-16px)] w-60 max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] py-1.5 text-[var(--ink-text)] shadow-2xl"
        >
          <MenuEntryList
            entries={activeSubmenuEntry.items}
            isTouch={isTouch}
            isNarrow={false}
            openSubmenuId={null}
            onOpenSubmenu={() => undefined}
            onClose={onClose}
            parentContainerRef={submenuRef}
          />
        </div>
      )}
    </div>,
    document.body,
  );
};
