import React, { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { MathfieldElement } from 'mathlive';
import { Sigma, X } from 'lucide-react';

// Configure MathLive to load bundled local fonts and sounds (no CDN requests)
const mathliveBase = import.meta.env.BASE_URL || './';
const mathlivePrefix = mathliveBase.endsWith('/') ? mathliveBase : `${mathliveBase}/`;
MathfieldElement.fontsDirectory = `${mathlivePrefix}mathlive/fonts`;
MathfieldElement.soundsDirectory = `${mathlivePrefix}mathlive/sounds`;

interface EquationModalProps {
  open: boolean;
  initialLatex?: string;
  initialColour?: string;
  initialFontSize?: number;
  isEditingExisting: boolean;
  onSave: (latex: string, colour: string, fontSize: number) => void;
  onClose: () => void;
}

interface MathSnippet {
  label: string;
  title: string;
  latex: string;
}

const MATH_TOOLBAR_TABS: { id: string; label: string; items: MathSnippet[] }[] = [
  {
    id: 'structures',
    label: 'Powers & Roots',
    items: [
      { label: 'a/b', title: 'Fraction', latex: '\\frac{#0}{#?}' },
      { label: '√x', title: 'Square root', latex: '\\sqrt{#0}' },
      { label: '∛x', title: 'Cube root', latex: '\\sqrt[3]{#0}' },
      { label: 'ⁿ√x', title: 'Nth root', latex: '\\sqrt[#?]{#0}' },
      { label: 'xⁿ', title: 'Power / Superscript', latex: '#0^{#?}' },
      { label: 'xₙ', title: 'Index / Subscript', latex: '#0_{#?}' },
      { label: 'xₙᵐ', title: 'Subscript & Superscript', latex: '#0_{#?}^{#?}' },
      { label: 'eˣ', title: 'Exponential', latex: 'e^{#0}' },
      { label: 'logₙ', title: 'Logarithm', latex: '\\log_{#?}(#0)' },
    ],
  },
  {
    id: 'calculus',
    label: 'Calculus & Sums',
    items: [
      { label: '∑', title: 'Summation', latex: '\\sum_{i=1}^{n}{#0}' },
      { label: '∏', title: 'Product', latex: '\\prod_{i=1}^{n}{#0}' },
      { label: '∫', title: 'Definite integral', latex: '\\int_{a}^{b}{#0}\\,dx' },
      { label: '∫dx', title: 'Indefinite integral', latex: '\\int{#0}\\,dx' },
      { label: '∬', title: 'Double integral', latex: '\\iint_{D}{#0}\\,dA' },
      { label: 'lim', title: 'Limit', latex: '\\lim_{x \\to \\infty}{#0}' },
      { label: 'd/dx', title: 'Derivative', latex: '\\frac{d}{dx}\\left(#0\\right)' },
      { label: '∂/∂x', title: 'Partial derivative', latex: '\\frac{\\partial #0}{\\partial x}' },
      { label: '→v', title: 'Vector', latex: '\\vec{#0}' },
    ],
  },
  {
    id: 'matrices',
    label: 'Matrices & Brackets',
    items: [
      {
        label: '[2×2]',
        title: '2 × 2 Matrix',
        latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',
      },
      {
        label: '[3×3]',
        title: '3 × 3 Matrix',
        latex: '\\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}',
      },
      {
        label: '[2×1]',
        title: 'Column vector',
        latex: '\\begin{pmatrix} x \\\\ y \\end{pmatrix}',
      },
      {
        label: '{cases',
        title: 'Piecewise function',
        latex: '\\begin{cases} x, & x \\ge 0 \\\\ -x, & x < 0 \\end{cases}',
      },
      { label: '( )', title: 'Parentheses', latex: '\\left(#0\\right)' },
      { label: '[ ]', title: 'Square brackets', latex: '\\left[#0\\right]' },
      { label: '{ }', title: 'Curly braces', latex: '\\left\\{#0\\right\\}' },
      { label: '|x|', title: 'Absolute value', latex: '\\left|#0\\right|' },
    ],
  },
  {
    id: 'greek',
    label: 'Greek',
    items: [
      { label: 'α', title: 'Alpha', latex: '\\alpha' },
      { label: 'β', title: 'Beta', latex: '\\beta' },
      { label: 'γ', title: 'Gamma', latex: '\\gamma' },
      { label: 'δ', title: 'Delta', latex: '\\delta' },
      { label: 'ε', title: 'Epsilon', latex: '\\epsilon' },
      { label: 'θ', title: 'Theta', latex: '\\theta' },
      { label: 'λ', title: 'Lambda', latex: '\\lambda' },
      { label: 'μ', title: 'Mu', latex: '\\mu' },
      { label: 'π', title: 'Pi', latex: '\\pi' },
      { label: 'ρ', title: 'Rho', latex: '\\rho' },
      { label: 'σ', title: 'Sigma', latex: '\\sigma' },
      { label: 'φ', title: 'Phi', latex: '\\phi' },
      { label: 'ω', title: 'Omega', latex: '\\omega' },
      { label: 'Δ', title: 'Capital Delta', latex: '\\Delta' },
      { label: 'Σ', title: 'Capital Sigma', latex: '\\Sigma' },
      { label: 'Ω', title: 'Capital Omega', latex: '\\Omega' },
    ],
  },
  {
    id: 'relations',
    label: 'Geometry & Ops',
    items: [
      { label: '±', title: 'Plus-minus', latex: '\\pm' },
      { label: '×', title: 'Multiply', latex: '\\times' },
      { label: '÷', title: 'Divide', latex: '\\div' },
      { label: '·', title: 'Dot product', latex: '\\cdot' },
      { label: '≠', title: 'Not equal', latex: '\\neq' },
      { label: '≈', title: 'Approximately equal', latex: '\\approx' },
      { label: '≤', title: 'Less than or equal', latex: '\\leq' },
      { label: '≥', title: 'Greater than or equal', latex: '\\geq' },
      { label: '∞', title: 'Infinity', latex: '\\infty' },
      { label: '°', title: 'Degree', latex: '^\\circ' },
      { label: '∠', title: 'Angle', latex: '\\angle' },
      { label: '△', title: 'Triangle', latex: '\\triangle' },
      { label: '⊥', title: 'Perpendicular', latex: '\\perp' },
      { label: '∥', title: 'Parallel', latex: '\\parallel' },
      { label: '≅', title: 'Congruent', latex: '\\cong' },
      { label: '⇒', title: 'Implies', latex: '\\Rightarrow' },
      { label: '⇔', title: 'If and only if', latex: '\\Leftrightarrow' },
      { label: '∈', title: 'Element of', latex: '\\in' },
    ],
  },
];

export const EquationModal: React.FC<EquationModalProps> = ({
  open,
  initialLatex = '',
  initialColour = '#17233F',
  initialFontSize = 22,
  isEditingExisting,
  onSave,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState(MATH_TOOLBAR_TABS[0].id);
  const [latex, setLatex] = useState(initialLatex);
  const [colour, setColour] = useState(initialColour);
  const [fontSize, setFontSize] = useState(initialFontSize);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const mathfieldRef = useRef<MathfieldElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setLatex(initialLatex);
    setColour(initialColour);
    setFontSize(initialFontSize);
  }, [open, initialLatex, initialColour, initialFontSize]);

  // Mount live MathLive <math-field> element inside host container
  useEffect(() => {
    if (!open || !hostRef.current) return;
    const host = hostRef.current;
    host.innerHTML = '';

    const mf = new MathfieldElement();
    mf.value = initialLatex;
    mf.mathVirtualKeyboardPolicy = 'manual';
    mf.style.width = '100%';
    mf.style.minHeight = '72px';
    mf.style.padding = '12px 14px';
    mf.style.fontSize = '24px';
    mf.style.borderRadius = '8px';
    mf.style.border = '1px solid var(--ink-border)';
    mf.style.background = '#FFFFFF';
    mf.style.color = '#17233F';

    const onInput = () => {
      setLatex(mf.value);
    };
    mf.addEventListener('input', onInput);

    host.appendChild(mf);
    mathfieldRef.current = mf;

    window.setTimeout(() => {
      mf.focus();
    }, 30);

    return () => {
      mf.removeEventListener('input', onInput);
      host.innerHTML = '';
      mathfieldRef.current = null;
    };
  }, [open, initialLatex]);

  // Render live KaTeX preview underneath
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    try {
      katex.render(latex.trim() || '\\text{Preview appears here}', el, {
        throwOnError: false,
        displayMode: true,
        strict: 'ignore',
      });
    } catch {
      el.textContent = latex;
    }
  }, [latex, open]);

  if (!open) return null;

  const insertSnippet = (snippetLatex: string) => {
    const mf = mathfieldRef.current;
    if (!mf) return;
    mf.focus();
    mf.insert(snippetLatex, { selectionMode: 'placeholder' });
    setLatex(mf.value);
  };

  const handleLatexSourceChange = (val: string) => {
    setLatex(val);
    if (mathfieldRef.current && mathfieldRef.current.value !== val) {
      mathfieldRef.current.value = val;
    }
  };

  const currentTab =
    MATH_TOOLBAR_TABS.find((t) => t.id === activeTab) ?? MATH_TOOLBAR_TABS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditingExisting ? 'Edit mathematical equation' : 'Insert mathematical equation'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sigma className="h-5 w-5 text-[var(--ink-accent)]" />
            <h2 className="text-base font-semibold">
              {isEditingExisting ? 'Edit equation' : 'Insert equation'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equation editor"
            className="rounded-lg p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Visual Mathematical Toolbar */}
          <div>
            <div className="mb-2 flex flex-wrap gap-1 border-b border-[var(--ink-border)] pb-2">
              {MATH_TOOLBAR_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    activeTab === tab.id
                      ? 'bg-[var(--ink-accent)] text-white'
                      : 'bg-[var(--ink-surface-muted)] text-[var(--ink-text-muted)] hover:text-[var(--ink-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {currentTab.items.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  title={item.title}
                  onClick={() => insertSnippet(item.latex)}
                  className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2.5 py-1.5 text-xs font-semibold hover:border-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* MathLive Interactive Field */}
          <div>
            <span className="mb-1 block text-xs font-medium text-[var(--ink-text-muted)]">
              Visual equation editor (type or click symbols above)
            </span>
            <div ref={hostRef} />
          </div>

          {/* LaTeX source & KaTeX preview */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[var(--ink-text-muted)]">
                LaTeX expression
              </span>
              <textarea
                rows={3}
                value={latex}
                onChange={(e) => handleLatexSourceChange(e.target.value)}
                placeholder="e.g. \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"
                className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-2 font-mono text-xs focus:border-[var(--ink-accent)] focus:outline-none"
              />
            </label>

            <div className="flex flex-col text-xs">
              <span className="mb-1 font-medium text-[var(--ink-text-muted)]">
                KaTeX canvas preview
              </span>
              <div
                ref={previewRef}
                style={{ color: colour }}
                className="flex min-h-[74px] flex-1 items-center justify-center overflow-x-auto rounded-lg border border-[var(--ink-border)] bg-white p-2 text-lg"
              />
            </div>
          </div>

          {/* Colour & Size */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2">
              <span className="text-[var(--ink-text-muted)]">Equation colour</span>
              <input
                type="color"
                value={colour}
                onChange={(e) => setColour(e.target.value)}
                className="h-7 w-7 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[var(--ink-text-muted)]">Display size</span>
              <input
                type="range"
                min={14}
                max={44}
                step={2}
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                className="w-28 accent-[var(--ink-accent)]"
              />
              <span className="tabular-nums text-[var(--ink-text-muted)]">{fontSize} px</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--ink-border)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--ink-border)] px-4 py-1.5 text-sm font-medium hover:bg-[var(--ink-surface-muted)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!latex.trim()}
            onClick={() => onSave(latex.trim(), colour, fontSize)}
            className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-45"
          >
            {isEditingExisting ? 'Update equation' : 'Insert onto page'}
          </button>
        </div>
      </div>
    </div>
  );
};
