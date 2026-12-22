# Inkdesk

Inkdesk is a calm, offline-first digital notebook and teaching workspace built for handwriting with a stylus, typed rich text, maths equations, PDF annotation, split-screen lessons, and screen recording.

Your notebooks stay locally on your device in IndexedDB—no accounts, no cloud lock-in, and no API keys required. One code base builds both the **web app** and the **Windows desktop app**.

## Download the Windows desktop app

1. Open the **Releases** page on GitHub:
   `https://github.com/YOUR_GITHUB_USERNAME/inkdesk/releases` *(replace `YOUR_GITHUB_USERNAME` with your GitHub username)*.
2. Choose either:
   - **`Inkdesk-Setup-<version>.exe`** — installs for your user account (no admin rights needed), adds a Desktop shortcut, lets you choose the folder, and receives automatic background updates.
   - **`Inkdesk-Portable-<version>.exe`** — single file you can run straight from a folder or USB drive (does not auto-update).

> **Note:** Unsigned Windows installers show a **"Windows protected your PC"** screen the first time you run them. Click **More info**, then **Run anyway**. See [`docs/RELEASING.md`](docs/RELEASING.md) for details.

## Moving notes between web and desktop

Notes saved in the web version do **not** move to the desktop app automatically because each stores its data separately.

- In the web app: click **Export** → choose **Notebook backup (`.inkdesk`)** → save the file.
- In the desktop app: click **File > Import backup…** and select that `.inkdesk` file.

## Documentation

- **Releasing a new version (step-by-step for GitHub Desktop & github.com):** [`docs/RELEASING.md`](docs/RELEASING.md)
- **Desktop architecture, security & CSP allowances:** [`docs/DESKTOP.md`](docs/DESKTOP.md)
- **Build rules & roadmap:** [`docs/PROJECT_RULES.md`](docs/PROJECT_RULES.md)

## Running and building locally

Requires Node.js LTS (22 or newer).

```bash
npm ci
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the web app in dev mode at `http://localhost:3000` |
| `npm run lint` | Run strict TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Build the production web app into `dist/` |
| `npm run icons` | Generate `build/icon.png` (1024 px) and `build/icon.ico` from the Inkdesk icon design |
| `npm run desktop:dev` | Start Vite and open Inkdesk in an Electron desktop window |
| `npm run desktop:build` | Build an unpacked desktop app folder in `release/` for quick testing |
| `npm run dist:win` | Build the Windows Setup installer and Portable `.exe` into `release/` |

## Before your first release

Replace these two placeholders with your own details:

1. In `package.json`: update `"repository.url"` (and `"author"`) with your GitHub username and repo name.
2. In `electron-builder.yml`: replace `appId: com.example.inkdesk` with your own reverse-domain ID (for example `io.github.yourname.inkdesk`). Optionally uncomment `owner` and `repo` under `publish:`.
