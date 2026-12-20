import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Play, Square } from 'lucide-react';
import { copyTextToClipboard } from '../text/textHelpers';
import { inkDiagnostics, type InkDiagnosticSummary } from './inkDiagnostics';
import { OneEuroFilter2D } from './oneEuroFilter';
import { StrokePointBuffer } from './strokeBuffer';

interface InkDiagnosticsPadProps {
  performanceMode: boolean;
  onTogglePerformanceMode: (enabled: boolean) => void;
}

const TEST_DURATION_MS = 10_000;

export const InkDiagnosticsPad: React.FC<InkDiagnosticsPadProps> = ({
  performanceMode,
  onTogglePerformanceMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferRef = useRef<StrokePointBuffer>(new StrokePointBuffer(2048));
  const filterRef = useRef<OneEuroFilter2D>(new OneEuroFilter2D());
  const drawingRef = useRef(false);
  const lastDrawnIdxRef = useRef(0);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastEvtTsRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);

  const [running, setRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState(10);
  const [summary, setSummary] = useState<InkDiagnosticSummary | null>(null);
  const [copied, setCopied] = useState(false);

  const stopTest = () => {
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
    setSummary(inkDiagnostics.stopSession());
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
    inkDiagnostics.startSession();
    const endAt = performance.now() + TEST_DURATION_MS;
    tickRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endAt - performance.now()) / 1000));
      setRemainingSec(left);
    }, 250);
    timerRef.current = window.setTimeout(stopTest, TEST_DURATION_MS);
  };

  const flushDraw = () => {
    const start = performance.now();
    rafRef.current = null;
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

    const done = performance.now();
    if (lastEvtTsRef.current > 0) {
      inkDiagnostics.recordPointerEvent(lastEvtTsRef.current, done);
    }
    inkDiagnostics.recordFrame(done - start, done);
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
    filterRef.current.configure(0.4);
    filterRef.current.filter(x, y, performance.now(), true);
    buf.push(filterRef.current.outX, filterRef.current.outY, 0.5, 0, 0, 0, performance.now());
    lastEvtTsRef.current = e.nativeEvent.timeStamp || performance.now();
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(flushDraw);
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
    for (let i = 0; i < count; i += 1) {
      const evt = list && list.length > 0 ? list[i] : native;
      const x = (evt.clientX - rect.left) * scaleX;
      const y = (evt.clientY - rect.top) * scaleY;
      filterRef.current.filter(x, y, now + i * 0.1, true);
      buf.push(filterRef.current.outX, filterRef.current.outY, 0.5, 0, 0, 0, now);
    }
    lastEvtTsRef.current = native.timeStamp || now;
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(flushDraw);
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
        <strong>Measurement note:</strong> This test measures <strong>software delay</strong> (from browser pointer event timestamp to canvas draw), not physical screen/display latency.
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">10-Second Ink Test</h3>
          <p className="text-[11px] text-[var(--ink-text-muted)]">
            Scribble continuously for 10 seconds with your stylus or mouse to inspect responsiveness.
          </p>
        </div>
        {running ? (
          <button
            type="button"
            onClick={stopTest}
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

      <canvas
        ref={canvasRef}
        width={620}
        height={180}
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
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold">Latest test results ({summary.durationSec}s)</div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--ink-accent)]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied report' : 'Copy report'}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Events / sec</div>
              <div className="text-sm font-bold tabular-nums">{summary.eventsPerSec}</div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Avg delay (software)</div>
              <div className="text-sm font-bold tabular-nums">{summary.avgDelayMs} ms</div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">95th-pct delay</div>
              <div className="text-sm font-bold tabular-nums">{summary.p95DelayMs} ms</div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Slowest frames</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.slowestFramesMs.length > 0
                  ? `${summary.slowestFramesMs.slice(0, 3).join(' / ')} ms`
                  : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Autosave (avg / max)</div>
              <div className="text-xs font-bold tabular-nums">
                {summary.saveCount > 0 ? `${summary.avgSaveMs} / ${summary.maxSaveMs} ms` : 'No saves yet'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2">
              <div className="text-[10px] text-[var(--ink-text-muted)]">Network during writing</div>
              <div
                className={`text-sm font-bold tabular-nums ${
                  summary.networkRequestsDuringWriting === 0 ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {summary.networkRequestsDuringWriting}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-[var(--ink-text-muted)]">
            <span>desynchronized: <strong>{summary.desynchronizedSupported ? 'Yes' : 'Fallback'}</strong></span>
            <span>pointerrawupdate: <strong>{summary.pointerRawUpdateSupported ? 'Yes' : 'Fallback'}</strong></span>
            <span>predictedEvents: <strong>{summary.predictedEventsSupported ? 'Yes' : 'Fallback'}</strong></span>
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
