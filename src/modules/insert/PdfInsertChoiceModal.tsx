import React from 'react';
import { BookOpen, FileText, Layers, Paperclip, X } from 'lucide-react';
import { formatBytes } from '../storage/assetManager';

interface PdfInsertChoiceModalProps {
  pendingPdf: {
    assetId: string;
    fileName: string;
    mimeType: string;
    byteSize: number;
    pageCount: number;
  } | null;
  onOpenInViewer: () => void;
  onInsertPrintout: () => void;
  onAttachFile: () => void;
  onCancel: () => void;
}

export const PdfInsertChoiceModal: React.FC<PdfInsertChoiceModalProps> = ({
  pendingPdf,
  onOpenInViewer,
  onInsertPrintout,
  onAttachFile,
  onCancel,
}) => {
  if (!pendingPdf) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-choice-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 id="pdf-choice-title" className="text-sm font-semibold">
                How would you like to open or insert this PDF?
              </h2>
              <p className="text-xs text-[var(--ink-text-muted)]">
                {pendingPdf.fileName} • {pendingPdf.pageCount} page
                {pendingPdf.pageCount === 1 ? '' : 's'} ({formatBytes(pendingPdf.byteSize)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel PDF insertion"
            className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            onClick={onOpenInViewer}
            className="flex w-full items-start gap-3 rounded-xl border border-[var(--ink-accent)]/55 bg-[var(--ink-accent)]/10 p-3 text-left transition-colors hover:bg-[var(--ink-accent)]/16"
          >
            <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-accent)]" />
            <div>
              <div className="text-xs font-semibold text-[var(--ink-accent)]">
                Open in PDF Viewer &amp; Annotate
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-text-muted)]">
                Opens in a Reference tab with text selection, highlights, underline, strike, ink, sticky notes, search, and annotated PDF export.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onInsertPrintout}
            className="flex w-full items-start gap-3 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3 text-left transition-colors hover:border-[var(--ink-accent)]"
          >
            <Layers className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-accent)]" />
            <div>
              <div className="text-xs font-semibold">Insert as printout pages on canvas</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-text-muted)]">
                Places all {pendingPdf.pageCount} PDF page{pendingPdf.pageCount === 1 ? '' : 's'} onto the notebook canvas so you can write directly over them.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onAttachFile}
            className="flex w-full items-start gap-3 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3 text-left transition-colors hover:border-[var(--ink-accent)]"
          >
            <Paperclip className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-text-muted)]" />
            <div>
              <div className="text-xs font-semibold">Attach as file card</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-text-muted)]">
                Adds a compact attachment card that you can preview in the Reference Viewer, download, or expand into printout pages later.
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

