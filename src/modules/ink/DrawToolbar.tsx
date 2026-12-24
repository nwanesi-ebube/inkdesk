import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Compass as CompassIcon,
  Copy,
  Eraser,
  Grid,
  Group,
  Hand,
  Highlighter,
  Lasso,
  Layers,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Pen,
  PenTool,
  Plus,
  Pointer,
  Radio,
  RotateCcw,
  Ruler as RulerIcon,
  Scissors,
  Settings2,
  Shapes as ShapesIcon,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Target,
  Trash2,
  Type,
  Ungroup,
  Wand2,
  X,
} from 'lucide-react';
import {
  DAY1_PEN_COLOURS,
  DEFAULT_CUSTOM_PEN,
  DEFAULT_DRAW_TOOLBAR_GROUPS,
  DEFAULT_PEN_SLOTS,
  DEFAULT_WRITING_FEEL,
  DRAW_TOOLBAR_GROUP_OPTIONS,
  ERASER_SIZE_PRESETS,
  HIGHLIGHTER_COLOURS,
  HIGHLIGHTER_WIDTH_PRESETS,
  PEN_ICON_STYLE_OPTIONS,
  PEN_STYLE_OPTIONS,
  PEN_WIDTH_PRESETS,
  POINTER_COLOUR_OPTIONS,
  PRESSURE_FEEL_OPTIONS,
  SHAPE_FILL_COLOURS,
  SHAPE_TOOL_OPTIONS,
  WRITE_FEEL_APPLY_OPTIONS,
  WRITING_FEEL_PRESETS,
} from '../../constants/app';
import type {
  ActiveCanvasTool,
  AppSettings,
  CustomPenSettings,
  CustomPenTexture,
  DrawToolbarGroupId,
  EraserMode,
  EraserTarget,
  FavouritePenPreset,
  FingerAction,
  InkPredictionLevel,
  InkSmoothingLevel,
  KeyboardShortcutsMap,
  PageElement,
  PenIconStyle,
  PenSlot,
  PenToolKind,
  PressureFeel,
  RibbonCollapseMode,
  SelectionMode,
  ShapeKind,
  TextElement,
  WriteFeelApplyTo,
  WritingFeelConfig,
  WritingFeelPreset,
} from '../../types/inkdesk';
import { OverflowBar, type OverflowBarItem } from '../toolbar/OverflowBar';
import { PenToolIcon } from './PenIcons';
import { PenTipMarkerPicker } from './PenTipMarkerPicker';
import { TrailTryPad } from './TrailTryPad';
import { formatFeelPresetLabel, mapStyleToLegacyTrailMode, resolveTrailConfig } from './trailPolicy';

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

const FONT_FAMILIES = [
  { label: 'Atkinson Hyperlegible', value: '"Atkinson Hyperlegible", sans-serif' },
  { label: 'Sans (Arial)', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Serif (Georgia)', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Mono (Courier)', value: '"Courier New", Courier, monospace' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
];

const FONT_SIZES = ['11px', '13px', '15px', '18px', '20px', '24px', '28px', '36px', '48px'];

type OpenFlyoutId =
  | null
  | 'all-pens'
  | 'slot-edit'
  | 'ink'
  | 'measure'
  | 'point'
  | 'pen-settings'
  | 'feel'
  | 'input'
  | 'more'
  | 'customise'
  | 'select-mode'
  | 'mobile-sheet';

export interface InkFlyoutPanelProps {
  settings: AppSettings;
  activeTool: ActiveCanvasTool;
  disabled?: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRecordRecentColour: (colour: string) => void;
  onSaveFavouritePen: () => void;
  onApplyFavouritePen: (fav: FavouritePenPreset) => void;
  onRemoveFavouritePen: (id: string) => void;
  onClose?: () => void;
}

/** Shared Ink flyout used by Row A Ink button and hidden-mode ActiveToolChip. */
export const InkFlyoutPanel: React.FC<InkFlyoutPanelProps> = ({
  settings,
  activeTool,
  disabled = false,
  onUpdateSettings,
  onRecordRecentColour,
  onSaveFavouritePen,
  onApplyFavouritePen,
  onRemoveFavouritePen,
  onClose,
}) => {
  const isHighlighter = activeTool === 'highlighter';
  const currentColour = isHighlighter
    ? settings.highlighterColour ?? HIGHLIGHTER_COLOURS[0].value
    : settings.defaultPenColour;
  const currentWidth = isHighlighter
    ? settings.highlighterWidth ?? HIGHLIGHTER_WIDTH_PRESETS[1].units
    : settings.defaultPenWidth;
  const currentOpacity = isHighlighter
    ? settings.highlighterOpacity ?? 0.38
    : settings.penOpacity ?? 1;
  const activePenStyle = settings.activePenStyle ?? 'ballpoint';
  const penPressure = settings.penPressureSensitivity ?? 0.75;
  const penSmoothing = settings.penSmoothing ?? 0.55;
  const favourites = settings.favouritePens ?? [];
  const recentColours = (settings.recentPenColours ?? []).slice(0, 6);
  const presets = isHighlighter ? HIGHLIGHTER_COLOURS : DAY1_PEN_COLOURS;
  const widthPresets = isHighlighter ? HIGHLIGHTER_WIDTH_PRESETS : PEN_WIDTH_PRESETS;

  const setColour = (colour: string) => {
    if (isHighlighter) {
      onUpdateSettings({ highlighterColour: colour });
    } else {
      onUpdateSettings({ defaultPenColour: colour });
    }
    onRecordRecentColour(colour);
  };

  const setWidth = (width: number) => {
    if (isHighlighter) {
      onUpdateSettings({ highlighterWidth: width });
    } else {
      onUpdateSettings({ defaultPenWidth: width });
    }
  };

  const setOpacity = (opacity: number) => {
    if (isHighlighter) {
      onUpdateSettings({ highlighterOpacity: opacity });
    } else {
      onUpdateSettings({ penOpacity: opacity });
    }
  };

  const updateCustomField = (patch: Partial<CustomPenSettings>) => {
    const cur = settings.customPen ?? DEFAULT_CUSTOM_PEN;
    onUpdateSettings({ customPen: { ...cur, ...patch } });
  };

  const strokePreviewWidth = Math.max(1.2, Math.min(22, isHighlighter ? currentWidth * 0.55 : currentWidth * 1.4));

  return (
    <div className="w-[300px] max-w-[calc(100vw-24px)] space-y-3 text-xs text-[var(--ink-text)]">
      <div className="flex items-center justify-between">
        <span className="font-semibold">
          {isHighlighter ? 'Highlighter ink' : 'Ink colour & width'}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ink menu"
            className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Live stroke preview */}
      <div className="flex h-12 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-white px-3 shadow-inner">
        <svg viewBox="0 0 240 40" className="h-10 w-full" aria-hidden="true">
          <path
            d="M 14 26 C 55 8, 92 34, 134 18 C 166 7, 198 28, 226 17"
            fill="none"
            stroke={currentColour}
            strokeWidth={strokePreviewWidth}
            strokeOpacity={currentOpacity}
            strokeLinecap={isHighlighter ? 'butt' : 'round'}
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Preset swatches + custom */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-[var(--ink-text-muted)]">Colours</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((c) => {
            const selected = currentColour.toLowerCase() === c.value.toLowerCase();
            return (
              <button
                key={c.id}
                type="button"
                disabled={disabled}
                onClick={() => setColour(c.value)}
                aria-label={c.label}
                aria-pressed={selected}
                title={c.label}
                className={`h-7 w-7 rounded-full border transition-transform disabled:opacity-40 ${
                  selected
                    ? 'scale-110 border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)]'
                    : 'border-black/25 hover:scale-105'
                }`}
                style={{ backgroundColor: c.value }}
              />
            );
          })}
          <label
            title="Custom colour"
            className="flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--ink-border)] bg-[var(--ink-surface)]"
          >
            <input
              type="color"
              disabled={disabled}
              value={currentColour}
              aria-label="Custom ink colour"
              onChange={(e) => setColour(e.target.value)}
              className="h-9 w-9 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
        </div>
      </div>

      {/* Recent colours */}
      {recentColours.length > 0 && (
        <div className="space-y-1">
          <span className="block text-[11px] font-medium text-[var(--ink-text-muted)]">Recent</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {recentColours.map((col) => (
              <button
                key={col}
                type="button"
                disabled={disabled}
                onClick={() => setColour(col)}
                aria-label={`Recent colour ${col}`}
                title={col}
                className={`h-6 w-6 rounded-full border ${
                  currentColour.toLowerCase() === col.toLowerCase()
                    ? 'border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)]'
                    : 'border-black/25'
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Width presets & slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[var(--ink-text-muted)]">Width</span>
          <span className="tabular-nums font-semibold">
            {Math.round(currentWidth * 10) / 10} u
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          {widthPresets.map((w) => {
            const selected = Math.abs(currentWidth - w.units) < 0.3;
            return (
              <button
                key={w.id}
                type="button"
                disabled={disabled}
                onClick={() => setWidth(w.units)}
                aria-pressed={selected}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                  selected
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] text-[var(--ink-text-muted)] hover:border-[var(--ink-accent)]'
                }`}
              >
                {w.label}
              </button>
            );
          })}
        </div>
        <input
          type="range"
          disabled={disabled}
          min={isHighlighter ? 8 : 1}
          max={isHighlighter ? 44 : 24}
          step={isHighlighter ? 1 : 0.5}
          value={currentWidth}
          onChange={(e) => setWidth(parseFloat(e.target.value))}
          aria-label="Ink width slider"
          className="w-full accent-[var(--ink-accent)]"
        />
      </div>

      {/* Opacity slider */}
      <label className="block space-y-1">
        <span className="flex justify-between text-[11px]">
          <span className="font-medium text-[var(--ink-text-muted)]">Opacity</span>
          <span className="tabular-nums font-semibold">{Math.round(currentOpacity * 100)}%</span>
        </span>
        <input
          type="range"
          disabled={disabled}
          min={0.1}
          max={1}
          step={0.05}
          value={currentOpacity}
          onChange={(e) => setOpacity(parseFloat(e.target.value))}
          aria-label="Ink opacity slider"
          className="w-full accent-[var(--ink-accent)]"
        />
      </label>

      {/* Pen-specific tuning & favourites */}
      {!isHighlighter && (
        <div className="space-y-2 border-t border-[var(--ink-border)] pt-2">
          <label className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-[var(--ink-text-muted)]">Pen style</span>
            <select
              value={activePenStyle}
              disabled={disabled}
              onChange={(e) =>
                onUpdateSettings({
                  activePenStyle: e.target.value as Exclude<PenToolKind, 'highlighter'>,
                })
              }
              aria-label="Pen style"
              className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium"
            >
              {PEN_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-0.5">
            <span className="flex justify-between text-[11px]">
              <span className="text-[var(--ink-text-muted)]">Pressure sensitivity</span>
              <span className="tabular-nums">{Math.round(penPressure * 100)}%</span>
            </span>
            <input
              type="range"
              disabled={disabled}
              min={0}
              max={1}
              step={0.05}
              value={penPressure}
              onChange={(e) =>
                onUpdateSettings({ penPressureSensitivity: parseFloat(e.target.value) })
              }
              className="w-full accent-[var(--ink-accent)]"
            />
          </label>

          <label className="block space-y-0.5">
            <span className="flex justify-between text-[11px]">
              <span className="text-[var(--ink-text-muted)]">Smoothing</span>
              <span className="tabular-nums">{Math.round(penSmoothing * 100)}%</span>
            </span>
            <input
              type="range"
              disabled={disabled}
              min={0}
              max={1}
              step={0.05}
              value={penSmoothing}
              onChange={(e) => onUpdateSettings({ penSmoothing: parseFloat(e.target.value) })}
              className="w-full accent-[var(--ink-accent)]"
            />
          </label>

          {activePenStyle === 'calligraphy' && (
            <label className="block space-y-0.5">
              <span className="flex justify-between text-[11px]">
                <span className="text-[var(--ink-text-muted)]">Calligraphy nib angle</span>
                <span className="tabular-nums">{settings.calligraphyNibAngleDeg ?? 45}°</span>
              </span>
              <input
                type="range"
                disabled={disabled}
                min={0}
                max={90}
                step={5}
                value={settings.calligraphyNibAngleDeg ?? 45}
                onChange={(e) =>
                  onUpdateSettings({ calligraphyNibAngleDeg: parseInt(e.target.value, 10) })
                }
                className="w-full accent-[var(--ink-accent)]"
              />
            </label>
          )}

          {activePenStyle === 'custom' && (
            <div className="space-y-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/60 p-2">
              <div className="text-[11px] font-semibold">Custom pen shape</div>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Min width factor</span>
                  <span>{(settings.customPen?.minWidthFactor ?? DEFAULT_CUSTOM_PEN.minWidthFactor).toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={settings.customPen?.minWidthFactor ?? DEFAULT_CUSTOM_PEN.minWidthFactor}
                  onChange={(e) => updateCustomField({ minWidthFactor: parseFloat(e.target.value) })}
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Max width factor</span>
                  <span>{(settings.customPen?.maxWidthFactor ?? DEFAULT_CUSTOM_PEN.maxWidthFactor).toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={2.6}
                  step={0.05}
                  value={settings.customPen?.maxWidthFactor ?? DEFAULT_CUSTOM_PEN.maxWidthFactor}
                  onChange={(e) => updateCustomField({ maxWidthFactor: parseFloat(e.target.value) })}
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Taper</span>
                  <span>{Math.round((settings.customPen?.taper ?? DEFAULT_CUSTOM_PEN.taper) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.customPen?.taper ?? DEFAULT_CUSTOM_PEN.taper}
                  onChange={(e) => updateCustomField({ taper: parseFloat(e.target.value) })}
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[10px] text-[var(--ink-text-muted)]">Texture</span>
                <select
                  value={settings.customPen?.texture ?? 'none'}
                  onChange={(e) =>
                    updateCustomField({ texture: e.target.value as CustomPenTexture })
                  }
                  className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px]"
                >
                  <option value="none">Smooth ink (none)</option>
                  <option value="grain">Pencil grain</option>
                  <option value="soft">Soft tooth</option>
                </select>
              </label>
            </div>
          )}

          {/* Favourites */}
          <div className="space-y-1.5 border-t border-[var(--ink-border)] pt-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--ink-text-muted)]">Favourites</span>
              <button
                type="button"
                disabled={disabled}
                onClick={onSaveFavouritePen}
                className="inline-flex items-center gap-1 rounded-md border border-dashed border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)]"
              >
                <Star className="h-3 w-3" />
                <span>Save current</span>
              </button>
            </div>
            {favourites.length === 0 ? (
              <p className="text-[11px] text-[var(--ink-text-muted)]">No saved favourites yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {favourites.map((fav) => (
                  <div
                    key={fav.id}
                    className="inline-flex items-center rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/60 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => onApplyFavouritePen(fav)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 hover:text-[var(--ink-accent)]"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/20"
                        style={{ backgroundColor: fav.colour }}
                      />
                      <span>{fav.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFavouritePen(fav.id)}
                      aria-label={`Remove ${fav.label}`}
                      className="px-1 py-0.5 text-[var(--ink-text-muted)] hover:text-[var(--ink-danger)]"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const TOOL_ICON_MAP: Record<ActiveCanvasTool, React.ComponentType<{ className?: string }>> = {
  pen: Pen,
  highlighter: Highlighter,
  eraser: Eraser,
  select: Lasso,
  text: Type,
  shape: ShapesIcon,
  hand: Hand,
  pointer: MousePointer2,
  'line-pointer': Minus,
  laser: Pointer,
};

const TOOL_LABEL_MAP: Record<ActiveCanvasTool, string> = {
  pen: 'Pen',
  highlighter: 'Highlighter',
  eraser: 'Eraser',
  select: 'Select',
  text: 'Text',
  shape: 'Shapes',
  hand: 'Hand',
  pointer: 'Spotlight',
  'line-pointer': 'Line pointer',
  laser: 'Laser',
};

export interface ActiveToolChipProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRecordRecentColour: (colour: string) => void;
  onSaveFavouritePen: () => void;
  onApplyFavouritePen: (fav: FavouritePenPreset) => void;
  onRemoveFavouritePen: (id: string) => void;
  onExpandToolbar: () => void;
  shortcutLabel: string;
}

/** Small active-tool chip displayed beside menu tabs when the tools bar is hidden. */
export const ActiveToolChip: React.FC<ActiveToolChipProps> = ({
  settings,
  onUpdateSettings,
  onRecordRecentColour,
  onSaveFavouritePen,
  onApplyFavouritePen,
  onRemoveFavouritePen,
  onExpandToolbar,
  shortcutLabel,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const activeTool: ActiveCanvasTool = settings.activeTool ?? 'pen';
  const Icon = TOOL_ICON_MAP[activeTool] ?? Pen;
  const isHighlighter = activeTool === 'highlighter';
  const isPointer = activeTool === 'pointer' || activeTool === 'line-pointer' || activeTool === 'laser';
  const colour = isHighlighter
    ? settings.highlighterColour ?? HIGHLIGHTER_COLOURS[0].value
    : isPointer
      ? settings.pointerColour ?? POINTER_COLOUR_OPTIONS[0].value
      : settings.defaultPenColour;
  const width = isHighlighter
    ? settings.highlighterWidth ?? HIGHLIGHTER_WIDTH_PRESETS[1].units
    : settings.defaultPenWidth;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative flex shrink-0 items-center gap-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${TOOL_LABEL_MAP[activeTool]} — click for ink options`}
        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 text-xs font-medium text-[var(--ink-text)] shadow-xs hover:border-[var(--ink-accent)]"
      >
        <Icon className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
        <span
          aria-hidden="true"
          className="h-3 w-3 rounded-full border border-black/25"
          style={{ backgroundColor: colour }}
        />
        <span className="tabular-nums text-[11px] text-[var(--ink-text-muted)]">
          {Math.round(width * 10) / 10}
        </span>
      </button>
      <button
        type="button"
        onClick={onExpandToolbar}
        title={`Show tools bar (${shortcutLabel})`}
        aria-label={`Show tools bar (${shortcutLabel})`}
        className="inline-flex h-7 items-center justify-center rounded-md border border-transparent px-1 text-[var(--ink-text-muted)] hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Active tool ink options"
          className="absolute top-full left-0 z-50 mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-2xl"
        >
          <InkFlyoutPanel
            settings={settings}
            activeTool={activeTool}
            onUpdateSettings={onUpdateSettings}
            onRecordRecentColour={onRecordRecentColour}
            onSaveFavouritePen={onSaveFavouritePen}
            onApplyFavouritePen={onApplyFavouritePen}
            onRemoveFavouritePen={onRemoveFavouritePen}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
};

export interface DrawToolbarProps {
  settings: AppSettings;
  collapseMode: RibbonCollapseMode;
  autoCollapse: boolean;
  propertiesBarVisible: boolean;
  drawingBarVisible: boolean;
  isReadOnly: boolean;
  selectedElements: PageElement[];
  clipboardCount: number;
  rulerVisible: boolean;
  protractorVisible: boolean;
  compassVisible: boolean;
  activeTiptapEditor: Editor | null;
  activeTextElement: TextElement | null;
  shortcuts: KeyboardShortcutsMap;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRecordRecentColour: (colour: string) => void;
  onToggleRuler: () => void;
  onToggleProtractor: () => void;
  onToggleCompass: () => void;
  onSaveFavouritePen: () => void;
  onApplyFavouritePen: (fav: FavouritePenPreset) => void;
  onRemoveFavouritePen: (id: string) => void;
  onCutSelection: () => void;
  onCopySelection: () => void;
  onPasteSelection: () => void;
  onDuplicateSelection: () => void;
  onDeleteSelection: () => void;
  onGroupSelection: () => void;
  onUngroupSelection: () => void;
  onRecolourSelection: (colour: string) => void;
  onResizeStrokeThickness: (width: number) => void;
  onAlignSelection: (align: AlignMode) => void;
  onUpdateTextBoxStyle: (
    elementId: string,
    patch: Partial<
      Pick<TextElement, 'backgroundColour' | 'direction' | 'lineSpacing' | 'paragraphSpacing'>
    >,
    label: string,
  ) => void;
  onCycleCollapseMode: () => void;
  onToolChosen?: () => void;
}

export const DrawToolbar: React.FC<DrawToolbarProps> = ({
  settings,
  collapseMode,
  autoCollapse,
  propertiesBarVisible,
  drawingBarVisible,
  isReadOnly,
  selectedElements,
  clipboardCount,
  rulerVisible,
  protractorVisible,
  compassVisible,
  activeTiptapEditor,
  activeTextElement,
  shortcuts,
  onUpdateSettings,
  onRecordRecentColour,
  onToggleRuler,
  onToggleProtractor,
  onToggleCompass,
  onSaveFavouritePen,
  onApplyFavouritePen,
  onRemoveFavouritePen,
  onCutSelection,
  onCopySelection,
  onPasteSelection,
  onDuplicateSelection,
  onDeleteSelection,
  onGroupSelection,
  onUngroupSelection,
  onRecolourSelection,
  onResizeStrokeThickness,
  onAlignSelection,
  onUpdateTextBoxStyle,
  onCycleCollapseMode,
  onToolChosen,
}) => {
  const isCompact = collapseMode === 'compact';
  const showLabels = collapseMode === 'expanded';
  const activeTool: ActiveCanvasTool = settings.activeTool ?? 'pen';
  const visibleGroups: Record<DrawToolbarGroupId, boolean> = useMemo(
    () => ({
      ...DEFAULT_DRAW_TOOLBAR_GROUPS,
      ...(settings.drawToolbarGroups ?? {}),
    }),
    [settings.drawToolbarGroups],
  );

  const [openFlyout, setOpenFlyout] = useState<OpenFlyoutId>(null);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [penOffset, setPenOffset] = useState(0);
  const [addingNewSlot, setAddingNewSlot] = useState(false);
  const [newSlotTool, setNewSlotTool] = useState<PenToolKind>('ballpoint');
  const [newSlotName, setNewSlotName] = useState('');
  const [confirmResetGallery, setConfirmResetGallery] = useState(false);
  const [visiblePenCount, setVisiblePenCount] = useState(6);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const rowARef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const slots = settings.penSlots && settings.penSlots.length > 0 ? settings.penSlots : DEFAULT_PEN_SLOTS;
  const activeSlotId = settings.activePenSlotId ?? null;
  const iconStyle: PenIconStyle = settings.penIconStyle ?? 'gallery';
  const isPenOrHlActive = activeTool === 'pen' || activeTool === 'highlighter';
  const writingFeel: WritingFeelConfig = {
    ...DEFAULT_WRITING_FEEL,
    ...(settings.writingFeel ?? {}),
  };
  const hlColour = settings.highlighterColour ?? HIGHLIGHTER_COLOURS[0].value;
  const hlWidth = settings.highlighterWidth ?? HIGHLIGHTER_WIDTH_PRESETS[1].units;
  const hlOpacity = settings.highlighterOpacity ?? 0.38;
  const eraserMode: EraserMode = settings.eraserMode ?? 'partial';
  const eraserSize = settings.eraserSize ?? ERASER_SIZE_PRESETS[0].units;
  const eraserTarget: EraserTarget = settings.eraserTarget ?? 'all';
  const selectionMode: SelectionMode = settings.selectionMode ?? 'lasso';
  const activeShapeKind: ShapeKind = settings.activeShapeKind ?? 'rectangle';
  const shapeStrokeColour = settings.shapeStrokeColour ?? settings.defaultPenColour;
  const shapeFillColour = settings.shapeFillColour ?? 'transparent';
  const shapeStrokeWidth = settings.shapeStrokeWidth ?? 2.6;
  const shapeOpacity = settings.shapeOpacity ?? 1;
  const snapToGrid = settings.snapToGrid ?? false;
  const alignmentGuides = settings.alignmentGuides ?? true;
  const shapeRecognition = settings.shapeRecognition ?? true;
  const fingerAction: FingerAction = settings.fingerAction ?? 'draw';
  const penOnlyMode = settings.penOnlyMode ?? false;
  const pointerColour = settings.pointerColour ?? POINTER_COLOUR_OPTIONS[0].value;
  const pointerSize = settings.pointerSize ?? 1;
  const hasGroupedSelection = selectedElements.some((el) => el.groupId !== null);

  const activeInkColour =
    activeTool === 'highlighter'
      ? hlColour
      : activeTool === 'pointer' || activeTool === 'line-pointer' || activeTool === 'laser'
        ? pointerColour
        : settings.defaultPenColour;
  const activeInkWidth = activeTool === 'highlighter' ? hlWidth : settings.defaultPenWidth;

  const isPointerActive =
    activeTool === 'pointer' || activeTool === 'line-pointer' || activeTool === 'laser';
  const activeMeasureCount =
    (rulerVisible ? 1 : 0) + (protractorVisible ? 1 : 0) + (compassVisible ? 1 : 0);
  const activeAssistCount =
    (snapToGrid ? 1 : 0) + (alignmentGuides ? 1 : 0) + (shapeRecognition ? 1 : 0);

  // Dynamically fit visible pen slots to container width (OverflowBar handles group compaction & More overflow)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let rafId = 0;
    const compute = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      if (w < 640) {
        setVisiblePenCount(0);
        return;
      }
      const nextPens = w >= 1560 ? 6 : w >= 1360 ? 5 : w >= 1180 ? 4 : w >= 1000 ? 3 : 2;
      setVisiblePenCount(nextPens);
    };
    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        compute();
      });
    };
    compute();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    window.visualViewport?.addEventListener("resize", schedule);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, []);

  // Clamp pen gallery offset
  const maxPenOffset = Math.max(0, slots.length - Math.max(1, visiblePenCount));
  const clampedOffset = Math.min(penOffset, maxPenOffset);
  const shownSlots =
    visiblePenCount > 0 ? slots.slice(clampedOffset, clampedOffset + visiblePenCount) : [];

  // Close flyout on outside click or Escape (restoring focus to trigger)
  useEffect(() => {
    if (!openFlyout) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenFlyout(null);
        setEditingSlotId(null);
        setAddingNewSlot(false);
        setConfirmResetGallery(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpenFlyout(null);
        setEditingSlotId(null);
        setAddingNewSlot(false);
        setConfirmResetGallery(false);
        lastTriggerRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [openFlyout]);

  const toggleFlyout = (id: OpenFlyoutId, trigger?: HTMLElement | null) => {
    if (trigger) lastTriggerRef.current = trigger;
    setOpenFlyout((cur) => {
      if (cur === id) {
        setEditingSlotId(null);
        setAddingNewSlot(false);
        setConfirmResetGallery(false);
        return null;
      }
      return id;
    });
  };

  const selectTool = useCallback(
    (tool: ActiveCanvasTool, extraPatch?: Partial<AppSettings>) => {
      onUpdateSettings({ activeTool: tool, ...(extraPatch ?? {}) });
      setOpenFlyout(null);
      if (onToolChosen) onToolChosen();
    },
    [onUpdateSettings, onToolChosen],
  );

  const handleSelectSlot = useCallback(
    (slot: PenSlot, trigger?: HTMLElement | null) => {
      if (isReadOnly) return;
      const isAlreadySelected = isPenOrHlActive && activeSlotId === slot.id;
      if (isAlreadySelected) {
        if (trigger) lastTriggerRef.current = trigger;
        setEditingSlotId((prev) => (prev === slot.id && openFlyout === 'slot-edit' ? null : slot.id));
        setOpenFlyout((prev) => (prev === 'slot-edit' && editingSlotId === slot.id ? null : 'slot-edit'));
        return;
      }
      setEditingSlotId(null);
      setOpenFlyout(null);
      if (slot.tool === 'highlighter') {
        onUpdateSettings({
          activeTool: 'highlighter',
          activePenSlotId: slot.id,
          highlighterColour: slot.colour,
          highlighterWidth: slot.width,
          highlighterOpacity: slot.opacity,
        });
      } else {
        onUpdateSettings({
          activeTool: 'pen',
          activePenSlotId: slot.id,
          activePenStyle: slot.tool,
          defaultPenColour: slot.colour,
          defaultPenWidth: slot.width,
          penOpacity: slot.opacity,
          ...(slot.nibAngleDeg !== undefined ? { calligraphyNibAngleDeg: slot.nibAngleDeg } : {}),
          ...(slot.pressureSensitivity !== undefined
            ? { penPressureSensitivity: slot.pressureSensitivity }
            : {}),
          ...(slot.smoothing !== undefined ? { penSmoothing: slot.smoothing } : {}),
          ...(slot.custom ? { customPen: { ...slot.custom } } : {}),
        });
      }
      if (onToolChosen) onToolChosen();
    },
    [isReadOnly, isPenOrHlActive, activeSlotId, openFlyout, editingSlotId, onUpdateSettings, onToolChosen],
  );

  const handleUpdateSlot = (slotId: string, patch: Partial<PenSlot>) => {
    const nextList = slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s));
    const updated = nextList.find((s) => s.id === slotId);
    const settingsPatch: Partial<AppSettings> = { penSlots: nextList };
    if (updated && activeSlotId === slotId) {
      if (updated.tool === 'highlighter') {
        settingsPatch.highlighterColour = updated.colour;
        settingsPatch.highlighterWidth = updated.width;
        settingsPatch.highlighterOpacity = updated.opacity;
      } else {
        settingsPatch.defaultPenColour = updated.colour;
        settingsPatch.defaultPenWidth = updated.width;
        settingsPatch.penOpacity = updated.opacity;
        if (updated.nibAngleDeg !== undefined) {
          settingsPatch.calligraphyNibAngleDeg = updated.nibAngleDeg;
        }
        if (updated.custom) settingsPatch.customPen = { ...updated.custom };
      }
    }
    onUpdateSettings(settingsPatch);
  };

  const handleCreateSlot = () => {
    const styleInfo = PEN_STYLE_OPTIONS.find((o) => o.id === newSlotTool);
    const label =
      newSlotName.trim() || (newSlotTool === 'highlighter' ? 'Highlighter' : styleInfo?.label ?? 'Pen');
    const created: PenSlot = {
      id: `slot-${crypto.randomUUID().slice(0, 8)}`,
      name: label,
      tool: newSlotTool,
      colour: newSlotTool === 'highlighter' ? '#FFE14D' : '#2253C8',
      width: newSlotTool === 'highlighter' ? 20 : newSlotTool === 'fineliner' ? 1.8 : 3.6,
      opacity: newSlotTool === 'highlighter' ? 0.38 : 1,
      nibAngleDeg: newSlotTool === 'calligraphy' ? 45 : undefined,
      pressureSensitivity: newSlotTool === 'fineliner' || newSlotTool === 'highlighter' ? 0 : 0.75,
      smoothing: 0.5,
      custom: newSlotTool === 'custom' ? { ...DEFAULT_CUSTOM_PEN } : undefined,
    };
    onUpdateSettings({
      penSlots: [...slots, created],
      activePenSlotId: created.id,
      ...(created.tool === 'highlighter'
        ? {
            activeTool: 'highlighter',
            highlighterColour: created.colour,
            highlighterWidth: created.width,
            highlighterOpacity: created.opacity,
          }
        : {
            activeTool: 'pen',
            activePenStyle: created.tool,
            defaultPenColour: created.colour,
            defaultPenWidth: created.width,
            penOpacity: created.opacity,
            ...(created.custom ? { customPen: { ...created.custom } } : {}),
          }),
    });
    setNewSlotName('');
    setAddingNewSlot(false);
    setEditingSlotId(created.id);
    setOpenFlyout('slot-edit');
  };

  const handleDuplicateSlot = (slot: PenSlot) => {
    const copy: PenSlot = {
      ...slot,
      id: `slot-${crypto.randomUUID().slice(0, 8)}`,
      name: `${slot.name} copy`.slice(0, 24),
      custom: slot.custom ? { ...slot.custom } : undefined,
    };
    onUpdateSettings({
      penSlots: [...slots, copy],
      activePenSlotId: copy.id,
    });
  };

  const handleDeleteSlot = (slotId: string) => {
    if (slots.length <= 1) return;
    const nextList = slots.filter((s) => s.id !== slotId);
    onUpdateSettings({
      penSlots: nextList,
      activePenSlotId: activeSlotId === slotId ? nextList[0].id : activeSlotId,
    });
    if (editingSlotId === slotId) {
      setEditingSlotId(null);
      setOpenFlyout('all-pens');
    }
  };

  const handleResetSlots = () => {
    const defaults = DEFAULT_PEN_SLOTS.map((s) => ({
      ...s,
      custom: s.custom ? { ...s.custom } : undefined,
    }));
    onUpdateSettings({
      penSlots: defaults,
      activePenSlotId: defaults[0].id,
      activeTool: 'pen',
      activePenStyle: 'ballpoint',
      defaultPenColour: defaults[0].colour,
      defaultPenWidth: defaults[0].width,
      penOpacity: defaults[0].opacity,
    });
    setConfirmResetGallery(false);
  };

  const handleToolbarKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') {
      return;
    }
    const group = target.closest<HTMLElement>('[data-tb-group]');
    if (!group) return;
    const buttons = Array.from(
      group.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
    ).filter((b) => b.offsetParent !== null);
    if (buttons.length <= 1) return;
    const idx = buttons.indexOf(target as HTMLButtonElement);
    if (idx === -1) return;
    e.preventDefault();
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % buttons.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = buttons.length - 1;
    buttons[nextIdx].focus();
  };

  const writeFeelApplyTo: WriteFeelApplyTo = settings.writeFeelApplyTo ?? 'board';
  const trailCfg = resolveTrailConfig(writingFeel);

  const updateWritingFeel = (patch: Partial<WritingFeelConfig>, applyToOverride?: WriteFeelApplyTo) => {
    const target = applyToOverride ?? writeFeelApplyTo;
    const baseBoard: WritingFeelConfig = {
      ...DEFAULT_WRITING_FEEL,
      ...(settings.writingFeel ?? {}),
    };
    const baseRef: WritingFeelConfig = {
      ...DEFAULT_WRITING_FEEL,
      ...(settings.referenceWritingFeel ?? {}),
    };
    const mergeFeel = (base: WritingFeelConfig): WritingFeelConfig => {
      const merged: WritingFeelConfig = { ...base, ...patch };
      const nextEnabled =
        typeof merged.trailEnabled === 'boolean' ? merged.trailEnabled : DEFAULT_WRITING_FEEL.trailEnabled;
      const nextStyle = merged.trailStyle ?? DEFAULT_WRITING_FEEL.trailStyle;
      return {
        ...merged,
        trailEnabled: nextEnabled,
        trailStyle: nextStyle,
        trailMode: mapStyleToLegacyTrailMode(nextEnabled, nextStyle),
        delegatedInkTrail: nextEnabled && nextStyle === 'os-sync',
        prediction:
          nextEnabled && nextStyle === 'match-ink'
            ? patch.prediction ?? (merged.prediction === 'off' ? 'light' : merged.prediction)
            : 'off',
      };
    };
    const nextPatch: Partial<AppSettings> = {};
    if (target === 'board' || target === 'both') {
      nextPatch.writingFeel = mergeFeel(baseBoard);
    }
    if (target === 'reference' || target === 'both') {
      nextPatch.referenceWritingFeel = mergeFeel(baseRef);
    }
    if (typeof patch.performanceMode === 'boolean') {
      nextPatch.performanceMode = patch.performanceMode;
    }
    onUpdateSettings(nextPatch);
  };

  const applyFeelPreset = (presetId: Exclude<WritingFeelPreset, 'custom' | 'fastest'>) => {
    const cfg = WRITING_FEEL_PRESETS[presetId].config;
    updateWritingFeel({ ...cfg });
  };

  const renderFeelMenuContent = () => (
    <div className="w-[270px] max-w-[calc(100vw-32px)] space-y-2.5 text-xs">
      <div className="font-semibold">Write feel</div>
      <div className="space-y-1">
        {(['reference', 'natural', 'fast', 'smooth'] as const).map((presetId) => {
          const p = WRITING_FEEL_PRESETS[presetId];
          const active = writingFeel.preset === presetId;
          return (
            <button
              key={presetId}
              type="button"
              aria-pressed={active}
              onClick={() => {
                applyFeelPreset(presetId);
                setOpenFlyout(null);
              }}
              className={`flex w-full items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left ${
                active
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
              }`}
            >
              <span>
                <span className="block font-semibold text-[var(--ink-text)]">{p.label}</span>
                <span className="block text-[10px] text-[var(--ink-text-muted)]">{p.description}</span>
              </span>
              {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
            </button>
          );
        })}
        {writingFeel.preset === 'custom' && (
          <div className="rounded-lg border border-[var(--ink-accent)]/50 bg-[var(--ink-accent)]/5 px-2.5 py-1 text-[10px] font-medium text-[var(--ink-accent)]">
            Custom — your current mix of trail, prediction &amp; smoothing
          </div>
        )}
      </div>
      <div className="space-y-1 border-t border-[var(--ink-border)] pt-2">
        <div className="text-[10px] font-semibold text-[var(--ink-text-muted)]">Apply to</div>
        <div className="grid grid-cols-3 gap-1">
          {WRITE_FEEL_APPLY_OPTIONS.map((opt) => {
            const active = writeFeelApplyTo === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateSettings({ writeFeelApplyTo: opt.id })}
                className={`rounded border px-1.5 py-1 text-[10px] font-medium ${
                  active
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] bg-[var(--ink-surface)]'
                }`}
              >
                {opt.id === 'board' ? 'Board' : opt.id === 'reference' ? 'Reference' : 'Both'}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const showRowA = drawingBarVisible;
  const showRowB =
    collapseMode === 'expanded' &&
    propertiesBarVisible &&
    activeTool !== 'pen' &&
    activeTool !== 'hand';

  const editingSlot = editingSlotId ? slots.find((s) => s.id === editingSlotId) ?? null : null;

  if (!drawingBarVisible && !propertiesBarVisible) {
    return (
      <div className="flex w-full items-center justify-between text-xs text-[var(--ink-text-muted)]">
        <span>Drawing bar and properties bar are hidden (toggle them under View).</span>
        <button
          type="button"
          onClick={() => onUpdateSettings({ drawingBarVisible: true, propertiesBarVisible: true })}
          className="font-medium text-[var(--ink-accent)] hover:underline"
        >
          Restore drawing bars
        </button>
      </div>
    );
  }

  const toolBtnClass = (active: boolean) =>
    `ink-tb-btn inline-flex shrink-0 items-center justify-center gap-1 rounded-md border px-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] disabled:opacity-40 ${
      active
        ? 'border-black/20 text-[#17233F] shadow-xs'
        : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
    }`;

  const groupBtnClass = (active: boolean) =>
    `ink-tb-btn inline-flex shrink-0 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] disabled:opacity-40 ${
      active
        ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
        : 'border-transparent text-[var(--ink-text-muted)] hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
    }`;

  const renderGroupDivider = (key: string) => (
    <div key={key} className="mx-0.5 h-5 w-px shrink-0 bg-[var(--ink-border)]" aria-hidden="true" />
  );

  // Measure menu content (reused in desktop dropdown, More menu, and mobile bottom sheet)
  const renderMeasureItems = () => (
    <div className="space-y-0.5">
      {[
        { label: 'Ruler (cm / mm)', icon: RulerIcon, active: rulerVisible, toggle: onToggleRuler },
        { label: 'Protractor', icon: Sparkles, active: protractorVisible, toggle: onToggleProtractor },
        { label: 'Compass', icon: CompassIcon, active: compassVisible, toggle: onToggleCompass },
      ].map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            type="button"
            onClick={item.toggle}
            aria-pressed={item.active}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-[var(--ink-surface-muted)]"
          >
            <span className="inline-flex items-center gap-2">
              <Icon className="h-4 w-4 text-[var(--ink-accent)]" />
              <span>{item.label}</span>
            </span>
            {item.active && <Check className="h-3.5 w-3.5 text-[var(--ink-accent)]" />}
          </button>
        );
      })}
    </div>
  );

  // Point menu content
  const renderPointItems = () => (
    <div className="space-y-0.5">
      {[
        {
          id: 'pointer' as ActiveCanvasTool,
          label: 'Spotlight',
          desc: 'Soft highlight pointer (not saved)',
          icon: MousePointer2,
        },
        {
          id: 'line-pointer' as ActiveCanvasTool,
          label: 'Line pointer',
          desc: 'Straight reference line (not saved)',
          icon: Minus,
        },
        {
          id: 'laser' as ActiveCanvasTool,
          label: `Laser (${shortcuts.toolLaser})`,
          desc: 'Fading glowing trail (never saved)',
          icon: Pointer,
        },
      ].map((item) => {
        const Icon = item.icon;
        const active = activeTool === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => selectTool(item.id)}
            aria-pressed={active}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-[var(--ink-surface-muted)]"
          >
            <span className="inline-flex items-center gap-2">
              <Icon className="h-4 w-4 text-[var(--ink-accent)]" />
              <span>
                <span className="block font-medium">{item.label}</span>
                <span className="block text-[10px] text-[var(--ink-text-muted)]">{item.desc}</span>
              </span>
            </span>
            {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--ink-accent)]" />}
          </button>
        );
      })}
    </div>
  );

  // Assist items content
  const renderAssistItems = () => (
    <div className="space-y-0.5">
      {[
        {
          label: 'Snap to 5 mm grid',
          active: snapToGrid,
          toggle: () => onUpdateSettings({ snapToGrid: !snapToGrid }),
          icon: Grid,
        },
        {
          label: 'Alignment guides',
          active: alignmentGuides,
          toggle: () => onUpdateSettings({ alignmentGuides: !alignmentGuides }),
          icon: Layers,
        },
        {
          label: 'Auto-shape (hold still)',
          active: shapeRecognition,
          toggle: () => onUpdateSettings({ shapeRecognition: !shapeRecognition }),
          icon: Wand2,
        },
      ].map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            type="button"
            onClick={item.toggle}
            aria-pressed={item.active}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-[var(--ink-surface-muted)]"
          >
            <span className="inline-flex items-center gap-2">
              <Icon className="h-4 w-4 text-[var(--ink-accent)]" />
              <span>{item.label}</span>
            </span>
            {item.active && <Check className="h-3.5 w-3.5 text-[var(--ink-accent)]" />}
          </button>
        );
      })}
    </div>
  );

  // Pen settings flyout content (Tip marker, Feel, Pressure feel, Pen icon style)
  const renderPenSettingsContent = () => (
    <div className="w-[330px] max-w-[calc(100vw-32px)] space-y-3 text-xs">
      {/* Tip marker */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold">
          <Target className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
          <span>Tip marker</span>
        </div>
        <PenTipMarkerPicker
          compact
          value={writingFeel.penTipMarker ?? 'dot-in-ring'}
          penColour={settings.defaultPenColour}
          penWidth={settings.defaultPenWidth}
          onChange={(style) =>
            updateWritingFeel({
              penTipMarker: style,
              cursorStyle:
                style === 'crosshair'
                  ? 'crosshair'
                  : style === 'system'
                    ? 'system'
                    : 'pen-tip',
              preset: 'custom',
            })
          }
        />
      </div>

      {/* Pressure feel */}
      <div className="space-y-1.5 border-t border-[var(--ink-border)] pt-2">
        <div className="font-semibold">Pressure feel</div>
        <div className="grid grid-cols-3 gap-1">
          {PRESSURE_FEEL_OPTIONS.map((opt) => {
            const active = (settings.pressureFeel ?? 'medium') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ pressureFeel: opt.id as PressureFeel })}
                aria-pressed={active}
                title={opt.description}
                className={`rounded-md border px-2 py-1.5 text-[11px] font-medium ${
                  active
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pen icon style */}
      <div className="space-y-1.5 border-t border-[var(--ink-border)] pt-2">
        <div className="font-semibold">Pen icon style</div>
        <div className="grid grid-cols-3 gap-1">
          {PEN_ICON_STYLE_OPTIONS.map((opt) => {
            const active = iconStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ penIconStyle: opt.id as PenIconStyle })}
                aria-pressed={active}
                title={opt.description}
                className={`rounded-md border px-1.5 py-1.5 text-[10px] font-medium ${
                  active
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                {opt.id === 'gallery' ? 'Gallery' : opt.id === 'outline' ? 'Outline' : 'Dots'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feel: Presets, Apply to, Prediction, Smoothing & Trail */}
      <div className="space-y-2 border-t border-[var(--ink-border)] pt-2">
        <div className="flex items-center justify-between gap-2">
          <div className="font-semibold">Writing feel</div>
          <span className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-1.5 py-0.5 text-[9px] font-semibold">
            {formatFeelPresetLabel(writingFeel.preset)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {(['reference', 'natural', 'fast', 'smooth'] as const).map((presetId) => {
            const p = WRITING_FEEL_PRESETS[presetId];
            const active = writingFeel.preset === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => applyFeelPreset(presetId)}
                aria-pressed={active}
                title={p.description}
                className={`rounded-md border px-2 py-1 text-left text-[10px] font-medium ${
                  active
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <div className="space-y-1">
          <div className="text-[10px] text-[var(--ink-text-muted)]">Apply to</div>
          <div className="grid grid-cols-3 gap-1">
            {WRITE_FEEL_APPLY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={writeFeelApplyTo === opt.id}
                onClick={() => onUpdateSettings({ writeFeelApplyTo: opt.id })}
                className={`rounded border px-1.5 py-1 text-[10px] font-medium ${
                  writeFeelApplyTo === opt.id
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                    : 'border-[var(--ink-border)] bg-[var(--ink-surface)]'
                }`}
              >
                {opt.id === 'board' ? 'Board' : opt.id === 'reference' ? 'Reference' : 'Both'}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <span className="text-[10px] text-[var(--ink-text-muted)]">Prediction</span>
            <select
              value={writingFeel.prediction}
              onChange={(e) =>
                updateWritingFeel({
                  prediction: e.target.value as InkPredictionLevel,
                  preset: 'custom',
                })
              }
              className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-1 text-[11px]"
            >
              <option value="off">Off</option>
              <option value="light">Light (20 ms)</option>
              <option value="strong">Strong</option>
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[var(--ink-text-muted)]">Smoothing</span>
            <select
              value={writingFeel.smoothing}
              onChange={(e) =>
                updateWritingFeel({
                  smoothing: e.target.value as InkSmoothingLevel,
                  preset: 'custom',
                })
              }
              className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-1 text-[11px]"
            >
              <option value="off">Off</option>
              <option value="light">Light</option>
              <option value="medium">Medium</option>
              <option value="strong">Strong</option>
            </select>
          </label>
        </div>
        <TrailTryPad
          trailEnabled={trailCfg.enabled}
          trailStyle={trailCfg.style}
          trailLength={trailCfg.length}
          trailColourMode={trailCfg.colourMode}
          trailColour={trailCfg.customColour}
          penColour={settings.defaultPenColour}
          penWidth={settings.defaultPenWidth}
          performanceMode={Boolean(settings.performanceMode || writingFeel.performanceMode)}
          onChange={(patch) =>
            updateWritingFeel({
              ...patch,
              preset: 'custom',
            })
          }
        />
      </div>
    </div>
  );

  // Input mode menu content
  const renderInputContent = () => (
    <div className="space-y-1 text-xs">
      {[
        {
          id: 'pen-only',
          label: 'Pen only',
          desc: 'Ignore single-finger touches',
          active: penOnlyMode,
          apply: () => onUpdateSettings({ penOnlyMode: true }),
        },
        {
          id: 'pen-and-finger-draw',
          label: 'Pen and finger draw',
          desc: 'Both stylus and finger write',
          active: !penOnlyMode && fingerAction === 'draw',
          apply: () => onUpdateSettings({ penOnlyMode: false, fingerAction: 'draw' }),
        },
        {
          id: 'finger-pans',
          label: 'Finger pans',
          desc: 'Pen writes, single finger scrolls/pans',
          active: !penOnlyMode && fingerAction === 'pan',
          apply: () => onUpdateSettings({ penOnlyMode: false, fingerAction: 'pan' }),
        },
        {
          id: 'finger-erase',
          label: 'Finger erases',
          desc: 'Pen writes, single finger erases',
          active: !penOnlyMode && fingerAction === 'erase',
          apply: () => onUpdateSettings({ penOnlyMode: false, fingerAction: 'erase' }),
        },
        {
          id: 'finger-select',
          label: 'Finger selects',
          desc: 'Pen writes, single finger selects',
          active: !penOnlyMode && fingerAction === 'select',
          apply: () => onUpdateSettings({ penOnlyMode: false, fingerAction: 'select' }),
        },
      ].map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => {
            opt.apply();
            setOpenFlyout(null);
          }}
          aria-pressed={opt.active}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left hover:bg-[var(--ink-surface-muted)]"
        >
          <span>
            <span className="block font-medium">{opt.label}</span>
            <span className="block text-[10px] text-[var(--ink-text-muted)]">{opt.desc}</span>
          </span>
          {opt.active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--ink-accent)]" />}
        </button>
      ))}
      <p className="border-t border-[var(--ink-border)] px-2.5 pt-2 text-[10px] text-[var(--ink-text-muted)]">
        Two-finger pinch zooms and pans. Stylus eraser end erases automatically. Browsers cannot guarantee hardware palm rejection.
      </p>
    </div>
  );

  // Full pens manager content
  const renderAllPensContent = () => (
    <div className="w-[272px] max-w-[calc(100vw-32px)] space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold">All pens ({slots.length})</span>
        <button
          type="button"
          onClick={() => setAddingNewSlot((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)]"
        >
          <Plus className="h-3 w-3" />
          <span>Add pen</span>
        </button>
      </div>

      {addingNewSlot && (
        <div className="space-y-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/60 p-2">
          <select
            value={newSlotTool}
            onChange={(e) => setNewSlotTool(e.target.value as PenToolKind)}
            aria-label="New pen type"
            className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs"
          >
            {PEN_STYLE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
            <option value="highlighter">Highlighter</option>
          </select>
          <input
            type="text"
            value={newSlotName}
            maxLength={24}
            placeholder="e.g. Red Grading"
            onChange={(e) => setNewSlotName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateSlot();
            }}
            className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={handleCreateSlot}
            className="w-full rounded bg-[var(--ink-accent)] px-2.5 py-1 font-semibold text-white"
          >
            Create pen
          </button>
        </div>
      )}

      <div className="max-h-56 space-y-1 overflow-y-auto pr-0.5">
        {slots.map((slot) => {
          const active = isPenOrHlActive && activeSlotId === slot.id;
          return (
            <div
              key={slot.id}
              className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 ${
                active
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)]/45'
                  : 'border-transparent hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface-muted)]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectSlot(slot)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/25"
                  style={{ backgroundColor: slot.colour }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{slot.name}</span>
                  <span className="block text-[10px] text-[var(--ink-text-muted)]">
                    {slot.tool} · {Math.round(slot.width * 10) / 10} u
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingSlotId(slot.id);
                  setOpenFlyout('slot-edit');
                }}
                title={`Rename or customize ${slot.name}`}
                aria-label={`Customize ${slot.name}`}
                className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-accent)]"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDuplicateSlot(slot)}
                title={`Duplicate ${slot.name}`}
                aria-label={`Duplicate ${slot.name}`}
                className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-accent)]"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={slots.length <= 1}
                onClick={() => handleDeleteSlot(slot.id)}
                title={`Delete ${slot.name}`}
                aria-label={`Delete ${slot.name}`}
                className="rounded p-1 text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10 disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--ink-border)] pt-2">
        <button
          type="button"
          onClick={() => {
            if (confirmResetGallery) handleResetSlots();
            else setConfirmResetGallery(true);
          }}
          onBlur={() => setConfirmResetGallery(false)}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
            confirmResetGallery
              ? 'border-[var(--ink-danger)] bg-[var(--ink-danger)]/10 text-[var(--ink-danger)]'
              : 'border-[var(--ink-border)] text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
          }`}
        >
          <RotateCcw className="h-3 w-3" />
          <span>{confirmResetGallery ? 'Confirm reset?' : 'Reset gallery'}</span>
        </button>
        <button
          type="button"
          onClick={() => setOpenFlyout(null)}
          className="text-[11px] text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
        >
          Close
        </button>
      </div>
    </div>
  );

  // Selected pen slot editor
  const renderSlotEditContent = (slot: PenSlot) => (
    <div className="w-[272px] max-w-[calc(100vw-32px)] space-y-2.5 text-xs">
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={slot.name}
          maxLength={24}
          aria-label="Pen name"
          onChange={(e) => handleUpdateSlot(slot.id, { name: e.target.value })}
          className="min-w-0 flex-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 font-semibold focus:border-[var(--ink-accent)] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            handleDuplicateSlot(slot);
            setOpenFlyout(null);
          }}
          aria-label="Duplicate pen"
          title="Duplicate pen"
          className="rounded border border-[var(--ink-border)] p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-accent)]"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={slots.length <= 1}
          onClick={() => handleDeleteSlot(slot.id)}
          aria-label="Delete pen"
          title="Delete pen"
          className="rounded border border-[var(--ink-border)] p-1 text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10 disabled:opacity-35"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setEditingSlotId(null);
            setOpenFlyout(null);
          }}
          aria-label="Close pen options"
          className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {(slot.tool === 'highlighter' ? HIGHLIGHTER_COLOURS : DAY1_PEN_COLOURS).map((c) => {
          const selected = slot.colour.toLowerCase() === c.value.toLowerCase();
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                handleUpdateSlot(slot.id, { colour: c.value });
                onRecordRecentColour(c.value);
              }}
              aria-label={c.label}
              aria-pressed={selected}
              className={`h-6 w-6 rounded-full border ${
                selected ? 'scale-110 ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
              }`}
              style={{ backgroundColor: c.value }}
            />
          );
        })}
        <input
          type="color"
          value={slot.colour}
          aria-label="Custom colour"
          onChange={(e) => {
            handleUpdateSlot(slot.id, { colour: e.target.value });
            onRecordRecentColour(e.target.value);
          }}
          className="h-6 w-7 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
        />
      </div>
      <label className="block space-y-1">
        <span className="flex justify-between text-[11px]">
          <span className="text-[var(--ink-text-muted)]">Width</span>
          <span className="tabular-nums font-semibold">{Math.round(slot.width * 10) / 10} u</span>
        </span>
        <input
          type="range"
          min={slot.tool === 'highlighter' ? 8 : 0.8}
          max={slot.tool === 'highlighter' ? 44 : 24}
          step={slot.tool === 'highlighter' ? 1 : 0.2}
          value={slot.width}
          onChange={(e) => handleUpdateSlot(slot.id, { width: parseFloat(e.target.value) })}
          className="w-full accent-[var(--ink-accent)]"
        />
      </label>
      <label className="block space-y-1">
        <span className="flex justify-between text-[11px]">
          <span className="text-[var(--ink-text-muted)]">Opacity</span>
          <span className="tabular-nums font-semibold">{Math.round(slot.opacity * 100)}%</span>
        </span>
        <input
          type="range"
          min={0.15}
          max={1}
          step={0.05}
          value={slot.opacity}
          onChange={(e) => handleUpdateSlot(slot.id, { opacity: parseFloat(e.target.value) })}
          className="w-full accent-[var(--ink-accent)]"
        />
      </label>
      {slot.tool === 'calligraphy' && (
        <label className="block space-y-1 border-t border-[var(--ink-border)] pt-2">
          <span className="flex justify-between text-[11px]">
            <span className="text-[var(--ink-text-muted)]">Nib angle</span>
            <span className="tabular-nums">{slot.nibAngleDeg ?? 45}°</span>
          </span>
          <input
            type="range"
            min={0}
            max={90}
            step={5}
            value={slot.nibAngleDeg ?? 45}
            onChange={(e) => handleUpdateSlot(slot.id, { nibAngleDeg: parseInt(e.target.value, 10) })}
            className="w-full accent-[var(--ink-accent)]"
          />
        </label>
      )}
      {slot.tool === 'custom' && (
        <div className="space-y-1.5 border-t border-[var(--ink-border)] pt-2">
          <label className="block space-y-0.5">
            <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
              <span>Pressure response</span>
              <span>
                {Math.round((slot.custom?.pressureResponse ?? DEFAULT_CUSTOM_PEN.pressureResponse) * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={slot.custom?.pressureResponse ?? DEFAULT_CUSTOM_PEN.pressureResponse}
              onChange={(e) =>
                handleUpdateSlot(slot.id, {
                  custom: {
                    ...(slot.custom ?? DEFAULT_CUSTOM_PEN),
                    pressureResponse: parseFloat(e.target.value),
                  },
                })
              }
              className="w-full accent-[var(--ink-accent)]"
            />
          </label>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-[var(--ink-text-muted)]">Texture</span>
            <select
              value={slot.custom?.texture ?? 'none'}
              onChange={(e) =>
                handleUpdateSlot(slot.id, {
                  custom: {
                    ...(slot.custom ?? DEFAULT_CUSTOM_PEN),
                    texture: e.target.value as CustomPenTexture,
                  },
                })
              }
              className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px]"
            >
              <option value="none">Smooth ink (none)</option>
              <option value="grain">Pencil grain</option>
              <option value="soft">Soft tooth</option>
            </select>
          </label>
        </div>
      )}
    </div>
  );

  // Customise tools bar popover
  const renderCustomiseContent = () => (
    <div className="w-64 max-w-[calc(100vw-32px)] space-y-2 text-xs">
      <div className="font-semibold">Customise tools bar</div>
      <div className="space-y-1">
        {DRAW_TOOLBAR_GROUP_OPTIONS.map((opt) => (
          <label key={opt.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-[var(--ink-surface-muted)]">
            <input
              type="checkbox"
              checked={visibleGroups[opt.id]}
              onChange={(e) =>
                onUpdateSettings({
                  drawToolbarGroups: {
                    ...visibleGroups,
                    [opt.id]: e.target.checked,
                  },
                })
              }
              className="accent-[var(--ink-accent)]"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
      <label className="flex cursor-pointer items-start gap-2 border-t border-[var(--ink-border)] pt-2">
        <input
          type="checkbox"
          checked={autoCollapse}
          onChange={(e) => onUpdateSettings({ ribbonAutoCollapse: e.target.checked })}
          className="mt-0.5 accent-[var(--ink-accent)]"
        />
        <span>
          <span className="block font-medium">Auto-collapse</span>
          <span className="block text-[10px] text-[var(--ink-text-muted)]">
            Opens when clicking a menu tab, hides again after choosing a tool.
          </span>
        </span>
      </label>
    </div>
  );

  const renderRowBControls = () => {
    if (activeTool === 'highlighter') {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1" role="group" aria-label="Highlighter colour">
            {HIGHLIGHTER_COLOURS.map((c) => {
              const selected = hlColour.toLowerCase() === c.value.toLowerCase();
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ highlighterColour: c.value });
                    onRecordRecentColour(c.value);
                  }}
                  aria-label={`Highlighter ${c.label}`}
                  aria-pressed={selected}
                  title={c.label}
                  className={`h-6 w-6 rounded-full border ${
                    selected ? 'scale-110 ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              );
            })}
            <input
              type="color"
              value={hlColour}
              aria-label="Custom highlighter colour"
              onChange={(e) => {
                onUpdateSettings({ highlighterColour: e.target.value });
                onRecordRecentColour(e.target.value);
              }}
              className="h-6 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
            />
          </div>
          {renderGroupDivider('hl-1')}
          <div className="flex items-center gap-1" role="group" aria-label="Highlighter width">
            {HIGHLIGHTER_WIDTH_PRESETS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onUpdateSettings({ highlighterWidth: w.units })}
                aria-pressed={Math.abs(hlWidth - w.units) < 0.5}
                className={groupBtnClass(Math.abs(hlWidth - w.units) < 0.5)}
              >
                {w.label}
              </button>
            ))}
            <input
              type="range"
              min={8}
              max={44}
              step={1}
              value={hlWidth}
              onChange={(e) => onUpdateSettings({ highlighterWidth: parseFloat(e.target.value) })}
              aria-label="Highlighter width slider"
              className="w-20 accent-[var(--ink-accent)]"
            />
          </div>
          {renderGroupDivider('hl-2')}
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--ink-text-muted)]">Opacity</span>
            <input
              type="range"
              min={0.15}
              max={0.75}
              step={0.05}
              value={hlOpacity}
              onChange={(e) => onUpdateSettings({ highlighterOpacity: parseFloat(e.target.value) })}
              aria-label="Highlighter opacity"
              className="w-16 accent-[var(--ink-accent)]"
            />
            <span className="w-8 tabular-nums">{Math.round(hlOpacity * 100)}%</span>
          </label>
        </div>
      );
    }

    if (activeTool === 'eraser') {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1" role="group" aria-label="Eraser mode">
            {(
              [
                { id: 'partial', label: 'Partial' },
                { id: 'stroke', label: 'Whole stroke' },
                { id: 'object', label: 'Object' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ eraserMode: opt.id })}
                aria-pressed={eraserMode === opt.id}
                className={groupBtnClass(eraserMode === opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {renderGroupDivider('er-1')}
          <div className="flex items-center gap-1" role="group" aria-label="Eraser target">
            <span className="text-[var(--ink-text-muted)]">Target</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ eraserTarget: 'all' })}
              aria-pressed={eraserTarget === 'all'}
              className={groupBtnClass(eraserTarget === 'all')}
            >
              All ink
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ eraserTarget: 'highlighter' })}
              aria-pressed={eraserTarget === 'highlighter'}
              className={groupBtnClass(eraserTarget === 'highlighter')}
            >
              Highlighter only
            </button>
          </div>
          {renderGroupDivider('er-2')}
          <div className="flex items-center gap-1" role="group" aria-label="Eraser size">
            {ERASER_SIZE_PRESETS.map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => onUpdateSettings({ eraserSize: sz.units })}
                aria-pressed={Math.abs(eraserSize - sz.units) < 0.5}
                className={groupBtnClass(Math.abs(eraserSize - sz.units) < 0.5)}
              >
                {sz.label}
              </button>
            ))}
            <input
              type="range"
              min={6}
              max={64}
              step={2}
              value={eraserSize}
              onChange={(e) => onUpdateSettings({ eraserSize: parseFloat(e.target.value) })}
              aria-label="Eraser size slider"
              className="w-20 accent-[var(--ink-accent)]"
            />
            <span className="w-9 tabular-nums text-[var(--ink-text-muted)]">
              {Math.round(eraserSize)} u
            </span>
          </div>
        </div>
      );
    }

    if (activeTool === 'select') {
      const canAlign = !isReadOnly && selectedElements.length >= 2;
      return (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <div className="flex items-center gap-1" role="group" aria-label="Selection mode">
            <button
              type="button"
              onClick={() => onUpdateSettings({ selectionMode: 'lasso' })}
              aria-pressed={selectionMode === 'lasso'}
              className={groupBtnClass(selectionMode === 'lasso')}
            >
              Lasso
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ selectionMode: 'rect' })}
              aria-pressed={selectionMode === 'rect'}
              className={groupBtnClass(selectionMode === 'rect')}
            >
              Rectangle
            </button>
          </div>
          {renderGroupDivider('sel-1')}
          <button
            type="button"
            disabled={isReadOnly || selectedElements.length === 0}
            onClick={onCutSelection}
            title={`Cut (${shortcuts.cut})`}
            className={groupBtnClass(false)}
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>Cut</span>
          </button>
          <button
            type="button"
            disabled={selectedElements.length === 0}
            onClick={onCopySelection}
            title={`Copy (${shortcuts.copy})`}
            className={groupBtnClass(false)}
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            disabled={isReadOnly || clipboardCount === 0}
            onClick={onPasteSelection}
            title={`Paste (${shortcuts.paste})`}
            className={groupBtnClass(false)}
          >
            Paste
          </button>
          <button
            type="button"
            disabled={isReadOnly || selectedElements.length === 0}
            onClick={onDuplicateSelection}
            title={`Duplicate (${shortcuts.duplicate})`}
            className={groupBtnClass(false)}
          >
            Duplicate
          </button>
          <button
            type="button"
            disabled={isReadOnly || selectedElements.length === 0}
            onClick={onDeleteSelection}
            title={`Delete (${shortcuts.deleteSelection})`}
            className="ink-tb-btn inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 text-xs font-medium text-[var(--ink-danger)] hover:border-[var(--ink-danger)] disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>
          {renderGroupDivider('sel-2')}
          <button
            type="button"
            disabled={isReadOnly || selectedElements.length < 2}
            onClick={onGroupSelection}
            title={`Group (${shortcuts.group})`}
            className={groupBtnClass(false)}
          >
            <Group className="h-3.5 w-3.5" />
            <span>Group</span>
          </button>
          <button
            type="button"
            disabled={isReadOnly || !hasGroupedSelection}
            onClick={onUngroupSelection}
            title={`Ungroup (${shortcuts.ungroup})`}
            className={groupBtnClass(false)}
          >
            <Ungroup className="h-3.5 w-3.5" />
            <span>Ungroup</span>
          </button>
          {renderGroupDivider('sel-3')}
          <div className="flex items-center gap-0.5" role="group" aria-label="Align selection">
            {(
              [
                { id: 'left', label: 'Align left', icon: AlignStartVertical },
                { id: 'center', label: 'Align centre', icon: AlignCenterVertical },
                { id: 'right', label: 'Align right', icon: AlignEndVertical },
                { id: 'top', label: 'Align top', icon: AlignStartHorizontal },
                { id: 'middle', label: 'Align middle', icon: AlignCenterHorizontal },
                { id: 'bottom', label: 'Align bottom', icon: AlignEndHorizontal },
              ] as const
            ).map((al) => {
              const Icon = al.icon;
              return (
                <button
                  key={al.id}
                  type="button"
                  disabled={!canAlign}
                  onClick={() => onAlignSelection(al.id)}
                  title={al.label}
                  aria-label={al.label}
                  className={groupBtnClass(false)}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
          {selectedElements.length > 0 && (
            <>
              {renderGroupDivider('sel-4')}
              <div className="flex items-center gap-1" aria-label="Change selected colour">
                {DAY1_PEN_COLOURS.slice(0, 6).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onRecolourSelection(c.value)}
                    title={`Recolour to ${c.label}`}
                    className="h-5 w-5 rounded-full border border-black/25 hover:scale-110"
                    style={{ backgroundColor: c.value }}
                  />
                ))}
                <input
                  type="color"
                  onChange={(e) => onRecolourSelection(e.target.value)}
                  title="Custom colour for selection"
                  aria-label="Custom colour for selection"
                  className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                />
              </div>
              <select
                defaultValue=""
                onChange={(e) => {
                  const w = parseFloat(e.target.value);
                  if (Number.isFinite(w)) onResizeStrokeThickness(w);
                  e.target.value = '';
                }}
                aria-label="Change selected thickness"
                className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs"
              >
                <option value="" disabled>
                  Thickness…
                </option>
                {PEN_WIDTH_PRESETS.map((w) => (
                  <option key={w.id} value={w.units}>
                    {w.label} ({w.units} u)
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      );
    }

    if (activeTool === 'text') {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--ink-text-muted)]">Font</span>
            <select
              disabled={isReadOnly || !activeTiptapEditor}
              onChange={(e) => {
                if (!activeTiptapEditor) return;
                activeTiptapEditor.chain().focus().setFontFamily(e.target.value).run();
              }}
              aria-label="Text font family"
              defaultValue={FONT_FAMILIES[0].value}
              className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs disabled:opacity-50"
            >
              {FONT_FAMILIES.map((f) => (
                <option key={f.label} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--ink-text-muted)]">Size</span>
            <select
              disabled={isReadOnly || !activeTiptapEditor}
              onChange={(e) => {
                if (!activeTiptapEditor) return;
                activeTiptapEditor.chain().focus().setFontSize(e.target.value).run();
              }}
              aria-label="Text font size"
              defaultValue="15px"
              className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs disabled:opacity-50"
            >
              {FONT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('px', ' pt')}
                </option>
              ))}
            </select>
          </label>
          {activeTextElement && (
            <div className="flex items-center gap-1">
              <span className="text-[var(--ink-text-muted)]">Box</span>
              {(['transparent', '#FFFFFF', '#FEF9C3', '#DBEAFE', '#DCFCE7'] as const).map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() =>
                    onUpdateTextBoxStyle(activeTextElement.id, { backgroundColour: bg }, 'Change box fill')
                  }
                  title={bg === 'transparent' ? 'Transparent box' : `Box fill ${bg}`}
                  aria-label={bg === 'transparent' ? 'Transparent text box' : `Text box fill ${bg}`}
                  className="h-5 w-5 rounded border border-black/25 text-[9px] font-bold"
                  style={{ backgroundColor: bg === 'transparent' ? '#FFFFFF' : bg }}
                >
                  {bg === 'transparent' ? '∅' : ''}
                </button>
              ))}
            </div>
          )}
          <span className="text-[11px] text-[var(--ink-text-muted)]">
            {activeTiptapEditor
              ? 'More formatting under Home tab.'
              : 'Click the page to place a text box, or double-click text to edit.'}
          </span>
        </div>
      );
    }

    if (activeTool === 'shape') {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--ink-text-muted)]">Shape</span>
            <select
              value={activeShapeKind}
              onChange={(e) => onUpdateSettings({ activeShapeKind: e.target.value as ShapeKind })}
              aria-label="Shape type"
              className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium"
            >
              {SHAPE_TOOL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1" role="group" aria-label="Shape outline colour">
            <span className="text-[var(--ink-text-muted)]">Line</span>
            {DAY1_PEN_COLOURS.slice(0, 6).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onUpdateSettings({ shapeStrokeColour: c.value })}
                title={c.label}
                className={`h-5 w-5 rounded-full border ${
                  shapeStrokeColour.toLowerCase() === c.value.toLowerCase()
                    ? 'scale-110 ring-2 ring-[var(--ink-accent)]'
                    : 'border-black/25'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
            <input
              type="color"
              value={shapeStrokeColour}
              onChange={(e) => onUpdateSettings({ shapeStrokeColour: e.target.value })}
              aria-label="Custom shape outline colour"
              className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
            />
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="Shape fill colour">
            <span className="text-[var(--ink-text-muted)]">Fill</span>
            {SHAPE_FILL_COLOURS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onUpdateSettings({ shapeFillColour: c.value })}
                title={c.label}
                className={`h-5 w-5 rounded border text-[9px] font-bold ${
                  shapeFillColour.toLowerCase() === c.value.toLowerCase()
                    ? 'ring-2 ring-[var(--ink-accent)]'
                    : 'border-black/25'
                }`}
                style={{ backgroundColor: c.value === 'transparent' ? '#FFFFFF' : c.value }}
              >
                {c.value === 'transparent' ? '∅' : ''}
              </button>
            ))}
            <input
              type="color"
              value={shapeFillColour === 'transparent' ? '#DBEAFE' : shapeFillColour}
              onChange={(e) => onUpdateSettings({ shapeFillColour: e.target.value })}
              aria-label="Custom shape fill colour"
              className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
            />
          </div>
          <label className="flex items-center gap-1">
            <span className="text-[var(--ink-text-muted)]">Width</span>
            <input
              type="range"
              min={1}
              max={14}
              step={0.5}
              value={shapeStrokeWidth}
              onChange={(e) => onUpdateSettings({ shapeStrokeWidth: parseFloat(e.target.value) })}
              aria-label="Shape thickness"
              className="w-16 accent-[var(--ink-accent)]"
            />
          </label>
          <label className="flex items-center gap-1">
            <span className="text-[var(--ink-text-muted)]">Opacity</span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={shapeOpacity}
              onChange={(e) => onUpdateSettings({ shapeOpacity: parseFloat(e.target.value) })}
              aria-label="Shape opacity"
              className="w-16 accent-[var(--ink-accent)]"
            />
          </label>
          {activeShapeKind === 'freeform' && (
            <span className="text-[11px] text-[var(--ink-text-muted)]">
              Click vertices; double-click to close.
            </span>
          )}
          {activeShapeKind === 'connector' && (
            <span className="text-[11px] text-[var(--ink-text-muted)]">
              Drag between shape dots to attach.
            </span>
          )}
        </div>
      );
    }

    if (isPointerActive) {
      return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1" role="group" aria-label="Pointer colour">
            <span className="text-[var(--ink-text-muted)]">Colour</span>
            {POINTER_COLOUR_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onUpdateSettings({ pointerColour: c.value })}
                aria-label={c.label}
                aria-pressed={pointerColour.toLowerCase() === c.value.toLowerCase()}
                title={c.label}
                className={`h-6 w-6 rounded-full border ${
                  pointerColour.toLowerCase() === c.value.toLowerCase()
                    ? 'scale-110 ring-2 ring-[var(--ink-accent)]'
                    : 'border-black/25'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
            <input
              type="color"
              value={pointerColour}
              aria-label="Custom pointer colour"
              onChange={(e) => onUpdateSettings({ pointerColour: e.target.value })}
              className="h-6 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
            />
          </div>
          {renderGroupDivider('ptr-1')}
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--ink-text-muted)]">Size</span>
            <input
              type="range"
              min={0.6}
              max={2.2}
              step={0.1}
              value={pointerSize}
              onChange={(e) => onUpdateSettings({ pointerSize: parseFloat(e.target.value) })}
              aria-label="Pointer size"
              className="w-20 accent-[var(--ink-accent)]"
            />
            <span className="w-8 tabular-nums">{pointerSize.toFixed(1)}×</span>
          </label>
          <span className="text-[11px] text-[var(--ink-text-muted)]">
            {activeTool === 'pointer'
              ? 'Spotlight pointer — not saved.'
              : activeTool === 'line-pointer'
                ? 'Straight-line pointer — not saved.'
                : 'Fading laser trail — never saved.'}
          </span>
        </div>
      );
    }

    return null;
  };

  return (
    <div ref={rootRef} className="w-full" onKeyDown={handleToolbarKeyDown}>
      {/* Phone (< 640px): single clean row + Ink chip + More bottom sheet */}
      <div className="flex w-full items-center justify-between gap-1 sm:hidden">
        <div className="flex min-w-0 items-center gap-1" data-tb-group="mobile-core">
          {(
            [
              { id: 'pen' as ActiveCanvasTool, label: 'Pen', icon: Pen },
              { id: 'highlighter' as ActiveCanvasTool, label: 'Highlighter', icon: Highlighter },
              { id: 'eraser' as ActiveCanvasTool, label: 'Eraser', icon: Eraser },
              { id: 'select' as ActiveCanvasTool, label: 'Select', icon: Lasso },
              { id: 'hand' as ActiveCanvasTool, label: 'Hand', icon: Hand },
            ] as const
          ).map((tb) => {
            const Icon = tb.icon;
            const active = activeTool === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => selectTool(tb.id)}
                aria-label={tb.label}
                aria-pressed={active}
                style={active ? { backgroundColor: 'var(--ink-highlight)' } : undefined}
                className={toolBtnClass(active)}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => toggleFlyout('ink', e.currentTarget)}
            aria-label="Ink colour and width"
            aria-expanded={openFlyout === 'ink'}
            className="ink-tb-btn inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 text-xs font-medium"
          >
            <span
              className="h-4 w-4 rounded-full border border-black/25"
              style={{ backgroundColor: activeInkColour }}
            />
            <span className="tabular-nums text-[11px]">{Math.round(activeInkWidth * 10) / 10}</span>
          </button>
          <button
            type="button"
            onClick={(e) => toggleFlyout('mobile-sheet', e.currentTarget)}
            aria-label="More drawing tools and settings"
            aria-expanded={openFlyout === 'mobile-sheet'}
            className={groupBtnClass(openFlyout === 'mobile-sheet')}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Desktop / Tablet (>= 640px): Row A — shared OverflowBar with always-visible right cluster */}
      {showRowA && (() => {
        const drawBarItems: OverflowBarItem[] = [];

        if (visibleGroups.write) {
          drawBarItems.push({
            id: "write",
            label: "Write",
            priority: 8,
            canOverflow: false,
            hasLabel: true,
            groupRole: "group",
            groupLabel: "Write tools",
            dataTbGroup: "write",
            render: ({ compact: isCompactItem }) => (
              <div className="flex shrink-0 flex-nowrap items-center gap-0.5">
                {(
                  [
                    { id: "pen" as ActiveCanvasTool, label: "Pen", icon: Pen, sc: shortcuts.toolPen },
                    {
                      id: "highlighter" as ActiveCanvasTool,
                      label: "Highlighter",
                      icon: Highlighter,
                      sc: shortcuts.toolHighlighter,
                    },
                    {
                      id: "eraser" as ActiveCanvasTool,
                      label: "Eraser",
                      icon: Eraser,
                      sc: shortcuts.toolEraser,
                    },
                  ] as const
                ).map((tb) => {
                  const Icon = tb.icon;
                  const active = activeTool === tb.id;
                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => selectTool(tb.id)}
                      aria-pressed={active}
                      aria-label={`${tb.label} (${tb.sc})`}
                      title={`${tb.label} (${tb.sc})`}
                      style={active ? { backgroundColor: "var(--ink-highlight)" } : undefined}
                      className={`${toolBtnClass(active)}${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {showLabels && !isCompactItem && <span>{tb.label}</span>}
                    </button>
                  );
                })}
              </div>
            ),
          });
        }

        if (visibleGroups.edit) {
          drawBarItems.push({
            id: "edit",
            label: "Edit",
            priority: 7,
            canOverflow: false,
            hasLabel: true,
            dividerBefore: true,
            groupRole: "group",
            groupLabel: "Edit tools",
            dataTbGroup: "edit",
            render: ({ compact: isCompactItem }) => (
              <div className="flex shrink-0 flex-nowrap items-center gap-0.5">
                {(
                  [
                    {
                      id: "select" as ActiveCanvasTool,
                      label: "Select",
                      icon: Lasso,
                      sc: shortcuts.toolSelect,
                    },
                    {
                      id: "text" as ActiveCanvasTool,
                      label: "Text",
                      icon: Type,
                      sc: shortcuts.toolText,
                    },
                    {
                      id: "shape" as ActiveCanvasTool,
                      label: "Shapes",
                      icon: ShapesIcon,
                      sc: shortcuts.toolShape,
                    },
                    { id: "hand" as ActiveCanvasTool, label: "Hand", icon: Hand, sc: "Space" },
                  ] as const
                ).map((tb) => {
                  const Icon = tb.icon;
                  const active = activeTool === tb.id;
                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => selectTool(tb.id)}
                      aria-pressed={active}
                      aria-label={`${tb.label} (${tb.sc})`}
                      title={`${tb.label} (${tb.sc})`}
                      style={active ? { backgroundColor: "var(--ink-highlight)" } : undefined}
                      className={`${toolBtnClass(active)}${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {showLabels && !isCompactItem && <span>{tb.label}</span>}
                    </button>
                  );
                })}
              </div>
            ),
          });
        }

        if (visibleGroups.pens) {
          drawBarItems.push({
            id: "pens",
            label: "Pens",
            priority: 5,
            canOverflow: false,
            hasLabel: true,
            dividerBefore: true,
            groupRole: "group",
            groupLabel: "Pen gallery",
            dataTbGroup: "pens",
            render: ({ compact: isCompactItem }) => (
              <div className="relative flex shrink-0 flex-nowrap items-center gap-0.5">
                {slots.length > visiblePenCount && visiblePenCount > 0 && (
                  <button
                    type="button"
                    disabled={clampedOffset <= 0}
                    onClick={() => setPenOffset((o) => Math.max(0, o - 1))}
                    aria-label="Previous pens"
                    title="Previous pens"
                    className="ink-tb-btn ink-tb-icon-only rounded border border-transparent px-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)] disabled:opacity-30"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}
                {shownSlots.map((slot) => {
                  const isSelected = isPenOrHlActive && activeSlotId === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={isReadOnly}
                      onClick={(e) => handleSelectSlot(slot, e.currentTarget)}
                      aria-pressed={isSelected}
                      aria-label={slot.name}
                      aria-expanded={openFlyout === "slot-edit" && editingSlotId === slot.id}
                      title={
                        isSelected
                          ? `${slot.name} — click again to customize`
                          : `${slot.name} (${slot.tool})`
                      }
                      style={
                        isSelected && iconStyle !== "gallery"
                          ? { backgroundColor: "var(--ink-highlight)" }
                          : undefined
                      }
                      className={`ink-tb-btn ink-tb-icon-only rounded-md border px-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] disabled:opacity-40 ${
                        isSelected
                          ? iconStyle === "gallery"
                            ? "border-[var(--ink-accent)] bg-[var(--ink-surface)] shadow-xs ring-1 ring-[var(--ink-accent)]/40"
                            : "border-black/20 text-[#17233F]"
                          : "border-transparent hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface)]"
                      }`}
                    >
                      <PenToolIcon
                        tool={slot.tool}
                        colour={slot.colour}
                        width={slot.width}
                        style={iconStyle}
                        active={isSelected}
                        compact
                      />
                    </button>
                  );
                })}
                {slots.length > visiblePenCount && visiblePenCount > 0 && (
                  <button
                    type="button"
                    disabled={clampedOffset >= maxPenOffset}
                    onClick={() => setPenOffset((o) => Math.min(maxPenOffset, o + 1))}
                    aria-label="Next pens"
                    title="Next pens"
                    className="ink-tb-btn ink-tb-icon-only rounded border border-transparent px-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)] disabled:opacity-30"
                  >
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={(e) => toggleFlyout("all-pens", e.currentTarget)}
                  aria-expanded={openFlyout === "all-pens"}
                  aria-haspopup="dialog"
                  aria-label="All pens"
                  title="All pens, add, duplicate, rename, delete or reset"
                  className={groupBtnClass(openFlyout === "all-pens")}
                >
                  {showLabels && !isCompactItem && <span className="text-[11px]">All pens</span>}
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                </button>

                {openFlyout === "all-pens" && (
                  <div
                    role="dialog"
                    aria-label="All pens manager"
                    className="absolute top-full left-0 z-50 mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-2xl"
                  >
                    {renderAllPensContent()}
                  </div>
                )}
                {openFlyout === "slot-edit" && editingSlot && (
                  <div
                    role="dialog"
                    aria-label={`Customize ${editingSlot.name}`}
                    className="absolute top-full left-0 z-50 mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-2xl"
                  >
                    {renderSlotEditContent(editingSlot)}
                  </div>
                )}
              </div>
            ),
          });
        }

        if (visibleGroups.ink) {
          drawBarItems.push({
            id: "ink",
            label: "Ink",
            priority: 6,
            canOverflow: false,
            hasLabel: true,
            dividerBefore: true,
            groupRole: "group",
            groupLabel: "Ink colour and width",
            dataTbGroup: "ink",
            render: ({ compact: isCompactItem }) => (
              <div className="relative flex shrink-0 flex-nowrap items-center gap-1">
                {showLabels && !isCompactItem && (
                  <div className="flex shrink-0 flex-nowrap items-center gap-1">
                    {(activeTool === "highlighter"
                      ? HIGHLIGHTER_COLOURS
                      : DAY1_PEN_COLOURS.slice(0, 6)
                    ).map((c) => {
                      const selected = activeInkColour.toLowerCase() === c.value.toLowerCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => {
                            if (activeTool === "highlighter") {
                              onUpdateSettings({ highlighterColour: c.value });
                            } else {
                              onUpdateSettings({ defaultPenColour: c.value });
                            }
                            onRecordRecentColour(c.value);
                          }}
                          aria-label={c.label}
                          aria-pressed={selected}
                          title={c.label}
                          className={`h-5 w-5 shrink-0 rounded-full border transition-transform ${
                            selected
                              ? "scale-110 border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)]"
                              : "border-black/25 hover:scale-105"
                          }`}
                          style={{ backgroundColor: c.value }}
                        />
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={(e) => toggleFlyout("ink", e.currentTarget)}
                  aria-expanded={openFlyout === "ink"}
                  aria-haspopup="dialog"
                  aria-label={`Ink colour ${activeInkColour}, width ${Math.round(activeInkWidth * 10) / 10}`}
                  title="Ink colour, width, opacity & favourites"
                  className={`ink-tb-btn rounded-md border px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] ${
                    openFlyout === "ink"
                      ? "border-[var(--ink-accent)] bg-[var(--ink-surface)] ring-1 ring-[var(--ink-accent)]/40"
                      : "border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 rounded-full border border-black/25"
                    style={{ backgroundColor: activeInkColour }}
                  />
                  <span className="tabular-nums text-[11px] font-semibold">
                    {Math.round(activeInkWidth * 10) / 10}
                  </span>
                  <ChevronDown className="h-3 w-3 shrink-0 text-[var(--ink-text-muted)]" />
                </button>

                {openFlyout === "ink" && (
                  <div
                    role="dialog"
                    aria-label="Ink options"
                    className="absolute top-full left-0 z-50 mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-2xl"
                  >
                    <InkFlyoutPanel
                      settings={settings}
                      activeTool={activeTool}
                      disabled={isReadOnly}
                      onUpdateSettings={onUpdateSettings}
                      onRecordRecentColour={onRecordRecentColour}
                      onSaveFavouritePen={onSaveFavouritePen}
                      onApplyFavouritePen={onApplyFavouritePen}
                      onRemoveFavouritePen={onRemoveFavouritePen}
                      onClose={() => setOpenFlyout(null)}
                    />
                  </div>
                )}
              </div>
            ),
          });
        }

        if (visibleGroups.measure) {
          drawBarItems.push({
            id: "measure",
            label: "Measure",
            priority: 3,
            canOverflow: true,
            hasLabel: true,
            dividerBefore: true,
            dataTbGroup: "measure",
            renderMenu: () => renderMeasureItems(),
            render: ({ compact: isCompactItem }) => (
              <div className="relative flex shrink-0">
                <button
                  type="button"
                  onClick={(e) => toggleFlyout("measure", e.currentTarget)}
                  aria-expanded={openFlyout === "measure"}
                  aria-haspopup="menu"
                  aria-label="Measure instruments"
                  title="Ruler, Protractor & Compass"
                  className={groupBtnClass(openFlyout === "measure" || activeMeasureCount > 0)}
                >
                  <RulerIcon className="h-4 w-4 shrink-0" />
                  {showLabels && !isCompactItem && <span>Measure</span>}
                  {activeMeasureCount > 0 && (
                    <span className="rounded bg-[var(--ink-accent)] px-1 text-[10px] font-semibold text-white">
                      {activeMeasureCount}
                    </span>
                  )}
                  <ChevronDown className="h-3 w-3 shrink-0" />
                </button>
                {openFlyout === "measure" && (
                  <div
                    role="menu"
                    aria-label="Measuring instruments"
                    className="absolute top-full right-0 z-50 mt-1.5 w-56 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-1.5 shadow-2xl"
                  >
                    {renderMeasureItems()}
                  </div>
                )}
              </div>
            ),
          });
        }

        if (visibleGroups.point) {
          drawBarItems.push({
            id: "point",
            label: "Point",
            priority: 2,
            canOverflow: true,
            hasLabel: true,
            dividerBefore: true,
            dataTbGroup: "point",
            renderMenu: () => renderPointItems(),
            render: ({ compact: isCompactItem }) => (
              <div className="relative flex shrink-0">
                <button
                  type="button"
                  onClick={(e) => toggleFlyout("point", e.currentTarget)}
                  aria-expanded={openFlyout === "point"}
                  aria-haspopup="menu"
                  aria-label="Presentation pointers"
                  title="Spotlight, Line pointer & Laser"
                  style={isPointerActive ? { backgroundColor: "var(--ink-highlight)" } : undefined}
                  className={
                    isPointerActive ? toolBtnClass(true) : groupBtnClass(openFlyout === "point")
                  }
                >
                  <Radio className="h-4 w-4 shrink-0" />
                  {showLabels && !isCompactItem && <span>Point</span>}
                  <ChevronDown className="h-3 w-3 shrink-0" />
                </button>
                {openFlyout === "point" && (
                  <div
                    role="menu"
                    aria-label="Presentation pointers"
                    className="absolute top-full right-0 z-50 mt-1.5 w-60 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-1.5 shadow-2xl"
                  >
                    {renderPointItems()}
                  </div>
                )}
              </div>
            ),
          });
        }

        if (visibleGroups.assist) {
          drawBarItems.push({
            id: "assist",
            label: "Assist",
            priority: 1,
            canOverflow: true,
            hasLabel: true,
            dividerBefore: true,
            groupRole: "group",
            groupLabel: "Drawing assists",
            dataTbGroup: "assist",
            renderMenu: () => renderAssistItems(),
            render: ({ compact: isCompactItem }) => (
              <div className="flex shrink-0 flex-nowrap items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ snapToGrid: !snapToGrid })}
                  aria-pressed={snapToGrid}
                  aria-label="Snap grid"
                  title="Snap shapes and moves to 5 mm grid"
                  className={`${groupBtnClass(snapToGrid)}${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                >
                  <Grid className="h-3.5 w-3.5 shrink-0" />
                  {showLabels && !isCompactItem && <span>Snap</span>}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ alignmentGuides: !alignmentGuides })}
                  aria-pressed={alignmentGuides}
                  aria-label="Guides"
                  title="Show smart alignment guides"
                  className={`${groupBtnClass(alignmentGuides)}${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" />
                  {showLabels && !isCompactItem && <span>Guides</span>}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ shapeRecognition: !shapeRecognition })}
                  aria-pressed={shapeRecognition}
                  aria-label="Auto-shape"
                  title="Hold still at end of stroke to straighten into a shape"
                  className={`${groupBtnClass(shapeRecognition)}${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                >
                  <Wand2 className="h-3.5 w-3.5 shrink-0" />
                  {showLabels && !isCompactItem && <span>Auto-shape</span>}
                </button>
              </div>
            ),
          });
        }

        if (visibleGroups["pen-settings"]) {
          drawBarItems.push({
            id: "pen-settings",
            label: "Pen settings",
            priority: 4,
            canOverflow: true,
            hasLabel: true,
            dividerBefore: true,
            dataTbGroup: "pen-settings",
            renderMenu: () => renderPenSettingsContent(),
            render: ({ compact: isCompactItem }) => (
              <div className="relative flex flex-nowrap items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => toggleFlyout("pen-settings", e.currentTarget)}
                  aria-expanded={openFlyout === "pen-settings"}
                  aria-haspopup="dialog"
                  aria-label="Pen settings: Tip marker, Feel, Pressure, Style"
                  title="Pen settings — Tip marker, Feel, Pressure feel & Icon style"
                  className={`${groupBtnClass(openFlyout === "pen-settings")} px-2.5${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                >
                  <Settings2 className="h-4 w-4 shrink-0" />
                  {showLabels && !isCompactItem && <span>Pen settings</span>}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateWritingFeel({
                      trailEnabled: !trailCfg.enabled,
                      preset: "custom",
                    })
                  }
                  aria-pressed={trailCfg.enabled}
                  aria-label={`Trail line: ${trailCfg.enabled ? "On" : "Off"}`}
                  title={`Trail line: ${trailCfg.enabled ? "On" : "Off"}`}
                  className={`${groupBtnClass(trailCfg.enabled)} px-2.5${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  {showLabels && !isCompactItem && <span>Trail</span>}
                </button>
                <div className="relative flex shrink-0">
                  <button
                    type="button"
                    onClick={(e) => toggleFlyout("feel", e.currentTarget)}
                    aria-expanded={openFlyout === "feel"}
                    aria-haspopup="dialog"
                    aria-label={`Write feel: ${formatFeelPresetLabel(writingFeel.preset)}`}
                    title={`Write feel: ${formatFeelPresetLabel(writingFeel.preset)}`}
                    className={`${groupBtnClass(openFlyout === "feel")} px-2.5${!showLabels || isCompactItem ? " ink-tb-icon-only" : ""}`}
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0" />
                    {showLabels && !isCompactItem && <span>Feel</span>}
                    {showLabels && !isCompactItem && (
                      <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                    )}
                  </button>
                  {openFlyout === "feel" && (
                    <div
                      role="dialog"
                      aria-label="Write feel presets"
                      className="absolute top-full right-0 z-50 mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-2xl"
                    >
                      {renderFeelMenuContent()}
                    </div>
                  )}
                </div>
                {openFlyout === "pen-settings" && (
                  <div
                    role="dialog"
                    aria-label="Pen settings"
                    className="absolute top-full right-0 z-50 mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-2xl"
                  >
                    {renderPenSettingsContent()}
                  </div>
                )}
              </div>
            ),
          });
        }

        const measureKey = [
          collapseMode,
          settings.theme,
          settings.interfaceDensity ?? "comfortable",
          settings.interfaceFontSizePx ?? 14,
          activeTool,
          slots.length,
          activeInkColour,
          Math.round(activeInkWidth * 10),
          iconStyle,
          penOnlyMode,
          fingerAction,
          trailCfg.enabled ? "t1" : "t0",
          writingFeel.preset,
          visiblePenCount,
          activeMeasureCount,
          activeAssistCount,
          Object.values(visibleGroups).map(Number).join(""),
        ].join("|");

        return (
          <div ref={rowARef} className="hidden w-full sm:block">
            <OverflowBar
              barId="draw-ribbon"
              ariaLabel="Drawing tools"
              items={drawBarItems}
              measureKey={measureKey}
              forceCompactLabels={!showLabels}
              hysteresisPx={24}
              gapPx={4}
              rightCluster={
                <div
                  data-tb-group="right-controls"
                  className="flex flex-none flex-nowrap items-center gap-1 pl-1 border-l border-[var(--ink-border)] bg-[var(--ink-surface-muted)]"
                >
                  {visibleGroups.input && (
                    <div className="relative flex-none">
                      <button
                        type="button"
                        onClick={(e) => toggleFlyout("input", e.currentTarget)}
                        aria-expanded={openFlyout === "input"}
                        aria-haspopup="menu"
                        aria-label="Touch and pen input mode"
                        title={penOnlyMode ? "Input: Pen only" : `Input: Finger ${fingerAction}`}
                        className={groupBtnClass(openFlyout === "input" || penOnlyMode)}
                      >
                        {penOnlyMode ? (
                          <PenTool className="h-4 w-4 shrink-0" />
                        ) : (
                          <Smartphone className="h-4 w-4 shrink-0" />
                        )}
                        {showLabels && (
                          <span className="hidden lg:inline">
                            {penOnlyMode
                              ? "Pen only"
                              : fingerAction === "pan"
                                ? "Finger pans"
                                : "Pen + finger"}
                          </span>
                        )}
                        <ChevronDown className="h-3 w-3 shrink-0" />
                      </button>
                      {openFlyout === "input" && (
                        <div
                          role="menu"
                          aria-label="Touch and pen input mode"
                          className="absolute top-full right-0 z-50 mt-1.5 w-64 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-1.5 shadow-2xl"
                        >
                          {renderInputContent()}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="relative flex-none">
                    <button
                      type="button"
                      onClick={(e) => toggleFlyout("customise", e.currentTarget)}
                      aria-expanded={openFlyout === "customise"}
                      aria-haspopup="dialog"
                      aria-label="Customise tools bar"
                      title="Customise visible groups & Auto-collapse"
                      className={`${groupBtnClass(openFlyout === "customise")} ink-tb-icon-only px-2`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                    </button>
                    {openFlyout === "customise" && (
                      <div
                        role="dialog"
                        aria-label="Customise tools bar"
                        className="absolute top-full right-0 z-50 mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 shadow-2xl"
                      >
                        {renderCustomiseContent()}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={onCycleCollapseMode}
                    aria-label={`Cycle tools bar (${isCompact ? "Hide" : "Compact"}, shortcut ${shortcuts.toggleToolsBar})`}
                    title={
                      isCompact
                        ? `Hide tools bar (${shortcuts.toggleToolsBar})`
                        : `Switch to compact single row (${shortcuts.toggleToolsBar})`
                    }
                    className={`${groupBtnClass(false)} ink-tb-icon-only px-2`}
                  >
                    {isCompact ? (
                      <ChevronsUpDown className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronsDownUp className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                </div>
              }
            />
          </div>
        );
      })()}

      {/* Row B — contextual options ONLY in Expanded mode, never for Pen or Hand */}
      {showRowB && (
        <div
          role="region"
          aria-label={`${TOOL_LABEL_MAP[activeTool]} options`}
          className="hidden min-h-[38px] items-center border-t border-[var(--ink-border)]/70 pt-1.5 sm:flex"
        >
          {renderRowBControls()}
        </div>
      )}

      {/* Phone Ink flyout */}
      {openFlyout === 'ink' && (
        <div className="fixed inset-x-0 bottom-0 z-50 max-h-[80vh] overflow-y-auto rounded-t-2xl border-t border-[var(--ink-border)] bg-[var(--ink-surface)] p-4 shadow-2xl sm:hidden">
          <InkFlyoutPanel
            settings={settings}
            activeTool={activeTool}
            disabled={isReadOnly}
            onUpdateSettings={onUpdateSettings}
            onRecordRecentColour={onRecordRecentColour}
            onSaveFavouritePen={onSaveFavouritePen}
            onApplyFavouritePen={onApplyFavouritePen}
            onRemoveFavouritePen={onRemoveFavouritePen}
            onClose={() => setOpenFlyout(null)}
          />
        </div>
      )}

      {/* Phone Bottom Sheet for all other tools, pens, options & settings */}
      {openFlyout === 'mobile-sheet' && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 sm:hidden"
            onClick={() => setOpenFlyout(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Drawing tools and options"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[82vh] space-y-4 overflow-y-auto rounded-t-2xl border-t border-[var(--ink-border)] bg-[var(--ink-surface)] p-4 text-xs shadow-2xl sm:hidden"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Drawing tools</span>
              <button
                type="button"
                onClick={() => setOpenFlyout(null)}
                aria-label="Close tools sheet"
                className="ink-tb-btn flex items-center justify-center rounded-md border border-[var(--ink-border)] px-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'text' as ActiveCanvasTool, label: 'Text', icon: Type },
                  { id: 'shape' as ActiveCanvasTool, label: 'Shapes', icon: ShapesIcon },
                  { id: 'pointer' as ActiveCanvasTool, label: 'Spotlight', icon: MousePointer2 },
                  { id: 'line-pointer' as ActiveCanvasTool, label: 'Line ptr', icon: Minus },
                  { id: 'laser' as ActiveCanvasTool, label: 'Laser', icon: Pointer },
                ] as const
              ).map((tb) => {
                const Icon = tb.icon;
                const active = activeTool === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => selectTool(tb.id)}
                    aria-pressed={active}
                    style={active ? { backgroundColor: 'var(--ink-highlight)' } : undefined}
                    className={toolBtnClass(active)}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{tb.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTool !== 'pen' && activeTool !== 'hand' && (
              <div className="space-y-2 border-t border-[var(--ink-border)] pt-3">
                <div className="font-semibold">{TOOL_LABEL_MAP[activeTool]} options</div>
                {renderRowBControls()}
              </div>
            )}

            <div className="space-y-2 border-t border-[var(--ink-border)] pt-3">
              <div className="font-semibold">Pens</div>
              {renderAllPensContent()}
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-[var(--ink-border)] pt-3">
              <div>
                <div className="mb-1 font-semibold">Measure</div>
                {renderMeasureItems()}
              </div>
              <div>
                <div className="mb-1 font-semibold">Assist</div>
                {renderAssistItems()}
              </div>
              <div>
                <div className="mb-1 font-semibold">Input</div>
                {renderInputContent()}
              </div>
            </div>

            <div className="border-t border-[var(--ink-border)] pt-3">
              {renderPenSettingsContent()}
            </div>

            <div className="border-t border-[var(--ink-border)] pt-3">
              {renderCustomiseContent()}
            </div>

            <button
              type="button"
              onClick={() => {
                onCycleCollapseMode();
                setOpenFlyout(null);
              }}
              className="ink-tb-btn w-full rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 font-medium"
            >
              Cycle tools bar ({collapseMode})
            </button>
          </div>
        </>
      )}
    </div>
  );
};
