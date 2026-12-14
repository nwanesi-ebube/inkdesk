import React, { useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bookmark,
  Calendar,
  Clock,
  Columns,
  FileUp,
  Film,
  ImagePlus,
  Link2,
  Mic,
  Plus,
  Rows,
  Scissors,
  Sigma,
  Smile,
  Table2,
  Trash2,
  Type,
  Video,
  X,
} from 'lucide-react';
import type { BookmarkElement } from '../../types/inkdesk';
import { normalizeSafeLinkUrl } from '../text/tiptapExtensions';
import { SymbolEmojiPopover } from './SymbolEmojiPopover';

interface InsertRibbonProps {
  editor: Editor | null;
  isReadOnly: boolean;
  bookmarks: BookmarkElement[];
  onCreateTextBox: (initialText?: string) => void;
  onInsertTable: (rows: number, cols: number) => void;
  onInsertLink: (href: string, label: string) => void;
  onAddBookmark: (label: string) => void;
  onJumpToBookmark: (bookmark: BookmarkElement) => void;
  onDeleteBookmark: (bookmark: BookmarkElement) => void;
  onInsertPageBreak: () => void;
  onInsertTextAtCursor: (text: string) => void;
  onOpenEquationModal: () => void;
  onFlushTextEdits: () => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onOpenRecorder: (mode: 'audio' | 'video') => void;
}

export const InsertRibbon: React.FC<InsertRibbonProps> = ({
  editor,
  isReadOnly,
  bookmarks,
  onCreateTextBox,
  onInsertTable,
  onInsertLink,
  onAddBookmark,
  onJumpToBookmark,
  onDeleteBookmark,
  onInsertPageBreak,
  onInsertTextAtCursor,
  onOpenEquationModal,
  onFlushTextEdits,
  onUploadFiles,
  onOpenRecorder,
}) => {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const [bookmarkMenuOpen, setBookmarkMenuOpen] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState('');

  const [symbolOpen, setSymbolOpen] = useState(false);

  const insideTable = Boolean(editor?.isActive('table'));

  const runTableCmd = (fn: (ed: Editor) => void) => {
    if (!editor || isReadOnly) return;
    fn(editor);
    window.setTimeout(() => onFlushTextEdits(), 20);
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = normalizeSafeLinkUrl(linkUrl);
    if (!safeUrl) {
      setLinkError('Enter a valid http://, https://, or mailto: link.');
      return;
    }
    const label = linkLabel.trim() || safeUrl;
    onInsertLink(safeUrl, label);
    setLinkError(null);
    setLinkLabel('');
    setLinkUrl('https://');
    setLinkOpen(false);
  };

  const insertFormattedDate = () => {
    const str = new Date().toLocaleDateString(undefined, {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    onInsertTextAtCursor(str);
  };

  const insertFormattedTime = () => {
    const str = new Date().toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
    onInsertTextAtCursor(str);
  };

  return (
    <div className="relative flex w-full flex-wrap items-center gap-2">
      {/* Text Box & Maths Equation */}
      <button
        type="button"
        disabled={isReadOnly}
        onClick={() => onCreateTextBox()}
        title="Insert a text box"
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <Type className="h-3.5 w-3.5" />
        <span>Text box</span>
      </button>

      <button
        type="button"
        disabled={isReadOnly}
        onClick={onOpenEquationModal}
        title="Insert mathematical equation (MathLive + KaTeX)"
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-accent)]/45 bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10 disabled:opacity-40 whitespace-nowrap"
      >
        <Sigma className="h-3.5 w-3.5" />
        <span>Equation</span>
      </button>

      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

      {/* Hidden file inputs for Image, Audio/Video, and Documents/Files */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={mediaInputRef}
        type="file"
        accept="audio/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Media & Document Insertion */}
      <button
        type="button"
        disabled={isReadOnly}
        onClick={() => imageInputRef.current?.click()}
        title="Insert PNG, JPG, WEBP, or animated GIF (or drag & drop / paste)"
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <ImagePlus className="h-3.5 w-3.5" />
        <span>Image</span>
      </button>

      <button
        type="button"
        disabled={isReadOnly}
        onClick={() => mediaInputRef.current?.click()}
        title="Insert audio or video file"
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <Film className="h-3.5 w-3.5" />
        <span>Audio / Video</span>
      </button>

      <button
        type="button"
        disabled={isReadOnly}
        onClick={() => onOpenRecorder('audio')}
        title="Record microphone audio onto the page"
        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <Mic className="h-3.5 w-3.5 text-rose-600" />
        <span>Record audio</span>
      </button>

      <button
        type="button"
        disabled={isReadOnly}
        onClick={() => onOpenRecorder('video')}
        title="Record webcam video onto the page"
        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <Video className="h-3.5 w-3.5 text-rose-600" />
        <span>Record video</span>
      </button>

      <button
        type="button"
        disabled={isReadOnly}
        onClick={() => docInputRef.current?.click()}
        title="Insert PDF (printout or file), Word (.docx), Excel (.xlsx), PowerPoint, or any file"
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-accent)]/45 bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10 disabled:opacity-40 whitespace-nowrap"
      >
        <FileUp className="h-3.5 w-3.5" />
        <span>Document / File</span>
      </button>

      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

      {/* Table Menu */}
      <div className="relative">
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => {
            setTableMenuOpen((o) => !o);
            setLinkOpen(false);
            setBookmarkMenuOpen(false);
            setSymbolOpen(false);
          }}
          aria-expanded={tableMenuOpen}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium disabled:opacity-40 whitespace-nowrap ${
            tableMenuOpen || insideTable
              ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
              : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]'
          }`}
        >
          <Table2 className="h-3.5 w-3.5" />
          <span>Table</span>
        </button>

        {tableMenuOpen && (
          <div className="absolute top-full left-0 z-50 mt-2 w-60 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">Insert table</span>
              <button
                type="button"
                onClick={() => setTableMenuOpen(false)}
                aria-label="Close table menu"
                className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                [2, 2],
                [3, 3],
                [4, 3],
                [4, 4],
                [5, 4],
                [6, 5],
              ].map(([r, c]) => (
                <button
                  key={`${r}x${c}`}
                  type="button"
                  onClick={() => {
                    onInsertTable(r, c);
                    setTableMenuOpen(false);
                  }}
                  className="rounded border border-[var(--ink-border)] px-2 py-1.5 font-medium hover:border-[var(--ink-accent)] hover:bg-[var(--ink-surface-muted)]"
                >
                  {r} × {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Contextual row/column controls when cursor is inside a table */}
      {insideTable && !isReadOnly && (
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--ink-accent)]/35 bg-[var(--ink-surface)] px-1.5 py-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => runTableCmd((ed) => ed.chain().focus().addRowBefore().run())}
            title="Add row above"
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-[var(--ink-surface-muted)]"
          >
            <Rows className="h-3 w-3" />
            <span>+Row ↑</span>
          </button>
          <button
            type="button"
            onClick={() => runTableCmd((ed) => ed.chain().focus().addRowAfter().run())}
            title="Add row below"
            className="rounded px-1.5 py-0.5 hover:bg-[var(--ink-surface-muted)]"
          >
            +Row ↓
          </button>
          <button
            type="button"
            onClick={() => runTableCmd((ed) => ed.chain().focus().deleteRow().run())}
            title="Remove current row"
            className="rounded px-1.5 py-0.5 text-[var(--ink-danger)] hover:bg-red-500/10"
          >
            -Row
          </button>
          <span className="h-3.5 w-px bg-[var(--ink-border)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => runTableCmd((ed) => ed.chain().focus().addColumnBefore().run())}
            title="Add column left"
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-[var(--ink-surface-muted)]"
          >
            <Columns className="h-3 w-3" />
            <span>+Col ←</span>
          </button>
          <button
            type="button"
            onClick={() => runTableCmd((ed) => ed.chain().focus().addColumnAfter().run())}
            title="Add column right"
            className="rounded px-1.5 py-0.5 hover:bg-[var(--ink-surface-muted)]"
          >
            +Col →
          </button>
          <button
            type="button"
            onClick={() => runTableCmd((ed) => ed.chain().focus().deleteColumn().run())}
            title="Remove current column"
            className="rounded px-1.5 py-0.5 text-[var(--ink-danger)] hover:bg-red-500/10"
          >
            -Col
          </button>
          <button
            type="button"
            onClick={() => runTableCmd((ed) => ed.chain().focus().deleteTable().run())}
            title="Delete entire table"
            aria-label="Delete entire table"
            className="rounded p-1 text-[var(--ink-danger)] hover:bg-red-500/10"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Hyperlink */}
      <div className="relative">
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => {
            setLinkOpen((o) => !o);
            setTableMenuOpen(false);
            setBookmarkMenuOpen(false);
            setSymbolOpen(false);
            setLinkError(null);
          }}
          aria-expanded={linkOpen}
          title="Insert hyperlink (http, https, or mailto)"
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>Link</span>
        </button>

        {linkOpen && (
          <form
            onSubmit={handleLinkSubmit}
            className="absolute top-full left-0 z-50 mt-2 w-72 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">Insert hyperlink</span>
              <button
                type="button"
                onClick={() => setLinkOpen(false)}
                aria-label="Close link dialog"
                className="rounded p-0.5 text-[var(--ink-text-muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <label className="mb-2 block">
              <span className="mb-1 block text-[11px] text-[var(--ink-text-muted)]">
                URL (http, https, or mailto)
              </span>
              <input
                type="text"
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  setLinkError(null);
                }}
                placeholder="https://example.com or mailto:name@school.org"
                className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
              />
            </label>
            <label className="mb-2 block">
              <span className="mb-1 block text-[11px] text-[var(--ink-text-muted)]">
                Display text (optional)
              </span>
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Open resource"
                className="w-full rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
              />
            </label>
            {linkError && <p className="mb-2 text-[11px] text-[var(--ink-danger)]">{linkError}</p>}
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setLinkOpen(false)}
                className="rounded border border-[var(--ink-border)] px-2.5 py-1"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded bg-[var(--ink-accent)] px-2.5 py-1 font-medium text-white"
              >
                Insert link
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Bookmarks & Jump List */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setBookmarkMenuOpen((o) => !o);
            setTableMenuOpen(false);
            setLinkOpen(false);
            setSymbolOpen(false);
          }}
          aria-expanded={bookmarkMenuOpen}
          title="Add or jump to bookmarks on this page"
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ink-accent)] whitespace-nowrap"
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Bookmarks ({bookmarks.length})</span>
        </button>

        {bookmarkMenuOpen && (
          <div className="absolute top-full left-0 z-50 mt-2 w-72 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-3 text-xs shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">Page bookmarks</span>
              <button
                type="button"
                onClick={() => setBookmarkMenuOpen(false)}
                aria-label="Close bookmarks menu"
                className="rounded p-0.5 text-[var(--ink-text-muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {!isReadOnly && (
              <div className="mb-2.5 flex gap-1">
                <input
                  type="text"
                  value={bookmarkLabel}
                  onChange={(e) => setBookmarkLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onAddBookmark(bookmarkLabel.trim() || `Bookmark ${bookmarks.length + 1}`);
                      setBookmarkLabel('');
                    }
                  }}
                  placeholder={`Bookmark ${bookmarks.length + 1}`}
                  className="min-w-0 flex-1 rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 text-xs focus:border-[var(--ink-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    onAddBookmark(bookmarkLabel.trim() || `Bookmark ${bookmarks.length + 1}`);
                    setBookmarkLabel('');
                  }}
                  className="inline-flex items-center gap-1 rounded bg-[var(--ink-accent)] px-2 py-1 font-medium text-white"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add</span>
                </button>
              </div>
            )}

            {bookmarks.length === 0 ? (
              <p className="py-2 text-center text-[var(--ink-text-muted)]">
                No bookmarks on this page yet.
              </p>
            ) : (
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-1 rounded border border-transparent px-1.5 py-1 hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface-muted)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToBookmark(bm);
                        setBookmarkMenuOpen(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-medium hover:text-[var(--ink-accent)]"
                    >
                      <Bookmark className="h-3 w-3 shrink-0 fill-current" style={{ color: bm.colour }} />
                      <span className="truncate">{bm.label}</span>
                    </button>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm)}
                        aria-label={`Remove ${bm.label}`}
                        className="rounded p-1 text-[var(--ink-text-muted)] hover:text-[var(--ink-danger)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Page break */}
      <button
        type="button"
        disabled={isReadOnly}
        onClick={onInsertPageBreak}
        title="Insert an export page break divider"
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <Scissors className="h-3.5 w-3.5" />
        <span>Page break</span>
      </button>

      <div className="h-5 w-px bg-[var(--ink-border)]" aria-hidden="true" />

      {/* Date & Time */}
      <button
        type="button"
        disabled={isReadOnly}
        onClick={insertFormattedDate}
        title="Insert today's date"
        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <Calendar className="h-3.5 w-3.5" />
        <span>Date</span>
      </button>
      <button
        type="button"
        disabled={isReadOnly}
        onClick={insertFormattedTime}
        title="Insert current time"
        className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
      >
        <Clock className="h-3.5 w-3.5" />
        <span>Time</span>
      </button>

      {/* Special Characters, Symbols & Emoji */}
      <div className="relative">
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => {
            setSymbolOpen((o) => !o);
            setTableMenuOpen(false);
            setLinkOpen(false);
            setBookmarkMenuOpen(false);
          }}
          aria-expanded={symbolOpen}
          title="Insert special characters, symbols, and emoji"
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--ink-accent)] disabled:opacity-40 whitespace-nowrap"
        >
          <Smile className="h-3.5 w-3.5" />
          <span>Symbols & Emoji</span>
        </button>

        {symbolOpen && (
          <SymbolEmojiPopover
            onInsertCharacter={(ch) => onInsertTextAtCursor(ch)}
            onClose={() => setSymbolOpen(false)}
          />
        )}
      </div>
    </div>
  );
};
