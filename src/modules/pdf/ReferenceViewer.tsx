import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Maximize2,
  Plus,
  RotateCw,
  Table2,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Asset, ReferenceFileKind, ReferenceTab } from '../../types/inkdesk';
import {
  classifyDocumentFile,
  type ParsedExcelPreview,
  type ParsedWordPreview,
  parseExcelWorkbook,
  parseWordDocx,
} from '../insert/documentParsers';
import {
  formatBytes,
  isSupportedImageFile,
  triggerBlobDownload,
  useAssetResource,
} from '../storage/assetManager';
import { db } from '../storage/db';
import { PdfDocumentViewer, type PdfUndoBridge } from './PdfDocumentViewer';

interface ReferenceViewerProps {
  tabs: ReferenceTab[];
  activeTabId: string | null;
  isReadOnly: boolean;
  restoreKey?: number;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onOpenUploadedFiles: (files: FileList | File[]) => void;
  onOpenAssetAsTab: (asset: Asset) => void;
  onInsertWordText?: (plainText: string, fileName: string) => void;
  onInsertExcelCells?: (rows: string[][], sheetName: string) => void;
  onInsertImageToCanvas?: (asset: Asset) => void;
  onRegisterUndoBridge?: (bridge: PdfUndoBridge | null) => void;
  onCloseViewer?: () => void;
}

export function getReferenceKindForAsset(asset: {
  name: string;
  mimeType: string;
}): ReferenceFileKind | null {
  if (isSupportedImageFile({ name: asset.name, type: asset.mimeType })) {
    return 'image';
  }
  const docKind = classifyDocumentFile({ name: asset.name, type: asset.mimeType });
  if (docKind === 'pdf' || docKind === 'docx' || docKind === 'xlsx') {
    return docKind;
  }
  return null;
}

const ImageReferencePane: React.FC<{
  assetId: string;
  fileName: string;
  onInsertImageToCanvas?: (asset: Asset) => void;
  isReadOnly: boolean;
}> = ({ assetId, fileName, onInsertImageToCanvas, isReadOnly }) => {
  const { asset, url: objectUrl, loading, missing } = useAssetResource(assetId);
  const [zoom, setZoom] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-[var(--ink-text-muted)]">
        Loading image…
      </div>
    );
  }
  if (missing || !asset || !objectUrl) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-[var(--ink-danger)]">
        Image “{fileName}” could not be loaded from browser storage.
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--ink-desk)]">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 text-xs">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Math.round((z - 0.2) * 100) / 100))}
          title="Zoom out"
          aria-label="Zoom out image"
          className="rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[44px] text-center tabular-nums font-medium">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.2) * 100) / 100))}
          title="Zoom in"
          aria-label="Zoom in image"
          className="rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)]"
        >
          <Maximize2 className="h-3 w-3" />
          <span>100%</span>
        </button>
        <button
          type="button"
          onClick={() => setRotationDeg((r) => (r + 90) % 360)}
          title="Rotate 90°"
          className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)]"
        >
          <RotateCw className="h-3 w-3" />
          <span>Rotate ({rotationDeg}°)</span>
        </button>

        <div className="ml-auto flex items-center gap-2">
          {onInsertImageToCanvas && !isReadOnly && (
            <button
              type="button"
              onClick={() => onInsertImageToCanvas(asset)}
              className="rounded-md border border-[var(--ink-accent)]/45 px-2.5 py-1 text-[11px] font-medium text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
            >
              Insert copy onto canvas
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerBlobDownload(asset.data, fileName)}
            className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
        <img
          src={objectUrl}
          alt={fileName}
          style={{
            transform: `scale(${zoom}) rotate(${rotationDeg}deg)`,
            transformOrigin: 'center center',
          }}
          className="max-h-full max-w-full rounded border border-slate-300 bg-white shadow-md transition-transform"
        />
      </div>
    </div>
  );
};

const WordReferencePane: React.FC<{
  assetId: string;
  fileName: string;
  isReadOnly: boolean;
  onInsertWordText?: (plainText: string, fileName: string) => void;
}> = ({ assetId, fileName, isReadOnly, onInsertWordText }) => {
  const { asset, loading, missing } = useAssetResource(assetId);
  const [parsing, setParsing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedWordPreview | null>(null);

  useEffect(() => {
    if (loading) return;
    if (missing || !asset) {
      setParsing(false);
      setError('Word document could not be loaded.');
      return;
    }
    let active = true;
    setParsing(true);
    setError(null);
    void parseWordDocx(asset.data, fileName)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to parse Word file.');
      })
      .finally(() => {
        if (active) setParsing(false);
      });
    return () => {
      active = false;
    };
  }, [asset, fileName, loading, missing]);

  if (loading || parsing) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-[var(--ink-text-muted)]">
        Loading Word preview…
      </div>
    );
  }
  if (error || !preview) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-900">
          <AlertTriangle className="mb-1 h-4 w-4" />
          <p className="font-semibold">Unable to preview “{fileName}”</p>
          <p className="mt-1">{error ?? 'Document error.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--ink-desk)]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">
            Formatting simplified
          </span>
          <span className="text-[var(--ink-text-muted)]">
            {asset ? formatBytes(asset.size) : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {onInsertWordText && !isReadOnly && preview.plainText.length > 0 && (
            <button
              type="button"
              onClick={() => onInsertWordText(preview.plainText, fileName)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              <Type className="h-3.5 w-3.5" />
              <span>Insert text into canvas</span>
            </button>
          )}
          {asset && (
            <button
              type="button"
              onClick={() => triggerBlobDownload(asset.data, fileName)}
              className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-3xl rounded-xl border border-[var(--ink-border)] bg-white p-7 text-sm text-slate-900 shadow-sm">
          {preview.sanitizedHtml ? (
            <div
              className="prose prose-sm max-w-none leading-relaxed [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold [&_p]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
              dangerouslySetInnerHTML={{ __html: preview.sanitizedHtml }}
            />
          ) : (
            <p className="text-slate-500">This document contains no displayable text.</p>
          )}
        </div>
      </div>
    </div>
  );
};

const ExcelReferencePane: React.FC<{
  assetId: string;
  fileName: string;
  isReadOnly: boolean;
  onInsertExcelCells?: (rows: string[][], sheetName: string) => void;
}> = ({ assetId, fileName, isReadOnly, onInsertExcelCells }) => {
  const { asset, loading, missing } = useAssetResource(assetId);
  const [parsing, setParsing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedExcelPreview | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [selAnchor, setSelAnchor] = useState<{ r: number; c: number } | null>(null);
  const [selFocus, setSelFocus] = useState<{ r: number; c: number } | null>(null);

  useEffect(() => {
    if (loading) return;
    if (missing || !asset) {
      setParsing(false);
      setError('Excel workbook could not be loaded.');
      return;
    }
    let active = true;
    setParsing(true);
    setError(null);
    void parseExcelWorkbook(asset.data, fileName)
      .then((res) => {
        if (!active) return;
        setPreview(res);
        setSheetIdx(0);
        const s0 = res.sheets[0];
        if (s0 && s0.rows.length > 0) {
          setSelAnchor({ r: 0, c: 0 });
          setSelFocus({
            r: Math.min(s0.rows.length - 1, 9),
            c: Math.min((s0.rows[0]?.length ?? 1) - 1, 5),
          });
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to read Excel file.');
      })
      .finally(() => {
        if (active) setParsing(false);
      });
    return () => {
      active = false;
    };
  }, [asset, fileName, loading, missing]);

  const currentSheet = preview?.sheets[sheetIdx] ?? null;

  const selectedBounds = useMemo(() => {
    if (!currentSheet || !selAnchor || !selFocus) return null;
    return {
      minR: Math.min(selAnchor.r, selFocus.r),
      maxR: Math.max(selAnchor.r, selFocus.r),
      minC: Math.min(selAnchor.c, selFocus.c),
      maxC: Math.max(selAnchor.c, selFocus.c),
    };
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

  if (loading || parsing) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-[var(--ink-text-muted)]">
        Loading Excel workbook…
      </div>
    );
  }
  if (error || !preview || !currentSheet) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-900">
          <AlertTriangle className="mb-1 h-4 w-4" />
          <p className="font-semibold">Unable to preview “{fileName}”</p>
          <p className="mt-1">{error ?? 'Workbook error.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--ink-desk)]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1">
          {preview.sheets.map((s, idx) => (
            <button
              key={s.name}
              type="button"
              onClick={() => {
                setSheetIdx(idx);
                setSelAnchor({ r: 0, c: 0 });
                setSelFocus({
                  r: Math.min(s.rows.length - 1, 9),
                  c: Math.min((s.rows[0]?.length ?? 1) - 1, 5),
                });
              }}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                idx === sheetIdx
                  ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                  : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)] text-[var(--ink-text-muted)]'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (currentSheet.rows.length === 0) return;
              const cols = Math.max(1, ...currentSheet.rows.map((r) => r.length));
              setSelAnchor({ r: 0, c: 0 });
              setSelFocus({ r: currentSheet.rows.length - 1, c: cols - 1 });
            }}
            className="rounded border border-[var(--ink-border)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
          >
            Select all
          </button>
          {onInsertExcelCells && !isReadOnly && selectedRowsData.length > 0 && (
            <button
              type="button"
              onClick={() => onInsertExcelCells(selectedRowsData, currentSheet.name)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Insert selection as table</span>
            </button>
          )}
          {asset && (
            <button
              type="button"
              onClick={() => triggerBlobDownload(asset.data, fileName)}
              className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-4">
        <div className="overflow-auto rounded-lg border border-[var(--ink-border)] bg-white text-xs text-slate-900 shadow-sm">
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
                        onClick={(e) => {
                          if (e.shiftKey && selAnchor) {
                            setSelFocus({ r: rIdx, c: cIdx });
                          } else {
                            setSelAnchor({ r: rIdx, c: cIdx });
                            setSelFocus({ r: rIdx, c: cIdx });
                          }
                        }}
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
    </div>
  );
};

export const ReferenceViewer: React.FC<ReferenceViewerProps> = ({
  tabs,
  activeTabId,
  isReadOnly,
  restoreKey = 0,
  onSelectTab,
  onCloseTab,
  onOpenUploadedFiles,
  onOpenAssetAsTab,
  onInsertWordText,
  onInsertExcelCells,
  onInsertImageToCanvas,
  onRegisterUndoBridge,
  onCloseViewer,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryAssets, setLibraryAssets] = useState<Asset[]>([]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null,
    [activeTabId, tabs],
  );

  useEffect(() => {
    if (!onRegisterUndoBridge) return;
    if (!activeTab || activeTab.kind !== 'pdf') {
      onRegisterUndoBridge(null);
    }
  }, [activeTab, onRegisterUndoBridge]);

  const loadLibraryAssets = async () => {
    await db.open();
    const all = await db.assets.orderBy('createdAt').reverse().toArray();
    const compatible = all.filter((a) => getReferenceKindForAsset(a) !== null);
    setLibraryAssets(compatible);
  };

  const renderTabIcon = (kind: ReferenceFileKind) => {
    if (kind === 'pdf') return <FileText className="h-3.5 w-3.5 shrink-0 text-rose-600" />;
    if (kind === 'image') return <FileImage className="h-3.5 w-3.5 shrink-0 text-violet-600" />;
    if (kind === 'docx') return <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600" />;
    return <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />;
  };

  return (
    <section
      aria-label="Reference and PDF Viewer"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--ink-desk)] text-[var(--ink-text)]"
    >
      {/* Reference File Tabs Bar */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 py-1.5 text-xs">
        {onCloseViewer && (
          <button
            type="button"
            onClick={onCloseViewer}
            title="Return to canvas page"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to canvas</span>
          </button>
        )}

        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab?.id === tab.id;
            return (
              <div
                key={tab.id}
                className={`group flex max-w-[220px] shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 transition-colors ${
                  active
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-surface)] font-semibold text-[var(--ink-text)] shadow-xs'
                    : 'border-transparent bg-transparent text-[var(--ink-text-muted)] hover:border-[var(--ink-border)] hover:bg-[var(--ink-surface)]/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  {renderTabIcon(tab.kind)}
                  <span className="truncate">{tab.fileName}</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  aria-label={`Close ${tab.fileName}`}
                  className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-black/10 hover:text-[var(--ink-text)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Open file / Library buttons */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp,.gif,application/pdf,image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onOpenUploadedFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />

        <div className="relative flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Open a PDF, image, Word (.docx), or Excel (.xlsx) file in a tab"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-accent)]/45 bg-[var(--ink-surface)] px-2.5 py-1 font-semibold text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Open file</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !libraryOpen;
              setLibraryOpen(next);
              if (next) void loadLibraryAssets();
            }}
            aria-expanded={libraryOpen}
            title="Open a file already saved in your notebook"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1 font-medium hover:border-[var(--ink-accent)]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Library</span>
          </button>

          {libraryOpen && (
            <div className="absolute top-full right-0 z-50 mt-1.5 w-72 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-2.5 text-xs shadow-xl">
              <div className="mb-2 flex items-center justify-between font-semibold">
                <span>Saved notebook files</span>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  aria-label="Close library menu"
                  className="rounded p-0.5 text-[var(--ink-text-muted)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {libraryAssets.length === 0 ? (
                <p className="py-3 text-center text-[var(--ink-text-muted)]">
                  No PDFs, images, Word, or Excel files saved yet.
                </p>
              ) : (
                <div className="max-h-64 space-y-1 overflow-y-auto">
                  {libraryAssets.map((a) => {
                    const k = getReferenceKindForAsset(a);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          onOpenAssetAsTab(a);
                          setLibraryOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-[var(--ink-surface-muted)]"
                      >
                        {k && renderTabIcon(k)}
                        <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
                        <span className="shrink-0 text-[10px] text-[var(--ink-text-muted)]">
                          {formatBytes(a.size)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Active Tab Content */}
      {!activeTab ? (
        <div className="flex flex-1 items-center justify-center p-8 text-center">
          <div className="max-w-md rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-6 shadow-sm">
            <FileText className="mx-auto mb-3 h-8 w-8 text-[var(--ink-accent)]" />
            <h2 className="text-base font-semibold">PDF & Reference Viewer</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-text-muted)]">
              Open PDFs to highlight, underline, strike through, draw, add sticky notes or comments, and export annotated copies — or view images, Word documents, and Excel sheets across tabs.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Open PDF or file</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLibraryOpen(true);
                  void loadLibraryAssets();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3.5 py-2 text-xs font-medium hover:border-[var(--ink-accent)]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Choose from library</span>
              </button>
            </div>
          </div>
        </div>
      ) : activeTab.kind === 'pdf' ? (
        <PdfDocumentViewer
          key={activeTab.assetId}
          assetId={activeTab.assetId}
          fileName={activeTab.fileName}
          isReadOnly={isReadOnly}
          restoreKey={restoreKey}
          onRegisterUndoBridge={onRegisterUndoBridge}
        />
      ) : activeTab.kind === 'image' ? (
        <ImageReferencePane
          key={activeTab.assetId}
          assetId={activeTab.assetId}
          fileName={activeTab.fileName}
          isReadOnly={isReadOnly}
          onInsertImageToCanvas={onInsertImageToCanvas}
        />
      ) : activeTab.kind === 'docx' ? (
        <WordReferencePane
          key={activeTab.assetId}
          assetId={activeTab.assetId}
          fileName={activeTab.fileName}
          isReadOnly={isReadOnly}
          onInsertWordText={onInsertWordText}
        />
      ) : (
        <ExcelReferencePane
          key={activeTab.assetId}
          assetId={activeTab.assetId}
          fileName={activeTab.fileName}
          isReadOnly={isReadOnly}
          onInsertExcelCells={onInsertExcelCells}
        />
      )}
    </section>
  );
};
