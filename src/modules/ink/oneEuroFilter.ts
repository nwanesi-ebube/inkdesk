import type { PressureFeel } from '../../types/inkdesk';

/**
 * Lightweight low-pass filter with zero heap allocations per sample.
 */
class LowPassFilter {
  private y = 0;
  private initialized = false;

  reset(): void {
    this.initialized = false;
  }

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.y = value;
      this.initialized = true;
      return value;
    }
    this.y = alpha * value + (1 - alpha) * this.y;
    return this.y;
  }

  last(): number {
    return this.y;
  }

  hasLast(): boolean {
    return this.initialized;
  }
}

function smoothingFactor(te: number, cutoff: number): number {
  const r = 2 * Math.PI * cutoff * te;
  return r / (r + 1);
}

/**
 * One Euro Filter for 2D stylus coordinates.
 * High smoothing at slow speed removes hand wobble; high cutoff at fast speed
 * lets ink stay glued right behind the nib.
 */
export class OneEuroFilter2D {
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  private xFilter = new LowPassFilter();
  private yFilter = new LowPassFilter();
  private dxFilter = new LowPassFilter();
  private dyFilter = new LowPassFilter();
  private lastTimeMs: number | null = null;
  public outX = 0;
  public outY = 0;

  constructor(minCutoff = 1.6, beta = 0.045, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  configure(smoothing01: number): void {
    const s = Math.max(0, Math.min(1, smoothing01));
    // Lower minCutoff = smoother slow lines; higher beta = less lag when flicking fast
    this.minCutoff = 4.2 - s * 3.1; // 4.2 (minimal) .. 1.1 (silky smooth)
    this.beta = 0.08 - s * 0.045; // fast strokes always release smoothing
    this.dCutoff = 1.2;
  }

  reset(): void {
    this.xFilter.reset();
    this.yFilter.reset();
    this.dxFilter.reset();
    this.dyFilter.reset();
    this.lastTimeMs = null;
  }

  filter(x: number, y: number, timestampMs: number, enabled = true): void {
    if (!enabled) {
      this.outX = x;
      this.outY = y;
      return;
    }

    if (this.lastTimeMs === null) {
      this.lastTimeMs = timestampMs;
      this.outX = this.xFilter.filter(x, 1);
      this.outY = this.yFilter.filter(y, 1);
      this.dxFilter.filter(0, 1);
      this.dyFilter.filter(0, 1);
      return;
    }

    const te = Math.max(0.001, Math.min(0.1, (timestampMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = timestampMs;

    const dx = this.xFilter.hasLast() ? (x - this.xFilter.last()) / te : 0;
    const dy = this.yFilter.hasLast() ? (y - this.yFilter.last()) / te : 0;

    const aD = smoothingFactor(te, this.dCutoff);
    const edx = this.dxFilter.filter(dx, aD);
    const edy = this.dyFilter.filter(dy, aD);
    const speed = Math.hypot(edx, edy);

    const cutoff = this.minCutoff + this.beta * speed;
    const a = smoothingFactor(te, cutoff);

    this.outX = this.xFilter.filter(x, a);
    this.outY = this.yFilter.filter(y, a);
  }
}

/**
 * Applies the user's pressure feel curve to normalized stylus pressure (0..1).
 * Mouse & touch callers must NEVER pass through variable pressure; they stay at 0.5.
 */
export function applyPressureFeelCurve(
  rawPressure: number,
  feel: PressureFeel = 'medium',
): number {
  const p = Math.max(0.01, Math.min(1, Number.isFinite(rawPressure) ? rawPressure : 0.5));
  if (feel === 'soft') {
    return Math.pow(p, 0.58);
  }
  if (feel === 'firm') {
    return Math.pow(p, 1.55);
  }
  return p;
}
