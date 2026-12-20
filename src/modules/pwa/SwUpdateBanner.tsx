import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

interface SwUpdateEventDetail {
  applyUpdate?: () => void;
}

export const SwUpdateBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const applyUpdateRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const handleUpdate = (event: Event) => {
      const custom = event as CustomEvent<SwUpdateEventDetail>;
      if (typeof custom.detail?.applyUpdate === 'function') {
        applyUpdateRef.current = custom.detail.applyUpdate;
      }
      setVisible(true);
    };
    window.addEventListener('inkdesk:sw-update-available', handleUpdate);
    return () => window.removeEventListener('inkdesk:sw-update-available', handleUpdate);
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-[120] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[var(--ink-accent)]/40 bg-[var(--ink-surface)] px-4 py-2.5 text-xs text-[var(--ink-text)] shadow-xl"
    >
      <RefreshCw className="h-4 w-4 shrink-0 text-[var(--ink-accent)]" />
      <span className="font-medium">Update available. Refresh</span>
      <button
        type="button"
        onClick={() => {
          if (applyUpdateRef.current) {
            applyUpdateRef.current();
          } else {
            window.location.reload();
          }
        }}
        className="rounded-lg bg-[var(--ink-accent)] px-3 py-1 font-semibold text-white hover:opacity-90"
      >
        Refresh
      </button>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Dismiss update notice"
        className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-black/5 dark:hover:bg-white/10"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
