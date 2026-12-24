import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Keyboard,
  Layout,
  Palette,
  PenTool,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  DAY1_PEN_COLOURS,
  DEFAULT_CUSTOM_PEN,
  DEFAULT_WRITING_FEEL,
  PAPER_COLOUR_OPTIONS,
  PAPER_PATTERN_OPTIONS,
  PEN_ICON_STYLE_OPTIONS,
  PEN_STYLE_OPTIONS,
  PEN_WIDTH_PRESETS,
  PRESSURE_FEEL_OPTIONS,
  UNITS_PER_MM,
  WRITE_FEEL_APPLY_OPTIONS,
  WRITING_FEEL_PRESETS,
} from '../../constants/app';
import type {
  AppSettings,
  CustomPenSettings,
  CustomPenTexture,
  FingerAction,
  FloatingToolbarDock,
  InterfaceDensity,
  InterfaceFontSize,
  KeyboardShortcutsMap,
  PageOrientation,
  PageSizePreset,
  PaperPattern,
  PenIconStyle,
  PenToolKind,
  PressureFeel,
  ShortcutActionId,
  SplitOrientation,
  TeachingDefaultsConfig,
  ThemePreset,
  InkCursorStyle,
  InkDrawTiming,
  InkPredictionLevel,
  InkSmoothingLevel,
  ToolbarStyle,
  WorkspaceDefaultsConfig,
  WriteFeelApplyTo,
  WritingFeelConfig,
  WritingFeelPreset,
} from '../../types/inkdesk';
import { BlackSpotFinderPanel } from '../canvas/BlackSpotFinderPanel';
import { LayerInspectorPanel } from '../canvas/LayerInspectorPanel';
import { InkDiagnosticsPad } from '../ink/InkDiagnosticsPad';
import { PenTipMarkerPicker } from '../ink/PenTipMarkerPicker';
import { PressureTestPad } from '../ink/PressureTestPad';
import { TrailTryPad } from '../ink/TrailTryPad';
import {
  formatFeelPresetLabel,
  mapStyleToLegacyTrailMode,
  resolveTrailConfig,
} from '../ink/trailPolicy';
import { LayoutCheckPanel } from '../shell/LayoutCheckPanel';
import {
  createDefaultShortcuts,
  eventToShortcutCombo,
  findShortcutClashes,
  resolveShortcuts,
  SHORTCUT_DEFINITIONS,
  validateShortcutAssignment,
} from './shortcuts';
import { THEME_PRESETS } from './theme';
import {
  createDefaultTeachingDefaults,
  createDefaultWorkspaceDefaults,
} from '../storage/repository';

export type SettingsTab = 'appearance' | 'writing' | 'workspace' | 'shortcuts' | 'developer';
export type DeveloperSubTab = 'ink-test' | 'layers' | 'black-spot' | 'layout-check';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  initialDevSubTab?: DeveloperSubTab;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onApplyWorkspaceDefaultsToActivePage: () => void;
  onOpenBackupExport: () => void;
  onClose: () => void;
}

const THEME_OPTIONS: Array<{ id: ThemePreset; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'blue', label: 'Blue' },
  { id: 'purple', label: 'Purple' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'system', label: 'Follow system' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'appearance',
  initialDevSubTab = 'ink-test',
  settings,
  onUpdateSettings,
  onApplyWorkspaceDefaultsToActivePage,
  onOpenBackupExport,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [devSubTab, setDevSubTab] = useState<DeveloperSubTab>(initialDevSubTab);
  const [capturingId, setCapturingId] = useState<ShortcutActionId | null>(null);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [shortcutFilter, setShortcutFilter] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setDevSubTab(initialDevSubTab);
    setCapturingId(null);
    setShortcutError(null);
  }, [open, initialTab, initialDevSubTab]);

  useEffect(() => {
    if (!open || !capturingId) return;
    const handleCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setCapturingId(null);
        setShortcutError(null);
        return;
      }
      const combo = eventToShortcutCombo(e);
      if (!combo) return;
      const check = validateShortcutAssignment(combo);
      if (!check.valid) {
        setShortcutError(check.error ?? 'That key combination cannot be used.');
        return;
      }
      const current = resolveShortcuts(settings.shortcuts);
      const next: KeyboardShortcutsMap = { ...current, [capturingId]: check.normalized };
      onUpdateSettings({ shortcuts: next });
      setCapturingId(null);
      setShortcutError(null);
    };
    window.addEventListener('keydown', handleCapture, true);
    return () => window.removeEventListener('keydown', handleCapture, true);
  }, [open, capturingId, onUpdateSettings, settings.shortcuts]);

  if (!open) return null;

  const wsDefaults: WorkspaceDefaultsConfig = {
    ...createDefaultWorkspaceDefaults(),
    ...(settings.workspaceDefaults ?? {}),
    paper: {
      ...createDefaultWorkspaceDefaults().paper,
      ...(settings.workspaceDefaults?.paper ?? {}),
    },
  };

  const teachDefaults: TeachingDefaultsConfig = {
    ...createDefaultTeachingDefaults(),
    ...(settings.teachingDefaults ?? {}),
  };

  const shortcutsMap = resolveShortcuts(settings.shortcuts);
  const clashes = findShortcutClashes(shortcutsMap);
  const clashCount = Object.keys(clashes).length;

  const floatingToolbar = settings.floatingToolbar ?? {
    visible: false,
    dock: 'bottom' as FloatingToolbarDock,
    x: 24,
    y: 96,
    collapsed: false,
    autoHide: false,
  };

  const updateWorkspaceDefaults = (patch: Partial<WorkspaceDefaultsConfig>) => {
    onUpdateSettings({
      workspaceDefaults: {
        ...wsDefaults,
        ...patch,
      },
    });
  };

  const updateTeachingDefaults = (patch: Partial<TeachingDefaultsConfig>) => {
    onUpdateSettings({
      teachingDefaults: {
        ...teachDefaults,
        ...patch,
      },
    });
  };

  const filteredDefs = SHORTCUT_DEFINITIONS.filter((d) => {
    const q = shortcutFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      d.label.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      shortcutsMap[d.id].toLowerCase().includes(q)
    );
  });

  const lastBackupText = settings.lastBackupAt
    ? new Date(settings.lastBackupAt).toLocaleString()
    : 'Never backed up';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex h-[84vh] max-h-[760px] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div>
            <h2 id="settings-modal-title" className="text-base font-semibold">
              Inkdesk Settings
            </h2>
            <p className="text-xs text-[var(--ink-text-muted)]">
              All preferences are saved automatically in local storage on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-2">
          {(
            [
              { id: 'appearance', label: 'Appearance', icon: Palette },
              { id: 'writing', label: 'Writing', icon: PenTool },
              { id: 'workspace', label: 'Workspace', icon: Layout },
              { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
              { id: 'developer', label: 'Developer', icon: Activity },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--ink-accent)] text-white'
                    : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.id === 'shortcuts' && clashCount > 0 && (
                  <span className="ml-0.5 rounded bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-slate-900">
                    {clashCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4 text-xs">
          {tab === 'appearance' && (
            <>
              <section className="space-y-3">
                <h3 className="text-sm font-semibold">Theme & Accent</h3>
                <div className="flex flex-wrap gap-2">
                  {THEME_OPTIONS.map((opt) => {
                    const selected = settings.theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          const presetAccent =
                            opt.id === 'system'
                              ? THEME_PRESETS.light.accent
                              : THEME_PRESETS[opt.id].accent;
                          onUpdateSettings({ theme: opt.id, customAccent: presetAccent });
                        }}
                        className={`rounded-lg border px-3 py-1.5 font-medium ${
                          selected
                            ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                            : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <label className="inline-flex items-center gap-2.5">
                  <span className="font-medium text-[var(--ink-text-muted)]">Accent colour</span>
                  <input
                    type="color"
                    value={settings.customAccent}
                    onChange={(e) => onUpdateSettings({ customAccent: e.target.value })}
                    className="h-7 w-10 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                  />
                  <span className="font-mono text-[11px] uppercase text-[var(--ink-text-muted)]">
                    {settings.customAccent}
                  </span>
                </label>
              </section>

              <section className="grid gap-4 border-t border-[var(--ink-border)] pt-4 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="block font-semibold">Interface density</span>
                  <select
                    value={settings.interfaceDensity ?? 'comfortable'}
                    onChange={(e) =>
                      onUpdateSettings({ interfaceDensity: e.target.value as InterfaceDensity })
                    }
                    className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block font-semibold">Interface text size (14 px min)</span>
                  <select
                    value={settings.interfaceFontSizePx ?? 14}
                    onChange={(e) =>
                      onUpdateSettings({
                        interfaceFontSizePx: Number(e.target.value) as InterfaceFontSize,
                      })
                    }
                    className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                  >
                    <option value={14}>14 px (Standard)</option>
                    <option value={15}>15 px (Medium)</option>
                    <option value={16}>16 px (Large)</option>
                    <option value={18}>18 px (Extra large)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block font-semibold">Toolbar style</span>
                  <select
                    value={settings.toolbarStyle ?? 'compact'}
                    onChange={(e) =>
                      onUpdateSettings({ toolbarStyle: e.target.value as ToolbarStyle })
                    }
                    className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                  >
                    <option value="compact">Compact icons</option>
                    <option value="labelled">Icons with labels</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block font-semibold">Floating toolbar placement</span>
                  <select
                    value={floatingToolbar.dock}
                    onChange={(e) =>
                      onUpdateSettings({
                        floatingToolbar: {
                          ...floatingToolbar,
                          dock: e.target.value as FloatingToolbarDock,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                  >
                    <option value="bottom">Dock bottom</option>
                    <option value="top">Dock top</option>
                    <option value="left">Dock left</option>
                    <option value="right">Dock right</option>
                    <option value="float">Free float</option>
                  </select>
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="block font-semibold">Pen icon style</span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {PEN_ICON_STYLE_OPTIONS.map((opt) => {
                      const active = (settings.penIconStyle ?? 'gallery') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onUpdateSettings({ penIconStyle: opt.id as PenIconStyle })
                          }
                          className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                              : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                          }`}
                        >
                          <div className="font-semibold">{opt.label}</div>
                          <div className="text-[11px] text-[var(--ink-text-muted)]">
                            {opt.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </label>
              </section>

              <section className="space-y-2 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Sidebar & Bars</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['sidebarOpen', 'Show sidebar'],
                      ['ribbonVisible', 'Show menu ribbon'],
                      ['drawingBarVisible', 'Show drawing tools bar'],
                      ['propertiesBarVisible', 'Show tool properties bar'],
                      ['tabStripVisible', 'Show bottom page index tabs'],
                      ['thumbnailsVisible', 'Show page thumbnails in sidebar'],
                      ['statusBarVisible', 'Show status bar'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(settings[key] ?? true)}
                        onChange={(e) => onUpdateSettings({ [key]: e.target.checked })}
                        className="accent-[var(--ink-accent)]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </section>

              <section className="space-y-2 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Local Display Name & Backup</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-medium text-[var(--ink-text-muted)]">
                      Local display name (no account required)
                    </span>
                    <input
                      type="text"
                      maxLength={60}
                      placeholder="e.g. Ms. Taylor · Year 10 Maths"
                      value={settings.displayName ?? ''}
                      onChange={(e) => onUpdateSettings({ displayName: e.target.value })}
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    />
                  </label>
                  <div className="flex flex-col justify-between rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 py-2">
                    <div>
                      <div className="font-semibold">Last notebook backup</div>
                      <div className="text-[11px] text-[var(--ink-text-muted)]">{lastBackupText}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBackupExport();
                      }}
                      className="mt-2 self-start rounded-md bg-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Back up now (.inkdesk)
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'writing' && (
            <>
              <section className="space-y-3">
                <h3 className="text-sm font-semibold">Default Pen & Stroke</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-semibold">Default pen type</span>
                    <select
                      value={settings.activePenStyle ?? 'ballpoint'}
                      onChange={(e) =>
                        onUpdateSettings({
                          activePenStyle: e.target.value as Exclude<PenToolKind, 'highlighter'>,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      {PEN_STYLE_OPTIONS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label} — {p.description}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1">
                    <span className="block font-semibold">Default pen colour</span>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {DAY1_PEN_COLOURS.map((c) => {
                        const sel =
                          settings.defaultPenColour.toLowerCase() === c.value.toLowerCase();
                        return (
                          <button
                            key={c.id}
                            type="button"
                            title={c.label}
                            onClick={() => onUpdateSettings({ defaultPenColour: c.value })}
                            className={`h-6 w-6 rounded-full border ${
                              sel ? 'scale-110 ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
                            }`}
                            style={{ backgroundColor: c.value }}
                          />
                        );
                      })}
                      <input
                        type="color"
                        value={settings.defaultPenColour}
                        onChange={(e) =>
                          onUpdateSettings({ defaultPenColour: e.target.value })
                        }
                        aria-label="Custom default pen colour"
                        className="h-6 w-8 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="space-y-1">
                    <span className="flex justify-between font-semibold">
                      <span>Default width</span>
                      <span className="tabular-nums">{settings.defaultPenWidth.toFixed(1)}</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={16}
                      step={0.4}
                      value={settings.defaultPenWidth}
                      onChange={(e) =>
                        onUpdateSettings({ defaultPenWidth: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[var(--ink-accent)]"
                    />
                    <div className="flex gap-1">
                      {PEN_WIDTH_PRESETS.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => onUpdateSettings({ defaultPenWidth: w.units })}
                          className="rounded border border-[var(--ink-border)] px-1.5 py-0.5 text-[10px] hover:border-[var(--ink-accent)]"
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </label>

                  <label className="space-y-1">
                    <span className="flex justify-between font-semibold">
                      <span>Pressure sensitivity</span>
                      <span className="tabular-nums">
                        {Math.round((settings.penPressureSensitivity ?? 0.75) * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.penPressureSensitivity ?? 0.75}
                      onChange={(e) =>
                        onUpdateSettings({
                          penPressureSensitivity: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-[var(--ink-accent)]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex justify-between font-semibold">
                      <span>Stroke smoothing</span>
                      <span className="tabular-nums">
                        {Math.round((settings.penSmoothing ?? 0.55) * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.penSmoothing ?? 0.55}
                      onChange={(e) =>
                        onUpdateSettings({ penSmoothing: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[var(--ink-accent)]"
                    />
                  </label>
                </div>
              </section>

              <section className="space-y-3 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Touch, Stylus & Palm Rejection</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-semibold">Single-finger behaviour</span>
                    <select
                      value={settings.fingerAction ?? 'draw'}
                      onChange={(e) =>
                        onUpdateSettings({ fingerAction: e.target.value as FingerAction })
                      }
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      <option value="draw">Draw with finger</option>
                      <option value="pan">Pan / scroll only</option>
                      <option value="select">Lasso / Select objects</option>
                      <option value="erase">Erase ink</option>
                    </select>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--ink-border)] px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.penOnlyMode)}
                      onChange={(e) => onUpdateSettings({ penOnlyMode: e.target.checked })}
                      className="mt-0.5 accent-[var(--ink-accent)]"
                    />
                    <div>
                      <div className="font-semibold">Pen-only mode (palm rejection)</div>
                      <div className="text-[11px] text-[var(--ink-text-muted)]">
                        Ignores single-finger touch while allowing stylus strokes and two-finger pinch zoom. Browsers cannot access OS hardware palm rejection directly.
                      </div>
                    </div>
                  </label>
                </div>
              </section>

              {(() => {
                const writeFeelApplyTo: WriteFeelApplyTo = settings.writeFeelApplyTo ?? 'board';
                const feel: WritingFeelConfig = {
                  ...DEFAULT_WRITING_FEEL,
                  ...(settings.writingFeel ?? {}),
                };
                const refFeel: WritingFeelConfig = {
                  ...DEFAULT_WRITING_FEEL,
                  ...(settings.referenceWritingFeel ?? {}),
                };
                const trailCfg = resolveTrailConfig(feel);
                const commitFeel = (nextFeel: WritingFeelConfig, forceTarget?: WriteFeelApplyTo) => {
                  const target = forceTarget ?? writeFeelApplyTo;
                  const nextPatch: Partial<AppSettings> = {};
                  if (target === 'board' || target === 'both') {
                    nextPatch.writingFeel = nextFeel;
                  }
                  if (target === 'reference' || target === 'both') {
                    nextPatch.referenceWritingFeel = { ...refFeel, ...nextFeel };
                  }
                  nextPatch.performanceMode = nextFeel.performanceMode;
                  onUpdateSettings(nextPatch);
                };
                const applyFeelPatch = (patch: Partial<WritingFeelConfig>) => {
                  const merged: WritingFeelConfig = { ...feel, ...patch, preset: 'custom' };
                  const nextEnabled =
                    typeof merged.trailEnabled === 'boolean'
                      ? merged.trailEnabled
                      : DEFAULT_WRITING_FEEL.trailEnabled;
                  const nextStyle = merged.trailStyle ?? DEFAULT_WRITING_FEEL.trailStyle;
                  const next: WritingFeelConfig = {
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
                  commitFeel(next);
                };
                const applyPreset = (preset: Exclude<WritingFeelPreset, 'custom' | 'fastest'>) => {
                  const p = WRITING_FEEL_PRESETS[preset].config;
                  commitFeel({ ...p });
                };
                return (
                  <section className="space-y-3 border-t border-[var(--ink-border)] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold">Feel (Responsiveness &amp; Trail)</h3>
                        <p className="text-[11px] text-[var(--ink-text-muted)]">
                          Choose Same as reference panel (default), Natural, Fast, Smooth, or Custom without changing saved ink.
                        </p>
                      </div>
                      <span className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-0.5 text-[10px] font-semibold">
                        {formatFeelPresetLabel(feel.preset)}
                      </span>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {(['reference', 'natural', 'fast', 'smooth'] as const).map((presetKey) => {
                        const active = feel.preset === presetKey;
                        const preset = WRITING_FEEL_PRESETS[presetKey];
                        return (
                          <button
                            key={presetKey}
                            type="button"
                            aria-pressed={active}
                            onClick={() => applyPreset(presetKey)}
                            className={`rounded-lg border px-3 py-2 text-left ${
                              active
                                ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                                : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                            }`}
                          >
                            <div className="font-semibold text-[var(--ink-text)]">{preset.label}</div>
                            <div className="text-[11px] text-[var(--ink-text-muted)]">{preset.description}</div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/35 px-3 py-2">
                      <div>
                        <div className="text-xs font-semibold">Apply feel changes to</div>
                        <div className="text-[10px] text-[var(--ink-text-muted)]">
                          Each panel remembers its own choice across restarts.
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {WRITE_FEEL_APPLY_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={writeFeelApplyTo === opt.id}
                            onClick={() => onUpdateSettings({ writeFeelApplyTo: opt.id })}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                              writeFeelApplyTo === opt.id
                                ? 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F]'
                                : 'border-[var(--ink-border)] bg-[var(--ink-surface)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/35 p-3">
                      <div>
                        <div className="text-xs font-semibold">Pen tip marker</div>
                        <p className="text-[11px] text-[var(--ink-text-muted)]">
                          Choose what appears at the exact pen contact point over the writing surface. Crosshair is never shown unless selected here.
                        </p>
                      </div>
                      <PenTipMarkerPicker
                        value={feel.penTipMarker ?? 'system'}
                        penColour={settings.defaultPenColour}
                        penWidth={settings.defaultPenWidth}
                        onChange={(style) =>
                          applyFeelPatch({
                            penTipMarker: style,
                            cursorStyle:
                              style === 'crosshair'
                                ? 'crosshair'
                                : style === 'system'
                                  ? 'system'
                                  : 'pen-tip',
                          })
                        }
                      />
                    </div>

                    <TrailTryPad
                      trailEnabled={trailCfg.enabled}
                      trailStyle={trailCfg.style}
                      trailLength={trailCfg.length}
                      trailColourMode={trailCfg.colourMode}
                      trailColour={trailCfg.customColour}
                      penColour={settings.defaultPenColour}
                      penWidth={settings.defaultPenWidth}
                      performanceMode={Boolean(feel.performanceMode || settings.performanceMode)}
                      onChange={(patch) => applyFeelPatch(patch)}
                    />

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold">Draw timing</span>
                        <select
                          value={feel.drawTiming}
                          onChange={(e) =>
                            applyFeelPatch({ drawTiming: e.target.value as InkDrawTiming })
                          }
                          className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1.5 text-xs"
                        >
                          <option value="raf">Animation frame (rAF — smoother)</option>
                          <option value="raw">Raw input handler (immediate draw)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold">Smoothing</span>
                        <select
                          value={feel.smoothing}
                          onChange={(e) =>
                            applyFeelPatch({ smoothing: e.target.value as InkSmoothingLevel })
                          }
                          className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1.5 text-xs"
                        >
                          <option value="off">Off (raw points)</option>
                          <option value="light">Light (default)</option>
                          <option value="medium">Medium</option>
                          <option value="strong">Strong</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                        <input
                          type="checkbox"
                          checked={feel.applyCursorToMouse}
                          onChange={(e) =>
                            applyFeelPatch({ applyCursorToMouse: e.target.checked })
                          }
                          className="mt-0.5 accent-[var(--ink-accent)]"
                        />
                        <span className="text-[11px]">
                          <strong className="block text-[var(--ink-text)]">Use custom cursor for mouse</strong>
                          Off by default so mice keep the standard system pointer.
                        </span>
                      </label>
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                        <input
                          type="checkbox"
                          checked={feel.desynchronized}
                          onChange={(e) => applyFeelPatch({ desynchronized: e.target.checked })}
                          className="mt-0.5 accent-[var(--ink-accent)]"
                        />
                        <span className="text-[11px]">
                          <strong className="block text-[var(--ink-text)]">Low-latency canvas hint (desynchronized — experimental)</strong>
                          Experimental — off by default. Turn off if the canvas ever appears black.
                        </span>
                      </label>
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2 sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={Boolean(feel.performanceMode || settings.performanceMode)}
                          onChange={(e) =>
                            applyFeelPatch({ performanceMode: e.target.checked })
                          }
                          className="mt-0.5 accent-[var(--ink-accent)]"
                        />
                        <span className="text-[11px]">
                          <strong className="block text-[var(--ink-text)]">Performance mode</strong>
                          Lighter textures, Glow trail disabled, 2× DPR cap.
                        </span>
                      </label>
                    </div>
                  </section>
                );
              })()}

              <section className="space-y-3 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Pressure Feel & Live Test</h3>
                <div className="grid gap-2 sm:grid-cols-3">
                  {PRESSURE_FEEL_OPTIONS.map((opt) => {
                    const active = (settings.pressureFeel ?? 'medium') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onUpdateSettings({ pressureFeel: opt.id as PressureFeel })
                        }
                        className={`rounded-lg border px-3 py-2 text-left ${
                          active
                            ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                            : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                        }`}
                      >
                        <div className="font-semibold">{opt.label}</div>
                        <div className="text-[11px] text-[var(--ink-text-muted)]">
                          {opt.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <PressureTestPad
                  feel={settings.pressureFeel ?? 'medium'}
                  colour={settings.defaultPenColour}
                />
              </section>

              <section className="space-y-3 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Calligraphy, Custom Pen & Performance</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 rounded-lg border border-[var(--ink-border)] px-3 py-2.5">
                    <span className="flex justify-between font-semibold">
                      <span>Calligraphy nib angle</span>
                      <span className="tabular-nums">{settings.calligraphyNibAngleDeg ?? 45}°</span>
                    </span>
                    <input
                      type="range"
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
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--ink-border)] px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.performanceMode)}
                      onChange={(e) => onUpdateSettings({ performanceMode: e.target.checked })}
                      className="mt-0.5 accent-[var(--ink-accent)]"
                    />
                    <div>
                      <div className="font-semibold">Performance mode</div>
                      <div className="text-[11px] text-[var(--ink-text-muted)]">
                        Lighter textures, no prediction tail, pixel density capped at 2×. Saved ink looks identical.
                      </div>
                    </div>
                  </label>
                </div>

                {(() => {
                  const cp: CustomPenSettings = settings.customPen ?? { ...DEFAULT_CUSTOM_PEN };
                  const setCp = (patch: Partial<CustomPenSettings>) =>
                    onUpdateSettings({ customPen: { ...cp, ...patch } });
                  return (
                    <div className="grid gap-3 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3 sm:grid-cols-3">
                      <label className="space-y-1">
                        <span className="flex justify-between text-[11px] font-medium">
                          <span>Custom min width</span>
                          <span>{cp.minWidthFactor.toFixed(2)}×</span>
                        </span>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={cp.minWidthFactor}
                          onChange={(e) => setCp({ minWidthFactor: parseFloat(e.target.value) })}
                          className="w-full accent-[var(--ink-accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between text-[11px] font-medium">
                          <span>Custom max width</span>
                          <span>{cp.maxWidthFactor.toFixed(2)}×</span>
                        </span>
                        <input
                          type="range"
                          min={1}
                          max={2.6}
                          step={0.05}
                          value={cp.maxWidthFactor}
                          onChange={(e) => setCp({ maxWidthFactor: parseFloat(e.target.value) })}
                          className="w-full accent-[var(--ink-accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between text-[11px] font-medium">
                          <span>Custom taper</span>
                          <span>{Math.round(cp.taper * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={cp.taper}
                          onChange={(e) => setCp({ taper: parseFloat(e.target.value) })}
                          className="w-full accent-[var(--ink-accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between text-[11px] font-medium">
                          <span>Custom opacity</span>
                          <span>{Math.round(cp.opacity * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={cp.opacity}
                          onChange={(e) => setCp({ opacity: parseFloat(e.target.value) })}
                          className="w-full accent-[var(--ink-accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between text-[11px] font-medium">
                          <span>Custom smoothing</span>
                          <span>{Math.round(cp.smoothing * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={cp.smoothing}
                          onChange={(e) => setCp({ smoothing: parseFloat(e.target.value) })}
                          className="w-full accent-[var(--ink-accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] font-medium">Custom texture</span>
                        <select
                          value={cp.texture}
                          onChange={(e) =>
                            setCp({ texture: e.target.value as CustomPenTexture })
                          }
                          className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px]"
                        >
                          <option value="none">Smooth (none)</option>
                          <option value="grain">Graphite grain</option>
                          <option value="soft">Soft paper tooth</option>
                        </select>
                      </label>
                    </div>
                  );
                })()}
              </section>

              <section className="space-y-2 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Smart Drawing Aids</h3>
                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                    <input
                      type="checkbox"
                      checked={settings.shapeRecognition ?? true}
                      onChange={(e) =>
                        onUpdateSettings({ shapeRecognition: e.target.checked })
                      }
                      className="accent-[var(--ink-accent)]"
                    />
                    <span>Hold-still shape recognition</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                    <input
                      type="checkbox"
                      checked={settings.snapToGrid ?? false}
                      onChange={(e) => onUpdateSettings({ snapToGrid: e.target.checked })}
                      className="accent-[var(--ink-accent)]"
                    />
                    <span>Snap to 5 mm grid</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                    <input
                      type="checkbox"
                      checked={settings.alignmentGuides ?? true}
                      onChange={(e) =>
                        onUpdateSettings({ alignmentGuides: e.target.checked })
                      }
                      className="accent-[var(--ink-accent)]"
                    />
                    <span>Smart alignment guides</span>
                  </label>
                </div>
              </section>
            </>
          )}

          {tab === 'workspace' && (
            <>
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Default New Page & Paper</h3>
                  <button
                    type="button"
                    onClick={onApplyWorkspaceDefaultsToActivePage}
                    className="rounded-md border border-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
                  >
                    Apply defaults to current page
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1">
                    <span className="block font-semibold">Default page size</span>
                    <select
                      value={wsDefaults.pageSize}
                      onChange={(e) =>
                        updateWorkspaceDefaults({ pageSize: e.target.value as PageSizePreset })
                      }
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      <option value="A4">A4</option>
                      <option value="A3">A3</option>
                      <option value="A5">A5</option>
                      <option value="Letter">Letter</option>
                      <option value="Legal">Legal</option>
                      <option value="Tabloid">Tabloid</option>
                      <option value="infinite">Infinite canvas</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block font-semibold">Default orientation</span>
                    <select
                      value={wsDefaults.orientation}
                      onChange={(e) =>
                        updateWorkspaceDefaults({
                          orientation: e.target.value as PageOrientation,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block font-semibold">Default zoom</span>
                    <select
                      value={wsDefaults.defaultZoom}
                      onChange={(e) =>
                        updateWorkspaceDefaults({ defaultZoom: parseFloat(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      <option value={0.75}>75%</option>
                      <option value={1}>100%</option>
                      <option value={1.25}>125%</option>
                      <option value={1.5}>150%</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-semibold">Default paper pattern</span>
                    <select
                      value={wsDefaults.paper.pattern}
                      onChange={(e) => {
                        const pat = e.target.value as PaperPattern;
                        const def = PAPER_PATTERN_OPTIONS.find((o) => o.id === pat);
                        updateWorkspaceDefaults({
                          paper: {
                            ...wsDefaults.paper,
                            pattern: pat,
                            spacing:
                              Math.round((def?.defaultSpacingMm ?? 7.1) * UNITS_PER_MM * 100) / 100,
                          },
                        });
                      }}
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      {PAPER_PATTERN_OPTIONS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1">
                    <span className="block font-semibold">Default paper colour</span>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {PAPER_COLOUR_OPTIONS.map((opt) => {
                        const sel =
                          wsDefaults.paper.colour.toLowerCase() === opt.colour.toLowerCase();
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.label}
                            onClick={() =>
                              updateWorkspaceDefaults({
                                paper: {
                                  ...wsDefaults.paper,
                                  colour: opt.colour,
                                  lineColour: opt.lineColour,
                                },
                              })
                            }
                            className={`h-6 w-6 rounded-full border ${
                              sel ? 'scale-110 ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
                            }`}
                            style={{
                              backgroundColor: opt.colour === 'transparent' ? '#F8FAFC' : opt.colour,
                            }}
                          >
                            {opt.colour === 'transparent' ? '∅' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              <section className="space-y-3 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Split Screen & Floating Toolbar</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-semibold">Split arrangement</span>
                    <select
                      value={wsDefaults.splitOrientation}
                      onChange={(e) => {
                        const ori = e.target.value as SplitOrientation;
                        updateWorkspaceDefaults({ splitOrientation: ori });
                        onUpdateSettings({
                          splitLayout: {
                            viewMode: settings.splitLayout?.viewMode ?? 'board',
                            ...(settings.splitLayout ?? {}),
                            orientation: ori,
                            swapped: settings.splitLayout?.swapped ?? false,
                            dividerRatio: settings.splitLayout?.dividerRatio ?? wsDefaults.splitDividerRatio,
                            activePane: settings.splitLayout?.activePane ?? 'board',
                            collapsedPane: settings.splitLayout?.collapsedPane ?? 'none',
                          },
                        });
                      }}
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      <option value="horizontal">Side by side (Reference | Board)</option>
                      <option value="vertical">Top & bottom</option>
                    </select>
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                    <input
                      type="checkbox"
                      checked={Boolean(floatingToolbar.autoHide)}
                      onChange={(e) =>
                        onUpdateSettings({
                          floatingToolbar: { ...floatingToolbar, autoHide: e.target.checked },
                        })
                      }
                      className="accent-[var(--ink-accent)]"
                    />
                    <span>Auto-hide floating toolbar when idle</span>
                  </label>
                </div>
              </section>

              <section className="space-y-3 border-t border-[var(--ink-border)] pt-4">
                <h3 className="text-sm font-semibold">Teaching & Full-Screen Defaults</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                    <input
                      type="checkbox"
                      checked={teachDefaults.autoFitOnEnter}
                      onChange={(e) =>
                        updateTeachingDefaults({ autoFitOnEnter: e.target.checked })
                      }
                      className="accent-[var(--ink-accent)]"
                    />
                    <span>Auto-fit page when entering Teaching Mode</span>
                  </label>

                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-border)] px-3 py-2">
                    <input
                      type="checkbox"
                      checked={teachDefaults.showFloatingToolbarOnEnter}
                      onChange={(e) =>
                        updateTeachingDefaults({ showFloatingToolbarOnEnter: e.target.checked })
                      }
                      className="accent-[var(--ink-accent)]"
                    />
                    <span>Show floating toolbar in Teaching Mode</span>
                  </label>

                  <label className="space-y-1">
                    <span className="block font-semibold">Board style when entering Teaching Mode</span>
                    <select
                      value={teachDefaults.defaultBoardPaper}
                      onChange={(e) =>
                        updateTeachingDefaults({
                          defaultBoardPaper: e.target.value as TeachingDefaultsConfig['defaultBoardPaper'],
                        })
                      }
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      <option value="keep">Keep current page paper</option>
                      <option value="whiteboard">Blank whiteboard</option>
                      <option value="graph">Engineering graph board</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block font-semibold">Default teaching pointer</span>
                    <select
                      value={teachDefaults.defaultPointerTool}
                      onChange={(e) =>
                        updateTeachingDefaults({
                          defaultPointerTool: e.target.value as TeachingDefaultsConfig['defaultPointerTool'],
                        })
                      }
                      className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2"
                    >
                      <option value="laser">Laser pointer (fading trail)</option>
                      <option value="pointer">Spotlight pointer</option>
                      <option value="pen">Keep active pen</option>
                    </select>
                  </label>
                </div>
              </section>
            </>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="search"
                  placeholder="Filter shortcuts…"
                  value={shortcutFilter}
                  onChange={(e) => setShortcutFilter(e.target.value)}
                  aria-label="Filter keyboard shortcuts"
                  className="w-56 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ shortcuts: createDefaultShortcuts() });
                    setCapturingId(null);
                    setShortcutError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3 py-1.5 font-medium hover:border-[var(--ink-accent)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset all to defaults</span>
                </button>
              </div>

              <div className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 py-2 text-[11px] text-[var(--ink-text-muted)]">
                Single-letter shortcuts (such as <kbd className="rounded border px-1">F</kbd>,{' '}
                <kbd className="rounded border px-1">P</kbd>, or{' '}
                <kbd className="rounded border px-1">H</kbd>) are automatically disabled while typing inside text boxes, search bars, or equations. Browser-reserved keys (<code>Ctrl+N</code>, <code>Ctrl+T</code>, <code>Ctrl+W</code>, <code>Ctrl+Shift+Delete</code>) cannot be assigned.
              </div>

              {shortcutError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[var(--ink-danger)]/40 bg-[var(--ink-danger)]/10 px-3 py-2 text-xs text-[var(--ink-danger)]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{shortcutError}</span>
                </div>
              )}

              {clashCount > 0 && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:bg-amber-950/60 dark:text-amber-100"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Shortcut clash detected for{' '}
                    {Object.keys(clashes).join(', ')}. Reassign one of the highlighted actions so each shortcut is unique.
                  </span>
                </div>
              )}

              <div className="overflow-hidden rounded-xl border border-[var(--ink-border)]">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-[var(--ink-surface-muted)] text-[11px] text-[var(--ink-text-muted)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Action</th>
                      <th className="px-3 py-2 font-semibold">Category</th>
                      <th className="px-3 py-2 font-semibold">Shortcut</th>
                      <th className="px-3 py-2 text-right font-semibold">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ink-border)]">
                    {filteredDefs.map((def) => {
                      const assigned = shortcutsMap[def.id];
                      const hasClash = (clashes[assigned]?.length ?? 0) > 1;
                      const isCapturing = capturingId === def.id;
                      const isModified = assigned !== def.defaultCombo;
                      return (
                        <tr key={def.id} className={hasClash ? 'bg-amber-500/10' : ''}>
                          <td className="px-3 py-2">
                            <div className="font-semibold">{def.label}</div>
                            <div className="text-[11px] text-[var(--ink-text-muted)]">
                              {def.description}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-[var(--ink-text-muted)] whitespace-nowrap">
                            {def.category}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <kbd
                              className={`inline-block rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                hasClash
                                  ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                  : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)]'
                              }`}
                            >
                              {isCapturing ? 'Press keys…' : assigned}
                            </kbd>
                            {hasClash && (
                              <span className="ml-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                                Clash
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setShortcutError(null);
                                  setCapturingId(isCapturing ? null : def.id);
                                }}
                                className={`rounded border px-2 py-1 text-[11px] font-medium ${
                                  isCapturing
                                    ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)] text-white'
                                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                                }`}
                              >
                                {isCapturing ? 'Cancel' : 'Edit'}
                              </button>
                              {isModified && (
                                <button
                                  type="button"
                                  title={`Reset to ${def.defaultCombo}`}
                                  onClick={() => {
                                    const next = { ...shortcutsMap, [def.id]: def.defaultCombo };
                                    onUpdateSettings({ shortcuts: next });
                                    setShortcutError(null);
                                  }}
                                  className="rounded border border-[var(--ink-border)] px-1.5 py-1 text-[11px] text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]"
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'developer' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--ink-border)] pb-2">
                <button
                  type="button"
                  onClick={() => setDevSubTab('ink-test')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    devSubTab === 'ink-test'
                      ? 'bg-[var(--ink-accent)] text-white'
                      : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  Ink test
                </button>
                <button
                  type="button"
                  onClick={() => setDevSubTab('layers')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    devSubTab === 'layers'
                      ? 'bg-[var(--ink-accent)] text-white'
                      : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  Layers
                </button>
                <button
                  type="button"
                  onClick={() => setDevSubTab('black-spot')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    devSubTab === 'black-spot'
                      ? 'bg-[var(--ink-accent)] text-white'
                      : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  Black spot finder
                </button>
                <button
                  type="button"
                  onClick={() => setDevSubTab('layout-check')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    devSubTab === 'layout-check'
                      ? 'bg-[var(--ink-accent)] text-white'
                      : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  Layout check
                </button>
              </div>
              {devSubTab === 'ink-test' ? (
                <InkDiagnosticsPad
                  performanceMode={Boolean(settings.performanceMode)}
                  onTogglePerformanceMode={(enabled) =>
                    onUpdateSettings({
                      performanceMode: enabled,
                      writingFeel: {
                        ...DEFAULT_WRITING_FEEL,
                        ...(settings.writingFeel ?? {}),
                        performanceMode: enabled,
                        preset: 'custom',
                      },
                    })
                  }
                  writingFeel={{
                    ...DEFAULT_WRITING_FEEL,
                    ...(settings.writingFeel ?? {}),
                  }}
                  onUpdateWritingFeel={(patch) =>
                    onUpdateSettings({
                      writingFeel: {
                        ...DEFAULT_WRITING_FEEL,
                        ...(settings.writingFeel ?? {}),
                        ...patch,
                      },
                      ...(typeof patch.performanceMode === 'boolean'
                        ? { performanceMode: patch.performanceMode }
                        : {}),
                    })
                  }
                />
              ) : devSubTab === 'layers' ? (
                <LayerInspectorPanel />
              ) : devSubTab === 'black-spot' ? (
                <BlackSpotFinderPanel />
              ) : (
                <LayoutCheckPanel />
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
