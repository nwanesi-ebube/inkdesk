# Releasing the Inkdesk Desktop App (Step-by-Step)

This guide uses **GitHub Desktop** and the **github.com** website—you do not need to run commands on the terminal to build and release a Windows installer.

When you push a version tag like `v1.0.0`, GitHub automatically builds both Windows installers and attaches them to a **draft** GitHub Release for you to check before anyone sees it.

---

## Before you release for the very first time

Check two small placeholders once:

1. Open `package.json` in a text editor (like Notepad or VS Code) and replace `YOUR_GITHUB_USERNAME` in `"repository.url"` with your real GitHub username (for example `"https://github.com/alexsmith/inkdesk.git"`). Also update `"author"` if you want your name shown.
2. Open `electron-builder.yml` and replace `appId: com.example.inkdesk` with your own ID (for example `io.github.alexsmith.inkdesk`).
   - By default, `owner` and `repo` for GitHub Releases are read automatically from `package.json`. If you ever want to set them explicitly, uncomment the `owner:` and `repo:` lines at the bottom of `electron-builder.yml`.
3. **Check whether the `.github/workflows` files arrived in your repo:**
   On github.com, look for a folder named `.github` → `workflows` containing `ci.yml` and `release.yml`.
   If AI Studio did **not** sync that hidden `.github` folder, add both files directly on github.com:
   - Open your repository on github.com.
   - Click **Add file** → **Create new file**.
   - In the filename box, type exactly: `.github/workflows/ci.yml`
   - Open `docs/github-workflows/ci.yml`, copy everything inside it, paste it into the GitHub editor, and click **Commit changes…**.
   - Repeat **Add file** → **Create new file**, type exactly: `.github/workflows/release.yml`
   - Copy everything from `docs/github-workflows/release.yml`, paste it in, and click **Commit changes…**.

---

## Step 1: Sync this project to GitHub from AI Studio

1. In AI Studio, use the **Sync to GitHub** / **Export to GitHub** option for this app.
2. Pick your repository (for example `inkdesk`) and confirm the sync finishes.

## Step 2: Open GitHub Desktop and fetch or pull

1. Open **GitHub Desktop**.
2. Make sure your Inkdesk repository is selected in the top-left **Current repository** dropdown.
3. Click **Fetch origin** (top bar).
4. If the button changes to **Pull origin**, click **Pull origin** so your computer has the newest files.

## Step 3: Change the version in `package.json`, commit, and push

1. Click **Show in Explorer** (or **Repository → Show in Explorer**).
2. Open `package.json` in a text editor.
3. Update `"version"` (for example `"1.0.0"` for your first release, or `"1.0.1"` / `"1.1.0"` for later updates). Save the file.
4. Go back to **GitHub Desktop** — you will see `package.json` listed under **Changes**.
5. In the **Summary** box at the bottom-left, type something clear like `Release 1.0.0`.
6. Click **Commit to main**.
7. Click **Push origin** in the top bar.

## Step 4: Create a version tag (such as `v1.0.0`) and push it

1. In **GitHub Desktop**, click the **History** tab (next to **Changes**).
2. Right-click your new commit (`Release 1.0.0`).
3. Click **Create Tag…**.
4. Type the version with a lowercase **`v`** in front—it must match `package.json` (for example `v1.0.0`).
5. Click **Create Tag**.
6. Click **Push origin** in the top bar (this sends the tag to GitHub and starts the build automatically).

## Step 5: Watch the Actions tab

1. Open your repository on **github.com**.
2. Click the **Actions** tab near the top.
3. Click the running **Release Desktop App** workflow.
4. Wait until **Build Windows installers** turns green (usually 5–15 minutes).
   - *Fallback copy:* Even before publishing a release, the installers are also saved under **Artifacts** (`inkdesk-windows-installers`) on the workflow summary page.

## Step 6: Open Releases, review the draft, and Publish

1. On your repository page on **github.com**, click **Releases** (right sidebar).
2. You will see a new **Draft** release (for example `v1.0.0`) containing:
   - `Inkdesk-Setup-1.0.0.exe`
   - `Inkdesk-Setup-1.0.0.exe.blockmap`
   - `latest.yml` *(needed for automatic updates)*
   - `Inkdesk-Portable-1.0.0.exe`
3. Click the pencil icon (**Edit**) to read or add short release notes.
4. Click **Publish release**.

> **Important:** Installed copies only detect updates after you click **Publish release** (draft releases stay private).

## Step 7: Download and install

1. On the published release page, download **`Inkdesk-Setup-1.0.0.exe`** (recommended for automatic updates) or **`Inkdesk-Portable-1.0.0.exe`** (no installer, no auto-update).
2. Double-click the file to run it.
3. The Setup installer installs only for your Windows account—**no administrator password is needed**—and lets you choose your install folder and Desktop shortcut.

---

## Good things to know

### "Windows protected your PC" warning (unsigned installer)
Because this installer is not yet signed with a paid code-signing certificate, Windows SmartScreen will show a blue **"Windows protected your PC"** warning the first time you open it:
1. Click **More info**.
2. Click **Run anyway**.

Removing that warning permanently requires buying a paid Windows code-signing certificate (OV or EV) and configuring it in GitHub Actions secrets.

### Moving notes from the web version to the desktop app
Notes saved in the web browser and notes saved in the Windows desktop app live in **separate** local storage. They do **not** sync automatically.
- In the **web app**, click **Export** → choose **Notebook backup (`.inkdesk`)** and save the file.
- In the **desktop app**, click **File → Import backup…** and select that `.inkdesk` file.

### Running an optional macOS or Linux build
macOS and Linux builds are **off by default**. To run one manually:
1. On github.com, open the **Actions** tab → click **Release Desktop App** (left sidebar).
2. Click **Run workflow**.
3. Tick **Also build optional macOS installer** and/or **Also build optional Linux AppImage**.
4. Click **Run workflow**, then download the files from **Artifacts** when finished.

### If a workflow step fails
1. Click the failed step (red **X**) in the **Actions** tab on github.com so its log opens.
2. Scroll to the bottom of that step's log.
3. Copy the **last 40 lines** of the error log and paste them back to me—I can tell you exactly what went wrong and how to fix it.
