import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileImage,
  FilePlus,
  FileSpreadsheet,
  FileText,
  FileX,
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
import type {
  Asset,
  ReferenceFileKind,
  ReferencePageLayout,
  ReferenceTab,
  ReferenceVisibleGroups,
  WritingFeelConfig,
} from '../../types/inkdesk';
import {
  isNativeEditableContextTarget,
  useContextMenu,
  type ContextMenuEntry,
  type ContextMenuInputSource,
} from '../contextMenu';
import {
  classifyDocumentFile,
  type ParsedExcelPreview,
  type ParsedWordPreview,
  parseExcelWorkbook,
  parseWordDocx,
} from '../insert/documentParsers';
import { OverflowBar, type OverflowBarItem } from '../toolbar/OverflowBar';
import {
  formatBytes,
  isSupportedImageFile,
  triggerBlobDownload,
  useAssetResource,
} from '../storage/assetManager';
import { db } from '../storage/db';
import { copyTextToClipboard } from '../text/textHelpers';
import { PdfDocumentViewer, type PdfUndoBridge } from './PdfDocumentViewer';

const DEFAULT_VISIBLE_GROUPS: ReferenceVisibleGroups = {
  fileTabs: true,
  pageBar: true,
  annotationTools: true,
  searchBar: false,
  thumbnails: true,
};

interface ReferenceViewerProps {
  tabs: ReferenceTab[];
  activeTabId: string | null;
  isReadOnly: boolean;
  restoreKey?: number;
  toolsCollapsed?: boolean;
  visibleGroups?: ReferenceVisibleGroups;
  pageLayout?: ReferencePageLayout;
  writingFeel?: WritingFeelConfig;
  performanceMode?: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCloseOtherTabs?: (keepTabId: string) => void;
  onReorderTab?: (tabId: string, direction: -1 | 1) => void;
  onOpenUploadedFiles: (files: FileList | File[]) => void;
  onOpenAssetAsTab: (asset: Asset) => void;
  onInsertWordText?: (plainText: string, fileName: string) => void;
  onInsertExcelCells?: (rows: string[][], sheetName: string) => void;
  onInsertImageToCanvas?: (asset: Asset) => void;
  onRegisterUndoBridge?: (bridge: PdfUndoBridge | null) => void;
  onCloseViewer?: () => void;
  onToggleToolsCollapsed?: () => void;
  onToggleGroup?: (group: keyof ReferenceVisibleGroups) => void;
  onChangePageLayout?: (layout: ReferencePageLayout) => void;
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

interface PaneCommonProps {
  toolsCollapsed: boolean;
  peekingTools: boolean;
  visibleGroups: ReferenceVisibleGroups;
  tabs: ReferenceTab[];
  activeTabId: string | null;
  onSelectTab: (tabId: string) => void;
  onOpenFilePicker: () => void;
  onCloseActiveTab: () => void;
  onToggleToolsCollapsed?: () => void;
  onToggleGroup?: (group: keyof ReferenceVisibleGroups) => void;
}

function buildNonPdfPanelItems(
  extra: ContextMenuEntry[],
  opts: PaneCommonProps,
): ContextMenuEntry[] {
  const switchFileItems: ContextMenuEntry[] = opts.tabs.map((t) => ({
    type: 'action',
    id: `np-switch-${t.id}`,
    label: t.fileName,
    role: 'menuitemradio',
    checked: t.id === opts.activeTabId,
    onSelect: () => opts.onSelectTab(t.id),
  }));
  return [
    ...extra,
    ...(extra.length > 0 ? [{ type: 'separator' as const, id: 'np-sep-1' }] : []),
    {
      type: 'action',
      id: 'np-open-file',
      label: 'Open file…',
      icon: <FilePlus className="h-3.5 w-3.5" />,
      onSelect: opts.onOpenFilePicker,
    },
    ...(switchFileItems.length > 0
      ? [
          {
            type: 'submenu' as const,
            id: 'np-switch-file',
            label: 'Switch file',
            items: switchFileItems,
          },
        ]
      : []),
    {
      type: 'action',
      id: 'np-close-file',
      label: 'Close file',
      icon: <FileX className="h-3.5 w-3.5" />,
      onSelect: opts.onCloseActiveTab,
    },
    { type: 'separator', id: 'np-sep-2' },
    {
      type: 'action',
      id: 'np-toggle-focus',
      label: opts.toolsCollapsed ? 'Show tools' : 'Hide tools',
      icon: opts.toolsCollapsed ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />,
      shortcut: 'Alt+R',
      disabled: !opts.onToggleToolsCollapsed,
      onSelect: () => opts.onToggleToolsCollapsed?.(),
    },
    {
      type: 'submenu',
      id: 'np-groups',
      label: 'Show in reference panel',
      items: [
        {
          type: 'action',
          id: 'np-grp-fileTabs',
          label: 'File tabs',
          role: 'menuitemcheckbox',
          checked: opts.visibleGroups.fileTabs,
          keepOpen: true,
          onSelect: () => opts.onToggleGroup?.('fileTabs'),
        },
        {
          type: 'action',
          id: 'np-grp-pageBar',
          label: 'Toolbar',
          role: 'menuitemcheckbox',
          checked: opts.visibleGroups.pageBar,
          keepOpen: true,
          onSelect: () => opts.onToggleGroup?.('pageBar'),
        },
      ],
    },
  ];
}

const ImageReferencePane: React.FC<
  {
    assetId: string;
    fileName: string;
    onInsertImageToCanvas?: (asset: Asset) => void;
    isReadOnly: boolean;
  } & PaneCommonProps
> = ({
  assetId,
  fileName,
  onInsertImageToCanvas,
  isReadOnly,
  toolsCollapsed,
  peekingTools,
  visibleGroups,
  tabs,
  activeTabId,
  onSelectTab,
  onOpenFilePicker,
  onCloseActiveTab,
  onToggleToolsCollapsed,
  onToggleGroup,
}) => {
  const { openMenu, registerArea } = useContextMenu();
  const { asset, url: objectUrl, loading, missing } = useAssetResource(assetId);
  const [zoom, setZoom] = useState(1);
  const [rotationDeg, setRotationDeg] = useState(0);

  const buildImageItems = useCallback((): ContextMenuEntry[] => {
    const paneExtra: ContextMenuEntry[] = [
      {
        type: 'action',
        id: 'img-zoom-in',
        label: 'Zoom in',
        icon: <ZoomIn className="h-3.5 w-3.5" />,
        onSelect: () => setZoom((z) => Math.min(4, Math.round((z + 0.25) * 100) / 100)),
      },
      {
        type: 'action',
        id: 'img-zoom-out',
        label: 'Zoom out',
        icon: <ZoomOut className="h-3.5 w-3.5" />,
        onSelect: () => setZoom((z) => Math.max(0.25, Math.round((z - 0.25) * 100) / 100)),
      },
      {
        type: 'action',
        id: 'img-zoom-100',
        label: 'Reset zoom (100%)',
        onSelect: () => setZoom(1),
      },
      {
        type: 'action',
        id: 'img-rotate-90',
        label: 'Rotate 90°',
        icon: <RotateCw className="h-3.5 w-3.5" />,
        onSelect: () => setRotationDeg((r) => (r + 90) % 360),
      },
      ...(onInsertImageToCanvas && !isReadOnly && asset
        ? [
            {
              type: 'action' as const,
              id: 'img-insert-canvas',
              label: 'Insert copy onto canvas',
              onSelect: () => onInsertImageToCanvas(asset),
            },
          ]
        : []),
      ...(asset
        ? [
            {
              type: 'action' as const,
              id: 'img-download',
              label: 'Download',
              icon: <Download className="h-3.5 w-3.5" />,
              onSelect: () => triggerBlobDownload(asset.data, fileName),
            },
          ]
        : []),
    ];
    return buildNonPdfPanelItems(paneExtra, {
      toolsCollapsed,
      peekingTools,
      visibleGroups,
      tabs,
      activeTabId,
      onSelectTab,
      onOpenFilePicker,
      onCloseActiveTab,
      onToggleToolsCollapsed,
      onToggleGroup,
    });
  }, [
    activeTabId,
    asset,
    fileName,
    isReadOnly,
    onCloseActiveTab,
    onInsertImageToCanvas,
    onOpenFilePicker,
    onSelectTab,
    onToggleGroup,
    onToggleToolsCollapsed,
    peekingTools,
    tabs,
    toolsCollapsed,
    visibleGroups,
  ]);

  useEffect(() => {
    return registerArea('reference-panel', (x, y, source) => ({
      areaId: 'reference-panel',
      areaTitle: 'Reference panel',
      subtitle: fileName,
      x,
      y,
      source,
      items: buildImageItems(),
    }));
  }, [buildImageItems, fileName, registerArea]);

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

  const showToolbar = (!toolsCollapsed && visibleGroups.pageBar) || peekingTools;

  return (
    <div
      data-context-area="reference-panel"
      onContextMenu={(e) => {
        if (isNativeEditableContextTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        openMenu({
          areaId: 'reference-panel',
          areaTitle: 'Reference panel',
          subtitle: fileName,
          x: e.clientX,
          y: e.clientY,
          source: 'mouse',
          items: buildImageItems(),
        });
      }}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--ink-desk)]"
    >
      {showToolbar && (() => {
        const imageItems: OverflowBarItem[] = [
          {
            id: 'image-zoom',
            label: 'Zoom',
            priority: 2,
            canOverflow: true,
            render: () => (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.25, Math.round((z - 0.2) * 100) / 100))}
                  title="Zoom out"
                  aria-label="Zoom out image"
                  className="ink-bar-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[44px] shrink-0 text-center tabular-nums font-medium">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.2) * 100) / 100))}
                  title="Zoom in"
                  aria-label="Zoom in image"
                  className="ink-bar-btn rounded border border-[var(--ink-border)] p-1 hover:border-[var(--ink-accent)]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="ink-bar-btn rounded border border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)]"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>100%</span>
                </button>
              </div>
            ),
          },
          {
            id: 'image-rotate',
            label: 'Rotate',
            priority: 1,
            canOverflow: true,
            render: () => (
              <button
                type="button"
                onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                title="Rotate 90°"
                className="ink-bar-btn rounded border border-[var(--ink-border)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--ink-accent)]"
              >
                <RotateCw className="h-3 w-3" />
                <span>Rotate ({rotationDeg}°)</span>
              </button>
            ),
          },
        ];

        return (
          <OverflowBar
            barId="reference-image-bar"
            ariaLabel="Image reference tools"
            items={imageItems}
            moreButtonClassName="ink-bar-btn rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
            gapPx={6}
            measureKey={`${rotationDeg}-${Math.round(zoom * 100)}-${Boolean(onInsertImageToCanvas && !isReadOnly)}`}
            rightCluster={
              <div className="flex shrink-0 items-center gap-1.5">
                {onInsertImageToCanvas && !isReadOnly && (
                  <button
                    type="button"
                    onClick={() => onInsertImageToCanvas(asset)}
                    className="ink-bar-btn rounded-md border border-[var(--ink-accent)]/45 px-2.5 py-1 text-[11px] font-medium text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/10"
                  >
                    <span>Insert copy onto canvas</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(asset.data, fileName)}
                  className="ink-bar-btn rounded border border-[var(--ink-border)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
              </div>
            }
            className={
              peekingTools && toolsCollapsed
                ? 'absolute inset-x-0 top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 text-xs shadow-lg'
                : 'shrink-0 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 text-xs'
            }
          />
        );
      })()}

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

const WordReferencePane: React.FC<
  {
    assetId: string;
    fileName: string;
    isReadOnly: boolean;
    onInsertWordText?: (plainText: string, fileName: string) => void;
  } & PaneCommonProps
> = ({
  assetId,
  fileName,
  isReadOnly,
  onInsertWordText,
  toolsCollapsed,
  peekingTools,
  visibleGroups,
  tabs,
  activeTabId,
  onSelectTab,
  onOpenFilePicker,
  onCloseActiveTab,
  onToggleToolsCollapsed,
  onToggleGroup,
}) => {
  const { openMenu, registerArea } = useContextMenu();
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

  const buildWordItems = useCallback((): ContextMenuEntry[] => {
    const selText = window.getSelection()?.toString().trim() ?? '';
    const extra: ContextMenuEntry[] = [
      ...(selText
        ? [
            {
              type: 'action' as const,
              id: 'word-copy-sel',
              label: 'Copy selected text',
              icon: <Copy className="h-3.5 w-3.5" />,
              onSelect: () => void copyTextToClipboard(selText),
            },
          ]
        : []),
      ...(onInsertWordText && !isReadOnly && preview && preview.plainText.length > 0
        ? [
            {
              type: 'action' as const,
              id: 'word-insert-canvas',
              label: 'Insert text into canvas',
              icon: <Type className="h-3.5 w-3.5" />,
              onSelect: () => onInsertWordText(preview.plainText, fileName),
            },
          ]
        : []),
      ...(asset
        ? [
            {
              type: 'action' as const,
              id: 'word-download',
              label: 'Download',
              icon: <Download className="h-3.5 w-3.5" />,
              onSelect: () => triggerBlobDownload(asset.data, fileName),
            },
          ]
        : []),
    ];
    return buildNonPdfPanelItems(extra, {
      toolsCollapsed,
      peekingTools,
      visibleGroups,
      tabs,
      activeTabId,
      onSelectTab,
      onOpenFilePicker,
      onCloseActiveTab,
      onToggleToolsCollapsed,
      onToggleGroup,
    });
  }, [
    activeTabId,
    asset,
    fileName,
    isReadOnly,
    onCloseActiveTab,
    onInsertWordText,
    onOpenFilePicker,
    onSelectTab,
    onToggleGroup,
    onToggleToolsCollapsed,
    peekingTools,
    preview,
    tabs,
    toolsCollapsed,
    visibleGroups,
  ]);

  useEffect(() => {
    return registerArea('reference-panel', (x, y, source) => ({
      areaId: 'reference-panel',
      areaTitle: 'Reference panel',
      subtitle: fileName,
      x,
      y,
      source,
      items: buildWordItems(),
    }));
  }, [buildWordItems, fileName, registerArea]);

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

  const showToolbar = (!toolsCollapsed && visibleGroups.pageBar) || peekingTools;

  return (
    <div
      data-context-area="reference-panel"
      onContextMenu={(e) => {
        if (isNativeEditableContextTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        openMenu({
          areaId: 'reference-panel',
          areaTitle: 'Reference panel',
          subtitle: fileName,
          x: e.clientX,
          y: e.clientY,
          source: 'mouse',
          items: buildWordItems(),
        });
      }}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--ink-desk)]"
    >
      {showToolbar && (
        <OverflowBar
          barId="reference-word-bar"
          ariaLabel="Word document reference tools"
          moreButtonClassName="ink-bar-btn rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
          measureKey={`${asset?.size ?? 0}-${Boolean(onInsertWordText && !isReadOnly && preview.plainText.length > 0)}`}
          items={[
            {
              id: 'word-meta',
              label: 'Document info',
              priority: 1,
              canOverflow: true,
              render: () => (
                <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">
                    Formatting simplified
                  </span>
                  <span className="shrink-0 text-[var(--ink-text-muted)]">
                    {asset ? formatBytes(asset.size) : ''}
                  </span>
                </div>
              ),
            },
          ]}
          rightCluster={
            <div className="flex shrink-0 items-center gap-2">
              {onInsertWordText && !isReadOnly && preview.plainText.length > 0 && (
                <button
                  type="button"
                  onClick={() => onInsertWordText(preview.plainText, fileName)}
                  className="ink-bar-btn rounded-md bg-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  <Type className="h-3.5 w-3.5" />
                  <span>Insert text into canvas</span>
                </button>
              )}
              {asset && (
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(asset.data, fileName)}
                  className="ink-bar-btn rounded border border-[var(--ink-border)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
              )}
            </div>
          }
          className={
            peekingTools && toolsCollapsed
              ? 'absolute inset-x-0 top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-xs shadow-lg'
              : 'shrink-0 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-xs'
          }
        />
      )}

      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-6">
        <div className="mx-auto max-w-5xl 2xl:max-w-6xl rounded-xl border border-[var(--ink-border)] bg-white p-5 sm:p-7 text-sm text-slate-900 shadow-sm">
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

const ExcelReferencePane: React.FC<
  {
    assetId: string;
    fileName: string;
    isReadOnly: boolean;
    onInsertExcelCells?: (rows: string[][], sheetName: string) => void;
  } & PaneCommonProps
> = ({
  assetId,
  fileName,
  isReadOnly,
  onInsertExcelCells,
  toolsCollapsed,
  peekingTools,
  visibleGroups,
  tabs,
  activeTabId,
  onSelectTab,
  onOpenFilePicker,
  onCloseActiveTab,
  onToggleToolsCollapsed,
  onToggleGroup,
}) => {
  const { openMenu, registerArea } = useContextMenu();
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

  const buildExcelItems = useCallback((): ContextMenuEntry[] => {
    const extra: ContextMenuEntry[] = [
      {
        type: 'action',
        id: 'xls-select-all',
        label: 'Select all cells',
        disabled: !currentSheet || currentSheet.rows.length === 0,
        onSelect: () => {
          if (!currentSheet || currentSheet.rows.length === 0) return;
          const cols = Math.max(1, ...currentSheet.rows.map((r) => r.length));
          setSelAnchor({ r: 0, c: 0 });
          setSelFocus({ r: currentSheet.rows.length - 1, c: cols - 1 });
        },
      },
      ...(selectedRowsData.length > 0
        ? [
            {
              type: 'action' as const,
              id: 'xls-copy-cells',
              label: 'Copy selection (TSV)',
              icon: <Copy className="h-3.5 w-3.5" />,
              onSelect: () =>
                void copyTextToClipboard(
                  selectedRowsData.map((r) => r.join('\t')).join('\n'),
                ),
            },
          ]
        : []),
      ...(onInsertExcelCells && !isReadOnly && currentSheet && selectedRowsData.length > 0
        ? [
            {
              type: 'action' as const,
              id: 'xls-insert-table',
              label: 'Insert selection as table',
              icon: <Table2 className="h-3.5 w-3.5" />,
              onSelect: () => onInsertExcelCells(selectedRowsData, currentSheet.name),
            },
          ]
        : []),
      ...(asset
        ? [
            {
              type: 'action' as const,
              id: 'xls-download',
              label: 'Download',
              icon: <Download className="h-3.5 w-3.5" />,
              onSelect: () => triggerBlobDownload(asset.data, fileName),
            },
          ]
        : []),
    ];
    return buildNonPdfPanelItems(extra, {
      toolsCollapsed,
      peekingTools,
      visibleGroups,
      tabs,
      activeTabId,
      onSelectTab,
      onOpenFilePicker,
      onCloseActiveTab,
      onToggleToolsCollapsed,
      onToggleGroup,
    });
  }, [
    activeTabId,
    asset,
    currentSheet,
    fileName,
    isReadOnly,
    onCloseActiveTab,
    onInsertExcelCells,
    onOpenFilePicker,
    onSelectTab,
    onToggleGroup,
    onToggleToolsCollapsed,
    peekingTools,
    selectedRowsData,
    tabs,
    toolsCollapsed,
    visibleGroups,
  ]);

  useEffect(() => {
    return registerArea('reference-panel', (x, y, source) => ({
      areaId: 'reference-panel',
      areaTitle: 'Reference panel',
      subtitle: fileName,
      x,
      y,
      source,
      items: buildExcelItems(),
    }));
  }, [buildExcelItems, fileName, registerArea]);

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

  const showToolbar = (!toolsCollapsed && visibleGroups.pageBar) || peekingTools;

  return (
    <div
      data-context-area="reference-panel"
      onContextMenu={(e) => {
        if (isNativeEditableContextTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        openMenu({
          areaId: 'reference-panel',
          areaTitle: 'Reference panel',
          subtitle: fileName,
          x: e.clientX,
          y: e.clientY,
          source: 'mouse',
          items: buildExcelItems(),
        });
      }}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--ink-desk)]"
    >
      {showToolbar && (
        <OverflowBar
          barId="reference-excel-bar"
          ariaLabel="Spreadsheet reference tools"
          moreButtonClassName="ink-bar-btn rounded border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
          measureKey={`${preview.sheets.length}-${sheetIdx}-${selectedRowsData.length}`}
          items={preview.sheets.map((s, idx) => ({
            id: `sheet-${idx}`,
            label: s.name,
            priority: idx === sheetIdx ? 100 : preview.sheets.length - idx,
            canOverflow: idx !== sheetIdx,
            render: () => (
              <button
                type="button"
                onClick={() => {
                  setSheetIdx(idx);
                  setSelAnchor({ r: 0, c: 0 });
                  setSelFocus({
                    r: Math.min(s.rows.length - 1, 9),
                    c: Math.min((s.rows[0]?.length ?? 1) - 1, 5),
                  });
                }}
                className={`ink-bar-btn rounded-md border px-2.5 py-1 text-xs font-medium ${
                  idx === sheetIdx
                    ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10 text-[var(--ink-accent)]'
                    : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)] text-[var(--ink-text-muted)]'
                }`}
              >
                <span>{s.name}</span>
              </button>
            ),
          }))}
          rightCluster={
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (currentSheet.rows.length === 0) return;
                  const cols = Math.max(1, ...currentSheet.rows.map((r) => r.length));
                  setSelAnchor({ r: 0, c: 0 });
                  setSelFocus({ r: currentSheet.rows.length - 1, c: cols - 1 });
                }}
                className="ink-bar-btn rounded border border-[var(--ink-border)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
              >
                <span>Select all</span>
              </button>
              {onInsertExcelCells && !isReadOnly && selectedRowsData.length > 0 && (
                <button
                  type="button"
                  onClick={() => onInsertExcelCells(selectedRowsData, currentSheet.name)}
                  className="ink-bar-btn rounded-md bg-[var(--ink-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span>Insert selection as table</span>
                </button>
              )}
              {asset && (
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(asset.data, fileName)}
                  className="ink-bar-btn rounded border border-[var(--ink-border)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
              )}
            </div>
          }
          className={
            peekingTools && toolsCollapsed
              ? 'absolute inset-x-0 top-0 z-30 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-xs shadow-lg'
              : 'shrink-0 border-b border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-xs'
          }
        />
      )}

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
  toolsCollapsed = false,
  visibleGroups = DEFAULT_VISIBLE_GROUPS,
  pageLayout = 'continuous',
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onReorderTab,
  onOpenUploadedFiles,
  onOpenAssetAsTab,
  onInsertWordText,
  onInsertExcelCells,
  onInsertImageToCanvas,
  onRegisterUndoBridge,
  onCloseViewer,
  onToggleToolsCollapsed,
  onToggleGroup,
  onChangePageLayout,
  writingFeel,
  performanceMode,
}) => {
  const { openMenu } = useContextMenu();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryAssets, setLibraryAssets] = useState<Asset[]>([]);
  const [peekingTools, setPeekingTools] = useState(false);
  const peekTimerRef = useRef<number | null>(null);
  const tabLongPressRef = useRef<number | null>(null);
  const tabTouchOriginRef = useRef<{ x: number; y: number } | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null,
    [activeTabId, tabs],
  );

  // Stop peeking automatically if user un-collapses tools
  useEffect(() => {
    if (!toolsCollapsed) setPeekingTools(false);
  }, [toolsCollapsed]);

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

  const openFileTabMenu = useCallback(
    (tab: ReferenceTab, index: number, x: number, y: number, source: ContextMenuInputSource) => {
      openMenu({
        areaId: 'reference-panel',
        areaTitle: 'Reference panel',
        subtitle: `Tab · ${tab.fileName}`,
        x,
        y,
        source,
        items: [
          {
            type: 'action',
            id: 'reftab-close',
            label: 'Close',
            icon: <X className="h-3.5 w-3.5" />,
            onSelect: () => onCloseTab(tab.id),
          },
          {
            type: 'action',
            id: 'reftab-close-others',
            label: 'Close others',
            disabled: tabs.length <= 1 || !onCloseOtherTabs,
            onSelect: () => onCloseOtherTabs?.(tab.id),
          },
          { type: 'separator', id: 'reftab-sep' },
          {
            type: 'action',
            id: 'reftab-move-left',
            label: 'Move left',
            icon: <ArrowLeft className="h-3.5 w-3.5" />,
            disabled: index === 0 || !onReorderTab,
            onSelect: () => onReorderTab?.(tab.id, -1),
          },
          {
            type: 'action',
            id: 'reftab-move-right',
            label: 'Move right',
            icon: <ArrowRight className="h-3.5 w-3.5" />,
            disabled: index >= tabs.length - 1 || !onReorderTab,
            onSelect: () => onReorderTab?.(tab.id, 1),
          },
        ],
      });
    },
    [onCloseOtherTabs, onCloseTab, onReorderTab, openMenu, tabs.length],
  );

  const clearTabLongPress = () => {
    if (tabLongPressRef.current !== null) {
      window.clearTimeout(tabLongPressRef.current);
      tabLongPressRef.current = null;
    }
    tabTouchOriginRef.current = null;
  };

  const showFileTabsBar = (!toolsCollapsed && visibleGroups.fileTabs) || (toolsCollapsed && peekingTools);

  const paneCommon: PaneCommonProps = {
    toolsCollapsed,
    peekingTools,
    visibleGroups,
    tabs,
    activeTabId: activeTab?.id ?? null,
    onSelectTab,
    onOpenFilePicker: () => fileInputRef.current?.click(),
    onCloseActiveTab: () => {
      if (activeTab) onCloseTab(activeTab.id);
    },
    onToggleToolsCollapsed,
    onToggleGroup,
  };

  return (
    <section
      aria-label="Reference and PDF Viewer"
      onMouseLeave={() => {
        if (peekTimerRef.current !== null) {
          window.clearTimeout(peekTimerRef.current);
          peekTimerRef.current = null;
        }
        if (peekingTools) setPeekingTools(false);
      }}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--ink-desk)] text-[var(--ink-text)]"
    >
      {/* Hidden file picker always mounted for context menu Open file… */}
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

      {/* Reference Focus View faint edge handle (top edge; tap toggles collapse, hover peeks tools overlay) */}
      {onToggleToolsCollapsed && (
        <div
          onMouseEnter={() => {
            if (toolsCollapsed) {
              if (peekTimerRef.current !== null) window.clearTimeout(peekTimerRef.current);
              setPeekingTools(true);
            }
          }}
          className="pointer-events-none absolute inset-x-0 top-0 z-40 flex justify-center"
        >
          <button
            type="button"
            onClick={() => {
              setPeekingTools(false);
              onToggleToolsCollapsed();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            title={
              toolsCollapsed
                ? 'Show reference tools (Alt+R) — hover to peek'
                : 'Hide reference tools (Alt+R)'
            }
            aria-label={toolsCollapsed ? 'Show reference tools' : 'Hide reference tools'}
            aria-expanded={!toolsCollapsed}
            className="pointer-events-auto flex min-h-[28px] min-w-[84px] items-start justify-center rounded-b-lg pt-0.5 opacity-60 transition-opacity hover:opacity-100 focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)]"
          >
            <span
              className={`h-1 w-14 rounded-full transition-colors ${
                toolsCollapsed
                  ? 'bg-[var(--ink-accent)]/60 shadow-xs'
                  : 'bg-slate-400/40 hover:bg-slate-500/70'
              }`}
            />
          </button>
        </div>
      )}

      {/* Reference File Tabs Bar */}
      {showFileTabsBar && (
        <div
          className={
            toolsCollapsed && peekingTools
              ? 'relative z-35 flex shrink-0 items-center gap-1.5 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)]/95 px-3 py-1.5 text-xs shadow-md'
              : 'flex shrink-0 items-center gap-1.5 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 py-1.5 text-xs'
          }
        >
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
            {tabs.map((tab, idx) => {
              const active = activeTab?.id === tab.id;
              return (
                <div
                  key={tab.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openFileTabMenu(tab, idx, e.clientX, e.clientY, 'mouse');
                  }}
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    if (!t) return;
                    clearTabLongPress();
                    tabTouchOriginRef.current = { x: t.clientX, y: t.clientY };
                    tabLongPressRef.current = window.setTimeout(() => {
                      openFileTabMenu(tab, idx, t.clientX, t.clientY, 'touch');
                      clearTabLongPress();
                    }, 500);
                  }}
                  onTouchMove={(e) => {
                    const t = e.touches[0];
                    if (!t || !tabTouchOriginRef.current) return;
                    if (
                      Math.hypot(
                        t.clientX - tabTouchOriginRef.current.x,
                        t.clientY - tabTouchOriginRef.current.y,
                      ) > 8
                    ) {
                      clearTabLongPress();
                    }
                  }}
                  onTouchEnd={clearTabLongPress}
                  onTouchCancel={clearTabLongPress}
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
      )}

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
          tabs={tabs}
          activeTabId={activeTab.id}
          toolsCollapsed={toolsCollapsed}
          visibleGroups={visibleGroups}
          pageLayout={pageLayout}
          peekingTools={peekingTools}
          onSelectTab={onSelectTab}
          onOpenFilePicker={() => fileInputRef.current?.click()}
          onCloseActiveTab={() => onCloseTab(activeTab.id)}
          onToggleToolsCollapsed={onToggleToolsCollapsed}
          onToggleGroup={onToggleGroup}
          onChangePageLayout={onChangePageLayout}
          onRegisterUndoBridge={onRegisterUndoBridge}
          writingFeel={writingFeel}
          performanceMode={performanceMode}
        />
      ) : activeTab.kind === 'image' ? (
        <ImageReferencePane
          key={activeTab.assetId}
          assetId={activeTab.assetId}
          fileName={activeTab.fileName}
          isReadOnly={isReadOnly}
          onInsertImageToCanvas={onInsertImageToCanvas}
          {...paneCommon}
        />
      ) : activeTab.kind === 'docx' ? (
        <WordReferencePane
          key={activeTab.assetId}
          assetId={activeTab.assetId}
          fileName={activeTab.fileName}
          isReadOnly={isReadOnly}
          onInsertWordText={onInsertWordText}
          {...paneCommon}
        />
      ) : (
        <ExcelReferencePane
          key={activeTab.assetId}
          assetId={activeTab.assetId}
          fileName={activeTab.fileName}
          isReadOnly={isReadOnly}
          onInsertExcelCells={onInsertExcelCells}
          {...paneCommon}
        />
      )}
    </section>
  );
};
