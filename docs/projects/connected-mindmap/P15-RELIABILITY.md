# P15 — Usability & Reliability
Owner approved after screenshot 2026-12-12: selected three siblings and dropped to empty canvas, entering "phải học" fails with root label requirement. Baseline f2be4138388d54f5a98d42f5cfeac722a5a6a620.
P15.01–03: closest shared ancestor; synthetic root insertion and non-editable heading structural insertion with exact immutable patch and full reparse, no guess or new H1; fallback verified ancestors. Regression matrix includes multiple H1, no H1, lists, duplicate labels, mixed syntax, BOM/CRLF and existing links.
P15.04/.09: preserve UUID and clean Markdown + single JSON; host dirty/mode contract, safe explicit recovery of stale links (no automatic ambiguous matches); test save/reopen/undo. No destructive migrations.
P15.05–08: marquee selection, contextual group actions, edge auto-pan, port stability, keep camera during graph updates, improve graph edge ordering and reading filters, streamline toolbars. Structural group operations must be atomic/validated, otherwise clearly deferred.
P15.10: automated checks and live DSH desktop/mobile acceptance independently recorded. No private renderer DOM or host API; no release. 

## Implemented source and verification checkpoints
| Task | Status | Source / check |
| --- | --- | --- |
| P15.01–03 | Source and tests pass | 06b6a2f / 48918602044; nearest valid parent, synthetic-root insertion, CRUD safeguards |
| P15.04 | Source and tests pass | 868a334 / 48918900034; explicit UUID recovery, host dirty/edit state |
| P15.05 | Source and tests pass | ee09737 / 48919079145; 6071701 / 48919399735; group operations and marquee |
| P15.06–08 | Source and tests pass | 6fc41a5 / 48919589223; auto-pan, fan-out, column ordering, filters and compact toolbar |
| P15.09 | Source and tests pass | 26c0bb3 / 48919828922; batch graph, pair reopen, 168/168 checks |
| P15.10 | LIVE_PENDING | Final CI 48920067941 passed; real Native/Better Sidebar desktop/mobile acceptance remains pending |
No free-coordinate placement, no optimal obstacle router, no automatic rebind of ambiguous historic IDs, no automatic migration. Confirm all stale endpoints before restoring; no third persistent file.
