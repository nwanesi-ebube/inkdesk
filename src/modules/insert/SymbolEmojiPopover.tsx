import React, { useState } from 'react';
import { X } from 'lucide-react';

interface SymbolEmojiPopoverProps {
  onInsertCharacter: (char: string) => void;
  onClose: () => void;
}

const CATEGORIES: { id: string; label: string; items: string[] }[] = [
  {
    id: 'maths',
    label: 'Maths & Greek',
    items: [
      '±', '×', '÷', '≠', '≈', '≡', '≤', '≥', '∞', '√', '∛', '∑', '∏', '∫', '∂', '∇',
      'Δ', 'π', 'θ', 'α', 'β', 'γ', 'δ', 'ε', 'λ', 'μ', 'σ', 'φ', 'ψ', 'ω', 'Ω',
      '∈', '∉', '⊂', '⊆', '∪', '∩', '∅', '∀', '∃', '°', '′', '″', '∠', '⊥', '∥', '△',
    ],
  },
  {
    id: 'arrows',
    label: 'Arrows & Marks',
    items: [
      '←', '→', '↑', '↓', '↔', '↕', '↗', '↘', '⇒', '⇐', '⇔', '↦',
      '✓', '✔', '✗', '✘', '★', '☆', '•', '◦', '▪', '▫', '■', '□', '●', '○', '▲', '▼',
    ],
  },
  {
    id: 'special',
    label: 'Punctuation & Currency',
    items: [
      '£', '€', '$', '¥', '¢', '©', '®', '™', '§', '¶', '†', '‡', '…', '–', '—',
      '«', '»', '‹', '›', '¿', '¡', '‰', '№', '½', '⅓', '⅔', '¼', '¾', '¹', '²', '³',
    ],
  },
  {
    id: 'emoji',
    label: 'Emoji',
    items: [
      '😀', '😊', '🤔', '👏', '👍', '👎', '🎉', '💡', '📌', '📍', '✅', '❌', '⚠️', '⭐',
      '🔥', '📚', '✏️', '📝', '📐', '📏', '🧮', '🔬', '🧪', '🧬', '🌍', '⏰', '📅', '💬',
    ],
  },
];

export const SymbolEmojiPopover: React.FC<SymbolEmojiPopoverProps> = ({
  onInsertCharacter,
  onClose,
}) => {
  const [tab, setTab] = useState(CATEGORIES[0].id);
  const current = CATEGORIES.find((c) => c.id === tab) ?? CATEGORIES[0];

  return (
    <div
      role="dialog"
      aria-label="Special characters, symbols, and emoji"
      className="absolute top-full left-0 z-50 mt-2 w-80 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs text-[var(--ink-text)] shadow-xl"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold">Symbols & Emoji</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close symbol picker"
          className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mb-2 flex flex-wrap gap-1 border-b border-[var(--ink-border)] pb-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setTab(cat.id)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium ${
              tab === cat.id
                ? 'bg-[var(--ink-accent)] text-white'
                : 'bg-[var(--ink-surface-muted)] text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-8 gap-1">
        {current.items.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onInsertCharacter(item)}
            title={`Insert ${item}`}
            className="flex h-8 w-8 items-center justify-center rounded border border-transparent text-base hover:border-[var(--ink-accent)] hover:bg-[var(--ink-surface-muted)]"
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
};
