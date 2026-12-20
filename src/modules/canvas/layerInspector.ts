export interface InspectedLayerRow {
  id: string;
  label: string;
  type: string;
  widthPx: number;
  heightPx: number;
  zIndex: string;
  alpha: string;
  background: string;
  blendMode: string;
  opacity: string;
  visible: boolean;
  hiddenByInspector: boolean;
  element: HTMLElement;
}

export interface CanvasSelfCheckEvent {
  timestamp: string;
  layer: string;
  issue: string;
  action: string;
}

type Listener = () => void;

const hiddenLayerIds = new Set<string>();
const canvasAlphaMap = new Map<string, boolean>();
const selfCheckEvents: CanvasSelfCheckEvent[] = [];
const listeners = new Set<Listener>();

function notify(): void {
  listeners.forEach((cb) => cb());
}

export function subscribeLayerInspector(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setLayerAlphaSetting(layerId: string, alpha: boolean): void {
  canvasAlphaMap.set(layerId, alpha);
}

export function getRecordedLayerAlpha(layerId: string): boolean | undefined {
  return canvasAlphaMap.get(layerId);
}

export function isLayerHiddenByInspector(layerId: string): boolean {
  return hiddenLayerIds.has(layerId);
}

export function toggleLayerHidden(layerId: string, hidden: boolean): void {
  if (hidden) hiddenLayerIds.add(layerId);
  else hiddenLayerIds.delete(layerId);
  notify();
}

export function resetHiddenLayers(): void {
  if (hiddenLayerIds.size === 0) return;
  hiddenLayerIds.clear();
  notify();
}

export function recordCanvasSelfCheckEvent(
  layer: string,
  issue: string,
  action: string,
): void {
  selfCheckEvents.unshift({
    timestamp: new Date().toISOString(),
    layer,
    issue,
    action,
  });
  if (selfCheckEvents.length > 40) {
    selfCheckEvents.pop();
  }
  notify();
}

export function getCanvasSelfCheckEvents(): readonly CanvasSelfCheckEvent[] {
  return selfCheckEvents;
}

export function clearCanvasSelfCheckEvents(): void {
  selfCheckEvents.length = 0;
  notify();
}

function describeElement(el: HTMLElement, idx: number): { id: string; label: string; type: string } {
  const layerAttr = el.getAttribute('data-ink-layer');
  if (layerAttr) {
    const names: Record<string, string> = {
      paper: 'Paper layer',
      objects: 'Objects / text layer',
      highlighter: 'Highlighter layer',
      static: 'Static ink & shapes layer',
      live: 'Live ink & cursor layer',
      'selection-svg': 'Selection & guides SVG',
      instruments: 'Ruler / protractor / compass',
      'diagnostics-pad': 'Ink test pad',
    };
    return {
      id: layerAttr,
      label: names[layerAttr] ?? layerAttr,
      type: el.tagName.toLowerCase(),
    };
  }
  const aria = el.getAttribute('aria-label');
  if (aria) {
    return {
      id: `aria-${idx}-${aria.slice(0, 18).replace(/\W+/g, '-')}`,
      label: aria.slice(0, 42),
      type: el.tagName.toLowerCase(),
    };
  }
  const role = el.getAttribute('role');
  const label = role
    ? `${el.tagName.toLowerCase()}[role=${role}]`
    : `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`;
  return {
    id: `dom-${idx}-${label.replace(/\W+/g, '-')}`,
    label: label.slice(0, 42),
    type: el.tagName.toLowerCase(),
  };
}

export function collectWritingAreaLayers(): InspectedLayerRow[] {
  if (typeof document === 'undefined' || typeof window === 'undefined') return [];

  const target =
    (document.querySelector('[data-ink-layer="live"]') as HTMLElement | null) ||
    (document.querySelector('[data-ink-layer="paper"]') as HTMLElement | null) ||
    (document.querySelector('[data-context-area="writing-panel"]') as HTMLElement | null);

  if (!target) return [];
  const targetRect = target.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  const rows: InspectedLayerRow[] = [];
  const seen = new Set<HTMLElement>();

  const pushEl = (el: HTMLElement, idx: number) => {
    if (seen.has(el)) return;
    seen.add(el);
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const { id, label, type } = describeElement(el, idx);
    const isCanvas = el.tagName === 'CANVAS';
    const canvasEl = isCanvas ? (el as HTMLCanvasElement) : null;
    const widthPx = canvasEl ? canvasEl.width : Math.round(rect.width * dpr);
    const heightPx = canvasEl ? canvasEl.height : Math.round(rect.height * dpr);
    const recordedAlpha = canvasAlphaMap.get(id);
    const alpha = isCanvas
      ? recordedAlpha === undefined
        ? 'true (default)'
        : String(recordedAlpha)
      : 'DOM';

    rows.push({
      id,
      label,
      type,
      widthPx,
      heightPx,
      zIndex: style.zIndex || 'auto',
      alpha,
      background: style.backgroundColor || 'transparent',
      blendMode: style.mixBlendMode || 'normal',
      opacity: style.opacity || '1',
      visible: style.visibility !== 'hidden' && style.display !== 'none',
      hiddenByInspector: hiddenLayerIds.has(id),
      element: el,
    });
  };

  // Always include all explicit writing-area layers first
  const explicit = document.querySelectorAll<HTMLElement>('[data-ink-layer]');
  explicit.forEach((el, idx) => pushEl(el, idx));

  // Then include any other overlapping positioned/floating panels above the canvas
  if (targetRect.width > 0 && targetRect.height > 0) {
    const all = document.querySelectorAll<HTMLElement>('body *');
    let extraIdx = 100;
    for (let i = 0; i < all.length; i += 1) {
      const el = all[i];
      if (seen.has(el) || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      if (el.closest('[data-layer-inspector]')) continue;
      const style = window.getComputedStyle(el);
      if (style.position !== 'fixed' && style.position !== 'absolute' && style.position !== 'sticky') {
        continue;
      }
      if (style.display === 'none' || el.contains(target)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const overlaps =
        rect.right > targetRect.left + 1 &&
        rect.left < targetRect.right - 1 &&
        rect.bottom > targetRect.top + 1 &&
        rect.top < targetRect.bottom - 1;
      if (!overlaps) continue;
      const zNum = parseInt(style.zIndex || '0', 10);
      if (Number.isFinite(zNum) && zNum < 15 && !el.getAttribute('aria-label')) continue;
      pushEl(el, extraIdx++);
      if (rows.length >= 24) break;
    }
  }

  return rows;
}

export function formatLayerReport(layers: readonly InspectedLayerRow[]): string {
  const lines = [
    'Inkdesk Layer Inspector Report',
    `Captured: ${new Date().toISOString()}`,
    `DPR: ${typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1}`,
    `Layers (${layers.length}):`,
  ];
  for (const l of layers) {
    lines.push(
      `  - ${l.label} [${l.type}] | ${l.widthPx}x${l.heightPx} dev px | z=${l.zIndex} | alpha=${l.alpha} | bg=${l.background} | blend=${l.blendMode} | opacity=${l.opacity} | visible=${l.visible}${l.hiddenByInspector ? ' (hidden by inspector)' : ''}`,
    );
  }
  if (selfCheckEvents.length > 0) {
    lines.push(`Self-check events (${selfCheckEvents.length}):`);
    for (const ev of selfCheckEvents.slice(0, 12)) {
      lines.push(`  - [${ev.timestamp}] ${ev.layer}: ${ev.issue} -> ${ev.action}`);
    }
  } else {
    lines.push('Self-check events: none recorded');
  }
  return lines.join('\n');
}
