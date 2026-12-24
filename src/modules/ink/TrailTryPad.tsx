import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { INK_TRAIL_LENGTH_OPTIONS, INK_TRAIL_STYLE_OPTIONS } from '../../constants/app';
import type {
  InkTrailColourMode,
  InkTrailLength,
  InkTrailStyle,
  PenToolKind,
  StrokeInputType,
  StrokePoint,
} from '../../types/inkdesk';
import { renderSingleStroke } from './inkRenderer';
import {
  getCurrentPressureDiameterPx,
  getLighterGlowColour,
  getTrailCometMaxCount,
  getTrailDotMaxCount,
  getTrailFadeDurationMs,
  getTrailHairlineLengthPx,
  getTrailPredictionLimits,
  getTrailStyleEligibility,
  isDelegatedInkSupported,
  isVisualOnlyTrailStyle,
  type GlowTrailPoint,
} from './trailPolicy';

interface TrailTryPadProps {
  trailEnabled: boolean;
  trailStyle: InkTrailStyle;
  trailLength: InkTrailLength;
  trailColourMode: InkTrailColourMode;
  trailColour: string;
  penColour: string;
  penWidth: number;
  performanceMode: boolean;
  onChange: (patch: {
    trailEnabled?: boolean;
    trailStyle?: InkTrailStyle;
    trailLength?: InkTrailLength;
    trailColourMode?: InkTrailColourMode;
    trailColour?: string;
  }) => void;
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
  trailEnabled,
  trailStyle,
  trailLength,
  trailColourMode,
  trailColour,
  penColour,
  penWidth,
  performanceMode,
  onChange,
}) => {
  const [demoPenId, setDemoPenId] = useState<string>('fineliner');
  const [osInkSupported, setOsInkSupported] = useState<boolean>(() => isDelegatedInkSupported());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const committedRef = useRef<
    Array<{
      points: StrokePoint[];
      tool: PenToolKind;
      opacity: number;
      pressureSensitivity: number;
      colour: string;
      width: number;
    }>
  >([]);
  const activePtsRef = useRef<StrokePoint[]>([]);
  const predictedRef = useRef<Array<{ x: number; y: number }>>([]);
  const visualPtsRef = useRef<GlowTrailPoint[]>([]);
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
  const activeTrailColour = trailColourMode === 'custom' && trailColour ? trailColour : colour;
  const fadeMs = getTrailFadeDurationMs(trailLength);

  const eligibility = getTrailStyleEligibility(
    trailEnabled,
    trailStyle,
    demoPen.tool,
    demoPen.opacity,
    inputTypeRef.current,
    demoPen.pressureSensitivity,
    performanceMode,
  );

  useEffect(() => {
    const supported = isDelegatedInkSupported();
    setOsInkSupported(supported);
    if (!trailEnabled || trailStyle !== 'os-sync' || !supported || !canvasRef.current) {
      presenterRef.current = null;
      return;
    }
    let cancelled = false;
    const nav = navigator as NavigatorWithInk;
    nav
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
  }, [trailEnabled, trailStyle]);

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
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pw, ph);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    for (let y = 36 * dpr; y < ph; y += 36 * dpr) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(pw, y);
      ctx.stroke();
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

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
    const check = getTrailStyleEligibility(
      trailEnabled,
      trailStyle,
      demoPen.tool,
      demoPen.opacity,
      inputTypeRef.current,
      demoPen.pressureSensitivity,
      performanceMode,
    );

    if (trailEnabled && isVisualOnlyTrailStyle(trailStyle) && check.allowed && visualPtsRef.current.length > 0) {
      visualPtsRef.current = visualPtsRef.current.filter((gp) => now - gp.time < fadeMs);
      const gPts = visualPtsRef.current;
      ctx.save();
      if (trailStyle === 'glow' && gPts.length > 1) {
        ctx.strokeStyle = getLighterGlowColour(activeTrailColour);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < gPts.length; i += 1) {
          const p0 = gPts[i - 1];
          const p1 = gPts[i];
          const life = Math.max(0, 1 - (now - p1.time) / fadeMs);
          ctx.globalAlpha = life * life * 0.4;
          ctx.lineWidth = Math.max(2, p1.width * (1.35 + life * 1.1));
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      } else if (trailStyle === 'comet' && gPts.length > 1) {
        ctx.strokeStyle = activeTrailColour;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < gPts.length; i += 1) {
          const p0 = gPts[i - 1];
          const p1 = gPts[i];
          const life = Math.max(0, 1 - (now - p1.time) / fadeMs);
          const tPos = i / Math.max(1, gPts.length - 1);
          ctx.globalAlpha = life * tPos * 0.65;
          ctx.lineWidth = Math.max(0.6, p1.width * (0.2 + 0.9 * tPos * life));
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      } else if (trailStyle === 'dots' && gPts.length > 0) {
        ctx.fillStyle = activeTrailColour;
        const startDot = Math.max(0, gPts.length - getTrailDotMaxCount(trailLength));
        for (let i = startDot; i < gPts.length; i += 1) {
          const gp = gPts[i];
          const life = Math.max(0, 1 - (now - gp.time) / fadeMs);
          ctx.globalAlpha = life * 0.65;
          ctx.beginPath();
          ctx.arc(gp.x, gp.y, Math.max(1.1, gp.width * 0.48 * life), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (trailStyle === 'hairline' && gPts.length >= 2) {
        const p0 = gPts[Math.max(0, gPts.length - 3)];
        const p1 = gPts[gPts.length - 1];
        const vx = p1.x - p0.x;
        const vy = p1.y - p0.y;
        const vlen = Math.hypot(vx, vy);
        if (vlen > 0.5) {
          const leadPx = getTrailHairlineLengthPx(trailLength);
          ctx.strokeStyle = activeTrailColour;
          ctx.globalAlpha = 0.5;
          ctx.lineWidth = 1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p1.x + (vx / vlen) * leadPx, p1.y + (vy / vlen) * leadPx);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else {
      visualPtsRef.current = [];
    }

    if (activePtsRef.current.length > 0) {
      const pts = [...activePtsRef.current];
      if (trailEnabled && trailStyle === 'match-ink' && check.allowed && predictedRef.current.length > 0) {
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

    if (drawingRef.current && visualPtsRef.current.length > 1 && rafRef.current === null) {
      rafRef.current = requestAnimationFrame(paint);
    }
  }, [activeTrailColour, baseWidth, colour, demoPen, fadeMs, performanceMode, trailEnabled, trailLength, trailStyle]);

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

  const clearActiveTrail = () => {
    drawingRef.current = false;
    predictedRef.current = [];
    visualPtsRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    schedulePaint();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    inputTypeRef.current =
      e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'touch' : 'mouse';
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const p = e.pointerType === 'pen' ? Math.max(0.1, e.pressure) : 0.5;
    activePtsRef.current = [{ x, y, pressure: p, tiltX: 0, tiltY: 0, twist: 0, time: performance.now() }];
    predictedRef.current = [];
    visualPtsRef.current = [];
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

    const check = getTrailStyleEligibility(
      trailEnabled,
      trailStyle,
      demoPen.tool,
      demoPen.opacity,
      inputTypeRef.current,
      demoPen.pressureSensitivity,
      performanceMode,
    );

    if (trailEnabled && isVisualOnlyTrailStyle(trailStyle) && check.allowed) {
      visualPtsRef.current.push({ x, y, time: now, width: baseWidth });
      const maxKeep =
        trailStyle === 'comet'
          ? getTrailCometMaxCount(trailLength)
          : trailStyle === 'dots'
            ? getTrailDotMaxCount(trailLength)
            : 64;
      if (visualPtsRef.current.length > maxKeep) {
        visualPtsRef.current.splice(0, visualPtsRef.current.length - maxKeep);
      }
    } else {
      visualPtsRef.current = [];
    }

    if (
      trailEnabled &&
      trailStyle === 'match-ink' &&
      check.allowed &&
      typeof e.nativeEvent.getPredictedEvents === 'function'
    ) {
      const limits = getTrailPredictionLimits(trailLength);
      const pred: Array<{ x: number; y: number }> = [];
      const evs = e.nativeEvent.getPredictedEvents();
      const baseTs = e.nativeEvent.timeStamp || 0;
      for (let i = 0; i < Math.min(limits.maxCount, evs.length); i += 1) {
        const pe = evs[i];
        if (baseTs > 0 && pe.timeStamp - baseTs > limits.maxMs) break;
        const px = pe.clientX - rect.left;
        const py = pe.clientY - rect.top;
        if (Math.hypot(px - x, py - y) > limits.maxDistPx) break;
        pred.push({ x: px, y: py });
      }
      predictedRef.current = pred;
    } else {
      predictedRef.current = [];
    }

    if (trailEnabled && trailStyle === 'os-sync' && check.allowed && presenterRef.current) {
      try {
        presenterRef.current.updateInkTrailStartPoint(e.nativeEvent, {
          color: activeTrailColour,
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
    visualPtsRef.current = [];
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
    visualPtsRef.current = [];
    schedulePaint();
  };

  return (
    <div className="space-y-3 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/35 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold">Trail line</div>
          <p className="text-[11px] text-[var(--ink-text-muted)]">
            Off by default. Visual-only trails (Hairline, Comet, Glow, Dots) are never saved and turn off in Performance mode.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={trailEnabled}
          onClick={() => onChange({ trailEnabled: !trailEnabled })}
          className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold ${
            trailEnabled
              ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)] text-white'
              : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)]'
          }`}
        >
          {trailEnabled ? 'On' : 'Off'}
        </button>
      </div>

      {/* Style picker */}
      <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="Trail style">
        {INK_TRAIL_STYLE_OPTIONS.map((opt) => {
          const active = trailStyle === opt.id;
          const osUnsupported = opt.id === 'os-sync' && !osInkSupported;
          const perfBlocked = opt.visualOnly && performanceMode;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={!trailEnabled}
              onClick={() => onChange({ trailEnabled: true, trailStyle: opt.id })}
              className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors disabled:opacity-50 ${
                active
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[var(--ink-text)]">
                <span>{opt.label}</span>
                {opt.visualOnly && (
                  <span className="text-[9px] font-normal text-[var(--ink-text-muted)]">
                    visual only
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[var(--ink-text-muted)]">
                {osUnsupported
                  ? 'Unavailable here (navigator.ink not supported).'
                  : perfBlocked
                    ? 'Off while Performance mode is enabled.'
                    : opt.description}
              </div>
            </button>
          );
        })}
      </div>

      {/* Length & Colour */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="text-[10px] font-semibold text-[var(--ink-text-muted)]">Length</div>
          <div className="grid grid-cols-3 gap-1">
            {INK_TRAIL_LENGTH_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={!trailEnabled}
                aria-pressed={trailLength === opt.id}
                title={opt.description}
                onClick={() => onChange({ trailLength: opt.id })}
                className={`rounded border px-2 py-1 text-[11px] font-medium disabled:opacity-50 ${
                  trailLength === opt.id
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] bg-[var(--ink-surface)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-[10px] font-semibold text-[var(--ink-text-muted)]">Colour</div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!trailEnabled}
              aria-pressed={trailColourMode === 'pen'}
              onClick={() => onChange({ trailColourMode: 'pen' })}
              className={`flex-1 rounded border px-2 py-1 text-[11px] font-medium disabled:opacity-50 ${
                trailColourMode === 'pen'
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                  : 'border-[var(--ink-border)] bg-[var(--ink-surface)]'
              }`}
            >
              Pen colour
            </button>
            <button
              type="button"
              disabled={!trailEnabled}
              aria-pressed={trailColourMode === 'custom'}
              onClick={() => onChange({ trailColourMode: 'custom' })}
              className={`flex-1 rounded border px-2 py-1 text-[11px] font-medium disabled:opacity-50 ${
                trailColourMode === 'custom'
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                  : 'border-[var(--ink-border)] bg-[var(--ink-surface)]'
              }`}
            >
              Custom
            </button>
            {trailColourMode === 'custom' && (
              <input
                type="color"
                value={trailColour || '#2253C8'}
                disabled={!trailEnabled}
                onChange={(e) => onChange({ trailColour: e.target.value })}
                aria-label="Custom trail colour"
                className="h-7 w-8 shrink-0 cursor-pointer rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] p-0.5"
              />
            )}
          </div>
        </div>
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
          onPointerCancel={clearActiveTrail}
          onPointerLeave={clearActiveTrail}
          style={{ touchAction: 'none' }}
          aria-label="Trail effect try-it drawing pad"
          className="block h-28 w-full cursor-default rounded-md border border-[var(--ink-border)] bg-white"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--ink-text-muted)]">
          <span>
            {!trailEnabled
              ? 'Active: Off (real pen points only).'
              : !eligibility.allowed
                ? `Active on this pen: Off (${eligibility.reason}).`
                : `Active: ${INK_TRAIL_STYLE_OPTIONS.find((o) => o.id === trailStyle)?.label ?? trailStyle} · ${trailLength}.`}
          </span>
        </div>
      </div>
    </div>
  );
};
