# Development — Native First

[README](../README.md) · [AGENTS.md](../AGENTS.md)

## Architecture

| Module | Responsibility |
| --- | --- |
| src/client/index.tsx | Native-first client registration; optional integration |
| src/client/native-document.tsx | Native document registry and resource navigation |
| src/client/native-file.ts | Session resource addresses and bounded UTF-8 decode |
| src/client/native-studio.tsx | Optional native page entry |
| src/client/standalone.tsx | Local import/new draft |
| src/client/preview.tsx | Host-independent map UI, draft, exports, renderer state and callbacks |
| src/client/mindmap-state.ts | Compact YAML state codec, validation, merge and world-space viewport math |
| src/client/node-source-map.ts | Revision-bound parser AST and source spans |
| src/client/node-editor.ts | Pure exact-source CRUD and paragraph notes |
| src/client/advanced-node-editor.ts | Validated subtree ordering, relevel, duplicate, internal clipboard and atomic destination drop |
| src/client/edit-history.ts | Bounded shared source/selection/fold history and correspondence |
| src/client/editor-persistence.ts | Explicit save/export preparation and automatic-state-write guard |
| src/client/node-editor-ui.tsx | Inline editor, floating toolbar/menu, compact history/save, node picker and drag handle |
| src/client/editor-geometry.ts | Pure overlay placement, directional navigation and drop zones |
| src/client/editor-shortcuts.ts | Scoped keyboard and gesture policy |
| src/client/viewer-options.ts | Markmap options, saved control selection and managed option patches |
| src/client/better-sidebar.tsx | Optional Better Sidebar routes, guarded writes and viewer registrations |
| src/client/detect.ts | Frontmatter detection for optional integration |
| src/index.ts | Host entry; no custom file I/O |

The core accepts callbacks for link opening and saving, not host services. Native document metadata selects compound suffixes only; ordinary Markdown remains under DSH's own renderer. The official workspaceFiles service currently exposes reads/list/search/stat/watch, not mutations. Native edits export a copy. Do not implement unsafe replacement writes or broad Markdown takeovers.

## Checks

```bash
pnpm install
pnpm run check
```

TypeScript, Vitest, tsdown and the browser bundle audit must pass. Do not weaken the loader audit. Keep generated bundle imports browser-safe.

## Acceptance matrix

First disable/uninstall Better Sidebar and restart DSH. Open *.mindmap.md through native Files; verify Markdown fallback, relative links, draft export, zoom, fit, levels, wrapping, layout, dark/light mode and mobile. Open ordinary .md and verify its normal viewer. If Studio is visible, test local import and new map. Then enable Better Sidebar and repeat; verify explicit menu actions, frontmatter detection, guarded save and stale modification conflicts. Disable again and verify cleanup. Record exact DSH version and profile. v0.2.1 native file opening was reported working on 0.2.2-rc.5; this does not establish full acceptance of v0.2.2.

## Roadmap

Native direct save only with documented authorized conflict-aware write API; frontmatter-only auto detection only with safe content-aware host extension point. See [mobile checklist](./mobile-testing.md).

## Viewer options acceptance

Source-level tests cover frontmatter precedence, bounded presets, opening Level, warnings and export scheme. Run the full check/build before using the generated client. Do not ship or close issues based on source review alone.

1. Disable Better Sidebar. Open a compound-suffix map containing theme: cards, colorScheme: dark, layout: org-chart, foldLevel: 2, custom color/spacing/fit options. Check Theo file, every override, reset, then export Markdown and verify the original bytes have not changed.
2. Preview Classic/Cards/Minimal with each palette and scheme (including changing system light/dark while Auto is selected). Check text/branch readability and compare SVG and PNG with the current scheme. Minimal ignores palette/depth; org-chart sibling spacing is tripled.
3. Open a small map (root and three branches), a dense map (at least 100 branches, six levels, long labels), and a narrow/mobile panel (320–640px). Compare document default to both viewport presets; record whether each preset improves framing, Fit shows every visible node, zoom/pinch/pan limits remain usable, resize refit and exports work. If no benefit, remove the preset before closing #10.
4. Select an opening Level, reopen/reload, switch documents, and change manual folds; change appearance and toggle Markdown/editor back. Existing folds should remain, and new maps should use the selected opening Level. Test storage disabled and reset to Theo file.
5. Try invalid theme, spacing, color and unknown option keys; warnings must appear without raw option values, disappear on correction, and not change Markdown. Check screen-reader access.
6. Repeat with Better Sidebar enabled, then disable it again. Record DSH version, desktop browser, iOS/Android browser, results and screenshots. No live acceptance is implied by this checklist.

7. On desktop and a compact/mobile panel, pan/zoom and fold one branch of a map with at least four root children. Switch Tree → Two-sided → Org chart → Tree → Theo file. Each change fits the new bounds, keeps folds, and shows both sides in Two-sided. Repeat with a single root child (one side is expected), rapid switches, and change while in Markdown then return. Verify zoom/pan after switching, SVG/PNG, saved layout/viewport after reload and native read-only export. Run with Better Sidebar disabled first, then enabled. Live results pending.

## Persistent reading state acceptance

See [the accepted design](./persistent-mindmap-state.md). Run pnpm check, then test with the built client in the actual DSH profile; source tests are not live acceptance.

| Scenario | Expected result |
| --- | --- |
| Native Files without Better Sidebar, file with saved YAML | Correct width, appearance, fold snapshot and viewport; read-only indication; export includes pending settings, original file unchanged |
| Optional Better Sidebar file opened via its Mindmap action | Change width/layout, zoom, pan and fold; wait for saved status; close/reopen and hard refresh restore the same position |
| Two files in the same workspace | Each has independent frontmatter; no per-file browser storage |
| Existing unrelated YAML and body | Unknown fields and comments retained; body byte-for-byte unchanged by codec |
| External edit after opening | Autosave stops with a version conflict; no blind overwrite; explicit reload recovers |
| Dirty Markdown + changed state | No background write; manual YAML edits win for fields edited by user |
| Hidden panel / narrow viewport / rotation | Valid restored world center preserved when measurable; explicit Fit still works |
| Invalid YAML / read-only source | No destructive write and no false saved status |
| Autosave off, explicit save, reset | Off pauses automatic writes; explicit save available only when writable and clean; reset removes managed state |
| Close/reload immediately during a write | Verify last completed save; unload is best effort, not a durable synchronous write guarantee |
| Dense map and long pan | Coalesced writes; no write per animation frame; observe responsiveness and file-watch behavior |

Record DSH version, profile, browser/device, commit and any failure. No bookmark or named preset is in scope.

## Visual editor acceptance

See [user guide](visual-editor.md) and [MM-EDITOR acceptance matrix](projects/visual-mindmap-editor/ACCEPTANCE.md). Run automated checks, then install the built client and record exact DSH version/profile, browser/device and case results. Source-engine benchmarks are not browser render latency. Native Files without Better Sidebar must be tested first; test Standalone and optional Better Sidebar with concurrent edits, then desktop/mobile interaction. No automatic release until live acceptance and owner decision.

Direct Interaction supersedes the original permanent panel. See [redesign plan](projects/visual-mindmap-editor/DIRECT-INTERACTION.md); automated tests cover source engine/geometry/keys but live DSH must verify node hit, overlay positioning, focus, mobile keyboard and pointer capture. Keep selection and drag state outside private renderer DOM.

## Connected Mindmap acceptance
Use a map with four root children and nested leaves. In native Files with Better Sidebar disabled, create a cross-link, two incoming edges to one target and a reverse edge; edit style/label/color, delete and undo/redo, rename/move/delete endpoints. Verify fold/unfold, all layouts, pan/zoom, Fit, dark/light, keyboard and compact touch selection, visibility and SVG/PNG. Export Markdown, reopen and compare. Raw structural changes must hide stale links. Repeat with Better Sidebar enabled and conflict-safe save/reload. Test duplicate labels, dense maps, malformed YAML and external edits. Record exact host version/device and results; CI alone is not live acceptance.

Connected graph experimental: enable from layout selector with at least two incoming one-way edges; target ranks after sources, reverse feedback remains visible but does not create a cycle constraint. Switch back to Tree/Two-sided/Org chart, check Fit and save/reload. Graph flag is stored separately from portable Markmap layout. Above 1500 visible nodes or 128 ranks fallback is Tree. Overlap-free edge routing is not promised.

Limits: 500 relations per document; 120 characters per edge label; curve routing uses simple endpoint ports and reciprocal bend offsets rather than global obstacle avoidance. Explicit Fit includes visible relation curves/labels using the same bounds as image export; falls back to Markmap Fit where no extra bounds or no measurable viewport. Renderer limits and actual device framing remain to be verified. Native host/browser PNG output requires live verification.

### P07 compact relation acceptance
Open examples/connected-mindmap.mindmap.md natively then with Better Sidebar. Verify three incoming solid edges and dashed feedback, hidden IDs, graph layout, fold/zoom, exports, raw label change preserving IDs, visual rename/move/delete and copy, visual relation editing with untagged nodes, undo/redo, save/export and reopening. Check duplicate/missing IDs, escaped/code literals, CRLF, mixed format rejection, legacy map behavior. No live result implied by CI.

## Storage acceptance (P08–P13)
Open a clean compound Markdown in Better Sidebar; create a relation and change layout, verify unchanged MD and one JSON. Reopen and compare. Edit content via GUI and raw editor, check UUID stability on visual rename/move, stale-link warning on ambiguous raw edits. Test both file conflicts, interrupted writes, explicit migration, unrelated frontmatter, Native manual JSON import/export, mobile and ordinary Markdown routing. Test menu create/copy without overwriting destination. No automatic paired rename/move/delete or file hiding; no atomic filesystem transaction. CI simulates versioned I/O but real host acceptance remains pending.

Storage regression: test initial and repeated pan/zoom on legacy and clean maps after metadata-only timestamp change, explicit save followed by autosave, and real external edits to either file. Timestamp-only changes must not block saving; changed bytes must not be overwritten. CI does not reproduce the owner's live filesystem.

### P14 direct relation acceptance
In native Files (Better Sidebar disabled), then Better Sidebar: select one node; drag port to another node and blank canvas; cancel via Escape, pointercancel or release outside. Multi-select via Ctrl/Shift/Command and touch long-press/explicit mode, connect three sources to existing and new target, undo/redo once. Verify invalid/self/duplicate drop, folded nodes, zoom/pinch/pan, low zoom port hit target, edge toolbar formatting, label IME, Delete and retarget both ends. Check branch drag remains separate, sidecar unchanged on canceled action, JSON-only relation saves, native pair export and mobile orientation. Real host screenshots and measurements pending; unit tests do not simulate real pointer capture or DSH.

### P15 acceptance — real-world reproduction and end-to-end checklist
Use examples/p15-reliability.mindmap.md (two H1 roots, plain Markdown) in native Files first and Better Sidebar second. In Two-sided select Đặt câu hỏi, Kiểm chứng giả định, Nhận diện thiên kiến. Drag to blank, enter phải học, verify one new node under Tư duy phản biện, all three relations and one-step Undo/Redo. Save, reopen, confirm clean MD and one .mindmap.json with UUIDs/relations. Repeat in Connected graph and verify viewport retained. Test root list-only, Setext, no H1, multiple H1, duplicate labels, notes, CRLF and unsupported Markdown with safe failure. Test Shift-drag and explicit touch marquee, overlapping selections, move-to-parent, duplicate/delete, cancel, auto-pan, edge endpoint drag, label IME, hide either line type, SVG/PNG export. Test external Markdown edit and confirmed recovery, real concurrent MD/JSON change, host auto-refresh while dirty/editing/pending configuration, failed save/reopen and sidecar migration. Verify mobile orientation, pinch/pan, port capture and keyboard. Record actual host version, device, screenshots, and result; CI engine tests do not constitute real-device or host acceptance.

## P16 pair lifecycle
New Mindmap creates both files; scoped menu inspection reports candidate companion or missing source. Explicit repair is limited to zero-byte JSON with clean Markdown and version checks. Nonempty malformed JSON is retained. No global scan or automatic rename/move/delete. Browser close warning protects unsaved content/forms and pending writable config where browsers support beforeunload; host tab closure remains dependent on its dirty-state API.

## Browser smoke
CI runs `scripts/browser-smoke.mjs` against the generated client with an isolated Chromium and a simulated public native document-registration fixture. It is not a running DSH host or a physical device. See P16–P19 for outstanding live checks.

P18 graph rank tests measure 100/1000/1500 nodes against a reference insertion-order algorithm. Forward edges use the initial topological fast path until invalidated; indexed generation-stamped reachability avoids rebuilding the complete order for each accepted backwards edge. Clear-gap routing is a local heuristic, not an obstacle router.

### P16 public lifecycle API follow-up
See [Better Sidebar v0.32.1 external plugin guide §6](https://github.com/omdsh-dev/DSH-better-sidebar/blob/v0.32.1/docs/external-plugin-guide.md#6-%E5%AE%BF%E4%B8%BB-http-%E8%B7%AF%E7%94%B1) and [client API](https://github.com/omdsh-dev/DSH-better-sidebar/blob/v0.32.1/src/client/api.ts). `fs.tree` lists names and symlink/truncation status. Explicit subtree scan limits 100 directories/5000 file names, skips links, treats missing JSON as possibly not yet created, refuses to infer absence from incomplete listings. No file content read or modification. `fs.rename` and `fs.remove` are single-path non-CAS operations; host has no root containment and nativePathTabs is internal. Do not emulate atomic destructive pair operations. Backup restore requires matching source fingerprint and missing/zero-byte destination; compare MD/JSON and never overwrite nonempty JSON.
