import React, { useEffect, useRef, useState } from 'react';
import { Copy, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  DAY1_PEN_COLOURS,
  DEFAULT_CUSTOM_PEN,
  DEFAULT_PEN_SLOTS,
  HIGHLIGHTER_COLOURS,
  HIGHLIGHTER_WIDTH_PRESETS,
  PEN_STYLE_OPTIONS,
  PEN_WIDTH_PRESETS,
} from '../../constants/app';
import type {
  CustomPenSettings,
  CustomPenTexture,
  PenIconStyle,
  PenSlot,
  PenToolKind,
} from '../../types/inkdesk';
import { PenToolIcon } from './PenIcons';

interface PenGalleryBarProps {
  slots: PenSlot[];
  activeSlotId: string | null;
  iconStyle: PenIconStyle;
  isPenOrHighlighterActive: boolean;
  compact?: boolean;
  disabled?: boolean;
  onSelectSlot: (slot: PenSlot) => void;
  onUpdateSlot: (slotId: string, patch: Partial<PenSlot>) => void;
  onAddSlot: (slot: PenSlot) => void;
  onDuplicateSlot: (slot: PenSlot) => void;
  onDeleteSlot: (slotId: string) => void;
  onResetSlots: () => void;
}

export const PenGalleryBar: React.FC<PenGalleryBarProps> = ({
  slots,
  activeSlotId,
  iconStyle,
  isPenOrHighlighterActive,
  compact = false,
  disabled = false,
  onSelectSlot,
  onUpdateSlot,
  onAddSlot,
  onDuplicateSlot,
  onDeleteSlot,
  onResetSlots,
}) => {
  const [flyoutSlotId, setFlyoutSlotId] = useState<string | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [newTool, setNewTool] = useState<PenToolKind>('ballpoint');
  const [newName, setNewName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const safeSlots = slots.length > 0 ? slots : DEFAULT_PEN_SLOTS;
  const openSlot = flyoutSlotId ? safeSlots.find((s) => s.id === flyoutSlotId) ?? null : null;

  useEffect(() => {
    if (!flyoutSlotId && !addingNew) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFlyoutSlotId(null);
        setAddingNew(false);
        setConfirmReset(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFlyoutSlotId(null);
        setAddingNew(false);
        setConfirmReset(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [flyoutSlotId, addingNew]);

  const handleClickSlot = (slot: PenSlot) => {
    if (disabled) return;
    const isAlreadySelected = isPenOrHighlighterActive && activeSlotId === slot.id;
    if (isAlreadySelected) {
      setAddingNew(false);
      setFlyoutSlotId((prev) => (prev === slot.id ? null : slot.id));
    } else {
      setFlyoutSlotId(null);
      setAddingNew(false);
      onSelectSlot(slot);
    }
  };

  const handleCreateSlot = () => {
    const styleInfo = PEN_STYLE_OPTIONS.find((o) => o.id === newTool);
    const label = newName.trim() || (newTool === 'highlighter' ? 'Highlighter' : styleInfo?.label ?? 'Pen');
    const created: PenSlot = {
      id: `slot-${crypto.randomUUID().slice(0, 8)}`,
      name: label,
      tool: newTool,
      colour: newTool === 'highlighter' ? '#FFE14D' : '#2253C8',
      width: newTool === 'highlighter' ? 20 : newTool === 'fineliner' ? 1.8 : 3.6,
      opacity: newTool === 'highlighter' ? 0.38 : 1,
      nibAngleDeg: newTool === 'calligraphy' ? 45 : undefined,
      pressureSensitivity: newTool === 'fineliner' || newTool === 'highlighter' ? 0 : 0.75,
      smoothing: 0.5,
      custom: newTool === 'custom' ? { ...DEFAULT_CUSTOM_PEN } : undefined,
    };
    onAddSlot(created);
    onSelectSlot(created);
    setNewName('');
    setAddingNew(false);
    setFlyoutSlotId(created.id);
  };

  const updateCustomField = (slot: PenSlot, patch: Partial<CustomPenSettings>) => {
    const current: CustomPenSettings = slot.custom ?? { ...DEFAULT_CUSTOM_PEN };
    onUpdateSlot(slot.id, {
      custom: { ...current, ...patch },
    });
  };

  return (
    <div ref={containerRef} className="relative flex items-end gap-1">
      <div
        className={`flex items-end gap-1 overflow-x-auto px-1 ${
          iconStyle === 'gallery' ? (compact ? 'pt-1 pb-0.5' : 'pt-2 pb-0.5') : 'items-center py-0.5'
        }`}
        role="group"
        aria-label="Pen gallery"
      >
        {safeSlots.map((slot) => {
          const isSelected = isPenOrHighlighterActive && activeSlotId === slot.id;
          return (
            <button
              key={slot.id}
              type="button"
              disabled={disabled}
              onClick={() => handleClickSlot(slot)}
              aria-pressed={isSelected}
              aria-expanded={flyoutSlotId === slot.id}
              title={
                isSelected
                  ? `${slot.name} — click again to edit colour, width & settings`
                  : `${slot.name} (${slot.tool})`
              }
              className={`group relative flex shrink-0 flex-col items-center justify-end rounded-lg border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] disabled:opacity-40 ${
                iconStyle === 'gallery'
                  ? compact
                    ? 'px-1 py-0.5'
                    : 'min-w-[34px] px-1.5 pt-1 pb-0.5'
                  : 'h-8 min-w-[32px] justify-center px-1.5'
              } ${
                isSelected
                  ? iconStyle === 'gallery'
                    ? '-translate-y-1.5 border-[var(--ink-accent)] bg-[var(--ink-surface)] shadow-md ring-1 ring-[var(--ink-accent)]/40'
                    : 'border-[var(--ink-accent)] bg-[var(--ink-highlight)] text-[#17233F] shadow-xs'
                  : 'border-transparent hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface)]/80'
              }`}
            >
              <PenToolIcon
                tool={slot.tool}
                colour={slot.colour}
                width={slot.width}
                style={iconStyle}
                active={isSelected}
                compact={compact}
              />
              {!compact && iconStyle === 'gallery' && (
                <span className="mt-0.5 max-w-[44px] truncate text-[9px] font-medium leading-none text-[var(--ink-text-muted)]">
                  {slot.name}
                </span>
              )}
            </button>
          );
        })}

        {/* Add pen slot */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setFlyoutSlotId(null);
            setAddingNew((v) => !v);
          }}
          title="Add pen to gallery"
          aria-label="Add pen to gallery"
          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--ink-border)] text-[var(--ink-text-muted)] hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)] disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        {/* Reset gallery */}
        {!compact && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (confirmReset) {
                onResetSlots();
                setConfirmReset(false);
                setFlyoutSlotId(null);
              } else {
                setConfirmReset(true);
              }
            }}
            onBlur={() => setConfirmReset(false)}
            title={confirmReset ? 'Click again to reset gallery defaults' : 'Reset pen gallery'}
            aria-label="Reset pen gallery"
            className={`flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border px-1.5 text-[10px] font-medium ${
              confirmReset
                ? 'border-[var(--ink-danger)] bg-[var(--ink-danger)]/10 text-[var(--ink-danger)]'
                : 'border-transparent text-[var(--ink-text-muted)] hover:border-[var(--ink-border)] hover:text-[var(--ink-text)]'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            {confirmReset && <span>Reset?</span>}
          </button>
        )}
      </div>

      {/* Add Pen Popover */}
      {addingNew && (
        <div
          role="dialog"
          aria-label="Add pen slot"
          className="absolute top-full left-0 z-50 mt-2 w-64 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs text-[var(--ink-text)] shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold">Add pen to gallery</span>
            <button
              type="button"
              onClick={() => setAddingNew(false)}
              aria-label="Close"
              className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <label className="mb-2 block space-y-1">
            <span className="text-[11px] text-[var(--ink-text-muted)]">Pen type</span>
            <select
              value={newTool}
              onChange={(e) => setNewTool(e.target.value as PenToolKind)}
              className="w-full rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1.5 text-xs"
            >
              {PEN_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
              <option value="highlighter">Highlighter</option>
            </select>
          </label>
          <label className="mb-3 block space-y-1">
            <span className="text-[11px] text-[var(--ink-text-muted)]">Name</span>
            <input
              type="text"
              value={newName}
              maxLength={24}
              placeholder="e.g. Red Grading"
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateSlot();
              }}
              className="w-full rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1.5 text-xs"
            />
          </label>
          <button
            type="button"
            onClick={handleCreateSlot}
            className="w-full rounded-md bg-[var(--ink-accent)] px-3 py-1.5 text-xs font-semibold text-white"
          >
            Add pen
          </button>
        </div>
      )}

      {/* Selected Pen Flyout Editor */}
      {openSlot && (
        <div
          role="dialog"
          aria-label={`Customize ${openSlot.name}`}
          className="absolute top-full left-0 z-50 mt-2 w-72 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs text-[var(--ink-text)] shadow-2xl"
        >
          <div className="mb-2.5 flex items-center gap-2">
            <input
              type="text"
              value={openSlot.name}
              maxLength={24}
              aria-label="Pen name"
              onChange={(e) => onUpdateSlot(openSlot.id, { name: e.target.value })}
              className="min-w-0 flex-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 text-xs font-semibold focus:border-[var(--ink-accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                onDuplicateSlot(openSlot);
                setFlyoutSlotId(null);
              }}
              title="Duplicate pen"
              aria-label="Duplicate pen"
              className="rounded-md border border-[var(--ink-border)] p-1 text-[var(--ink-text-muted)] hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)]"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safeSlots.length <= 1}
              onClick={() => {
                onDeleteSlot(openSlot.id);
                setFlyoutSlotId(null);
              }}
              title="Delete pen"
              aria-label="Delete pen"
              className="rounded-md border border-[var(--ink-border)] p-1 text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10 disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFlyoutSlotId(null)}
              aria-label="Close pen options"
              className="rounded-md p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Colours */}
          <div className="mb-3 space-y-1.5">
            <span className="block text-[11px] font-medium text-[var(--ink-text-muted)]">Colour</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(openSlot.tool === 'highlighter' ? HIGHLIGHTER_COLOURS : DAY1_PEN_COLOURS).map(
                (c) => {
                  const selected = openSlot.colour.toLowerCase() === c.value.toLowerCase();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onUpdateSlot(openSlot.id, { colour: c.value })}
                      aria-label={c.label}
                      aria-pressed={selected}
                      title={c.label}
                      className={`h-6 w-6 rounded-full border ${
                        selected
                          ? 'scale-110 border-[var(--ink-text)] ring-2 ring-[var(--ink-accent)]'
                          : 'border-black/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  );
                },
              )}
              <label
                title="Custom colour"
                className="flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--ink-border)]"
              >
                <input
                  type="color"
                  value={openSlot.colour}
                  aria-label="Custom colour"
                  onChange={(e) => onUpdateSlot(openSlot.id, { colour: e.target.value })}
                  className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>

          {/* Width */}
          <div className="mb-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--ink-text-muted)]">Width</span>
              <span className="tabular-nums font-semibold">
                {Math.round(openSlot.width * 10) / 10}
              </span>
            </div>
            <input
              type="range"
              min={openSlot.tool === 'highlighter' ? 8 : 0.8}
              max={openSlot.tool === 'highlighter' ? 44 : 24}
              step={openSlot.tool === 'highlighter' ? 1 : 0.2}
              value={openSlot.width}
              onChange={(e) => onUpdateSlot(openSlot.id, { width: parseFloat(e.target.value) })}
              className="w-full accent-[var(--ink-accent)]"
            />
            <div className="flex flex-wrap gap-1">
              {(openSlot.tool === 'highlighter'
                ? HIGHLIGHTER_WIDTH_PRESETS
                : PEN_WIDTH_PRESETS
              ).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onUpdateSlot(openSlot.id, { width: w.units })}
                  className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                    Math.abs(openSlot.width - w.units) < 0.3
                      ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                      : 'border-[var(--ink-border)] text-[var(--ink-text-muted)]'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Opacity */}
          <label className="mb-2.5 block space-y-1">
            <span className="flex justify-between text-[11px]">
              <span className="font-medium text-[var(--ink-text-muted)]">Opacity</span>
              <span className="tabular-nums font-semibold">
                {Math.round(openSlot.opacity * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={openSlot.opacity}
              onChange={(e) => onUpdateSlot(openSlot.id, { opacity: parseFloat(e.target.value) })}
              className="w-full accent-[var(--ink-accent)]"
            />
          </label>

          {/* Calligraphy nib angle */}
          {openSlot.tool === 'calligraphy' && (
            <label className="mb-2.5 block space-y-1 border-t border-[var(--ink-border)] pt-2">
              <span className="flex justify-between text-[11px]">
                <span className="font-medium text-[var(--ink-text-muted)]">Nib angle</span>
                <span className="tabular-nums font-semibold">{openSlot.nibAngleDeg ?? 45}°</span>
              </span>
              <input
                type="range"
                min={0}
                max={90}
                step={5}
                value={openSlot.nibAngleDeg ?? 45}
                onChange={(e) =>
                  onUpdateSlot(openSlot.id, { nibAngleDeg: parseInt(e.target.value, 10) })
                }
                className="w-full accent-[var(--ink-accent)]"
              />
            </label>
          )}

          {/* Custom pen controls */}
          {openSlot.tool === 'custom' && (
            <div className="space-y-2 border-t border-[var(--ink-border)] pt-2">
              <div className="text-[11px] font-semibold">Custom pen shape</div>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Min width factor</span>
                  <span>{(openSlot.custom?.minWidthFactor ?? DEFAULT_CUSTOM_PEN.minWidthFactor).toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={openSlot.custom?.minWidthFactor ?? DEFAULT_CUSTOM_PEN.minWidthFactor}
                  onChange={(e) =>
                    updateCustomField(openSlot, { minWidthFactor: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Max width factor</span>
                  <span>{(openSlot.custom?.maxWidthFactor ?? DEFAULT_CUSTOM_PEN.maxWidthFactor).toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={2.6}
                  step={0.05}
                  value={openSlot.custom?.maxWidthFactor ?? DEFAULT_CUSTOM_PEN.maxWidthFactor}
                  onChange={(e) =>
                    updateCustomField(openSlot, { maxWidthFactor: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Pressure response</span>
                  <span>{Math.round((openSlot.custom?.pressureResponse ?? DEFAULT_CUSTOM_PEN.pressureResponse) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={openSlot.custom?.pressureResponse ?? DEFAULT_CUSTOM_PEN.pressureResponse}
                  onChange={(e) =>
                    updateCustomField(openSlot, { pressureResponse: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Taper</span>
                  <span>{Math.round((openSlot.custom?.taper ?? DEFAULT_CUSTOM_PEN.taper) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={openSlot.custom?.taper ?? DEFAULT_CUSTOM_PEN.taper}
                  onChange={(e) =>
                    updateCustomField(openSlot, { taper: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="flex justify-between text-[10px] text-[var(--ink-text-muted)]">
                  <span>Smoothing</span>
                  <span>{Math.round((openSlot.custom?.smoothing ?? DEFAULT_CUSTOM_PEN.smoothing) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={openSlot.custom?.smoothing ?? DEFAULT_CUSTOM_PEN.smoothing}
                  onChange={(e) =>
                    updateCustomField(openSlot, { smoothing: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[var(--ink-accent)]"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[10px] text-[var(--ink-text-muted)]">Texture</span>
                <select
                  value={openSlot.custom?.texture ?? 'none'}
                  onChange={(e) =>
                    updateCustomField(openSlot, { texture: e.target.value as CustomPenTexture })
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
      )}
    </div>
  );
};
