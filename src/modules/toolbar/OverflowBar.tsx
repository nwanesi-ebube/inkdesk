import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface OverflowBarItem {
  id: string;
  label: string;
  /** Lower number compacts labels and moves into More FIRST. */
  priority: number;
  /** If false, item never moves into More (stays visible on bar). Default true. */
  canOverflow?: boolean;
  /** If true, item attempts compact (icon-only) mode before overflowing into More. */
  hasLabel?: boolean;
  /** Render a thin vertical divider before this item when not the first visible item. */
  dividerBefore?: boolean;
  /** Normal bar render. `compact` means hide optional text label. `inMenu` means rendered inside More. */
  render: (ctx: { compact: boolean; inMenu: boolean }) => React.ReactNode;
  /** Optional custom render when inside the More dropdown. */
  renderMenu?: (close: () => void) => React.ReactNode;
  /** Optional aria role/label group wrapper. */
  groupRole?: string;
  groupLabel?: string;
  dataTbGroup?: string;
}

export interface OverflowBarProps {
  /** Unique identifier used by Settings > Developer > Layout check. */
  barId: string;
  ariaLabel: string;
  role?: string;
  className?: string;
  leftClassName?: string;
  rightClassName?: string;
  items: OverflowBarItem[];
  /** Controls placed on the right edge (flex: none). Never measured as overflow and never clipped. */
  rightCluster?: React.ReactNode;
  /** Rendered inside the right cluster immediately before custom rightCluster controls. */
  moreButtonClassName?: string;
  moreLabel?: string;
  /** Extra label shown beside More button. */
  showMoreLabel?: boolean;
  /** Minimum spare px before an item returns from More or regains its label (prevents flicker). */
  hysteresisPx?: number;
  /** Bump whenever theme, density, font size, active tool, pen gallery, colours, or Ink chip text change. */
  measureKey?: string | number;
  /** Optional force-compact flag (e.g. Ribbon Compact mode). */
  forceCompactLabels?: boolean;
  /** Gap between left-area items in px (must match gap class). */
  gapPx?: number;
  /** Divider width + horizontal margins in px. */
  dividerWidthPx?: number;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  /** Custom wrapper around More dropdown contents. */
  renderMoreContent?: (overflowItems: OverflowBarItem[], close: () => void) => React.ReactNode;
}

const DEFAULT_MORE_RESERVE_PX = 76;
const SAFETY_BUFFER_PX = 6;

interface LayoutState {
  hiddenIds: string[];
  compactIds: string[];
}

function sameList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Shared single-row overflow toolbar used across Inkdesk (Draw ribbon, Top bar, Split bar, Reference bar).
 *
 * Guarantees:
 * - Left area is `flex: 1 1 0; min-width: 0` with measured whole-group compaction & overflow.
 * - Right cluster (`More` + caller rightCluster) is `flex: none` and always fully visible.
 * - Re-measures on container resize, window/visualViewport resize, `document.fonts.ready`, and `measureKey` changes.
 * - Uses 24 px hysteresis so items never flicker between the bar and More.
 * - Never wraps onto a second row and never scrolls the page sideways.
 */
export const OverflowBar: React.FC<OverflowBarProps> = ({
  barId,
  ariaLabel,
  role = 'toolbar',
  className = '',
  leftClassName = '',
  rightClassName = '',
  items,
  rightCluster,
  moreButtonClassName,
  moreLabel = 'More',
  showMoreLabel = true,
  hysteresisPx = 24,
  measureKey,
  forceCompactLabels = false,
  gapPx = 4,
  dividerWidthPx = 9,
  onKeyDown,
  renderMoreContent,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const morePanelRef = useRef<HTMLDivElement | null>(null);
  const fullMeasureRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const compactMeasureRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const rafRef = useRef<number | null>(null);

  const [moreOpen, setMoreOpen] = useState(false);
  const [layout, setLayout] = useState<LayoutState>({ hiddenIds: [], compactIds: [] });
  const prevLayoutRef = useRef<LayoutState>(layout);
  prevLayoutRef.current = layout;

  const priorityOrder = useMemo(
    () =>
      [...items]
        .map((item, idx) => ({ item, idx }))
        .sort((a, b) => a.item.priority - b.item.priority || a.idx - b.idx)
        .map((entry) => entry.item),
    [items],
  );

  const calcTotalWidth = useCallback(
    (
      hiddenSet: Set<string>,
      compactSet: Set<string>,
      fullWidths: Map<string, number>,
      compactWidths: Map<string, number>,
    ): number => {
      let total = 0;
      let visibleCount = 0;
      for (const item of items) {
        if (hiddenSet.has(item.id)) continue;
        if (visibleCount > 0) {
          total += gapPx;
          if (item.dividerBefore) {
            total += dividerWidthPx + gapPx;
          }
        }
        const useCompact = forceCompactLabels || compactSet.has(item.id);
        const w = useCompact
          ? compactWidths.get(item.id) ?? fullWidths.get(item.id) ?? 0
          : fullWidths.get(item.id) ?? 0;
        total += w;
        visibleCount += 1;
      }
      return total;
    },
    [items, gapPx, dividerWidthPx, forceCompactLabels],
  );

  const computeLayout = useCallback(() => {
    const leftEl = leftRef.current;
    if (!leftEl) return;
    const rawAvailable = leftEl.clientWidth;
    if (rawAvailable <= 0) return;

    const fullWidths = new Map<string, number>();
    const compactWidths = new Map<string, number>();
    for (const item of items) {
      const fullNode = fullMeasureRefs.current.get(item.id);
      if (fullNode) fullWidths.set(item.id, Math.ceil(fullNode.getBoundingClientRect().width));
      const compactNode = compactMeasureRefs.current.get(item.id);
      if (compactNode) {
        compactWidths.set(item.id, Math.ceil(compactNode.getBoundingClientRect().width));
      }
    }

    const prevHidden = new Set(prevLayoutRef.current.hiddenIds.filter((id) => items.some((i) => i.id === id)));
    const prevCompact = new Set(prevLayoutRef.current.compactIds.filter((id) => items.some((i) => i.id === id)));
    const moreReserve = moreBtnRef.current
      ? Math.ceil(moreBtnRef.current.getBoundingClientRect().width) + gapPx
      : DEFAULT_MORE_RESERVE_PX;

    const availableFor = (hiddenSet: Set<string>) =>
      Math.max(0, rawAvailable - SAFETY_BUFFER_PX - (hiddenSet.size > 0 ? moreReserve : 0));

    // Start from no overflow if everything fits cleanly (with hysteresis for restoring items)
    const hiddenSet = new Set<string>();
    const compactSet = new Set<string>();

    // Phase 0: Check whether full unconstrained layout fits comfortably (with hysteresis if previously compacted/hidden)
    const wasRestricted = prevHidden.size > 0 || prevCompact.size > 0;
    const fullNeeded = calcTotalWidth(hiddenSet, compactSet, fullWidths, compactWidths);
    const fullThreshold = rawAvailable - SAFETY_BUFFER_PX - (wasRestricted ? hysteresisPx : 0);
    if (fullNeeded <= fullThreshold) {
      if (!sameList([], prevLayoutRef.current.hiddenIds) || !sameList([], prevLayoutRef.current.compactIds)) {
        setLayout({ hiddenIds: [], compactIds: [] });
      }
      return;
    }

    // Carry forward prior compacted/hidden sets first so hysteresis prevents flickering
    const compactCandidates = priorityOrder.filter((i) => i.hasLabel && !forceCompactLabels);
    const overflowCandidates = priorityOrder.filter((i) => i.canOverflow !== false);

    // Phase 1: compact labels from lowest priority upwards
    for (const item of compactCandidates) {
      if (calcTotalWidth(hiddenSet, compactSet, fullWidths, compactWidths) <= availableFor(hiddenSet)) {
        break;
      }
      compactSet.add(item.id);
    }

    // Apply hysteresis: keep previously compacted items compacted unless we have >= hysteresisPx spare
    for (const item of compactCandidates) {
      if (prevCompact.has(item.id) && !compactSet.has(item.id)) {
        const extra =
          (fullWidths.get(item.id) ?? 0) -
          (compactWidths.get(item.id) ?? fullWidths.get(item.id) ?? 0);
        const needed = calcTotalWidth(hiddenSet, compactSet, fullWidths, compactWidths);
        if (needed + hysteresisPx > availableFor(hiddenSet) && extra > 0) {
          compactSet.add(item.id);
        }
      }
    }

    // Phase 2: move whole groups into More from lowest priority upwards
    for (const item of overflowCandidates) {
      if (calcTotalWidth(hiddenSet, compactSet, fullWidths, compactWidths) <= availableFor(hiddenSet)) {
        break;
      }
      hiddenSet.add(item.id);
    }

    // Apply hysteresis: keep previously hidden items hidden unless restoring them still leaves >= hysteresisPx
    if (hiddenSet.size > 0) {
      for (const item of [...overflowCandidates].reverse()) {
        if (prevHidden.has(item.id) && !hiddenSet.has(item.id)) {
          const testHidden = new Set(hiddenSet);
          testHidden.delete(item.id);
          const neededWithout = calcTotalWidth(hiddenSet, compactSet, fullWidths, compactWidths);
          if (neededWithout + hysteresisPx > availableFor(testHidden)) {
            hiddenSet.add(item.id);
          }
        }
      }
    }

    const nextHidden = items.filter((i) => hiddenSet.has(i.id)).map((i) => i.id);
    const nextCompact = items.filter((i) => compactSet.has(i.id) && !hiddenSet.has(i.id)).map((i) => i.id);
    if (
      !sameList(nextHidden, prevLayoutRef.current.hiddenIds) ||
      !sameList(nextCompact, prevLayoutRef.current.compactIds)
    ) {
      setLayout({ hiddenIds: nextHidden, compactIds: nextCompact });
    }
  }, [items, priorityOrder, calcTotalWidth, forceCompactLabels, gapPx, hysteresisPx]);

  const scheduleMeasure = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      computeLayout();
    });
  }, [computeLayout]);

  useLayoutEffect(() => {
    computeLayout();
  }, [computeLayout, measureKey]);

  useEffect(() => {
    const observers: ResizeObserver[] = [];
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => scheduleMeasure());
      if (rootRef.current) ro.observe(rootRef.current);
      if (leftRef.current) ro.observe(leftRef.current);
      if (rightRef.current) ro.observe(rightRef.current);
      observers.push(ro);
    }

    const onResize = () => scheduleMeasure();
    window.addEventListener('resize', onResize);
    const vv = window.visualViewport;
    if (vv) vv.addEventListener('resize', onResize);

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) scheduleMeasure();
      });
    }

    return () => {
      cancelled = true;
      for (const ro of observers) ro.disconnect();
      window.removeEventListener('resize', onResize);
      if (vv) vv.removeEventListener('resize', onResize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [scheduleMeasure]);

  const overflowItems = useMemo(
    () => items.filter((i) => layout.hiddenIds.includes(i.id)),
    [items, layout.hiddenIds],
  );
  const visibleItems = useMemo(
    () => items.filter((i) => !layout.hiddenIds.includes(i.id)),
    [items, layout.hiddenIds],
  );
  const compactSet = useMemo(() => new Set(layout.compactIds), [layout.compactIds]);

  useEffect(() => {
    if (overflowItems.length === 0 && moreOpen) {
      setMoreOpen(false);
    }
  }, [overflowItems.length, moreOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (morePanelRef.current?.contains(target) || moreBtnRef.current?.contains(target)) {
        return;
      }
      setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMoreOpen(false);
        moreBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [moreOpen]);

  const closeMore = useCallback(() => {
    setMoreOpen(false);
    moreBtnRef.current?.focus();
  }, []);

  return (
    <div
      ref={rootRef}
      role={role}
      aria-label={ariaLabel}
      data-layout-bar={barId}
      onKeyDown={onKeyDown}
      className={`relative flex w-full min-w-0 flex-nowrap items-center gap-1.5 overflow-visible ${className}`}
    >
      {/* Hidden off-flow natural-width measurement rack */}
      <div
        aria-hidden="true"
        data-ob-measure="true"
        className="pointer-events-none invisible fixed -top-[9999px] -left-[9999px] flex w-max flex-nowrap items-center"
      >
        {items.map((item) => (
          <React.Fragment key={`m-${item.id}`}>
            <div
              ref={(el) => {
                if (el) fullMeasureRefs.current.set(item.id, el);
                else fullMeasureRefs.current.delete(item.id);
              }}
              className="flex shrink-0 flex-nowrap items-center"
            >
              {item.render({ compact: false, inMenu: false })}
            </div>
            {item.hasLabel && (
              <div
                ref={(el) => {
                  if (el) compactMeasureRefs.current.set(item.id, el);
                  else compactMeasureRefs.current.delete(item.id);
                }}
                className="flex shrink-0 flex-nowrap items-center"
              >
                {item.render({ compact: true, inMenu: false })}
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Left measured area: flex 1 1 0; min-width: 0; overflow-visible so flyouts aren't clipped vertically */}
      <div
        ref={leftRef}
        className={`flex min-w-0 flex-1 flex-nowrap items-center overflow-visible ${leftClassName}`}
        style={{ gap: `${gapPx}px` }}
      >
        {visibleItems.map((item, idx) => (
          <React.Fragment key={item.id}>
            {idx > 0 && item.dividerBefore && (
              <div
                className="mx-0.5 h-5 w-px shrink-0 bg-[var(--ink-border)]"
                aria-hidden="true"
              />
            )}
            <div
              role={item.groupRole}
              aria-label={item.groupLabel}
              data-tb-group={item.dataTbGroup}
              className="flex shrink-0 flex-nowrap items-center"
            >
              {item.render({
                compact: forceCompactLabels || compactSet.has(item.id),
                inMenu: false,
              })}
            </div>
          </React.Fragment>
        ))}
      </div>

      {/* Right cluster: flex none — always fully visible, never measured as overflow, never clipped */}
      {(overflowItems.length > 0 || rightCluster) && (
        <div
          ref={rightRef}
          className={`relative z-20 flex flex-none flex-nowrap items-center gap-1 ${rightClassName}`}
        >
          {overflowItems.length > 0 && (
            <div className="relative flex-none">
              <button
                ref={moreBtnRef}
                type="button"
                onClick={() => setMoreOpen((o) => !o)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-label={`${moreLabel} (${overflowItems.length} hidden)`}
                title={`${moreLabel} (${overflowItems.length})`}
                className={
                  moreButtonClassName ||
                  'ink-bar-btn rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
                }
              >
                <MoreHorizontal className="h-4 w-4 shrink-0" />
                {showMoreLabel && <span>{moreLabel}</span>}
              </button>

              {moreOpen && (
                <div
                  ref={morePanelRef}
                  role="menu"
                  data-ob-menu="true"
                  aria-label={`${ariaLabel} — ${moreLabel}`}
                  className="absolute top-full right-0 z-50 mt-1.5 max-h-[75vh] w-max min-w-[220px] max-w-[calc(100vw-16px)] space-y-2 overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2 text-xs text-[var(--ink-text)] shadow-2xl"
                >
                  {renderMoreContent
                    ? renderMoreContent(overflowItems, closeMore)
                    : overflowItems.map((item, idx) => (
                        <div
                          key={item.id}
                          className={
                            idx > 0 ? 'border-t border-[var(--ink-border)]/70 pt-2' : ''
                          }
                        >
                          <div className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-text-muted)]">
                            {item.label}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {item.renderMenu
                              ? item.renderMenu(closeMore)
                              : item.render({ compact: false, inMenu: true })}
                          </div>
                        </div>
                      ))}
                </div>
              )}
            </div>
          )}
          {rightCluster}
        </div>
      )}
    </div>
  );
};
