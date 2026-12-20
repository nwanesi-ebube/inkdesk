import React, { useEffect, useState } from 'react';
import { Copy, Crosshair, Trash2 } from 'lucide-react';
import {
  clearBlackSpotReport,
  formatBlackSpotReport,
  getLatestBlackSpotReport,
  isBlackSpotFinderArmed,
  setBlackSpotFinderArmed,
  subscribeBlackSpotFinder,
  type BlackSpotReport,
} from './blackSpotFinder';

export const BlackSpotFinderPanel: React.FC = () => {
  const [armed, setArmed] = useState<boolean>(isBlackSpotFinderArmed);
  const [report, setReport] = useState<BlackSpotReport | null>(getLatestBlackSpotReport);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const sync = () => {
      setArmed(isBlackSpotFinderArmed());
      setReport(getLatestBlackSpotReport());
    };
    sync();
    return subscribeBlackSpotFinder(sync);
  }, []);

  const handleCopy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(formatBlackSpotReport(report));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Black spot finder</h3>
          <p className="text-[11px] text-[var(--ink-text-muted)]">
            Arm the finder, close Settings, and click or tap any black area on the page. Nothing is drawn; every element and canvas pixel under that point is recorded.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={armed}
            onClick={() => setBlackSpotFinderArmed(!armed)}
            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-semibold ${
              armed
                ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                : 'border-[var(--ink-accent)] bg-[var(--ink-accent)] text-white hover:opacity-90'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            {armed ? 'Armed — click page to inspect' : 'Turn on Black spot finder'}
          </button>
          {report && (
            <>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--ink-surface-muted)]"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy report'}
              </button>
              <button
                type="button"
                onClick={clearBlackSpotReport}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--ink-surface-muted)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {!report ? (
        <div className="rounded-xl border border-dashed border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/30 p-6 text-center text-[11px] text-[var(--ink-text-muted)]">
          No inspection recorded yet. You can also right-click any spot on the page and choose <strong>“Why is this black?”</strong>.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-text-muted)]">
            <span>
              Point: <strong>({report.clientX}, {report.clientY})</strong> · Viewport: {report.viewport} · DPR: {report.dpr}
            </span>
            <span>{new Date(report.timestamp).toLocaleTimeString()}</span>
          </div>

          <div className="max-h-72 overflow-auto rounded-xl border border-[var(--ink-border)]">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-[var(--ink-surface-muted)] text-[10px] uppercase tracking-wide text-[var(--ink-text-muted)]">
                <tr>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Element</th>
                  <th className="px-2 py-2">Size</th>
                  <th className="px-2 py-2">Background</th>
                  <th className="px-2 py-2">Opacity / Blend / Z</th>
                  <th className="px-2 py-2">Canvas alpha &amp; pixel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ink-border)]">
                {report.elements.map((e) => (
                  <tr key={e.depth} className="align-top hover:bg-[var(--ink-surface-muted)]/40">
                    <td className="px-2 py-1.5 font-mono text-[10px] text-[var(--ink-text-muted)]">
                      {e.depth}
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="font-mono font-semibold">
                        {e.tag}
                        {e.id ? `#${e.id}` : ''}
                        {e.layerAttr ? ` [${e.layerAttr}]` : ''}
                      </div>
                      {e.className && (
                        <div className="mt-0.5 max-w-[200px] break-all font-mono text-[9px] text-[var(--ink-text-muted)]">
                          {e.className}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-1.5 font-mono tabular-nums whitespace-nowrap">
                      {e.width}×{e.height}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="inline-block h-3 w-3 shrink-0 rounded border border-slate-400"
                          style={{ backgroundColor: e.backgroundColor }}
                        />
                        {e.backgroundColor}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">
                      op={e.opacity} · {e.mixBlendMode} · z={e.zIndex}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">
                      {e.canvasInfo ? (
                        <div>
                          <div>alpha={e.canvasInfo.alphaSetting}</div>
                          <div>px={e.canvasInfo.pixelRgba}</div>
                          <div className="text-[9px] text-[var(--ink-text-muted)]">
                            {e.canvasInfo.pixelWidth}×{e.canvasInfo.pixelHeight} dev px
                            {e.canvasInfo.readNote ? ` · ${e.canvasInfo.readNote}` : ''}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--ink-text-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
