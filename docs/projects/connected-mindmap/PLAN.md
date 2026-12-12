# Connected Mindmap — Markdown Tree + Graph
Owner approved P01–P06 on 2026-12-11. Target main; existing MM-EDITOR live gates remain open.
- P01: bounded versioned relation metadata, stable relation-local anchors, renderer IDs/path/label and structure snapshot, remap visual edits.
- P02: host-independent relation overlay with public screenRect/render/zoom events, fold/viewport/layout synchronization, hide/show.
- P03: source/target selection, line properties, deletion, shared explicit draft/history/save/export.
- P04: many-to-one, reciprocal edges and cycles; one structural parent, no node copies.
- P05: research graph-aware positioning. Markmap Layout contract requires tree parent/direction; arbitrary graph needs cycle/component handling. Do not replace layouts or claim true multi-parent automatic positioning until verified.
- P06: shared SVG/PNG geometry, regression and native-first desktop/mobile acceptance.
Storage: top-level dshRelations v1. Guard against ambiguous raw edits; require explicit reset/recovery. Approved scoped exception to no extra persisted IDs in MM-EDITOR. No sidecar, no new dependency, no release.

## P05 design decision
Use public Layout API; retain structural parent constraints and add directed relation constraints only if they do not create a cycle, then rank and pack columns. Bidirectional/unarrowed links do not constrain rank. Use deterministic order, cap 1500 visible nodes / 128 ranks and fallback Tree. Opt-in flag in managed reading state preserves portable Markmap layout. Not a general-purpose DAG editor or optimal crossing minimizer.

## P07 — human/AI-friendly Markdown (owner approved)
Opt-in top-level relations sequence with explicit terminal {#id} on ATX headings or single-line list labels; scalar or array from, single to, default style/arrow/color/label. Public parser plugin strips markers from display while keeping exact source positions. Existing dshRelations v1 remains supported; mixed keys rejected. Compact edits stay compact, newly connected untagged nodes get generated aliases. Duplicate/copy strips cloned IDs; cut/move preserves identity. No inferred links for duplicate/missing IDs; raw edits with unique retained aliases remain valid. Tests and native/integrated acceptance required.

P08–P13 storage redesign supersedes earlier no-sidecar decision; see [plan](../mindmap-storage/PLAN.md).

## P14 — direct interaction UX
Owner approved ports, connection drag, inline result creation, multi-select, edge toolbar and endpoint drag. See [direct UX plan](DIRECT-UX.md). Native/Better Sidebar persistence unchanged.

## P15 — usability and reliability
Owner approved after failed real-world convergence. See [P15 plan](P15-RELIABILITY.md).

## P16–P19 — lifecycle, acceptance, layout and release
See [execution plan and acceptance gates](P16-P19.md).
