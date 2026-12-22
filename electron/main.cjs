'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  desktopCapturer,
  dialog,
  ipcMain,
  nativeTheme,
  protocol,
  session,
  shell,
} = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// ---------------------------------------------------------------------------
// Constants & protocol setup
// ---------------------------------------------------------------------------

const APP_SCHEME = 'app';
const APP_HOST = 'inkdesk';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const DEFAULT_RELEASES_URL = 'https://github.com/YOUR_GITHUB_USERNAME/inkdesk/releases';

const MIN_WIDTH = 900;
const MIN_HEIGHT = 600;
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 820;

const DESK_LIGHT_HEX = '#E8ECF2';
const DESK_DARK_HEX = '#121826';

const UPDATE_INITIAL_DELAY_MS = 12 * 1000;
const UPDATE_INTERVAL_MS = 4 * 60 * 60 * 1000;

// Must be registered BEFORE app 'ready' fires so IndexedDB, workers, media, and fetch
// treat app://inkdesk exactly like a standard secure HTTPS origin.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.dat': 'application/octet-stream',
  '.map': 'application/json; charset=utf-8',
};

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function getReleasesUrl() {
  try {
    const pkgPath = path.resolve(__dirname, '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const raw =
      typeof pkg.repository === 'string'
        ? pkg.repository
        : pkg.repository && typeof pkg.repository.url === 'string'
          ? pkg.repository.url
          : '';
    const match = raw.match(/github\.com[:/]([^/\s]+)\/([^/\s.]+?)(?:\.git)?$/i);
    if (match) {
      return `https://github.com/${match[1]}/${match[2]}/releases`;
    }
  } catch {
    // Fall through to default URL
  }
  return DEFAULT_RELEASES_URL;
}

function getDevServerUrl() {
  if (app.isPackaged) return null;
  const raw = process.env.ELECTRON_RENDERER_URL;
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString();
    }
  } catch {
    // Invalid URL ignored
  }
  return null;
}

function getAllowedOrigin() {
  const devUrl = getDevServerUrl();
  if (devUrl) return new URL(devUrl).origin;
  return APP_ORIGIN;
}

function isSameAppOrigin(targetUrl) {
  if (!targetUrl) return false;
  try {
    return new URL(targetUrl).origin === getAllowedOrigin();
  } catch {
    return false;
  }
}

function isSafeExternalUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

function isPortableBuild() {
  return Boolean(process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE);
}

// ---------------------------------------------------------------------------
// Strict single-instance lock
// ---------------------------------------------------------------------------

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

// ---------------------------------------------------------------------------
// Window state persistence & validation
// ---------------------------------------------------------------------------

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function getPrimaryWorkArea() {
  try {
    const { screen } = require('electron');
    return screen.getPrimaryDisplay().workArea;
  } catch {
    return { x: 0, y: 0, width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  }
}

function isRectVisibleOnAnyDisplay(bounds) {
  try {
    const { screen } = require('electron');
    const displays = screen.getAllDisplays();
    return displays.some((display) => {
      const area = display.workArea;
      const overlapX = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
      const overlapY = Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y);
      return overlapX >= 100 && overlapY >= 80;
    });
  } catch {
    return false;
  }
}

function loadWindowState() {
  const workArea = getPrimaryWorkArea();
  const fallback = {
    width: Math.min(DEFAULT_WIDTH, workArea.width),
    height: Math.min(DEFAULT_HEIGHT, workArea.height),
    x: undefined,
    y: undefined,
    isMaximized: false,
  };
  try {
    const stateFile = getWindowStatePath();
    if (!fs.existsSync(stateFile)) return fallback;
    const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (!raw || typeof raw !== 'object') return fallback;

    const width = Number.isFinite(raw.width) ? Math.max(MIN_WIDTH, Math.round(raw.width)) : fallback.width;
    const height = Number.isFinite(raw.height) ? Math.max(MIN_HEIGHT, Math.round(raw.height)) : fallback.height;
    const isMaximized = Boolean(raw.isMaximized);

    if (Number.isFinite(raw.x) && Number.isFinite(raw.y)) {
      const candidate = { x: Math.round(raw.x), y: Math.round(raw.y), width, height };
      if (isRectVisibleOnAnyDisplay(candidate)) {
        return { ...candidate, isMaximized };
      }
    }
    return {
      width: Math.min(width, workArea.width),
      height: Math.min(height, workArea.height),
      x: undefined,
      y: undefined,
      isMaximized,
    };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const payload = {
      x: bounds.x,
      y: bounds.y,
      width: Math.max(MIN_WIDTH, bounds.width),
      height: Math.max(MIN_HEIGHT, bounds.height),
      isMaximized,
    };
    const stateFile = getWindowStatePath();
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // Non-fatal: ignore disk write errors when saving window bounds
  }
}

// ---------------------------------------------------------------------------
// Content-Security-Policy (production app://inkdesk origin only)
// ---------------------------------------------------------------------------

const PRODUCTION_CSP = [
  "default-src 'self' app:",
  "script-src 'self' app: 'wasm-unsafe-eval'",
  "style-src 'self' app: 'unsafe-inline'",
  "img-src 'self' app: blob: data:",
  "media-src 'self' app: blob: data:",
  "font-src 'self' app: data:",
  "connect-src 'self' app: blob: data:",
  "worker-src 'self' app: blob:",
  "object-src 'none'",
  "base-uri 'self' app:",
  "frame-ancestors 'none'",
  "form-action 'self' app:",
].join('; ');

// ---------------------------------------------------------------------------
// Custom app://inkdesk protocol with strict path-traversal check
// ---------------------------------------------------------------------------

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(request.url);
    } catch {
      return new Response('Bad Request', { status: 400 });
    }

    if (parsedUrl.hostname !== APP_HOST) {
      return new Response('Forbidden', { status: 403 });
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(parsedUrl.pathname);
    } catch {
      return new Response('Bad Request', { status: 400 });
    }

    // Reject null bytes and backslashes before resolving
    if (decodedPath.includes('\0') || decodedPath.includes('\\')) {
      return new Response('Forbidden', { status: 403 });
    }

    const relativePath = decodedPath.replace(/^\/+/, '');
    const candidatePath = path.resolve(DIST_DIR, relativePath || 'index.html');

    // Enforce strict containment inside DIST_DIR
    if (candidatePath !== DIST_DIR && !candidatePath.startsWith(DIST_DIR + path.sep)) {
      return new Response('Forbidden', { status: 403 });
    }

    let fileToServe = candidatePath;
    let stat = null;
    try {
      stat = fs.statSync(fileToServe);
    } catch {
      stat = null;
    }

    if (!stat || stat.isDirectory()) {
      // Only fall back to index.html for extension-less SPA routes or directory root
      const hasExtension = Boolean(path.extname(relativePath));
      if (!relativePath || !hasExtension) {
        fileToServe = path.resolve(DIST_DIR, 'index.html');
        try {
          stat = fs.statSync(fileToServe);
        } catch {
          return new Response('Not Found', { status: 404 });
        }
      } else {
        return new Response('Not Found', { status: 404 });
      }
    }

    try {
      const data = await fs.promises.readFile(fileToServe);
      const headers = new Headers();
      headers.set('Content-Type', getMimeType(fileToServe));
      headers.set('X-Content-Type-Options', 'nosniff');
      if (fileToServe.endsWith('.html')) {
        headers.set('Content-Security-Policy', PRODUCTION_CSP);
        headers.set('Cache-Control', 'no-cache');
      }
      return new Response(data, { status: 200, headers });
    } catch {
      return new Response('Internal Server Error', { status: 500 });
    }
  });
}

// ---------------------------------------------------------------------------
// Screen capture picker state (display-media request handler)
// ---------------------------------------------------------------------------

let mainWindow = null;
let pendingCaptureResolve = null;
let pendingCaptureRequestId = 0;

function cancelPendingCapture() {
  if (pendingCaptureResolve) {
    const resolve = pendingCaptureResolve;
    pendingCaptureResolve = null;
    resolve(null);
  }
}

function setupDisplayMediaHandler() {
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      if (!mainWindow || mainWindow.isDestroyed()) {
        callback({});
        return;
      }

      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 180 },
        fetchWindowIcons: false,
      });

      if (!sources || sources.length === 0) {
        callback({});
        return;
      }

      cancelPendingCapture();
      pendingCaptureRequestId += 1;
      const requestId = pendingCaptureRequestId;

      const payload = {
        requestId,
        supportsSystemAudio: process.platform === 'win32',
        sources: sources.map((source) => ({
          id: source.id,
          name: source.name || 'Untitled',
          kind: source.id.startsWith('screen:') ? 'screen' : 'window',
          thumbnailDataUrl: source.thumbnail ? source.thumbnail.toDataURL() : '',
        })),
      };

      const selection = await new Promise((resolve) => {
        pendingCaptureResolve = resolve;
        try {
          mainWindow.webContents.send('desktop:capture-picker-request', payload);
        } catch {
          pendingCaptureResolve = null;
          resolve(null);
        }
      });

      if (!selection || !selection.sourceId) {
        callback({});
        return;
      }

      const chosen = sources.find((s) => s.id === selection.sourceId);
      if (!chosen) {
        callback({});
        return;
      }

      const response = { video: chosen };
      if (selection.includeSystemAudio && process.platform === 'win32') {
        response.audio = 'loopback';
      }
      callback(response);
    } catch {
      callback({});
    }
  });
}

// ---------------------------------------------------------------------------
// Auto-updater (installed NSIS build only — never portable or dev)
// ---------------------------------------------------------------------------

let autoUpdater = null;
let updateStatus = 'idle'; // 'idle' | 'checking' | 'downloading' | 'ready' | 'up-to-date' | 'error'
let updateCheckTimer = null;
let manualCheckInProgress = false;

function canUseAutoUpdater() {
  return app.isPackaged && !isPortableBuild();
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send(channel, payload);
    } catch {
      // Ignore send errors while window is closing
    }
  }
}

function setupAutoUpdater() {
  if (!canUseAutoUpdater()) return;

  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return;
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  autoUpdater.on('checking-for-update', () => {
    updateStatus = 'checking';
  });

  autoUpdater.on('update-available', (info) => {
    updateStatus = 'downloading';
    sendToRenderer('desktop:update-status', {
      status: 'downloading',
      version: info && info.version ? String(info.version) : undefined,
      message: 'Downloading update in the background…',
    });
  });

  autoUpdater.on('update-not-available', () => {
    updateStatus = 'up-to-date';
    if (manualCheckInProgress) {
      manualCheckInProgress = false;
      if (mainWindow && !mainWindow.isDestroyed()) {
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Inkdesk Updates',
          message: 'You are up to date.',
          detail: `Inkdesk ${app.getVersion()} is the latest published version.`,
        });
      }
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    updateStatus = 'ready';
    const version = info && info.version ? String(info.version) : '';
    sendToRenderer('desktop:update-status', {
      status: 'ready',
      version,
      message: 'Update ready, installs when you close the app',
    });
    if (manualCheckInProgress) {
      manualCheckInProgress = false;
      if (mainWindow && !mainWindow.isDestroyed()) {
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Inkdesk Updates',
          message: 'Update ready, installs when you close the app',
          detail: version
            ? `Inkdesk ${version} has finished downloading in the background. Keep working—it will install next time you close Inkdesk.`
            : 'The update has finished downloading. Keep working—it will install next time you close Inkdesk.',
        });
      }
    }
  });

  autoUpdater.on('error', () => {
    updateStatus = 'error';
    if (manualCheckInProgress) {
      manualCheckInProgress = false;
      if (mainWindow && !mainWindow.isDestroyed()) {
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Inkdesk Updates',
          message: 'Could not check for updates right now.',
          detail:
            'Make sure you are connected to the internet and that a published release exists on GitHub.',
        });
      }
    }
  });

  const runSilentCheck = () => {
    if (!autoUpdater || updateStatus === 'ready' || updateStatus === 'downloading') return;
    autoUpdater.checkForUpdates().catch(() => {
      // Background checks stay quiet when offline or before first release exists
    });
  };

  const initialTimer = setTimeout(runSilentCheck, UPDATE_INITIAL_DELAY_MS);
  if (typeof initialTimer.unref === 'function') initialTimer.unref();

  updateCheckTimer = setInterval(runSilentCheck, UPDATE_INTERVAL_MS);
  if (typeof updateCheckTimer.unref === 'function') updateCheckTimer.unref();
}

async function handleManualUpdateCheck() {
  if (!canUseAutoUpdater() || !autoUpdater) {
    const reason = !app.isPackaged
      ? 'Automatic updates are disabled while running in development mode.'
      : 'Portable builds do not auto-update. Download the newest portable .exe from the GitHub Releases page, or install the Setup version for automatic updates.';
    if (mainWindow && !mainWindow.isDestroyed()) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Inkdesk Updates',
        message: 'Automatic updates are not active in this copy.',
        detail: reason,
      });
    }
    return { supported: false, message: reason };
  }

  if (updateStatus === 'ready') {
    if (mainWindow && !mainWindow.isDestroyed()) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Inkdesk Updates',
        message: 'Update ready, installs when you close the app',
      });
    }
    return { supported: true, message: 'Update ready, installs when you close the app' };
  }

  manualCheckInProgress = true;
  try {
    await autoUpdater.checkForUpdates();
    return { supported: true, message: 'Checking for updates…' };
  } catch {
    manualCheckInProgress = false;
    return { supported: true, message: 'Could not check for updates right now.' };
  }
}

// ---------------------------------------------------------------------------
// Application menu (NO accelerators clashing with canvas undo/redo/cut/copy/paste/select-all/zoom)
// ---------------------------------------------------------------------------

function buildAppMenu() {
  const viewSubmenu = [
    {
      label: 'Full Screen',
      accelerator: 'F11',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
      },
    },
  ];

  if (!app.isPackaged) {
    viewSubmenu.push(
      { type: 'separator' },
      {
        label: 'Developer Tools',
        click: () => {
          if (!mainWindow || mainWindow.isDestroyed()) return;
          mainWindow.webContents.toggleDevTools();
        },
      },
    );
  }

  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Export backup…',
          click: () => sendToRenderer('desktop:menu-command', 'export-backup'),
        },
        {
          label: 'Import backup…',
          click: () => sendToRenderer('desktop:menu-command', 'import-backup'),
        },
        { type: 'separator' },
        {
          label: 'Quit',
          role: 'quit',
        },
      ],
    },
    {
      label: 'View',
      submenu: viewSubmenu,
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About Inkdesk',
          click: () => {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            const mode = !app.isPackaged
              ? 'Development'
              : isPortableBuild()
                ? 'Portable'
                : 'Installed';
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About Inkdesk',
              message: `Inkdesk ${app.getVersion()}`,
              detail:
                `Mode: ${mode}\n` +
                'A calm, offline-first digital notebook and teaching workspace. ' +
                'Your notes stay on this computer in local storage.\n\n' +
                'Tip: Web and desktop notes are stored separately. Use File > Export backup and Import backup to move notebooks between them.',
            });
          },
        },
        {
          label: 'Check for updates',
          click: () => {
            void handleManualUpdateCheck();
          },
        },
        { type: 'separator' },
        {
          label: 'Open releases page',
          click: () => {
            const url = getReleasesUrl();
            if (isSafeExternalUrl(url)) void shell.openExternal(url);
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------------------
// Permissions, CSP headers & Save As dialog handling
// ---------------------------------------------------------------------------

function setupSessionSecurity() {
  const defaultSession = session.defaultSession;

  const allowedPermissions = new Set([
    'media',
    'display-capture',
    'clipboard-read',
    'clipboard-sanitized-write',
    'fullscreen',
  ]);

  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestingOrigin =
      (details && details.requestingUrl) ||
      (webContents && !webContents.isDestroyed() ? webContents.getURL() : '');
    if (isSameAppOrigin(requestingOrigin) && allowedPermissions.has(permission)) {
      callback(true);
      return;
    }
    callback(false);
  });

  defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const urlToCheck =
      requestingOrigin ||
      (webContents && !webContents.isDestroyed() ? webContents.getURL() : '');
    return isSameAppOrigin(urlToCheck) && allowedPermissions.has(permission);
  });

  // Strict CSP header on production app://inkdesk responses (never breaks Vite dev server)
  defaultSession.webRequest.onHeadersReceived({ urls: [`${APP_ORIGIN}/*`] }, (details, callback) => {
    const headers = Object.assign({}, details.responseHeaders || {});
    headers['Content-Security-Policy'] = [PRODUCTION_CSP];
    headers['X-Content-Type-Options'] = ['nosniff'];
    callback({ responseHeaders: headers });
  });

  // Always show a normal Save As dialog for exports, recordings, PDFs, and backups
  defaultSession.on('will-download', (_event, item) => {
    try {
      const suggestedName = item.getFilename() || 'inkdesk-export';
      const defaultPath = path.join(app.getPath('downloads'), suggestedName);
      item.setSaveDialogOptions({
        title: 'Save file',
        defaultPath,
      });
    } catch {
      // Allow Electron's default download dialog fallback
    }
  });
}

// ---------------------------------------------------------------------------
// IPC handlers (strictly minimal named surface)
// ---------------------------------------------------------------------------

function setupIpcHandlers() {
  ipcMain.handle('desktop:get-app-info', () => ({
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    isPortable: isPortableBuild(),
    platform: process.platform,
    releasesUrl: getReleasesUrl(),
  }));

  ipcMain.handle('desktop:check-for-updates', async () => {
    return handleManualUpdateCheck();
  });

  ipcMain.handle('desktop:open-external', async (_event, rawUrl) => {
    if (typeof rawUrl !== 'string' || !isSafeExternalUrl(rawUrl)) {
      return false;
    }
    try {
      await shell.openExternal(rawUrl);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('desktop:submit-capture-source', (_event, payload) => {
    if (!pendingCaptureResolve) return;
    const resolve = pendingCaptureResolve;
    pendingCaptureResolve = null;
    if (
      payload &&
      typeof payload === 'object' &&
      typeof payload.sourceId === 'string' &&
      payload.sourceId.length > 0
    ) {
      resolve({
        sourceId: payload.sourceId,
        includeSystemAudio: Boolean(payload.includeSystemAudio),
      });
    } else {
      resolve(null);
    }
  });
}

// ---------------------------------------------------------------------------
// Main window creation
// ---------------------------------------------------------------------------

function createMainWindow() {
  const state = loadWindowState();
  const backgroundColor = nativeTheme.shouldUseDarkColors ? DESK_DARK_HEX : DESK_LIGHT_HEX;

  const win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    title: 'Inkdesk',
    backgroundColor,
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true,
    },
  });

  mainWindow = win;

  win.once('ready-to-show', () => {
    if (state.isMaximized) {
      win.maximize();
    }
    win.show();
  });

  // Disable whole-page pinch zoom & Chromium page zoom so Inkdesk's own canvas zoom works
  win.webContents.on('did-finish-load', () => {
    try {
      win.webContents.setZoomFactor(1);
      win.webContents.setVisualZoomLevelLimits(1, 1);
    } catch {
      // Ignore if unsupported
    }
  });

  win.webContents.on('zoom-changed', (event) => {
    event.preventDefault();
    try {
      win.webContents.setZoomFactor(1);
    } catch {
      // Ignore
    }
  });

  // Block new windows inside Electron; open http, https, mailto in default browser only
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Block navigating away from the app's own origin
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (isSameAppOrigin(targetUrl)) return;
    event.preventDefault();
    if (isSafeExternalUrl(targetUrl)) {
      void shell.openExternal(targetUrl);
    }
  });

  // Crash & hang recovery dialogs
  win.webContents.on('render-process-gone', async (_event, details) => {
    if (details.reason === 'clean-exit') return;
    if (win.isDestroyed()) return;
    const { response } = await dialog.showMessageBox(win, {
      type: 'error',
      title: 'Inkdesk stopped responding',
      message: 'The Inkdesk window closed unexpectedly.',
      detail: 'Click Reload to reopen your notebook. Recent saved work is stored locally on this computer.',
      buttons: ['Reload', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0 && !win.isDestroyed()) {
      win.reload();
    } else {
      app.quit();
    }
  });

  win.on('unresponsive', async () => {
    if (win.isDestroyed()) return;
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: 'Inkdesk is busy',
      message: 'This window is not responding right now.',
      detail: 'You can keep waiting for it to finish, or reload the window.',
      buttons: ['Keep waiting', 'Reload', 'Quit'],
      defaultId: 0,
      cancelId: 0,
    });
    if (response === 1 && !win.isDestroyed()) {
      win.reload();
    } else if (response === 2) {
      app.quit();
    }
  });

  // Persist window bounds cleanly
  let saveTimer = null;
  const scheduleSaveState = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveWindowState(win);
    }, 250);
  };

  win.on('resize', scheduleSaveState);
  win.on('move', scheduleSaveState);
  win.on('maximize', scheduleSaveState);
  win.on('unmaximize', scheduleSaveState);
  win.on('close', () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveWindowState(win);
    cancelPendingCapture();
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  const devUrl = getDevServerUrl();
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadURL(`${APP_ORIGIN}/index.html`);
  }
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

if (gotSingleInstanceLock) {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    registerAppProtocol();
    setupSessionSecurity();
    setupDisplayMediaHandler();
    setupIpcHandlers();
    buildAppMenu();
    createMainWindow();
    setupAutoUpdater();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('before-quit', () => {
    if (updateCheckTimer) {
      clearInterval(updateCheckTimer);
      updateCheckTimer = null;
    }
    cancelPendingCapture();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
