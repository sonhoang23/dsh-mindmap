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

Open **Tùy chỉnh** on desktop or **⋯** on compact panels to choose width, layout, themes, palettes, spacing and Fit/Zoom settings. Supported choices are restored from the Markdown frontmatter; selecting a default removes that managed setting. Opening Level applies on the next open/reload (root depth 0), unless an exact saved fold snapshot takes precedence. The regular Level action folds immediately. Both image exports use the effective light/dark appearance at download time. Large PNGs are automatically scaled to fit a bounded canvas and retried at lower resolution on known canvas failures; use SVG for lossless zoom. See [acceptance checks](./docs/development.md#viewer-options-acceptance).

### Persistent reading state (unreleased)

With a writable Better Sidebar file, changes to appearance, viewport and folded branches are saved directly to Markdown frontmatter (debounced; no sidecar or per-file browser storage). The viewer reopens at the last **successfully saved** position. Native document previews and local Studio are read-only for the original file; **MD ↓ / Export Markdown** includes current settings so you can manually replace the source copy. Automatic writes pause during unsaved Markdown editing and reject stale file versions.

```yaml
---
markmap: {wrapWidth: 400, layout: tree}
dsh-mindmap: {viewport: [1.8, 420, 310], collapsed: []}
---
```

See the [accepted design and implementation limitations](./docs/persistent-mindmap-state.md) and [live acceptance checklist](./docs/development.md#persistent-reading-state-acceptance). Build from source before updating an installed DSH plugin.

### Visual Markdown Mindmap Editor (unreleased)

Select **Chỉnh sửa node** on desktop or **Sửa node** in the compact reader, then click/tap a node or choose it in the accessible node picker. Use the contextual panel for rename, child/sibling creation, paragraph notes, delete subtree or supported delete-and-promote. Expand **Sắp xếp và sao chép nhánh** for move up/down, promote/demote, duplicate and internal branch copy/cut/paste. Cut is staged; the original moves only when a validated paste succeeds. Undo/Redo shares the raw Markdown draft. Content changes are explicit saves; appearance/fold state autosave pauses in Editing mode. A writable Better Sidebar file uses **Lưu MD**; Native and local Studio use **Xuất MD** (copy, not source write).

Canvas shortcuts: F2 rename, Enter sibling, Insert child, Delete subtree, Alt+arrows move/promote/demote, Ctrl/Cmd+Z/Shift+Z undo/redo, Ctrl/Cmd+D duplicate, Ctrl/Cmd+C/X/V internal clipboard (paste child), Ctrl/Cmd+S save/export, Esc cancel. Tab retains accessible focus traversal. Complex/ambiguous source and synthetic roots are restricted; raw Markdown is always the fallback.

[Editor user guide](./docs/visual-editor.md) · [Project checkpoint](./docs/projects/visual-mindmap-editor/CHECKPOINT.md). Automated source checks pass; real DSH desktop/mobile acceptance and release are pending. Rebuild from source before installing.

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
