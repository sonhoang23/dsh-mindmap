# Phase 0 — Parser, renderer and host contract investigation

Baseline: `015a680`; locked `@markmap/parse`, `@markmap/view`, `@markmap/element` 1.1.1. This record separates static source/bundle evidence, automated contract tests and unverified live behavior.

## Parser evidence (E0.1)

- Existing committed `lib/client.js` includes the pinned parser implementation. It assigns node `position.start/end` from mdast offsets; heading range covers the heading only, listItem range covers its complete item including descendants. Root may be synthetic without position or promoted single H1 with its source position. Markmap removes positions from inline content and notes, and ignores YAML/HTML/definitions when constructing visible nodes.
- Capture mdast via the parser's plugin transformer in the same parse call. Match AST nodes by kind and exact start/end; use AST children for label/notes positions. Never derive spans by searching rendered text. Handle CRLF/BOM with verified UTF-16 offsets; fail closed if mapping does not match. AST source positions are required for mutation. Test probes in `tests/editor-contract.test.ts` use `tests/fixtures/editor-markdown.ts`.
- Node IDs are derived from parent ID and text content, with sibling duplicate occurrence; renaming/moving can change descendant IDs. Do not persist extra IDs. Source refs must be bound to a draft revision and exact source.
- AST capture is non-mutating. GFM fallback or ambiguous offset must disable relevant edits. Whole-source regeneration is prohibited.

## Renderer evidence (E0.2)

The existing bundle exposes runtime engine methods `layoutPoint(clientX, clientY)`, `hitAt(worldX, worldY)`, `screenRect(id)`, `focusNode(id,{animate,scale})`, `zoomTo`, `setFoldedIds`, `foldedIds`, `transform`, and `on('zoom'|'fold',...)`. Markmap's own click handler uses layoutPoint then hitAt; hit results distinguish node, toggle, link and action. screenRect returns viewport/client coordinates and dimensions for visible nodes; focusNode unfolds ancestors and centers the node, so use only on explicit focus/when newly created node is out of view. Do not call it on every render. Contract test verifies exported engine runtime surface; declaration visibility and live pointer behavior must still be checked during UI adapter implementation. No DOM/store internals or synthetic SVG selection assumptions. If a public selection style is unavailable, use an accessible external outline/toolbar overlay with pointer-events:none and update with render/zoom/resize; use a node picker fallback if hit API cannot be used safely.

## Host capability (E0.3)

| Host | Existing evidence | Editor behavior |
| --- | --- | --- |
| Native Document | native-document.tsx provides path/content and link callback, no onSave/mtime/close hook | shared in-memory draft and export copy, no original write; cannot promise tab-close guard |
| Standalone Studio | standalone.tsx provides browser File input, local generation/dirty guard, beforeunload | shared draft, export copy, confirmation before replacing dirty draft; no original write |
| Better Sidebar | better-sidebar.tsx authenticated session read/write, expectedMtimeMs, state patch adapter | explicit content save using existing callback and baseline, serialize against state writes, retain draft on conflict |
| Shared panel | preview.tsx draft/saved/baseline, writing/dirty, state autosave, editor/MD export | one transaction stream; pause autosave while dirty; don't bypass existing save/guard |

## Initial supported grammar (E0.4)

| Construct | Initial contract |
| --- | --- |
| ATX heading | Single-line label source span; preserve markers/trailing comment/directive or reject ambiguous inline HTML; subtree ownership determined structurally |
| List item | Single-line first paragraph, including task marker and existing inline Markdown; preserve marker and indent; nested items independently mapped |
| Setext | AST heading span verified, but first implementation may refuse editing until label and underline rules proven |
| Synthetic root | Read-only; real root heading can rename, not delete/sibling |
| Notes | Only explicitly mapped contiguous owned AST blocks; opaque blocks untouched; no speculative range based on rendered notes |
| Ordered and task lists | Preserve existing numbering/check state, do not renumber untouched lines; prove insertions with reparse |
| Mixed tree, headings level 6, list indentation | Fail closed if insertion or removal cannot preserve hierarchy; no flattening |
| Reference definitions, comments, fenced code, tables, blockquotes, HTML | Preserve opaque spans; refuse structural edits that would remove ambiguous ownership or change unrelated reference semantics |
| BOM, CRLF, emoji, CJK, Vietnamese, duplicate labels | Verify exact slices and revision-bound mapping with fixtures |

Initial contract: use AST and runtime tree from same parse, source reference bound to exact source plus revision, validated disjoint patches in reverse order, reparse and verify expected tree transformation, fail closed. Phase 1 begins only after contract CI succeeds; browser interaction and host acceptance remain future gates. Undo bounds and raw coalescing are phase 2 design decisions; no additional dependency is needed for the initial spike.

## Automated evidence — verified

[CI run 48212312244](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48212312244), commit 1cc7383: TypeScript, 53/53 tests (8 files), build and bundle audit passed. BOM shift=1 with either LF or CRLF; CRLF without BOM shift=0. Exported engine class: Markmap. Phase 0 closed for pure engine work. Live pointer and public declaration validation still required before UI integration.
