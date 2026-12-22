import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { getDesktopApi } from './desktopBridge';

/**
 * Quiet, non-blocking notice shown in the installed desktop app once an update
 * has finished downloading in the background. Never interrupts writing or restarts automatically.
 */
export const DesktopUpdateToast: React.FC = () => {
  const [message, setMessage] = useState<string | null>(null);
  const [version, setVersion] = useState<string | undefined>(undefined);

  useEffect(() => {
    const api = getDesktopApi();
    if (!api) return;
    return api.onUpdateStatus((payload) => {
      if (payload.status === 'ready') {
        setVersion(payload.version);
        setMessage('Update ready, installs when you close the app');
      }
    });
  }, []);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-[120] flex -translate-x-1/2 items-center gap-2.5 rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3.5 py-2 text-xs text-[var(--ink-text)] shadow-lg"
    >
      <Download className="h-3.5 w-3.5 shrink-0 text-[var(--ink-accent)]" />
      <span className="font-medium">
        {message}
        {version ? ` (v${version})` : ''}
      </span>
      <button
        type="button"
        onClick={() => setMessage(null)}
        aria-label="Dismiss update message"
        className="rounded p-0.5 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
