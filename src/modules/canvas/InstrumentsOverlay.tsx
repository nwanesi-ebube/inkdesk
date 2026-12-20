import React, { useRef, useState } from 'react';
import { RotateCw, X } from 'lucide-react';
import { UNITS_PER_CM, UNITS_PER_MM } from '../../constants/app';
import type {
  CompassState,
  Point2D,
  ProtractorState,
  RulerState,
} from '../../types/inkdesk';
import {
  isNativeEditableContextTarget,
  isSecondaryOrBarrelPointerDown,
  type ContextMenuInputSource,
} from '../contextMenu';

export interface RulerEdgeGeometry {
  topStart: Point2D;
  topEnd: Point2D;
  bottomStart: Point2D;
  bottomEnd: Point2D;
  zeroTop: Point2D;
  zeroBottom: Point2D;
  unitX: number;
  unitY: number;
  markLengthUnits: number;
}

const RULER_HALF_H = 34; // ~0.9 cm half-height (total height ~68 page units)
const RULER_END_PAD = 16; // margin outside 0..length marks

export function getRulerGeometry(ruler: RulerState): RulerEdgeGeometry {
  const rad = (ruler.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const markLen = ruler.lengthCm * UNITS_PER_CM;
  const halfMark = markLen / 2;
  const halfBody = halfMark + RULER_END_PAD;

  const toPage = (lx: number, ly: number): Point2D => ({
    x: ruler.x + lx * cos - ly * sin,
    y: ruler.y + lx * sin + ly * cos,
  });

  return {
    topStart: toPage(-halfBody, -RULER_HALF_H),
    topEnd: toPage(halfBody, -RULER_HALF_H),
    bottomStart: toPage(-halfBody, RULER_HALF_H),
    bottomEnd: toPage(halfBody, RULER_HALF_H),
    zeroTop: toPage(-halfMark, -RULER_HALF_H),
    zeroBottom: toPage(-halfMark, RULER_HALF_H),
    unitX: cos,
    unitY: sin,
    markLengthUnits: markLen,
  };
}

export interface RulerSnapHit {
  point: Point2D;
  edge: 'top' | 'bottom';
  cmFromZero: number;
}

export function snapPointToRuler(
  ruler: RulerState,
  pt: Point2D,
  lockedEdge?: 'top' | 'bottom' | null,
  maxDistance = 20,
): RulerSnapHit | null {
  if (!ruler.visible) return null;
  const rad = (ruler.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - ruler.x;
  const dy = pt.y - ruler.y;

  // Transform point into ruler local coordinates
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;

  const halfMark = (ruler.lengthCm * UNITS_PER_CM) / 2;
  const halfBody = halfMark + RULER_END_PAD;

  if (lx < -halfBody - 10 || lx > halfBody + 10) return null;

  const clampedLx = Math.max(-halfBody, Math.min(halfBody, lx));
  const distTop = Math.abs(ly - -RULER_HALF_H);
  const distBottom = Math.abs(ly - RULER_HALF_H);

  let chosenEdge: 'top' | 'bottom' | null = lockedEdge ?? null;
  if (!chosenEdge) {
    if (distTop <= maxDistance && distTop <= distBottom) {
      chosenEdge = 'top';
    } else if (distBottom <= maxDistance) {
      chosenEdge = 'bottom';
    }
  }

  if (!chosenEdge) return null;

  const snapLy = chosenEdge === 'top' ? -RULER_HALF_H : RULER_HALF_H;
  const snapped: Point2D = {
    x: Math.round((ruler.x + clampedLx * cos - snapLy * sin) * 100) / 100,
    y: Math.round((ruler.y + clampedLx * sin + snapLy * cos) * 100) / 100,
  };

  return {
    point: snapped,
    edge: chosenEdge,
    cmFromZero: (clampedLx + halfMark) / UNITS_PER_CM,
  };
}

interface InstrumentsOverlayProps {
  zoom: number;
  ruler: RulerState;
  protractor: ProtractorState;
  compass: CompassState;
  isReadOnly: boolean;
  onRulerChange: (next: RulerState) => void;
  onProtractorChange: (next: ProtractorState) => void;
  onCompassChange: (next: CompassState) => void;
  onDrawProtractorRay: (
    start: Point2D,
    end: Point2D,
    includeBaseline: boolean,
    baselineEnd?: Point2D,
  ) => void;
  onDrawCompassArc: (
    center: Point2D,
    radiusUnits: number,
    startAngleDeg: number,
    endAngleDeg: number,
  ) => void;
  onOpenInstrumentContextMenu?: (
    instrument: 'ruler' | 'protractor' | 'compass',
    clientX: number,
    clientY: number,
    source: ContextMenuInputSource,
  ) => void;
}

export const InstrumentsOverlay: React.FC<InstrumentsOverlayProps> = ({
  zoom,
  ruler,
  protractor,
  compass,
  isReadOnly,
  onRulerChange,
  onProtractorChange,
  onCompassChange,
  onDrawProtractorRay,
  onDrawCompassArc,
  onOpenInstrumentContextMenu,
}) => {
  // Local UI state for exact angle / ray inputs
  const [rulerAngleInput, setRulerAngleInput] = useState<string | null>(null);
  const [protractorRayDeg, setProtractorRayDeg] = useState<number>(60);
  const [protractorDirection, setProtractorDirection] = useState<'ccw' | 'cw'>('ccw');
  const [compassRadiusInput, setCompassRadiusInput] = useState<string | null>(null);
  const [compassSweep, setCompassSweep] = useState<{
    startDeg: number;
    endDeg: number;
  } | null>(null);

  const dragRef = useRef<{
    kind:
      | 'ruler-move'
      | 'ruler-rotate'
      | 'protractor-move'
      | 'protractor-rotate'
      | 'protractor-ray'
      | 'compass-move'
      | 'compass-sweep';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    startAngleDeg: number;
    sweepStartDeg?: number;
    sweepLastDeg?: number;
    sweepAccumDeg?: number;
  } | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  const scheduleInstrumentLongPress = (
    instrument: 'ruler' | 'protractor' | 'compass',
    e: React.PointerEvent,
  ) => {
    if (e.pointerType !== 'touch' || !onOpenInstrumentContextMenu) return;
    clearLongPress();
    const clientX = e.clientX;
    const clientY = e.clientY;
    longPressOriginRef.current = { x: clientX, y: clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressOriginRef.current = null;
      dragRef.current = null;
      setCompassSweep(null);
      onOpenInstrumentContextMenu(instrument, clientX, clientY, 'touch');
    }, 500);
  };

  const cancelLongPressIfMoved = (e: React.PointerEvent) => {
    const orig = longPressOriginRef.current;
    if (orig && Math.hypot(e.clientX - orig.x, e.clientY - orig.y) > 8) {
      clearLongPress();
    }
  };

  const toPageDelta = (dxClient: number, dyClient: number) => ({
    dx: dxClient / zoom,
    dy: dyClient / zoom,
  });

  // ────────────────────── RULER CALCULATIONS ──────────────────────
  const rulerMarkLen = ruler.lengthCm * UNITS_PER_CM;
  const rulerBodyWidth = rulerMarkLen + RULER_END_PAD * 2;
  const rulerBodyHeight = RULER_HALF_H * 2;
  const mmCount = Math.round(ruler.lengthCm * 10);

  // ────────────────────── PROTRACTOR CALCULATIONS ──────────────────────
  const protR = protractor.radiusCm * UNITS_PER_CM;
  const protPad = 24;
  const protW = (protR + protPad) * 2;
  const protH = protR + protPad + 28;
  const protOx = protR + protPad;
  const protOy = protR + protPad;

  const computeProtractorRayEndpoints = (rayDeg: number, dir: 'ccw' | 'cw') => {
    const clamped = Math.max(0, Math.min(180, rayDeg));
    const localRad =
      dir === 'ccw' ? (-clamped * Math.PI) / 180 : (-(180 - clamped) * Math.PI) / 180;
    const baseRad = (protractor.angleDeg * Math.PI) / 180;
    const worldRayRad = baseRad + localRad;
    const worldBaseRad = dir === 'ccw' ? baseRad : baseRad + Math.PI;
    const rayLen = protR + 18;
    const origin: Point2D = { x: protractor.x, y: protractor.y };
    const rayEnd: Point2D = {
      x: Math.round((protractor.x + Math.cos(worldRayRad) * rayLen) * 100) / 100,
      y: Math.round((protractor.y + Math.sin(worldRayRad) * rayLen) * 100) / 100,
    };
    const baseEnd: Point2D = {
      x: Math.round((protractor.x + Math.cos(worldBaseRad) * protR) * 100) / 100,
      y: Math.round((protractor.y + Math.sin(worldBaseRad) * protR) * 100) / 100,
    };
    return { origin, rayEnd, baseEnd, localRad };
  };

  // ────────────────────── COMPASS CALCULATIONS ──────────────────────
  const compR = Math.max(10, compass.radiusCm * UNITS_PER_CM);
  const compArmRad = (compass.armAngleDeg * Math.PI) / 180;

  return (
    <div
      data-ink-layer="instruments"
      className="pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
    >
      {/* ══════════════════════ RULER ══════════════════════ */}
      {ruler.visible && (
        <div
          style={{
            left: `${ruler.x * zoom}px`,
            top: `${ruler.y * zoom}px`,
            width: `${rulerBodyWidth * zoom}px`,
            height: `${rulerBodyHeight * zoom}px`,
            transform: `translate(-50%, -50%) rotate(${ruler.angleDeg}deg)`,
          }}
          className="pointer-events-auto absolute touch-none"
          data-instrument="ruler"
          onContextMenu={(e) => {
            if (!onOpenInstrumentContextMenu || isNativeEditableContextTarget(e.target)) return;
            e.preventDefault();
            e.stopPropagation();
            onOpenInstrumentContextMenu('ruler', e.clientX, e.clientY, 'mouse');
          }}
          onPointerDown={(e) => {
            if (isSecondaryOrBarrelPointerDown(e)) return;
            if ((e.target as HTMLElement).closest('button, input, select')) return;
            e.stopPropagation();
            e.preventDefault();
            scheduleInstrumentLongPress('ruler', e);
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              kind: 'ruler-move',
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              originX: ruler.x,
              originY: ruler.y,
              startAngleDeg: ruler.angleDeg,
            };
          }}
          onPointerMove={(e) => {
            cancelLongPressIfMoved(e);
            const d = dragRef.current;
            if (!d || d.pointerId !== e.pointerId) return;
            e.stopPropagation();
            if (d.kind === 'ruler-move') {
              const delta = toPageDelta(e.clientX - d.startClientX, e.clientY - d.startClientY);
              onRulerChange({
                ...ruler,
                x: Math.round((d.originX + delta.dx) * 10) / 10,
                y: Math.round((d.originY + delta.dy) * 10) / 10,
              });
            } else if (d.kind === 'ruler-rotate') {
              const rect = e.currentTarget.parentElement!.getBoundingClientRect();
              const cx = rect.left + ruler.x * zoom;
              const cy = rect.top + ruler.y * zoom;
              let deg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
              if (e.shiftKey) deg = Math.round(deg / 15) * 15;
              else deg = Math.round(deg * 10) / 10;
              onRulerChange({ ...ruler, angleDeg: deg });
            }
          }}
          onPointerUp={(e) => {
            clearLongPress();
            if (dragRef.current?.pointerId === e.pointerId) {
              dragRef.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }
          }}
          onPointerCancel={(e) => {
            clearLongPress();
            if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
          }}
        >
          <svg
            viewBox={`0 0 ${rulerBodyWidth} ${rulerBodyHeight}`}
            className="h-full w-full cursor-move drop-shadow-md"
          >
            <rect
              x={0.75}
              y={0.75}
              width={rulerBodyWidth - 1.5}
              height={rulerBodyHeight - 1.5}
              rx={5}
              fill="rgba(255, 252, 242, 0.88)"
              stroke="#1E293B"
              strokeWidth={1.3}
            />
            {/* Top & bottom millimeter/centimeter ticks */}
            {Array.from({ length: mmCount + 1 }, (_, mm) => {
              const x = RULER_END_PAD + mm * UNITS_PER_MM;
              const isCm = mm % 10 === 0;
              const isHalf = mm % 5 === 0 && !isCm;
              const tickLen = isCm ? 15 : isHalf ? 10 : 5.5;
              return (
                <g key={mm}>
                  <line
                    x1={x}
                    y1={1}
                    x2={x}
                    y2={1 + tickLen}
                    stroke="#0F172A"
                    strokeWidth={isCm ? 1.2 : 0.75}
                  />
                  <line
                    x1={x}
                    y1={rulerBodyHeight - 1}
                    x2={x}
                    y2={rulerBodyHeight - 1 - tickLen}
                    stroke="#0F172A"
                    strokeWidth={isCm ? 1.2 : 0.75}
                  />
                  {isCm && (
                    <text
                      x={x}
                      y={26}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill="#1E293B"
                    >
                      {mm / 10}
                    </text>
                  )}
                </g>
              );
            })}
            <text
              x={rulerBodyWidth - RULER_END_PAD - 14}
              y={rulerBodyHeight / 2 + 4}
              fontSize="8.5"
              fontWeight="600"
              fill="#64748B"
            >
              cm
            </text>
          </svg>

          {/* Left & Right Rotate Handles */}
          <button
            type="button"
            title="Drag to rotate ruler (hold Shift for 15° steps)"
            aria-label="Rotate ruler"
            onPointerDown={(e) => {
              if (isSecondaryOrBarrelPointerDown(e)) return;
              e.stopPropagation();
              e.preventDefault();
              const container = e.currentTarget.parentElement!;
              container.setPointerCapture(e.pointerId);
              dragRef.current = {
                kind: 'ruler-rotate',
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                originX: ruler.x,
                originY: ruler.y,
                startAngleDeg: ruler.angleDeg,
              };
            }}
            className="absolute top-1/2 -right-3 flex h-6 w-6 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border border-slate-700 bg-white text-slate-800 shadow-sm hover:bg-blue-50"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>

          {/* Compact Control Pill centered inside ruler */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-md border border-slate-300 bg-white/95 px-2 py-0.5 text-[11px] text-slate-800 shadow-xs"
          >
            <label className="flex items-center gap-1 font-medium">
              <span className="text-slate-500">Angle</span>
              <input
                type="number"
                step={0.5}
                value={rulerAngleInput ?? String(Math.round(ruler.angleDeg * 10) / 10)}
                onFocus={(e) => setRulerAngleInput(e.target.value)}
                onChange={(e) => {
                  setRulerAngleInput(e.target.value);
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val)) {
                    onRulerChange({ ...ruler, angleDeg: val });
                  }
                }}
                onBlur={() => setRulerAngleInput(null)}
                aria-label="Ruler angle in degrees"
                className="w-14 rounded border border-slate-300 px-1 py-0.5 text-center tabular-nums focus:border-blue-600 focus:outline-none"
              />
              <span>°</span>
            </label>
            <span className="text-slate-300">|</span>
            <label className="flex items-center gap-1 font-medium">
              <span className="text-slate-500">Len</span>
              <select
                value={ruler.lengthCm}
                onChange={(e) =>
                  onRulerChange({ ...ruler, lengthCm: parseInt(e.target.value, 10) })
                }
                aria-label="Ruler length in cm"
                className="rounded border border-slate-300 bg-white px-1 py-0.5 text-[11px] tabular-nums"
              >
                {[10, 15, 20, 25, 30].map((cm) => (
                  <option key={cm} value={cm}>
                    {cm} cm
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => onRulerChange({ ...ruler, visible: false })}
              title="Hide ruler"
              aria-label="Hide ruler"
              className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════ PROTRACTOR ══════════════════════ */}
      {protractor.visible && (() => {
        const rayPreview = computeProtractorRayEndpoints(protractorRayDeg, protractorDirection);
        const rxLocal = Math.cos(rayPreview.localRad) * protR;
        const ryLocal = Math.sin(rayPreview.localRad) * protR;

        return (
          <div
            style={{
              left: `${protractor.x * zoom}px`,
              top: `${protractor.y * zoom}px`,
              width: `${protW * zoom}px`,
              height: `${protH * zoom}px`,
              transform: `translate(${-protOx * zoom}px, ${-protOy * zoom}px) rotate(${protractor.angleDeg}deg)`,
              transformOrigin: `${protOx * zoom}px ${protOy * zoom}px`,
            }}
            className="pointer-events-auto absolute touch-none"
            data-instrument="protractor"
            onContextMenu={(e) => {
              if (!onOpenInstrumentContextMenu || isNativeEditableContextTarget(e.target)) return;
              e.preventDefault();
              e.stopPropagation();
              onOpenInstrumentContextMenu('protractor', e.clientX, e.clientY, 'mouse');
            }}
            onPointerDown={(e) => {
              if (isSecondaryOrBarrelPointerDown(e)) return;
              if ((e.target as HTMLElement).closest('button, input, select')) return;
              e.stopPropagation();
              e.preventDefault();
              scheduleInstrumentLongPress('protractor', e);
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = {
                kind: 'protractor-move',
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                originX: protractor.x,
                originY: protractor.y,
                startAngleDeg: protractor.angleDeg,
              };
            }}
            onPointerMove={(e) => {
              cancelLongPressIfMoved(e);
              const d = dragRef.current;
              if (!d || d.pointerId !== e.pointerId) return;
              e.stopPropagation();
              if (d.kind === 'protractor-move') {
                const delta = toPageDelta(e.clientX - d.startClientX, e.clientY - d.startClientY);
                onProtractorChange({
                  ...protractor,
                  x: Math.round((d.originX + delta.dx) * 10) / 10,
                  y: Math.round((d.originY + delta.dy) * 10) / 10,
                });
              } else if (d.kind === 'protractor-rotate') {
                const rect = e.currentTarget.parentElement!.getBoundingClientRect();
                const cx = rect.left + protractor.x * zoom;
                const cy = rect.top + protractor.y * zoom;
                let deg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
                if (e.shiftKey) deg = Math.round(deg / 15) * 15;
                else deg = Math.round(deg * 10) / 10;
                onProtractorChange({ ...protractor, angleDeg: deg });
              } else if (d.kind === 'protractor-ray') {
                const rect = e.currentTarget.parentElement!.getBoundingClientRect();
                const cx = rect.left + protractor.x * zoom;
                const cy = rect.top + protractor.y * zoom;
                const worldDeg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
                // Convert world angle relative to protractor orientation
                let relCCW = -(worldDeg - protractor.angleDeg);
                relCCW = ((relCCW % 360) + 360) % 360;
                if (relCCW > 180 && relCCW < 270) relCCW = 180;
                if (relCCW >= 270) relCCW = 0;
                const displayDeg =
                  protractorDirection === 'ccw' ? relCCW : 180 - relCCW;
                setProtractorRayDeg(Math.round(displayDeg));
              }
            }}
            onPointerUp={(e) => {
              clearLongPress();
              if (dragRef.current?.pointerId === e.pointerId) {
                dragRef.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }
            }}
            onPointerCancel={(e) => {
              clearLongPress();
              if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
            }}
          >
            <svg
              viewBox={`0 0 ${protW} ${protH}`}
              className="h-full w-full cursor-move drop-shadow-md"
            >
              {/* Semi-circular acrylic body */}
              <path
                d={`M ${protOx - protR} ${protOy} A ${protR} ${protR} 0 0 1 ${protOx + protR} ${protOy} L ${protOx + protR} ${protOy + 18} L ${protOx - protR} ${protOy + 18} Z`}
                fill="rgba(241, 247, 255, 0.84)"
                stroke="#1E293B"
                strokeWidth={1.4}
              />
              {/* Baseline & origin crosshair */}
              <line
                x1={protOx - protR}
                y1={protOy}
                x2={protOx + protR}
                y2={protOy}
                stroke="#1E293B"
                strokeWidth={1}
              />
              <circle cx={protOx} cy={protOy} r={3.5} fill="#2253C8" />

              {/* Degree ticks 0..180 (outer CCW, inner CW) */}
              {Array.from({ length: 181 }, (_, deg) => {
                const rad = (-deg * Math.PI) / 180;
                const isMajor = deg % 10 === 0;
                const isMid = deg % 5 === 0 && !isMajor;
                if (!isMajor && !isMid && deg % 2 !== 0) return null;
                const tickLen = isMajor ? 14 : isMid ? 9 : 5;
                const x1 = protOx + Math.cos(rad) * protR;
                const y1 = protOy + Math.sin(rad) * protR;
                const x2 = protOx + Math.cos(rad) * (protR - tickLen);
                const y2 = protOy + Math.sin(rad) * (protR - tickLen);

                const outerTx = protOx + Math.cos(rad) * (protR - 23);
                const outerTy = protOy + Math.sin(rad) * (protR - 23);
                const innerTx = protOx + Math.cos(rad) * (protR - 37);
                const innerTy = protOy + Math.sin(rad) * (protR - 37);

                return (
                  <g key={deg}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#0F172A"
                      strokeWidth={isMajor ? 1.2 : 0.65}
                    />
                    {isMajor && (
                      <>
                        <text
                          x={outerTx}
                          y={outerTy + 3}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="600"
                          fill="#1E293B"
                        >
                          {deg}
                        </text>
                        {deg !== 90 && (
                          <text
                            x={innerTx}
                            y={innerTy + 3}
                            textAnchor="middle"
                            fontSize="7.5"
                            fontWeight="500"
                            fill="#2253C8"
                          >
                            {180 - deg}
                          </text>
                        )}
                      </>
                    )}
                  </g>
                );
              })}

              {/* Interactive Ray Guide Line */}
              <line
                x1={protOx}
                y1={protOy}
                x2={protOx + rxLocal}
                y2={protOy + ryLocal}
                stroke="#EA580C"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              <circle
                cx={protOx + rxLocal}
                cy={protOy + ryLocal}
                r={7}
                fill="#EA580C"
                stroke="#FFFFFF"
                strokeWidth={1.5}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  if (isSecondaryOrBarrelPointerDown(e)) return;
                  e.stopPropagation();
                  e.preventDefault();
                  const container = e.currentTarget.closest('div')!;
                  container.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    kind: 'protractor-ray',
                    pointerId: e.pointerId,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    originX: protractor.x,
                    originY: protractor.y,
                    startAngleDeg: protractor.angleDeg,
                  };
                }}
              />
            </svg>

            {/* Rotation handle on right baseline */}
            <button
              type="button"
              title="Rotate protractor"
              aria-label="Rotate protractor"
              onPointerDown={(e) => {
                if (isSecondaryOrBarrelPointerDown(e)) return;
                e.stopPropagation();
                e.preventDefault();
                const container = e.currentTarget.parentElement!;
                container.setPointerCapture(e.pointerId);
                dragRef.current = {
                  kind: 'protractor-rotate',
                  pointerId: e.pointerId,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  originX: protractor.x,
                  originY: protractor.y,
                  startAngleDeg: protractor.angleDeg,
                };
              }}
              className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border border-slate-700 bg-white text-slate-800 shadow-sm hover:bg-blue-50"
              style={{
                left: `${(protOx + protR) * zoom}px`,
                top: `${protOy * zoom}px`,
              }}
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>

            {/* Protractor Controls Bar */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: `${protOx * zoom}px`,
                top: `${(protOy + 18) * zoom}px`,
              }}
              className="absolute mt-1 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-slate-300 bg-white/95 px-2.5 py-1 text-[11px] whitespace-nowrap text-slate-800 shadow-md"
            >
              <label className="flex items-center gap-1 font-medium">
                <span className="text-slate-500">Ray</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  step={1}
                  value={protractorRayDeg}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) {
                      setProtractorRayDeg(Math.max(0, Math.min(180, v)));
                    }
                  }}
                  aria-label="Protractor ray angle"
                  className="w-12 rounded border border-slate-300 px-1 py-0.5 text-center tabular-nums focus:border-blue-600 focus:outline-none"
                />
                <span>°</span>
              </label>

              <button
                type="button"
                onClick={() =>
                  setProtractorDirection((d) => (d === 'ccw' ? 'cw' : 'ccw'))
                }
                title="Switch outer/inner scale direction"
                className="rounded border border-slate-300 px-1.5 py-0.5 font-medium hover:bg-slate-100"
              >
                {protractorDirection === 'ccw' ? 'Right 0°' : 'Left 0°'}
              </button>

              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  const geom = computeProtractorRayEndpoints(
                    protractorRayDeg,
                    protractorDirection,
                  );
                  onDrawProtractorRay(geom.origin, geom.rayEnd, false);
                }}
                className="rounded bg-[#2253C8] px-2 py-0.5 font-semibold text-white hover:opacity-90 disabled:opacity-40"
              >
                Draw ray
              </button>

              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  const geom = computeProtractorRayEndpoints(
                    protractorRayDeg,
                    protractorDirection,
                  );
                  onDrawProtractorRay(geom.origin, geom.rayEnd, true, geom.baseEnd);
                }}
                title="Draw both baseline and ray"
                className="rounded border border-[#2253C8] px-2 py-0.5 font-semibold text-[#2253C8] hover:bg-blue-50 disabled:opacity-40"
              >
                Draw angle
              </button>

              <button
                type="button"
                onClick={() => onProtractorChange({ ...protractor, visible: false })}
                aria-label="Hide protractor"
                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* ══════════════════════ COMPASS ══════════════════════ */}
      {compass.visible && (
        <div
          style={{
            left: `${compass.x * zoom}px`,
            top: `${compass.y * zoom}px`,
          }}
          className="pointer-events-none absolute"
        >
          {/* SVG showing radius guide + sweep preview */}
          <svg
            width={(compR * 2 + 40) * zoom}
            height={(compR * 2 + 40) * zoom}
            viewBox={`${-compR - 20} ${-compR - 20} ${compR * 2 + 40} ${compR * 2 + 40}`}
            style={{
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-none block overflow-visible"
          >
            {/* Dashed circle guide showing exact radius */}
            <circle
              cx={0}
              cy={0}
              r={compR}
              fill="none"
              stroke="#2253C8"
              strokeOpacity={0.35}
              strokeWidth={1.2}
              strokeDasharray="5 4"
            />
            {/* Active sweep preview */}
            {compassSweep && (() => {
              const s = compassSweep.startDeg;
              const e = compassSweep.endDeg;
              const diff = e - s;
              if (Math.abs(diff) >= 358) {
                return (
                  <circle
                    cx={0}
                    cy={0}
                    r={compR}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth={2.5}
                  />
                );
              }
              const sRad = (s * Math.PI) / 180;
              const eRad = (e * Math.PI) / 180;
              const x1 = Math.cos(sRad) * compR;
              const y1 = Math.sin(sRad) * compR;
              const x2 = Math.cos(eRad) * compR;
              const y2 = Math.sin(eRad) * compR;
              const largeArc = Math.abs(diff) > 180 ? 1 : 0;
              const sweepFlag = diff >= 0 ? 1 : 0;
              return (
                <path
                  d={`M ${x1} ${y1} A ${compR} ${compR} 0 ${largeArc} ${sweepFlag} ${x2} ${y2}`}
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              );
            })()}
            {/* Compass rigid arm from center pin to pencil nib */}
            <line
              x1={0}
              y1={0}
              x2={Math.cos(compArmRad) * compR}
              y2={Math.sin(compArmRad) * compR}
              stroke="#0F172A"
              strokeWidth={3}
              strokeLinecap="round"
            />
            <text
              x={(Math.cos(compArmRad) * compR) / 2}
              y={(Math.sin(compArmRad) * compR) / 2 - 8}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#1E293B"
            >
              {compass.radiusCm.toFixed(1)} cm
            </text>
          </svg>

          {/* Center Pin Handle (drag to move compass center) */}
          <div
            data-instrument="compass"
            title="Drag to move compass center (right-click for options)"
            onContextMenu={(e) => {
              if (!onOpenInstrumentContextMenu) return;
              e.preventDefault();
              e.stopPropagation();
              onOpenInstrumentContextMenu('compass', e.clientX, e.clientY, 'mouse');
            }}
            onPointerDown={(e) => {
              if (isSecondaryOrBarrelPointerDown(e)) return;
              e.stopPropagation();
              e.preventDefault();
              scheduleInstrumentLongPress('compass', e);
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = {
                kind: 'compass-move',
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                originX: compass.x,
                originY: compass.y,
                startAngleDeg: compass.armAngleDeg,
              };
            }}
            onPointerMove={(e) => {
              cancelLongPressIfMoved(e);
              const d = dragRef.current;
              if (!d || d.pointerId !== e.pointerId || d.kind !== 'compass-move') return;
              e.stopPropagation();
              const delta = toPageDelta(e.clientX - d.startClientX, e.clientY - d.startClientY);
              onCompassChange({
                ...compass,
                x: Math.round((d.originX + delta.dx) * 10) / 10,
                y: Math.round((d.originY + delta.dy) * 10) / 10,
              });
            }}
            onPointerUp={(e) => {
              clearLongPress();
              if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
            }}
            onPointerCancel={() => clearLongPress()}
            className="pointer-events-auto absolute top-0 left-0 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-move items-center justify-center rounded-full border-2 border-slate-900 bg-white shadow-md"
          >
            <div className="h-2.5 w-2.5 rounded-full bg-red-600" />
          </div>

          {/* Pencil Nib Handle (drag around center to draw arc or circle) */}
          <div
            data-instrument="compass"
            title="Drag around center to sweep and draw an arc"
            onContextMenu={(e) => {
              if (!onOpenInstrumentContextMenu) return;
              e.preventDefault();
              e.stopPropagation();
              onOpenInstrumentContextMenu('compass', e.clientX, e.clientY, 'mouse');
            }}
            onPointerDown={(e) => {
              if (isSecondaryOrBarrelPointerDown(e)) return;
              if (isReadOnly) return;
              e.stopPropagation();
              e.preventDefault();
              scheduleInstrumentLongPress('compass', e);
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = {
                kind: 'compass-sweep',
                pointerId: e.pointerId,
                startClientX: e.clientX,
                startClientY: e.clientY,
                originX: compass.x,
                originY: compass.y,
                startAngleDeg: compass.armAngleDeg,
                sweepStartDeg: compass.armAngleDeg,
                sweepLastDeg: compass.armAngleDeg,
                sweepAccumDeg: 0,
              };
              setCompassSweep({
                startDeg: compass.armAngleDeg,
                endDeg: compass.armAngleDeg,
              });
            }}
            onPointerMove={(e) => {
              cancelLongPressIfMoved(e);
              const d = dragRef.current;
              if (!d || d.pointerId !== e.pointerId || d.kind !== 'compass-sweep') return;
              e.stopPropagation();
              const parentRect = e.currentTarget.parentElement!.parentElement!.getBoundingClientRect();
              const cx = parentRect.left + compass.x * zoom;
              const cy = parentRect.top + compass.y * zoom;
              const rawDeg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
              let step = rawDeg - (d.sweepLastDeg ?? rawDeg);
              if (step > 180) step -= 360;
              if (step < -180) step += 360;
              d.sweepLastDeg = rawDeg;
              d.sweepAccumDeg = Math.max(-360, Math.min(360, (d.sweepAccumDeg ?? 0) + step));
              const startDeg = d.sweepStartDeg ?? 0;
              const endDeg = startDeg + d.sweepAccumDeg;
              setCompassSweep({ startDeg, endDeg });
              onCompassChange({ ...compass, armAngleDeg: rawDeg });
            }}
            onPointerUp={(e) => {
              clearLongPress();
              const d = dragRef.current;
              if (!d || d.pointerId !== e.pointerId || d.kind !== 'compass-sweep') return;
              e.stopPropagation();
              dragRef.current = null;
              const sweep = compassSweep;
              setCompassSweep(null);
              if (sweep && Math.abs(sweep.endDeg - sweep.startDeg) >= 5) {
                const isFull = Math.abs(sweep.endDeg - sweep.startDeg) >= 350;
                onDrawCompassArc(
                  { x: compass.x, y: compass.y },
                  compR,
                  isFull ? 0 : Math.min(sweep.startDeg, sweep.endDeg),
                  isFull ? 360 : Math.max(sweep.startDeg, sweep.endDeg),
                );
              }
            }}
            onPointerCancel={() => {
              clearLongPress();
              dragRef.current = null;
              setCompassSweep(null);
            }}
            style={{
              left: `${Math.cos(compArmRad) * compR * zoom}px`,
              top: `${Math.sin(compArmRad) * compR * zoom}px`,
            }}
            className="pointer-events-auto absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-crosshair items-center justify-center rounded-full border-2 border-white bg-[#2253C8] text-[10px] font-bold text-white shadow-md"
          >
            ✎
          </div>

          {/* Compass Control Bar */}
          <div
            data-instrument="compass"
            onContextMenu={(e) => {
              if (!onOpenInstrumentContextMenu || isNativeEditableContextTarget(e.target)) return;
              e.preventDefault();
              e.stopPropagation();
              onOpenInstrumentContextMenu('compass', e.clientX, e.clientY, 'mouse');
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute top-6 left-0 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-slate-300 bg-white/95 px-2.5 py-1 text-[11px] whitespace-nowrap text-slate-800 shadow-md"
          >
            <label className="flex items-center gap-1 font-medium">
              <span className="text-slate-500">Radius</span>
              <input
                type="number"
                min={0.5}
                max={15}
                step={0.1}
                value={compassRadiusInput ?? compass.radiusCm.toFixed(1)}
                onFocus={(e) => setCompassRadiusInput(e.target.value)}
                onChange={(e) => {
                  setCompassRadiusInput(e.target.value);
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val >= 0.3 && val <= 20) {
                    onCompassChange({ ...compass, radiusCm: val });
                  }
                }}
                onBlur={() => setCompassRadiusInput(null)}
                aria-label="Compass radius in cm"
                className="w-14 rounded border border-slate-300 px-1 py-0.5 text-center tabular-nums focus:border-blue-600 focus:outline-none"
              />
              <span>cm</span>
            </label>

            <button
              type="button"
              disabled={isReadOnly}
              onClick={() =>
                onDrawCompassArc(
                  { x: compass.x, y: compass.y },
                  compR,
                  0,
                  360,
                )
              }
              className="rounded bg-[#2253C8] px-2 py-0.5 font-semibold text-white hover:opacity-90 disabled:opacity-40"
            >
              Draw circle
            </button>

            <button
              type="button"
              onClick={() => onCompassChange({ ...compass, visible: false })}
              aria-label="Hide compass"
              className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
