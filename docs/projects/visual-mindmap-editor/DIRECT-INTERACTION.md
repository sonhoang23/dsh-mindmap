# Direct Interaction redesign (MM-DIRECT)

2026-12-09 — owner tested MM-EDITOR and reported excessive steps for simple changes; approved Direct Interaction redesign. Scope: inline editing, floating controls, keyboard-first flow, drag/drop and mobile polish. Reuse validated source engine, history, explicit save and host boundaries. No persistent IDs or new file write API.

| ID | Scope | Status |
| --- | --- | --- |
| DI1 | Inline label edit and provisional node creation, Enter/Esc/valid blur | LIVE_PENDING |
| DI2 | Floating selected-node toolbar, more menu, compact history/save, picker fallback | LIVE_PENDING |
| DI3 | Canvas-scoped Tab/Shift+Tab, spatial arrow navigation and IME handling | LIVE_PENDING |
| DI4 | Dedicated drag handle, before/child/after destination, atomic verified move | LIVE_PENDING |
| DI5 | Mobile visual viewport, regression tests, documentation, live acceptance | LIVE_PENDING |
| DI6 | Inline editor sizing refinement | LIVE_PENDING |
| DI7 | Keyboard-accessible branch movement | LIVE_PENDING |
| DI8 | Searchable, ancestry-aware move destinations | LIVE_PENDING |
| DI9 | Accent-insensitive move destination search | LIVE_PENDING |
| DI10 | Searchable node picker and inline Editing export fix | LIVE_PENDING |
| DI11 | Keyboard-navigable picker and move target listboxes | LIVE_PENDING |
| DI12 | Reading-mode node search, multi-word filtering, Escape fix | LIVE_PENDING |
| DI13 | Keyboard branch fold/unfold (`Space`), Reading/Markdown `Ctrl+S`, compact focus restore | LIVE_PENDING |
| DI14 | Editing-mode automatic canvas focus & panel-wide `Ctrl+S` / `Ctrl+Z` / `/` shortcuts | LIVE_PENDING |
| DI-A13 | Viewport-only persistence without renderer redraw | LIVE_PENDING |

Design: public screenRect and render/zoom/fold events drive CSS-pixel overlay. No shadow DOM edits. New node is provisional until valid text is applied, so cancel leaves Markdown/undo untouched. Leaf deletion without dialog, subtree deletion still confirms; undo available. Escape deselects canvas, then Tab traverses normally; inputs preserve native focus/IME. Keep advanced functions hidden in more menu and accessible picker available. Drag begins on dedicated handle, not canvas body, to preserve pan and pinch. All live interaction still requires DSH acceptance.

Baseline: addf100b; prior CI 93/93, artifact workflow success. Prior user feedback confirms basic CRUD usable but cumbersome, not full acceptance.

- DI1–DI3 CI [48269359970](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48269359970): 96/96 tests, typecheck/build/bundle audit. No live UI acceptance yet.
- DI4: dedicated pointer-capture handle, drag/drop marker and ghost, exact destination validation cached per node/zone, staged atomic move (one undo), stale/cycle/opaque/root guard, no clipboard mutation. CI pending.

- DI4 first CI [48269819409](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48269819409) found optional renderer hit node ID. Guard it before lookup. Added exception-safe drop preview and improved sibling input positioning, compact viewport/keyboard clipping, menu toggle and offscreen selection fallback. Recheck pending.

- DI4/DI5 corrected CI [48270071739](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48270071739), 6ae4ff6: 99/99 tests, 15 files, typecheck/build/bundle audit passed. Documentation updated. All five tasks implemented in source; real desktop/mobile interaction remains unverified. No release, no version bump, no new writable Native API.

## DI6 — Inline editor sizing refinement

Owner has seen the redesigned editor on desktop and reports text field too small; mobile not tried. Enlarge preferred width and height independent of zoom, wrap display only, 16px font, separate action footer and viewport cap. DI6 source implementation verified by [CI 48274293036](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48274293036): 102/102 tests, typecheck/build/bundle audit and artifact upload. Status LIVE_PENDING; all live acceptance remains pending.

## DI7 — Keyboard-accessible branch movement

Activating the move handle by keyboard opens destination and before/child/after controls. The command uses the same source validation, relation remapping, history transaction, and focus restoration as pointer drag. Local `pnpm run check` passed 137/137 tests, typecheck, build and bundle audit; keyboard/screen-reader live acceptance remains pending.

## DI8 — Searchable move destinations

The move picker filters by node label or ancestor breadcrumb and shows the full path; duplicate sibling labels get numbered in place so even repeated full paths remain distinguishable. Search is local to the current source map; validated move semantics are unchanged. Automated checks and live acceptance are recorded in CHECKPOINT/ACCEPTANCE.

## DI9 — Accent-insensitive destination search

Search matching ignores Unicode combining marks and Vietnamese `đ`/`Đ`, so users can find accented labels without typing the diacritics. Breadcrumbs and saved Markdown retain their original spelling. Only local filtering changes; move validation and the one-step history transaction remain unchanged.

## DI10 — Searchable node picker and inline Editing export fix

The Editing-mode node picker (`☷`) now filters all editable and read-only nodes by label or ancestor breadcrumb (case- and accent-insensitive, including `đ`/`Đ`) with live result count and single-match Enter jump. Also fixes `NodeEditorUI`'s `onExport` callback in `MindmapPanel` for non-sidecar inline documents so `Xuất MD` and `Ctrl+S` invoke `exportMarkdown()` instead of returning the function reference uncalled. Automated typecheck, unit tests, build, and bundle audit pass; live DSH/device interaction remains pending.

## DI12 — Reading-mode node search & multi-word filtering

Extracts `NodePickerMenu` so Reading mode (`!editing`) also exposes **Tìm node** in the desktop toolbar and compact/mobile menu, jumping to any node via `mm.focusNode(id, { animate: true })` (unfolding collapsed ancestors without mutating Markdown). Updates `searchNodeTargets` to match space-separated multi-word queries across ancestor breadcrumbs (case- and Vietnamese-accent-insensitive), and fixes `act('escape')` in `NodeEditorUI` to close an open `picker` or `moveMode` before deselecting. Automated typecheck, unit tests, build, and bundle audit pass; live DSH/device acceptance remains pending.

## DI13 — Keyboard branch fold/unfold, Reading/Markdown Ctrl+S & compact focus restore

Adds `Space` (`toggleFold`) in `editorShortcut` so keyboard users in Editing mode can collapse/expand the selected node's branch via `mm.setFoldedIds`, extends `readingShortcut` with `Ctrl+S`/`Cmd+S` (`save`) for both Reading mode and the raw Markdown editor, and restores focus to `mobileMenuButtonRef` on compact/mobile viewports after using Reading-mode **Tìm node**. Automated typecheck, unit tests, build, and bundle audit pass; live DSH/device acceptance remains pending.

## DI14 — Editing-mode canvas focus & panel shortcuts

Focuses `<markmap-view>` on desktop when entering Editing mode via **Chỉnh sửa node** so canvas keyboard shortcuts work immediately, and adds `editingPanelShortcut` so `Ctrl+S`/`Cmd+S` (across inline node inputs and toolbar controls) and `Ctrl+Z`/`Ctrl+Y`/`/` (on non-input toolbar controls) work without triggering the browser Save Page dialog or stealing native input undo. Automated typecheck, unit tests, build, and bundle audit pass; live DSH/device acceptance remains pending.
