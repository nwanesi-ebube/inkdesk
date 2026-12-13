import React, { useEffect, useMemo, useState } from 'react';
import { Check, LayoutTemplate, X } from 'lucide-react';
import { PAPER_COLOUR_OPTIONS, UNITS_PER_MM } from '../../constants/app';
import type { Page, PageTemplateId, PaperConfig } from '../../types/inkdesk';
import { PageThumbnail } from '../notebooks/PageThumbnail';
import {
  getTemplateById,
  PAGE_TEMPLATES,
  type PageTemplateDefinition,
} from './templatesEngine';

interface TemplateGalleryModalProps {
  open: boolean;
  activePage: Page;
  isReadOnly: boolean;
  onClose: () => void;
  onApplyTemplate: (templateId: PageTemplateId, paperPatch: Partial<PaperConfig>) => void;
}

type CategoryFilter = 'All' | 'Paper' | 'Academic' | 'Planning';

export const TemplateGalleryModal: React.FC<TemplateGalleryModalProps> = ({
  open,
  activePage,
  isReadOnly,
  onClose,
  onApplyTemplate,
}) => {
  const currentDef = useMemo(() => getTemplateById(activePage.template), [activePage.template]);

  const [category, setCategory] = useState<CategoryFilter>('All');
  const [selectedId, setSelectedId] = useState<PageTemplateId>(currentDef.id);
  const [paperColour, setPaperColour] = useState<string>(activePage.paper.colour);
  const [lineColour, setLineColour] = useState<string>(activePage.paper.lineColour);
  const [spacingMm, setSpacingMm] = useState<number>(
    Math.round((activePage.paper.spacing / UNITS_PER_MM) * 100) / 100 || 7.1,
  );
  const [lineOpacity, setLineOpacity] = useState<number>(activePage.paper.lineOpacity ?? 0.85);

  useEffect(() => {
    if (!open) return;
    const def = getTemplateById(activePage.template);
    setSelectedId(def.id);
    setPaperColour(activePage.paper.colour);
    setLineColour(activePage.paper.lineColour);
    setSpacingMm(Math.round((activePage.paper.spacing / UNITS_PER_MM) * 10) / 10 || def.defaultSpacingMm);
    setLineOpacity(activePage.paper.lineOpacity ?? 0.85);
  }, [activePage, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  const filteredTemplates =
    category === 'All'
      ? PAGE_TEMPLATES
      : PAGE_TEMPLATES.filter((t) => t.category === category);

  const selectedTemplate = getTemplateById(selectedId);

  const handleSelectTemplateCard = (def: PageTemplateDefinition) => {
    setSelectedId(def.id);
    setSpacingMm(def.defaultSpacingMm);
  };

  const handleApply = () => {
    if (isReadOnly) return;
    onApplyTemplate(selectedTemplate.id, {
      colour: paperColour,
      lineColour,
      pattern: selectedTemplate.defaultPattern,
      spacing: Math.round(spacingMm * UNITS_PER_MM * 100) / 100,
      lineOpacity,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-gallery-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="h-5 w-5 text-[var(--ink-accent)]" />
            <div>
              <h2 id="template-gallery-title" className="text-base font-semibold">
                Page templates
              </h2>
              <p className="text-xs text-[var(--ink-text-muted)]">
                Choose a template and adjust paper tone or spacing. Existing ink and shapes stay intact.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates gallery"
            className="rounded-md p-1.5 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category & Paper Configurator Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-2.5 text-xs">
          <div className="flex items-center gap-1" role="tablist" aria-label="Template categories">
            {(['All', 'Paper', 'Academic', 'Planning'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                onClick={() => setCategory(cat)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  category === cat
                    ? 'bg-[var(--ink-accent)] text-white'
                    : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--ink-text-muted)]">Paper</span>
              {PAPER_COLOUR_OPTIONS.map((opt) => {
                const selected = paperColour.toLowerCase() === opt.colour.toLowerCase();
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPaperColour(opt.colour);
                      setLineColour(opt.lineColour);
                    }}
                    title={opt.label}
                    aria-label={`Paper ${opt.label}`}
                    className={`h-5 w-5 rounded-full border transition-transform ${
                      selected ? 'scale-110 ring-2 ring-[var(--ink-accent)]' : 'border-black/25'
                    }`}
                    style={{
                      backgroundColor: opt.colour === 'transparent' ? '#F8FAFC' : opt.colour,
                    }}
                  >
                    {opt.colour === 'transparent' ? (
                      <span className="block text-[9px] font-bold text-slate-500">∅</span>
                    ) : null}
                  </button>
                );
              })}
              <input
                type="color"
                value={paperColour === 'transparent' ? '#FFFFFF' : paperColour}
                onChange={(e) => setPaperColour(e.target.value)}
                title="Custom paper colour"
                aria-label="Custom paper colour"
                className="h-5 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
              />
            </div>

            <label className="flex items-center gap-1.5">
              <span className="text-[var(--ink-text-muted)]">Spacing</span>
              <input
                type="range"
                min={2}
                max={14}
                step={0.5}
                value={spacingMm}
                onChange={(e) => setSpacingMm(parseFloat(e.target.value))}
                className="w-20 accent-[var(--ink-accent)]"
              />
              <span className="w-11 tabular-nums">{spacingMm} mm</span>
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-[var(--ink-text-muted)]">Contrast</span>
              <input
                type="range"
                min={0.25}
                max={1}
                step={0.05}
                value={lineOpacity}
                onChange={(e) => setLineOpacity(parseFloat(e.target.value))}
                className="w-16 accent-[var(--ink-accent)]"
              />
            </label>
          </div>
        </div>

        {/* Grid of Template Previews */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {filteredTemplates.map((def) => {
              const isSelected = selectedId === def.id;
              const previewPage: Page = {
                ...activePage,
                size: 'A4',
                orientation: 'portrait',
                template: def.id,
                paper: {
                  colour: paperColour,
                  pattern: def.defaultPattern,
                  spacing: Math.round(
                    (isSelected ? spacingMm : def.defaultSpacingMm) * UNITS_PER_MM * 100,
                  ) / 100,
                  lineColour,
                  lineOpacity,
                },
              };

              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => handleSelectTemplateCard(def)}
                  className={`group flex flex-col items-center rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/8 ring-1 ring-[var(--ink-accent)]'
                      : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]/60'
                  }`}
                >
                  <div className="relative">
                    <PageThumbnail page={previewPage} width={104} height={134} />
                    {isSelected && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink-accent)] text-white shadow">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 w-full">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold">{def.name}</span>
                      <span className="shrink-0 text-[10px] text-[var(--ink-text-muted)]">
                        {def.category}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--ink-text-muted)]">
                      {def.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-3">
          <span className="text-xs text-[var(--ink-text-muted)]">
            Selected: <strong className="text-[var(--ink-text)]">{selectedTemplate.name}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3.5 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={handleApply}
              className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
            >
              Apply to “{activePage.title}”
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
