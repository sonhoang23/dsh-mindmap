# ADR: Persistent Mindmap State in Markdown

- Date: 2026-12-09
- Status: Accepted by user; implementation and acceptance tracked separately
- Context: discussion with repository owner about losing width, zoom, reading location and fold state on reload / close / reopen.
- Supersedes: initial suggestion of per-file localStorage and reading bookmarks.

## Decisions

1. Persist state directly in the Markdown frontmatter, not sidecar JSON or per-file localStorage. State travels with the document. Existing global mobile preferences remain global.
2. Reuse standard `markmap` options for appearance (wrapWidth, layout, theme, colorScheme, color, colorDepth, levelGap, siblingGap, fit/zoom presets). Store only explicit changes. Preserve existing options and unrelated metadata.
3. Use a small `dsh-mindmap` mapping for reading state: viewport [scale, worldCenterX, worldCenterY], optional opening level, collapsed nodes, optional reading mode. Prefer compact flow style for new metadata; preserve existing comments/body.
4. Restore appearance, folds and viewport in that order, after rendering. Do not let automatic fit or resize overwrite a valid restored reading position. Explicit Fit remains available.
5. Debounce automatic writes; never save a user's unsaved Markdown draft as a side effect of moving the map. Use latest file version / conflict-aware writes; no blind overwrite. Changes to reading state will appear in Git diffs.
6. Default to automatic save when a documented write API is available. Support opt-out, reset, and clear read-only indication. Export Markdown with settings when direct write is unavailable. No invented host APIs.
7. No bookmarks, multiple presets, reading history, sidecars, or cross-device service in this scope. Bookmark is a future idea.

## Example (illustrative)
```yaml
---
markmap: {wrapWidth: 400, layout: tree, theme: cards}
dsh-mindmap: {viewport: [1.8, 420, 310], collapsed: ["node-id"], level: "3"}
---
```

## Host constraints

Repository AGENTS.md specifies native workspaceFiles is read-only; native document preview and local Studio cannot silently write back to source. Better Sidebar has authenticated session-scoped read and optimistic mtime-checked write. Core read/restore/export must work without Better Sidebar. Direct autosave requires an authorized writable adapter, otherwise expose export rather than misreporting a save. Browser local file write handles may be investigated separately.

## Acceptance

- Existing Markdown with no metadata opens normally; unknown/invalid metadata falls back safely.
- Width, layout, appearance, zoom/pan, folding and opening level survive saving and reopening.
- Two files do not share state. Content and unrelated frontmatter are preserved.
- Restore never overwrites unsaved Markdown, and concurrent edits cannot be silently overwritten.
- Explicit Fit and reset still work; resize and mobile gestures do not immediately destroy restored viewport.
- Native preview and Studio can restore persisted state and export a copy; direct writes only in authorized contexts.
- Unit tests, pnpm check, and real DSH desktop/mobile acceptance are distinct gates. Do not claim unrun acceptance.

## Implementation plan

1. Frontmatter codec and unit tests.
2. Renderer adapter and restore lifecycle.
3. Conflict-aware autosave and UI, read-only/export fallback.
4. Documentation, checks and release review (no automatic version bump/release without successful build and acceptance).

## Implementation record

- `c4c72a0`: accepted ADR committed before implementation.
- `6a53d38`: YAML codec, state validation, world-center conversion, tests, locked YAML dependency.
- `7853e1e`: host-independent restore and capture in MindmapPanel, Markmap appearance controls, Better Sidebar guarded writer, read-only export path.
- Follow-up: maximum write interval, explicit save, manual YAML edit precedence, docs and additional regression coverage.

Actual implementation uses the existing Markmap 1.1.1 stable path/content-based node IDs (root or seven-character base36 IDs), not numeric branch indexes. `collapsed: []` explicitly means all expanded; it is distinct from absent metadata, which preserves the file/default fold behavior. Node IDs may change when a branch label/ancestor changes or identically named siblings are reordered. Removed IDs are ignored by Markmap. Viewport stores scale and world center, not raw screen offsets. Numeric values are rounded for compactness.

Autosave is 1.2 seconds after idle, capped at 5 seconds for ongoing updates; manual save is available for clean writable files. The adapter rereads the latest version and refuses stale mtimes, then relies on the existing expectedMtimeMs guarded write. It does not auto-merge external conflicts. The YAML AST may normalize frontmatter whitespace; unrelated keys, comments, delimiters and exact Markdown body are retained by the codec. A deliberate edit to a managed YAML field overrides pending automatic changes to that field.

**Limits:** Native workspaceFiles has no write API in this host, and Studio's browser file input has no write handle. Use export to retain settings in a copy and manually replace the original. Automatic writes on pagehide/close are best effort; sudden termination may lose uncommitted changes. No published release or live DSH device acceptance is implied by passing CI. The source installation procedure requires pnpm run check and reinstall/restart.
