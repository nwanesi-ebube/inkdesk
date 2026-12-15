import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from './useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-12 left-3 z-40 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[var(--ink-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-text)] shadow-md"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
      <span>Offline mode — notebooks remain saved locally</span>
    </div>
  );
};
