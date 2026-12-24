import { DEFAULT_WRITING_FEEL } from '../../constants/app';
import type {
  CustomPenSettings,
  InkTrailLength,
  InkTrailMode,
  InkTrailStyle,
  PenToolKind,
  StrokeInputType,
  WritingFeelConfig,
  WritingFeelPreset,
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

export interface ResolvedTrailConfig {
  enabled: boolean;
  style: InkTrailStyle;
  length: InkTrailLength;
  colourMode: 'pen' | 'custom';
  customColour: string;
}

export function isDelegatedInkSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { ink?: { requestPresenter?: unknown } };
  return Boolean(nav.ink && typeof nav.ink.requestPresenter === 'function');
}

export function isVisualOnlyTrailStyle(style: InkTrailStyle): boolean {
  return style === 'hairline' || style === 'comet' || style === 'glow' || style === 'dots';
}

export function getTrailFadeDurationMs(length: InkTrailLength): number {
  if (length === 'long') return 520;
  if (length === 'medium') return 300;
  return 180;
}

export function getTrailPredictionLimits(length: InkTrailLength): {
  maxMs: number;
  maxDistPx: number;
  maxCount: number;
} {
  if (length === 'long') return { maxMs: 32, maxDistPx: 54, maxCount: 3 };
  if (length === 'medium') return { maxMs: 20, maxDistPx: 36, maxCount: 2 };
  return { maxMs: 14, maxDistPx: 24, maxCount: 1 };
}

export function getTrailHairlineLengthPx(length: InkTrailLength): number {
  if (length === 'long') return 56;
  if (length === 'medium') return 34;
  return 18;
}

export function getTrailDotMaxCount(length: InkTrailLength): number {
  if (length === 'long') return 20;
  if (length === 'medium') return 12;
  return 6;
}

export function getTrailCometMaxCount(length: InkTrailLength): number {
  if (length === 'long') return 48;
  if (length === 'medium') return 28;
  return 16;
}

export function mapStyleToLegacyTrailMode(enabled: boolean, style: InkTrailStyle): InkTrailMode {
  if (!enabled) return 'off';
  if (style === 'os-sync') return 'os-sync';
  if (style === 'glow' || style === 'comet' || style === 'dots' || style === 'hairline') {
    return 'glow';
  }
  return 'natural';
}

export function normalizeWritingFeel(raw?: Partial<WritingFeelConfig> | null): WritingFeelConfig {
  if (!raw) return { ...DEFAULT_WRITING_FEEL };

  const preset: WritingFeelPreset =
    raw.preset === 'fastest'
      ? 'fast'
      : raw.preset === 'reference' ||
          raw.preset === 'natural' ||
          raw.preset === 'fast' ||
          raw.preset === 'smooth' ||
          raw.preset === 'custom'
        ? raw.preset
        : DEFAULT_WRITING_FEEL.preset;

  // Determine trailEnabled (defaults to OFF for safety and matching reference panel)
  let trailEnabled: boolean;
  if (typeof raw.trailEnabled === 'boolean') {
    trailEnabled = raw.trailEnabled;
  } else if (raw.trailMode === 'glow' || raw.trailMode === 'os-sync') {
    trailEnabled = true;
  } else if (raw.trailMode === 'natural' && raw.preset === 'custom') {
    trailEnabled = true;
  } else {
    trailEnabled = false;
  }

  let trailStyle: InkTrailStyle = raw.trailStyle ?? 'match-ink';
  if (!raw.trailStyle && raw.trailMode) {
    if (raw.trailMode === 'os-sync') trailStyle = 'os-sync';
    else if (raw.trailMode === 'glow') trailStyle = 'glow';
    else trailStyle = 'match-ink';
  }

  const trailLength: InkTrailLength =
    raw.trailLength === 'short' || raw.trailLength === 'medium' || raw.trailLength === 'long'
      ? raw.trailLength
      : DEFAULT_WRITING_FEEL.trailLength;

  const trailColourMode: 'pen' | 'custom' = raw.trailColourMode === 'custom' ? 'custom' : 'pen';
  const trailColour = raw.trailColour || DEFAULT_WRITING_FEEL.trailColour;

  return {
    ...DEFAULT_WRITING_FEEL,
    ...raw,
    preset,
    penTipMarker: raw.penTipMarker ?? DEFAULT_WRITING_FEEL.penTipMarker,
    trailEnabled,
    trailStyle,
    trailLength,
    trailColourMode,
    trailColour,
    trailMode: mapStyleToLegacyTrailMode(trailEnabled, trailStyle),
    prediction: trailEnabled && trailStyle === 'match-ink' ? raw.prediction ?? 'light' : raw.prediction === 'off' ? 'off' : trailEnabled && trailStyle === 'match-ink' ? raw.prediction ?? 'light' : 'off',
    delegatedInkTrail: trailEnabled && trailStyle === 'os-sync',
  };
}

export function resolveTrailConfig(feel: WritingFeelConfig): ResolvedTrailConfig {
  const enabled =
    typeof feel.trailEnabled === 'boolean'
      ? feel.trailEnabled
      : feel.trailMode === 'natural' || feel.trailMode === 'os-sync' || feel.trailMode === 'glow';
  const style: InkTrailStyle =
    feel.trailStyle ??
    (feel.trailMode === 'os-sync'
      ? 'os-sync'
      : feel.trailMode === 'glow'
        ? 'glow'
        : 'match-ink');
  const length: InkTrailLength =
    feel.trailLength === 'short' || feel.trailLength === 'medium' || feel.trailLength === 'long'
      ? feel.trailLength
      : 'short';
  return {
    enabled,
    style,
    length,
    colourMode: feel.trailColourMode === 'custom' ? 'custom' : 'pen',
    customColour: feel.trailColour || '#2253C8',
  };
}

export function resolveTrailColour(feel: WritingFeelConfig, penColour: string): string {
  const cfg = resolveTrailConfig(feel);
  if (cfg.colourMode === 'custom' && cfg.customColour) {
    return cfg.customColour;
  }
  return penColour;
}

export function resolveEffectiveTrailMode(feel: WritingFeelConfig): InkTrailMode {
  const cfg = resolveTrailConfig(feel);
  return mapStyleToLegacyTrailMode(cfg.enabled, cfg.style);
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

export function getTrailStyleEligibility(
  enabled: boolean,
  style: InkTrailStyle,
  tool: PenToolKind,
  opacity: number,
  inputType: StrokeInputType,
  pressureSensitivity: number,
  performanceMode: boolean,
  customPen?: CustomPenSettings,
): { allowed: boolean; reason?: string } {
  if (!enabled) {
    return { allowed: false, reason: 'Trail is turned off' };
  }
  if (isVisualOnlyTrailStyle(style)) {
    if (performanceMode) {
      return {
        allowed: false,
        reason: 'Visual-only trails are turned off in Performance mode',
      };
    }
    return { allowed: true };
  }
  if (isPenTexturedOrTranslucent(tool, opacity, customPen)) {
    return {
      allowed: false,
      reason: 'Automatically turned off for textured or translucent pens',
    };
  }
  if (style === 'os-sync') {
    if (!isDelegatedInkSupported()) {
      return {
        allowed: false,
        reason: 'OS delegated ink trail (navigator.ink) is not supported on this device/browser',
      };
    }
    if (!isUniformWidthPen(tool, inputType, pressureSensitivity, customPen)) {
      return {
        allowed: false,
        reason: 'OS sync requires an opaque, uniform-width pen',
      };
    }
  }
  return { allowed: true };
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
      reason: 'Visual-only trails are automatically disabled in Performance mode',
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

export function formatFeelPresetLabel(preset: WritingFeelPreset): string {
  if (preset === 'reference') return 'Same as reference panel';
  if (preset === 'natural') return 'Natural';
  if (preset === 'fast' || preset === 'fastest') return 'Fast';
  if (preset === 'smooth') return 'Smooth';
  return 'Custom';
}
