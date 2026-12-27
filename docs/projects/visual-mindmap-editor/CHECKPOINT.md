# MM-EDITOR — Resume checkpoint

## Current state
- Date: 2026-12-28
- Branch: main
- Reviewed implementation baseline: 9cccd8b0555e2126b4a08f3208a8ed1a9f8c5e94
- Latest verified implementation: 4b1c1fd (plus DI14: automatic desktop canvas focus on entering Editing mode and panel-wide Editing `Ctrl+S`/`Ctrl+Z`/`Ctrl+Y`/`/` shortcuts)
- Last completed work: Added automatic desktop `<markmap-view>` focus when entering Editing mode via **Chỉnh sửa node**, and added `editingPanelShortcut` in `src/client/editor-shortcuts.ts` + `handlePanelKeyDown` in `src/client/preview.tsx` so `Ctrl+S`/`Cmd+S` works across inline node inputs and toolbar buttons and `Ctrl+Z`/`Ctrl+Y`/`/` work on toolbar buttons without stealing native input undo. Rebuilt `lib/client.js` and updated `tests/editor-shortcuts.test.ts`, docs, and changelog. DI6–DI14 and DI-A01–DI-A18 remain `LIVE_PENDING` on real desktop/mobile DSH.
- Task status: 17/34 DONE, 16/34 LIVE_PENDING, 1/34 BLOCKED (release gate). LIVE_PENDING includes live-only tasks, not completed acceptance.
- Current phase: MM-DIRECT DI1–DI6 source complete / LIVE_PENDING; desktop/mobile acceptance and release review outstanding.
- Next task: retest DI6 and remaining DI-A01–DI-A09 on desktop and real mobile; record evidence. Do not mark mobile accepted.
- Existing state feature: source already on main; CI at baseline run 48200426626 passed. This does not establish CRUD or real-device acceptance.
- Checks: CI 48274293036 passed 102/102 tests (15 files), typecheck/build/browser audit and artifact upload. Live DSH tests not run by assistant.
- Open risks: real renderer hit/overlay alignment under zoom and scroll, pointer capture on desktop/touch, IME/visual viewport, focus after apply/blur, concurrent save and reading-state regression. Drag candidate validation runs once per target zone and may be slower on large maps; live latency unmeasured. Native source write unsupported; unsupported Markdown falls back to raw editor.
- Constraints: no bookmark or multi-select, no extra persisted IDs/JSON, drag only via dedicated handle and supported source moves, Native source read-only/export, explicit content save, no automatic release.

## Resume checklist
1. Fetch main, inspect git log and status. If head differs from baseline, inspect changes and reconcile rather than reverting user work.
2. Read AGENTS.md and PLAN.md, then TASKS and DECISIONS. Read relevant ACCEPTANCE cases.
3. Pick earliest unblocked task; inspect pinned APIs/source, implement only agreed scope and test.
4. Record actual changed files, evidence, failures, exact CI link and next task. Commit with task ID and detailed body, update main normally.
5. If interrupted, leave a coherent checkpoint; never label untested work done.

## Session log

### 2026-12-09 — planning
- Owner approved visual CRUD direction and requested multi-session plan.
- Established scope, Markdown-first architecture, phase gates, task IDs, decision log and acceptance matrix.
- No application source edited. Next session begins at E0.1.

### Template for subsequent sessions
- Date/session label:
- Starting branch/head:
- Task IDs attempted / status:
- Decisions and rationale:
- Files changed / commit links:
- Tests executed (commands, result, CI link); live tests separately:
- Blockers, incomplete work and risks:
- Next exact task, source files to inspect, reproduction or test steps:

### 2026-12-09 — Phase 0 investigation
- Reviewed pinned parser/renderer bundle, host adapters and existing state writer; added [contract evidence](PHASE-0.md), fixture and contract probes.
- Await exact CI result; no phase 1 mutation work yet.

### 2026-12-09 — Phase 0 verified / Phase 1 initial engine
- Verified [CI 48212312244](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48212312244) for 1cc7383: typecheck, 53 tests, build, bundle audit. BOM offset shift=1, CRLF shift=0, engine export Markmap. Native/live checks not executed.
- Added node-source-map.ts, node-editor.ts and node-editor.test.ts. First slice implements revision-bound label source mapping, exact-source patches and rename validation. No UI or file save integration yet. Next: verify CI and add child/sibling, then deletion/notes.

### 2026-12-09 — structural commands
- E1.1–E1.3 verified by CI 48212729388 (60 tests). Added pure addChild/addSibling/deleteSubtree/deletePromote engine and fixture tests; no UI, no write API changes. Verify exact CI before next task.

### 2026-12-09 — direct paragraph notes and final Phase 1 probes
- Verified structural CI 48213190358 (69 tests). Added editableNodeNotes/updateNodeNotes and unified executeNodeCommand. Notes are directly owned contiguous paragraph blocks; list indentation and line endings retained. Opaque/disjoint/ambiguous notes are raw-editor only. Check final CI before Phase 2.

### 2026-12-09 — Phase 1 fixture correction
- Final notes CI 48213504084 failed 1/74 tests: the opaque-note negative fixture selected the first of two identical headings, which actually has only list children and no directly owned notes. Corrected selection to the second duplicate and explicitly asserted the first is note-free. No command safety logic relaxed. Re-run CI before closing Phase 1.

### 2026-12-09 — Phase 1 gate closed
- Implementation: 91f2cc9, ad1dd7c, db8fee3, 11e6a60. Final [CI 48213637024](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48213637024) succeeded: 74/74 total, 21 editor command tests, 9 files; typecheck/build/bundle audit passed. Initial failing fixture is documented and corrected; no safety logic relaxed.
- Phase 0/1: 11/34 DONE. No UI, history or new host write integration yet. Phase 2 starts with E2.1. Native/live tests remain pending. Generated client in Git not rebuilt; CI built transient artifact only. No release or version change.

### Phase 2 initial history
- Added edit-history.ts and tests; 80 entries / 12 MiB history budget (UTF-16 estimate), 700ms raw coalescing, monotonic revision, selection/fold snapshots and command ID correspondence. CI pending.

### Phase 2 shared draft integration
- E2.1 CI 48215031197 passed. MindmapPanel shares history, revision, source and selection/fold snapshots; metadata rebase, synchronous dirty guard, explicit save and recovery export, raw edit history, camera/fold restore. Visual UI not wired yet. CI pending.

### Phase 3/4 direct editing UI
- Shared draft integration CI 48215185235 passed; real lifecycle not run. Added editor mode, public renderer hit tests, selection outline, accessible node picker, contextual bottom panel, text/notes forms and delete confirmation, scoped shortcut mapping, explicit save/export. Mobile 44px controls and safe-area panel. CI pending.

### P0 UI verified / P1 engine
- CI 48215519056 passed 81 tests after fixing an initial node-picker syntax error (48215446270). Native/desktop/mobile live tests remain pending; user asked to continue all feasible source implementation, so isolate P1 engine and test it independently. Added advanced-node-editor.ts for safe move, relevel, duplicate and staged cut/copy/paste; CI pending.

### P1 integration
- CI 48215892817 found one exact-source heading promotion roundtrip mismatch (extra newline). Preserve existing gap and append only missing separators. Wired structural controls, internal clipboard and canvas shortcuts. CI pending.

### Phase 6 stabilization
- P1 integrated CI 48216046416 passed 88 tests. Added explicit content/state save preparation with manual YAML precedence; pause auto state writes while Editing mode to protect unconfirmed form input. Harden tap cancellation, selection visibility, form discard guard and add 100/1000-node engine benchmark. CI pending.

### Phase 6 source stabilization and handoff
- Latest implementation commit 6d3d605, [CI 48216442365](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48216442365): 93/93 tests, 14 files; typecheck, build, bundle audit success. Benchmark Linux / Node v24.22.3: 101 nodes parse 64.58ms, 5 renames 70.82ms, 5 undo 0.64ms; 1001 nodes parse 108.73ms, 5 renames 397.05ms, 5 undo 0.27ms. One CI observation, not UI performance. Updated user guide, README EN/VI, CHANGELOG, development and acceptance docs. Final check workflow retains generated lib artifact, no publication.
- P0/P1 implemented in source; 17 DONE / 16 LIVE_PENDING / 1 BLOCKED release. No version bump, no release, no source write API added. Real DSH acceptance is mandatory; do not mark it passed from CI.

### Direct Interaction redesign
- Owner tried P0/P1 and requested fewer steps and direct canvas editing. Added anchored inline form, provisional creation, selected-node toolbar, compact global controls, scoped Tab/arrow navigation and visual viewport geometry. Await CI; dedicated drag/drop follows.

- DI1–DI3 CI 48269359970 passed 96/96. Added dedicated drag handle and target marker with atomic validated move, before/child/after zones, cancellation and stale guard. Await DI4 CI.

- DI4 first CI 48269819409 failed typecheck (optional hit node ID); corrected guard. Refined viewport clipping, sibling position and floating toolbar behavior. Recheck pending.

### Direct Interaction handoff
- 9621e57: inline/floating/keyboard; CI 48269359970, 96/96. 80f4e64: drag implementation; first CI 48269819409 failed optional hit node ID type. 6ae4ff6: guard and overlay refinement; CI 48270071739 passed 99/99 (15 files), full build/audit. Update README EN/VI, CHANGELOG, user guide, development and DI acceptance. DI1–DI5 LIVE_PENDING, not DONE. No generated lib committed or release; CI artifact and source rebuild available.

- Owner feedback: Direct Interaction visible on desktop; inline text field too small. Mobile not tried. DI6 enlarges field without changing commands/source semantics. CI pending.

- DI6 verified: 3c33cc8, [CI 48274293036](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48274293036), 102/102. Three new sizing tests (tiny zoomed node, long Unicode label, reduced mobile viewport); bundle artifact retained. No release.

## 2026-12-11 — Layout regression

- Owner reports Two-sided fails while Org chart works. Source inspection confirmed the layout values and a missing Fit after explicit layout switch; upstream Markmap v1.1.1 setOptions redraws synchronously and Fit uses new final bounds. Clear stale camera atomically, Fit after initial fold restoration, preserve existing node fold state. Add geometry and Markdown persistence regressions. CI and live DSH verification pending; no release or generated bundle commit. This is a viewer fix, not completion of pending MM-EDITOR live cases.

## 2026-12-11 — Connected Mindmap
Owner approved scoped relation IDs/metadata in Markdown. See [Connected Mindmap plan](../connected-mindmap/PLAN.md). Relation commands share existing edit history; no change to pending MM-EDITOR live acceptance or native write permissions.

## 2026-12-11 — autonomous UX and keyboard movement

- Started on `main` at 8d0cbe1 with one modified generated bundle. Rebuilt and committed bundle as ee73d7b; then implemented keyboard branch movement in e5b0a29 ([DI7]). Local main contains GitHub API-confirmed upstream main 5d816e0. `git fetch origin` failed with `SEC_E_NO_CREDENTIALS`; current remote ref could not be refreshed through Git transport, and no merge was needed for the confirmed SHA.
- UX review found the drag handle's `onClick` was empty: keyboard activation did nothing. Added destination and before/child/after controls; reuse `moveBranchTo`, relation remap and one-step history commit. Pointer drag/pan remains unchanged. Updated README EN/VI, user guide, changelog and acceptance; generated client rebuilt.
- `pnpm run check`: PASS — typecheck, 137/137 tests, build, client bundle audit. Windows Node v24.22.3 performance smoke: 101 nodes parse 44.21ms / five edits 110.83ms; 1001 nodes 78.33ms / 255.46ms. Environment-specific smoke only, not UI latency.
- Logs: repo has no `logs/` directory or root `*.log`. Storage checkpoint retains prior `Không thể lưu cấu hình: File đã thay đổi..` report; P13 source/tests already address timestamp-only false conflicts, and `versioned-save.test.ts` passed. No current DSH plugin runtime logs or current-HEAD GitHub Actions logs were accessible.
- Live UI verification unavailable: Windows CUA helper failed on `System.Runtime, Version=8.0.0.0` assembly mismatch. DI-A10 keyboard/screen-reader acceptance and mobile DI-A07/A09 remain LIVE_PENDING; no release claim.
- Next: verify DI-A10 and mobile/device flows in live DSH; inspect current CI logs after authenticated Git fetch is available.

## 2026-12-11 — DI8 searchable move destinations

- User asked to discover and implement a worthwhile feature/improvement. Review found the keyboard move picker had long option lists and duplicate labels showed no path context. DI8 adds case-insensitive search by label/ancestor path and numbered sibling labels when paths collide; keeps existing validated `moveBranchTo`, relation remap and one-step undo. Implementation commit: `1efcebc`.
- Re-review caught potential quadratic duplicate-label counting. Precompute labels/ordinals across sibling groups in O(nodes + edges); add regression for 250 identical siblings and repeated full paths.
- `pnpm run check`: PASS — 142/142 tests across 23 files, typecheck, build and client bundle audit. Windows Node v24.22.3 engine smoke: 101 nodes parse 34.4ms / five edits 86.08ms; 1001 nodes parse 95.43ms / five edits 225.09ms. Not live UI latency.
- Repo logs: no `logs/` directory or root `*.log`; no current DSH runtime logs/CI run logs available. GitHub API confirmed upstream `main` at 5d816e0, already ancestor of local main; Git transport fetch previously failed for missing credentials.
- CUA capabilities are available, but browser integration is false and selecting Edge timed out; no live UI/screen-reader/mobile verification. DI-A11 remains LIVE_PENDING.
- Next: test searchable picker on large maps with duplicate labels in live DSH, including mobile focus/keyboard and screen reader; refresh CI/live evidence before release.

## 2026-12-12 — DI9 accent-insensitive move search

- Started clean on `main` at `7219fb5`, 24 commits ahead of `origin/main`. GitHub API confirms upstream `main` at `5d816e0` (already an ancestor); `git fetch origin` failed with `SEC_E_NO_CREDENTIALS`, so no pull was claimed. Upstream CI [48737259718](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48737259718) passed `pnpm run check` and retained its generated client.
- Source review found move destination matching lowercased NFKC text only, so an unaccented query could not find Vietnamese labels. DI9 normalizes search keys with NFKD, strips combining marks and maps `đ/Đ` to `d`; visible breadcrumbs and Markdown are unchanged. Added composed/decomposed Vietnamese regression coverage and documented DI-A12.
- Local `pnpm run check` was attempted but Vitest's default forks could not spawn (`spawn EPERM`) under the session sandbox. Re-ran each exact check stage safely: `pnpm run typecheck`; `pnpm exec vitest run --pool=threads --maxWorkers=1` (143/143 across 23 files); `pnpm run build` (success, browser bundle audit passed). `lib/client.js` regenerated and is tracked. Large-map smoke (Windows Node v24.22.3): 101 nodes parse 17.21ms / five edits 47.96ms; 1001 nodes parse 44.22ms / five edits 213.76ms; not UI latency.
- Logs: no tracked `*.log` or `logs/` directory; upstream workflow status/steps available from GitHub API, but raw logs were not read. Live UI was not tested: CUA enumerated Edge windows, but browser integration is false and the selected window facade lacks the advertised tree/screenshot operations. Native/integrated/mobile/screen-reader acceptance remains LIVE_PENDING.
- Next: live-test DI-A11/DI-A12 (search behavior, large maps, keyboard and screen reader) and remaining desktop/mobile/native acceptance; do not release without the separate gate.

## 2026-12-14 — P21 migration preview clarity

- Synced local `main` with upstream `f6aff81` using a normal merge after the default Git transport lacked credentials; no preexisting working-tree changes were present.
- Reviewed the batch migration preview and found skipped-file details are capped at five, with no notice that more examples were hidden. Added an explicit omitted count and narrower-subfolder guidance without changing candidate selection, backup, writes, or stop-on-error behavior. Updated tests, both READMEs, changelog and storage checkpoint.
- Local typecheck, 203/203 threaded tests across 29 files, build and bundle audit pass. `pnpm run check` itself remains blocked by sandbox `spawn EPERM` for Vitest forks; see storage checkpoint for exact fallback commands.
- Live DSH/browser/device/screen-reader checks remain unavailable in this session. This P21 UI change does not close DI-A11/A12 or any prior MM-EDITOR live acceptance.
- P21 preview clarity implementation committed as `7605a9b` (`fix(P21): clarify skipped migration preview`); handoff evidence is `90e7588`. `origin/main` was refreshed to `f6aff81`, which is an ancestor of local `main`; push was attempted but Git could not read a GitHub username, so no push occurred. Local branch remains ahead (including prior local merges). Next: configure GitHub credentials and push normally, then resume DI-A11/A12 only with live DSH/browser accessibility available.

## 2026-12-16 — scheduled UX review

- Started clean on `main` at `faf4498`; GitHub API confirms upstream `main` at `f6aff81`, already an ancestor. Git fetch failed with `SEC_E_NO_CREDENTIALS`; no pull was claimed.
- Open issues #4–#10 were reviewed. The requested theme, color scheme/palette, spacing, initial fold level, warnings and Fit/zoom controls are already represented in source and unit coverage; no incremental code change met the benefit/evidence bar. This does not satisfy their remaining live acceptance criteria.
- `pnpm run check` hit Vitest fork `spawn EPERM`. Separate checks passed: typecheck, 203/203 threaded tests across 29 files, build and client bundle audit. Generated client was unchanged. GitHub Actions endpoint timed out; raw CI logs were not read.
- CUA enumerated Edge windows, but they were unrelated to Mindmap; browser integration is unavailable. Native/integrated UI, mobile and screen-reader acceptance remain pending. No repository root `*.log` files found. No release decision.

## 2026-12-17 — scheduled UX and source review

- Started clean on `main` at `5d6379c`; branch was 12 commits ahead of `origin/main`. GitHub API confirms upstream `main` remains `f6aff81`, already an ancestor. `git fetch origin main` failed with Schannel `SEC_E_NO_CREDENTIALS`; no pull was claimed.
- Re-reviewed open issues #4–#10 and corresponding `viewer-options.ts`, `preview.tsx`, and `tests/viewer-options.test.ts`. Theme/scheme/palette/spacing/opening-level/warning/viewport presets and their guardrails are implemented and covered; no remaining source-level candidate met the value/evidence/risk bar. Highest follow-up value remains live acceptance of those settings, native Files first, then integrated/mobile and screen-reader coverage; those require a Mindmap runtime/document/device.
- GitHub API reports latest upstream run [48929777189](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48929777189) on `f6aff81` succeeded; job steps include frozen install, `pnpm run check`, package audit, generated-client retention, and simulated public-host browser smoke. This is CI evidence, not live DSH acceptance; raw CI logs were not fetched.
- Local `pnpm run check` failed at Vitest fork worker startup (`spawn EPERM`). Fallbacks passed: `pnpm run typecheck`; `pnpm exec vitest run --pool=threads --maxWorkers=1` (203/203 across 29 files); `pnpm run build` and client bundle audit. Build regenerated `lib/client.js` byte-identically (no generated diff).
- Live UI attempt was blocked: CUA returned “Only Bots on the team can use the computer.” No Mindmap UI, native/integrated UI, mobile device, or screen reader was exercised. No repository root logs were present; P21 runtime/log limitations remain unchanged.
- No implementation met the acceptance threshold; do not add a speculative feature or refresh the bundle without a source change. Keep all existing live-pending gates open. Next: restore Git credentials and live Mindmap access; retry host/device acceptance and only then select further changes from observed behavior.

## 2026-12-18 — scheduled UX and source review

- Started with a clean `main` at `c5f1a5f`; GitHub API confirms upstream `main` is still `f6aff81b49e263856282d027f3c776907f9dc4c4`, an ancestor of local `main`. `git fetch origin main` again failed with Schannel `SEC_E_NO_CREDENTIALS`; local history already includes the confirmed upstream head, so no merge was needed and no successful fetch/pull is claimed. Local `main` is 13 commits ahead of `origin/main`.
- Re-read the MM-EDITOR plan, checkpoint, task/acceptance matrix and decisions; also reviewed the storage and connected-map plans/checkpoints, P20/P21 notes, open issues #4–#10, `viewer-options.ts`, `preview.tsx`, `batch-migration.ts`, and its tests. Ranked candidates: further viewer-options polish (already implemented/tested; requires live validation), P20 convergence refinements (no new defect evidence; live test pending), and P21 migration-preview improvements (skip-summary truncation already clarified). None justified a speculative source change without host/user evidence.
- `pnpm run check` failed only at Vitest's default fork-worker startup (`spawn EPERM`). Separate checks passed: `pnpm run typecheck`; `pnpm exec vitest run --pool=threads --maxWorkers=1` (203/203 across 29 files); `pnpm run build`, including the client bundle audit. Generated `lib/client.js` is unchanged after build.
- GitHub API confirms latest upstream workflow [48929777189](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48929777189) on `f6aff81` succeeded; accessible job steps show frozen install, `pnpm run check`, package audit, generated-client retention and simulated public-host browser smoke. This is not live DSH/device acceptance; raw archive logs were not fetched. No tracked log files or repository log directory were found.
- Computer Use was attempted and refused with “Only Bots on the team can use the computer.” Consequently no native Files-first, integrated DSH, mobile, keyboard/screen-reader, or plugin-specific live workflow was exercised. Preserve all `LIVE_PENDING` acceptance statuses and do not release. No code or bundle was changed; checkpoint-only evidence is the only warranted scope today.
- Review evidence committed as `af27c3c` (`docs(P21): record scheduled UX review`). Normal `git push origin main` failed with Schannel `SEC_E_NO_CREDENTIALS`; local `main` is now 14 commits ahead of confirmed `origin/main` `f6aff81`. No force push or history rewrite was attempted. Retry only after GitHub credentials are available and upstream ancestry is rechecked.

## 2026-12-19 — scheduled UX and source review

- Started clean on `main` at `b920af5`; local `main` is 15 commits ahead of `origin/main`. GitHub API confirms upstream `main` is still `f6aff81b49e263856282d027f3c776907f9dc4c4`, an ancestor of local `main`. `git fetch origin main` failed with Schannel `SEC_E_NO_CREDENTIALS`; no fetch/pull is claimed and no merge was necessary.
- Re-read this plan, task/acceptance matrix and decisions, plus the storage plan/checkpoint. Reviewed the seven open UX issues (#4–#10) and current batch migration planner/tests. Ranked (1) live native/integrated/mobile/accessibility acceptance highest but unavailable, (2) P20/P21 host acceptance and failure UX without new evidence, and (3) issue requests and P21 skip-summary clarity already implemented/tested. No code change met the user-value/evidence/safety bar; task statuses remain unchanged.
- `pnpm run check` failed when Vitest fork workers could not spawn (`spawn EPERM`). Separate fallbacks passed: `pnpm run typecheck`; threaded Vitest `pnpm exec vitest run --pool=threads --maxWorkers=1` (203/203 tests across 29 files); `pnpm run build` including client bundle audit. Build left tracked `lib/client.js` byte-identical. Engine smoke only (Windows Node v24.22.3): 101 nodes parse 19.55ms / five edits 48.69ms; 1001 nodes parse 57.06ms / five edits 266.82ms; not UI latency.
- GitHub API reports latest upstream workflow [48929777189](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48929777189) on `f6aff81` succeeded; job steps include frozen install, full check, package audit, generated client retention and simulated public-host browser smoke. Raw logs were not fetched. No root `*.log` or repository `logs/` were found. Hindsight lookup was unavailable (`ECONNREFUSED`); CUA refused access (“Only Bots on the team can use the computer”), so native Files, integrated UI, mobile, keyboard/screen-reader and actual plugin flows were not tested.
- No release or acceptance status changed. Retry a normal push only after credentials become available and rechecking ancestry; do not force-push. Next: obtain live Mindmap and device access to close DI-A11/A12 and remaining host acceptance; investigate any concrete user-facing issue found there.

## 2026-12-20 — scheduled UX and source review

- Started on clean `main` at `c446a39`; fetched `origin/main` successfully with OpenSSL and confirmed it is `f6aff81b49e263856282d027f3c776907f9dc4c4`, an ancestor of local `main`. Local branch is 16 commits ahead; no rebase, reset, or merge was needed.
- Re-read MM-EDITOR plan/checkpoint/tasks/acceptance/decisions and P08–P13 storage plan/checkpoint. Reviewed the open repository requests #4–#10 and current P21 migration planner, confirmation summary and unit tests. Requests #4–#10 and P21 preview clarity are already implemented; no new behavior defect or user evidence justified a source change. No code or generated artifact changed.
- `pnpm run check` failed at Vitest's default fork startup (`spawn EPERM`). Fallbacks passed: `pnpm run typecheck`; `pnpm exec vitest run --pool=threads --maxWorkers=1` (203/203 tests across 29 files); `pnpm run build` including DSH client bundle audit. Build completed without a tracked bundle change. Windows/Node v24.22.3 engine smoke: 101 nodes parse 17.18ms / five edits 35.75ms; 1001 nodes parse 50.31ms / five edits 229.43ms; these are engine timings, not UI latency.
- No repository `*.log` files or `logs/` directory found. Browser inventory showed the DSH Edge window, but its selected window facade does not expose accessibility-tree operations; no Mindmap document interaction, native Files, integrated host, mobile, keyboard/screen-reader or device acceptance was observed. Keep all live acceptance pending and do not release. Hindsight and OpenViking were unavailable (`ECONNREFUSED` / disconnected).
- No source change was warranted. Evidence was committed as `c48f5b9` (`docs(DI-A11): record scheduled UX review`). A normal `git push origin main` was attempted after confirming `origin/main` is an ancestor, but Schannel failed with `SEC_E_NO_CREDENTIALS`; nothing was pushed, and no force-push or alternate credential route was used. Next: restore Git credentials, recheck ancestry, then push normally; obtain live Mindmap/device access for DI-A11/A12 and remaining host acceptance, and pursue user-evidenced defects only.

## 2026-12-21 — viewport persistence redraw regression

- User reports that merely moving/panning the Mindmap, then performing other actions, repeatedly reloads/redraws the map and is disruptive. Live reproduction was not performed: the visible Edge window was on a different page, and no Mindmap document was open for safe testing.
- Source trace: Markmap `zoom` events call `rememberCamera`, which queues a `reading.viewport` state patch. After persistence, `MindmapPanel` updates its draft string; the draft-dependent render effect called `mm.setOptions()` unconditionally. The pinned Markmap 1.1.1 implementation confirms `setOptions()` invokes a full `render()`. This is the code-backed explanation for a redraw after viewport-only saves; host-level full page reload remains unverified.
- Fix: classify reading-only persistence and skip `setOptions()` for that exact saved-draft transition. Content edits and appearance changes continue through the existing redraw path. Added focused regression coverage and a changelog entry; `lib/client.js` regenerated and bundle-audited.
- Added acceptance case DI-A13 for the live sequence; automated code checks do not close its live status.
- Verification: `pnpm exec vitest run tests/editor-persistence.test.ts --pool=threads --maxWorkers=1` passed 4/4; full threaded suite passed 204/204 across 29 files; `pnpm run typecheck` and `pnpm run build` passed, including the DSH client bundle audit. Required `pnpm run check` was attempted but Vitest fork workers failed to start with sandbox `spawn EPERM`; all constituent steps passed via the thread-pool fallback.
- No repo runtime logs were available. Native/Better Sidebar live reload behavior, mobile, screen reader and host/device tests remain unverified. Local `main` began clean at `f9913e3`, 18 commits ahead of the remote-tracking ref; GitHub API re-confirmed upstream `main` `f6aff81` as an ancestor after commit `d858769`. A normal `git push origin main` failed with Schannel `SEC_E_NO_CREDENTIALS`; no force push, credential workaround, pull, or live acceptance is claimed. Retry after credentials are available and rechecking upstream.

## 2026-12-22 — DI10 searchable node picker and inline Editing export fix

- Started on `main` at `7a8ec83` (20 commits ahead of `origin/main` `f6aff81`). `git fetch origin main` succeeded and confirmed `f6aff81` is already an ancestor of local `main`; no merge or rebase needed. Working tree had partial uncommitted changes in `src/client/editor-persistence.ts`, `src/client/move-targets.ts`, and `src/client/node-editor-ui.tsx` (failing `tsc --noEmit` due to a misplaced `dispatchEditorExport` import and unused `findPickerTargets`).
- UX and source review identified two concrete issues: (1) in `src/client/preview.tsx`, `NodeEditorUI`'s `onExport` callback returned `exportMarkdown` without invoking it when `sidecarMode` is false, making `Xuất MD` / `Ctrl+S` a silent no-op in Editing mode for inline `.mindmap.md` and Studio files; (2) the Editing-mode node picker (`☷`) only rendered a flat `<select>` without search or ancestor breadcrumbs for large maps or duplicate labels.
- Completed `dispatchEditorExport` wiring in `src/client/preview.tsx` and finished the searchable picker in `src/client/node-editor-ui.tsx` and `src/client/move-targets.ts` (formatting `(chỉ đọc)` before filtering so queries like `chi doc` match read-only nodes, auto-focusing search input, live match count status, single-match Enter jump, Escape focus restore, and compact 44px / 16px responsive CSS). Added unit tests in `tests/editor-persistence.test.ts` and `tests/move-targets.test.ts`, and updated `README.md`, `README.vi.md`, `CHANGELOG.md`, `docs/visual-editor.md`, `DIRECT-INTERACTION.md`, `ACCEPTANCE.md`, and `TASKS.md`.
- Verification: `pnpm run check` passed (`tsc --noEmit`, 206/206 Vitest tests across 29 files, `tsdown` build, and `scripts/check-client-bundle.mjs` bundle audit). `lib/client.js` and `lib/index.js` updated; `dsh-profile-web` already links directly to this repo (`dsh-mindmap@link:E:/Coding/top1/dsh/dsh-mindmap`).
- Limitations / blockers: Computer Use (`cua`) and Playwright JS package are unavailable in this runtime, so live DSH UI, native Files, Better Sidebar, mobile touch/keyboard, screen reader, and `scripts/browser-smoke.mjs` were not executed locally. DI-A01–DI-A14 and P21 live acceptance remain `LIVE_PENDING`.

## 2026-12-23 — DI11 keyboard-navigable picker & move target listboxes

- Started clean on `main` at `151323a` (1 commit ahead of `origin/main`). `git fetch origin` succeeded (`EXIT:0`) with no behind commits or conflicts; baseline `pnpm run check` passed 208/208 tests across 30 files.
- UX/source audit found that both the Editing-mode node picker (`☷`) and the move destination picker (`⠿`) hid matching options inside native `<select>` elements and ignored `ArrowUp`/`ArrowDown`/`Enter` when multiple matches existed; also `Ctrl+C`/`Ctrl+X` had no visible/screen-reader confirmation.
- Implemented DI11: replaced both `<select>` lists with visible, scrollable `role="listbox"` option lists (`stepTargetIndex` / `limitTargets` capped at 150 DOM items with remaining-count hint), `role="combobox"` + `aria-activedescendant` + `ArrowUp`/`ArrowDown`/`Enter` navigation, `/` canvas shortcut (`pickNode`) in `editor-shortcuts.ts`, 44px compact touch targets in `preview.tsx`, and copy/cut status feedback.
- Verification: `pnpm run check` passed (`tsc --noEmit`, 209/209 Vitest tests across 30 files, `tsdown` build, and `scripts/check-client-bundle.mjs` bundle audit); `lib/client.js` (859.29 kB) rebuilt and verified.
- Limitations / blockers: Computer Use (`cua`) is unavailable in this session, so live DSH desktop/mobile/screen-reader acceptance (`DI-A01`–`DI-A15`, `P21`) remains `LIVE_PENDING`.

## 2026-12-24 — DI12 Reading-mode node search & multi-word filtering

- Started clean on `main` at `9915096` (0 ahead / 0 behind `origin/main` after `git fetch origin`). Baseline `pnpm run check` passed 209/209 tests across 30 files.
- UX/source audit found: (1) Reading mode (`!editing`, the default view) had no way to search/jump to nodes on large or collapsed mindmaps without entering Editing mode; (2) `searchNodeTargets` in `move-targets.ts` matched a single contiguous substring, so space-separated queries like `beta shared` failed to match `Root › Beta › Shared`; (3) `act('escape')` in `NodeEditorUI` did not close `picker` or `moveMode` when Escape was pressed with canvas focus.
- Implemented DI12: extracted shared `NodePickerMenu` in `node-editor-ui.tsx`, wired a **Tìm node** button in Reading mode (desktop toolbar and compact/mobile menu in `preview.tsx`) using lazy `buildNodeSourceMap` and `mm.focusNode(id, { animate: true })` (unfolding collapsed ancestors without mutating Markdown), updated `searchNodeTargets` for multi-word token matching (case- and Vietnamese-accent-insensitive), and fixed `act('escape')` to close `picker`/`moveMode` before deselecting.
- Verification: `pnpm run check` passed (`tsc --noEmit`, 209/209 Vitest tests across 30 files including new multi-word assertions in `tests/move-targets.test.ts`, `tsdown` build, and `scripts/check-client-bundle.mjs` bundle audit); `lib/client.js` (860.84 kB) rebuilt and verified.
- Limitations / blockers: Computer Use (`cua`) is unavailable in this session, so live DSH desktop/mobile/screen-reader acceptance (`DI-A01`–`DI-A16`, `P21`) remains `LIVE_PENDING`.

## 2026-12-25 — CI browser-smoke fix & Reading-mode picker focus restoration

- Started clean on `main` at `51a30cf` (0 ahead / 0 behind `origin/main` after `git fetch origin`). Baseline `pnpm run check` passed 209/209 tests across 30 files.
- CI inspection via `gh run list` / `gh run view --log-failed` found that runs `51193110255` (DI11) and `51459427115` (DI12) both timed out at `scripts/browser-smoke.mjs:160` (`testIntegrated`), because `151323a` (`sidebarToolbarState`) intentionally suppresses `saveState: 'saved'` in Reading (`preview`) mode to prevent Better Sidebar tab reloads, while `browser-smoke.mjs` still waited for `saveState === 'saved'`.
- Fixed `scripts/browser-smoke.mjs:160` to wait for the `dirty: true` -> `dirty: false` autosave cycle and assert `saveState: 'saved'` is not emitted in preview mode; added a desktop Reading-mode **Tìm node** (`DI12`) smoke check (`Escape` focus restoration + multi-word `root beta` jump without mutating Markdown); and updated `src/client/preview.tsx` so closing the Reading-mode picker restores focus to `[data-dsh-mm-picker-trigger="true"]`.
- Verification: `pnpm run check` passed (`tsc --noEmit`, 209/209 Vitest tests across 30 files, `tsdown` build, and `scripts/check-client-bundle.mjs` bundle audit); `lib/client.js` (860.91 kB) rebuilt and verified.
- Limitations / blockers: `scripts/browser-smoke.mjs` requires `MINDMAP_BROWSER_DEPS` (Playwright + React UMD, installed in CI) and was not executed locally; Computer Use (`cua`) is unavailable in this session, so live DSH desktop/mobile/screen-reader acceptance (`DI-A01`–`DI-A16`, `P21`) remains `LIVE_PENDING`.

## 2026-12-26 — CI browser-smoke assertion fix & Reading-mode `/` shortcut

- Started clean on `main` at `7842d2a` (in sync with `origin/main` after `git fetch origin`). Baseline `pnpm run check` passed 209/209 tests across 30 files.
- CI inspection via `gh run view 51682928217 --log-failed` found that `scripts/browser-smoke.mjs:231` failed because `PortableMindmapPanel` hydrates plain Markdown with `---\nmarkmap: true\n---\n`, so `markmap-view.markdown` includes frontmatter rather than matching raw `source`.
- Fixed `scripts/browser-smoke.mjs` to capture `beforeMarkdown` before opening Reading-mode **Tìm node** and assert `afterMarkdown === beforeMarkdown` and `afterMarkdown.endsWith(source)`.
- UX audit of Reading mode found `/` did not open **Tìm node** (unlike Editing mode) and `jumpToReadingNode` left focus on `document.body` after closing `NodePickerMenu`. Added `readingShortcut` in `src/client/editor-shortcuts.ts`, wired `/` and post-jump focus restoration in `src/client/preview.tsx`, added `readingShortcut` unit tests in `tests/editor-shortcuts.test.ts`, and updated `browser-smoke.mjs`, `README.md`, `README.vi.md`, and `CHANGELOG.md`.
- Verification and limitations: see final session checks below (`pnpm run check` + `lib/client.js` rebuild). `scripts/browser-smoke.mjs` requires `MINDMAP_BROWSER_DEPS` (CI Playwright + React UMD) and was not run locally; `cua` is unavailable in this session, so live DSH desktop/mobile/screen-reader acceptance remains `LIVE_PENDING`.

## 2026-12-27 — DI13 keyboard branch fold/unfold, Reading/Markdown `Ctrl+S` & compact focus

- Started clean on `main` at `06f94e2` (in sync with `origin/main` after `git fetch origin`). Latest CI run `51861348912` passed. Baseline `pnpm run check` passed 210/210 tests across 30 files.
- UX/source audit found: (1) Editing mode supported keyboard node navigation and structural edits, but had no keyboard shortcut to collapse/expand (`fold`/`unfold`) the selected branch; (2) `Ctrl+S`/`Cmd+S` in Reading mode and the raw Markdown editor (`view === 'markdown'`) fell through to the browser's Save Page dialog; (3) `focusReadingPickerTrigger()` on compact/mobile viewports targeted the hidden desktop toolbar button instead of `mobileMenuButtonRef`.
- Implemented DI13: added `'toggleFold'` (`Space` when a node is selected) in `src/client/editor-shortcuts.ts` and `mm.setFoldedIds(..., { animate: true })` handling in `src/client/preview.tsx`; added `'save'` (`Ctrl+S`/`Cmd+S`) to `readingShortcut` and `handlePanelKeyDown` for Reading and Markdown views; updated `focusReadingPickerTrigger()` for compact viewports; expanded `tests/editor-shortcuts.test.ts`; updated `README.md`, `README.vi.md`, `CHANGELOG.md`, `DIRECT-INTERACTION.md`, `ACCEPTANCE.md`, and `TASKS.md`.
- Verification: `pnpm run check` passed (`tsc --noEmit`, 210/210 Vitest tests across 30 files, `tsdown` build, and `scripts/check-client-bundle.mjs` bundle audit); `lib/client.js` rebuilt.
- Limitations / blockers: Computer Use (`cua`) is unavailable in this session and `scripts/browser-smoke.mjs` requires `MINDMAP_BROWSER_DEPS` (CI), so live DSH desktop/mobile/screen-reader acceptance (`DI-A01`–`DI-A17`, `P21`) remains `LIVE_PENDING`.

## 2026-12-28 — DI14 Editing-mode canvas focus & panel shortcuts

- Started clean on `main` at `4b1c1fd` (in sync with `origin/main` after `git fetch origin`). Baseline `pnpm run check` passed 210/210 tests across 30 files.
- UX/source audit found: (1) clicking **Chỉnh sửa node** (`toggleEditor`) on desktop left focus on the toolbar button instead of `<markmap-view>`, so canvas shortcuts (`Arrow*`, `Tab`, `Enter`, `F2`, `Space`, `/`, `Ctrl+Z`, `Ctrl+S`) did not work until clicking the canvas; (2) `handlePanelKeyDown` returned early when `editing` was true, so `Ctrl+S`/`Cmd+S` inside an inline node `<textarea>` or on toolbar buttons triggered the browser's Save Page dialog, and `Ctrl+Z`/`Ctrl+Y`/`/` on toolbar buttons did nothing.
- Implemented DI14: updated `toggleEditor` in `src/client/preview.tsx` to focus `mapRef.current` on desktop when entering Editing mode; added `editingPanelShortcut` in `src/client/editor-shortcuts.ts` and wired it into `handlePanelKeyDown` (`save` across inputs and toolbar controls; `undo`/`redo`/`pickNode` on non-input controls); added unit tests in `tests/editor-shortcuts.test.ts`; updated `README.md`, `README.vi.md`, `CHANGELOG.md`, `DIRECT-INTERACTION.md`, `ACCEPTANCE.md`, and `TASKS.md`.
- Verification: `pnpm run check` passed (`tsc --noEmit`, 211/211 Vitest tests across 30 files, `tsdown` build, and `scripts/check-client-bundle.mjs` bundle audit); `lib/client.js` rebuilt.
- Limitations / blockers: Computer Use (`cua`) is unavailable in this session and `scripts/browser-smoke.mjs` requires `MINDMAP_BROWSER_DEPS` (CI), so live DSH desktop/mobile/screen-reader acceptance (`DI-A01`–`DI-A18`, `P21`) remains `LIVE_PENDING`.
