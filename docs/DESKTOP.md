# Inkdesk Desktop Architecture & Security

Inkdesk uses **one code base** for both the web app and the Electron desktop app. When run in a browser, the app behaves identically to before; when run inside Electron, `window.inkdeskDesktop` (injected by `electron/preload.cjs`) unlocks desktop features.

## Files

- `electron/main.cjs` — Electron main process (CommonJS, no build step).
- `electron/preload.cjs` — Minimal sandboxed preload script exposing `window.inkdeskDesktop` via `contextBridge`.
- `electron-builder.yml` — Packaging rules for Windows (`nsis` per-user + `portable`), plus optional macOS/Linux targets and draft GitHub Releases publishing.
- `build/icon.svg` — Original 1024×1024 vector source icon.
- `scripts/make-icons.mjs` — Zero-dependency Node script generating `build/icon.png` (1024 px) and multi-size `build/icon.ico` (16–256 px).
- `scripts/desktop-dev.mjs` — Starts Vite on port 3000 and opens Electron pointing at the dev server.
- `src/modules/desktop/desktopBridge.ts` — Typed wrapper detecting Electron solely via `window.inkdeskDesktop`.
- `src/modules/desktop/DesktopCapturePickerModal.tsx` — In-app screen/window picker with thumbnails and a Windows **"Include computer sound"** checkbox.
- `src/modules/desktop/DesktopUpdateToast.tsx` — Quiet non-blocking notice saying *"Update ready, installs when you close the app"*.

## How the app is loaded & where data lives

- **Production:** Loaded via a custom privileged protocol **`app://inkdesk/index.html`** backed strictly by `dist/` with a path-traversal check (`path.resolve` containment plus rejection of null bytes and backslashes) and SPA `index.html` fallback for extension-less routes only.
  - Because `app://inkdesk` is marked `standard: true, secure: true`, **IndexedDB**, Web Workers, `getUserMedia`, and media playback work like a normal HTTPS site, and your data origin stays identical across app updates.
- **Development:** Loads `http://localhost:3000` when `ELECTRON_RENDERER_URL` is set and the app is not packaged.
- **Window state:** Saved in `window-state.json` inside Electron's `userData` folder and validated against connected displays' `workArea` on launch so the window never opens off-screen.
- **Background throttling:** `backgroundThrottling: false` keeps ink rendering and screen recording smooth even when another window briefly takes focus.
- **Service worker:** Disabled automatically inside Electron (`src/main.tsx` checks `isDesktopApp()`). Updates come exclusively from `electron-updater`.
- **Save As dialogs:** `session.defaultSession.on('will-download', ...)` sets `setSaveDialogOptions` so every export, PDF download, backup, and recording prompts with a normal Save As dialog.

## Security settings

- **Single-instance lock:** Launching a second copy focuses the existing window.
- **Process isolation:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`.
- **Navigation lock:** `will-navigate` and `setWindowOpenHandler` block leaving `app://inkdesk`; only `http:`, `https:`, and `mailto:` links open in the user's default browser.
- **Origin-locked permissions:** Only `app://inkdesk` (or the local dev server in dev) can request `media` (mic/camera), `display-capture` (screen recording), `clipboard-read`, `clipboard-sanitized-write`, and `fullscreen`. All other permissions and origins are denied.
- **No secrets / no API keys:** `vite.config.ts` injects no `GEMINI_API_KEY` or secrets. Inkdesk makes zero AI/cloud API calls.
- **Crash recovery:** `render-process-gone` and `unresponsive` show a plain dialog offering **Reload** (or **Quit** / **Keep waiting**).

## Content-Security-Policy (CSP) allowances

Applied to production `app://inkdesk/*` responses (no remote scripts, no `'unsafe-eval'`):

| Directive | Value | Why Inkdesk needs it |
| --- | --- | --- |
| `default-src` | `'self' app:` | Allow only local files bundled in `dist/`. |
| `script-src` | `'self' app: 'wasm-unsafe-eval'` | Local app scripts plus WebAssembly compilation used by PDF rendering / bundled codecs. No remote scripts and no JavaScript `'unsafe-eval'`. |
| `style-src` | `'self' app: 'unsafe-inline'` | Required for dynamic inline styles used by React, Tailwind, TipTap rich text, KaTeX, and MathLive. |
| `img-src` | `'self' app: blob: data:` | App icons, pasted/imported images served via `blob:` object URLs from IndexedDB, and `data:` thumbnails (including screen-picker previews). |
| `media-src` | `'self' app: blob: data:` | Inline audio/video recordings and playback served via `blob:` object URLs from IndexedDB. |
| `font-src` | `'self' app: data:` | Bundled Atkinson Hyperlegible, KaTeX, and MathLive fonts. |
| `connect-src` | `'self' app: blob: data:` | Local `fetch` calls for PDF.js cmaps/fonts, MathLive assets, and reading `blob:`/`data:` files (no remote hosts allowed). |
| `worker-src` | `'self' app: blob:` | Locally bundled PDF.js Web Worker (`pdfjs/pdf.worker.min.mjs`). |
| `object-src` | `'none'` | Blocks legacy plugins (Flash, Java, etc.). |
| `base-uri` | `'self' app:` | Prevents base-tag hijacking. |
| `frame-ancestors` | `'none'` | Prevents framing inside another page. |
| `form-action` | `'self' app:` | Prevents forms from submitting outside the app. |

## Menu & shortcut safety

- **File:** Export backup…, Import backup…, Quit.
- **View:** Full Screen (`F11`), plus Developer Tools only when not packaged.
- **Help:** About Inkdesk, Check for updates, Open releases page.
- No menu roles or accelerators are registered for undo, redo, cut, copy, paste, select all, or zoom, so Inkdesk's own canvas/PDF shortcuts always work. Whole-page pinch zoom and Chromium `zoom-changed` scaling are locked to `1.0`.

## Auto-updater behaviour

- Active **only** in the installed Windows Setup build (`app.isPackaged && !isPortableBuild()`). Disabled in development and in the portable `.exe`.
- Checks ~12 seconds after launch and every 4 hours while open, downloading updates quietly in the background (`autoDownload: true`, `autoInstallOnAppQuit: true`).
- When ready, displays a small, dismissible notice: **"Update ready, installs when you close the app"**. It never interrupts writing or restarts on its own.

## Customising icons

`npm run icons` runs `scripts/make-icons.mjs` (zero external packages) to produce `build/icon.png` (1024×1024) and `build/icon.ico` (16–256 px). To supply your own artwork instead:

1. Save a 1024×1024 PNG as `build/icon.png`.
2. Save a multi-size Windows icon (16, 32, 48, 256 px) as `build/icon.ico`.
3. Update `scripts/make-icons.mjs` or skip running `npm run icons` before `electron-builder`.
