import React, { useRef, useState } from 'react';
import type { PressureFeel } from '../../types/inkdesk';
import { applyPressureFeelCurve } from './oneEuroFilter';

interface PressureTestPadProps {
  feel: PressureFeel;
  colour: string;
}

export const PressureTestPad: React.FC<PressureTestPadProps> = ({ feel, colour }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const [livePressure, setLivePressure] = useState(0);
  const [lastPointerType, setLastPointerType] = useState<'pen' | 'mouse' | 'touch' | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    lastRef.current = { x, y };

    const pType = (e.pointerType || 'mouse') as 'pen' | 'mouse' | 'touch';
    setLastPointerType(pType);
    const effP =
      pType === 'pen'
        ? applyPressureFeelCurve(e.pressure && e.pressure > 0 ? e.pressure : 0.5, feel)
        : 0.5;
    setLivePressure(effP);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const prev = lastRef.current;
    if (!canvas || !prev) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const pType = (e.pointerType || 'mouse') as 'pen' | 'mouse' | 'touch';
    const effP =
      pType === 'pen'
        ? applyPressureFeelCurve(e.pressure && e.pressure > 0 ? e.pressure : 0.5, feel)
        : 0.5;
    setLivePressure(effP);

    ctx.save();
    ctx.strokeStyle = colour || '#17233F';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = pType === 'pen' ? 1.2 + effP * 9.5 : 3.2;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();

    lastRef.current = { x, y };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false;
    lastRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setLivePressure(0);
  };

  return (
    <div className="space-y-2 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold">Test your pen</div>
          <div className="text-[11px] text-[var(--ink-text-muted)]">
            {lastPointerType === 'mouse'
              ? 'Mouse input detected — constant thickness (pressure disabled).'
              : lastPointerType === 'touch'
                ? 'Touch input detected — constant thickness (pressure disabled).'
                : lastPointerType === 'pen'
                  ? `Stylus live pressure (${feel} curve)`
                  : 'Draw below with your stylus to test pressure feel.'}
          </div>
        </div>
        <button
          type="button"
          onClick={clearPad}
          className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
        >
          Clear pad
        </button>
      </div>

      <canvas
        ref={canvasRef}
        width={520}
        height={110}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: 'none' }}
        aria-label="Test your pen pressure pad"
        className="h-[110px] w-full cursor-crosshair rounded-lg border border-[var(--ink-border)] bg-white"
      />

      <div className="flex items-center gap-2 text-[11px]">
        <span className="w-20 font-medium text-[var(--ink-text-muted)]">Pressure</span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-[var(--ink-accent)] transition-[width] duration-75"
            style={{ width: `${Math.round(livePressure * 100)}%` }}
          />
        </div>
        <span className="w-10 text-right font-mono tabular-nums font-semibold">
          {Math.round(livePressure * 100)}%
        </span>
      </div>
    </div>
  );
};
