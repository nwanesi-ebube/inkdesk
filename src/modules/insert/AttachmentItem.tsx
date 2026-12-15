import React, { useRef } from 'react';
import {
  Download,
  Eye,
  File,
  FileSpreadsheet,
  FileText,
  GripHorizontal,
  Layers,
  Presentation,
  Trash2,
} from 'lucide-react';
import type { ActiveCanvasTool, AttachmentElement, Point2D } from '../../types/inkdesk';
import { formatBytes, triggerBlobDownload, useAssetResource } from '../storage/assetManager';
import { classifyDocumentFile } from './documentParsers';
import { isSecondaryOrBarrelPointerDown } from '../contextMenu';

interface AttachmentItemProps {
  element: AttachmentElement;
  zoom: number;
  activeTool: ActiveCanvasTool;
  isSelected: boolean;
  isReadOnly: boolean;
  snapToGrid: boolean;
  gridSize: number;
  onSelect: (id: string, additive: boolean) => void;
  onPreviewAttachment: (el: AttachmentElement) => void;
  onInsertPdfAsPrintouts: (el: AttachmentElement) => void;
  onUpdatePosition: (orig: AttachmentElement, nextPos: Point2D) => void;
  onDelete: (el: AttachmentElement) => void;
}

export const AttachmentItem: React.FC<AttachmentItemProps> = ({
  element,
  zoom,
  activeTool,
  isSelected,
  isReadOnly,
  snapToGrid,
  gridSize,
  onSelect,
  onPreviewAttachment,
  onInsertPdfAsPrintouts,
  onUpdatePosition,
  onDelete,
}) => {
  const { asset } = useAssetResource(element.assetId);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origPos: Point2D;
    curPos: Point2D;
    moved: boolean;
  } | null>(null);

  const kind = classifyDocumentFile({ name: element.fileName, type: element.mimeType });
  const isInteractive = activeTool === 'select' || activeTool === 'text';

  const canPreview = kind === 'pdf' || kind === 'docx' || kind === 'xlsx';
  const isPowerPoint = kind === 'ppt';

  const startMove = (e: React.PointerEvent) => {
    if (isSecondaryOrBarrelPointerDown(e)) return;
    if (isReadOnly || !isInteractive) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPos: { ...element.position },
      curPos: { ...element.position },
      moved: false,
    };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const ds = dragRef.current;
    if (!ds || !cardRef.current) return;
    e.stopPropagation();
    const dx = (e.clientX - ds.startX) / zoom;
    const dy = (e.clientY - ds.startY) / zoom;
    if (Math.hypot(dx, dy) > 1.5) ds.moved = true;
    const snap = (v: number) => (snapToGrid ? Math.round(v / gridSize) * gridSize : v);
    ds.curPos = {
      x: Math.max(0, snap(ds.origPos.x + dx)),
      y: Math.max(0, snap(ds.origPos.y + dy)),
    };
    cardRef.current.style.left = `${ds.curPos.x}px`;
    cardRef.current.style.top = `${ds.curPos.y}px`;
  };

  const endMove = (e: React.PointerEvent) => {
    const ds = dragRef.current;
    if (!ds) return;
    e.stopPropagation();
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (ds.moved) {
      onUpdatePosition(element, ds.curPos);
    }
  };

  const renderIcon = () => {
    if (kind === 'pdf') return <FileText className="h-5 w-5 text-rose-600" />;
    if (kind === 'docx' || kind === 'doc') return <FileText className="h-5 w-5 text-blue-600" />;
    if (kind === 'xlsx' || kind === 'xls') return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />;
    if (kind === 'ppt') return <Presentation className="h-5 w-5 text-orange-600" />;
    return <File className="h-5 w-5 text-slate-600" />;
  };

  const kindLabel =
    kind === 'pdf'
      ? 'PDF Document'
      : kind === 'docx'
        ? 'Word Document (.docx)'
        : kind === 'doc'
          ? 'Word Document (.doc)'
          : kind === 'xlsx'
            ? 'Excel Workbook (.xlsx)'
            : kind === 'xls'
              ? 'Excel Workbook (.xls)'
              : kind === 'ppt'
                ? 'Presentation'
                : 'File Attachment';

  return (
    <div
      ref={cardRef}
      data-object-id={element.id}
      onPointerDown={(e) => {
        if (isSecondaryOrBarrelPointerDown(e)) return;
        if (!isInteractive) return;
        e.stopPropagation();
        onSelect(element.id, e.shiftKey);
      }}
      style={{
        left: `${element.position.x}px`,
        top: `${element.position.y}px`,
        width: `${element.size.width}px`,
        minHeight: `${element.size.height}px`,
        pointerEvents: isInteractive ? 'auto' : 'none',
      }}
      className={`absolute flex flex-col justify-between rounded-xl border bg-[var(--ink-surface)] p-2.5 text-xs text-[var(--ink-text)] shadow-sm transition-shadow ${
        isSelected && isInteractive
          ? 'border-[var(--ink-accent)] ring-2 ring-[var(--ink-accent)]/40 shadow-md'
          : 'border-[var(--ink-border)]'
      }`}
    >
      <div
        onPointerDown={startMove}
        onPointerMove={moveDrag}
        onPointerUp={endMove}
        onPointerCancel={endMove}
        className={`flex items-start gap-2.5 ${
          isInteractive && !isReadOnly ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ink-surface-muted)]">
          {renderIcon()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            {isInteractive && !isReadOnly && (
              <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--ink-text-muted)]" />
            )}
            <p className="truncate font-semibold" title={element.fileName}>
              {element.fileName}
            </p>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--ink-text-muted)]">
            {kindLabel} • {formatBytes(element.byteSize || asset?.size || 0)}
          </p>
        </div>

        {isInteractive && !isReadOnly && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(element);
            }}
            title="Delete attachment"
            aria-label={`Delete ${element.fileName}`}
            className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-red-500/15 hover:text-[var(--ink-danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isPowerPoint && (
        <p className="mt-2 rounded bg-orange-50 px-2 py-1 text-[11px] text-orange-800 dark:bg-orange-950/50 dark:text-orange-200">
          Tip: Save slides as PDF in order to insert pages and write on them.
        </p>
      )}

      {(kind === 'doc' || kind === 'xls') && (
        <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          Save this older format as {kind === 'doc' ? '.docx' : '.xlsx'} or PDF to preview inside Inkdesk.
        </p>
      )}

      {isInteractive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--ink-border)] pt-2"
        >
          {canPreview && (
            <button
              type="button"
              onClick={() => onPreviewAttachment(element)}
              className="inline-flex items-center gap-1 rounded border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)]"
            >
              <Eye className="h-3 w-3" />
              <span>Preview</span>
            </button>
          )}
          {kind === 'pdf' && !isReadOnly && (
            <button
              type="button"
              onClick={() => onInsertPdfAsPrintouts(element)}
              className="inline-flex items-center gap-1 rounded border border-[var(--ink-accent)]/40 bg-[var(--ink-accent)]/10 px-2 py-1 text-[11px] font-medium text-[var(--ink-accent)] hover:bg-[var(--ink-accent)]/20"
            >
              <Layers className="h-3 w-3" />
              <span>Insert pages</span>
            </button>
          )}
          <button
            type="button"
            disabled={!asset}
            onClick={() => {
              if (asset) triggerBlobDownload(asset.data, element.fileName);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded border border-[var(--ink-border)] px-2 py-1 text-[11px] font-medium hover:border-[var(--ink-accent)] disabled:opacity-40"
          >
            <Download className="h-3 w-3" />
            <span>Download</span>
          </button>
        </div>
      )}
    </div>
  );
};
