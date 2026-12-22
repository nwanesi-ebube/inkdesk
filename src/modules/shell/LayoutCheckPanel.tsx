import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, RefreshCw } from 'lucide-react';
import { copyTextToClipboard } from '../text/textHelpers';

type IssueKind = 'overlap' | 'clipped-bar' | 'clipped-window' | 'icon-text-overlap' | 'wrap';

interface LayoutIssue {
  kind: IssueKind;
  message: string;
}

interface BarReport {
  id: string;
  tag: string;
  width: number;
  height: number;
  controlCount: number;
  issues: LayoutIssue[];
}

interface LayoutCheckReport {
  timestamp: string;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  scrollWidth: number;
  horizontalScroll: boolean;
  fontsStatus: string;
  theme: string;
  bars: BarReport[];
  totalIssues: number;
}

function isVisiblyRendered(el: Element): boolean {
  if (!(el instanceof HTMLElement) && !(el instanceof SVGElement)) return false;
  if (el.closest('[data-ob-measure="true"]')) return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0.5 && rect.height > 0.5;
}

function describeControl(el: Element): string {
  const aria = el.getAttribute('aria-label')?.trim();
  const title = el.getAttribute('title')?.trim();
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  const label = aria || text || title || el.tagName.toLowerCase();
  return label.length > 36 ? `${label.slice(0, 35)}…` : label;
}

function intersectPx(a: DOMRect, b: DOMRect): { x: number; y: number } {
  const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return { x, y };
}

function isFloatingOverlay(el: HTMLElement, bar: HTMLElement): boolean {
  let node: HTMLElement | null = el;
  while (node && node !== bar) {
    const role = node.getAttribute('role');
    if (role === 'menu' || role === 'dialog' || node.hasAttribute('data-ob-menu')) return true;
    const pos = window.getComputedStyle(node).position;
    if (pos === 'fixed' || pos === 'absolute') return true;
    node = node.parentElement;
  }
  return false;
}

function checkButtonIconTextOverlap(btn: HTMLElement): LayoutIssue | null {
  const svgs = Array.from(btn.querySelectorAll('svg')).filter((svg) => isVisiblyRendered(svg));
  if (svgs.length === 0) return null;

  const walker = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT);
  const textRects: DOMRect[] = [];
  let node: Node | null = walker.nextNode();
  while (node) {
    if (node.textContent && node.textContent.trim().length > 0 && node.parentElement) {
      if (!node.parentElement.closest('svg') && isVisiblyRendered(node.parentElement)) {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of Array.from(range.getClientRects())) {
          if (r.width > 1 && r.height > 1) textRects.push(r);
        }
      }
    }
    node = walker.nextNode();
  }
  if (textRects.length === 0) return null;

  for (const svg of svgs) {
    const sr = svg.getBoundingClientRect();
    for (const tr of textRects) {
      const inter = intersectPx(sr, tr);
      if (inter.x > 1.5 && inter.y > 1.5) {
        return {
          kind: 'icon-text-overlap',
          message: `Icon overlaps text inside "${describeControl(btn)}" (${Math.round(inter.x)}×${Math.round(inter.y)} px)`,
        };
      }
    }
  }
  return null;
}

function runLayoutCheck(): LayoutCheckReport {
  const seen = new Set<HTMLElement>();
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('[data-layout-bar], header, [role="toolbar"]'),
  );

  const barElements = candidates.filter((el) => {
    if (seen.has(el)) return false;
    if (el.closest('[role="dialog"]')) return false;
    if (el.closest('[data-ob-measure="true"]')) return false;
    if (!isVisiblyRendered(el)) return false;
    seen.add(el);
    return true;
  });

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scrollWidth = document.documentElement.scrollWidth;
  const horizontalScroll = scrollWidth > vw + 1;

  const bars: BarReport[] = barElements.map((bar, idx) => {
    const barRect = bar.getBoundingClientRect();
    const id =
      bar.getAttribute('data-layout-bar') ||
      bar.getAttribute('aria-label') ||
      (bar.tagName.toLowerCase() === 'header' ? 'header' : `toolbar-${idx + 1}`);

    const rawControls = Array.from(
      bar.querySelectorAll<HTMLElement>(
        'button, a[href], select, input:not([type="hidden"]), [role="button"], [role="tab"]',
      ),
    ).filter((el) => {
      if (!isVisiblyRendered(el)) return false;
      if (isFloatingOverlay(el, bar)) return false;
      const innerBar = el.closest('[data-layout-bar]');
      if (innerBar && innerBar !== bar && bar.contains(innerBar)) return false;
      return true;
    });

    const controls = rawControls.filter(
      (el) => !rawControls.some((other) => other !== el && other.contains(el)),
    );

    const issues: LayoutIssue[] = [];
    const rects = controls.map((el) => ({ el, rect: el.getBoundingClientRect() }));

    for (const { el, rect } of rects) {
      const name = describeControl(el);
      if (rect.right > vw + 1 || rect.left < -1) {
        issues.push({
          kind: 'clipped-window',
          message: `"${name}" extends outside the window edge (left ${Math.round(rect.left)} px, right ${Math.round(rect.right)} px vs ${vw} px)`,
        });
      } else if (rect.right > barRect.right + 1.5 || rect.left < barRect.left - 1.5) {
        issues.push({
          kind: 'clipped-bar',
          message: `"${name}" extends past bar boundary (left ${Math.round(rect.left - barRect.left)} px, right ${Math.round(rect.right - barRect.right)} px)`,
        });
      }
    }

    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const inter = intersectPx(a.rect, b.rect);
        if (inter.x > 1.5 && inter.y > 1.5) {
          issues.push({
            kind: 'overlap',
            message: `"${describeControl(a.el)}" overlaps "${describeControl(b.el)}" (${Math.round(inter.x)}×${Math.round(inter.y)} px)`,
          });
        }
      }
    }

    for (const { el } of rects) {
      if (el.tagName.toLowerCase() === 'button' || el.getAttribute('role') === 'button') {
        const btnIssue = checkButtonIconTextOverlap(el);
        if (btnIssue) issues.push(btnIssue);
      }
    }

    if (rects.length >= 2) {
      const centers = rects.map((r) => (r.rect.top + r.rect.bottom) / 2);
      const minC = Math.min(...centers);
      const maxC = Math.max(...centers);
      if (maxC - minC > 10) {
        issues.push({
          kind: 'wrap',
          message: `Controls span multiple rows (vertical center spread ${Math.round(maxC - minC)} px)`,
        });
      }
    }

    return {
      id,
      tag: bar.tagName.toLowerCase(),
      width: Math.round(barRect.width),
      height: Math.round(barRect.height),
      controlCount: controls.length,
      issues,
    };
  });

  const barIssueCount = bars.reduce((sum, b) => sum + b.issues.length, 0);
  const totalIssues = barIssueCount + (horizontalScroll ? 1 : 0);

  return {
    timestamp: new Date().toLocaleTimeString(),
    viewportWidth: vw,
    viewportHeight: vh,
    devicePixelRatio: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    scrollWidth,
    horizontalScroll,
    fontsStatus: document.fonts ? document.fonts.status : 'unknown',
    theme: document.documentElement.dataset.theme || 'default',
    bars,
    totalIssues,
  };
}

function formatReportText(report: LayoutCheckReport): string {
  const lines: string[] = [
    'Inkdesk Layout Check Report',
    `Time: ${report.timestamp}`,
    `Viewport: ${report.viewportWidth}×${report.viewportHeight} px (DPR ${report.devicePixelRatio})`,
    `Horizontal page scroll: ${report.horizontalScroll ? `YES (scrollWidth ${report.scrollWidth} px > ${report.viewportWidth} px)` : 'No'}`,
    `Fonts: ${report.fontsStatus} | Theme: ${report.theme}`,
    `Bars inspected: ${report.bars.length} | Total issues: ${report.totalIssues}`,
    '',
  ];
  for (const bar of report.bars) {
    lines.push(
      `[${bar.issues.length === 0 ? 'OK' : `${bar.issues.length} ISSUE(S)`}] ${bar.id} (${bar.tag}, ${bar.width}×${bar.height} px, ${bar.controlCount} controls)`,
    );
    for (const issue of bar.issues) {
      lines.push(`  - [${issue.kind}] ${issue.message}`);
    }
  }
  return lines.join('\n');
}

export const LayoutCheckPanel: React.FC = () => {
  const [report, setReport] = useState<LayoutCheckReport | null>(null);
  const [copied, setCopied] = useState(false);

  const recheck = useCallback(() => {
    window.requestAnimationFrame(() => {
      setReport(runLayoutCheck());
    });
  }, []);

  useEffect(() => {
    recheck();
  }, [recheck]);

  const handleCopy = async () => {
    if (!report) return;
    const ok = await copyTextToClipboard(formatReportText(report));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3">
        <div>
          <div className="font-semibold text-[var(--ink-text)]">Layout check</div>
          <p className="text-[11px] text-[var(--ink-text-muted)]">
            Scans visible bars for overlapping controls, edge clipping, icon/text overlap, multi-row wraps, and sideways page scroll.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={recheck}
            className="ink-bar-btn rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 font-medium hover:border-[var(--ink-accent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Re-check</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!report}
            className="ink-bar-btn rounded-lg bg-[var(--ink-accent)] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? 'Copied' : 'Copy report'}</span>
          </button>
        </div>
      </div>

      {report && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5">
              <div className="text-[10px] uppercase tracking-wide text-[var(--ink-text-muted)]">
                Viewport
              </div>
              <div className="mt-0.5 font-semibold tabular-nums">
                {report.viewportWidth}×{report.viewportHeight} px
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5">
              <div className="text-[10px] uppercase tracking-wide text-[var(--ink-text-muted)]">
                Fonts / DPR
              </div>
              <div className="mt-0.5 font-semibold tabular-nums">
                {report.fontsStatus} / {report.devicePixelRatio}×
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5">
              <div className="text-[10px] uppercase tracking-wide text-[var(--ink-text-muted)]">
                Page scroll X
              </div>
              <div
                className={`mt-0.5 font-semibold ${
                  report.horizontalScroll ? 'text-[var(--ink-danger)]' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {report.horizontalScroll ? `${report.scrollWidth} px` : 'None'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5">
              <div className="text-[10px] uppercase tracking-wide text-[var(--ink-text-muted)]">
                Result
              </div>
              <div
                className={`mt-0.5 inline-flex items-center gap-1 font-semibold ${
                  report.totalIssues === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--ink-danger)]'
                }`}
              >
                {report.totalIssues === 0 ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Pass</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>{report.totalIssues} issue{report.totalIssues === 1 ? '' : 's'}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {report.bars.length === 0 ? (
              <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-[var(--ink-text-muted)]">
                No visible toolbars found behind this dialog.
              </div>
            ) : (
              report.bars.map((bar) => (
                <div
                  key={`${bar.id}-${bar.width}-${bar.height}`}
                  className={`rounded-xl border p-3 ${
                    bar.issues.length === 0
                      ? 'border-[var(--ink-border)] bg-[var(--ink-surface)]'
                      : 'border-[var(--ink-danger)]/50 bg-red-500/5'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold">
                      {bar.issues.length === 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-[var(--ink-danger)]" />
                      )}
                      <span>{bar.id}</span>
                      <span className="font-normal text-[var(--ink-text-muted)]">
                        {bar.width}×{bar.height} px · {bar.controlCount} controls
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        bar.issues.length === 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[var(--ink-danger)]'
                      }`}
                    >
                      {bar.issues.length === 0 ? 'Clean' : `${bar.issues.length} issue${bar.issues.length === 1 ? '' : 's'}`}
                    </span>
                  </div>
                  {bar.issues.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t border-[var(--ink-border)] pt-2 text-[11px] text-[var(--ink-danger)]">
                      {bar.issues.map((issue, i) => (
                        <li key={i}>
                          <span className="font-semibold">[{issue.kind}]</span> {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
