# P15 — Usability & Reliability
Owner approved after screenshot 2026-12-12: selected three siblings and dropped to empty canvas, entering "phải học" fails with root label requirement. Baseline f2be4138388d54f5a98d42f5cfeac722a5a6a620.
P15.01–03: closest shared ancestor; synthetic root insertion and non-editable heading structural insertion with exact immutable patch and full reparse, no guess or new H1; fallback verified ancestors. Regression matrix includes multiple H1, no H1, lists, duplicate labels, mixed syntax, BOM/CRLF and existing links.
P15.04/.09: preserve UUID and clean Markdown + single JSON; host dirty/mode contract, safe explicit recovery of stale links (no automatic ambiguous matches); test save/reopen/undo. No destructive migrations.
P15.05–08: marquee selection, contextual group actions, edge auto-pan, port stability, keep camera during graph updates, improve graph edge ordering and reading filters, streamline toolbars. Structural group operations must be atomic/validated, otherwise clearly deferred.
P15.10: automated checks and live DSH desktop/mobile acceptance independently recorded. No private renderer DOM or host API; no release. 
