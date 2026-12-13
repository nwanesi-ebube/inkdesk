import React, { useEffect } from 'react';
import { BookOpen, FileText, FolderOpen, RotateCcw, Trash2, X } from 'lucide-react';
import type { Notebook, Page, Section } from '../../types/inkdesk';

interface RecycleBinModalProps {
  open: boolean;
  deletedNotebooks: Notebook[];
  deletedSections: Section[];
  deletedPages: Page[];
  allNotebooks: Notebook[];
  allSections: Section[];
  isReadOnly: boolean;
  onClose: () => void;
  onRestoreNotebook: (id: string) => void;
  onRestoreSection: (id: string) => void;
  onRestorePage: (id: string) => void;
  onPermanentDeleteNotebook: (id: string) => void;
  onPermanentDeleteSection: (id: string) => void;
  onPermanentDeletePage: (id: string) => void;
}

export const RecycleBinModal: React.FC<RecycleBinModalProps> = ({
  open,
  deletedNotebooks,
  deletedSections,
  deletedPages,
  allNotebooks,
  allSections,
  isReadOnly,
  onClose,
  onRestoreNotebook,
  onRestoreSection,
  onRestorePage,
  onPermanentDeleteNotebook,
  onPermanentDeleteSection,
  onPermanentDeletePage,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalCount =
    deletedNotebooks.length + deletedSections.length + deletedPages.length;

  const formatDate = (ts: number | null) => {
    if (!ts) return '';
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recycle-bin-title"
    >
      <div className="flex max-h-[82vh] w-full max-w-2xl flex-col rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Trash2 className="h-5 w-5 text-[var(--ink-text-muted)]" />
            <div>
              <h2 id="recycle-bin-title" className="text-base font-semibold">
                Recycle bin
              </h2>
              <p className="text-xs text-[var(--ink-text-muted)]">
                Restore deleted pages, sections, or notebooks back into your workspace.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close recycle bin"
            className="rounded-md p-1.5 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {totalCount === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--ink-border)] py-12 text-center">
              <Trash2 className="h-8 w-8 text-[var(--ink-text-muted)] opacity-60" />
              <p className="mt-3 text-sm font-medium">The Recycle bin is empty</p>
              <p className="mt-1 max-w-xs text-xs text-[var(--ink-text-muted)]">
                Deleted pages, sections, and notebooks appear here so you can restore them anytime.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {deletedPages.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-[var(--ink-text-muted)]">
                    Pages ({deletedPages.length})
                  </h3>
                  <div className="divide-y divide-[var(--ink-border)] rounded-lg border border-[var(--ink-border)]">
                    {deletedPages.map((page) => {
                      const sec = allSections.find((s) => s.id === page.sectionId);
                      const nb = sec
                        ? allNotebooks.find((n) => n.id === sec.notebookId)
                        : undefined;
                      return (
                        <div
                          key={page.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FileText className="h-4 w-4 shrink-0 text-[var(--ink-text-muted)]" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium">{page.title}</div>
                              <div className="truncate text-xs text-[var(--ink-text-muted)]">
                                {nb?.title ?? 'Notebook'} / {sec?.title ?? 'Section'} · Deleted{' '}
                                {formatDate(page.deletedAt)}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => onRestorePage(page.id)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)] disabled:opacity-40"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => onPermanentDeletePage(page.id)}
                              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10 disabled:opacity-40"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {deletedSections.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-[var(--ink-text-muted)]">
                    Sections ({deletedSections.length})
                  </h3>
                  <div className="divide-y divide-[var(--ink-border)] rounded-lg border border-[var(--ink-border)]">
                    {deletedSections.map((sec) => {
                      const nb = allNotebooks.find((n) => n.id === sec.notebookId);
                      return (
                        <div
                          key={sec.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FolderOpen className="h-4 w-4 shrink-0 text-[var(--ink-text-muted)]" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium">{sec.title}</div>
                              <div className="truncate text-xs text-[var(--ink-text-muted)]">
                                {nb?.title ?? 'Notebook'} · Deleted {formatDate(sec.deletedAt)}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => onRestoreSection(sec.id)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)] disabled:opacity-40"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => onPermanentDeleteSection(sec.id)}
                              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10 disabled:opacity-40"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {deletedNotebooks.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold text-[var(--ink-text-muted)]">
                    Notebooks ({deletedNotebooks.length})
                  </h3>
                  <div className="divide-y divide-[var(--ink-border)] rounded-lg border border-[var(--ink-border)]">
                    {deletedNotebooks.map((nb) => (
                      <div
                        key={nb.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <BookOpen className="h-4 w-4 shrink-0 text-[var(--ink-text-muted)]" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{nb.title}</div>
                            <div className="truncate text-xs text-[var(--ink-text-muted)]">
                              Deleted {formatDate(nb.deletedAt)}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => onRestoreNotebook(nb.id)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ink-border)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--ink-accent)] hover:text-[var(--ink-accent)] disabled:opacity-40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => onPermanentDeleteNotebook(nb.id)}
                            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--ink-danger)] hover:bg-[var(--ink-danger)]/10 disabled:opacity-40"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
