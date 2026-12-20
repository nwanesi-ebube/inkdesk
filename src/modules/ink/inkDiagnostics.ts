import type { WritingFeelConfig } from '../../types/inkdesk';

export interface LongTaskEntry {
  durationMs: number;
  startTimeMs: number;
  cause: 'autosave' | 'render' | 'other';
}

export interface OverlappingLayerInfo {
  label: string;
  tag: string;
  widthPx: number;
  heightPx: number;
  effects: string[];
}

export interface InkEnvironmentInfo {
  inIframe: boolean;
  browserInfo: string;
  gpuRenderer: string;
  isSoftwareRenderer: boolean;
  dpr: number;
  cpuCores: number | null;
  batteryInfo: string;
}

export interface InkDiagnosticSummary {
  durationSec: number;
  totalEvents: number;
  eventsPerSec: number;
  penDownDurationSec: number;
  penDownSamplesPerSec: number;
  maxSampleGapMs: number;
  totalFrames: number;
  avgDelayMs: number;
  p95DelayMs: number;
  maxDelayMs: number;
  delaysOver33Ms: number;
  avgFrameMs: number;
  slowestFramesMs: number[];
  avgFrameIntervalMs: number;
  p95FrameIntervalMs: number;
  longestFrameIntervalMs: number;
  estimatedRefreshHz: number;
  droppedFrames: number;
  avgInkBehindPenPx: number;
  maxInkBehindPenPx: number;
  longTasks: LongTaskEntry[];
  saveCount: number;
  avgSaveMs: number;
  maxSaveMs: number;
  avgSaveMainMs: number;
  maxSaveMainMs: number;
  avgSaveCommitMs: number;
  maxSaveCommitMs: number;
  networkRequestsDuringWriting: number;
  networkRequestUrls: string[];
  desynchronizedSupported: boolean;
  pointerRawUpdateSupported: boolean;
  predictedEventsSupported: boolean;
  delegatedInkTrailCreated: boolean;
  delegatedInkTrailReason: string;
  drawTimingMode: string;
  writingFeelSnapshot: WritingFeelConfig | null;
  environment: InkEnvironmentInfo;
  overlappingLayers: OverlappingLayerInfo[];
  timestamp: string;
}

type SlowFrameListener = (avgFrameMs: number) => void;

const MAX_SAMPLES = 2048;

function parseBrowserInfo(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent || '';
  const matchers: Array<[string, RegExp]> = [
    ['Edge', /Edg\/([\d.]+)/],
    ['Opera', /OPR\/([\d.]+)/],
    ['Chrome', /Chrome\/([\d.]+)/],
    ['Firefox', /Firefox\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, re] of matchers) {
    const m = ua.match(re);
    if (m) return `${name} ${m[1]}`;
  }
  return ua.slice(0, 80) || 'unknown';
}

function getGpuInfo(): { renderer: string; isSoftware: boolean } {
  if (typeof document === 'undefined') {
    return { renderer: 'unavailable', isSoftware: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return { renderer: 'WebGL unavailable', isSoftware: false };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const lower = renderer.toLowerCase();
    const isSoftware =
      lower.includes('swiftshader') ||
      lower.includes('llvmpipe') ||
      lower.includes('software') ||
      lower.includes('basic render driver') ||
      lower.includes('subzero');
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    return { renderer: renderer || 'unknown', isSoftware };
  } catch {
    return { renderer: 'unavailable', isSoftware: false };
  }
}

export async function collectEnvironmentInfo(): Promise<InkEnvironmentInfo> {
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const gpu = getGpuInfo();
  const cpuCores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : null;

  let batteryInfo = 'unavailable';
  try {
    const navWithBattery = navigator as Navigator & {
      getBattery?: () => Promise<{ charging: boolean; level: number }>;
    };
    if (typeof navWithBattery.getBattery === 'function') {
      const b = await navWithBattery.getBattery();
      batteryInfo = `${Math.round(b.level * 100)}% (${b.charging ? 'charging' : 'on battery'})`;
    }
  } catch {
    batteryInfo = 'unavailable';
  }

  return {
    inIframe,
    browserInfo: parseBrowserInfo(),
    gpuRenderer: gpu.renderer,
    isSoftwareRenderer: gpu.isSoftware,
    dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    cpuCores,
    batteryInfo,
  };
}

function getElementLabel(el: Element): string {
  const aria = el.getAttribute('aria-label');
  if (aria) return aria.slice(0, 40);
  const role = el.getAttribute('role');
  const id = el.id ? `#${el.id}` : '';
  const data = el.getAttribute('data-testid') || el.getAttribute('data-ink-layer') || '';
  if (data) return `${el.tagName.toLowerCase()}[${data}]`.slice(0, 40);
  if (id) return `${el.tagName.toLowerCase()}${id}`.slice(0, 40);
  if (role) return `${el.tagName.toLowerCase()}[role=${role}]`.slice(0, 40);
  const cls =
    typeof el.className === 'string' && el.className.trim()
      ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
      : '';
  return `${el.tagName.toLowerCase()}${cls}`.slice(0, 44);
}

export function inspectOverlappingLayers(targetEl: HTMLElement | null): OverlappingLayerInfo[] {
  if (!targetEl || typeof window === 'undefined' || typeof document === 'undefined') return [];
  const targetRect = targetEl.getBoundingClientRect();
  if (targetRect.width <= 0 || targetRect.height <= 0) return [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  const results: OverlappingLayerInfo[] = [];
  const all = document.querySelectorAll('body *');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i] as HTMLElement;
    if (!el || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;

    const effects: string[] = [];
    if (style.mixBlendMode && style.mixBlendMode !== 'normal') {
      effects.push(`mix-blend-mode:${style.mixBlendMode}`);
    }
    if (style.filter && style.filter !== 'none') {
      effects.push(`filter:${style.filter.slice(0, 28)}`);
    }
    const backdrop =
      style.backdropFilter ||
      (style as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter;
    if (backdrop && backdrop !== 'none') {
      effects.push(`backdrop-filter:${backdrop.slice(0, 28)}`);
    }
    const opacityNum = parseFloat(style.opacity || '1');
    if (Number.isFinite(opacityNum) && opacityNum < 0.999) {
      effects.push(`opacity:${opacityNum.toFixed(2)}`);
    }
    if (style.transform && style.transform !== 'none') {
      effects.push('transform');
    }
    if (style.animationName && style.animationName !== 'none') {
      effects.push(`animation:${style.animationName}`);
    }

    const isCanvas = el.tagName === 'CANVAS';
    if (!isCanvas && effects.length === 0) continue;
    if (el === targetEl) {
      results.push({
        label: getElementLabel(el),
        tag: el.tagName.toLowerCase(),
        widthPx: Math.round(targetRect.width * dpr),
        heightPx: Math.round(targetRect.height * dpr),
        effects: effects.length > 0 ? effects : ['clean'],
      });
      continue;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const overlaps =
      rect.right > targetRect.left + 1 &&
      rect.left < targetRect.right - 1 &&
      rect.bottom > targetRect.top + 1 &&
      rect.top < targetRect.bottom - 1;
    if (!overlaps) continue;

    // Ignore huge transparent wrappers that merely contain the target with transform/etc. unless they carry visual filters
    const containsTarget = el.contains(targetEl);
    if (
      containsTarget &&
      !effects.some(
        (ef) =>
          ef.startsWith('filter:') ||
          ef.startsWith('backdrop-filter:') ||
          ef.startsWith('mix-blend-mode:') ||
          ef.startsWith('opacity:') ||
          ef.startsWith('animation:'),
      )
    ) {
      continue;
    }

    results.push({
      label: getElementLabel(el),
      tag: el.tagName.toLowerCase(),
      widthPx: Math.round(rect.width * dpr),
      heightPx: Math.round(rect.height * dpr),
      effects: effects.length > 0 ? effects : ['clean'],
    });
    if (results.length >= 24) break;
  }
  return results;
}

class InkDiagnosticsCollector {
  private delays = new Float32Array(MAX_SAMPLES);
  private delayCount = 0;
  private delayWriteIdx = 0;

  private frames = new Float32Array(MAX_SAMPLES);
  private frameCount = 0;
  private frameWriteIdx = 0;

  private saveDurationsMs: number[] = [];
  private saveMainDurationsMs: number[] = [];
  private saveCommitDurationsMs: number[] = [];
  private networkUrls: string[] = [];

  private activeSessionStartMs: number | null = null;
  private sessionEvents = 0;
  private sessionFrames = 0;
  private sessionDelays: number[] = [];
  private sessionFrameDurations: number[] = [];
  private sessionFrameIntervals: number[] = [];
  private sessionInkBehindPx: number[] = [];
  private sessionSaveMainMs: number[] = [];
  private sessionSaveCommitMs: number[] = [];
  private sessionNetworkUrls: string[] = [];
  private sessionLongTasks: LongTaskEntry[] = [];
  private sessionPenDownMs = 0;
  private sessionMaxSampleGapMs = 0;

  private isPenDown = false;
  private penDownStartMs: number | null = null;
  private lastSampleTimeMs: number | null = null;
  private lastFrameTimestampMs: number | null = null;

  private lastAutosaveActivityMs = -Infinity;
  private lastRenderActivityMs = -Infinity;
  private lastStrokeCommittedEpochMs = 0;

  private slowFrameStreakStartMs: number | null = null;
  private slowFrameNotified = false;
  private slowListeners = new Set<SlowFrameListener>();
  private perfObserver: PerformanceObserver | null = null;
  private longTaskObserver: PerformanceObserver | null = null;

  public desynchronizedActive = false;
  public pointerRawUpdateActive = false;
  public predictedEventsActive = false;
  public delegatedInkTrailCreated = false;
  public delegatedInkTrailReason = 'not initialized';
  public drawTimingMode = 'raf';

  private lastWritingFeel: WritingFeelConfig | null = null;

  constructor() {
    this.installResourceObserver();
    this.installLongTaskObserver();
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

  private installLongTaskObserver(): void {
    if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
    try {
      const obs = new PerformanceObserver((list) => {
        if (!this.isPenDown && this.activeSessionStartMs === null) return;
        const entries = list.getEntries();
        for (let i = 0; i < entries.length; i += 1) {
          const entry = entries[i];
          if (entry.duration < 50) continue;
          const start = entry.startTime;
          const end = start + entry.duration;
          let cause: LongTaskEntry['cause'] = 'other';
          const autoDiff = Math.min(
            Math.abs(start - this.lastAutosaveActivityMs),
            Math.abs(end - this.lastAutosaveActivityMs),
          );
          const renderDiff = Math.min(
            Math.abs(start - this.lastRenderActivityMs),
            Math.abs(end - this.lastRenderActivityMs),
          );
          if (autoDiff < 250 && autoDiff <= renderDiff) {
            cause = 'autosave';
          } else if (renderDiff < 250) {
            cause = 'render';
          }
          if (this.activeSessionStartMs !== null) {
            this.sessionLongTasks.push({
              durationMs: Math.round(entry.duration * 10) / 10,
              startTimeMs: Math.round((start - this.activeSessionStartMs) * 10) / 10,
              cause,
            });
            if (this.sessionLongTasks.length > 60) {
              this.sessionLongTasks.shift();
            }
          }
        }
      });
      obs.observe({ type: 'longtask', buffered: false });
      this.longTaskObserver = obs;
    } catch {
      // longtask observer not supported in this browser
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

  setDelegatedInkTrailStatus(created: boolean, reason: string): void {
    this.delegatedInkTrailCreated = created;
    this.delegatedInkTrailReason = reason;
  }

  setWritingFeelSnapshot(feel: WritingFeelConfig): void {
    this.lastWritingFeel = { ...feel };
    this.drawTimingMode = feel.drawTiming;
  }

  markAutosaveActivity(): void {
    this.lastAutosaveActivityMs = typeof performance !== 'undefined' ? performance.now() : 0;
  }

  markRenderActivity(): void {
    this.lastRenderActivityMs = typeof performance !== 'undefined' ? performance.now() : 0;
  }

  recordStrokeCommitted(): void {
    this.lastStrokeCommittedEpochMs = Date.now();
  }

  getLastStrokeTimeMs(): number {
    return this.lastStrokeCommittedEpochMs;
  }

  getRecentAvgDelayMs(): number {
    const n = Math.min(this.delayCount, 32);
    if (n === 0) return 14;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const idx = (this.delayWriteIdx - 1 - i + MAX_SAMPLES) % MAX_SAMPLES;
      sum += this.delays[idx];
    }
    return sum / n;
  }

  setPenDown(down: boolean): void {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (down && !this.isPenDown) {
      this.penDownStartMs = now;
      this.lastSampleTimeMs = null;
      this.lastFrameTimestampMs = null;
    } else if (!down && this.isPenDown) {
      if (this.activeSessionStartMs !== null && this.penDownStartMs !== null) {
        this.sessionPenDownMs += Math.max(0, now - this.penDownStartMs);
      }
      this.penDownStartMs = null;
      this.lastSampleTimeMs = null;
      this.lastFrameTimestampMs = null;
      this.slowFrameStreakStartMs = null;
    }
    this.isPenDown = down;
  }

  recordPointerEvent(eventTimeStamp: number, drawNowMs: number): void {
    if (this.activeSessionStartMs !== null) {
      this.sessionEvents += 1;
      if (this.isPenDown && this.lastSampleTimeMs !== null) {
        const gap = eventTimeStamp - this.lastSampleTimeMs;
        if (gap > 0 && gap < 2000 && gap > this.sessionMaxSampleGapMs) {
          this.sessionMaxSampleGapMs = gap;
        }
      }
    }
    if (this.isPenDown) {
      this.lastSampleTimeMs = eventTimeStamp;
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

  recordInkBehindPen(distanceScreenPx: number): void {
    if (this.activeSessionStartMs === null) return;
    if (!Number.isFinite(distanceScreenPx) || distanceScreenPx < 0 || distanceScreenPx > 4000) {
      return;
    }
    this.sessionInkBehindPx.push(distanceScreenPx);
  }

  recordFrame(durationMs: number, nowMs: number): void {
    if (durationMs < 0 || durationMs > 2000) return;
    this.lastRenderActivityMs = nowMs;
    this.frames[this.frameWriteIdx] = durationMs;
    this.frameWriteIdx = (this.frameWriteIdx + 1) % MAX_SAMPLES;
    if (this.frameCount < MAX_SAMPLES) this.frameCount += 1;

    if (this.activeSessionStartMs !== null) {
      this.sessionFrames += 1;
      this.sessionFrameDurations.push(durationMs);
      if (this.isPenDown && this.lastFrameTimestampMs !== null) {
        const interval = nowMs - this.lastFrameTimestampMs;
        if (interval > 0.5 && interval < 1000) {
          this.sessionFrameIntervals.push(interval);
        }
      }
    }
    if (this.isPenDown) {
      this.lastFrameTimestampMs = nowMs;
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
    this.recordSaveDetailed(durationMs, durationMs);
  }

  recordSaveDetailed(mainThreadMs: number, commitMs: number): void {
    const safeMain = Math.max(0, mainThreadMs);
    const safeCommit = Math.max(safeMain, commitMs);
    this.markAutosaveActivity();
    this.saveDurationsMs.push(safeCommit);
    this.saveMainDurationsMs.push(safeMain);
    this.saveCommitDurationsMs.push(safeCommit);
    if (this.saveDurationsMs.length > 60) this.saveDurationsMs.shift();
    if (this.saveMainDurationsMs.length > 60) this.saveMainDurationsMs.shift();
    if (this.saveCommitDurationsMs.length > 60) this.saveCommitDurationsMs.shift();

    if (this.activeSessionStartMs !== null) {
      this.sessionSaveMainMs.push(safeMain);
      this.sessionSaveCommitMs.push(safeCommit);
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
    this.sessionFrameIntervals = [];
    this.sessionInkBehindPx = [];
    this.sessionSaveMainMs = [];
    this.sessionSaveCommitMs = [];
    this.sessionNetworkUrls = [];
    this.sessionLongTasks = [];
    this.sessionPenDownMs = 0;
    this.sessionMaxSampleGapMs = 0;
    this.lastSampleTimeMs = null;
    this.lastFrameTimestampMs = null;
  }

  stopSession(
    options?: {
      environment?: InkEnvironmentInfo;
      overlappingLayers?: OverlappingLayerInfo[];
    },
  ): InkDiagnosticSummary {
    const now = performance.now();
    if (this.isPenDown && this.penDownStartMs !== null) {
      this.sessionPenDownMs += Math.max(0, now - this.penDownStartMs);
      this.penDownStartMs = now;
    }

    const start = this.activeSessionStartMs ?? now;
    const durationSec = Math.max(0.1, (now - start) / 1000);
    const penDownDurationSec = this.sessionPenDownMs / 1000;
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
    const maxDelayMs = delaysSorted.length > 0 ? delaysSorted[delaysSorted.length - 1] : 0;
    let delaysOver33Ms = 0;
    for (let i = 0; i < delaysSorted.length; i += 1) {
      if (delaysSorted[i] > 33) delaysOver33Ms += 1;
    }

    const framesSorted = [...this.sessionFrameDurations].sort((a, b) => b - a);
    const avgFrameMs =
      framesSorted.length > 0
        ? framesSorted.reduce((s, v) => s + v, 0) / framesSorted.length
        : 0;
    const slowestFramesMs = framesSorted.slice(0, 5).map((v) => Math.round(v * 10) / 10);

    const intervalsSorted = [...this.sessionFrameIntervals].sort((a, b) => a - b);
    const avgFrameIntervalMs =
      intervalsSorted.length > 0
        ? intervalsSorted.reduce((s, v) => s + v, 0) / intervalsSorted.length
        : 0;
    const p95FrameIntervalMs =
      intervalsSorted.length > 0
        ? intervalsSorted[
            Math.min(intervalsSorted.length - 1, Math.floor(intervalsSorted.length * 0.95))
          ]
        : 0;
    const longestFrameIntervalMs =
      intervalsSorted.length > 0 ? intervalsSorted[intervalsSorted.length - 1] : 0;
    const estimatedRefreshHz =
      intervalsSorted.length > 2
        ? Math.round(
            1000 /
              Math.max(
                4,
                intervalsSorted[Math.min(intervalsSorted.length - 1, Math.floor(intervalsSorted.length * 0.25))],
              ),
          )
        : 0;
    const expectedIntervalMs = estimatedRefreshHz > 0 ? 1000 / estimatedRefreshHz : 16.67;
    let droppedFrames = 0;
    for (let i = 0; i < intervalsSorted.length; i += 1) {
      if (intervalsSorted[i] > expectedIntervalMs * 1.6) {
        droppedFrames += Math.max(1, Math.round(intervalsSorted[i] / expectedIntervalMs) - 1);
      }
    }

    const behindArr = this.sessionInkBehindPx;
    const avgInkBehindPenPx =
      behindArr.length > 0 ? behindArr.reduce((s, v) => s + v, 0) / behindArr.length : 0;
    const maxInkBehindPenPx = behindArr.length > 0 ? Math.max(...behindArr) : 0;

    const mainSaves =
      this.sessionSaveMainMs.length > 0 ? this.sessionSaveMainMs : this.saveMainDurationsMs;
    const commitSaves =
      this.sessionSaveCommitMs.length > 0 ? this.sessionSaveCommitMs : this.saveCommitDurationsMs;
    const avgSaveMainMs =
      mainSaves.length > 0 ? mainSaves.reduce((s, v) => s + v, 0) / mainSaves.length : 0;
    const maxSaveMainMs = mainSaves.length > 0 ? Math.max(...mainSaves) : 0;
    const avgSaveCommitMs =
      commitSaves.length > 0 ? commitSaves.reduce((s, v) => s + v, 0) / commitSaves.length : 0;
    const maxSaveCommitMs = commitSaves.length > 0 ? Math.max(...commitSaves) : 0;

    const round1 = (v: number) => Math.round(v * 10) / 10;

    return {
      durationSec: round1(durationSec),
      totalEvents: this.sessionEvents,
      eventsPerSec: round1(this.sessionEvents / durationSec),
      penDownDurationSec: Math.round(penDownDurationSec * 100) / 100,
      penDownSamplesPerSec:
        penDownDurationSec > 0.05 ? round1(this.sessionEvents / penDownDurationSec) : 0,
      maxSampleGapMs: round1(this.sessionMaxSampleGapMs),
      totalFrames: this.sessionFrames,
      avgDelayMs: round1(avgDelayMs),
      p95DelayMs: round1(p95DelayMs),
      maxDelayMs: round1(maxDelayMs),
      delaysOver33Ms,
      avgFrameMs: round1(avgFrameMs),
      slowestFramesMs,
      avgFrameIntervalMs: round1(avgFrameIntervalMs),
      p95FrameIntervalMs: round1(p95FrameIntervalMs),
      longestFrameIntervalMs: round1(longestFrameIntervalMs),
      estimatedRefreshHz,
      droppedFrames,
      avgInkBehindPenPx: Math.round(avgInkBehindPenPx * 100) / 100,
      maxInkBehindPenPx: Math.round(maxInkBehindPenPx * 100) / 100,
      longTasks: [...this.sessionLongTasks],
      saveCount: commitSaves.length,
      avgSaveMs: round1(avgSaveCommitMs),
      maxSaveMs: round1(maxSaveCommitMs),
      avgSaveMainMs: round1(avgSaveMainMs),
      maxSaveMainMs: round1(maxSaveMainMs),
      avgSaveCommitMs: round1(avgSaveCommitMs),
      maxSaveCommitMs: round1(maxSaveCommitMs),
      networkRequestsDuringWriting: this.sessionNetworkUrls.length,
      networkRequestUrls: this.sessionNetworkUrls.slice(0, 10),
      desynchronizedSupported: this.desynchronizedActive,
      pointerRawUpdateSupported: this.pointerRawUpdateActive,
      predictedEventsSupported: this.predictedEventsActive,
      delegatedInkTrailCreated: this.delegatedInkTrailCreated,
      delegatedInkTrailReason: this.delegatedInkTrailReason,
      drawTimingMode: this.drawTimingMode,
      writingFeelSnapshot: this.lastWritingFeel ? { ...this.lastWritingFeel } : null,
      environment: options?.environment ?? {
        inIframe: false,
        browserInfo: parseBrowserInfo(),
        gpuRenderer: 'not collected',
        isSoftwareRenderer: false,
        dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        cpuCores:
          typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
            ? navigator.hardwareConcurrency
            : null,
        batteryInfo: 'not collected',
      },
      overlappingLayers: options?.overlappingLayers ?? [],
      timestamp: new Date().toISOString(),
    };
  }

  getObserverActive(): boolean {
    return this.perfObserver !== null;
  }

  getLongTaskObserverActive(): boolean {
    return this.longTaskObserver !== null;
  }

  getLastNetworkCount(): number {
    return this.networkUrls.length;
  }

  formatReport(summary: InkDiagnosticSummary): string {
    const feel = summary.writingFeelSnapshot;
    const lines = [
      'Inkdesk Ink Diagnostics Report (Add-On C)',
      'Note: Measures software delay (event timestamp to canvas draw), not physical screen/display latency.',
      `Recorded: ${summary.timestamp}`,
      `Duration: ${summary.durationSec} s (pen down: ${summary.penDownDurationSec} s)`,
      `Draw timing mode: ${summary.drawTimingMode}`,
      `Raw pen samples: ${summary.totalEvents} | while pen down: ${summary.penDownSamplesPerSec}/sec | overall: ${summary.eventsPerSec}/sec | longest gap: ${summary.maxSampleGapMs} ms`,
      `Frames drawn: ${summary.totalFrames}`,
      `Software delay: avg ${summary.avgDelayMs} ms | p95 ${summary.p95DelayMs} ms | max ${summary.maxDelayMs} ms | >33 ms: ${summary.delaysOver33Ms}`,
      `Ink behind pen (screen px): avg ${summary.avgInkBehindPenPx} px | max ${summary.maxInkBehindPenPx} px`,
      `Frame draw time: avg ${summary.avgFrameMs} ms | slowest: [${summary.slowestFramesMs.join(', ')}] ms`,
      `Frame intervals: avg ${summary.avgFrameIntervalMs} ms | p95 ${summary.p95FrameIntervalMs} ms | longest ${summary.longestFrameIntervalMs} ms | est refresh: ${summary.estimatedRefreshHz || '?'} Hz | dropped: ${summary.droppedFrames}`,
      `Long tasks (>50 ms): ${summary.longTasks.length}${summary.longTasks.length > 0 ? ` — ${summary.longTasks.map((t) => `${t.durationMs}ms (${t.cause})`).join(', ')}` : ''}`,
      `Autosave (IndexedDB): ${summary.saveCount} saves | main-thread avg ${summary.avgSaveMainMs} ms (max ${summary.maxSaveMainMs} ms) | total commit avg ${summary.avgSaveCommitMs} ms (max ${summary.maxSaveCommitMs} ms)`,
      `Network requests during writing: ${summary.networkRequestsDuringWriting}`,
      ...(summary.networkRequestUrls.length > 0
        ? [`URLs: ${summary.networkRequestUrls.join(', ')}`]
        : []),
      `Delegated ink trail: ${summary.delegatedInkTrailCreated ? 'created' : 'inactive'} (${summary.delegatedInkTrailReason})`,
      `Capabilities: desynchronized=${summary.desynchronizedSupported}, pointerrawupdate=${summary.pointerRawUpdateSupported}, predictedEvents=${summary.predictedEventsSupported}`,
      `Environment: iframe=${summary.environment.inIframe ? 'yes' : 'no'} | browser=${summary.environment.browserInfo} | GPU=${summary.environment.gpuRenderer}${summary.environment.isSoftwareRenderer ? ' [SOFTWARE RENDERING]' : ''} | DPR=${summary.environment.dpr} | CPU=${summary.environment.cpuCores ?? '?'} cores | battery=${summary.environment.batteryInfo}`,
    ];

    if (feel) {
      lines.push(
        `Writing Feel: preset=${feel.preset}, trail=${feel.trailMode ?? 'natural'}, cursor=${feel.cursorStyle} (marker=${feel.penTipMarker ?? 'dot-in-ring'}, mouse=${feel.applyCursorToMouse}), prediction=${feel.prediction}, smoothing=${feel.smoothing}, desynchronized=${feel.desynchronized}, delegatedInkTrail=${feel.delegatedInkTrail}, drawTiming=${feel.drawTiming}, performanceMode=${feel.performanceMode}`,
      );
    }

    if (summary.overlappingLayers.length > 0) {
      lines.push(`Overlapping layers (${summary.overlappingLayers.length}):`);
      for (const layer of summary.overlappingLayers) {
        lines.push(
          `  - ${layer.label} (${layer.widthPx}x${layer.heightPx} dev px): ${layer.effects.join(', ')}`,
        );
      }
    } else {
      lines.push('Overlapping layers: none with filters/blur/blend modes');
    }

    return lines.join('\n');
  }
}

export const inkDiagnostics = new InkDiagnosticsCollector();
