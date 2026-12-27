# MM-EDITOR — Task tracker

Status values: TODO | IN_PROGRESS | BLOCKED | DONE | LIVE_PENDING. No implementation tasks are complete at planning baseline. Update status and evidence at each session; keep IDs stable.

| ID | Task | Depends on | Status |
| --- | --- | --- | --- |
| E0.1 | Verify parser source offsets, node kinds, duplicate/synthetic roots, notes ranges | — | DONE |
| E0.2 | Verify public hitAt/selection/focus/transform/fold APIs and event coordinates against pinned Markmap; no private DOM/store reliance | — | DONE |
| E0.3 | Inspect native/local and Better Sidebar save/reload lifecycle; document supported capability matrix | — | DONE |
| E0.4 | Create mixed Markdown fixtures, supported/unsupported syntax rules and API/patch design ADR | E0.1–3 | DONE |
| E1.1 | Build revision-bound source map; validate source ownership and spans | E0.4 | DONE |
| E1.2 | Pure patch application; nonoverlap/UTF-16/bounds/unchanged-slice validation; reparse semantic guards | E1.1 | DONE |
| E1.3 | Rename mapped heading/list label; preserve inline Markdown/markers | E1.2 | DONE |
| E1.4 | Add child and sibling using source-specific insertion rules | E1.2 | DONE |
| E1.5 | Delete subtree; delete-promote only safely representable cases, root guards | E1.2 | DONE |
| E1.6 | Edit owned multiline notes; reject ambiguous notes/opaque syntax | E1.2 | DONE |
| E1.7 | Unit and negative fixtures; phase 1 gate | E1.3–6 | DONE |
| E2.1 | Shared transaction history (Undo/Redo; bounded memory; selection context) | E1.7 | DONE |
| E2.2 | Integrate raw/visual draft revision, dirty state and stale-ref protection | E2.1 | LIVE_PENDING |
| E2.3 | Explicit save, export, conflict handling and state autosave serialization | E2.2 | LIVE_PENDING |
| E2.4 | Preserve camera/selection/fold remapping on edits and undo; guard resize/refit | E2.2 | LIVE_PENDING |
| E2.5 | Lifecycle/history/persistence integration tests; phase 2 gate | E2.3–4 | LIVE_PENDING |
| E3.1 | Reading/Editing mode, node select/deselect and visual highlight | E2.5 | LIVE_PENDING |
| E3.2 | Contextual toolbar/menu, quick edit and node notes editor | E3.1 | LIVE_PENDING |
| E3.3 | Child/sibling/delete operations UI, confirmation/count/Undo feedback | E3.2 | LIVE_PENDING |
| E3.4 | Keyboard shortcuts, focus, IME and accessible controls | E3.2 | LIVE_PENDING |
| E3.5 | Desktop regression and editor integration tests; phase 3 gate | E3.3–4 | LIVE_PENDING |
| E4.1 | Mobile edit mode, tap select, bottom sheet, safe area/keyboard/rotation | E3.5 | LIVE_PENDING |
| E4.2 | Native and Studio draft/export copy, truthful write availability | E3.5 | LIVE_PENDING |
| E4.3 | Better Sidebar guarded save and conflict UX; regression of state autosave | E3.5 | LIVE_PENDING |
| E4.4 | Real desktop/mobile/native/integrated P0 acceptance and P0 candidate review | E4.1–3 | LIVE_PENDING |
| E5.1 | Move sibling up/down within valid source container | E4.4 | DONE |
| E5.2 | Promote/demote, safe reindent/heading depth and cycle prevention | E5.1 | DONE |
| E5.3 | Duplicate subtree with new mapping, preserve notes and syntax | E5.1 | DONE |
| E5.4 | Internal cut/copy/paste branch; clipboard permission and stale refs | E5.2–3 | DONE |
| E5.5 | Structural editor controls and test matrix; phase 5 gate | E5.4 | LIVE_PENDING |
| E6.1 | Performance benchmark, accessibility and all regression tests | E5.5 | LIVE_PENDING |
| E6.2 | Update README EN/VI, CHANGELOG, user/developer docs and handover | E6.1 | DONE |
| E6.3 | Full CI, real DSH acceptance, rebuild bundle and review release readiness | E6.2 | LIVE_PENDING |
| E6.4 | Version/release decision (separate authorization; otherwise explicitly pending) | E6.3 | BLOCKED |

Progress is by verified tasks, not estimates. Add evidence under each session in CHECKPOINT and links here when a task changes state. The planning documents themselves are not implementation progress.

- E0.1–E0.4 evidence: [Phase 0](PHASE-0.md), [CI 48212312244](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48212312244), 53 tests passed; live renderer pointer and declaration checks remain Phase 3 adapter gates.
- E1.1–E1.3: source map, patch transaction and rename implementation authored; exact CI pending.

- E1.1–E1.3: [91f2cc9](https://github.com/sonhoang23/dsh-mindmap/commit/91f2cc902cc3679c7bd2c84f6609562d0b35fce4), [CI 48212729388](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48212729388), 60/60 tests, typecheck/build/bundle audit passed.
- E1.4–E1.5: add child/sibling, subtree delete and guarded list promote implementation/tests authored; CI pending.

- E1.4–E1.5: [ad1dd7c](https://github.com/sonhoang23/dsh-mindmap/commit/ad1dd7c07a2ef2d41eb0cbabe58613d07734ed1c), [CI 48213190358](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48213190358), 69/69 tests, typecheck/build/audit passed. Delete-promote intentionally limited to validated plain nested lists.
- E1.6–E1.7: direct paragraph notes and unified command dispatcher implemented; verify final Phase 1 CI before advancing.

- E1.6–E1.7 first CI [48213504084](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48213504084): 73 passed, 1 failed due to selecting the wrong duplicate fixture. Corrected fixture, verification pending.

- E1.6–E1.7: corrected fixture [11e6a60](https://github.com/sonhoang23/dsh-mindmap/commit/11e6a60bbc11d45619b79404e2b4abff9923de34), [CI 48213637024](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48213637024), 74/74 tests (9 files), typecheck/build/bundle audit passed. Phase 1 complete at the pure-engine gate; no UI or live host acceptance implied.

- E2.1: bounded shared history and command ID correspondence implemented; CI pending.

- E2.1 CI 48215031197: full check passed. E2.2–E2.5 shared draft/history and renderer restore integration authored; check pending, live verification remains separate.

- E2.2–E2.5 CI 48215185235 passed; browser lifecycle acceptance pending. E3/E4 visual UI and mobile panel implemented, verification pending.

- P0 visual UI CI 48215519056 passed 81 tests; initial syntax failure 48215446270 corrected. Live DSH acceptance not available. Owner requested entire implementation in this session: P1 pure commands authored with independent verification; release gate remains closed.

- E5.1–5.4 initial CI 48215892817: 87/88 passed, promotion roundtrip introduced one extra blank line; fixed separator using existing source gap, and connected P1 UI/internal clipboard. Re-verification pending.

- E5.1–E5.5 CI 48216046416 passed 88/88; engine tasks verified, visual P1 live acceptance pending. E6.1 stabilization: atomic content/state save, form/autosave protection, pointer and focus hardening, large-map benchmark tests authored; final CI pending.

- E6.1: [CI 48216442365](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48216442365) passed 93/93 (14 files), including 101/1001-node engine benchmark; live responsiveness/accessibility not verified.
- E6.2: README EN/VI, CHANGELOG, development architecture, user guide, tracker/checkpoint and acceptance updated.
- E6.3: CI builds/audits transient client; final workflow also retains an artifact of generated lib. Actual DSH installation and live acceptance still pending. No committed generated bundle refresh.
- E6.4: release/version explicitly held until live acceptance and owner release decision. Not a code blocker for testing from source.

## Subsequent Direct Interaction redesign

See [DIRECT-INTERACTION.md](DIRECT-INTERACTION.md) for DI1–DI5, all LIVE_PENDING after CI 48270071739 (99 tests). Existing 34-task baseline counts unchanged; real DI and baseline host acceptance, then release, remain outstanding.

- DI6: larger inline editor, CI 48274293036 passed 102/102; LIVE_PENDING (desktop feedback addressed in source; mobile not tested).

- DI9 / DI-A12: local TypeScript check, threaded Vitest (143/143 across 23 files), build and client bundle audit passed. The default `pnpm run check` invocation could not spawn Vitest fork workers (`spawn EPERM`) in the sandbox; all script stages passed separately with the thread pool. Generated `lib/client.js` updated. Accent-insensitive matching covers Vietnamese marks and `đ/Đ`, including decomposed input; live keyboard/screen-reader/mobile acceptance remains pending. Upstream CI 48737259718 passed on 5d816e0; Git fetch remains unavailable without credentials.

- 2026-12-18 scheduled review: no task status changed. Existing source-level requests #4–#10 and P21 preview clarity are implemented/tested; no new source change was justified without live user evidence. Local typecheck, threaded suite (203/203 across 29 files), build and bundle audit passed; default Vitest fork startup remains blocked by `spawn EPERM`. All native/integrated/device/screen-reader acceptance remains LIVE_PENDING. Review evidence is in checkpoint commit `af27c3c`; push remains blocked by missing GitHub credentials. See [checkpoint](CHECKPOINT.md).

- 2026-12-19 scheduled review: no implementation or acceptance task status changed. Issues #4–#10 and P21 skip-summary clarity remain implemented/tested; no new code was justified without user/live evidence. Threaded tests (203/203, 29 files), typecheck, build and bundle audit passed; `pnpm run check` remains blocked by Vitest fork `spawn EPERM`. Native/integrated/mobile/screen-reader acceptance remains LIVE_PENDING; CUA access was refused. Upstream `f6aff81` was confirmed via GitHub API and is an ancestor of local main; Git fetch still lacks credentials. See [checkpoint](CHECKPOINT.md).

- 2026-12-20 scheduled review: no implementation or acceptance task status changed; existing source-level requests remain implemented, and no new candidate met the evidence/value/safety threshold. Typecheck, 203/203 threaded tests and build/bundle audit passed; full `pnpm run check` remains blocked by fork `spawn EPERM`. DSH browser accessibility and live host/device acceptance remain unavailable. Fetch succeeded; upstream `f6aff81` is an ancestor of local main. Evidence commit `c48f5b9`; push failed with `SEC_E_NO_CREDENTIALS`. See [checkpoint](CHECKPOINT.md).

- 2026-12-21 reload report: source inspection identified a redraw path after viewport/fold-only persistence. Fix committed as `d858769`; full threaded suite 204/204, typecheck and build/audit pass. Required default check still hits sandbox fork `spawn EPERM`; live reload behavior is not yet confirmed. Normal push failed because GitHub credentials are unavailable. See [checkpoint](CHECKPOINT.md).

- 2026-12-22 DI10 / DI-A14: fixed silent non-sidecar Editing export (`dispatchEditorExport`) and added searchable, breadcrumb-aware node picker (`findPickerTargets`). `pnpm run check` passed 206/206 tests across 29 files, typecheck, build and client bundle audit. Live DSH/device acceptance remains `LIVE_PENDING`. See [checkpoint](CHECKPOINT.md).

- 2026-12-23 DI11 / DI-A15: upgraded node picker (`☷` / `/`) and move destination picker (`⠿`) from hidden `<select>` to visible `role="listbox"` with `ArrowUp`/`ArrowDown`/`Enter` navigation (`stepTargetIndex`, `limitTargets`), added `/` canvas shortcut and copy/cut status feedback. `pnpm run check` passed 209/209 tests across 30 files, typecheck, build and client bundle audit; `lib/client.js` rebuilt. Live DSH/device/screen-reader acceptance remains `LIVE_PENDING`.

- 2026-12-24 DI12 / DI-A16: added Reading-mode **Tìm node** picker (`NodePickerMenu` + `focusNode`), space-separated multi-word breadcrumb token search in `move-targets.ts`, and `Escape` fix for open `picker`/`moveMode` on canvas. `pnpm run check` passed 209/209 tests across 30 files, typecheck, build and client bundle audit; `lib/client.js` rebuilt. Live DSH/device/screen-reader acceptance remains `LIVE_PENDING`.

- 2026-12-26 DI12 / DI-A16: fixed `scripts/browser-smoke.mjs` Reading-mode Markdown assertion (hydrated frontmatter baseline), added Reading-mode `/` shortcut (`readingShortcut`) and post-jump focus restoration to `[data-dsh-mm-picker-trigger="true"]`. `pnpm run check` passed 210/210 tests across 30 files, typecheck, build and client bundle audit; `lib/client.js` rebuilt. Live DSH/device/screen-reader acceptance remains `LIVE_PENDING`.

- 2026-12-27 DI13 / DI-A17: added `Space` (`toggleFold`) in Editing mode, `Ctrl+S`/`Cmd+S` (`save`) in Reading mode and raw Markdown editor (`readingShortcut`), and compact Reading-mode picker focus restoration to `mobileMenuButtonRef`. `pnpm run check` passed 210/210 tests across 30 files, typecheck, build and client bundle audit; `lib/client.js` rebuilt. Live DSH/device/screen-reader acceptance remains `LIVE_PENDING`.


- 2026-12-28 DI14 / DI-A18: added automatic desktop canvas focus on entering Editing mode and `editingPanelShortcut` so `Ctrl+S`/`Cmd+S` (across inline node inputs and toolbar controls) and `Ctrl+Z`/`Ctrl+Y`/`/` (on non-input toolbar controls) work without triggering browser Save Page or stealing native input undo. `pnpm run check` passed 211/211 tests across 30 files, typecheck, build and client bundle audit; `lib/client.js` rebuilt. Live DSH/device acceptance remains `LIVE_PENDING`.
