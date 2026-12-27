# MM-EDITOR — Acceptance and regression matrix

All cases are TODO until evidence is recorded. Automated CI and live acceptance are separate; update each result with commit, environment, tester, result and link. Run `pnpm install --frozen-lockfile` and `pnpm run check` (typecheck/Vitest/build/bundle audit). Do not weaken audit.

| Case | Scenario | Expected | Gate |
| --- | --- | --- | --- |
| A01 | Open old .mindmap.md in Reading mode | Existing rendering/links/fold/zoom/Fit unchanged; no writes | E3 |
| A02 | Edit heading and list label incl. inline link, CJK/Vietnamese, emoji | Correct source slice only; preserve markup and encoding | E1 |
| A03 | Add sibling after subtree; add child in nested list and heading | Correct order/parent/indentation; no accidental new sibling | E1 |
| A04 | Delete subtree vs delete-promote with notes | Correct ranges and descendants; confirmation; safe root restriction | E1/E3 |
| A05 | Ordered/task list, blank lines, CRLF, BOM, comments/frontmatter | Preserve untouched bytes/markers; maintain parseability | E1 |
| A06 | Mixed heading/list, table, fence, reference definitions, Setext, HTML | Supported edits correct; ambiguous operations refused without changes | E1 |
| A07 | Repeated labels, synthetic root, stale node reference after raw edit | Exact target or safe refusal; no wrong-node mutation | E1/E2 |
| A08 | Undo/redo many commands, branching history, cancel and no-op | Correct draft/selection; new edit clears redo; bounded history | E2 |
| A09 | Raw editor -> visual -> raw, IME composition | Shared draft, consistent dirty state; no stale offset usage | E2/E3 |
| A10 | Move camera while editing, edit name/structure, resize and undo | Preserve viewport, unrelated folds and appearance; selection remapped or fallback | E2 |
| A11 | Content dirty during state autosave / file write | No background content write; pending settings serialized safely; explicit YAML wins | E2 |
| A12 | Concurrent external edit immediately before save | Conflict, original external bytes safe, local draft retained/exportable | E2/E4 |
| A13 | Native with Better Sidebar disabled and local Studio | All core CRUD draft/Undo/Redo, export copy; no source save claim | E4 live |
| A14 | Better Sidebar writable / missing mtime / read-only | Explicit save only when allowed; reopen correct; stale writes rejected | E4 live |
| A15 | Desktop shortcuts and focus; input text undo/Tab/IME | Scoped shortcuts; host unaffected; accessibility controls | E3 live |
| A16 | Mobile Android Chrome and iOS Safari; keyboard, pinch, tap, rotation | No accidental edit, reachable actions, no keyboard obstruction, retained zoom | E4 live |
| A17 | Move up/down, promote/demote across allowed types | Correct source and hierarchy; unsupported transitions refused; no cycles | E5 |
| A18 | Duplicate/cut/copy/paste subtree, duplicate labels and notes | Correct parent/ordering/content, fresh mapping; clipboard errors safe | E5 |
| A19 | Large map 100 and 1000+ nodes; repeated edits/undo | Record real timings/latency/memory; no write per keystroke; acceptable interaction | E6 |
| A20 | Export SVG/PNG/MD, theme/layout/width, reading state reload, fold IDs | No regressions in previous feature; config compact; body intact | E6 |
| A21 | Reload/close/discard with unsaved content | Guard where supported; no silent discard on controlled transitions; truthful limitations | E4 |
| A22 | Clean install/restart native and integrated with built client | No loader errors, correct features, document exact DSH version/profile | E6 live |

## Results log
- Planning baseline: no new CRUD tests executed; all cases pending.
- Template: case | commit | automated/live | DSH/browser/device | result | evidence | remaining issue.

- Phase 0 automated contract: 1cc7383, CI [48212312244](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48212312244), 53/53. Parser source offsets, duplicate IDs, synthetic roots, runtime method existence only.
- Phase 1 initial source-map/rename: 91f2cc9, CI [48212729388](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48212729388), 60/60. A02/A05/A07 engine coverage; no live acceptance.
- Phase 1 structural commands: ad1dd7c, CI [48213190358](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48213190358), 69/69. A03/A04/A05/A06 engine coverage, bounded supported syntax; no UI acceptance.

- Phase 1 final gate: 11e6a60, CI [48213637024](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48213637024), 74/74 total (21 editor tests). Covers label and contiguous paragraph note edits, create/delete, safe promote, stale refs, source preservation, unsupported negative cases. A02–A07 engine checks passed for supported grammar; A04/A07 UI integration and all live acceptance still pending.

- Phase 2 history: CI 48215031197, 79/79; revision/undo/redo/coalescing/rebase/remap pure tests; shared draft integration CI 48215185235 passed. A08–A12 real lifecycle pending.
- Phase 3/4 UI: first CI 48215446270 failed TypeScript option mapping syntax; corrected fb0dbff, CI 48215519056, 81/81. Type declarations, scoped keys and gesture policy verified; A01/A09/A10/A13–A16/A21/A22 live pending.
- Phase 5 engine/controls: CI 48215892817 initially 87/88 due heading promotion extra newline; fixed 786d2df, CI 48216046416, 88/88. A17–A18 engine tests passed for supported syntax, actual interaction pending.
- Phase 6 stabilization: 6d3d605, [CI 48216442365](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48216442365), 93/93, 14 files, build/audit success. A11 explicit save policy tests pass (dirty/edit mode, conflict guard and manual YAML precedence/fallback); A19 engine benchmark (Linux/Node v24.22.3) 101 nodes: parse 64.58ms / five renames 70.82ms / five undos 0.64ms; 1001 nodes: 108.73ms / 397.05ms / 0.27ms. Not real browser latency; A19 UI acceptance pending. A20 existing unit tests/build pass, live regression remains pending. A22 CI builds transient generated bundle; install/restart not run.

## Direct Interaction (MM-DIRECT) acceptance — live pending

| Case | Scenario | Expected |
| --- | --- | --- |
| DI-A01 | Desktop double click/F2, enter, valid blur, invalid input, Esc | Inline form follows selected node, no permanent panel, one history entry per successful edit; cancel/invalid does not mutate source |
| DI-A02 | Add child with +/Tab, sibling with Enter repeatedly | Provisional input is positioned near node; cancel no empty node; successful apply focuses canvas and selects new node |
| DI-A03 | Zoom/pan/resize, select offscreen, ⋯ and picker | Toolbar/inline position tracks public rect; controls remain reachable; menu toggles; no accidental link opening |
| DI-A04 | Arrows, Tab, Shift+Tab, Escape, IME | Spatial selection; selected canvas commands scoped; Escape then Tab leaves canvas; native input composition unaffected |
| DI-A05 | Delete leaf and Ctrl+Z; delete branch and cancel | Immediate leaf deletion is undoable; branch confirmation remains; no source mutation on cancel |
| DI-A06 | Dedicated handle, before/child/after, invalid target/cycle/cancel | Valid target marker, exactly one undoable source mutation; cancelled/stale/invalid drop no mutation; normal canvas pan/pinch unchanged |
| DI-A07 | Mobile Android/iOS touch, rotate, virtual keyboard | Tap selects; toolbar buttons usable; input clamped to visible viewport; no permanent bottom sheet; drag handle only; no accidental drop |
| DI-A08 | Apply/blur then save/export, external edit, reopen | Latest shared draft written only via existing permitted callback or exported copy; manual YAML and reading state preserved; conflict retains draft |
| DI-A10 | Keyboard-only movement: focus handle, choose target and before/child/after, apply/cancel, then undo | Controls reachable and announced; valid move creates one undo step; invalid/stale move leaves Markdown unchanged; pointer drag/pan unchanged |
| DI-A11 | Search move targets in a large map with duplicate labels | Search matches label and ancestor path; duplicate destinations are distinguishable; no-match state is clear; valid move and undo remain correct |
| DI-A12 | Search accented/Vietnamese labels with diacritics omitted | Matches case/diacritic-insensitively (including đ/Đ); displayed names, source Markdown, validated move and undo remain unchanged |
| DI-A13 | Pan/zoom or fold, wait for state persistence, then continue interacting | Viewport-only persistence does not redraw/reset the map; reopening restores saved state; content/appearance updates still render |
| DI-A14 | Search node picker on large/read-only maps; export inline Mindmap via Editing `Xuất MD` / `Ctrl+S` | Picker filters by label/path/diacritics and jumps to selected node; inline Editing export downloads `.md` file |
| DI-A15 | Keyboard-navigate node picker (`/`, `ArrowUp`/`ArrowDown`/`Enter`) and move destination listbox (`⠿`); copy/cut feedback | Visible listbox updates active option, jumps/moves on `Enter`, caps DOM at 150 items on large maps, and announces copy/cut |
| DI-A16 | Reading-mode **Tìm node** search (desktop & compact menu), multi-word breadcrumb query (`beta shared`), and `Escape` closing picker/move menu | Reading mode jumps to folded/offscreen nodes without mutating Markdown; multi-word queries match across breadcrumbs; `Escape` closes menu before deselecting |
| DI-A17 | Keyboard `Space` fold/unfold on selected node in Editing mode; `Ctrl+S`/`Cmd+S` in Reading and Markdown views; compact Reading picker focus restore | `Space` collapses/expands selected branch without mouse; `Ctrl+S`/`Cmd+S` saves or exports without browser Save Page dialog; compact **Tìm node** restores focus to menu button |
| DI-A18 | Enter Editing mode via **Chỉnh sửa node** and press shortcuts immediately; press `Ctrl+S` inside an inline node input or toolbar button | Desktop canvas receives focus automatically; `Ctrl+S` commits/saves without browser Save Page dialog; `Ctrl+Z`/`/` work on toolbar buttons while inline inputs keep native undo |

Automated evidence: CI 48269359970 passed 96 tests; first drag CI 48269819409 failed optional hit node ID type and was corrected in 6ae4ff6; [CI 48270071739](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48270071739) passed 99/99, 15 test files, typecheck/build/bundle audit. Pure tests cover spatial geometry, viewport bounds, shortcut policy, exact-source before/after/child drag, descendant remap, stale/cycle/root/no-op. No browser/DSH interaction tests run; all DI live cases remain pending.

- DI-A09 (live pending): rename at low zoom, create child/sibling, edit long Vietnamese/CJK/Markdown label and notes, resize viewport with mobile keyboard; readable wrapping, footer reachable, text not truncated, source single-line contract and Enter/Esc unchanged. Geometry unit tests added; desktop/mobile interaction not yet verified.

DI6 automated evidence: CI 48274293036 passed 102/102; geometry tests now six, including three sizing cases. DI-A09 live pending.

DI7 automated evidence: local `pnpm run check` passed 137/137 tests, typecheck, build and bundle audit. No live screen-reader or DSH acceptance run; DI-A10 remains pending.

DI8 automated evidence: local `pnpm run check` passed 141/141 tests across 23 files, typecheck, build and bundle audit. Focused tests cover repeated ancestor paths, duplicate sibling ordinals, case-insensitive search, self/descendant exclusion and stale refs. Live large-map and mobile acceptance for DI-A11 pending.

## P17 browser evidence (not live DSH)
- CI 48921390935 and 48921583144: actual Chromium built-client native registration fixture; desktop 1200x800 F2 rename and no source-write permission; 390x844 simulated touch selection. Passed baseline smoke. Not physical device acceptance.
- CI 48921865025 and 48922145808: expanded desktop rename, sibling add/delete, undo/redo reached three-source selection; failed waiting for convergence port. Pair export and expanded mobile not reached. Full browser gate remains failing. Do not mark DI-A06/07/08, A13–16, A21/22 live complete. Add diagnostics and investigate selection/port before release.


P16–P19 follow-up: CI [48923963701](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48923963701) passed 192/192 plus desktop pointer convergence/CRUD/undo/redo, portable pair export/reopen/import, Fit, simulated touch rename and simulated Better Sidebar CAS save/reopen/conflict draft retention. CI 48924215624 and 48924421542 passed core/package and desktop graph overlay Fit; render observations (101/1001/1501 nodes) 40/283/357 ms on the latter run, not device benchmarks. Extended mobile touch drag opened result form but confirmation did not submit; d1e9623 explicitly activates button/Enter, preserving IME guard. Extended verification and actual DSH/device acceptance remain separate. Bounded scan, safe pair copy and backup restoration are implemented; no atomic destructive lifecycle via public Better Sidebar v0.32.1 API. No stable release.

- P21 batch migration: unit tests cover bounded read-only planning, backup contents, conflict-stop behavior and visible skip-summary truncation; the browser fixture covers integration flow and draft protection. Local 203/203 threaded tests, typecheck/build/audit pass; real DSH folder-menu and download acceptance remain pending.

- 2026-12-21 viewport persistence regression (`d858769`): source-level fix skips Markmap redraw after reading-only viewport/fold persistence. Full threaded suite 204/204; typecheck/build/audit passed. No live DSH reproduction or confirmation performed; the reported host experience remains pending live retest.

- 2026-12-22 searchable node picker & inline Editing export (`DI10` / `DI-A14`): `pnpm run check` passed (typecheck, 206/206 Vitest tests across 29 files, build and client bundle audit). Automated tests cover `dispatchEditorExport` (both pair and inline modes) and `findPickerTargets` (editable + read-only nodes, breadcrumbs, duplicate ordinals, Vietnamese diacritic folding). Live DSH browser/device acceptance remains pending.

- 2026-12-23 keyboard-navigable picker & move target listboxes (`DI11` / `DI-A15`): `pnpm run check` passed (typecheck, 209/209 Vitest tests across 30 files, build and client bundle audit). Automated tests cover `editorShortcut` (`/` -> `pickNode`, modifier/IME guards), `stepTargetIndex`, and `limitTargets`. Live DSH desktop/mobile/screen-reader acceptance remains `LIVE_PENDING`.

- 2026-12-24 Reading-mode node search & multi-word filtering (`DI12` / `DI-A16`): `pnpm run check` passed (typecheck, 209/209 Vitest tests across 30 files, build and client bundle audit). Automated tests cover space-separated multi-word breadcrumb/diacritic queries in `tests/move-targets.test.ts`. Live DSH desktop/mobile/screen-reader acceptance remains `LIVE_PENDING`.

- 2026-12-27 Keyboard branch fold/unfold, Reading/Markdown `Ctrl+S` & compact focus (`DI13` / `DI-A17`): `pnpm run check` passed (typecheck, 210/210 Vitest tests across 30 files, build and client bundle audit). Automated tests cover `toggleFold` (`Space`) and `readingShortcut` (`Ctrl+S`/`Cmd+S`) in `tests/editor-shortcuts.test.ts`. Live DSH desktop/mobile/screen-reader acceptance remains `LIVE_PENDING`.

- 2026-12-28 Editing-mode canvas focus & panel shortcuts (`DI14` / `DI-A18`): `pnpm run check` passed (typecheck, 211/211 Vitest tests across 30 files, build and client bundle audit). Automated tests cover `editingPanelShortcut` in `tests/editor-shortcuts.test.ts`. Live DSH desktop/mobile/screen-reader acceptance remains `LIVE_PENDING`.
