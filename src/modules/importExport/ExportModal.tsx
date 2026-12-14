import React, { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FileImage,
  FileText,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import type {
  Notebook,
  Page,
  PageElement,
  PdfAnnotation,
  PdfDocument,
  ReferenceTab,
  Section,
} from '../../types/inkdesk';
import { exportAnnotatedPdf } from '../pdf/pdfExport';
import { getAssetById } from '../storage/assetManager';
import { db } from '../storage/db';
import { exportNotebookBackupZip } from './backupService';
import {
  canShareFile,
  exportEntriesAsPdf,
  exportPageAsImage,
  exportTypedTextAsTxt,
  printPageEntries,
  shareOrDownloadFile,
  type PageExportEntry,
} from './exportService';

export type ExportScope = 'page' | 'section' | 'notebook' | 'annotated-pdf';
export type ExportFormat = 'pdf' | 'png' | 'jpeg' | 'txt' | 'print' | 'backup';

interface ExportModalProps {
  open: boolean;
  initialScope?: ExportScope;
  initialFormat?: ExportFormat;
  activeNotebook: Notebook | null;
  activeSection: Section | null;
  activePage: Page | null;
  sectionPages: readonly Page[];
  notebookPages: readonly Page[];
  allElements: readonly PageElement[];
  displayName?: string;
  referencePdfTabs: readonly ReferenceTab[];
  activeReferenceTabId: string | null;
  onClose: () => void;
  onFlushPending: () => Promise<void>;
  onBackupCompleted: (timestamp: number, filename: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  initialScope = 'page',
  initialFormat = 'pdf',
  activeNotebook,
  activeSection,
  activePage,
  sectionPages,
  notebookPages,
  allElements,
  displayName,
  referencePdfTabs,
  activeReferenceTabId,
  onClose,
  onFlushPending,
  onBackupCompleted,
}) => {
  const [scope, setScope] = useState<ExportScope>(initialScope);
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [includeBackground, setIncludeBackground] = useState(true);
  const [selectedPdfAssetId, setSelectedPdfAssetId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; label: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
    setFormat(initialFormat);
    setErrorMsg(null);
    setSuccessMsg(null);
    setProgress(null);
    const activePdf =
      referencePdfTabs.find((t) => t.assetId === activeReferenceTabId) ??
      referencePdfTabs[0];
    setSelectedPdfAssetId(activePdf?.assetId ?? '');
  }, [open, initialScope, initialFormat, referencePdfTabs, activeReferenceTabId]);

  if (!open) return null;

  const isShareSupported =
    format !== 'print' &&
    canShareFile(
      format === 'backup' ? 'backup.inkdesk' : `export.${format === 'jpeg' ? 'jpg' : format}`,
      format === 'png'
        ? 'image/png'
        : format === 'jpeg'
          ? 'image/jpeg'
          : format === 'txt'
            ? 'text/plain'
            : format === 'backup'
              ? 'application/zip'
              : 'application/pdf',
    );

  const buildEntries = (targetScope: ExportScope): PageExportEntry[] => {
    if (targetScope === 'page') {
      if (!activePage) return [];
      return [
        {
          page: activePage,
          elements: allElements.filter((e) => e.pageId === activePage.id),
        },
      ];
    }
    const pageList = targetScope === 'section' ? sectionPages : notebookPages;
    return pageList.map((pg) => ({
      page: pg,
      elements: allElements.filter((e) => e.pageId === pg.id),
    }));
  };

  const handleScopeChange = (next: ExportScope) => {
    setScope(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (next === 'section' || next === 'notebook') {
      if (format === 'png' || format === 'jpeg') {
        setFormat('pdf');
      }
    }
    if (next === 'annotated-pdf') {
      setFormat('pdf');
    }
    if (next === 'page' && format === 'backup') {
      setFormat('pdf');
    }
  };

  const runAction = async (preferShare: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setProgress({ percent: 5, label: 'Saving latest edits…' });

    try {
      await onFlushPending();

      if (scope === 'annotated-pdf') {
        const asset = await getAssetById(selectedPdfAssetId);
        if (!asset) {
          throw new Error('Could not find the selected PDF file in storage.');
        }
        setProgress({ percent: 35, label: `Applying annotations to ${asset.name}…` });
        await db.open();
        const pdfDoc: PdfDocument | undefined = await db.pdfDocuments
          .where('assetId')
          .equals(asset.id)
          .first();
        const anns: PdfAnnotation[] = pdfDoc
          ? await db.pdfAnnotations.where('pdfDocumentId').equals(pdfDoc.id).toArray()
          : [];
        const bytes = await exportAnnotatedPdf({
          sourcePdfBlob: asset.data,
          fileName: asset.name,
          annotations: anns,
          viewerRotationDeg: pdfDoc?.viewerRotation ?? 0,
        });
        const ab = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(ab).set(bytes);
        const blob = new Blob([ab], { type: 'application/pdf' });
        const baseName = asset.name.replace(/\.pdf$/i, '');
        const outName = `${baseName}-annotated.pdf`;
        const outcome = await shareOrDownloadFile(blob, outName, 'application/pdf', preferShare);
        if (outcome === 'shared') setSuccessMsg(`Shared “${outName}”.`);
        else if (outcome === 'downloaded') setSuccessMsg(`Exported “${outName}”.`);
        return;
      }

      if (format === 'backup') {
        if (!activeNotebook) {
          throw new Error('Select a notebook before creating a backup.');
        }
        const result = await exportNotebookBackupZip(activeNotebook.id, (percent, label) =>
          setProgress({ percent, label }),
        );
        const outcome = await shareOrDownloadFile(
          result.blob,
          result.filename,
          'application/zip',
          preferShare,
        );
        const now = Date.now();
        onBackupCompleted(now, result.filename);
        if (outcome === 'shared') {
          setSuccessMsg(
            `Shared backup “${result.filename}” (${result.manifest.counts.pages} pages, ${result.manifest.counts.assets} assets).`,
          );
        } else if (outcome === 'downloaded') {
          setSuccessMsg(
            `Saved backup “${result.filename}” (${result.manifest.counts.pages} pages, ${result.manifest.counts.assets} assets).`,
          );
        }
        return;
      }

      const entries = buildEntries(scope);
      if (entries.length === 0) {
        throw new Error('No pages available in the selected scope.');
      }

      const scopeTitle =
        scope === 'page'
          ? activePage?.title ?? 'Page'
          : scope === 'section'
            ? `${activeNotebook?.title ?? 'Notebook'} - ${activeSection?.title ?? 'Section'}`
            : activeNotebook?.title ?? 'Notebook';

      if (format === 'print') {
        await printPageEntries(entries, {
          title: scopeTitle,
          includeBackground,
          onProgress: (percent, label) => setProgress({ percent, label }),
        });
        setSuccessMsg('Print preview opened.');
        return;
      }

      if (format === 'txt') {
        const res = exportTypedTextAsTxt(entries, scopeTitle);
        const outcome = await shareOrDownloadFile(res.blob, res.filename, res.mimeType, preferShare);
        if (outcome === 'shared') setSuccessMsg(`Shared “${res.filename}”.`);
        else if (outcome === 'downloaded') setSuccessMsg(`Exported “${res.filename}”.`);
        return;
      }

      if (format === 'png' || format === 'jpeg') {
        setProgress({ percent: 45, label: `Rendering ${entries[0].page.title}…` });
        const res = await exportPageAsImage(entries[0], {
          format,
          includeBackground,
        });
        const outcome = await shareOrDownloadFile(res.blob, res.filename, res.mimeType, preferShare);
        if (outcome === 'shared') setSuccessMsg(`Shared “${res.filename}”.`);
        else if (outcome === 'downloaded') setSuccessMsg(`Exported “${res.filename}”.`);
        return;
      }

      // PDF export (single page, section, or notebook)
      const res = await exportEntriesAsPdf(entries, {
        title: scopeTitle,
        includeBackground,
        displayName,
        onProgress: (percent, label) => setProgress({ percent, label }),
      });
      const outcome = await shareOrDownloadFile(res.blob, res.filename, res.mimeType, preferShare);
      if (outcome === 'shared') {
        setSuccessMsg(`Shared “${res.filename}” (${res.pageCount} PDF page${res.pageCount === 1 ? '' : 's'}).`);
      } else if (outcome === 'downloaded') {
        setSuccessMsg(`Exported “${res.filename}” (${res.pageCount} PDF page${res.pageCount === 1 ? '' : 's'}).`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Export failed unexpectedly. Your notes remain safely saved in Inkdesk.',
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div>
            <h2 id="export-modal-title" className="text-base font-semibold">
              Export, Print & Backup
            </h2>
            <p className="text-xs text-[var(--ink-text-muted)]">
              Export ink, text, equations, tables, and images cleanly, or save a full .inkdesk backup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-lg p-1.5 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
          {/* 1. Scope */}
          <div>
            <p className="mb-2 font-semibold text-[var(--ink-text)]">1. What to export</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                disabled={!activePage}
                onClick={() => handleScopeChange('page')}
                aria-pressed={scope === 'page'}
                className={`rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-40 ${
                  scope === 'page'
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                <div className="font-semibold">Current page</div>
                <div className="truncate text-[11px] text-[var(--ink-text-muted)]">
                  {activePage?.title ?? 'None'}
                </div>
              </button>

              <button
                type="button"
                disabled={!activeSection || sectionPages.length === 0}
                onClick={() => handleScopeChange('section')}
                aria-pressed={scope === 'section'}
                className={`rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-40 ${
                  scope === 'section'
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                <div className="font-semibold">Section</div>
                <div className="truncate text-[11px] text-[var(--ink-text-muted)]">
                  {sectionPages.length} page{sectionPages.length === 1 ? '' : 's'}
                </div>
              </button>

              <button
                type="button"
                disabled={!activeNotebook || notebookPages.length === 0}
                onClick={() => handleScopeChange('notebook')}
                aria-pressed={scope === 'notebook'}
                className={`rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-40 ${
                  scope === 'notebook'
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                <div className="font-semibold">Whole notebook</div>
                <div className="truncate text-[11px] text-[var(--ink-text-muted)]">
                  {notebookPages.length} page{notebookPages.length === 1 ? '' : 's'}
                </div>
              </button>

              <button
                type="button"
                disabled={referencePdfTabs.length === 0}
                onClick={() => handleScopeChange('annotated-pdf')}
                aria-pressed={scope === 'annotated-pdf'}
                className={`rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-40 ${
                  scope === 'annotated-pdf'
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                    : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                }`}
              >
                <div className="font-semibold">Annotated PDF</div>
                <div className="truncate text-[11px] text-[var(--ink-text-muted)]">
                  {referencePdfTabs.length > 0
                    ? `${referencePdfTabs.length} open PDF`
                    : 'No PDF open'}
                </div>
              </button>
            </div>
          </div>

          {scope === 'annotated-pdf' ? (
            <div className="space-y-3 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3.5">
              <label className="block space-y-1">
                <span className="font-semibold">Select open PDF document</span>
                <select
                  value={selectedPdfAssetId}
                  onChange={(e) => setSelectedPdfAssetId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-2 text-xs font-medium"
                >
                  {referencePdfTabs.map((t) => (
                    <option key={t.id} value={t.assetId}>
                      {t.fileName}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-[11px] text-[var(--ink-text-muted)]">
                Saves highlights, underlines, strikethroughs, ink, shapes, and sticky notes into a new PDF file without modifying your stored original.
              </p>
            </div>
          ) : (
            <>
              {/* 2. Format */}
              <div>
                <p className="mb-2 font-semibold text-[var(--ink-text)]">2. Format</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setFormat('pdf')}
                    aria-pressed={format === 'pdf'}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left ${
                      format === 'pdf'
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    <FileText className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="font-semibold">PDF document</div>
                      <div className="text-[11px] text-[var(--ink-text-muted)]">Multi-page crisp vector/image</div>
                    </div>
                  </button>

                  {scope === 'page' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setFormat('png')}
                        aria-pressed={format === 'png'}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left ${
                          format === 'png'
                            ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                            : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                        }`}
                      >
                        <FileImage className="h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-semibold">PNG image</div>
                          <div className="text-[11px] text-[var(--ink-text-muted)]">Lossless, supports transparency</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFormat('jpeg')}
                        aria-pressed={format === 'jpeg'}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left ${
                          format === 'jpeg'
                            ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                            : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                        }`}
                      >
                        <FileImage className="h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-semibold">JPEG image</div>
                          <div className="text-[11px] text-[var(--ink-text-muted)]">Compact photo file</div>
                        </div>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setFormat('txt')}
                    aria-pressed={format === 'txt'}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left ${
                      format === 'txt'
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    <FileText className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="font-semibold">Typed text (.txt)</div>
                      <div className="text-[11px] text-[var(--ink-text-muted)]">Text boxes, tables & maths</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormat('print')}
                    aria-pressed={format === 'print'}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left ${
                      format === 'print'
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                        : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                    }`}
                  >
                    <Printer className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="font-semibold">Print</div>
                      <div className="text-[11px] text-[var(--ink-text-muted)]">Clean page / notebook print</div>
                    </div>
                  </button>

                  {scope !== 'page' && (
                    <button
                      type="button"
                      onClick={() => setFormat('backup')}
                      aria-pressed={format === 'backup'}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left ${
                        format === 'backup'
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                          : 'border-[var(--ink-border)] hover:border-[var(--ink-accent)]'
                      }`}
                    >
                      <Archive className="h-4 w-4 shrink-0" />
                      <div>
                        <div className="font-semibold">Backup (.inkdesk)</div>
                        <div className="text-[11px] text-[var(--ink-text-muted)]">Complete notebook zip</div>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              {/* 3. Background & Export behaviour */}
              {(format === 'pdf' || format === 'png' || format === 'jpeg' || format === 'print') && (
                <div className="space-y-2 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3.5">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={includeBackground}
                      onChange={(e) => setIncludeBackground(e.target.checked)}
                      className="mt-0.5 accent-[var(--ink-accent)]"
                    />
                    <div>
                      <div className="font-semibold">Include paper colour and lines</div>
                      <div className="text-[11px] text-[var(--ink-text-muted)]">
                        {format === 'png'
                          ? includeBackground
                            ? 'Renders your paper background and template pattern (transparent paper stays transparent in PNG).'
                            : 'Exports ink and objects on a transparent PNG background.'
                          : includeBackground
                            ? 'Includes paper fill, ruling, grids, and template graphics.'
                            : 'Leaves out ruling and dark backgrounds for crisp ink-on-white output (transparency applies to PNG only).'}
                      </div>
                    </div>
                  </label>
                  {activePage?.size === 'infinite' && (
                    <p className="text-[11px] text-[var(--ink-accent)]">
                      Infinite canvas exports only the used drawing area and splits tall boards neatly into pages.
                    </p>
                  )}
                  <p className="text-[11px] text-[var(--ink-text-muted)]">
                    Audio and video items appear as labelled placeholders on exported pages.
                  </p>
                </div>
              )}

              {format === 'backup' && (
                <div className="rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-3.5 text-[11px] text-[var(--ink-text-muted)]">
                  Packs <strong className="text-[var(--ink-text)]">{activeNotebook?.title}</strong> with schema version, all sections, pages, ink strokes, equations, images, PDFs, PDF annotations, lessons, and media assets into one portable <code>.inkdesk</code> zip archive.
                </div>
              )}
            </>
          )}

          {progress && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium">{progress.label}</span>
                <span className="tabular-nums">{progress.percent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--ink-surface-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--ink-accent)] transition-all"
                  style={{ width: `${Math.max(5, progress.percent)}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--ink-danger)]/40 bg-[var(--ink-danger)]/10 px-3 py-2 text-xs text-[var(--ink-danger)]"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3.5 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            {isShareSupported && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink-accent)] bg-[var(--ink-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10 disabled:opacity-45"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
            >
              {format === 'print' ? (
                <>
                  <Printer className="h-3.5 w-3.5" />
                  <span>{busy ? 'Preparing…' : 'Print'}</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {busy
                      ? 'Exporting…'
                      : format === 'backup'
                        ? 'Download .inkdesk backup'
                        : 'Export file'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
