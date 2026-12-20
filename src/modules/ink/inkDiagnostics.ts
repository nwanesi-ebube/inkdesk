export interface InkDiagnosticSummary {
  durationSec: number;
  totalEvents: number;
  eventsPerSec: number;
  totalFrames: number;
  avgDelayMs: number;
  p95DelayMs: number;
  avgFrameMs: number;
  slowestFramesMs: number[];
  saveCount: number;
  avgSaveMs: number;
  maxSaveMs: number;
  networkRequestsDuringWriting: number;
  networkRequestUrls: string[];
  desynchronizedSupported: boolean;
  pointerRawUpdateSupported: boolean;
  predictedEventsSupported: boolean;
  timestamp: string;
}

type SlowFrameListener = (avgFrameMs: number) => void;

const MAX_SAMPLES = 2048;

class InkDiagnosticsCollector {
  private delays = new Float32Array(MAX_SAMPLES);
  private delayCount = 0;
  private delayWriteIdx = 0;

  private frames = new Float32Array(MAX_SAMPLES);
  private frameCount = 0;
  private frameWriteIdx = 0;

  private saveDurationsMs: number[] = [];
  private networkUrls: string[] = [];

  private activeSessionStartMs: number | null = null;
  private sessionEvents = 0;
  private sessionFrames = 0;
  private sessionDelays: number[] = [];
  private sessionFrameDurations: number[] = [];
  private sessionSaveDurations: number[] = [];
  private sessionNetworkUrls: string[] = [];

  private isPenDown = false;
  private slowFrameStreakStartMs: number | null = null;
  private slowFrameNotified = false;
  private slowListeners = new Set<SlowFrameListener>();
  private perfObserver: PerformanceObserver | null = null;

  public desynchronizedActive = false;
  public pointerRawUpdateActive = false;
  public predictedEventsActive = false;

  constructor() {
    this.installResourceObserver();
  }

  private installResourceObserver(): void {
    if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
    try {
      const obs = new PerformanceObserver((list) => {
        if (!this.isPenDown && this.activeSessionStartMs === null) return;
        const entries = list.getEntries();
        for (let i = 0; i < entries.length; i += 1) {
          const url = entries[i].name;
          if (!url) continue;
          if (this.isPenDown) {
            this.networkUrls.push(url);
            if (this.networkUrls.length > 50) this.networkUrls.shift();
          }
          if (this.activeSessionStartMs !== null) {
            this.sessionNetworkUrls.push(url);
          }
        }
      });
      obs.observe({ type: 'resource', buffered: false });
      this.perfObserver = obs;
    } catch {
      // PerformanceObserver resource type unavailable
    }
  }

  onSlowFrames(listener: SlowFrameListener): () => void {
    this.slowListeners.add(listener);
    return () => {
      this.slowListeners.delete(listener);
    };
  }

  resetSlowFrameNotification(): void {
    this.slowFrameNotified = false;
    this.slowFrameStreakStartMs = null;
  }

  setPenDown(down: boolean): void {
    this.isPenDown = down;
    if (!down) {
      this.slowFrameStreakStartMs = null;
    }
  }

  recordPointerEvent(eventTimeStamp: number, drawNowMs: number): void {
    if (this.activeSessionStartMs !== null) {
      this.sessionEvents += 1;
    }
    const rawDelay = drawNowMs - eventTimeStamp;
    if (rawDelay >= 0 && rawDelay < 2500) {
      this.delays[this.delayWriteIdx] = rawDelay;
      this.delayWriteIdx = (this.delayWriteIdx + 1) % MAX_SAMPLES;
      if (this.delayCount < MAX_SAMPLES) this.delayCount += 1;

      if (this.activeSessionStartMs !== null) {
        this.sessionDelays.push(rawDelay);
      }
    }
  }

  recordFrame(durationMs: number, nowMs: number): void {
    if (durationMs < 0 || durationMs > 2000) return;
    this.frames[this.frameWriteIdx] = durationMs;
    this.frameWriteIdx = (this.frameWriteIdx + 1) % MAX_SAMPLES;
    if (this.frameCount < MAX_SAMPLES) this.frameCount += 1;

    if (this.activeSessionStartMs !== null) {
      this.sessionFrames += 1;
      this.sessionFrameDurations.push(durationMs);
    }

    // Detect sustained > 12 ms frames for several seconds (3.2 s) while writing
    if (this.isPenDown && !this.slowFrameNotified) {
      if (durationMs > 12) {
        if (this.slowFrameStreakStartMs === null) {
          this.slowFrameStreakStartMs = nowMs;
        } else if (nowMs - this.slowFrameStreakStartMs >= 3200) {
          this.slowFrameNotified = true;
          const avg = this.computeRecentFrameAvg();
          this.slowListeners.forEach((cb) => cb(avg));
        }
      } else {
        this.slowFrameStreakStartMs = null;
      }
    }
  }

  recordSave(durationMs: number): void {
    this.saveDurationsMs.push(durationMs);
    if (this.saveDurationsMs.length > 60) this.saveDurationsMs.shift();
    if (this.activeSessionStartMs !== null) {
      this.sessionSaveDurations.push(durationMs);
    }
  }

  private computeRecentFrameAvg(): number {
    const n = Math.min(this.frameCount, 60);
    if (n === 0) return 0;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const idx = (this.frameWriteIdx - 1 - i + MAX_SAMPLES) % MAX_SAMPLES;
      sum += this.frames[idx];
    }
    return sum / n;
  }

  startSession(): void {
    this.activeSessionStartMs = performance.now();
    this.sessionEvents = 0;
    this.sessionFrames = 0;
    this.sessionDelays = [];
    this.sessionFrameDurations = [];
    this.sessionSaveDurations = [];
    this.sessionNetworkUrls = [];
  }

  stopSession(): InkDiagnosticSummary {
    const start = this.activeSessionStartMs ?? performance.now();
    const durationSec = Math.max(0.1, (performance.now() - start) / 1000);
    this.activeSessionStartMs = null;

    const delaysSorted = [...this.sessionDelays].sort((a, b) => a - b);
    const avgDelayMs =
      delaysSorted.length > 0
        ? delaysSorted.reduce((s, v) => s + v, 0) / delaysSorted.length
        : 0;
    const p95DelayMs =
      delaysSorted.length > 0
        ? delaysSorted[Math.min(delaysSorted.length - 1, Math.floor(delaysSorted.length * 0.95))]
        : 0;

    const framesSorted = [...this.sessionFrameDurations].sort((a, b) => b - a);
    const avgFrameMs =
      framesSorted.length > 0
        ? framesSorted.reduce((s, v) => s + v, 0) / framesSorted.length
        : 0;
    const slowestFramesMs = framesSorted.slice(0, 5).map((v) => Math.round(v * 10) / 10);

    const saves = this.sessionSaveDurations.length > 0 ? this.sessionSaveDurations : this.saveDurationsMs;
    const avgSaveMs =
      saves.length > 0 ? saves.reduce((s, v) => s + v, 0) / saves.length : 0;
    const maxSaveMs = saves.length > 0 ? Math.max(...saves) : 0;

    return {
      durationSec: Math.round(durationSec * 10) / 10,
      totalEvents: this.sessionEvents,
      eventsPerSec: Math.round((this.sessionEvents / durationSec) * 10) / 10,
      totalFrames: this.sessionFrames,
      avgDelayMs: Math.round(avgDelayMs * 10) / 10,
      p95DelayMs: Math.round(p95DelayMs * 10) / 10,
      avgFrameMs: Math.round(avgFrameMs * 10) / 10,
      slowestFramesMs,
      saveCount: saves.length,
      avgSaveMs: Math.round(avgSaveMs * 10) / 10,
      maxSaveMs: Math.round(maxSaveMs * 10) / 10,
      networkRequestsDuringWriting: this.sessionNetworkUrls.length,
      networkRequestUrls: this.sessionNetworkUrls.slice(0, 10),
      desynchronizedSupported: this.desynchronizedActive,
      pointerRawUpdateSupported: this.pointerRawUpdateActive,
      predictedEventsSupported: this.predictedEventsActive,
      timestamp: new Date().toISOString(),
    };
  }

  getObserverActive(): boolean {
    return this.perfObserver !== null;
  }

  getLastNetworkCount(): number {
    return this.networkUrls.length;
  }

  formatReport(summary: InkDiagnosticSummary): string {
    return [
      'Inkdesk Ink Diagnostics Report',
      'Note: Measures software delay (event timestamp to canvas draw), not physical screen/display latency.',
      `Recorded: ${summary.timestamp}`,
      `Duration: ${summary.durationSec} s`,
      `Pointer events: ${summary.totalEvents} (${summary.eventsPerSec}/sec)`,
      `Frames drawn: ${summary.totalFrames}`,
      `Software delay: avg ${summary.avgDelayMs} ms | p95 ${summary.p95DelayMs} ms`,
      `Frame draw time: avg ${summary.avgFrameMs} ms | slowest: [${summary.slowestFramesMs.join(', ')}] ms`,
      `Autosave (IndexedDB): ${summary.saveCount} saves | avg ${summary.avgSaveMs} ms | max ${summary.maxSaveMs} ms`,
      `Network requests during writing: ${summary.networkRequestsDuringWriting}`,
      ...(summary.networkRequestUrls.length > 0
        ? [`URLs: ${summary.networkRequestUrls.join(', ')}`]
        : []),
      `Browser capabilities: desynchronized=${summary.desynchronizedSupported}, pointerrawupdate=${summary.pointerRawUpdateSupported}, predictedEvents=${summary.predictedEventsSupported}`,
    ].join('\n');
  }
}

export const inkDiagnostics = new InkDiagnosticsCollector();
