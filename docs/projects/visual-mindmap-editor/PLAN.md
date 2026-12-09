# MM-EDITOR — Visual Markdown Mindmap Editor

- Decision date: 2026-12-09
- Owner: repository owner
- Status: P0/P1 and owner-approved Direct Interaction redesign implemented and automated checks passed; live DSH acceptance and release pending; see CHECKPOINT
- Priority: P0 (product feature)
- Target branch: main
- Baseline: 9cccd8b0555e2126b4a08f3208a8ed1a9f8c5e94
- Start here: [current checkpoint](CHECKPOINT.md) · [task tracker](TASKS.md) · [acceptance matrix](ACCEPTANCE.md) · [decision log](DECISIONS.md)
- Related: [Persistent Mindmap State ADR](../../persistent-mindmap-state.md), [development rules](../../../AGENTS.md)

## 1. Context and intended outcome

The owner has accepted the proposal for direct CRUD of Mindmap nodes after testing the Markdown-backed reading-state feature. Work may span multiple chat sessions; the repository, not any chat history, is the handover authority. Reading and editing should happen on the same map, without switching to raw Markdown for routine operations. The original Markdown remains the sole persistent representation.

## 2. Scope

P0: Reading/Editing mode, node selection, quick label editing, Markdown-aware node detail editor (label and safely attributable notes), child/sibling creation, subtree deletion and delete-with-promote where representable, Undo/Redo, explicit save or export, keyboard and touch operation, state integration, docs/tests.
P1: sibling reordering, promote/demote, duplicate subtree, internal cut/copy/paste; system clipboard only via supported permission/user gesture. Deliver after P0 correctness. Drag/drop was added in the subsequent owner-approved [Direct Interaction redesign](DIRECT-INTERACTION.md); multi-select, collaborative editing, named bookmarks/presets, rich WYSIWYG, custom node IDs and new persistence services are out of scope. Do not add unrelated dependencies or release until gates pass.

## 3. Product and UX contract

- Default Reading mode; links, fold controls, gestures and reading shortcuts remain unchanged. An explicit Edit toggle enters editing. Leaving edit mode does not discard the shared draft.
- Click/tap a node body selects it; empty canvas deselects; fold toggle remains distinct. Selection indication is not a permanent document style. Link clicks in edit mode must not navigate accidentally (provide explicit Open Link action). Pointer movement/pinch must not become a selection or edit.
- Desktop: selected-node contextual toolbar, context menu, double click/F2 for quick edit. Quick edit uses plain editable Markdown label text in a positioned input when feasible, with Enter confirm/Escape cancel; fallback to accessible adjacent panel. Full node editor handles supported multiline Markdown notes, not the entire subtree. Preview Markdown safely, no arbitrary HTML execution.
- Mobile: explicit Edit switch, tap selects, bottom action sheet with sufficiently large touch targets; no required hover, right-click, double tap or drag. Keyboard must not cover active inputs; safe-area and orientation changes are handled. Keep map visible and preserve scroll/pan; native accessibility focus and labels.
- Keyboard suggestions: F2 edit, Enter sibling, Tab child, Delete subtree (confirm), Shift+Tab promote, Alt+Up/Down reorder, Ctrl/Cmd+D duplicate, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo, Ctrl/Cmd+S save, Esc cancel/deselect. Scope only while editing and map focus is active; inputs retain native text editing, IME composition and Tab focus escape. Provide equivalent accessible buttons; avoid overriding host shortcuts. Unsupported commands are disabled with a reason.
- Deletion clearly distinguishes delete subtree from delete only this node / promote children. Preview affected descendant count; confirmation for destructive operations; undo available. Root/synthetic/ambiguous constructs have guarded restrictions.
- One shared dirty indicator for raw and visual drafts. Explicit save of content, not auto-save. Native and local Studio provide export-copy, never claim a source write. Warn on destructive reload, local file replacement, or close where the host supports a guard.
- Do not add multiple configuration panels. Editing controls visible only in Editing mode. Save status and conflict errors are accessible; no success notification per edit.

## 4. Data / architecture contract

```
Markdown draft (immutable string, current revision)
    -> parse via @markmap/parse + source mapping / structural validation
    -> typed command planner -> bounded source patches -> reparse / verify
    -> shared history transaction -> draft -> renderer -> optional explicit save
```

Suggested modules (adjust during spike; record material changes):
- node-source-map.ts: map runtime node ID to Markdown spans, node kind, parent/children, labels, owned notes, insertion/deletion ranges, editability reason and revision; no DOM parsing.
- node-editor.ts: pure commands, result/diagnostic and mapping of old/new nodes.
- edit-history.ts: transaction history, bounded by count and bytes, revision guards.
- node-selection.ts / node-renderer-adapter.ts: public renderer interaction and selection/focus/camera restoration.
- node-editor-ui.tsx, editor-shortcuts.ts: scoped UX; preview.tsx remains host independent.
- tests with fixtures (mixed Markdown), unit + integration + real DSH acceptance.

Proposed internal contract (not persisted; finalize in phase 0):
```ts
type NodeRef = { id: string; revision: number }
type SourcePatch = { start: number; end: number; text: string }
type EditResult =
  | { ok: true; markdown: string; patches: SourcePatch[]; selectionHint?: unknown; remap?: unknown }
  | { ok: false; code: string; message: string }
```
Commands: select, updateLabel, updateNotes, addChild, addSibling, deleteSubtree, deletePromote, moveSibling, promote, demote, duplicate, cut/copy/paste. Separate selection from source mutation. Apply disjoint validated UTF-16 spans in descending order; reparse; reject stale node refs or invalid structures. No mutation on error. Use explicit expected revision and source hash/check where appropriate. Keep text outside touched spans byte-for-byte, preserve BOM, CRLF/LF, indentation, frontmatter, comments and unrelated content. No whole-file reserialization. Avoid raw regex-only structural edits. Prefer existing parser and pinned dependencies; add parser dependency only after verifying need and lockfile/build compatibility.

### Markdown semantics

- Heading node: ATX headings preserve marker level, closing markers and inline Markdown; insertion of sibling after its subtree. New heading descendants use next valid level, max 6; prefer list child or reject when ambiguous. Setext heading support requires verified ranges; disable otherwise. Heading subtree ends before next heading at same/higher structural depth, including owned notes/list descendants; never swallow unrelated sections.
- List item: preserve ordered/unordered marker style, nesting, indentation and continuation rules; sibling insertion after full item subtree. Checkbox/task markers preserved; support explicit task toggle only if source mapped. Ordered numbering policy: preserve existing markers unless a command must update a touched list for correct semantics (record decision/test). Do not infer a source mapping from displayed text alone.
- Mixed heading/list trees: use parser parent/child and source ownership. Move/promote/demote only where representation can be proven; refuse ambiguous transitions. Rebase indentation/heading depth only within moved range; keep code fences, blockquotes and nested content intact. Reject cycles or moving a node into its own subtree.
- Paragraphs, tables, fenced code, images, links, blockquotes, reference definitions, inline HTML, fold directives and comments: preserve as opaque source unless supported and proven; unsupported constructs are read-only with clear diagnostics. Notes editor touches only uniquely attributable Markdown blocks; no hidden unrelated changes.
- Synthetic root (including root derived from YAML title) is read-only unless explicitly mapped. A real root heading may be renamed but cannot be deleted/reordered as if it were a normal sibling. Never write an arbitrary file path from a node link.
- Duplicate labels: use current source spans and structural identity, not label matching. Markmap IDs are content/ancestry based and may change after rename/move. Validate source ranges against exact draft revision; reparse after every transaction. Handle selection and fold remap by structural correspondence or safely drop ambiguous IDs.

### Shared draft, save and persistent state

Reuse MindmapPanel draft/saved/baseline/dirty lifecycle and existing Better Sidebar mtime-guarded writer. Explicit visual save sends the same draft as raw editor, not a second data model. Serialize against config autosave; if dirty, pause persistence. Preserve latest external file on conflict, keep unsaved draft, show reload/export/recovery options; never silently merge content or retry a stale save. If a user edits managed YAML manually, explicit YAML edits take precedence over pending config changes. Native workspaceFiles is read-only; Standalone file input has no writable handle. Both must support core editing and copy export with status, while direct save is gated by documented host permission. No new routes or access bypass.
After edit, do not fit automatically; preserve world-space viewport and selection, unfold only newly selected child if needed; remap folds for unchanged/moved descendants. If a selected node disappears, choose nearest surviving parent/sibling. Restore after render at measurable size; keep existing width/theme/layout and avoid feedback loop. Persist collapsed remap only as part of approved save/config lifecycle; do not persist stale IDs or silently overwrite explicit YAML. Undo/Redo covers content transaction and selection/fold context; view navigation itself is not content history. Raw edits share a revision boundary; coalesce raw keystrokes deliberately, handle IME; never apply an old visual span to changed raw text.

## 5. Implementation phases

| Phase | Outcome | Dependency | Completion gate |
| --- | --- | --- | --- |
| 0 | Contract/spike: parser source ranges, renderer hit test/focus APIs, host adapters, fixtures | none | verified supported APIs with evidence, mapped/unsupported table, design review; no speculative private APIs |
| 1 | Pure source map and P0 CRUD engine | 0 | fixtures and tests prove precise patching and errors leave source unchanged |
| 2 | Shared history + draft/save transaction integration | 1 | undo/redo, raw/visual switching, revision guards, conflicts and config autosave tests |
| 3 | P0 desktop visual editor | 2 | edit toggle, select, quick/full edit, add/delete, history, shortcut and reading regression |
| 4 | Mobile + native/local/Better Sidebar P0 | 3 | touch sheet, accessibility, keyboard, read-only copy/export, live host matrix or explicit pending |
| 5 | P1 structural editing | 1–4 | reordering, promote/demote, duplicate, clipboard with validated structure & remap |
| 6 | Stabilization, docs, distribution | 0–5 | pnpm check green, real acceptance reviewed, bundle rebuilt, release decision separately authorized |

P0 delivery candidate at Phase 4; P1 may be split into small commits. Phases are exit-gated, not estimated time or percent based. Do not begin later dependent phase with unverified source-edit safety. See TASKS for granular IDs.

## 6. Test strategy and risk

See ACCEPTANCE.md. Prioritize data-loss risks and negative cases over UI polish. Use fixtures for mixed heading/list trees, duplicate labels, CRLF/BOM, nested task/ordered lists, fenced code, YAML with comments, notes/tables/links, Unicode and malformed Markdown. Add deterministic round-trip/no-op tests, immutable unchanged slices, parse-before/after semantic assertions and stale revision rejection. Test native without Better Sidebar before optional integration, mobile real-device acceptance separate from CI. Large map benchmark with 100/1,000+ nodes and report actual measured environment, time and responsiveness; don't invent thresholds without baseline. Keep bounded undo history and avoid render per keypress when editing a node. No version bump until release review.

## 7. Multi-session operating procedure

At the start of every session: read AGENTS.md, this plan, CHECKPOINT.md, TASKS.md and relevant DECISIONS/ACCEPTANCE sections; fetch actual main head, verify working tree and recent commits/CI. Resume earliest unblocked open task; inspect affected source only. Do not redo DONE tasks unless a specific regression is evidenced. Keep each commit reversible and scoped, include task ID and Why/What/Safety/Tests/Limitations. After implementation run pnpm run check (or inspect exact CI run, mark unrun steps honestly); update tracker/checkpoint in same commit or an immediately following handover commit. Stop before dependent phase if required gate is unmet; do not fabricate progress.
- Task states: TODO, IN_PROGRESS, BLOCKED, DONE (implemented + required automated checks verified), LIVE_PENDING (implementation checks pass; manual acceptance outstanding). Use task evidence links and precise outstanding steps.
- CHECKPOINT is canonical resume state, not memory; include last reviewed base/head, completed work, next task, open risks, checks with status and links, decisions, modified files and exact commands. A commit cannot self-reference its own SHA; reference prior implementation commit or current commit via git log. Do not mark all done based on code review.
- Push only with normal fast-forward/lease checks; no force push, no overwrite unrelated changes. User approved planning and feature direction; future implementation sessions should follow scope. No release automatically. Keep README/README.vi, CHANGELOG and development docs aligned when shipping functional changes.

## 8. Definition of done

All P0/P1 tasks implemented or explicitly deferred with owner approval; source-only edits preserve Markdown; explicit save guarded; existing persistent state works; native, local and integrated UX truthful; automated check and real acceptance recorded; tests and docs linked; release decision recorded. Bookmark and P2 remain out of scope.

## Subsequent owner-approved UX redesign

The original panel UX was tried by the owner and judged too many steps. [MM-DIRECT](DIRECT-INTERACTION.md) supersedes the original contextual panel/quick edit/Tab/deferred drag decisions: direct inline text, floating controls, provisional create, valid blur, immediate undoable leaf deletion, canvas-scoped shortcuts, dedicated validated drag and mobile visual-viewport clamping. Original source mapping, safety, host permission and explicit save contracts remain. Live acceptance is still mandatory.
