import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Eye, EyeOff, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import {
  clearCanvasSelfCheckEvents,
  collectWritingAreaLayers,
  formatLayerReport,
  getCanvasSelfCheckEvents,
  resetHiddenLayers,
  subscribeLayerInspector,
  toggleLayerHidden,
  type CanvasSelfCheckEvent,
  type InspectedLayerRow,
} from './layerInspector';

export const LayerInspectorPanel: React.FC = () => {
  const [layers, setLayers] = useState<InspectedLayerRow[]>([]);
  const [events, setEvents] = useState<readonly CanvasSelfCheckEvent[]>([]);
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(() => {
    setLayers(collectWritingAreaLayers());
    setEvents([...getCanvasSelfCheckEvents()]);
  }, []);

  useEffect(() => {
    refresh();
    return subscribeLayerInspector(refresh);
  }, [refresh]);

  const handleCopy = async () => {
    const text = formatLayerReport(layers);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const anyHidden = layers.some((l) => l.hiddenByInspector);

  return (
    <div data-layer-inspector="true" className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Writing Area Layers</h3>
          <p className="text-[11px] text-[var(--ink-text-muted)]">
            Lists every canvas and overlay over the page. Toggle visibility to isolate which layer draws or covers the board.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {anyHidden && (
            <button
              type="button"
              onClick={resetHiddenLayers}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--ink-surface-muted)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Show all
            </button>
          )}
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--ink-surface-muted)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--ink-accent)] px-2.5 py-1.5 font-semibold text-white hover:opacity-90"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? 'Copied!' : 'Copy report'}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--ink-border)]">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead className="bg-[var(--ink-surface-muted)] text-[10px] uppercase tracking-wide text-[var(--ink-text-muted)]">
            <tr>
              <th className="px-3 py-2 font-semibold">Layer</th>
              <th className="px-2 py-2 font-semibold">Type</th>
              <th className="px-2 py-2 font-semibold">Size (dev px)</th>
              <th className="px-2 py-2 font-semibold">Z-order</th>
              <th className="px-2 py-2 font-semibold">Alpha</th>
              <th className="px-2 py-2 font-semibold">Background</th>
              <th className="px-2 py-2 font-semibold">Blend</th>
              <th className="px-2 py-2 font-semibold">Opacity</th>
              <th className="px-3 py-2 text-right font-semibold">Visible</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ink-border)]">
            {layers.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-[var(--ink-text-muted)]">
                  No writing area layers detected. Close Settings while a page is open or click Refresh.
                </td>
              </tr>
            ) : (
              layers.map((layer) => (
                <tr
                  key={layer.id}
                  className={layer.hiddenByInspector ? 'bg-amber-500/10' : 'hover:bg-[var(--ink-surface-muted)]/50'}
                >
                  <td className="px-3 py-2 font-medium">{layer.label}</td>
                  <td className="px-2 py-2 font-mono text-[10px] text-[var(--ink-text-muted)]">{layer.type}</td>
                  <td className="px-2 py-2 font-mono tabular-nums">
                    {layer.widthPx} × {layer.heightPx}
                  </td>
                  <td className="px-2 py-2 font-mono">{layer.zIndex}</td>
                  <td className="px-2 py-2 font-mono">{layer.alpha}</td>
                  <td className="px-2 py-2 font-mono text-[10px]">{layer.background}</td>
                  <td className="px-2 py-2 font-mono">{layer.blendMode}</td>
                  <td className="px-2 py-2 font-mono">{layer.opacity}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      aria-pressed={!layer.hiddenByInspector}
                      aria-label={`${layer.hiddenByInspector ? 'Show' : 'Hide'} ${layer.label}`}
                      onClick={() => {
                        const nextHidden = !layer.hiddenByInspector;
                        toggleLayerHidden(layer.id, nextHidden);
                        if (!layer.element.hasAttribute('data-ink-layer')) {
                          layer.element.style.visibility = nextHidden ? 'hidden' : '';
                        }
                        refresh();
                      }}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold ${
                        layer.hiddenByInspector
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                      }`}
                    >
                      {layer.hiddenByInspector ? (
                        <>
                          <EyeOff className="h-3 w-3" />
                          Hidden
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" />
                          Shown
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <section className="space-y-2 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/40 p-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-semibold">Layer self-check log ({events.length})</h4>
          {events.length > 0 && (
            <button
              type="button"
              onClick={clearCanvasSelfCheckEvents}
              className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2 py-0.5 text-[10px] font-medium hover:bg-[var(--ink-surface)]"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
        {events.length === 0 ? (
          <p className="text-[11px] text-[var(--ink-text-muted)]">
            No layer anomalies detected. Transparent layers and paper colour passed self-checks.
          </p>
        ) : (
          <ul className="max-h-40 space-y-1 overflow-y-auto font-mono text-[10px]">
            {events.map((ev, idx) => (
              <li
                key={`${ev.timestamp}-${idx}`}
                className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1"
              >
                <span className="font-semibold text-amber-600 dark:text-amber-400">[{ev.layer}]</span>{' '}
                {ev.issue} → {ev.action}
                <span className="ml-2 text-[var(--ink-text-muted)]">
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
