import type {
  CustomPenSettings,
  InkTrailMode,
  PenToolKind,
  StrokeInputType,
  WritingFeelConfig,
} from '../../types/inkdesk';
import { parseColourToRgb } from './inkRenderer';

export const MAX_NATURAL_PREDICTION_MS = 20;
export const GLOW_TRAIL_FADE_MS = 300;
export const MAX_PREDICTED_SCREEN_DIST_PX = 36;

export interface GlowTrailPoint {
  x: number;
  y: number;
  time: number;
  width: number;
}

export function resolveEffectiveTrailMode(feel: WritingFeelConfig): InkTrailMode {
  if (feel.trailMode) return feel.trailMode;
  if (feel.prediction === 'off' && !feel.delegatedInkTrail) return 'off';
  if (feel.prediction === 'off' && feel.delegatedInkTrail) return 'os-sync';
  return 'natural';
}

export function isPenTexturedOrTranslucent(
  tool: PenToolKind,
  opacity: number,
  customPen?: CustomPenSettings,
): boolean {
  if (tool === 'highlighter' || tool === 'pencil') return true;
  if (opacity < 0.99) return true;
  if (tool === 'custom' && customPen && customPen.texture !== 'none') return true;
  if (tool === 'custom' && customPen && customPen.opacity < 0.99) return true;
  return false;
}

export function isUniformWidthPen(
  tool: PenToolKind,
  inputType: StrokeInputType,
  pressureSensitivity: number,
  customPen?: CustomPenSettings,
): boolean {
  if (tool === 'fineliner') return true;
  if (tool === 'ballpoint' || tool === 'gel') {
    return inputType !== 'pen' || pressureSensitivity <= 0.05;
  }
  if (tool === 'custom' && customPen) {
    return (
      customPen.pressureResponse <= 0.05 ||
      Math.abs(customPen.maxWidthFactor - customPen.minWidthFactor) <= 0.05
    );
  }
  return false;
}

export function getTrailEligibility(
  mode: InkTrailMode,
  tool: PenToolKind,
  opacity: number,
  inputType: StrokeInputType,
  pressureSensitivity: number,
  performanceMode: boolean,
  customPen?: CustomPenSettings,
): { allowed: boolean; reason?: string } {
  if (mode === 'off') {
    return { allowed: false, reason: 'Trail is turned off' };
  }
  if (isPenTexturedOrTranslucent(tool, opacity, customPen)) {
    return {
      allowed: false,
      reason: 'Automatically turned off for textured or translucent pens',
    };
  }
  if (mode === 'glow' && performanceMode) {
    return {
      allowed: false,
      reason: 'Glow trail is automatically disabled in Performance mode',
    };
  }
  if (
    mode === 'os-sync' &&
    !isUniformWidthPen(tool, inputType, pressureSensitivity, customPen)
  ) {
    return {
      allowed: false,
      reason: 'OS sync requires an opaque, uniform-width pen',
    };
  }
  return { allowed: true };
}

export function getCurrentPressureDiameterPx(
  baseWidth: number,
  tool: PenToolKind,
  pressure: number,
  pressureSensitivity: number,
  inputType: StrokeInputType,
  zoom: number,
  customPen?: CustomPenSettings,
): number {
  const safeP = inputType === 'pen' ? Math.max(0.05, Math.min(1, pressure)) : 0.5;
  let factor = 1;
  if (tool === 'fineliner') {
    factor = 1;
  } else if (tool === 'ballpoint' || tool === 'gel') {
    const eff = inputType === 'pen' ? pressureSensitivity : 0;
    factor = 1 + (safeP - 0.5) * 0.35 * eff;
  } else if (tool === 'custom' && customPen) {
    const minF = customPen.minWidthFactor;
    const maxF = customPen.maxWidthFactor;
    const eff = inputType === 'pen' ? customPen.pressureResponse : 0;
    factor = minF + (maxF - minF) * (0.5 + (safeP - 0.5) * eff);
  }
  return Math.max(1, baseWidth * factor * zoom);
}

/**
 * Returns a softer, lighter tint of the pen colour for the transient Glow trail.
 */
export function getLighterGlowColour(hexOrCss: string): string {
  const [r, g, b] = parseColourToRgb(hexOrCss);
  const mix = (ch: number) => Math.round(ch + (255 - ch) * 0.45);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}
