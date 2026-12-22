import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  BookOpen,
  Columns2,
  Eye,
  EyeOff,
  GripHorizontal,
  GripVertical,
  PanelLeftClose,
  PanelRightClose,
  PenTool,
  RotateCcw,
  Rows2,
} from 'lucide-react';
import type { ActiveSplitPane, SplitLayoutConfig } from '../../types/inkdesk';
import {
  isSecondaryOrBarrelPointerDown,
  KEYBOARD_CONTEXT_MENU_EVENT,
  useContextMenu,
  type ContextMenuInputSource,
  type KeyboardContextMenuDetail,
} from '../contextMenu';
import { OverflowBar, type OverflowBarItem } from '../toolbar/OverflowBar';

interface SplitScreenViewProps {
  layout: SplitLayoutConfig;
  referenceTitle?: string;
  boardTitle?: string;
  referenceNode: React.ReactNode;
  boardNode: React.ReactNode;
  onLayoutChange: (patch: Partial<SplitLayoutConfig>) => void;
  onResetLayout: () => void;
  onDividerDragEnd?: () => void;
}

export const SplitScreenView: React.FC<SplitScreenViewProps> = ({
  layout,
  referenceTitle,
  boardTitle,
  referenceNode,
  boardNode,
  onLayoutChange,
  onResetLayout,
  onDividerDragEnd,
}) => {
  const { openMenu, registerArea } = useContextMenu();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dividerRef = useRef<HTMLDivElement | null>(null);
  const dividerLongPressRef = useRef<number | null>(null);
  const dividerTouchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const draggingRef = useRef<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);

  const openSplitMenu = React.useCallback(
    (x: number, y: number, source: ContextMenuInputSource) => {
      openMenu({
        areaId: 'split-layout',
        areaTitle: 'Split layout',
        x,
        y,
        source,
        items: [
          {
            type: 'action',
            id: 'split-horiz',
            label: 'Side by side',
            icon: <Columns2 className="h-3.5 w-3.5" />,
            role: 'menuitemradio',
            checked: layout.orientation === 'horizontal',
            onSelect: () => onLayoutChange({ orientation: 'horizontal', collapsedPane: 'none' }),
          },
          {
            type: 'action',
            id: 'split-vert',
            label: 'Top & bottom',
            icon: <Rows2 className="h-3.5 w-3.5" />,
            role: 'menuitemradio',
            checked: layout.orientation === 'vertical',
            onSelect: () => onLayoutChange({ orientation: 'vertical', collapsedPane: 'none' }),
          },
          {
            type: 'action',
            id: 'split-swap',
            label: 'Swap panels',
            icon:
              layout.orientation === 'horizontal' ? (
                <ArrowLeftRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowUpDown className="h-3.5 w-3.5" />
              ),
            onSelect: () => onLayoutChange({ swapped: !layout.swapped }),
          },
          { type: 'separator', id: 'split-sep-1' },
          {
            type: 'action',
            id: 'split-ratio-50',
            label: '50 / 50 split',
            onSelect: () => onLayoutChange({ dividerRatio: 0.5 }),
          },
          {
            type: 'action',
            id: 'split-hide-ref',
            label: layout.collapsedPane === 'reference' ? 'Show Reference panel' : 'Hide Reference panel',
            icon: <PanelLeftClose className="h-3.5 w-3.5" />,
            onSelect: () =>
              onLayoutChange(
                layout.collapsedPane === 'reference'
                  ? { collapsedPane: 'none' }
                  : { collapsedPane: 'reference', activePane: 'board' },
              ),
          },
          {
            type: 'action',
            id: 'split-hide-board',
            label: layout.collapsedPane === 'board' ? 'Show Board panel' : 'Hide Board panel',
            icon: <PanelRightClose className="h-3.5 w-3.5" />,
            onSelect: () =>
              onLayoutChange(
                layout.collapsedPane === 'board'
                  ? { collapsedPane: 'none' }
                  : { collapsedPane: 'board', activePane: 'reference' },
              ),
          },
          { type: 'separator', id: 'split-sep-2' },
          {
            type: 'action',
            id: 'split-reset',
            label: 'Restore default layout',
            icon: <RotateCcw className="h-3.5 w-3.5" />,
            onSelect: onResetLayout,
          },
        ],
      });
    },
    [layout.collapsedPane, layout.orientation, layout.swapped, onLayoutChange, onResetLayout, openMenu],
  );

  useEffect(() => {
    return registerArea('split-layout', (x, y, source) => {
      openSplitMenu(x, y, source);
      return null;
    });
  }, [openSplitMenu, registerArea]);

  useEffect(() => {
    const el = dividerRef.current;
    if (!el) return;
    const onKb = (ev: Event) => {
      const custom = ev as CustomEvent<KeyboardContextMenuDetail>;
      if (custom.detail?.handled) return;
      if (custom.detail) custom.detail.handled = true;
      ev.preventDefault();
      const r = el.getBoundingClientRect();
      openSplitMenu(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2), 'keyboard');
    };
    el.addEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKb);
    return () => el.removeEventListener(KEYBOARD_CONTEXT_MENU_EVENT, onKb);
  }, [openSplitMenu]);

  // Track responsive < 900px breakpoint per Day 8 spec
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 899px)');
    const update = () => setIsNarrowViewport(mq.matches || window.innerWidth < 900);
    update();
    mq.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    return () => {
      mq.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const isSplitMode = layout.viewMode === 'split';
  const showDesktopSplit =
    !isNarrowViewport && isSplitMode && layout.collapsedPane === 'none';

  // Which single panel is visible when not showing both panes simultaneously
  const singleVisiblePane: ActiveSplitPane =
    layout.viewMode === 'reference'
      ? 'reference'
      : layout.viewMode === 'board'
        ? 'board'
        : layout.collapsedPane === 'board'
          ? 'reference'
          : layout.collapsedPane === 'reference'
            ? 'board'
            : layout.activePane;

  const showReferencePane = showDesktopSplit || singleVisiblePane === 'reference';
  const showBoardPane = showDesktopSplit || singleVisiblePane === 'board';

  const firstPane: ActiveSplitPane = layout.swapped ? 'board' : 'reference';
  const referenceOrder = layout.swapped ? 3 : 1;
  const boardOrder = layout.swapped ? 1 : 3;

  const clampedRatio = Math.max(0.2, Math.min(0.8, layout.dividerRatio || 0.48));

  const updateRatioFromClientPos = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (layout.orientation === 'horizontal') {
      if (rect.width <= 40) return;
      const next = (clientX - rect.left) / rect.width;
      onLayoutChange({
        dividerRatio: Math.max(0.2, Math.min(0.8, Math.round(next * 1000) / 1000)),
      });
    } else {
      if (rect.height <= 40) return;
      const next = (clientY - rect.top) / rect.height;
      onLayoutChange({
        dividerRatio: Math.max(0.2, Math.min(0.8, Math.round(next * 1000) / 1000)),
      });
    }
  };

  const clearDividerLongPress = () => {
    if (dividerLongPressRef.current !== null) {
      window.clearTimeout(dividerLongPressRef.current);
      dividerLongPressRef.current = null;
    }
    dividerTouchOriginRef.current = null;
  };

  const handleDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isSecondaryOrBarrelPointerDown(e)) return;
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateRatioFromClientPos(e.clientX, e.clientY);
  };

  const handleDividerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.preventDefault();
    updateRatioFromClientPos(e.clientX, e.clientY);
  };

  const handleDividerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDividerDragEnd?.();
  };

  const referenceStyle: React.CSSProperties = !showReferencePane
    ? {}
    : showDesktopSplit
      ? firstPane === 'reference'
        ? {
            order: referenceOrder,
            flexBasis: `calc(${(clampedRatio * 100).toFixed(2)}% - 4px)`,
            flexGrow: 0,
            flexShrink: 0,
          }
        : {
            order: referenceOrder,
            flex: '1 1 0%',
          }
      : {
          order: 1,
          flex: '1 1 0%',
        };

  const boardStyle: React.CSSProperties = !showBoardPane
    ? {}
    : showDesktopSplit
      ? firstPane === 'board'
        ? {
            order: boardOrder,
            flexBasis: `calc(${(clampedRatio * 100).toFixed(2)}% - 4px)`,
            flexGrow: 0,
            flexShrink: 0,
          }
        : {
            order: boardOrder,
            flex: '1 1 0%',
          }
      : {
          order: 1,
          flex: '1 1 0%',
        };

  const firstPct = Math.round(clampedRatio * 100);
  const secondPct = 100 - firstPct;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--ink-desk)]">
      {/* Split Layout Controls & Narrow (<900px) Reference / Board Switch */}
      {(isSplitMode || (isNarrowViewport && layout.viewMode !== 'board')) && (
        <div className="flex shrink-0 flex-nowrap items-center justify-between gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 text-xs">
          {isNarrowViewport ? (
            <div className="flex w-full items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Switch active workspace panel"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={singleVisiblePane === 'reference'}
                  onClick={() =>
                    onLayoutChange({
                      viewMode: 'split',
                      activePane: 'reference',
                      collapsedPane: 'none',
                    })
                  }
                  className={`ink-touch-row inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-semibold whitespace-nowrap transition-colors ${
                    singleVisiblePane === 'reference'
                      ? 'bg-[var(--ink-accent)] text-white shadow-xs'
                      : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Reference</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={singleVisiblePane === 'board'}
                  onClick={() =>
                    onLayoutChange({
                      viewMode: 'split',
                      activePane: 'board',
                      collapsedPane: 'none',
                    })
                  }
                  className={`ink-touch-row inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-semibold whitespace-nowrap transition-colors ${
                    singleVisiblePane === 'board'
                      ? 'bg-[var(--ink-accent)] text-white shadow-xs'
                      : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>Board</span>
                </button>
              </div>
              <span className="hidden sm:inline truncate text-[11px] text-[var(--ink-text-muted)]">
                Single panel (&lt;900 px)
              </span>
            </div>
          ) : (() => {
            const splitItems: OverflowBarItem[] = [
              {
                id: 'orientation',
                label: 'Orientation',
                priority: 4,
                canOverflow: false,
                render: () => (
                  <div
                    role="group"
                    aria-label="Split orientation"
                    className="inline-flex shrink-0 flex-nowrap items-center gap-0.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onLayoutChange({ orientation: 'horizontal', collapsedPane: 'none' })
                      }
                      aria-pressed={layout.orientation === 'horizontal'}
                      title="Side by side layout"
                      className={`ink-bar-btn rounded px-2 py-1 font-medium ${
                        layout.orientation === 'horizontal'
                          ? 'bg-[var(--ink-surface)] text-[var(--ink-accent)] shadow-xs'
                          : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                      }`}
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      <span>Side by side</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onLayoutChange({ orientation: 'vertical', collapsedPane: 'none' })
                      }
                      aria-pressed={layout.orientation === 'vertical'}
                      title="Top and bottom stacked layout"
                      className={`ink-bar-btn rounded px-2 py-1 font-medium ${
                        layout.orientation === 'vertical'
                          ? 'bg-[var(--ink-surface)] text-[var(--ink-accent)] shadow-xs'
                          : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                      }`}
                    >
                      <Rows2 className="h-3.5 w-3.5" />
                      <span>Top &amp; bottom</span>
                    </button>
                  </div>
                ),
              },
              {
                id: 'swap',
                label: 'Swap',
                priority: 3,
                hasLabel: true,
                render: ({ compact: isCompactItem }) => (
                  <button
                    type="button"
                    onClick={() => onLayoutChange({ swapped: !layout.swapped })}
                    title="Swap Reference and Board panels"
                    aria-label="Swap Reference and Board panels"
                    className="ink-bar-btn rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium hover:border-[var(--ink-accent)]"
                  >
                    {layout.orientation === 'horizontal' ? (
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    )}
                    {!isCompactItem && <span>Swap</span>}
                  </button>
                ),
              },
              {
                id: 'collapse',
                label: 'Panels',
                priority: 2,
                hasLabel: true,
                dividerBefore: true,
                render: ({ compact: isCompactItem }) =>
                  layout.collapsedPane === 'none' ? (
                    <div className="flex shrink-0 flex-nowrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onLayoutChange({
                            collapsedPane: 'reference',
                            activePane: 'board',
                          })
                        }
                        title="Collapse Reference panel"
                        aria-label="Hide reference panel"
                        className="ink-bar-btn rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium hover:border-[var(--ink-accent)]"
                      >
                        <PanelLeftClose className="h-3.5 w-3.5" />
                        {!isCompactItem && <span>Hide reference</span>}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onLayoutChange({
                            collapsedPane: 'board',
                            activePane: 'reference',
                          })
                        }
                        title="Collapse Writing board panel"
                        aria-label="Hide writing board panel"
                        className="ink-bar-btn rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium hover:border-[var(--ink-accent)]"
                      >
                        <PanelRightClose className="h-3.5 w-3.5" />
                        {!isCompactItem && <span>Hide board</span>}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onLayoutChange({ collapsedPane: 'none' })}
                      className="ink-bar-btn rounded-md border border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 px-2.5 py-1 font-semibold text-[var(--ink-accent)]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>
                        Show {layout.collapsedPane === 'reference' ? 'Reference' : 'Board'}
                      </span>
                    </button>
                  ),
              },
              {
                id: 'reset',
                label: 'Restore default',
                priority: 1,
                hasLabel: true,
                render: ({ compact: isCompactItem }) => (
                  <button
                    type="button"
                    onClick={onResetLayout}
                    title="Restore default 50/50 side-by-side layout"
                    aria-label="Restore default layout"
                    className="ink-bar-btn rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium hover:border-[var(--ink-accent)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {!isCompactItem && <span>Restore default</span>}
                  </button>
                ),
              },
            ];

            return (
              <OverflowBar
                barId="split-layout-bar"
                ariaLabel="Split layout controls"
                items={splitItems}
                measureKey={`${layout.orientation}|${layout.collapsedPane}|${layout.swapped}|${layout.activePane}|${firstPct}`}
                gapPx={6}
                moreButtonClassName="ink-bar-btn rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium hover:border-[var(--ink-accent)]"
                rightCluster={
                  <div className="flex flex-none flex-nowrap items-center gap-2 whitespace-nowrap pl-2 text-[11px] text-[var(--ink-text-muted)] tabular-nums">
                    {showDesktopSplit && (
                      <span className="hidden lg:inline">
                        {firstPane === 'reference' ? 'Ref' : 'Board'} {firstPct}% ·{' '}
                        {firstPane === 'reference' ? 'Board' : 'Ref'} {secondPct}%
                      </span>
                    )}
                    <span className="font-medium text-[var(--ink-text)]">
                      Active: {layout.activePane === 'reference' ? 'Ref' : 'Board'}
                    </span>
                  </div>
                }
              />
            );
          })()}
        </div>
      )}

      {/* Split / Single Container (Stable panel mounts preserve scroll, zoom & undo) */}
      <div
        ref={containerRef}
        className={`relative isolate flex min-h-0 flex-1 overflow-hidden ${
          showDesktopSplit
            ? layout.orientation === 'horizontal'
              ? 'flex-row p-1.5 gap-0'
              : 'flex-col p-1.5 gap-0'
            : 'flex-col'
        } ${isDragging ? 'select-none' : ''}`}
      >
        {/* Reference Pane Slot */}
        <div
          key="split-reference-slot"
          style={referenceStyle}
          onPointerDownCapture={() => {
            if (layout.activePane !== 'reference') {
              onLayoutChange({ activePane: 'reference' });
            }
          }}
          onFocusCapture={() => {
            if (layout.activePane !== 'reference') {
              onLayoutChange({ activePane: 'reference' });
            }
          }}
          aria-hidden={!showReferencePane}
          inert={!showReferencePane ? true : undefined}
          className={
            !showReferencePane
              ? 'pointer-events-none absolute inset-0 -z-10 flex min-h-0 min-w-0 flex-col overflow-hidden opacity-0'
              : `relative isolate flex min-h-0 min-w-0 flex-col overflow-hidden ${
                  showDesktopSplit
                    ? layout.activePane === 'reference'
                      ? 'rounded-lg border-2 border-[var(--ink-accent)] shadow-sm'
                      : 'rounded-lg border border-[var(--ink-border)]'
                    : ''
                }`
          }
        >
          {showDesktopSplit && (
            <div
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openSplitMenu(e.clientX, e.clientY, 'mouse');
              }}
              className={`flex h-6 shrink-0 items-center justify-between border-b px-2.5 text-[11px] ${
                layout.activePane === 'reference'
                  ? 'border-[var(--ink-accent)]/30 bg-[var(--ink-accent)]/10 font-semibold text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
              }`}
            >
              <span className="truncate">
                Reference{referenceTitle ? ` · ${referenceTitle}` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  onLayoutChange({ collapsedPane: 'reference', activePane: 'board' })
                }
                title="Collapse Reference panel"
                aria-label="Collapse Reference panel"
                className="rounded p-0.5 hover:bg-black/10"
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </div>
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {referenceNode}
          </div>
        </div>

        {/* Draggable Divider (Desktop Split Only) */}
        {showDesktopSplit && (
          <div
            ref={dividerRef}
            role="separator"
            aria-orientation={layout.orientation === 'horizontal' ? 'vertical' : 'horizontal'}
            aria-label="Resize split panels"
            aria-valuemin={20}
            aria-valuemax={80}
            aria-valuenow={firstPct}
            tabIndex={0}
            onPointerDown={handleDividerPointerDown}
            onPointerMove={(e) => {
              if (dividerTouchOriginRef.current && Math.hypot(e.clientX - dividerTouchOriginRef.current.x, e.clientY - dividerTouchOriginRef.current.y) > 8) {
                clearDividerLongPress();
              }
              handleDividerPointerMove(e);
            }}
            onPointerUp={(e) => {
              clearDividerLongPress();
              handleDividerPointerUp(e);
            }}
            onPointerCancel={(e) => {
              clearDividerLongPress();
              handleDividerPointerUp(e);
            }}
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (!t) return;
              clearDividerLongPress();
              dividerTouchOriginRef.current = { x: t.clientX, y: t.clientY };
              dividerLongPressRef.current = window.setTimeout(() => {
                draggingRef.current = false;
                setIsDragging(false);
                openSplitMenu(t.clientX, t.clientY, 'touch');
                clearDividerLongPress();
              }, 500);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openSplitMenu(e.clientX, e.clientY, 'mouse');
            }}
            onDoubleClick={() => onLayoutChange({ dividerRatio: 0.5 })}
            onKeyDown={(e) => {
              const step = 0.04;
              if (
                (layout.orientation === 'horizontal' && e.key === 'ArrowLeft') ||
                (layout.orientation === 'vertical' && e.key === 'ArrowUp')
              ) {
                e.preventDefault();
                onLayoutChange({ dividerRatio: Math.max(0.2, clampedRatio - step) });
                onDividerDragEnd?.();
              } else if (
                (layout.orientation === 'horizontal' && e.key === 'ArrowRight') ||
                (layout.orientation === 'vertical' && e.key === 'ArrowDown')
              ) {
                e.preventDefault();
                onLayoutChange({ dividerRatio: Math.min(0.8, clampedRatio + step) });
                onDividerDragEnd?.();
              }
            }}
            style={{ order: 2, touchAction: 'none' }}
            title="Drag to resize · Right-click for layout menu · Double-click for 50/50"
            className={`group flex shrink-0 items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] ${
              layout.orientation === 'horizontal'
                ? 'w-2 cursor-col-resize'
                : 'h-2 cursor-row-resize'
            }`}
          >
            <div
              className={`flex items-center justify-center rounded-full transition-colors ${
                isDragging
                  ? 'bg-[var(--ink-accent)] text-white'
                  : 'bg-[var(--ink-border)] text-[var(--ink-text-muted)] group-hover:bg-[var(--ink-accent)] group-hover:text-white'
              } ${layout.orientation === 'horizontal' ? 'h-12 w-1.5' : 'h-1.5 w-12'}`}
            >
              {layout.orientation === 'horizontal' ? (
                <GripVertical className="h-3 w-3" />
              ) : (
                <GripHorizontal className="h-3 w-3" />
              )}
            </div>
          </div>
        )}

        {/* Writing Board Pane Slot */}
        <div
          key="split-board-slot"
          style={boardStyle}
          onPointerDownCapture={() => {
            if (layout.activePane !== 'board') {
              onLayoutChange({ activePane: 'board' });
            }
          }}
          onFocusCapture={() => {
            if (layout.activePane !== 'board') {
              onLayoutChange({ activePane: 'board' });
            }
          }}
          aria-hidden={!showBoardPane}
          inert={!showBoardPane ? true : undefined}
          className={
            !showBoardPane
              ? 'pointer-events-none absolute inset-0 -z-10 flex min-h-0 min-w-0 flex-col overflow-hidden opacity-0'
              : `relative isolate flex min-h-0 min-w-0 flex-col overflow-hidden ${
                  showDesktopSplit
                    ? layout.activePane === 'board'
                      ? 'rounded-lg border-2 border-[var(--ink-accent)] shadow-sm'
                      : 'rounded-lg border border-[var(--ink-border)]'
                    : ''
                }`
          }
        >
          {showDesktopSplit && (
            <div
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openSplitMenu(e.clientX, e.clientY, 'mouse');
              }}
              className={`flex h-6 shrink-0 items-center justify-between border-b px-2.5 text-[11px] ${
                layout.activePane === 'board'
                  ? 'border-[var(--ink-accent)]/30 bg-[var(--ink-accent)]/10 font-semibold text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text-muted)]'
              }`}
            >
              <span className="truncate">
                Writing board{boardTitle ? ` · ${boardTitle}` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  onLayoutChange({ collapsedPane: 'board', activePane: 'reference' })
                }
                title="Collapse Writing board panel"
                aria-label="Collapse Writing board panel"
                className="rounded p-0.5 hover:bg-black/10"
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </div>
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {boardNode}
          </div>
        </div>
      </div>
    </div>
  );
};
