# Changelog

## Unreleased — Editing-mode canvas focus & panel shortcuts (DI14)

- Focus `<markmap-view>` automatically on desktop when entering Editing mode via **Chỉnh sửa node** so keyboard shortcuts (`Arrow*`, `Tab`, `Enter`, `F2`, `Space`, `/`, `Ctrl/Cmd+Z`, `Ctrl/Cmd+S`) work immediately without an extra canvas click.
- Handle `Ctrl/Cmd+S` (`save`/`export`) across the entire Editing panel, including inline node text fields and toolbar buttons, and support `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`/`Ctrl/Cmd+Y`, and `/` when focus is on toolbar buttons without stealing native text-input undo or typing.

## Unreleased — Keyboard branch fold/unfold, Reading/Markdown Ctrl+S & mobile focus (DI13)

- Add `Space` shortcut in Editing mode to collapse/expand (`toggleFold`) the currently selected branch without leaving the keyboard.
- Support `Ctrl+S` / `Cmd+S` in both Reading mode and the raw Markdown editor to save writable documents or export a copy instead of triggering the browser's Save Page dialog.
- Restore focus to the compact menu button (`mobileMenuButtonRef`) after closing or jumping from Reading-mode **Tìm node** on compact/mobile viewports.

## Unreleased — Reading-mode node search & multi-word filtering (DI12)

- Add a **Tìm node** search picker in Reading mode (desktop toolbar, `/` shortcut, and compact/mobile menu) that filters nodes and jumps to any match via `focusNode`, unfolding collapsed ancestors without mutating Markdown; restore focus to the trigger button when closed or after jumping to a node.
- Fix `scripts/browser-smoke.mjs` Reading-mode search assertion to compare against the hydrated `markmap-view.markdown` baseline rather than unhydrated source.
- Support space-separated multi-word token matching across ancestor breadcrumbs in both node picker and branch-move destination search (case- and Vietnamese-accent-insensitive).
- Fix `Escape` handling on the editing canvas so an open node picker (`☷` / `/`) or move destination menu (`⠿`) closes before deselecting the active node.

## Unreleased — Keyboard-navigable picker & move target listboxes (DI11)

- Replace hidden `<select>` dropdowns in the Editing-mode node picker (`☷` or `/`) and branch-move destination menu (`⠿`) with visible, scrollable, ARIA-annotated `role="listbox"` option lists supporting `ArrowUp`/`ArrowDown`/`Enter` navigation and capped DOM rendering (150 items) on large maps.
- Add `/` canvas shortcut in Editing mode to open the node picker directly, and status feedback when copying or cutting a branch (`Ctrl+C` / `Ctrl+X`).

## Unreleased — Searchable node picker and inline Editing export

- Add case- and Vietnamese-accent-insensitive search with ancestor breadcrumbs to the Editing-mode node picker (`☷`) so users can jump to matching or read-only nodes on large maps.
- Fix Editing-mode `Xuất MD` / `Ctrl+S` on non-writable inline documents (`sidecarMode: false`) by invoking `exportMarkdown()` through `dispatchEditorExport`.

## Unreleased — Quiet viewport persistence

- Avoid redrawing the Markmap renderer after saving only viewport/fold reading state; real content or appearance changes still update the map.

## Unreleased — P16–P19 lifecycle and verification

- Explicit complete pair creation, cross-folder copy, bounded read-only subtree scan, matching backup restoration, journal readback and conflict-safe draft retention.
- Relation-aware Fit, indexed graph ranking, expanded Chromium desktop/touch and simulated public host browser checks, nonpublishing package verification. Actual DSH/device acceptance and atomic paired rename/move/delete remain gated.
- Explicit click/Enter activation for result creation with IME protection.

## Unreleased — P15 usability and reliability

- Fix result-node creation for synthetic roots, multiple H1, nested lists, mixed syntax and nearest common ancestors. Add atomic group actions, marquee, auto-pan, improved graph ordering and endpoint fan-out, independent line filters, capability-aware CRUD and compact toolbars. Preserve drafts through host refresh, explicit UUID recovery and clean pair save/reopen. Add realistic fixture and regression coverage; actual host desktop/mobile acceptance remains pending.

## Unreleased — P14 direct relation interaction

- Drag connection ports to link nodes or create an inline result; modifier/touch multi-selection and atomic many-to-one commands. Contextual edge toolbar, retarget handles, low-zoom touch targets and cancel/revision guards. Preserve legacy menus, shared history, branch dragging and Markdown + JSON storage.

## Unreleased — Accent-insensitive move search

- Search branch-move destinations without typing Vietnamese or other canonical diacritics; preserve the original breadcrumb labels and safe move validation.

## Unreleased — False save conflict regression

- Refresh timestamp-only CAS tokens after verifying full source bytes in both legacy and sidecar saves; share a per-open legacy baseline across autosave and content save. Retry one host CAS conflict only if the actual content is unchanged; preserve real conflict protection.

## Unreleased — Keyboard branch movement

- Activate the move handle by keyboard to choose a destination and before/child/after position. Reuse validated source edits, relation remapping and one-step undo; keep pointer drag and pan/pinch behavior unchanged.

## Unreleased — Searchable move destinations

- Search branch-move targets by node name or ancestor path; show breadcrumbs to distinguish duplicate labels and shorten long destination lists.

## Unreleased — Clean Markdown + JSON sidecar (P08–P13)

- Add automatic relation UUIDs, clean Markdown projection, versioned companion JSON, guarded paired persistence and staged recovery. Explicit legacy migration, native pair import/export, Better Sidebar create/copy actions. Atomic host rename/move/delete unavailable; live acceptance pending.

## Unreleased — Human & AI-friendly relations (P07)

- Support compact YAML `relations` with explicit terminal node aliases, scalar/grouped sources and optional appearance fields; hide markers through Markmap public parser plugins. Maintain legacy format, compact visual editing and safe rename/move/delete/copy semantics. Add sample and regressions; live host acceptance pending.

## Unreleased — Connected Mindmap

- Add Markdown-backed cross-links with guarded relation anchors, dashed/solid/dotted lines, arrows, color, label, convergence and feedback cycles.
- Add visual relation editing, selection and visibility controls; reuse source history and remap visual tree edits. Include visible relations in SVG/PNG exports. Add opt-in experimental graph-aware column ranking with deterministic cycle rejection and a bounded Tree fallback. Live acceptance remains pending.

## Unreleased — Layout switch framing

- Fit the new Tree / Two-sided / Org chart layout immediately after applying renderer options; retain folds and clear stale world-space viewport in the same Markdown state patch. Add layout geometry and persistence regression tests; live DSH verification pending.

## Unreleased — Direct Interaction redesign (MM-DIRECT)

- Enlarge inline text fields independently of node zoom: preferred 360px+ desktop width, near-full compact width, minimum three visible label rows, content-responsive height, 16px text and separate Apply/Cancel footer. Clamp to visual viewport; scroll long text without adding Markdown line breaks.

- Replace permanent bottom panel with node-anchored inline editor, provisional child/sibling input, floating toolbar, advanced menu and compact history/save controls. Enter/valid blur applies, Esc cancels; leaf deletion is undoable without confirmation, subtree deletion still confirms.
- Add canvas-only Tab/Shift+Tab, spatial arrow navigation, focus restoration, accessible node picker, IME-safe text input and visual-viewport clamping for mobile keyboards.
- Add dedicated pointer-capture drag handle with validated before/child/after drop, target marker, ghost, cancellation, one undo transaction and no source mutation during preview. Reject stale refs, incompatible structures, cycles and root move.
- Preserve source mapping, exact-source CRUD, history, guarded explicit saves/export, pending reading-state policy and Native read-only source boundaries. 99/99 tests passed at stabilization commit; live interaction acceptance and release pending.

## Unreleased — Visual Markdown Mindmap Editor (MM-EDITOR)

- Add AST/revision-bound Markdown node mapping and exact-source validated CRUD, owned paragraph notes, subtree delete and guarded delete-promote. No extra node IDs or persisted tree.
- Add bounded shared Undo/Redo, raw/visual draft synchronization, fold remapping, camera preservation and explicit guarded content save/export. Pause state autosave during Editing mode; merge pending state into explicit saves when enabled, respect manual YAML and retain drafts on conflicts.
- Add Reading/Editing toggle, public renderer hit-test selection, pointer-transparent highlight, accessible picker, contextual forms, desktop shortcuts and compact mobile action panel. Keep Tab and IME behavior. Native/Studio edit copies only; Better Sidebar optional guarded source save.
- Add same-container reorder, validated heading/list promote/demote, duplicate and staged internal cut/copy/paste. Reject unsupported Markdown, stale references and cycles instead of rewriting the document.
- Add regression and engine benchmark tests (93 tests passed at stabilization commit), detailed multi-session decisions, checkpoint and live acceptance instructions. Live DSH desktop/mobile acceptance is pending; no version bump/release. CI rebuilds and audits the client; source installation requires rebuild.

## Unreleased — Persistent Mindmap State (Markdown-backed)

- Record the accepted design in docs/persistent-mindmap-state.md: direct compact YAML frontmatter, no bookmarks/presets/sidecars or per-file browser storage.
- Persist supported Markmap appearance fields and DSH viewport, folded IDs, opening level and reading mode. Restore after initial render; keep the world-space center across resize. Stable Markmap node IDs survive many nonstructural edits; removed IDs are ignored.
- Debounce automatic writes (1.2s idle / 5s maximum during ongoing interaction), allow explicit save and reset, pause while the Markdown draft is dirty, and use authenticated Better Sidebar read plus mtime-checked write. Explicit YAML edits win over queued autosave fields.
- Native workspace and local Studio remain read-only for source; export Markdown with settings. No invented write API. Browser shutdown before an async write completes is best effort only.
- Add codec, viewport math, control mapping and draft-reconciliation tests. Source CI does not establish live DSH acceptance; build the generated client before installation. No version bump or release yet.

## Unreleased — Mobile First Mindmap Reader

- Remove the fixed reader toolbar in compact panels; keep Markdown editing, save, export and appearance in the floating menu. Keep Level and Fit visible and retain zoom actions in the menu.
- Add in-page Focus Mode with a top-layer popover and fixed fallback; keep the existing map mounted, suppress transition refits, and handle Escape and editor exit.
- Add saved Overview/Reading and optional auto-hide preferences. Reading folds dense maps when no explicit opening Level is saved; preserve manual zoom during viewport changes. Add regression tests and a real-device acceptance matrix.
- Live iOS Safari, Android Chrome and DSH/Better Sidebar validation remains required.

## Unreleased — Dismissible feedback

- Show action feedback in a compact overlay without resizing the mindmap viewport. Add a touch-friendly dismiss button, shorten the reduced PNG resolution notice, and auto-dismiss successful action notices after four seconds. Errors and actionable warnings stay until dismissed or replaced.
- Rebuild the client and verify mobile/desktop feedback behavior in the live host.

## Unreleased — Large PNG export resilience

- Bound padded PNG dimensions to 12 Mi pixels and 8192 px per edge before allocating canvas; preserve 2x scale for smaller maps.
- Retry known canvas allocation/encoding failures up to twice at half scale, report reduced resolution, and offer SVG if PNG still fails. Keep the current theme and visible map unchanged.
- Add regression coverage for the reported 2564 × 6599 output and retry behavior. Rebuild the generated client and verify actual desktop/mobile export before release.

## Unreleased — Viewer customization (#4–#10)

- Add one shared desktop/mobile options menu for theme, color scheme, branch palette and depth, level/sibling spacing and bounded Fit/Zoom presets.
- Respect frontmatter in document mode; apply explicit viewer overrides in memory without touching Markdown drafts or saves. Render the selected scheme and export both SVG and PNG with the same effective light/dark appearance.
- Remember opening Level in browser storage, apply only on a new map/reload, and preserve manual folds when switching to the Markdown editor or changing appearance.
- Surface and clear Markmap configuration warnings; redact unknown theme/layout values. Add regression tests and native-first acceptance checks.
- Live desktop/mobile visual and export acceptance, including viewport preset benefits, remains pending. Rebuild generated client before distributing.

## 0.2.2 — Native First

- Separate native document, native Studio, optional Better Sidebar adapter, and service-independent Mindmap panel.
- Native-first README, installation, development rules and acceptance checklist.
- Native write-back and frontmatter-only routing remain gated on supported DSH APIs.
- v0.2.1 native opening reported working by user; v0.2.2 live acceptance pending.


## 0.2.1

- Native DSH document preview for compound Mindmap Markdown suffixes, without Better Sidebar.
- Preserve ordinary Markdown and use native resource navigation for relative links.
- Native workspace write-back and frontmatter-only auto-detection remain unsupported.
- Live DSH acceptance pending.


## 0.2.0

- Native Mindmap Studio with optional Better Sidebar integration.
- Create/import local Markdown and export MD/SVG/PNG using the existing viewer.
- Direct workspace saves and relative file navigation remain available through Better Sidebar only.
- Live DSH verification pending.


## Unreleased — Restore mobile Level picker

- Reintroduce a compact-screen **Level** selector alongside zoom and Fit controls; select a depth to fold deeper branches, or **All** to expand everything.
- Derive available levels from the Markmap render tree, following the built-in toolbar behavior, instead of using a fixed range.
- Keep the desktop Markmap toolbar unchanged. Add regression tests and mobile acceptance steps.
- **Verification:** source and CI checks are required; iOS/Android browser acceptance remains pending.


Release notes for DSH Mindmap. This history was consolidated from the original README on 2026-11-23. Entries describe source-level changes, not a guarantee that live DSH Web acceptance tests have passed.

## v0.1.5 — Browser module factory fix

- Fixed a potential `ReferenceError: module is not defined` when enabling the browser client.
- Initialized `module` and `exports` inside the post-minification DSH client factory, before executing bundled code.
- Strengthened the post-build audit to require the initialization prefix alongside module-loader registration and import checks.
- **Validation:** the original release notes did not confirm a successful live browser-profile smoke test.

## v0.1.4 — Full-height Better Sidebar canvas

- Made the mind-map and Markdown editor fill the available Better Sidebar panel below the toolbar instead of stopping near Markmap's default 400px height.
- Added a `ResizeObserver` that refits the map when the sidebar or split-pane dimensions change.
- Kept the change local to `src/client/preview.tsx`; Better Sidebar and Markdown files are not modified by this layout fix.
- **Validation:** real-profile visual acceptance remained pending in the original notes.

## v0.1.3 — Stable DSH client registration

- Moved the DSH browser module-loader wrapper to Rolldown `postBanner` / `postFooter` to avoid minification stripping the registration.
- Extended bundle verification to evaluate the output with a fake `window.__ModuleLoader__` and require a single factory registered as `dsh-mindmap`.
- The browser registration check is narrower and more meaningful than a simple string search.

## v0.1.2 — Browser dependency boundary

- Resolved browser-targeting issues from Markdown/Markmap dependencies, including `vfile` browser alternatives for `#minpath`, `#minproc` and `#minurl`.
- Added a maintained `buffer` polyfill and browser-targeted client bundling.
- Added the post-build browser audit (`scripts/check-client-bundle.mjs`) to reject Node-only imports and unregistered dependencies.

## v0.1.1 — Earlier browser process mitigation

- Addressed an initial `node:process` browser-import issue, but subsequent dependency checks showed that additional Node/browser import fixes were required in v0.1.2.

## Testing & release notes

For any release:

```bash
pnpm install
pnpm run check
```

A successful build and unit tests do not substitute for a manual DSH Web acceptance run. For the current verification checklist see [development](./docs/development.md), and for historical failure modes see [troubleshooting](./docs/troubleshooting.md).

### Unreleased — P16
- Complete new pairs; scoped companion/orphan inspection and confirmed zero-byte repair, retaining nonempty JSON.
- Guard browser close while unsaved and detect Markdown changes during config-only write. Live host acceptance remains pending.

### Unreleased — P18
- Visible relation-aware Fit and clear-gap curve routing; deterministic topological fast path and bounded benchmark. CI and device acceptance pending.

- Benchmark-driven correction: avoid rebuilding the complete topological order for each backwards edge. Extended browser checks remain pending.

- P16 follow-up: restore matching JSON backup into missing/empty companion; bounded read-only subtree pair-name inspection using documented fs.tree; report ambiguous/partial results. No automatic destructive lifecycle.

### P20 — Hybrid convergence (source, verification pending)

- Automatically place convergent target subtrees beyond visible source nodes in Tree mode; preserve underlying Markdown and unrelated branch positions.
- Share compatible orthogonal convergence paths across live display, selection, Fit and exports; retain independent fallback routes. Add regression coverage; live DSH acceptance and generated bundle refresh pending.

- Fix false Windows CRLF save conflicts by verifying the exact host-restored write payload and acknowledged token, retaining strict checks for external changes to MD/JSON.

- P21: explicit folder-level legacy migration with bounded read-only preview, downloadable original-text backup, CAS writes, first-error stop, and matching companion detection for plain Markdown in Better Sidebar.
- P21 usability: batch migration preview now says how many skipped-file examples are hidden and directs users to scan a narrower subfolder for details.
