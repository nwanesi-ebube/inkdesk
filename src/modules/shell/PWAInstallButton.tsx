import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { isDesktopApp } from '../desktop/desktopBridge';
import { usePWAInstall } from './usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'menu';
  onActionTaken?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onActionTaken,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled || isDesktopApp()) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
          onActionTaken?.();
        }}
        title="Install Inkdesk as an offline desktop or home screen app"
        aria-label="Install Inkdesk app"
        className={
          variant === 'menu'
            ? 'ink-touch-row col-span-2 flex items-center justify-center gap-2 rounded-lg bg-[var(--ink-accent)] px-3 py-2 text-xs font-semibold text-white hover:opacity-95'
            : 'hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--ink-accent)] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-95 xl:inline-flex'
        }
      >
        <Download className="h-3.5 w-3.5" />
        <span className={variant === 'menu' ? '' : 'hidden 2xl:inline'}>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setShowIOSGuide(true);
            onActionTaken?.();
          }}
          title="How to install Inkdesk on iPhone or iPad"
          aria-label="Install Inkdesk on iOS"
          className={
            variant === 'menu'
              ? 'ink-touch-row col-span-2 flex items-center justify-center gap-2 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)]'
              : 'hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-text)] hover:border-[var(--ink-accent)] xl:inline-flex'
          }
        >
          <Smartphone className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
          <span className={variant === 'menu' ? '' : 'hidden 2xl:inline'}>Install app</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface)] p-5 text-[var(--ink-text)] shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <h2 id="ios-install-title" className="text-base font-semibold">
                  Install Inkdesk on iPad or iPhone
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="ink-touch-btn flex items-center justify-center rounded-md p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[var(--ink-text-muted)]">
                <li>
                  Tap the <strong className="text-[var(--ink-text)]">Share</strong> button in
                  Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap{' '}
                  <strong className="text-[var(--ink-text)]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="ink-touch-row mt-4 w-full rounded-lg bg-[var(--ink-accent)] py-2 text-sm font-medium text-white hover:opacity-95"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
