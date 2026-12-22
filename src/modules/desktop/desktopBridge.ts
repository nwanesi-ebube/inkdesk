export type DesktopMenuCommand = 'export-backup' | 'import-backup';

export interface DesktopAppInfo {
  version: string;
  isPackaged: boolean;
  isPortable: boolean;
  platform: string;
  releasesUrl: string;
}

export interface DesktopUpdateStatusPayload {
  status: 'downloading' | 'ready' | 'up-to-date' | 'error';
  version?: string;
  message?: string;
}

export interface DesktopCaptureSource {
  id: string;
  name: string;
  kind: 'screen' | 'window';
  thumbnailDataUrl: string;
}

export interface DesktopCapturePickerRequest {
  requestId: number;
  supportsSystemAudio: boolean;
  sources: DesktopCaptureSource[];
}

export interface InkdeskDesktopAPI {
  readonly isDesktop: true;
  readonly platform: string;
  getAppInfo: () => Promise<DesktopAppInfo>;
  checkForUpdates: () => Promise<{ supported: boolean; message: string }>;
  openExternal: (url: string) => Promise<boolean>;
  onMenuCommand: (callback: (command: DesktopMenuCommand) => void) => () => void;
  onUpdateStatus: (callback: (payload: DesktopUpdateStatusPayload) => void) => () => void;
  onCapturePickerRequest: (
    callback: (payload: DesktopCapturePickerRequest) => void,
  ) => () => void;
  submitCaptureSource: (sourceId: string | null, includeSystemAudio: boolean) => Promise<void>;
}

declare global {
  interface Window {
    inkdeskDesktop?: InkdeskDesktopAPI;
  }
}

/**
 * Returns the Electron preload API when running inside the desktop app,
 * or null in a normal web browser. Detection uses the preload API strictly.
 */
export function getDesktopApi(): InkdeskDesktopAPI | null {
  if (typeof window === 'undefined') return null;
  const api = window.inkdeskDesktop;
  return api && api.isDesktop === true ? api : null;
}

export function isDesktopApp(): boolean {
  return getDesktopApi() !== null;
}
