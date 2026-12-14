import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Table2,
  Type,
  X,
} from 'lucide-react';
import type { AttachmentElement } from '../../types/inkdesk';
import { inspectPdfBlob, renderPdfPageToDataUrl } from '../pdf/pdfEngine';
import { formatBytes, triggerBlobDownload, useAssetResource } from '../storage/assetManager';
import {
  classifyDocumentFile,
  type ParsedExcelPreview,
  type ParsedWordPreview,
  parseExcelWorkbook,
  parseWordDocx,
} from './documentParsers';

interface DocumentPreviewModalProps {
  attachment: AttachmentElement | null;
  isReadOnly: boolean;
  onClose: () => void;
  onInsertPdfPrintout: (assetId: string, fileName: string) => void;
  onInsertWordText: (plainText: string, fileName: string) => void;
  onInsertExcelCells: (rows: string[][], sheetName: string) => void;
}

interface CellCoords {
  r: number;
  c: number;
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  attachment,
  isReadOnly,
  onClose,
  onInsertPdfPrintout,
  onInsertWordText,
  onInsertExcelCells,
}) => {
  const { asset, loading: assetLoading, missing } = useAssetResource(attachment?.assetId ?? '');
  const kind = attachment
    ? classifyDocumentFile({ name: attachment.fileName, type: attachment.mimeType })
    : 'other';

  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // PDF state
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [pdfCurrentPage, setPdfCurrentPage] = useState(1);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);

  // Word state
  const [wordPreview, setWordPreview] = useState<ParsedWordPreview | null>(null);

  // Excel state
  const [excelPreview, setExcelPreview] = useState<ParsedExcelPreview | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selAnchor, setSelAnchor] = useState<CellCoords | null>(null);
  const [selFocus, setSelFocus] = useState<CellCoords | null>(null);

  useEffect(() => {
    if (!attachment || !asset) return;
    let active = true;
    setParseError(null);
    setWordPreview(null);
    setExcelPreview(null);
    setPdfPageCount(0);
    setPdfCurrentPage(1);
    setPdfPreviewUrl(null);
    setActiveSheetIdx(0);
    setSelAnchor(null);
    setSelFocus(null);

    if (kind === 'pdf') {
      setParsing(true);
      void inspectPdfBlob(asset.data, attachment.fileName)
        .then((info) => {
          if (!active) return;
          setPdfPageCount(info.pageCount);
          setPdfCurrentPage(1);
        })
        .catch((err) => {
          if (active) setParseError(err instanceof Error ? err.message : 'Failed to load PDF.');
        })
        .finally(() => {
          if (active) setParsing(false);
        });
    } else if (kind === 'docx') {
      setParsing(true);
      void parseWordDocx(asset.data, attachment.fileName)
        .then((res) => {
          if (active) setWordPreview(res);
        })
        .catch((err) => {
          if (active) setParseError(err instanceof Error ? err.message : 'Failed to preview Word file.');
        })
        .finally(() => {
          if (active) setParsing(false);
        });
    } else if (kind === 'xlsx') {
      setParsing(true);
      void parseExcelWorkbook(asset.data, attachment.fileName)
        .then((res) => {
          if (!active) return;
          setExcelPreview(res);
          const firstSheet = res.sheets[0];
          if (firstSheet && firstSheet.rows.length > 0) {
            const maxR = Math.min(firstSheet.rows.length - 1, 9);
            const maxC = Math.min((firstSheet.rows[0]?.length ?? 1) - 1, 5);
            setSelAnchor({ r: 0, c: 0 });
            setSelFocus({ r: maxR, c: maxC });
          }
        })
        .catch((err) => {
          if (active) setParseError(err instanceof Error ? err.message : 'Failed to read Excel workbook.');
        })
        .finally(() => {
          if (active) setParsing(false);
        });
    }

    return () => {
      active = false;
    };
  }, [asset, attachment, kind]);

  // Render active PDF page in modal preview
  useEffect(() => {
    if (!attachment || !asset || kind !== 'pdf' || pdfPageCount <= 0) return;
    let active = true;
    void renderPdfPageToDataUrl(
      attachment.assetId,
      asset.data,
      attachment.fileName,
      pdfCurrentPage,
      680,
      1.5,
    )
      .then((res) => {
        if (active) setPdfPreviewUrl(res.dataUrl);
      })
      .catch((err) => {
        if (active) setParseError(err instanceof Error ? err.message : 'Could not render page.');
      });
    return () => {
      active = false;
    };
  }, [asset, attachment, kind, pdfCurrentPage, pdfPageCount]);

  const currentSheet = excelPreview?.sheets[activeSheetIdx] ?? null;

  const selectedBounds = useMemo(() => {
    if (!currentSheet || !selAnchor || !selFocus) return null;
    const minR = Math.min(selAnchor.r, selFocus.r);
    const maxR = Math.max(selAnchor.r, selFocus.r);
    const minC = Math.min(selAnchor.c, selFocus.c);
    const maxC = Math.max(selAnchor.c, selFocus.c);
    return { minR, maxR, minC, maxC };
  }, [currentSheet, selAnchor, selFocus]);

  const selectedRowsData = useMemo(() => {
    if (!currentSheet || !selectedBounds) return [];
    const out: string[][] = [];
    for (let r = selectedBounds.minR; r <= selectedBounds.maxR; r++) {
      const row = currentSheet.rows[r] ?? [];
      const slice: string[] = [];
      for (let c = selectedBounds.minC; c <= selectedBounds.maxC; c++) {
        slice.push(row[c] ?? '');
      }
      out.push(slice);
    }
    return out;
  }, [currentSheet, selectedBounds]);

  if (!attachment) return null;

  const handleCellClick = (r: number, c: number, shiftKey: boolean) => {
    if (shiftKey && selAnchor) {
      setSelFocus({ r, c });
    } else {
      setSelAnchor({ r, c });
      setSelFocus({ r, c });
    }
  };

  const selectAllSheetCells = () => {
    if (!currentSheet || currentSheet.rows.length === 0) return;
    const cols = Math.max(1, ...currentSheet.rows.map((r) => r.length));
    setSelAnchor({ r: 0, c: 0 });
    setSelFocus({ r: currentSheet.rows.length - 1, c: cols - 1 });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-preview-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--ink-border)] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {kind === 'xlsx' ? (
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <FileText className="h-5 w-5 shrink-0 text-[var(--ink-accent)]" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="doc-preview-title" className="truncate text-sm font-semibold">
                  {attachment.fileName}
                </h2>
                {kind === 'docx' && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">
                    Formatting simplified
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--ink-text-muted)]">
                {formatBytes(attachment.byteSize || asset?.size || 0)}
                {kind === 'pdf' && pdfPageCount > 0 ? ` • ${pdfPageCount} pages` : ''}
                {kind === 'docx' ? ' • Word preview (formatting simplified for safety)' : ''}
                {kind === 'xlsx' && excelPreview
                  ? ` • ${excelPreview.sheets.length} sheet${excelPreview.sheets.length === 1 ? '' : 's'}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {asset && (
              <button
                type="button"
                onClick={() => triggerBlobDownload(asset.data, attachment.fileName)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--ink-accent)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download original</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="rounded-lg p-1.5 text-[var(--ink-text-muted)] hover:bg-black/5 hover:text-[var(--ink-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-auto bg-[var(--ink-desk)] p-4">
          {(assetLoading || parsing) && (
            <div className="flex h-64 items-center justify-center text-sm text-[var(--ink-text-muted)]">
              Loading document preview…
            </div>
          )}

          {!assetLoading && !parsing && (missing || parseError) && (
            <div className="mx-auto max-w-lg rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Unable to preview this document</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {parseError ?? 'The stored file could not be found.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* PDF Preview */}
          {!parsing && !parseError && kind === 'pdf' && pdfPageCount > 0 && (
            <div className="flex flex-col items-center gap-3">
              <div className="flex items-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 text-xs shadow-xs">
                <button
                  type="button"
                  disabled={pdfCurrentPage <= 1}
                  onClick={() => setPdfCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous PDF page"
                  className="rounded p-1 hover:bg-black/5 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="tabular-nums font-medium">
                  Page {pdfCurrentPage} of {pdfPageCount}
                </span>
                <button
                  type="button"
                  disabled={pdfCurrentPage >= pdfPageCount}
                  onClick={() => setPdfCurrentPage((p) => Math.min(pdfPageCount, p + 1))}
                  aria-label="Next PDF page"
                  className="rounded p-1 hover:bg-black/5 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {pdfPreviewUrl && (
                <img
                  src={pdfPreviewUrl}
                  alt={`PDF page ${pdfCurrentPage}`}
                  className="max-w-full rounded-lg border border-slate-300 bg-white shadow-md"
                />
              )}
            </div>
          )}

          {/* Word Preview (Sanitised HTML) */}
          {!parsing && !parseError && kind === 'docx' && wordPreview && (
            <div className="mx-auto max-w-2xl rounded-xl border border-[var(--ink-border)] bg-white p-6 text-sm text-slate-900 shadow-sm">
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <strong>Formatting simplified:</strong> Scripts and unsafe attributes have been stripped, and complex page layouts are shown as clean flowing text.
              </div>
              {wordPreview.sanitizedHtml ? (
                <div
                  className="prose prose-sm max-w-none leading-relaxed [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold [&_p]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                  dangerouslySetInnerHTML={{ __html: wordPreview.sanitizedHtml }}
                />
              ) : (
                <p className="text-slate-500">This document contains no displayable text.</p>
              )}
            </div>
          )}

          {/* Excel Sheet & Cell Selection */}
          {!parsing && !parseError && kind === 'xlsx' && excelPreview && currentSheet && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {excelPreview.sheets.map((sheet, idx) => (
                    <button
                      key={sheet.name}
                      type="button"
                      onClick={() => {
                        setActiveSheetIdx(idx);
                        const maxR = Math.min(sheet.rows.length - 1, 9);
                        const maxC = Math.min((sheet.rows[0]?.length ?? 1) - 1, 5);
                        setSelAnchor({ r: 0, c: 0 });
                        setSelFocus({ r: maxR, c: maxC });
                      }}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                        idx === activeSheetIdx
                          ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] text-[var(--ink-accent)]'
                          : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)] text-[var(--ink-text-muted)]'
                      }`}
                    >
                      {sheet.name}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--ink-text-muted)]">
                  <span>Click a start cell, then Shift-click an end cell to select a range.</span>
                  <button
                    type="button"
                    onClick={selectAllSheetCells}
                    className="rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]"
                  >
                    Select all
                  </button>
                </div>
              </div>

              <div className="max-h-[52vh] overflow-auto rounded-lg border border-[var(--ink-border)] bg-white text-xs text-slate-900 shadow-xs">
                <table className="w-max min-w-full border-collapse">
                  <tbody>
                    {currentSheet.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <th className="sticky left-0 z-10 w-10 border border-slate-200 bg-slate-100 px-2 py-1 text-center text-[11px] font-medium text-slate-500 select-none">
                          {rIdx + 1}
                        </th>
                        {row.map((cell, cIdx) => {
                          const inSel =
                            selectedBounds &&
                            rIdx >= selectedBounds.minR &&
                            rIdx <= selectedBounds.maxR &&
                            cIdx >= selectedBounds.minC &&
                            cIdx <= selectedBounds.maxC;
                          return (
                            <td
                              key={cIdx}
                              onClick={(e) => handleCellClick(rIdx, cIdx, e.shiftKey)}
                              className={`max-w-[220px] cursor-pointer truncate border border-slate-200 px-2.5 py-1.5 select-none ${
                                inSel
                                  ? 'bg-blue-100/90 font-medium text-blue-950 ring-1 ring-inset ring-blue-400'
                                  : rIdx === 0
                                    ? 'bg-slate-50 font-semibold'
                                    : 'hover:bg-slate-50'
                              }`}
                            >
                              {cell}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ink-border)] bg-[var(--ink-surface)] px-5 py-3">
          <div className="text-xs text-[var(--ink-text-muted)]">
            {kind === 'xlsx' && selectedBounds
              ? `Selected ${selectedBounds.maxR - selectedBounds.minR + 1} rows × ${
                  selectedBounds.maxC - selectedBounds.minC + 1
                } columns (original file remains attached)`
              : kind === 'pdf'
                ? 'Inserting printout draws PDF pages onto the canvas so you can write and highlight over them.'
                : 'Original file stays saved in your notebook.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--ink-border)] px-3.5 py-1.5 text-xs font-medium"
            >
              Close
            </button>
            {kind === 'pdf' && !isReadOnly && pdfPageCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onInsertPdfPrintout(attachment.assetId, attachment.fileName);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Insert all {pdfPageCount} pages as printout</span>
              </button>
            )}
            {kind === 'docx' && !isReadOnly && wordPreview && wordPreview.plainText.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onInsertWordText(wordPreview.plainText, attachment.fileName);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                <Type className="h-3.5 w-3.5" />
                <span>Insert text box into page</span>
              </button>
            )}
            {kind === 'xlsx' && !isReadOnly && selectedRowsData.length > 0 && currentSheet && (
              <button
                type="button"
                onClick={() => {
                  onInsertExcelCells(selectedRowsData, currentSheet.name);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>Insert selected cells as editable table</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
