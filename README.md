<div align="center">
  <img src="./src/assets/icon.svg" width="76" alt="DSH Mindmap icon" />
  <h1>DSH Mindmap</h1>
  <p><strong>Turn Markdown into interactive mind maps — natively in DeepSeek Harness.</strong></p>
  <p>Native-first · Markdown-first · Better Sidebar optional</p>
  <p><a href="#quick-start">Quick start</a> · <a href="#features">Features</a> · <a href="#optional-better-sidebar">Better Sidebar</a> · <a href="./README.vi.md">Tiếng Việt</a></p>
  <p><img src="https://img.shields.io/badge/version-0.2.2-777777" alt="Version 0.2.2" /> <img src="https://img.shields.io/badge/status-experimental-444444" alt="Experimental" /> <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-555555" alt="MIT" /></a></p>
</div>

![Real Topic Taxonomy mindmap](./assets/topic-taxonomy-mindmap.webp)

*Real map output rendered from Markdown; not a screenshot of the full DSH interface.*

## Quick start

**No Better Sidebar required.** Install into DSH Web with Node.js 24.9+ and pnpm. DSH must expose the native `documentPreviews` registry (native viewing was reported working on 0.2.2-rc.5 with v0.2.1).

```bash
git clone https://github.com/sonhoang23/dsh-mindmap.git
cd dsh-mindmap
pnpm install
pnpm run check
dsh plugin --profile web add .
dsh plugin --profile web install
```

Only install after checks pass. Restart DSH Web and hard-refresh. In native **Files**, open a file named `example.mindmap.md`:

```markdown
---
markmap: true
---

# My knowledge
## AI Systems
- Models
- Harness
## Learning
- Notes
- Practice
```

The map opens automatically. Use DSH's document viewer menu to switch back to Markdown. Ordinary .md files keep the native viewer. The suffix, not frontmatter alone, selects native Mindmap.

## Features

| Feature | Native Files | Better Sidebar (optional) |
| --- | --- | --- |
| Open compound mindmap suffix | Yes | With explicit frontmatter or manual action |
| Pan, zoom, Fit, Level, layouts, wrapping | Yes | Yes |
| Viewer themes, colors, spacing, opening level, Fit presets and option warnings | Yes | Yes |
| Markdown draft editing and MD/SVG/PNG export | Yes | Yes |
| Visual node CRUD, Undo/Redo and tree management (unreleased) | Draft + export copy | Draft + guarded save |
| Relative Markdown links | Native resource navigation | Sidebar navigation |
| Auto-detect ordinary .md with markmap: true | Not yet | Yes |
| Save directly to source | Not yet | Yes, guarded by modification time |

**Native files are read through DSH's authenticated document preview.** Edits are in-memory drafts; exporting downloads a copy. The plugin does not add a filesystem write API. Native document files are limited to 2 MB of UTF-8 text. Mobile controls share the same map engine. Narrow panels use a canvas-first reader with Focus Mode, Level/Fit, optional auto-hide and saved Overview/Reading preferences; editing and export remain available in ⋯. Focus covers the web app, not browser chrome.

### Viewer customization

Open **Tùy chỉnh** on desktop or **⋯** on compact panels to choose width, layout, themes, palettes, spacing and Fit/Zoom settings. Changing layout automatically fits the new drawing without unfolding branches; the old viewport is invalidated. Supported choices are restored from the JSON companion (or legacy inline frontmatter); selecting a default removes that managed setting. Opening Level applies on the next open/reload (root depth 0), unless an exact saved fold snapshot takes precedence. The regular Level action folds immediately. Both image exports use the effective light/dark appearance at download time. Large PNGs are automatically scaled to fit a bounded canvas and retried at lower resolution on known canvas failures; use SVG for lossless zoom. See [acceptance checks](./docs/development.md#viewer-options-acceptance).

### Persistent reading state (unreleased)

With a writable Better Sidebar file, appearance, viewport and folded branches are saved to the matching JSON companion (legacy inline format remains supported). Native document previews and Studio cannot write the original file; export the Markdown + JSON pair and import the matching configuration when reopening. Automatic writes pause during unsaved editing and reject stale versions.

```yaml
---
markmap: {wrapWidth: 400, layout: tree}
dsh-mindmap: {viewport: [1.8, 420, 310], collapsed: []}
---
```

See the [accepted design and implementation limitations](./docs/persistent-mindmap-state.md) and [live acceptance checklist](./docs/development.md#persistent-reading-state-acceptance). Build from source before updating an installed DSH plugin.

### Visual Markdown Mindmap Editor — Direct Interaction (unreleased)

Select **Chỉnh sửa node** (desktop, which focuses the canvas so keyboard shortcuts work immediately) or **Sửa node** (compact reader). In Reading mode, **Tìm node** (toolbar, `/` shortcut, or compact menu) lets you search and jump to any node (unfolding collapsed branches without editing). Double-click a node to edit its Markdown label in a spacious, wrapping, auto-growing screen-pixel field; Enter or valid blur applies, Esc cancels. Select a node to reveal its floating toolbar: add child **+**, add sibling, rename, delete, more **⋯**, and move handle. Activate the handle by keyboard to search destinations by node name or ancestor path (including space-separated multi-word queries), then place the branch before, under, or after it; pointer users can still drag. Search ignores case and accents (including Vietnamese `đ`); displayed labels remain unchanged. Breadcrumbs distinguish duplicate labels. New labels are provisional until applied, so cancelling creates no empty node. Leaf deletion is immediate and undoable; subtree deletion confirms. The small canvas history/save strip replaces the permanent bottom panel; its picker remains available for accessibility and supports searching nodes by name or ancestor path (case- and accent-insensitive, including Vietnamese `đ`).

Drag the dedicated handle onto the top, middle or bottom of another node to place before, as child or after. Only a fully validated drop changes Markdown, in one undo step. Esc cancels; incompatible targets, cycles and stale source revisions are rejected. More menu retains notes, reorder, promote/demote, duplicate, internal cut/copy/paste and supported delete-promote. Cut is staged until a validated paste succeeds.

Canvas shortcuts: F2 rename, Enter sibling (root: child), Tab or Insert child, Shift+Tab promote, Space collapse/expand branch, arrows navigate spatially, Delete, Alt+arrows move/promote/demote, Ctrl/Cmd+Z/Shift+Z undo/redo, Ctrl/Cmd+D duplicate, Ctrl/Cmd+C/X/V internal clipboard, Ctrl/Cmd+S save/export (also works in Reading and Markdown views), Esc cancel/deselect. Tab edits only while the canvas has a selected node; Esc deselects so ordinary focus traversal works. Text fields retain native IME and Tab behavior. Notes use explicit apply.

All commands share the Markdown draft; explicit source save remains guarded by Better Sidebar, while Native and Studio export a copy. State autosave pauses in Editing mode. Complex/ambiguous source and synthetic roots remain restricted. [User guide](./docs/visual-editor.md) · [Direct Interaction plan](./docs/projects/visual-mindmap-editor/DIRECT-INTERACTION.md). Automated checks pass; real DSH interaction acceptance and release are pending. Rebuild from source before installing.

### Mindmap Studio

Where the DSH native tab guide exposes Mindmap Studio, create or import a local Markdown file and export your draft. Native Files is the recommended workspace workflow; Studio is an additional local-file tool.

## Optional Better Sidebar

Users of Better Sidebar 0.32.x (`^0.32.1`) can keep its automatic frontmatter detection, **View as Mindmap** file action, editor action and guarded file saves. The adapter activates only when its service is present.

## Architecture

```mermaid
flowchart TD
  DSH[DSH native] --> Native[Native document adapter]
  DSH --> Studio[Local Studio]
  Native --> Core[Shared Mindmap core]
  Studio --> Core
  Better[Better Sidebar - optional] --> Adapter[Optional adapter]
  Adapter --> Core
  Core --> Markmap[Markmap]
```

Native-first means core features must not require third-party plugins. See [AGENTS.md](./AGENTS.md) and [development](./docs/development.md).

## Compatibility and status

- DSH engine range: `>=0.2.2-0 <0.3.0`; native preview requires the document registry.
- Better Sidebar: optional `^0.32.1`.
- Node.js: `>=24.9.0`; DSH Web.
- Experimental source installation; package is private, not an npm registry release.
- v0.2.1 native opening was user-confirmed; v0.2.2 refactor needs its own live acceptance.

## Documentation

[Installation](./docs/installation.md) · [Development](./docs/development.md) · [Mobile testing](./docs/mobile-testing.md) · [Troubleshooting](./docs/troubleshooting.md) · [Changelog](./CHANGELOG.md)

Issues and pull requests welcome. Include host version, optional integration status and reproducible steps. Built with [Markmap](https://markmap.js.org/), licensed under [MIT](./LICENSE).

## Prebuilt GitHub releases

Versioned experimental tarballs are published on [GitHub Releases](https://github.com/sonhoang23/dsh-mindmap/releases) by the release workflow after the repository checks pass. Install a published `.tgz` using `dsh plugin --profile web add <tarball-url>` followed by `dsh plugin --profile web install`. The source-install instructions remain available above. Clean-profile installation of the release asset must be verified separately.

### Connected Mindmap (unreleased)
In node editing mode, choose a source node and open **⛓ Liên kết node**. Select a target from the map or the dropdown, choose line style, arrow, color and label, then create. Select a line or choose it from the list to update/delete. Many sources may connect to one target; cycles are permitted. Toggle visibility in appearance settings; image exports follow visibility and omit folded endpoints. Relations are explicit Markdown edits with Undo/Redo. Raw structural changes suspend stale links; undo or explicitly reset/recreate. Choose **Connected graph (experimental)** for ranked columns based on one-way relations. Feedback cycles do not constrain positioning, and large/deep maps fall back to Tree. Existing layouts and the structural Markdown tree remain unchanged. Native Files exports a copy; Better Sidebar may save with conflict protection.

#### Human & AI-friendly syntax (P07)
For new hand-written/AI-generated maps use the top-level `relations` list and unique terminal `{#id}` markers (ATX headings or single-line list labels). The marker is hidden in the mindmap. `from` accepts an ID or a list; `to` is one ID. Optional defaults: `style: dashed`, `arrow: one`, `color: "#d58a37"`, empty label. IDs are case-sensitive ASCII letters followed by letters/digits/underscore/hyphen, up to 64 characters. Example:
```markdown
---
markmap: true
dsh-mindmap:
  graphLayout: true
relations:
  - from: [knowledge, skill, tools]
    to: product
    style: solid
  - from: product
    to: knowledge
    style: dashed
    label: Phản hồi
---

# Modern Freedom

## Kiến thức {#knowledge}

## Kỹ năng {#skill}

## Công cụ {#tools}

## Sản phẩm số {#product}
```

Use [the complete sample](./examples/connected-mindmap.mindmap.md). Existing `dshRelations` maps remain supported; never mix both formats. Compact visual edits stay compact, rename/move retains IDs, copy strips cloned IDs, and deleting nodes removes incident links. Unresolved/duplicate IDs suspend links rather than guess. `relations: []` retains opt-in syntax after clearing links.

## Clean Markdown + JSON companion (P08–P13)

New `*.mindmap.md` files need no frontmatter or IDs. Better Sidebar loads/creates the matching `*.mindmap.json` on configuration/relation saves. UUIDs are allocated for linked endpoints; visual remapping retains identity; ambiguous raw structural edits suspend links. Unrelated YAML is retained.

- Settings → Tách cấu hình sang JSON: explicit legacy migration, backup download request and confirmation. No automatic conversion. Ordinary `foo.md` uses `foo.md.mindmap.json` and manual View as Mindmap after migration.
- Native/Studio: user-selected JSON import and pair export only; no unauthorized direct writes or companion lookup.
- Better Sidebar directory action creates the complete pair; existing clean Markdown may create JSON lazily on first save. Compound-file copy preserves both documents without changing the source. Atomic paired rename/move/delete and host lifecycle hooks are unavailable/unverified: handle both files explicitly; no automatic hiding or deletion.
- Independent writes stage `current` and `pending` configuration records; select the matching Markdown fingerprint on reopen and refuse ambiguous versions. Retain and back up interrupted files. Desktop/mobile host acceptance remains pending.

### Direct connections (P14)
In edit mode, select a node and drag its blue port onto another node. Drop onto empty canvas and enter a label to create a root child with the relation. Ctrl/Command/Shift-click adds/removes sources; on touch, long-press or use the multi-select toolbar button, then tap sources. Drag a port on the selected group to create all incoming links as one undo step. Click a relation for inline formatting/delete; orange handles retarget either endpoint. Use the old relation form via ⛓ or advanced menu for keyboard accessibility. At low zoom one or two ports are shown to avoid overlapping touch targets. Native edit toolbar exports the Markdown + JSON pair in sidecar mode. The branch drag handle still moves structural nodes. Save/export uses existing sidecar/legacy behavior. Chromium fixture coverage exists; actual DSH and physical mobile acceptance remain pending.

### P15 — usability and reliability

Drag a selected node/group's blue port into blank space and type the result. A single source creates a child; multiple sources try their closest shared ancestor, with validated higher-parent/document-root fallback for synthetic roots, lists and mixed Markdown. The layout, not the drop coordinate, places the new node. Ctrl/Shift-click or Shift-drag blank canvas adds sources; `▧` enables explicit marquee on touch/desktop. Group toolbar connects, moves to a clicked parent, duplicates, or deletes distinct selected branches in one undo step. Nested selected branches are normalized; unsupported or unsafe operations leave the entire draft unchanged. Auto-pan runs near viewport edges while dragging branch/connection handles. Connected graph keeps camera on edits and uses heuristic rank ordering and endpoint fan-out (not obstacle-aware routing). Settings independently show structural and logical lines; both persist in the existing sidecar reading state. Click an edge and Enter/✓ to save its label. If raw edits invalidate UUID anchors, use Recover links and confirm every endpoint; no silent rebind or deletion. Native/Better Sidebar storage contracts remain unchanged; no third file or automatic migration. See [real-world fixture](./examples/p15-reliability.mindmap.md) and P15 acceptance checklist. Actual desktop/mobile DSH interaction remains to be verified.

### Pair lifecycle
Better Sidebar can create a complete pair, inspect companion candidates and explicitly repair an empty JSON. It never auto-deletes orphan files or overwrites nonempty configuration. Rename/move/delete both files manually until supported host lifecycle APIs are verified.

Fit includes visible relation curves and labels; graph ranking uses an initial topological fast path and indexed cycle walks. Routing is heuristic; Chromium graph Fit is verified; actual device acceptance remains pending.

- Use **Quét cặp Mindmap trong thư mục** on a folder to scan pair names in that subtree (bounded, read-only, skips symlinks, reports partial scans). **Khôi phục JSON từ bản sao** restores a matching backup into a missing/empty companion; never overwrites nonempty JSON.

- To copy a saved pair to another folder, select **Chọn cặp Mindmap để sao chép**, then **Dán cặp Mindmap** in the target folder. The source remains untouched; inconsistent source pairs are refused. No destructive move/delete or third workspace file.

### Smart convergence (P20)

Tree layout automatically places a visible multi-source result after its sources while keeping the Markdown hierarchy. Compatible arrows share an orthogonal trunk when unobstructed; other styles and obstructed routes retain independent paths. Two-sided and Org chart keep their own layouts. See [P20](docs/projects/connected-mindmap/P20.md) for limitations and acceptance status.

### Batch migration of legacy Mindmaps (P21)

In Better Sidebar, save and close editing tabs, then open a folder's context menu and choose **Chuyển đổi Mindmap cũ sang MD + JSON**. Preview up to 40 eligible files per scan (including subfolders), download and verify the single JSON backup of original decoded Markdown, then confirm. Existing companions, ambiguous paths, active Mindmaps, malformed relations and symlinks are skipped; the first write failure stops the batch. The preview shows five skip examples and explicitly counts any omitted examples; scan a narrower subfolder to inspect its details. No ordinary unmarked Markdown is converted. Plain `.md` files reopen as Mindmaps when a valid matching companion is present. Native Files remain read-only; use manual Open as Mindmap if necessary. See the storage checkpoint for limitations.
