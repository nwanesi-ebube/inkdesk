import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Play, Square } from 'lucide-react';
import { DEFAULT_WRITING_FEEL } from '../../constants/app';
import type { InkDrawTiming, WritingFeelConfig } from '../../types/inkdesk';
import { copyTextToClipboard } from '../text/textHelpers';
import {
  collectEnvironmentInfo,
  inkDiagnostics,
  inspectOverlappingLayers,
  type InkDiagnosticSummary,
} from './inkDiagnostics';
import { OneEuroFilter2D } from './oneEuroFilter';
import { StrokePointBuffer } from './strokeBuffer';

interface InkDiagnosticsPadProps {
  performanceMode: boolean;
  onTogglePerformanceMode: (enabled: boolean) => void;
  writingFeel?: WritingFeelConfig;
  onUpdateWritingFeel?: (patch: Partial<WritingFeelConfig>) => void;
}

const TEST_DURATION_MS = 10_000;

export const InkDiagnosticsPad: React.FC<InkDiagnosticsPadProps> = ({
  performanceMode,
  onTogglePerformanceMode,
  writingFeel = DEFAULT_WRITING_FEEL,
  onUpdateWritingFeel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferRef = useRef<StrokePointBuffer>(new StrokePointBuffer(4096));
  const filterRef = useRef<OneEuroFilter2D>(new OneEuroFilter2D());
  const drawingRef = useRef(false);
  const lastDrawnIdxRef = useRef(0);
  const latestRawRef = useRef<{ x: number; y: number } | null>(null);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastEvtTsRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const drawTimingRef = useRef<InkDrawTiming>(writingFeel.drawTiming);
  drawTimingRef.current = writingFeel.drawTiming;

  const [running, setRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState(10);
  const [summary, setSummary] = useState<InkDiagnosticSummary | null>(null);
  const [copied, setCopied] = useState(false);

  const stopTest = async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    drawingRef.current = false;
    inkDiagnostics.setPenDown(false);
    setRunning(false);
    setRemainingSec(0);
    const overlappingLayers = inspectOverlappingLayers(canvasRef.current);
    const environment = await collectEnvironmentInfo();
    inkDiagnostics.setWritingFeelSnapshot(writingFeel);
    setSummary(inkDiagnostics.stopSession({ environment, overlappingLayers }));
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      inkDiagnostics.setPenDown(false);
    };
  }, []);

  const startTest = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      cachedRectRef.current = canvas.getBoundingClientRect();
    }
    setSummary(null);
    setCopied(false);
    setRemainingSec(10);
    setRunning(true);
    inkDiagnostics.setWritingFeelSnapshot(writingFeel);
    inkDiagnostics.startSession();
    const endAt = performance.now() + TEST_DURATION_MS;
    tickRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endAt - performance.now()) / 1000));
      setRemainingSec(left);
    }, 250);
    timerRef.current = window.setTimeout(() => {
      void stopTest();
    }, TEST_DURATION_MS);
  };

  const flushDraw = () => {
    const start = performance.now();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const buf = bufferRef.current;
    if (!canvas || !ctx || buf.count === 0) return;

    ctx.save();
    ctx.strokeStyle = '#2253C8';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    const s = Math.max(1, lastDrawnIdxRef.current);
    for (let i = s; i < buf.count; i += 1) {
      ctx.moveTo(buf.x[i - 1], buf.y[i - 1]);
      ctx.lineTo(buf.x[i], buf.y[i]);
    }
    ctx.stroke();
    ctx.restore();
    lastDrawnIdxRef.current = buf.count;

    const raw = latestRawRef.current;
    if (raw) {
      const rect = cachedRectRef.current;
      const sx = rect ? rect.width / Math.max(1, canvas.width) : 1;
      const sy = rect ? rect.height / Math.max(1, canvas.height) : 1;
      const behindPx = Math.hypot(
        (raw.x - buf.x[buf.count - 1]) * sx,
        (raw.y - buf.y[buf.count - 1]) * sy,
      );
      inkDiagnostics.recordInkBehindPen(behindPx);
    }

    const done = performance.now();
    if (lastEvtTsRef.current > 0) {
      inkDiagnostics.recordPointerEvent(lastEvtTsRef.current, done);
    }
    inkDiagnostics.recordFrame(done - start, done);
  };

  const scheduleDraw = () => {
    if (drawTimingRef.current === 'raw') {
      flushDraw();
    } else if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(flushDraw);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!running) {
      startTest();
    }
    cachedRectRef.current = canvas.getBoundingClientRect();
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    inkDiagnostics.setPenDown(true);
    const rect = cachedRectRef.current;
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const buf = bufferRef.current;
    buf.clear();
    lastDrawnIdxRef.current = 0;
    filterRef.current.reset();
    filterRef.current.configure(writingFeel.smoothing === 'off' ? 0 : 0.35);
    filterRef.current.filter(x, y, performance.now(), writingFeel.smoothing !== 'off');
    buf.push(filterRef.current.outX, filterRef.current.outY, 0.5, 0, 0, 0, performance.now());
    latestRawRef.current = { x, y };
    lastEvtTsRef.current = e.nativeEvent.timeStamp || performance.now();
    scheduleDraw();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const rect = cachedRectRef.current;
    if (!canvas || !rect) return;
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const native = e.nativeEvent as PointerEvent;
    const list =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : null;
    const count = list && list.length > 0 ? list.length : 1;
    const buf = bufferRef.current;
    const now = performance.now();
    let rx = 0;
    let ry = 0;
    for (let i = 0; i < count; i += 1) {
      const evt = list && list.length > 0 ? list[i] : native;
      rx = (evt.clientX - rect.left) * scaleX;
      ry = (evt.clientY - rect.top) * scaleY;
      filterRef.current.filter(rx, ry, now + i * 0.1, writingFeel.smoothing !== 'off');
      buf.push(filterRef.current.outX, filterRef.current.outY, 0.5, 0, 0, 0, now);
    }
    latestRawRef.current = { x: rx, y: ry };
    lastEvtTsRef.current = native.timeStamp || now;
    scheduleDraw();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false;
    inkDiagnostics.setPenDown(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCopy = async () => {
    if (!summary) return;
    const ok = await copyTextToClipboard(inkDiagnostics.formatReport(summary));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-500/35 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
        <strong>Measurement note:</strong> This test measures <strong>software delay</strong> (from browser pointer event timestamp to canvas draw), not physical screen/display latency. For stylus &amp; tablet feel, please check on your device.
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">10-Second Ink Test</h3>
          <p className="text-[11px] text-[var(--ink-text-muted)]">
            Scribble continuously for 10 seconds to measure delays, sample rate, frame intervals, long tasks, autosave, and layers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onUpdateWritingFeel && (
            <div
              role="group"
              aria-label="Compare draw timing"
              className="inline-flex rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-0.5 text-[11px]"
            >
              {(['raf', 'raw'] as InkDrawTiming[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={writingFeel.drawTiming === mode}
                  onClick={() => onUpdateWritingFeel({ drawTiming: mode, preset: 'custom' })}
                  className={`rounded-md px-2 py-1 font-semibold ${
                    writingFeel.drawTiming === mode
                      ? 'bg-[var(--ink-accent)] text-white'
                      : 'text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  {mode === 'raf' ? 'rAF' : 'Raw handler'}
                </button>
              ))}
            </div>
          )}
          {running ? (
            <button
              type="button"
              onClick={() => void stopTest()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-danger)] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop ({remainingSec}s)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startTest}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Start 10s test</span>
            </button>
          )}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={620}
        height={180}
        data-ink-layer="diagnostics-pad"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ touchAction: 'none' }}
        aria-label="10-second ink diagnostic scribble pad"
        className={`h-[180px] w-full cursor-crosshair rounded-xl border bg-white ${
          running ? 'border-[var(--ink-accent)] ring-2 ring-[var(--ink-accent)]/25' : 'border-[var(--ink-border)]'
        }`}
      />

      {summary && (
        <div className="space-y-3 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold">
              Latest test ({summary.durationSec}s, pen down {summary.penDownDurationSec}s, timing: {summary.drawTimingMode})
            </div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--ink-accent)]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied report' : 'Copy report'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Delay avg / p95</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.avgDelayMs} / {summary.p95DelayMs} ms
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Max delay / &gt;33ms</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.maxDelayMs} ms ({summary.delaysOver33Ms})
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Pen-down rate / gap</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.penDownSamplesPerSec}/s ({summary.maxSampleGapMs} ms)
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Ink behind pen</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.avgInkBehindPenPx} / {summary.maxInkBehindPenPx} px
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Frame intervals</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.avgFrameIntervalMs} / p95 {summary.p95FrameIntervalMs} / max {summary.longestFrameIntervalMs} ms
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Refresh / dropped</div>
              <div className="text-xs font-bold tabular-nums">
                ~{summary.estimatedRefreshHz || '?'} Hz / {summary.droppedFrames} drop
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Long tasks (&gt;50ms)</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.longTasks.length}
                {summary.longTasks.length > 0 ? ` (${summary.longTasks[0].cause})` : ''}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Network during write</div>
              <div
                className={`text-xs font-bold tabular-nums ${
                  summary.networkRequestsDuringWriting === 0 ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {summary.networkRequestsDuringWriting}
              </div>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2 text-[11px]">
              <div className="font-semibold">Autosave (IndexedDB) — {summary.saveCount} saves</div>
              <div className="tabular-nums text-[var(--ink-text-muted)]">
                Main-thread: avg <strong>{summary.avgSaveMainMs} ms</strong>, max <strong>{summary.maxSaveMainMs} ms</strong>
                <br />
                Total commit: avg <strong>{summary.avgSaveCommitMs} ms</strong>, max <strong>{summary.maxSaveCommitMs} ms</strong>
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2 text-[11px]">
              <div className="font-semibold">Environment</div>
              <div className="text-[var(--ink-text-muted)]">
                iframe: <strong>{summary.environment.inIframe ? 'Yes' : 'No'}</strong> · {summary.environment.browserInfo} · DPR {summary.environment.dpr} · {summary.environment.cpuCores ?? '?'} cores
                <br />
                GPU: {summary.environment.gpuRenderer}
                {summary.environment.isSoftwareRenderer && (
                  <strong className="ml-1 text-amber-600">(Software rendering!)</strong>
                )}
                <br />
                Battery: {summary.environment.batteryInfo}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-[11px] text-[var(--ink-text-muted)]">
            <span>desynchronized: <strong>{summary.desynchronizedSupported ? 'Yes' : 'Fallback'}</strong></span>
            <span>pointerrawupdate: <strong>{summary.pointerRawUpdateSupported ? 'Yes' : 'Fallback'}</strong></span>
            <span>predictedEvents: <strong>{summary.predictedEventsSupported ? 'Yes' : 'Fallback'}</strong></span>
            <span>
              delegated ink trail:{' '}
              <strong>{summary.delegatedInkTrailCreated ? 'Yes' : 'No'}</strong> ({summary.delegatedInkTrailReason})
            </span>
          </div>

          {summary.longTasks.length > 0 && (
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2 text-[11px]">
              <div className="font-semibold">Long tasks &gt;50 ms</div>
              <ul className="mt-1 space-y-0.5 text-[var(--ink-text-muted)]">
                {summary.longTasks.slice(0, 8).map((t, idx) => (
                  <li key={`${t.startTimeMs}-${idx}`} className="tabular-nums">
                    @{t.startTimeMs} ms — <strong>{t.durationMs} ms</strong> ({t.cause})
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2 text-[11px]">
            <div className="font-semibold">
              Overlapping layers ({summary.overlappingLayers.length})
            </div>
            {summary.overlappingLayers.length === 0 ? (
              <div className="text-[var(--ink-text-muted)]">No overlapping filters, blur, or blend modes detected.</div>
            ) : (
              <ul className="mt-1 max-h-28 space-y-0.5 overflow-auto text-[var(--ink-text-muted)]">
                {summary.overlappingLayers.map((layer, idx) => (
                  <li key={`${layer.label}-${idx}`} className="tabular-nums">
                    <strong className="text-[var(--ink-text)]">{layer.label}</strong> ({layer.widthPx}×{layer.heightPx} px) — {layer.effects.join(', ')}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--ink-border)] p-3">
        <input
          type="checkbox"
          checked={performanceMode}
          onChange={(e) => onTogglePerformanceMode(e.target.checked)}
          className="mt-0.5 accent-[var(--ink-accent)]"
        />
        <div>
          <div className="text-xs font-semibold">Performance mode</div>
          <div className="text-[11px] text-[var(--ink-text-muted)]">
            Uses lighter brush textures, disables stroke prediction, and caps pixel density at 2× for slower hardware. Does not change how saved ink looks.
          </div>
        </div>
      </label>
    </div>
  );
};
