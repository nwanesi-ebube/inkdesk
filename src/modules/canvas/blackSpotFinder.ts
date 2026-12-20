import { getRecordedLayerAlpha } from './layerInspector';

export interface BlackSpotElementEntry {
  depth: number;
  tag: string;
  id: string;
  layerAttr: string | null;
  className: string;
  width: number;
  height: number;
  position: string;
  zIndex: string;
  backgroundColor: string;
  opacity: string;
  mixBlendMode: string;
  visibility: string;
  display: string;
  canvasInfo?: {
    pixelWidth: number;
    pixelHeight: number;
    alphaSetting: string;
    pixelRgba: string;
    readNote?: string;
  };
}

export interface BlackSpotReport {
  timestamp: string;
  clientX: number;
  clientY: number;
  viewport: string;
  dpr: number;
  elements: BlackSpotElementEntry[];
}

type Listener = () => void;

let armed = false;
let latestReport: BlackSpotReport | null = null;
const listeners = new Set<Listener>();

function notify(): void {
  listeners.forEach((cb) => cb());
}

export function subscribeBlackSpotFinder(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isBlackSpotFinderArmed(): boolean {
  return armed;
}

export function setBlackSpotFinderArmed(next: boolean): void {
  if (armed === next) return;
  armed = next;
  notify();
}

export function getLatestBlackSpotReport(): BlackSpotReport | null {
  return latestReport;
}

export function clearBlackSpotReport(): void {
  latestReport = null;
  notify();
}

function sampleCanvasAtClientPoint(
  canvas: HTMLCanvasElement,
  rect: DOMRect,
  clientX: number,
  clientY: number,
): { pixelRgba: string; readNote?: string } {
  if (canvas.width <= 0 || canvas.height <= 0 || rect.width <= 0 || rect.height <= 0) {
    return { pixelRgba: 'n/a', readNote: 'zero-sized canvas' };
  }
  const relX = (clientX - rect.left) / rect.width;
  const relY = (clientY - rect.top) / rect.height;
  if (relX < 0 || relX > 1 || relY < 0 || relY > 1) {
    return { pixelRgba: 'n/a', readNote: 'outside canvas bounds' };
  }
  const sx = Math.min(canvas.width - 1, Math.max(0, Math.floor(relX * canvas.width)));
  const sy = Math.min(canvas.height - 1, Math.max(0, Math.floor(relY * canvas.height)));
  try {
    const scratch = document.createElement('canvas');
    scratch.width = 1;
    scratch.height = 1;
    const sctx = scratch.getContext('2d', { alpha: true });
    if (!sctx) {
      return { pixelRgba: 'unreadable', readNote: 'scratch 2d context unavailable' };
    }
    sctx.clearRect(0, 0, 1, 1);
    sctx.drawImage(canvas, sx, sy, 1, 1, 0, 0, 1, 1);
    const d = sctx.getImageData(0, 0, 1, 1).data;
    return { pixelRgba: `rgba(${d[0]}, ${d[1]}, ${d[2]}, ${(d[3] / 255).toFixed(2)})` };
  } catch (err) {
    return {
      pixelRgba: 'blocked',
      readNote: err instanceof Error ? err.message : 'canvas read error',
    };
  }
}

export function runBlackSpotInspection(clientX: number, clientY: number): BlackSpotReport {
  const stack =
    typeof document.elementsFromPoint === 'function'
      ? document.elementsFromPoint(clientX, clientY)
      : [];

  const entries: BlackSpotElementEntry[] = stack.slice(0, 30).map((node, depth) => {
    const el = node as HTMLElement;
    const rect = el.getBoundingClientRect();
    const cs = window.getComputedStyle(el);
    const layerAttr = el.getAttribute('data-ink-layer');
    const rawClass = typeof el.className === 'string' ? el.className : '';

    const entry: BlackSpotElementEntry = {
      depth,
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      layerAttr,
      className: rawClass.replace(/\s+/g, ' ').trim().slice(0, 140),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      position: cs.position,
      zIndex: cs.zIndex,
      backgroundColor: cs.backgroundColor,
      opacity: cs.opacity,
      mixBlendMode: cs.mixBlendMode,
      visibility: cs.visibility,
      display: cs.display,
    };

    if (el.tagName === 'CANVAS') {
      const canvas = el as HTMLCanvasElement;
      const recordedAlpha = layerAttr ? getRecordedLayerAlpha(layerAttr) : undefined;
      const sample = sampleCanvasAtClientPoint(canvas, rect, clientX, clientY);
      entry.canvasInfo = {
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        alphaSetting:
          recordedAlpha === undefined ? 'unknown (assumed true)' : String(recordedAlpha),
        pixelRgba: sample.pixelRgba,
        readNote: sample.readNote,
      };
    }

    return entry;
  });

  const report: BlackSpotReport = {
    timestamp: new Date().toISOString(),
    clientX: Math.round(clientX),
    clientY: Math.round(clientY),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    dpr: window.devicePixelRatio || 1,
    elements: entries,
  };

  latestReport = report;
  armed = false;
  notify();
  return report;
}

export function formatBlackSpotReport(report: BlackSpotReport): string {
  const lines = [
    'Inkdesk Black Spot Finder Report',
    `Captured: ${report.timestamp}`,
    `Point: (${report.clientX}, ${report.clientY}) | Viewport: ${report.viewport} | DPR: ${report.dpr}`,
    `Elements from top to bottom (${report.elements.length}):`,
  ];
  for (const e of report.elements) {
    const label = `${e.tag}${e.id ? `#${e.id}` : ''}${e.layerAttr ? `[data-ink-layer="${e.layerAttr}"]` : ''}`;
    lines.push(
      `  ${e.depth}. ${label} | ${e.width}x${e.height}px | pos=${e.position} z=${e.zIndex} | bg=${e.backgroundColor} | opacity=${e.opacity} | blend=${e.mixBlendMode} | vis=${e.visibility} disp=${e.display}`,
    );
    if (e.className) {
      lines.push(`     class: ${e.className}`);
    }
    if (e.canvasInfo) {
      lines.push(
        `     canvas: ${e.canvasInfo.pixelWidth}x${e.canvasInfo.pixelHeight} dev px | alpha=${e.canvasInfo.alphaSetting} | pixel=${e.canvasInfo.pixelRgba}${e.canvasInfo.readNote ? ` (${e.canvasInfo.readNote})` : ''}`,
      );
    }
  }
  return lines.join('\n');
}
