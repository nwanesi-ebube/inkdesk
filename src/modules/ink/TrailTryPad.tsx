import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { INK_TRAIL_MODE_OPTIONS } from '../../constants/app';
import type { InkTrailMode, PenToolKind, StrokeInputType, StrokePoint } from '../../types/inkdesk';
import { renderSingleStroke } from './inkRenderer';
import {
  GLOW_TRAIL_FADE_MS,
  MAX_NATURAL_PREDICTION_MS,
  MAX_PREDICTED_SCREEN_DIST_PX,
  getCurrentPressureDiameterPx,
  getLighterGlowColour,
  getTrailEligibility,
  type GlowTrailPoint,
} from './trailPolicy';

interface TrailTryPadProps {
  value: InkTrailMode;
  penColour: string;
  penWidth: number;
  performanceMode: boolean;
  onChange: (mode: InkTrailMode) => void;
}

interface DemoPenOption {
  id: string;
  label: string;
  tool: PenToolKind;
  opacity: number;
  pressureSensitivity: number;
}

const DEMO_PENS: DemoPenOption[] = [
  { id: 'fineliner', label: 'Fineliner (opaque uniform)', tool: 'fineliner', opacity: 1, pressureSensitivity: 0 },
  { id: 'fountain', label: 'Fountain (pressure)', tool: 'fountain', opacity: 1, pressureSensitivity: 0.85 },
  { id: 'pencil', label: 'Pencil (textured)', tool: 'pencil', opacity: 0.9, pressureSensitivity: 0.7 },
  { id: 'highlighter', label: 'Highlighter (translucent)', tool: 'highlighter', opacity: 0.4, pressureSensitivity: 0 },
];

type NavigatorWithInk = Navigator & {
  ink?: {
    requestPresenter(options: { presentationArea: HTMLElement }): Promise<{
      updateInkTrailStartPoint(
        event: PointerEvent,
        style: { color: string; diameter: number },
      ): void;
    }>;
  };
};

export const TrailTryPad: React.FC<TrailTryPadProps> = ({
  value,
  penColour,
  penWidth,
  performanceMode,
  onChange,
}) => {
  const [demoPenId, setDemoPenId] = useState<string>('fineliner');
  const [osInkSupported, setOsInkSupported] = useState<boolean | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const committedRef = useRef<
    Array<{ points: StrokePoint[]; tool: PenToolKind; opacity: number; pressureSensitivity: number; colour: string; width: number }>
  >([]);
  const activePtsRef = useRef<StrokePoint[]>([]);
  const predictedRef = useRef<Array<{ x: number; y: number }>>([]);
  const glowRef = useRef<GlowTrailPoint[]>([]);
  const drawingRef = useRef(false);
  const inputTypeRef = useRef<StrokeInputType>('mouse');
  const rafRef = useRef<number | null>(null);
  const presenterRef = useRef<{
    updateInkTrailStartPoint(
      event: PointerEvent,
      style: { color: string; diameter: number },
    ): void;
  } | null>(null);

  const demoPen = DEMO_PENS.find((p) => p.id === demoPenId) ?? DEMO_PENS[0];
  const baseWidth = demoPen.tool === 'highlighter' ? 14 : Math.max(2.5, Math.min(8, penWidth));
  const colour = demoPen.tool === 'highlighter' ? '#FACC15' : penColour;
  const eligibility = getTrailEligibility(
    value,
    demoPen.tool,
    demoPen.opacity,
    inputTypeRef.current,
    demoPen.pressureSensitivity,
    performanceMode,
  );

  // Feature-detect OS delegated ink trail presenter only when OS sync is chosen
  useEffect(() => {
    const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithInk) : null;
    const supported = Boolean(nav?.ink && typeof nav.ink.requestPresenter === 'function');
    setOsInkSupported(supported);
    if (value !== 'os-sync' || !supported || !canvasRef.current) {
      presenterRef.current = null;
      return;
    }
    let cancelled = false;
    nav!
      .ink!.requestPresenter({ presentationArea: canvasRef.current })
      .then((p) => {
        if (!cancelled) presenterRef.current = p;
      })
      .catch(() => {
        if (!cancelled) presenterRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  const paint = useCallback(() => {
    rafRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(rect.width * dpr));
    const ph = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pw, ph);

    // Subtle ruled baseline
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    for (let y = 36 * dpr; y < ph; y += 36 * dpr) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(pw, y);
      ctx.stroke();
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Saved test strokes
    for (const s of committedRef.current) {
      renderSingleStroke(ctx, {
        tool: s.tool,
        colour: s.colour,
        width: s.width,
        opacity: s.opacity,
        points: s.points,
        smoothing: 0.4,
        pressureSensitivity: s.pressureSensitivity,
        inputType: 'mouse',
      });
    }

    const now = performance.now();
    // Fading glow trail (300 ms)
    if (value === 'glow' && !performanceMode && glowRef.current.length > 1) {
      glowRef.current = glowRef.current.filter((gp) => now - gp.time < GLOW_TRAIL_FADE_MS);
      if (glowRef.current.length > 1) {
        ctx.save();
        ctx.strokeStyle = getLighterGlowColour(colour);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < glowRef.current.length; i += 1) {
          const p0 = glowRef.current[i - 1];
          const p1 = glowRef.current[i];
          const life = Math.max(0, 1 - (now - p1.time) / GLOW_TRAIL_FADE_MS);
          ctx.globalAlpha = life * life * 0.4;
          ctx.lineWidth = Math.max(2, p1.width * (1.35 + life * 1.1));
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      glowRef.current = [];
    }

    // Active stroke (with Natural predicted tail merged right inside renderSingleStroke)
    if (activePtsRef.current.length > 0) {
      const pts = [...activePtsRef.current];
      const check = getTrailEligibility(
        value,
        demoPen.tool,
        demoPen.opacity,
        inputTypeRef.current,
        demoPen.pressureSensitivity,
        performanceMode,
      );
      if (value === 'natural' && check.allowed && predictedRef.current.length > 0) {
        const last = pts[pts.length - 1];
        for (let i = 0; i < predictedRef.current.length; i += 1) {
          pts.push({
            x: predictedRef.current[i].x,
            y: predictedRef.current[i].y,
            pressure: last.pressure,
            tiltX: 0,
            tiltY: 0,
            twist: 0,
            time: last.time + (i + 1) * 4,
          });
        }
      }
      renderSingleStroke(
        ctx,
        {
          tool: demoPen.tool,
          colour,
          width: baseWidth,
          opacity: demoPen.opacity,
          points: pts,
          smoothing: 0.4,
          pressureSensitivity: demoPen.pressureSensitivity,
          inputType: inputTypeRef.current,
        },
        { suppressEndTaper: true },
      );
    }
    ctx.restore();

    if (glowRef.current.length > 1 && rafRef.current === null) {
      rafRef.current = requestAnimationFrame(paint);
    }
  }, [baseWidth, colour, demoPen, performanceMode, value]);

  useEffect(() => {
    paint();
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [paint]);

  const schedulePaint = () => {
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(paint);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    inputTypeRef.current = e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'touch' : 'mouse';
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const p = e.pointerType === 'pen' ? Math.max(0.1, e.pressure) : 0.5;
    activePtsRef.current = [{ x, y, pressure: p, tiltX: 0, tiltY: 0, twist: 0, time: performance.now() }];
    predictedRef.current = [];
    schedulePaint();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const p = e.pointerType === 'pen' ? Math.max(0.1, e.pressure) : 0.5;
    const now = performance.now();
    activePtsRef.current.push({ x, y, pressure: p, tiltX: 0, tiltY: 0, twist: 0, time: now });

    const check = getTrailEligibility(
      value,
      demoPen.tool,
      demoPen.opacity,
      inputTypeRef.current,
      demoPen.pressureSensitivity,
      performanceMode,
    );

    if (value === 'glow' && check.allowed) {
      glowRef.current.push({ x, y, time: now, width: baseWidth });
      if (glowRef.current.length > 64) glowRef.current.splice(0, glowRef.current.length - 64);
    }

    if (value === 'natural' && check.allowed && typeof e.nativeEvent.getPredictedEvents === 'function') {
      const pred: Array<{ x: number; y: number }> = [];
      const evs = e.nativeEvent.getPredictedEvents();
      const baseTs = e.nativeEvent.timeStamp || 0;
      for (let i = 0; i < Math.min(2, evs.length); i += 1) {
        const pe = evs[i];
        if (baseTs > 0 && pe.timeStamp - baseTs > MAX_NATURAL_PREDICTION_MS) break;
        const px = pe.clientX - rect.left;
        const py = pe.clientY - rect.top;
        if (Math.hypot(px - x, py - y) > MAX_PREDICTED_SCREEN_DIST_PX) break;
        pred.push({ x: px, y: py });
      }
      predictedRef.current = pred;
    } else {
      predictedRef.current = [];
    }

    if (value === 'os-sync' && check.allowed && presenterRef.current) {
      try {
        presenterRef.current.updateInkTrailStartPoint(e.nativeEvent, {
          color: colour,
          diameter: getCurrentPressureDiameterPx(
            baseWidth,
            demoPen.tool,
            p,
            demoPen.pressureSensitivity,
            inputTypeRef.current,
            1,
          ),
        });
      } catch {
        // Silent fallback
      }
    }

    schedulePaint();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    predictedRef.current = [];
    if (activePtsRef.current.length > 0) {
      committedRef.current.push({
        points: [...activePtsRef.current],
        tool: demoPen.tool,
        opacity: demoPen.opacity,
        pressureSensitivity: demoPen.pressureSensitivity,
        colour,
        width: baseWidth,
      });
      if (committedRef.current.length > 24) {
        committedRef.current.shift();
      }
      activePtsRef.current = [];
    }
    schedulePaint();
  };

  const handleClear = () => {
    committedRef.current = [];
    activePtsRef.current = [];
    predictedRef.current = [];
    glowRef.current = [];
    schedulePaint();
  };

  return (
    <div className="space-y-3 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/35 p-3">
      <div>
        <div className="text-xs font-semibold">Trail</div>
        <p className="text-[11px] text-[var(--ink-text-muted)]">
          Controls how the tip of live ink leads your pen while writing. Automatically turns off for textured or translucent pens.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Ink trailing effect">
        {INK_TRAIL_MODE_OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.id)}
              className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                active
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
              }`}
            >
              <div className="text-xs font-semibold text-[var(--ink-text)]">{opt.label}</div>
              <div className="text-[10px] text-[var(--ink-text-muted)]">{opt.description}</div>
            </button>
          );
        })}
      </div>

      {/* Live "try it" pad */}
      <div className="space-y-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold">Try it:</span>
            <select
              value={demoPenId}
              onChange={(e) => setDemoPenId(e.target.value)}
              aria-label="Test pen for trail preview"
              className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-0.5 text-[11px]"
            >
              {DEMO_PENS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2 py-0.5 text-[11px] hover:bg-[var(--ink-surface-muted)]"
          >
            <Trash2 className="h-3 w-3" />
            Clear pad
          </button>
        </div>

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: 'none' }}
          aria-label="Trail effect try-it drawing pad"
          className="block h-32 w-full cursor-default rounded-md border border-[var(--ink-border)] bg-white"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--ink-text-muted)]">
          <span>
            {!eligibility.allowed
              ? `Active on this pen: Off (${eligibility.reason}).`
              : value === 'os-sync' && osInkSupported === false
                ? 'Active on this browser: Fallback (navigator.ink not supported here).'
                : `Active on this pen: ${INK_TRAIL_MODE_OPTIONS.find((o) => o.id === value)?.label ?? value}.`}
          </span>
          {value === 'glow' && !performanceMode && <span>Fades within 300 ms · never saved</span>}
          {value === 'natural' && <span>Max 20 ms · exact ink match</span>}
        </div>
      </div>
    </div>
  );
};
