import type { StrokePoint } from '../../types/inkdesk';

/**
 * Preallocated typed-array ring/growable buffer for active stroke samples.
 * Avoids allocating JS objects on every pointerrawupdate / coalesced sample.
 */
export class StrokePointBuffer {
  public x: Float64Array;
  public y: Float64Array;
  public pressure: Float32Array;
  public tiltX: Float32Array;
  public tiltY: Float32Array;
  public twist: Float32Array;
  public time: Float64Array;
  public count = 0;

  private capacity: number;

  constructor(initialCapacity = 4096) {
    this.capacity = Math.max(256, initialCapacity);
    this.x = new Float64Array(this.capacity);
    this.y = new Float64Array(this.capacity);
    this.pressure = new Float32Array(this.capacity);
    this.tiltX = new Float32Array(this.capacity);
    this.tiltY = new Float32Array(this.capacity);
    this.twist = new Float32Array(this.capacity);
    this.time = new Float64Array(this.capacity);
  }

  clear(): void {
    this.count = 0;
  }

  private ensureCapacity(required: number): void {
    if (required <= this.capacity) return;
    let nextCap = this.capacity;
    while (nextCap < required) {
      nextCap *= 2;
    }
    const grow64 = (src: Float64Array) => {
      const dst = new Float64Array(nextCap);
      dst.set(src.subarray(0, this.count));
      return dst;
    };
    const grow32 = (src: Float32Array) => {
      const dst = new Float32Array(nextCap);
      dst.set(src.subarray(0, this.count));
      return dst;
    };
    this.x = grow64(this.x);
    this.y = grow64(this.y);
    this.pressure = grow32(this.pressure);
    this.tiltX = grow32(this.tiltX);
    this.tiltY = grow32(this.tiltY);
    this.twist = grow32(this.twist);
    this.time = grow64(this.time);
    this.capacity = nextCap;
  }

  push(
    x: number,
    y: number,
    pressure: number,
    tiltX: number,
    tiltY: number,
    twist: number,
    time: number,
  ): void {
    this.ensureCapacity(this.count + 1);
    const i = this.count;
    this.x[i] = x;
    this.y[i] = y;
    this.pressure[i] = pressure;
    this.tiltX[i] = tiltX;
    this.tiltY[i] = tiltY;
    this.twist[i] = twist;
    this.time[i] = time;
    this.count = i + 1;
  }

  /**
   * Returns a slice of materialized StrokePoint objects for the last `tailCount` points
   * (used for short sliding-window incremental rendering of variable-width pens).
   */
  materializeRange(startIndex: number, endIndex = this.count): StrokePoint[] {
    const start = Math.max(0, startIndex);
    const end = Math.min(this.count, endIndex);
    const len = Math.max(0, end - start);
    const out = new Array<StrokePoint>(len);
    for (let i = 0; i < len; i += 1) {
      const idx = start + i;
      out[i] = {
        x: this.x[idx],
        y: this.y[idx],
        pressure: this.pressure[idx],
        tiltX: this.tiltX[idx],
        tiltY: this.tiltY[idx],
        twist: this.twist[idx],
        time: this.time[idx],
      };
    }
    return out;
  }

  /**
   * Converts the entire active buffer into StrokePoint objects once at pen-up commit.
   */
  materializeAll(): StrokePoint[] {
    return this.materializeRange(0, this.count);
  }
}
