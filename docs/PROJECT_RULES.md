# Inkdesk Project Rules & Specification

## RULES (every day)
1. React, TypeScript (strict) and Tailwind. A client-side app that stores data in IndexedDB. No Gemini API, Firebase, accounts or paid services.
2. No fake controls. An unbuilt feature has no button. A feature the browser or device cannot do is hidden or explains why.
3. Never remove or break earlier features.
4. Add a library only when it earns its place. Use stable versions, pin them in package.json, and bundle fonts, icons and workers (no CDN links).
5. Every content change goes through one undoable command system.
6. Store positions in page units (96 units = 1 inch, 3.7795 units = 1 mm), never in screen pixels.
7. Every error shows a plain message saying what happened and what to do. Never fail silently and never lose work.
8. Before calling a day done: run the type check and production build, fix all errors and check the console. Never claim to have tested something you did not.
9. If a day is too big for one reply, complete whole features first and list the rest under Unfinished. No half-wired code or TODO placeholders.

## DAY REPORT (end every day with this, in this order)
- Built
- Not done or limited
- How to test: numbered steps with expected results
- NEXT PROMPT: one code block (language: text), with no code blocks inside, under 500 words, that I can paste unchanged. It starts "DAY [n] OF 11", says to read docs/PROJECT_RULES.md and docs/PROGRESS.md, lists unfinished items and bugs first, then that day's ROADMAP tasks and tests, and ends "END OF DAY [n] PROMPT".

## DESIGN
- Calm and uncluttered; the page is the focus. Sentence-case labels, Lucide icons with tooltips, visible keyboard focus.
- Light colours as CSS variables: desk #E8ECF2, surface #FFFFFF, text #17233F, ink-blue accent #2253C8, marking red for delete #C22F2F, highlighter yellow to mark the active tool #FFE14D.
- Dark: desk #121826, surface #1C2436, text #E8EDF7, accent #8AABFF, red #FF8A80.
- Theme presets: Light, Dark, Blue, Purple, Neutral, Follow system, plus a custom accent colour.
- Font: Atkinson Hyperlegible (clear when projected), 14 px minimum.
- Helpful empty states, and confirmation before anything destructive.
- One signature element: canvas page tabs shaped like exercise-book index tabs. Keep everything else quiet.
- Layout:
  | name | notebook title | menus | undo redo | save status |
  | sidebar |               canvas page                    |
  | sidebar | < [Page 1] [Page 2] [Page 3] + >        zoom  |
- Menus: Home, Insert, Draw, View, Page, History, Settings. A menu appears only once it has working items.

## DATA (design it all now so later days fit)
- Notebook > Section > Page > Elements.
- Page: id, sectionId, title, description, order, favourite, size, orientation, paper (colour, pattern, spacing, line colour), template, createdAt, updatedAt, deletedAt.
- Element: a typed union (stroke, shape, text, equation, table, image, media, attachment, printout) with id, pageId, position, size, rotation, layer order and groupId.
- Stroke: tool, colour, width, opacity, points (x, y, pressure, tiltX, tiltY, time).
- Also: Asset (each file stored once, referenced by id), PdfDocument, PdfAnnotation (in PDF page units), Settings, schemaVersion for upgrades.
- Keep interface state, drawing state and storage code separate, in modules: shell, notebooks, canvas, ink, shapes, text, insert, pdf, split view, toolbar, templates, teaching, storage, import/export, settings.

## ROADMAP
1. Foundation and canvas pages
2. Ink engine: pens, highlighter, erasers, stylus, zoom, undo
3. Selection, shapes, ruler, protractor, compass, laser
4. Notebooks, sidebar, paper styles, templates, View and Page menus
5. Text formatting, tables, links, symbols, maths equations
6. Images, audio, video, recording, document files
7. PDF viewer and annotation
8. Split screen and lesson workspaces
9. Floating toolbar, full screen, teaching mode, screen recording
10. Export, import, printing, settings, shortcuts
11. Responsive layouts, accessibility, speed, final testing
