import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FileUp,
  UploadCloud,
  X,
} from 'lucide-react';
import { importNotebookBackupZip, type BackupImportResult } from './backupService';

export interface ImportOutcomeItem {
  id: string;
  fileName: string;
  ok: boolean;
  message: string;
}

interface ImportModalProps {
  open: boolean;
  isReadOnly: boolean;
  onClose: () => void;
  onBackupImported: (result: BackupImportResult) => void;
  onImportDocumentOrMedia: (file: File) => Promise<{ ok: boolean; message: string }>;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  open,
  isReadOnly,
  onClose,
  onBackupImported,
  onImportDocumentOrMedia,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; label: string } | null>(null);
  const [outcomes, setOutcomes] = useState<ImportOutcomeItem[]>([]);

  if (!open) return null;

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0 || isReadOnly) return;
    setBusy(true);
    const nextOutcomes: ImportOutcomeItem[] = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.inkdesk') || lower.endsWith('.zip')) {
        try {
          const result = await importNotebookBackupZip(file, (percent, label) =>
            setProgress({ percent, label }),
          );
          onBackupImported(result);
          nextOutcomes.push({
            id: crypto.randomUUID(),
            fileName: file.name,
            ok: true,
            message: `Imported notebook copy “${result.notebook.title}” (${result.counts.sections} sections, ${result.counts.pages} pages, ${result.counts.assets} assets).`,
          });
        } catch (err) {
          nextOutcomes.push({
            id: crypto.randomUUID(),
            fileName: file.name,
            ok: false,
            message:
              err instanceof Error
                ? err.message
                : `Could not import backup “${file.name}”.`,
          });
        }
      } else {
        setProgress({ percent: 45, label: `Importing ${file.name}…` });
        try {
          const res = await onImportDocumentOrMedia(file);
          nextOutcomes.push({
            id: crypto.randomUUID(),
            fileName: file.name,
            ok: res.ok,
            message: res.message,
          });
        } catch (err) {
          nextOutcomes.push({
            id: crypto.randomUUID(),
            fileName: file.name,
            ok: false,
            message:
              err instanceof Error ? err.message : `Could not import “${file.name}”.`,
          });
        }
      }
    }

    setOutcomes((prev) => [...nextOutcomes, ...prev]);
    setProgress(null);
    setBusy(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold">
              Import Backup or Files
            </h2>
            <p className="text-xs text-[var(--ink-text-muted)]">
              Restore a <code>.inkdesk</code> notebook backup as a new copy, or import PDFs, images, Word, Excel, PowerPoint, audio, and video.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-1.5 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files.length > 0) {
                void processFiles(e.dataTransfer.files);
              }
            }}
            className={`flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              dragging
                ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/10'
                : 'border-[var(--ink-border)] bg-[var(--ink-surface-muted)]'
            }`}
          >
            <UploadCloud className="h-8 w-8 text-[var(--ink-accent)]" />
            <div>
              <p className="text-sm font-semibold">Drop files or .inkdesk backups here</p>
              <p className="mt-0.5 text-[11px] text-[var(--ink-text-muted)]">
                Supported: .inkdesk, PDF, PNG, JPG, WEBP, GIF, DOCX, XLSX, PPTX, MP3, WAV, OGG, MP4, WEBM
              </p>
            </div>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={busy || isReadOnly}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>{busy ? 'Importing…' : 'Choose files…'}</span>
              </button>
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".inkdesk,.zip,.pdf,.png,.jpg,.jpeg,.webp,.gif,.docx,.xlsx,.xls,.pptx,.ppt,.mp3,.wav,.ogg,.m4a,.mp4,.webm,.mov,image/*,audio/*,video/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void processFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 py-2.5 text-[11px] text-[var(--ink-text-muted)]">
            <FileArchive className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-accent)]" />
            <span>
              Importing a <code>.inkdesk</code> backup always creates a separate copy with fresh IDs and never overwrites your current notebooks.
            </span>
          </div>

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

          {outcomes.length > 0 && (
            <div className="space-y-2">
              <p className="font-semibold">Import results</p>
              <ul className="space-y-1.5">
                {outcomes.map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${
                      item.ok
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                        : 'border-[var(--ink-danger)]/40 bg-[var(--ink-danger)]/10 text-[var(--ink-danger)]'
                    }`}
                  >
                    {item.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{item.fileName}</div>
                      <div className="text-[11px] opacity-90">{item.message}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
