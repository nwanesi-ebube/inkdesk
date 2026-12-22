import React, { useEffect, useState } from 'react';
import { Monitor, AppWindow, Volume2, X } from 'lucide-react';
import {
  getDesktopApi,
  type DesktopCapturePickerRequest,
  type DesktopCaptureSource,
} from './desktopBridge';

/**
 * In-app screen/window picker shown when the Electron desktop app handles
 * navigator.mediaDevices.getDisplayMedia(). Renders nothing on the web.
 */
export const DesktopCapturePickerModal: React.FC = () => {
  const [request, setRequest] = useState<DesktopCapturePickerRequest | null>(null);
  const [tab, setTab] = useState<'screen' | 'window'>('screen');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [includeSystemAudio, setIncludeSystemAudio] = useState(true);

  useEffect(() => {
    const api = getDesktopApi();
    if (!api) return;
    return api.onCapturePickerRequest((payload) => {
      const hasScreens = payload.sources.some((s) => s.kind === 'screen');
      const defaultTab: 'screen' | 'window' = hasScreens ? 'screen' : 'window';
      const first =
        payload.sources.find((s) => s.kind === defaultTab) ?? payload.sources[0] ?? null;
      setTab(defaultTab);
      setSelectedId(first ? first.id : null);
      setIncludeSystemAudio(Boolean(payload.supportsSystemAudio));
      setRequest(payload);
    });
  }, []);

  useEffect(() => {
    if (!request) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const api = getDesktopApi();
        void api?.submitCaptureSource(null, false);
        setRequest(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request]);

  if (!request) return null;

  const screens = request.sources.filter((s) => s.kind === 'screen');
  const windows = request.sources.filter((s) => s.kind === 'window');
  const visibleSources: DesktopCaptureSource[] = tab === 'screen' ? screens : windows;

  const handleCancel = () => {
    void getDesktopApi()?.submitCaptureSource(null, false);
    setRequest(null);
  };

  const handleShare = () => {
    if (!selectedId) return;
    void getDesktopApi()?.submitCaptureSource(
      selectedId,
      Boolean(request.supportsSystemAudio && includeSystemAudio),
    );
    setRequest(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-capture-title"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/45 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div>
            <h2 id="desktop-capture-title" className="text-sm font-semibold">
              Choose what to record
            </h2>
            <p className="text-xs text-[var(--ink-text-muted)]">
              Pick a screen or window to share with the Inkdesk recorder.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cancel screen selection"
            className="rounded-lg p-1.5 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 border-b border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setTab('screen');
              if (screens.length > 0 && !screens.some((s) => s.id === selectedId)) {
                setSelectedId(screens[0].id);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
              tab === 'screen'
                ? 'bg-[var(--ink-accent)] text-white'
                : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Screens ({screens.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('window');
              if (windows.length > 0 && !windows.some((s) => s.id === selectedId)) {
                setSelectedId(windows[0].id);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
              tab === 'window'
                ? 'bg-[var(--ink-accent)] text-white'
                : 'text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface)] hover:text-[var(--ink-text)]'
            }`}
          >
            <AppWindow className="h-3.5 w-3.5" />
            <span>Windows ({windows.length})</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {visibleSources.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--ink-text-muted)]">
              No {tab === 'screen' ? 'screens' : 'windows'} available to capture right now.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleSources.map((source) => {
                const isSelected = selectedId === source.id;
                return (
                  <button
                    key={source.id}
                    type="button"
                    onClick={() => setSelectedId(source.id)}
                    onDoubleClick={() => {
                      setSelectedId(source.id);
                      void getDesktopApi()?.submitCaptureSource(
                        source.id,
                        Boolean(request.supportsSystemAudio && includeSystemAudio),
                      );
                      setRequest(null);
                    }}
                    className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-accent)] ${
                      isSelected
                        ? 'border-[var(--ink-accent)] bg-[var(--ink-accent)]/5'
                        : 'border-[var(--ink-border)] bg-[var(--ink-surface)] hover:border-[var(--ink-accent)]/60'
                    }`}
                  >
                    <div className="aspect-video w-full overflow-hidden bg-slate-900">
                      {source.thumbnailDataUrl ? (
                        <img
                          src={source.thumbnailDataUrl}
                          alt={source.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                          No preview
                        </div>
                      )}
                    </div>
                    <div className="truncate px-3 py-2 text-xs font-medium">{source.name}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-5 py-3 text-xs">
          {request.supportsSystemAudio ? (
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={includeSystemAudio}
                onChange={(e) => setIncludeSystemAudio(e.target.checked)}
                className="accent-[var(--ink-accent)]"
              />
              <Volume2 className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
              <span>Include computer sound</span>
            </label>
          ) : (
            <span className="text-[11px] text-[var(--ink-text-muted)]">
              System audio capture is available on Windows.
            </span>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-3 py-1.5 font-medium hover:border-[var(--ink-accent)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedId}
              onClick={handleShare}
              className="rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 font-semibold text-white hover:opacity-95 disabled:opacity-45"
            >
              Share
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
