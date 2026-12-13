import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Eraser,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  PlusSquare,
  Search,
  Strikethrough,
  Subscript,
  Superscript,
  Trash2,
  Type,
  Underline,
  X,
} from 'lucide-react';
import type { TextElement } from '../../types/inkdesk';

interface HomeRibbonProps {
  editor: Editor | null;
  activeTextElement: TextElement | null;
  hasSelection: boolean;
  isReadOnly: boolean;
  findQuery: string;
  findMatchCount: number;
  onFindQueryChange: (q: string) => void;
  onReplaceAllOnPage: (findText: string, replaceText: string) => number;
  onReplaceNextOnPage: (findText: string, replaceText: string) => boolean;
  onCreateTextBox: () => void;
  onActivateTextTool: () => void;
  isTextToolActive: boolean;
  onUpdateTextBoxStyle: (
    elementId: string,
    patch: Partial<Pick<TextElement, 'backgroundColour' | 'direction' | 'lineSpacing' | 'paragraphSpacing'>>,
    label: string,
  ) => void;
  onFlushTextEdits: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onCopySelected: () => void;
  onCutSelected: () => void;
  onPasteSelected: () => void;
  onSelectAllPage: () => void;
}

const FONT_FAMILIES = [
  { label: 'Atkinson Hyperlegible', value: '"Atkinson Hyperlegible", sans-serif' },
  { label: 'Sans (Arial)', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Serif (Georgia)', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Mono (Courier)', value: '"Courier New", Courier, monospace' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
];

const FONT_SIZES = ['11px', '13px', '15px', '18px', '20px', '24px', '28px', '36px', '48px'];

const BOX_BACKGROUNDS = [
  { id: 'none', label: 'Transparent', value: 'transparent' },
  { id: 'white', label: 'White', value: '#FFFFFF' },
  { id: 'cream', label: 'Soft Cream', value: '#FEF9C3' },
  { id: 'sky', label: 'Soft Blue', value: '#DBEAFE' },
  { id: 'mint', label: 'Soft Mint', value: '#DCFCE7' },
  { id: 'dark', label: 'Dark Card', value: '#1E293B' },
];

export const HomeRibbon: React.FC<HomeRibbonProps> = ({
  editor,
  activeTextElement,
  hasSelection,
  isReadOnly,
  findQuery,
  findMatchCount,
  onFindQueryChange,
  onReplaceAllOnPage,
  onReplaceNextOnPage,
  onCreateTextBox,
  onActivateTextTool,
  isTextToolActive,
  onUpdateTextBoxStyle,
  onFlushTextEdits,
  onDuplicateSelected,
  onDeleteSelected,
  onCopySelected,
  onCutSelected,
  onPasteSelected,
  onSelectAllPage,
}) => {
  const [findOpen, setFindOpen] = useState(false);
  const [replaceText, setReplaceText] = useState('');
  const [findFeedback, setFindFeedback] = useState<string | null>(null);

  const canFormat = Boolean(editor && !isReadOnly);

  const runCmd = (fn: (ed: Editor) => void) => {
    if (!editor || isReadOnly) return;
    fn(editor);
    window.setTimeout(() => onFlushTextEdits(), 20);
  };

  const currentHeadingValue = editor?.isActive('heading', { level: 1 })
    ? 'h1'
    : editor?.isActive('heading', { level: 2 })
      ? 'h2'
      : editor?.isActive('heading', { level: 3 })
        ? 'h3'
        : 'p';

  const currentFontFamily =
    (editor?.getAttributes('textStyle').fontFamily as string | undefined) ??
    '"Atkinson Hyperlegible", sans-serif';
  const currentFontSize =
    (editor?.getAttributes('textStyle').fontSize as string | undefined) ?? '15px';
  const currentTextColor =
    (editor?.getAttributes('textStyle').color as string | undefined) ?? '#17233F';
  const currentHighlightColor =
    (editor?.getAttributes('highlight').color as string | undefined) ?? '#FFE14D';

  const handleClipboardAction = async (kind: 'cut' | 'copy' | 'paste' | 'selectAll') => {
    if (editor && editor.isEditable) {
      if (kind === 'selectAll') {
        editor.chain().focus().selectAll().run();
        return;
      }
      const { from, to } = editor.state.selection;
      const selectedText = editor.state.doc.textBetween(from, to, '\n');
      if (kind === 'copy') {
        if (selectedText) await navigator.clipboard?.writeText(selectedText).catch(() => {});
        return;
      }
      if (kind === 'cut') {
        if (selectedText) {
          await navigator.clipboard?.writeText(selectedText).catch(() => {});
          editor.chain().focus().deleteSelection().run();
          window.setTimeout(() => onFlushTextEdits(), 20);
        }
        return;
      }
      if (kind === 'paste') {
        try {
          const clip = await navigator.clipboard?.readText();
          if (clip) {
            editor.chain().focus().insertContent(clip).run();
            window.setTimeout(() => onFlushTextEdits(), 20);
          }
        } catch {
          setFindFeedback('Use Ctrl+V inside the text box if browser clipboard permission is blocked.');
        }
        return;
      }
    }

    if (kind === 'copy') onCopySelected();
    else if (kind === 'cut') onCutSelected();
    else if (kind === 'paste') onPasteSelected();
    else if (kind === 'selectAll') onSelectAllPage();
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* Create / Place Text Box */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isReadOnly}
            onClick={onCreateTextBox}
            title="Add a new text box on this page"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-accent)]/40 bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10 disabled:opacity-40 whitespace-nowrap"
          >
            <PlusSquare className="h-3.5 w-3.5" />
            <span>New text box</span>
          </button>
          <button
            type="button"
            disabled={isReadOnly}
            onClick={onActivateTextTool}
            aria-pressed={isTextToolActive}
            title="Click anywhere on the page to start typing"
            style={isTextToolActive ? { backgroundColor: 'var(--ink-highlight)' } : undefined}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
              isTextToolActive
                ? 'border-black/20 text-[#17233F]'
                : 'border-transparent text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            <span>Text tool</span>
          </button>
        </div>

        <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

        {/* Block Style, Font Family & Font Size */}
        <div className="flex flex-wrap items-center gap-1">
          <select
            aria-label="Text block style"
            disabled={!canFormat}
            value={currentHeadingValue}
            onChange={(e) => {
              const v = e.target.value;
              runCmd((ed) => {
                if (v === 'p') ed.chain().focus().setParagraph().run();
                else if (v === 'h1') ed.chain().focus().setHeading({ level: 1 }).run();
                else if (v === 'h2') ed.chain().focus().setHeading({ level: 2 }).run();
                else if (v === 'h3') ed.chain().focus().setHeading({ level: 3 }).run();
              });
            }}
            className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs text-[var(--ink-text)] disabled:opacity-45"
          >
            <option value="p">Paragraph</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
          </select>

          <select
            aria-label="Font family"
            disabled={!canFormat}
            value={currentFontFamily}
            onChange={(e) =>
              runCmd((ed) => ed.chain().focus().setFontFamily(e.target.value).run())
            }
            className="max-w-[140px] rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs text-[var(--ink-text)] disabled:opacity-45"
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f.label} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Font size"
            disabled={!canFormat}
            value={currentFontSize}
            onChange={(e) =>
              runCmd((ed) => ed.chain().focus().setFontSize(e.target.value).run())
            }
            className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs tabular-nums text-[var(--ink-text)] disabled:opacity-45"
          >
            {FONT_SIZES.map((sz) => (
              <option key={sz} value={sz}>
                {sz.replace('px', '')} pt
              </option>
            ))}
          </select>
        </div>

        <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

        {/* Inline Marks */}
        <div className="flex items-center gap-0.5" role="group" aria-label="Text style">
          {[
            {
              label: 'Bold (Ctrl+B)',
              icon: Bold,
              active: Boolean(editor?.isActive('bold')),
              onClick: () => runCmd((ed) => ed.chain().focus().toggleBold().run()),
            },
            {
              label: 'Italic (Ctrl+I)',
              icon: Italic,
              active: Boolean(editor?.isActive('italic')),
              onClick: () => runCmd((ed) => ed.chain().focus().toggleItalic().run()),
            },
            {
              label: 'Underline (Ctrl+U)',
              icon: Underline,
              active: Boolean(editor?.isActive('underline')),
              onClick: () => runCmd((ed) => ed.chain().focus().toggleUnderline().run()),
            },
            {
              label: 'Strikethrough',
              icon: Strikethrough,
              active: Boolean(editor?.isActive('strike')),
              onClick: () => runCmd((ed) => ed.chain().focus().toggleStrike().run()),
            },
            {
              label: 'Superscript',
              icon: Superscript,
              active: Boolean(editor?.isActive('superscript')),
              onClick: () => runCmd((ed) => ed.chain().focus().toggleSuperscript().run()),
            },
            {
              label: 'Subscript',
              icon: Subscript,
              active: Boolean(editor?.isActive('subscript')),
              onClick: () => runCmd((ed) => ed.chain().focus().toggleSubscript().run()),
            },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                disabled={!canFormat}
                onClick={btn.onClick}
                title={btn.label}
                aria-label={btn.label}
                aria-pressed={btn.active}
                className={`flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40 ${
                  btn.active
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                    : 'border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}

          <button
            type="button"
            disabled={!canFormat}
            onClick={() =>
              runCmd((ed) => ed.chain().focus().unsetAllMarks().clearNodes().run())
            }
            title="Clear formatting"
            aria-label="Clear formatting"
            className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)] disabled:opacity-40"
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

        {/* Text Colour, Highlight & Box Background */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="inline-flex items-center gap-1" title="Text colour">
            <span className="text-[var(--ink-text-muted)]">Text</span>
            <input
              type="color"
              disabled={!canFormat}
              value={currentTextColor}
              onChange={(e) =>
                runCmd((ed) => ed.chain().focus().setColor(e.target.value).run())
              }
              aria-label="Text colour"
              className="h-6 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0 disabled:opacity-40"
            />
          </label>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={!canFormat}
              onClick={() =>
                runCmd((ed) =>
                  ed.chain().focus().toggleHighlight({ color: currentHighlightColor }).run(),
                )
              }
              aria-pressed={Boolean(editor?.isActive('highlight'))}
              title="Toggle text highlight"
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-1 disabled:opacity-40 ${
                editor?.isActive('highlight')
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                  : 'border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)]'
              }`}
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>
            <input
              type="color"
              disabled={!canFormat}
              value={currentHighlightColor}
              onChange={(e) =>
                runCmd((ed) =>
                  ed.chain().focus().setHighlight({ color: e.target.value }).run(),
                )
              }
              title="Highlight colour"
              aria-label="Highlight colour"
              className="h-6 w-6 cursor-pointer rounded border border-[var(--ink-border)] bg-transparent p-0 disabled:opacity-40"
            />
          </div>

          <label className="inline-flex items-center gap-1" title="Text box background colour">
            <span className="text-[var(--ink-text-muted)]">Box</span>
            <select
              disabled={isReadOnly || !activeTextElement}
              value={activeTextElement?.backgroundColour ?? 'transparent'}
              onChange={(e) => {
                if (!activeTextElement) return;
                onUpdateTextBoxStyle(
                  activeTextElement.id,
                  { backgroundColour: e.target.value },
                  'Change text box background',
                );
              }}
              aria-label="Text box background"
              className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-1 text-xs text-[var(--ink-text)] disabled:opacity-45"
            >
              {BOX_BACKGROUNDS.map((bg) => (
                <option key={bg.id} value={bg.value}>
                  {bg.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

        {/* Alignment, Lists, Indent, Spacing & Direction */}
        <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label="Alignment and lists">
          {[
            { align: 'left', icon: AlignLeft, label: 'Align left' },
            { align: 'center', icon: AlignCenter, label: 'Align centre' },
            { align: 'right', icon: AlignRight, label: 'Align right' },
            { align: 'justify', icon: AlignJustify, label: 'Justify' },
          ].map((a) => {
            const Icon = a.icon;
            const active = Boolean(editor?.isActive({ textAlign: a.align }));
            return (
              <button
                key={a.align}
                type="button"
                disabled={!canFormat}
                onClick={() =>
                  runCmd((ed) => ed.chain().focus().setTextAlign(a.align).run())
                }
                title={a.label}
                aria-label={a.label}
                aria-pressed={active}
                className={`flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40 ${
                  active
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                    : 'border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}

          <button
            type="button"
            disabled={!canFormat}
            onClick={() => runCmd((ed) => ed.chain().focus().toggleBulletList().run())}
            title="Bulleted list"
            aria-label="Bulleted list"
            aria-pressed={Boolean(editor?.isActive('bulletList'))}
            className={`flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40 ${
              editor?.isActive('bulletList')
                ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                : 'border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canFormat}
            onClick={() => runCmd((ed) => ed.chain().focus().toggleOrderedList().run())}
            title="Numbered list"
            aria-label="Numbered list"
            aria-pressed={Boolean(editor?.isActive('orderedList'))}
            className={`flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40 ${
              editor?.isActive('orderedList')
                ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                : 'border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)]'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!canFormat}
            onClick={() => runCmd((ed) => ed.chain().focus().outdentBlock().run())}
            title="Outdent"
            aria-label="Outdent"
            className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)] disabled:opacity-40"
          >
            <IndentDecrease className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canFormat}
            onClick={() => runCmd((ed) => ed.chain().focus().indentBlock().run())}
            title="Indent"
            aria-label="Indent"
            className="flex h-7 w-7 items-center justify-center rounded border border-transparent text-[var(--ink-text)] hover:bg-[var(--ink-surface)] disabled:opacity-40"
          >
            <IndentIncrease className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Line spacing, Paragraph spacing, LTR / RTL */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            aria-label="Line spacing"
            title="Line spacing"
            disabled={isReadOnly || !activeTextElement}
            value={String(activeTextElement?.lineSpacing ?? 1.4)}
            onChange={(e) => {
              if (!activeTextElement) return;
              onUpdateTextBoxStyle(
                activeTextElement.id,
                { lineSpacing: parseFloat(e.target.value) },
                'Change line spacing',
              );
            }}
            className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-1 text-xs text-[var(--ink-text)] disabled:opacity-45"
          >
            <option value="1">Line 1.0</option>
            <option value="1.15">Line 1.15</option>
            <option value="1.4">Line 1.4</option>
            <option value="1.75">Line 1.75</option>
            <option value="2">Line 2.0</option>
          </select>

          <select
            aria-label="Paragraph spacing"
            title="Paragraph spacing"
            disabled={isReadOnly || !activeTextElement}
            value={String(activeTextElement?.paragraphSpacing ?? 6)}
            onChange={(e) => {
              if (!activeTextElement) return;
              onUpdateTextBoxStyle(
                activeTextElement.id,
                { paragraphSpacing: parseInt(e.target.value, 10) },
                'Change paragraph spacing',
              );
            }}
            className="rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-1.5 py-1 text-xs text-[var(--ink-text)] disabled:opacity-45"
          >
            <option value="2">Para 2px</option>
            <option value="6">Para 6px</option>
            <option value="12">Para 12px</option>
            <option value="20">Para 20px</option>
          </select>

          <div className="inline-flex overflow-hidden rounded-md border border-[var(--ink-border)]">
            <button
              type="button"
              disabled={isReadOnly || !activeTextElement}
              onClick={() =>
                activeTextElement &&
                onUpdateTextBoxStyle(activeTextElement.id, { direction: 'ltr' }, 'Set LTR direction')
              }
              aria-pressed={(activeTextElement?.direction ?? 'ltr') === 'ltr'}
              title="Left-to-right text direction"
              className={`px-1.5 py-1 text-[11px] font-medium disabled:opacity-45 ${
                (activeTextElement?.direction ?? 'ltr') === 'ltr'
                  ? 'bg-[var(--ink-accent)] text-white'
                  : 'bg-[var(--ink-surface)] text-[var(--ink-text)]'
              }`}
            >
              LTR
            </button>
            <button
              type="button"
              disabled={isReadOnly || !activeTextElement}
              onClick={() =>
                activeTextElement &&
                onUpdateTextBoxStyle(activeTextElement.id, { direction: 'rtl' }, 'Set RTL direction')
              }
              aria-pressed={activeTextElement?.direction === 'rtl'}
              title="Right-to-left text direction"
              className={`px-1.5 py-1 text-[11px] font-medium disabled:opacity-45 ${
                activeTextElement?.direction === 'rtl'
                  ? 'bg-[var(--ink-accent)] text-white'
                  : 'bg-[var(--ink-surface)] text-[var(--ink-text)]'
              }`}
            >
              RTL
            </button>
          </div>
        </div>

        <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

        {/* Clipboard, Select All, Duplicate, Delete & Find/Replace */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => void handleClipboardAction('cut')}
            title="Cut (Ctrl+X)"
            className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs hover:border-[var(--ink-accent)] disabled:opacity-40"
          >
            Cut
          </button>
          <button
            type="button"
            onClick={() => void handleClipboardAction('copy')}
            title="Copy (Ctrl+C)"
            className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs hover:border-[var(--ink-accent)]"
          >
            <ClipboardCopy className="h-3 w-3" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => void handleClipboardAction('paste')}
            title="Paste (Ctrl+V)"
            className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs hover:border-[var(--ink-accent)] disabled:opacity-40"
          >
            <ClipboardPaste className="h-3 w-3" />
            <span>Paste</span>
          </button>
          <button
            type="button"
            onClick={() => void handleClipboardAction('selectAll')}
            title="Select all"
            className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs hover:border-[var(--ink-accent)]"
          >
            Select all
          </button>
          {hasSelection && !isReadOnly && (
            <>
              <button
                type="button"
                onClick={onDuplicateSelected}
                title="Duplicate selected item(s)"
                className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs hover:border-[var(--ink-accent)]"
              >
                <Copy className="h-3 w-3" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                title="Delete selected item(s)"
                className="inline-flex items-center gap-1 rounded border border-[var(--ink-danger)]/40 bg-[var(--ink-surface)] px-2 py-1 text-xs text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setFindOpen((o) => !o)}
            aria-expanded={findOpen}
            title="Find and replace text on this page"
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium ${
              findOpen
                ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)] text-white'
                : 'border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
            }`}
          >
            <Search className="h-3 w-3" />
            <span>Find & replace</span>
          </button>
        </div>
      </div>

      {/* Find & Replace Bar */}
      {findOpen && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 text-xs">
          <Search className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
          <input
            type="text"
            value={findQuery}
            onChange={(e) => {
              setFindFeedback(null);
              onFindQueryChange(e.target.value);
            }}
            placeholder="Find on this page…"
            aria-label="Find on this page"
            className="w-44 rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
          />
          <span className="tabular-nums text-[var(--ink-text-muted)]">
            {findQuery.trim() ? `${findMatchCount} box${findMatchCount === 1 ? '' : 'es'}` : ''}
          </span>
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with…"
            aria-label="Replace with"
            className="w-40 rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
          />
          <button
            type="button"
            disabled={isReadOnly || !findQuery.trim()}
            onClick={() => {
              const ok = onReplaceNextOnPage(findQuery, replaceText);
              setFindFeedback(ok ? 'Replaced one match.' : 'No matching text found.');
            }}
            className="rounded border border-[var(--ink-border)] px-2 py-1 font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
          >
            Replace
          </button>
          <button
            type="button"
            disabled={isReadOnly || !findQuery.trim()}
            onClick={() => {
              const count = onReplaceAllOnPage(findQuery, replaceText);
              setFindFeedback(
                count > 0 ? `Replaced in ${count} box${count === 1 ? '' : 'es'}.` : 'No matches found.',
              );
            }}
            className="rounded bg-[var(--ink-accent)] px-2 py-1 font-medium text-white hover:opacity-90 disabled:opacity-40"
          >
            Replace all
          </button>
          {findFeedback && <span className="text-[var(--ink-text-muted)]">{findFeedback}</span>}
          <button
            type="button"
            onClick={() => {
              setFindOpen(false);
              onFindQueryChange('');
              setFindFeedback(null);
            }}
            aria-label="Close find and replace"
            className="ml-auto rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
