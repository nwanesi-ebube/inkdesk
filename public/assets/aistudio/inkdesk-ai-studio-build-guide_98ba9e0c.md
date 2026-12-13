# Inkdesk: Google AI Studio build guide

A digital notebook and virtual teaching web app, built in 11 days. "Inkdesk" is a working name; change it whenever you like.

## How to use this guide

**Before Day 1**

1. Open `aistudio.google.com/apps` (Build mode). If there is a platform picker, choose **web app**, not Android.
2. Work on **one Day per sitting**. Free usage is limited per day, and a large app can use it up quickly.

**Copying and pasting a prompt**

1. Each prompt sits in its own grey box. Press the **copy** button on the box. In a plain text editor such as Notepad, select from the first line of the prompt down to its `END OF ... PROMPT` line, then press Ctrl+C.
2. Click in the AI Studio prompt box and press Ctrl+V (on a phone, long-press and choose Paste).
3. Scroll to the bottom of what you pasted. The `END OF ... PROMPT` line must be there; if not, the paste was cut off.
4. Send it.
5. Paste Days 2 to 11 into the chat panel of **the same app**. Do not start a new app.

**The routine for every Day**

1. Paste the Day prompt.
2. Run the tests in AI Studio's Day Report.
3. If a test fails, use the **Fix** prompt. Do not move on.
4. If all pass, back up your code (the GitHub tab in Settings, or download the ZIP).
5. Get the next prompt in **one** of two ways:
   - copy the next Day from this guide (the fuller version), or
   - copy the `NEXT PROMPT` box at the end of AI Studio's reply (it knows what is actually in your code). If it is missing or cut off, use the **Request the next prompt** box below.

**Optional:** if your screen offers a **Plan** mode, use it first on Days 2, 7 and 8, read the plan, then switch to Build. If there is a **System instructions** field, you may also paste the RULES section of Day 1 there.

## The 11 days

| Day | What you get |
|---|---|
| 1 | App foundation, autosave, canvas pages (add, switch, clear, delete) |
| 2 | Pens, highlighter, erasers, graphics tablet support, zoom |
| 3 | Lasso, shapes, ruler, protractor, compass |
| 4 | Notebooks, paper styles, templates, View menu |
| 5 | Text formatting, tables, links, maths equations |
| 6 | Images, audio, video, recording, documents |
| 7 | PDF viewer and annotation |
| 8 | Split screen |
| 9 | Floating toolbar, full screen, teaching mode |
| 10 | Export, import, printing, settings |
| 11 | All screen sizes, accessibility, speed, final testing |

---

## Helper prompts

### Request the next prompt

```text
All the tests for Day [number] passed. Do not change any code.
Read docs/PROJECT_RULES.md and docs/PROGRESS.md, then give me the next
prompt as ONE code block (language: text), exactly as the DAY REPORT
section describes. Use the real file and component names in the project.
END OF REQUEST PROMPT
```

### Fix a problem

```text
FIX REQUEST FOR DAY [number]
What I did:
What I expected:
What happened:
Device, browser, and input (mouse / finger / graphics tablet):
Error message, if any:

Find the root cause and explain it in two sentences. Change only what is
needed and keep every other feature. Run the type check and build, tell me
how to retest, and update docs/PROGRESS.md. Do not give the next prompt yet.
END OF FIX PROMPT
```

For a purely visual problem, AI Studio's **annotation mode** lets you mark the spot on the preview and describe the change.

### Resume after an interruption (limit reached or new chat)

Paste this first, then the interrupted Day prompt underneath it, in the same message.

```text
Read docs/PROJECT_RULES.md and docs/PROGRESS.md and inspect the code.
The Day below was interrupted. First say which tasks work, which are partly
done and which are missing. Then finish only what is missing or broken.
Do not restart or rewrite working features.
END OF RESUME PROMPT
```

---

## Day 1: Foundation and canvas pages

```text
DAY 1 OF 11: FOUNDATION AND CANVAS PAGES

ROLE
Act as a senior front-end engineer, product designer and digital-ink
specialist. Over 11 days you will build with me a professional web app
called Inkdesk (working name; keep it in one constant).

PRODUCT
A digital notebook and virtual teaching workspace for teachers, tutors,
students and graphics-tablet users: handwriting, drawing, typed notes,
mathematics, PDF annotation and split-screen teaching. As useful as
Microsoft OneNote, but with its own name, icons and look. It must be real
working software, never a mock-up.

FIRST, SAVE THE PROJECT MEMORY
Create docs/PROJECT_RULES.md containing the RULES, DAY REPORT, DESIGN, DATA
and ROADMAP sections below. Create docs/PROGRESS.md with the headings Done,
Unfinished and Known bugs. Read both at the start of every later day.

RULES (every day)
1. React, TypeScript (strict) and Tailwind. A client-side app that stores
   data in IndexedDB. No Gemini API, Firebase, accounts or paid services.
2. No fake controls. An unbuilt feature has no button. A feature the browser
   or device cannot do is hidden or explains why.
3. Never remove or break earlier features.
4. Add a library only when it earns its place. Use stable versions, pin them
   in package.json, and bundle fonts, icons and workers (no CDN links).
5. Every content change goes through one undoable command system.
6. Store positions in page units (96 units = 1 inch, 3.7795 units = 1 mm),
   never in screen pixels.
7. Every error shows a plain message saying what happened and what to do.
   Never fail silently and never lose work.
8. Before calling a day done: run the type check and production build, fix
   all errors and check the console. Never claim to have tested something
   you did not.
9. If a day is too big for one reply, complete whole features first and list
   the rest under Unfinished. No half-wired code or TODO placeholders.

DAY REPORT (end every day with this, in this order)
- Built
- Not done or limited
- How to test: numbered steps with expected results
- NEXT PROMPT: one code block (language: text), with no code blocks inside,
  under 500 words, that I can paste unchanged. It starts "DAY [n] OF 11",
  says to read docs/PROJECT_RULES.md and docs/PROGRESS.md, lists unfinished
  items and bugs first, then that day's ROADMAP tasks and tests, and ends
  "END OF DAY [n] PROMPT".

DESIGN
- Calm and uncluttered; the page is the focus. Sentence-case labels, Lucide
  icons with tooltips, visible keyboard focus.
- Light colours as CSS variables: desk #E8ECF2, surface #FFFFFF, text
  #17233F, ink-blue accent #2253C8, marking red for delete #C22F2F,
  highlighter yellow to mark the active tool #FFE14D.
- Dark: desk #121826, surface #1C2436, text #E8EDF7, accent #8AABFF,
  red #FF8A80.
- Theme presets: Light, Dark, Blue, Purple, Neutral, Follow system, plus a
  custom accent colour.
- Font: Atkinson Hyperlegible (clear when projected), 14 px minimum.
- Helpful empty states, and confirmation before anything destructive.
- One signature element: canvas page tabs shaped like exercise-book index
  tabs. Keep everything else quiet.
- Layout:
  | name | notebook title | menus | undo redo | save status |
  | sidebar |               canvas page                    |
  | sidebar | < [Page 1] [Page 2] [Page 3] + >        zoom  |
- Menus: Home, Insert, Draw, View, Page, History, Settings. A menu appears
  only once it has working items.

DATA (design it all now so later days fit)
- Notebook > Section > Page > Elements.
- Page: id, sectionId, title, description, order, favourite, size,
  orientation, paper (colour, pattern, spacing, line colour), template,
  createdAt, updatedAt, deletedAt.
- Element: a typed union (stroke, shape, text, equation, table, image,
  media, attachment, printout) with id, pageId, position, size, rotation,
  layer order and groupId.
- Stroke: tool, colour, width, opacity, points (x, y, pressure, tiltX,
  tiltY, time).
- Also: Asset (each file stored once, referenced by id), PdfDocument,
  PdfAnnotation (in PDF page units), Settings, schemaVersion for upgrades.
- Keep interface state, drawing state and storage code separate, in
  modules: shell, notebooks, canvas, ink, shapes, text, insert, pdf,
  split view, toolbar, templates, teaching, storage, import/export, settings.

ROADMAP
1 Foundation and canvas pages
2 Ink engine: pens, highlighter, erasers, stylus, zoom, undo
3 Selection, shapes, ruler, protractor, compass, laser
4 Notebooks, sidebar, paper styles, templates, View and Page menus
5 Text formatting, tables, links, symbols, maths equations
6 Images, audio, video, recording, document files
7 PDF viewer and annotation
8 Split screen and lesson workspaces
9 Floating toolbar, full screen, teaching mode, screen recording
10 Export, import, printing, settings, shortcuts
11 Responsive layouts, accessibility, speed, final testing

TODAY'S TASKS
A. App shell: top bar, editable notebook title, collapsible sidebar, canvas,
   status bar (page number), and a Settings menu with the theme presets.
B. Storage (Dexie): autosave half a second after each change and when the tab
   is hidden. Show Saving, Saved, or Not saved with the reason. Request
   persistent browser storage. If the app is open in a second tab, make that
   tab read-only so it cannot overwrite work.
C. Sidebar: create, rename and delete notebooks, sections and pages. Deletes
   are confirmed and recoverable from the Recycle bin.
D. Basic writing: one smooth pen (mouse, touch, stylus), 6 colours,
   3 widths, undo, redo. Paper: blank, ruled, grid.
E. CANVAS PAGE TABS along the bottom of the canvas:
- "+" adds a page after the current one, with the same paper, and opens it.
- Switch by clicking a tab, the previous/next arrows or PageUp/PageDown.
  Show "3 of 7". Each page keeps its own content, scroll, zoom and (for the
  session) undo history.
- Tab menu (three dots, right-click or long-press): rename, duplicate, move
  left, move right (dragging also reorders), clear content, delete.
- Clear content offers "Handwriting only" or "Everything on this page". The
  confirmation names the page. Paper style stays. One Undo restores it all.
  No other page is touched. No keyboard shortcut (too easy to hit).
- Delete asks first, moves the page to the Recycle bin (History menu, with
  Restore), offers Undo and opens the neighbouring page. Deleting the only
  page creates a fresh blank one.
- Many tabs scroll sideways. The strip can be hidden.
- Tabs and sidebar show the same pages. Split view and teaching mode will
  reuse this strip.

TESTS THAT MUST PASS
1. Write something different on three pages and switch: nothing mixes.
2. Refresh: pages, order, names and ink remain.
3. Clear page 2, then Undo: the ink returns.
4. Delete page 2, then restore it from the Recycle bin.
5. Delete every page: one blank page remains.

Finish with the DAY REPORT.
END OF DAY 1 PROMPT
```

---

## Day 2: Ink engine and graphics tablet

```text
DAY 2 OF 11: DIGITAL INK ENGINE
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first. This is the most important day: handwriting quality comes first.

RENDERING
- One cached canvas for finished strokes and one live canvas for the stroke
  in progress. Use requestAnimationFrame. No React re-render on pointer move.
- Scale for devicePixelRatio (also when the window moves to another screen).
  Render only the visible area.

INPUT
- Pointer Events: pointerType, pointerId, pressure, tiltX, tiltY, twist,
  pointer capture and pointercancel. Use getCoalescedEvents where available.
  Set touch-action: none on the drawing surface only.
- Apply pressure to pen input only (a mouse reports a constant value).
- A stylus eraser end (buttons value 32) erases while it is used.
- Finger setting: draw, erase or pan. Two fingers pinch and pan.
- "Pen only" mode ignores touch while a pen is in use. Tell the user that
  browsers cannot guarantee palm rejection.

TOOLS
- Ballpoint, fountain, fineliner, brush, pencil, calligraphy and custom pens,
  each visibly different (perfect-freehand may be used).
- Colour palette and custom picker, opacity, pressure sensitivity, smoothing,
  thin / medium / thick / extra thick plus a slider, saved favourite pens.
  Give the pencil a light texture.
- Highlighter: several colours and widths, its own layer, multiply blending
  on light paper and screen blending on dark. A single stroke must not darken
  where it crosses itself.
- Erasers: whole stroke, and partial (splits the stroke). Small, large and
  adjustable sizes with a size cursor. They never erase the paper.
- Zoom: Ctrl+wheel, trackpad pinch, buttons, 100%, fit page, fit width. Pan
  with a hand tool or Space+drag.
- Undo and redo cover writing and erasing.

TESTS THAT MUST PASS
1. Pen pressure changes thickness; a mouse gives an even line.
2. Write at 300% zoom, then fit page: nothing shifts.
3. Fast handwriting has no gaps or unwanted straight segments.
4. Highlighted writing stays readable and can be erased on its own.
5. A page full of writing still responds smoothly.

Finish with the DAY REPORT.
END OF DAY 2 PROMPT
```

## Day 3: Selection, shapes and measuring tools

```text
DAY 3 OF 11: SELECTION, SHAPES AND MEASURING TOOLS
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

SELECTION
- Freeform lasso, rectangle, click and multi-select for ink and shapes.
- Move, resize, rotate, cut, copy, paste, duplicate, delete, group, ungroup.
- Change colour and thickness of selected strokes.
- Add an object eraser, and "select" to the finger settings.

SHAPES
- Line, arrow, rectangle, square, circle, ellipse, triangle, polygon, star,
  curve, freeform shape, speech bubble, callout, and connectors that stay
  attached to shapes.
- Fill, outline colour, thickness, transparency, rotation.
- Snap to grid and alignment guides, each switchable.
- Shape recognition and straightening: hold still at the end of a stroke.
  Undo returns the hand-drawn original.

INSTRUMENTS
- Ruler: move, rotate to any angle, type an exact angle, change length, angle
  readout, cm and mm marks in page units, pen snaps to its edge, show/hide.
- Protractor: move, rotate, scales in both directions, draw a ray.
- Compass: set centre and radius in cm, draw an arc or full circle.
- Pointer tool and laser pointer (fading trail, never saved).

TESTS THAT MUST PASS
1. Lasso a handwritten word, move and resize it, then Undo.
2. A line drawn from 0 to 6 on the ruler still measures 6 cm after zooming.
3. Draw a 60 degree angle and a circle of radius 3 cm.
4. A connector follows a shape that is moved.

Finish with the DAY REPORT.
END OF DAY 3 PROMPT
```

## Day 4: Notebooks, paper and templates

```text
DAY 4 OF 11: NOTEBOOKS, PAPER, TEMPLATES, VIEW AND PAGE MENUS
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

NOTEBOOKS
- Many notebooks, sections and pages. Rename, duplicate, delete to Recycle
  bin, drag to reorder, move pages between sections.
- Favourites, recent pages, page descriptions, thumbnail view.
- Sort by created, modified, A to Z or custom order.
- Search titles and descriptions. The sidebar collapses completely.

PAPER (View menu)
- Colours: white, black, cream, grey, custom, transparent.
- Patterns: blank; ruled 7.1 mm; wide-ruled 8.7 mm; narrow-ruled 6.35 mm;
  small, large and custom grid; dotted; isometric; engineering graph (2 mm
  squares, bold every 1 cm).
- Adjustable spacing, line colour and contrast. On dark pages make new ink
  light so it stays visible.
- Sizes: A4, A3, A5, Letter, Legal, Tabloid, custom, infinite canvas.
- Portrait and landscape never delete content. If items fall outside, warn
  and offer "Scale to fit".
- Zoom: fit content and a typed percentage.
- Show or hide sidebar, ribbon, drawing bar, properties bar, thumbnails and
  status bar. Interface density. Browser full screen.

TEMPLATES
Blank, ruled, college-ruled, wide, narrow, grid, engineering graph, dotted,
isometric, music manuscript, mathematics working, Cornell notes, lesson plan,
meeting notes, to-do list, weekly planner, daily planner. Gallery with
previews; configurable; applying one to a used page keeps its content.

HISTORY MENU
Undo, redo, recent pages, Recycle bin.

PAGE MENU
New, duplicate, rename, move, clear, delete, paper, size, orientation,
template (reuse the canvas tab actions).

TESTS THAT MUST PASS
1. Move a page to another section and refresh: it stays there.
2. Change paper, size and orientation on a written page: no ink is lost.
3. Delete a section and restore it with all its pages.

Finish with the DAY REPORT.
END OF DAY 4 PROMPT
```

## Day 5: Text, insert tools and mathematics

```text
DAY 5 OF 11: TEXT, INSERT TOOLS AND MATHEMATICS
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

LAYERS
Paper, then inserted objects, then ink on top, so I can write and highlight
over text and pictures. Drawing tools make ink; the Select tool edits objects.

TEXT (use TipTap; never document.execCommand)
- Text boxes anywhere on the page: move and resize.
- Home menu: font, size, bold, italic, underline, strikethrough, text colour,
  highlight, box background, superscript, subscript, clear formatting,
  headings, paragraphs.
- Align left, centre, right, justify. Bulleted and numbered lists, indent and
  outdent, line and paragraph spacing, left-to-right and right-to-left.
- Cut, copy, paste, select all, duplicate, delete, find and replace on the
  current page, standard shortcuts. Typing joins the shared undo history.

INSERT
Tables (add and remove rows and columns), hyperlinks (http, https and mailto
only, opened in a new tab), bookmarks with a jump list, page breaks (where a
long canvas splits for export), date, time, special characters, symbols,
emoji.

MATHEMATICS (MathLive editor, KaTeX display)
Visual toolbar with fractions, square and cube roots, powers, indices,
subscripts, superscripts, summation, integrals, calculus notation, Greek
letters, inequalities, geometry symbols, matrices, brackets and operators.
Equations can be re-edited, moved and resized. Handwritten maths stays ink.

Add typed text to notebook search.

TESTS THAT MUST PASS
1. Mix bold, a numbered list and a table, refresh: all formatting remains.
2. Insert a fraction, a square root and a 2 x 2 matrix, then edit each.
3. Highlight over typed text: it remains readable.
4. Write in ink, type a sentence, press Undo: the typing is undone first.

Finish with the DAY REPORT.
END OF DAY 5 PROMPT
```

## Day 6: Media and documents

```text
DAY 6 OF 11: MEDIA AND DOCUMENT INSERTION
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

MEDIA
- PNG, JPG, WEBP and GIF by button, drag-and-drop or paste: move, resize,
  rotate, crop, write over. GIFs must keep animating.
- Audio and video files with playback controls and previews.
- Record microphone audio and webcam video. Check which formats the browser
  supports, release the camera and microphone afterwards, and explain what to
  do if permission is refused.
- In metadata.json add requestFramePermissions for "microphone", "camera"
  and "clipboard-read".

DOCUMENTS
- PDF: attach as a file, or insert as a printout (pages drawn on the canvas
  to write and highlight on). Use pdfjs-dist with its matching bundled worker.
- Word: preview with mammoth, sanitise the HTML, label it "formatting
  simplified".
- Excel: preview sheets, select cells and insert them as an editable table,
  keep the original. Use ExcelJS or the current SheetJS release from SheetJS
  itself, not the outdated "xlsx" package on npm.
- PowerPoint and other files: an attachment card with name, size and
  download. Suggest saving slides as PDF in order to write on them.

SAFETY
Show progress for large files, warn when storage is nearly full, and explain
unsupported or damaged files. Store each file once as an Asset.

TESTS THAT MUST PASS
1. Insert an image and a GIF, write over the image, refresh.
2. Record audio, play it after a refresh.
3. Insert a two-page PDF printout and write on page 2.
4. Upload a damaged or unsupported file: a clear message, no crash.

Finish with the DAY REPORT.
END OF DAY 6 PROMPT
```

## Day 7: PDF viewer and annotation

```text
DAY 7 OF 11: PDF VIEWER AND ANNOTATION
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

VIEWER (a reusable Reference component for tomorrow's split screen)
- Open PDFs, images and the Word and Excel previews from Day 6; keep
  several files open as tabs.
- Thumbnails, page navigation, jump to page, search, text selection, zoom,
  fit page, fit width, rotate, continuous scrolling.
- Render only nearby pages. Cancel outdated render tasks so one canvas is
  never rendered twice at once.

ANNOTATION
- Highlight, underline and strike through selected text; pen, eraser, shapes,
  lasso, sticky notes and comments; undo and redo.
- Scanned PDFs have no selectable text: say so, and keep the freehand
  highlighter available.
- Never change the original file. Save annotations separately in PDF page
  units so zoom and rotation cannot shift them.
- Export an annotated PDF with pdf-lib, respecting page rotation. Explain
  when a protected PDF cannot be exported.

TESTS THAT MUST PASS
1. Annotate pages 1 and 3, rotate, zoom and refresh: marks stay in place.
2. Export, then open in another PDF reader: marks line up.
3. A long textbook opens without freezing.

Finish with the DAY REPORT.
END OF DAY 7 PROMPT
```

## Day 8: Split-screen workspace

```text
DAY 8 OF 11: SPLIT SCREEN AND LESSON WORKSPACES
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

LAYOUT
- Reference panel (Day 7) and writing panel (the canvas with its page tabs).
- Side by side or top and bottom; draggable divider; collapse either side;
  show only one; swap; restore default; remember the layout.
- Separate zoom, scroll and undo for each panel, kept when the layout changes.
- The writing panel supports blank, ruled, grid, dotted, graph and custom
  paper with pen, highlighter, eraser, lasso, shapes, text, equations, ruler,
  undo and redo.

BEHAVIOUR
- The active panel has a clear border; tools and shortcuts apply to it.
- A stroke that starts in one panel can never mark the other.
- Changing PDF page or file never clears the writing canvas. Clearing a canvas
  never touches PDF annotations.
- Below 900 px wide show one panel at a time with a Reference / Board switch.

LESSON WORKSPACE
Save the reference files, layout and board pages together under a lesson name
and reopen them later.

TESTS THAT MUST PASS
1. Write on the board, turn five PDF pages: the writing remains.
2. Drag the divider, swap and stack the panels: nothing is lost or distorted.
3. Add, switch, clear and delete board pages while the PDF stays open.
4. Save a lesson, refresh, reopen it.

Finish with the DAY REPORT.
END OF DAY 8 PROMPT
```

## Day 9: Floating toolbar and teaching mode

```text
DAY 9 OF 11: FLOATING TOOLBAR, FULL SCREEN AND TEACHING MODE
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

FLOATING TOOLBAR
- Pen, colour, width, highlighter, eraser, lasso, select, ruler, protractor,
  shapes, text, equation, undo, redo, laser, zoom, previous and next page,
  add page, clear page (with confirmation).
- Compact icons with tooltips. Drag anywhere; dock left, right, top or bottom;
  collapse to one button; remember position; stay on screen after resizing or
  rotating. Optional auto-hide when idle (never while the pen is down), with a
  visible handle to bring it back. Key F shows or hides it.
- In split view it controls the active panel.

FULL SCREEN AND TEACHING MODE
- Fullscreen API, with a "focus mode" fallback where it is unsupported.
  Visible Exit button and Esc.
- Hide menus and enlarge the page. Change page with PageUp and PageDown (which
  presentation clickers send) and on-screen arrows.
- Laser, spotlight, straight-line pointer, arrows, text callouts, equations,
  symbols, ruler, protractor, graph-paper board, blank whiteboard.

RECORDING
- Record the screen with microphone using getDisplayMedia and MediaRecorder:
  start, pause, stop, download. Hide it where unsupported. Add
  "display-capture" to metadata.json.
- Do not add live collaboration, link sharing or live screen-sharing buttons.
  Describe what they would need in docs/FUTURE.md.

TESTS THAT MUST PASS
1. Dock the toolbar on all four sides, then shrink the window: still visible.
2. Exit full screen with Esc and with the button: content is unchanged.
3. Present five pages using only PageUp and PageDown.
4. Record 20 seconds and play the downloaded file.

Finish with the DAY REPORT.
END OF DAY 9 PROMPT
```

## Day 10: Export, import and settings

```text
DAY 10 OF 11: EXPORT, IMPORT, PRINTING AND SETTINGS
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first.

EXPORT
- Page as PDF, PNG or JPEG; section or notebook as PDF; annotated PDF; typed
  text as .txt; print a page or a notebook.
- Option to include or leave out the paper background. Transparency in PNG
  only. Ink, text, equations, tables and images must match the screen. Audio
  and video show as labelled placeholders.
- An infinite canvas exports only the used area, split into pages.
- Notebook backup: one .inkdesk (zip) file with schemaVersion and all assets.
- Offer the device share sheet for exported files where supported.
- Remind me to back up if I have not done so for 7 days.

IMPORT
Backups (validate, add as a copy, never overwrite), PDF, images, Word, Excel,
PowerPoint, audio and video. Report success or the reason for failure.

SETTINGS
- Appearance: theme, accent, density, interface text size, toolbar style and
  placement, sidebar behaviour, local display name (no accounts).
- Writing: default pen, colour, width, pressure, smoothing, palm rejection,
  finger behaviour.
- Workspace: page size, orientation, paper, zoom, split arrangement, toolbar
  position, teaching defaults.
- Shortcuts: list, reassign and warn about clashes. Do not use Ctrl+N, Ctrl+T,
  Ctrl+W or Ctrl+Shift+Delete. Single-letter keys are off while typing.
- Keep storage behind one interface so cloud sync can be added later.

TESTS THAT MUST PASS
1. Export a page with ink, text, an equation and an image: all appear.
2. Back up a notebook, delete it, import the backup: it is complete.
3. Change default pen and theme, refresh: both remain.

Finish with the DAY REPORT.
END OF DAY 10 PROMPT
```

## Day 11: All screens, quality and release

```text
DAY 11 OF 11: RESPONSIVE DESIGN, ACCESSIBILITY, SPEED AND FINAL TESTING
Read docs/PROJECT_RULES.md and docs/PROGRESS.md. Fix unfinished items and
bugs first. Add no large new features today.

SCREENS
- Design for 3440x1440, 2560x1440, 1920x1080, 1366x768, 1024x768, 768x1024
  and 390x844.
- No sideways page scrolling, overlapping or cropped controls. Touch targets
  at least 44 px. Phones get a simple toolbar and one panel at a time.
- Ultrawide screens use the width for the page and reference, not margins.
- Resizing and rotating never lose content.

QUALITY
- Keyboard access, visible focus, accessible names, good contrast, reduced
  motion respected.
- Load large notebooks and files gradually, with loading indicators.
- Drag-and-drop, right-click and long-press menus behave consistently.
- Click every button and menu item. Fix or remove anything that does nothing.

FINAL SCENARIOS
1 Create a notebook, section and page; type and handwrite.
2 Teach with a graphics tablet: write, erase, lasso and move.
3 Import a PDF and solve a question beside it.
4 Present full screen with a movable, collapsible toolbar.
5 Resize, swap, stack, hide and zoom split panels.
6 Insert images, tables, shapes, links, equations, media and documents.
7 Close the browser, reopen and continue.
8 Use it on an ultrawide, laptop, tablet and phone.
9 Export notes with handwriting as PDF and image.

Write docs/TEST_REPORT.md marking each Pass, Fail, or "Not tested by me,
please check". Only mark Pass for what you really verified.
Only if everything passes, make the app installable and usable offline after
the first load (PWA).

End with Built, Not done or limited, and a list of what I must test by hand.
There is no next prompt.
END OF DAY 11 PROMPT
```

---

## Testing tips

- **Use a full browser tab too.** Full screen, camera and stylus behaviour can differ inside AI Studio's preview pane.
- **Graphics tablet on Windows:** if pressure does not work, turn on **Windows Ink** in the tablet's driver settings, then restart the browser.
- **Notes belong to one web address.** Notes made in the preview will not appear at a shared or deployed link. Move them with a backup file (Day 10).
- **Before Day 10, use test content only.** Do not keep real lesson notes in the app until you can back them up.
- **Deployment can cost money.** Check the price shown before deploying.

## What was corrected in your original brief

| Problem | Fix in these prompts |
|---|---|
| "Sync", "Share" and "User profile" had nothing behind them | Save status, export and a local display name |
| Page and History menus were listed but not described | Both now have defined contents |
| Pages and teaching whiteboards could become separate systems | One page type, shown in the sidebar and the canvas tabs |
| "Every button works" clashed with building in stages | Unbuilt features have no button |
| Palm rejection and full screen are not guaranteed in browsers | Pen-only mode and a focus-mode fallback |
| PowerPoint and Word cannot be reproduced exactly | Honest preview or attachment |
| One huge prompt is likely to give shallow or broken features | 11 focused days, each with tests |
