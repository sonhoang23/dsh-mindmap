# Connected Mindmap checkpoint — 2026-12-11

Branch main. Baseline c1305895df8ae4a1eb320b53b8c26bf8c02a0b1c; preceding layout CI 48713289501 passed.

| Phase | Source/automated status | Evidence |
| --- | --- | --- |
| P01 relation model | Implemented, CI passed | 17503d5 / 48731904728 |
| P02 renderer | Implemented, CI passed | dce9373 / 48732290875 |
| P03 visual editor | Implemented, CI passed | dce9373 / 48732290875 |
| P04 convergence and feedback | Implemented, CI passed | dce9373 / 48732290875 |
| P05 experimental connected layout | Implemented, CI passed | 1f63a42 / 48732581757 |
| P06 integration and exports | Source and automated checks passed; LIVE_PENDING | 93fc48c / 48732808527 |

Latest verified implementation: 93fc48cb7f2a432a31a6f6daa521f4fb246b3815. [CI 48732808527](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48732808527): 115/115 tests across 18 files, typecheck, build, bundle audit and generated client artifact upload passed. Eleven new relation-specific tests cover source model, visual remap, edit/history, actual SVG serialization, canvas callback, and graph rank/fold/persistence. Canvas callback mock is not real PNG acceptance.

Next: install verified build, test native Files with Better Sidebar disabled, then enabled, on desktop and real mobile. Follow [acceptance checklist](../../development.md#connected-mindmap-acceptance). Record DSH version, device, actual outcomes and screenshots. No release/version bump or generated bundle commit.

Known limits: one structural Markdown parent; relation-local anchors with guarded raw tree snapshots; stale raw edits hide links until explicit recovery. Experimental graph ranking is bounded, ignores cycle constraints, and is not optimal edge routing. Fit uses Markmap tree bounds; SVG/PNG export includes relation bounds. Existing MM-EDITOR live acceptance remains pending.

P07 owner approved. Compact model, public parser plugin and renderer integration implemented; visual structural safeguards, tests and CI pending. Existing live gates unchanged.

P07 structural safeguards, compact visual commands, fixture and automated regressions added. Final CI pending; native/mobile acceptance remains open.

P07 CI 48734286285: 121/122 tests, renderer identity mismatch because upstream parse runs unified without original VFile. Fix: supply exact Markdown via stable renderer-source getter, updated before assigning element.markdown; re-run full checks.

P07 source and automated checks passed at 1c58ebd7492eb80bb67d169d618e471cda72cc2c. [CI 48734431856](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48734431856): 122/122 tests across 19 files, full check succeeded. Compact syntax is opt-in via `relations` (including `relations: []`); legacy maps stay legacy. Native and Better Sidebar desktop/mobile live acceptance remains pending. No release/version bump.

Owner approved JSON sidecar and automatic UUID identity. See [storage checkpoint](../mindmap-storage/CHECKPOINT.md). Legacy and compact inline support retained for migration/compatibility.

P14 owner approved. Atomic connection/retarget commands and direct overlay added; preview event integration and multi-selection done. No new dependency/schema. Final CI and live acceptance pending; see DIRECT-UX.md.

P14 first integration CI 48917080502 failed typecheck because public hit-test nodeId is optional. Guard missing ID, refine modifier vs sticky mobile multi-select, protect inline result draft, adjust low-zoom ports, add geometry test and docs. Final CI pending.

P14 integration and geometry CI 48917280479 passed (149/149 tests, 24 files). Final review improves normal narrow-node ports, avoids parsing relations for every endpoint-drag pixel, clears edge selection when links are hidden and makes read-only edit toolbar export both files in sidecar mode. Final CI pending.

P14.1–P14.8 source implementation complete; final source commit 9a4544d7b653d3103c107bf6e6aa7c2f065554e1 and CI 48917413270 (https://github.com/sonhoang23/dsh-mindmap/actions/runs/48917413270) passed full check, 149/149 tests across 24 files, typecheck/build/browser audit. Six new direct-relation tests cover atomic convergence, new root-child result, undo/redo, invalid input, retarget, compact metadata and adaptive gesture geometry. Remaining: real DSH desktop/mobile pointer capture, tap/long-press, port alignment and live acceptance; no release bump. Keep one structural parent and separate branch movement; automatic layout decides final new-node placement. See DIRECT-UX.md and development.md acceptance. No manual browser verification claimed.

P15.01–03: replace mandatory mapped H1 with validated nearest-parent placement, document-root append, structural creation under read-only headings and mixed fallback. Regression tests authored; CI pending.

P15.05–08 group commands, marquee, viewport edge pan, graph column reordering, separated relation endpoints, independent persisted reading filters and camera retention implemented; intermediate CIs passed. Final UX audit adds structural add for synthetic/read-only roots, compact scrollable toolbar, inline label close/apply, deduplicated host status updates, viewport-clamped marquee and batch large-map relation writes; final CI pending.

P15 automated source CI 48919828922 passed 168/168 across 26 files. Final pending-config protection and warning refresh, direct synthetic-root CRUD and group UUID integrity regressions, bilingual documentation, real-world fixture and live checklist added. Final CI pending. Actual user DSH/mobile unavailable; no claim of live verification.

P15 final implementation b82d44283b56406a4cd89242a0eb97cc80d2fc7f verified by [CI 48920067941](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48920067941): 170/170 tests across 26 files; full pnpm run check and generated client artifact passed. P15.01–09 source/automated gates complete. P15.10 real DSH desktop/mobile interaction and host lifecycle acceptance LIVE_PENDING. Use examples/p15-reliability.mindmap.md and docs/development.md checklist. No release/version bump, no committed generated bundle. Layout is automatic, routing heuristic, and ambiguous UUID rebinding requires confirmation. No extra persistent file; no automatic legacy migration.

P16–P19 approved. P16.01–03 initial source: explicit new pair, source-copy checks, scoped inspection and confirmed empty JSON repair. Tests authored, CI pending; no live acceptance. See [task plan](P16-P19.md). Remaining P16.04–05 and P17–P19 not completed.

P16.01–03 verified by [CI 48921004955](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48921004955), 173/173. P16.05 additional config-write race and browser unload guard authored. P17.01 initial Chromium smoke of actual built client with public native registration fixture, desktop and touch viewport; CI pending, not live DSH. Atomic lifecycle remains blocked. P18/P19 pending.

P16.05 core check 174/174 passed in CI 48921296736, which failed only at browser environment install (ubuntu-latest 26.04 unsupported by pinned Playwright). CI pin to ubuntu-24.04, artifact before smoke, commit 3d89b31. P18 independent pure/geometry work: graph topo fast path with reference benchmark, clear-gap curves, relation-aware Fit with public zoom transform. Source/tests authored, CI pending; browser/host performance and actual acceptance remain pending. No stable release.

P18 initial CI 48921583144 passed 180/180 and desktop/touch baseline; benchmark exposed regression at 1000/1500 nodes (106/112 ms vs 5/9 ms reference). Replace repeated topo rebuild with indexed generation-stamped reachability and one final topological pass. Expanded real Chromium CRUD, three-source pointer convergence and pair download tests authored. CI pending. Do not claim improved performance before measured.

## P16–P19 evidence — 2026-12-12
- P16: core regressions passed; 173/173 then 174/174. Explicit pair creation/copy, scoped orphan inspection, confirmed zero-byte JSON repair, config-only race guard and browser unload guard. No atomic host rename/move/delete, no workspace-wide orphan scan, no recovery of lost relations without backup. Real host close/save/reopen remains pending.
- P17: baseline real Chromium (public native registration fixture, not DSH) desktop 1200x800 and simulated touch 390x844 passed [48921390935](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48921390935) and [48921583144](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48921583144). Expanded desktop CRUD/undo/redo ran through to group selection. [48921865025](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48921865025) and [48922145808](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48922145808) failed waiting for three-source connection port; cannot distinguish gesture/geometry fixture issue from UI defect yet. Expanded mobile, pair download, live save/reopen, touch drag, actual DSH remain unverified. Do not bypass this gate.
- P18: source 6c0b809106247bb838a3c4c710d758056f20d91b core check 180/180, 26 files, typecheck/build/audit. Median graph rank timings (Linux Node 24.22.3): 100/200 nodes/edges 1.24→0.35ms; 1000/500 6.20→1.03ms; 1500/500 8.11→1.92ms. Reference algorithm comparison only. Relation-aware Fit and curve geometry unit tests passed; actual UI framing and latency pending.
- P19: generated lib from exact source 9e8d6284b25e3d9fd9940dfe810cd82ac03bca38 using isolated branch build/p19-bundle-9e8d628, [CI 48922222528](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48922222528), generated commit 447a496a6f86068fda00f40a83dbe691fb30aff5. Verified all non-lib source blobs identical (except branch-only workflow), copied only lib blobs into main; main workflow permission unchanged. Keep v0.2.2, no stable release/tag. P19.02 blocked until host/device and full browser acceptance.
- Next: reproduce three-source selection/port failure with per-step selection count and screen geometry; then verify convergence, pair export/import, touch drag and actual DSH acceptance. Record exact host/device and outcomes. See [P16-P19](P16-P19.md).

Follow-up: CI 48922415952 diagnostic reports exactly two selected sources after marquee (three renderer children). Stabilize browser layout after animated Fit before measuring pointer coordinates; keep assertion for three sources. Add explicit fingerprint-matching backup restoration for missing/empty JSON and candidate-name correction; core/browser CI pending. No destructive lifecycle actions.

Checked Better Sidebar v0.32.1 external-plugin-guide §6 and api.ts/fs-operations.ts: fs.tree is supported; fs.rename/fs.remove only operate on one path without CAS, host root containment removed. Add bounded selected-subtree name scan, no symlink traversal/content read/write. Automatic pair destructive lifecycle remains explicitly blocked. Core tests authored, CI pending.

CI 48923253906 passed 184/184, desktop pointer marquee + three-edge convergence + CRUD + undo/redo + pair export; mobile touch rename. CI 48923428464 passed 188/188 including bounded scan. Add portable pair import/reopen, visible desktop Fit action, asynchronous import draft confirmation, and simulated Better Sidebar CAS save/reopen/conflict test. New CI pending. Native and integrated live host gates unchanged.

P16 follow-up: safe session-local copy selection/paste to a chosen folder (copy only, no source deletion); reject inconsistent source pair and preserve clean MD exactly. Journal readback before content write and after cleanup detects concurrent JSON replacement and avoids false success, while retained exact staged records remain recoverable. Four regression tests authored. CI pending.

CI 48923662604 passed 188 core tests and desktop convergence/export but new portable import test used the button's visual text instead of its accessible name; fix selector to 'Tùy chọn sơ đồ'. Also notify editor status when pending config changes in Native (no writable autosave), so valid import confirmation protects those changes. CI pending.

CI 48923963701 passed full check (192/192) and browser desktop convergence/portable pair reopen+import/Fit, mobile touch rename, simulated Better Sidebar save/reopen/conflict draft preservation. Expand browser gate to actual touch port gesture, connected overlay framing, large map render observations, simulated public menu pair copy/restore/scan, config-only write and unload guard. Add nonpublishing package verification to CI. New checks pending.

CI 48924215624: 192/192 core and package check passed; desktop pair reopen, relation overlay fit and render samples 101/1001/1501 nodes = 49/344/410 ms (single Linux Chromium observation) passed. Mobile CDP drag reached result form but submit/edge assertion timed out; add diagnostic, keep strict assertion. Integrated extended action fixture not reached. No live acceptance claim.


P16–P19 follow-up: CI [48923963701](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48923963701) passed 192/192 plus desktop pointer convergence/CRUD/undo/redo, portable pair export/reopen/import, Fit, simulated touch rename and simulated Better Sidebar CAS save/reopen/conflict draft retention. CI 48924215624 and 48924421542 passed core/package and desktop graph overlay Fit; render observations (101/1001/1501 nodes) 40/283/357 ms on the latter run, not device benchmarks. Extended mobile touch drag opened result form but confirmation did not submit; d1e9623 explicitly activates button/Enter, preserving IME guard. Extended verification and actual DSH/device acceptance remain separate. Bounded scan, safe pair copy and backup restoration are implemented; no atomic destructive lifecycle via public Better Sidebar v0.32.1 API. No stable release.


Final follow-up: f5132f8 adds bounded primary-touch pointer-release activation to the result form; click and Enter remain supported. Generated lib verified by isolated CI [48924849323](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48924849323), generated commit cca1d72704e46684c3ef51e109a290a75b9846df; every non-lib blob matches main except temporary build workflow. Only lib copied; main permissions unchanged. CI 48924834489 conclusion: failure. 2026-12-12T03:23:59.3991932Z       Tests  192 passed (192)
2026-12-12T03:24:29.0809768Z Browser desktop CRUD, undo/redo, pointer convergence, and two-file export passed
2026-12-12T03:24:29.2484306Z Browser portable pair reopen/import and desktop Fit passed
2026-12-12T03:24:29.2820864Z Browser connected graph relation overlay fits viewport
2026-12-12T03:24:29.3294853Z Browser render sample {"nodes":101,"ms":44}
2026-12-12T03:24:29.6764311Z Browser render sample {"nodes":1001,"ms":348}
2026-12-12T03:24:30.0923474Z Browser render sample {"nodes":1501,"ms":415}
2026-12-12T03:24:30.0931614Z Browser desktop native fixture passed
2026-12-12T03:24:43.8555285Z locator.tap: Timeout 12000ms exceeded.
2026-12-12T03:24:43.8569077Z   name: 'TimeoutError'
Actual DSH/physical device acceptance and atomic destructive lifecycle remain pending; no stable release.


Latest: CI 48924834489 reached successful mobile touch result creation with one edge; Undo was blocked by passive storage notice. 4b6a08e fixes notice stacking/pointer interception. Generated lib verified by isolated CI [48925042721](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48925042721), generated commit f43764473488a233750811e15c7221bacc32451a; non-lib source matches except temporary workflow. CI 48925023696 conclusion: success. 2026-12-12T03:25:59.8255385Z       Tests  192 passed (192)
2026-12-12T03:26:30.7908245Z Browser desktop CRUD, undo/redo, pointer convergence, and two-file export passed
2026-12-12T03:26:30.9591846Z Browser portable pair reopen/import and desktop Fit passed
2026-12-12T03:26:31.0096015Z Browser connected graph relation overlay fits viewport
2026-12-12T03:26:31.0648368Z Browser render sample {"nodes":101,"ms":54}
2026-12-12T03:26:31.4500985Z Browser render sample {"nodes":1001,"ms":384}
2026-12-12T03:26:31.9019878Z Browser render sample {"nodes":1501,"ms":453}
2026-12-12T03:26:31.9041720Z Browser desktop native fixture passed
2026-12-12T03:26:33.7336772Z Browser mobile touch port drag, create and undo passed
2026-12-12T03:26:33.7337947Z Browser mobile touch viewport native fixture passed
2026-12-12T03:26:34.1838967Z Browser simulated Better Sidebar pair copy, backup restoration and read-only subtree scan passed
2026-12-12T03:26:36.0508490Z Browser simulated Better Sidebar save, reopen and conflict draft protection passed
No physical-device acceptance or stable release; paired destructive lifecycle remains blocked.

## P20 — user-reported convergence layout

See [P20](P20.md). Baseline c59116e, CI 48925132881 success. Hybrid Tree layout, compatible orthogonal trunk, shared geometry and regression tests authored; exact CI, generated bundle and live acceptance pending. No release.
