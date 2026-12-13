import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eraser, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              destructive
                ? 'bg-[var(--ink-danger)]/12 text-[var(--ink-danger)]'
                : 'bg-[var(--ink-accent)]/12 text-[var(--ink-accent)]'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-dialog-title" className="text-base font-semibold">
              {title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-text-muted)]">
              {message}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-sm font-medium text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)]"
          >
            Cancel
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white ${
              destructive
                ? 'bg-[var(--ink-danger)] hover:opacity-90'
                : 'bg-[var(--ink-accent)] hover:opacity-90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export type ClearScope = 'handwriting' | 'everything';

interface ClearPageDialogProps {
  open: boolean;
  pageTitle: string;
  onConfirm: (scope: ClearScope) => void;
  onCancel: () => void;
}

export const ClearPageDialog: React.FC<ClearPageDialogProps> = ({
  open,
  pageTitle,
  onConfirm,
  onCancel,
}) => {
  const [scope, setScope] = useState<ClearScope>('handwriting');

  useEffect(() => {
    if (!open) return;
    setScope('handwriting');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clear-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ink-danger)]/12 text-[var(--ink-danger)]">
            <Eraser className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="clear-dialog-title" className="text-base font-semibold">
              Clear “{pageTitle}”?
            </h2>
            <p className="mt-1 text-sm text-[var(--ink-text-muted)]">
              Your paper style stays intact, no other page is touched, and one Undo restores everything.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Choose what to clear</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--ink-border)] p-3 hover:bg-[var(--ink-surface-muted)]">
            <input
              type="radio"
              name="clear-scope"
              checked={scope === 'handwriting'}
              onChange={() => setScope('handwriting')}
              className="mt-1 accent-[var(--ink-accent)]"
            />
            <div>
              <div className="text-sm font-medium">Handwriting only</div>
              <div className="text-xs text-[var(--ink-text-muted)]">
                Clears all pen strokes on “{pageTitle}”.
              </div>
            </div>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--ink-border)] p-3 hover:bg-[var(--ink-surface-muted)]">
            <input
              type="radio"
              name="clear-scope"
              checked={scope === 'everything'}
              onChange={() => setScope('everything')}
              className="mt-1 accent-[var(--ink-accent)]"
            />
            <div>
              <div className="text-sm font-medium">Everything on this page</div>
              <div className="text-xs text-[var(--ink-text-muted)]">
                Clears handwriting and all inserted items on “{pageTitle}”.
              </div>
            </div>
          </label>
        </fieldset>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-4 py-2 text-sm font-medium text-[var(--ink-text)] hover:bg-[var(--ink-surface-muted)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(scope)}
            className="rounded-lg bg-[var(--ink-danger)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Clear “{pageTitle}”
          </button>
        </div>
      </div>
    </div>
  );
};
