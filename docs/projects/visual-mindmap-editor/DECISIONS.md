# MM-EDITOR — Decision log

The plan records agreed direction plus proposed engineering details; distinguish owner decisions from implementation assumptions.

| ID | Status | Decision / rationale |
| --- | --- | --- |
| D01 | Accepted direction | Direct node CRUD on the visual Mindmap, with read/edit mode; reduce raw Markdown switching. |
| D02 | Accepted direction | Markdown-first, no second persistent tree, no extra IDs/sidecar; preserve compact reading-state frontmatter. |
| D03 | Proposed implementation | AST/source-span patches rather than serializing the whole tree; fail closed on unsupported syntax. Validate in E0.1–4. |
| D04 | Proposed implementation | Explicit save for content, shared draft/history and pause existing state autosave; keep native/local export-copy when write unavailable. |
| D05 | Proposed implementation | Phase P0 CRUD/history/desktop/mobile before P1 structural commands; drag/drop and multi-select deferred. Bookmark remains deferred from prior ADR. |
| D06 | Proposed implementation | Use public renderer API; investigate hitAt and focus APIs of pinned 1.1.1, not private DOM internals. If unavailable, choose safe accessible fallback and document limits. |
| D07 | Accepted workflow | Multi-session repository plan/checkpoint, detailed commits and actual verification. |
| D08 | Proposed implementation | No version bump/release until acceptance and separate release review. |

## Open decisions for Phase 0

- Exact UTF-16 offset semantics (BOM/CRLF, parser trimming, note ownership) and supported grammar.
- Public node selection/highlighting capability and event coordinate transform; whether fallback panel is needed.
- Representation policy for mixed heading/list insertion, ordered markers, Setext, deepest heading and delete-promote.
- Undo memory bound and raw keystroke coalescing; select/fold remap strategy.
- Conflict UI and host close guard availability; native write remains prohibited unless documented capability changes.

Add entries with date, task ID, status (proposed/accepted/superseded), alternatives, rationale, test implications and references. Never rewrite history silently.

## 2026-12-09 — Phase 0 investigation (pending CI)

- E0.1–E0.4: see [PHASE-0.md](PHASE-0.md) for parser AST capture, runtime renderer methods, host capability matrix, initial supported grammar and fail-closed patch contract. No source mutation until contract tests pass. Public declaration visibility and live pointer behavior remain UI adapter verification gates.

## 2026-12-09 — Verified parser contract / initial engine

- D09 (E0.1, verified): captured AST matches Markmap positions; BOM requires +1 UTF-16 offset, CRLF requires no correction. Synthetic roots have no source. Markmap runtime engine export confirmed by CI 48212312244.
- D10 (E1.1–E1.3, proposed implementation awaiting CI): source snapshot includes exact Markdown, numeric revision, AST span and structural path. Single-line ATX/list labels are editable when unambiguous; Setext, inline HTML/fold directives and synthetic nodes are read-only initially. Require exact-source patch, valid UTF-16 boundaries, reparse and semantic/tree comparison. No persistent node IDs. Explicitly reject structural injection through a rename.

## 2026-12-09 — Structural commands (E1.4–E1.5)

- D11 (proposed implementation, CI pending): determine heading subtree via root AST sibling depth and list subtree via listItem AST range. Append heading child unless existing direct children are only lists or H6; preserve list marker, numbering and indentation, new task siblings unchecked. Verify actual post-edit tree through path correspondence. Delete refuses hidden/global constructs such as reference definitions/comments; delete-promote initially only plain nested list parents with verifiable indentation and no owned non-list block. Keep unsupported cases editable through raw Markdown. E1.1–E1.3 verified by CI 48212729388; no live acceptance yet.

## 2026-12-09 — Owned notes (E1.6–E1.7)

- D12 (proposed implementation, CI pending): use direct AST paragraphs for node notes, contiguous only, compare parser note count/kind and reject opaque blocks or lazy indentation. Add/replace/clear notes when mapping is provable, normalize editor LF while preserving source EOL/indent. Reparse and verify notes ownership and unrelated nodes. Unified executeNodeCommand exposes P0 mutations. E1.4–E1.5 verified by CI 48213190358.

- D12 test correction: the first duplicate in MIXED has no direct note, the second has opaque notes. Negative coverage must address the second by distinct ref, not search by displayed label. Record initial failure and rerun without changing production logic.

- D10–D12 verified at pure-engine gate: [CI 48213637024](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48213637024), 74/74. Supported grammar and fail-closed limits remain as recorded. Phase 2 must preserve this exact-source contract; no visual integration yet.

- D13 (E2.1): bounded in-memory edit history, 80 entries / 12 MiB estimated history snapshots, raw typing coalesced for 700ms, revisions always advance, explicit commands separate, metadata-only rebase atomic. No persistent history. Engine supplies old-to-new ID map for validated structural correspondence.

- D14 (E2.2–5): one EditHistory per panel, synchronous dirty guard before autosave, source revision checked on command, metadata-only rebase or safe history reset on mismatch. Raw edit clears unsafe selection; retain fold IDs until render. Explicit save remains existing guarded writer; copy export falls back to raw draft if metadata is malformed. No autosave of content.

- D15 (E3/E4): use declared public Markmap hitAt/layoutPoint/screenRect/focusNode, external pointer-transparent outline, click/context selection with gesture threshold, accessible node picker and shared contextual panel. Keep Tab/Shift+Tab for accessibility; Insert child, Alt+Left/Right structural actions. Quick edit uses adjacent accessible form rather than fragile inline DOM. Live mobile/host verification pending.

- D16 (E5): owner asked to complete all feasible work in one session. P1 pure commands can be independently verified without claiming live P0 acceptance; do not publish until live gates. Reorder same-container siblings, rebase verified ATX heading levels or plain-list indentation, clone whole owned subtrees, preserve hidden/global blocks by refusing unsafe operations. Internal clipboard per panel: copy immutable branch; cut is staged and only removes source atomically at paste, stale revision/cycles refused. No system clipboard permission required.

- D17: P1 cut is staged, paste child/sibling explicit, clipboard scoped to panel; after revision change cut is stale, never delete original on copy/cut action. Initial heading-promotion test exposed extra blank line; reuse existing separator to retain exact roundtrip. No global clipboard or external permissions.

- D18: pause state autosave during Editing mode (even clean draft) so metadata revisions cannot cancel unconfirmed input. Explicit content save atomically includes pending state if autosave enabled; manual YAML wins, malformed state falls back to raw draft with warning, failures requeue state and keep draft. Export honors manual YAML too. Preserve Tab accessibility and external focus visibility, reject panning as a click. Engine benchmark is not live browser latency.

- D19: source implementation is ready for testing, not a released version. Retain CI-generated lib artifact for review (read-only Actions permission; no auto-push or release). Keep current version 0.2.2 and source build installation until real DSH acceptance and owner release decision. Record task counts and measured engine benchmark, not speculative completion.

- D20 (MM-DIRECT, owner approved): replace permanent bottom panel with node-anchored overlay and compact global controls. Single-line valid blur/Enter commits to shared draft, empty provisional node cancels, Escape cancels, notes use explicit apply. Tab adds child only on selected canvas, Escape deselect restores standard traversal. Preserve public renderer API and guarded save. Drag/drop scope newly approved, see DIRECT-INTERACTION.md.

- D21 (DI4): use a dedicated drag handle with pointer capture, threshold and Escape/cancel rather than canvas node-body drag, preserving pan/pinch. Validate the full candidate source/tree once per destination zone; commit exactly one history transaction on valid drop, no mutations while hovering or cancelled. Root/opaque/cyclic and stale operations rejected. Internal clipboard untouched.

- D22 (verified automated, live pending): DI1–DI5 source implementation and corrected CI 48270071739 passed 99/99. D05 deferred drag and D15 panel/Tab decisions are superseded only for owner-approved Direct Interaction. Leaf deletion is undoable without dialog; subtree deletion confirms. No hover-only controls; selected node toolbar works on both desktop and touch. Provisional creation is not persisted until valid apply. Retain raw editor and node picker. No release until live acceptance and owner decision.

- D23 (DI6): screen-pixel editing size must not shrink with zoomed node width. Preferred 360px+ desktop / near-full compact width, 3+ display rows, 16px type, capped content-responsive height and independent footer. Soft wrapping is visual only; do not change existing single-line label validation or Enter/Esc/blur semantics. Owner has not tested mobile.
