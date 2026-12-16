# Storage checkpoint — P08–P13

Baseline: 6a026ea7fffddf9fb7ce776e900b5e6958de7776.

- P08–P10: versioned JSON companion, automatic relation UUIDs, Markdown projection/hydration, legacy migration codec and staged transaction records implemented. CI 48735441562 passed.
- P10–P12: Better Sidebar v0.32.1 public fs.createFile/read/CAS write integration, backup-confirmed migration, Native/Studio user-selected companion import and portable pair export implemented. CI 48735895360 passed.
- P11: explicit create/copy actions implemented. Atomic paired rename/move/delete and automatic lifecycle interception are blocked by the public host contract; no unsafe private hooks. Operate on both files manually.
- P13: transaction, conflict, recovery and migration regression tests passed. Raw invalid YAML buffer safeguard and matching export names implemented. CI 48736367201 passed: 132/132 tests, 21 files, typecheck, build and bundle audit.
- Remaining: live desktop/mobile acceptance, real host failure/reopen checks, native companion import/export, Better Sidebar menu action verification, and lifecycle API support. No release bump.
- Latest verified source: 577bf4ed07743f89eed302a9b0ea776f6a18fd14. CI: https://github.com/sonhoang23/dsh-mindmap/actions/runs/48736367201

Do not claim live acceptance or automatic paired rename/move/delete. Keep the existing inline format readable and migrate only on explicit confirmation. A changed/ambiguous Markdown structure must suspend relations rather than infer incorrect endpoints.

## Save conflict regression
Owner reports `Không thể lưu cấu hình: File đã thay đổi..` after moving map. Exact string is legacy timestamp preflight, not proof of external content change. Introduce per-open legacy baseline and full-content verification for timestamp-only changes, bounded safe CAS retry, sidecar equivalent; CI/live verification pending.

P15 extends dirty/edit reporting to Better Sidebar, protects pending state, compares active pair on host reload/own-save echoes, explicit UUID recovery and pair convergence save/reopen. Existing storage contract (Markdown + one JSON, legacy explicit migration, Native read-only export) unchanged. No actual host acceptance claimed.

P16: pair creation creates both files; source snapshots checked before copy; scoped pair/orphan inspection; confirmed zero-byte JSON repair; post-config-write MD race guard and beforeunload protection. Core tests passed CI 48921004955 and 48921296736. Atomic paired move/rename/delete remains blocked by public host APIs; no automatic third file or guessed relationship recovery. Actual host lifecycle acceptance remains pending.


P16–P19 follow-up: CI [48923963701](https://github.com/sonhoang23/dsh-mindmap/actions/runs/48923963701) passed 192/192 plus desktop pointer convergence/CRUD/undo/redo, portable pair export/reopen/import, Fit, simulated touch rename and simulated Better Sidebar CAS save/reopen/conflict draft retention. CI 48924215624 and 48924421542 passed core/package and desktop graph overlay Fit; render observations (101/1001/1501 nodes) 40/283/357 ms on the latter run, not device benchmarks. Extended mobile touch drag opened result form but confirmation did not submit; d1e9623 explicitly activates button/Enter, preserving IME guard. Extended verification and actual DSH/device acceptance remain separate. Bounded scan, safe pair copy and backup restoration are implemented; no atomic destructive lifecycle via public Better Sidebar v0.32.1 API. No stable release.

## P21 — Batch legacy migration

Owner approved after testing the individual migration. Baseline 36aa18f, CI 48928223182 green. Implement bounded recursive read-only planning, skip existing companions/ambiguous names/linked entries/open Mindmap panels/invalid graphs, explicit preview, one downloadable decoded-text backup, second confirmation, sequential existing migratePair CAS with stop on first failure. 100 directories, 5000 entries, 300 Markdown reads, 40 candidates and 8M UTF-16 characters per scan; hidden directories/node_modules skipped. No workspace backup file, no blind overwrite, no automatic migration, no batch-wide atomicity. Other host editors' unsaved drafts cannot be inspected via the public contract; user must save/close them. Plain Markdown with matching valid JSON is recognized through Better Sidebar only; native ordinary Markdown routing unchanged. Unit and browser tests authored; CI and generated bundle pending. Actual host/mobile acceptance not run.

P21 verification: initial CI 48929540865 failed TypeScript because the folder action omitted the PairIO factory; fixed in 4d99854. Isolated bundle CI 48929686456 passed full source check and generated bundle; recursive source comparison confirmed only lib and isolated workflow differ. Main CI 48929660151 at refresh: in_progress / null. Mounted plain-MD routing remains stable across host content updates to protect drafts. Live host acceptance remains pending.

## 2026-12-14 — P21 preview clarity

- Starting main included upstream `f6aff81` after a clean merge of latest `main`; ordinary Schannel fetch lacked credentials, but anonymous GitHub fetch succeeded using OpenSSL. Worktree was clean before sync.
- Source/UX review found the batch migration confirmation displayed only five skipped-file examples without saying that more details were hidden. Added an explicit omitted-count line directing users to scan a narrower subfolder; conversion eligibility, order, backup, CAS and failure behavior are unchanged.
- `pnpm run check` attempted and failed only because Vitest's fork pool hit sandbox `spawn EPERM`; fallback `pnpm run typecheck`, `pnpm exec vitest run --pool=threads --maxWorkers=1` (203/203 across 29 files), and `pnpm run build` plus bundle audit passed. Generated `lib/client.js` rebuilt.
- Live host/UI/mobile/screen-reader tests not run: Edge window was discoverable, but CUA exposes no accessibility-tree or screenshot method for it. Existing P21 DSH/device acceptance remains pending. Current session runtime logs were not accessible; repository checkpoint documents earlier CI and no DSH runtime logs.
- Implementation committed as `7605a9b` (`fix(P21): clarify skipped migration preview`); handoff evidence is `90e7588`. Latest `origin/main` was refreshed to `f6aff81` and is an ancestor of local `main`. Push was attempted with OpenSSL, but Git could not read a GitHub username (`fatal: could not read Username for 'https://github.com'`); no push occurred and no history was rewritten. Local `main` remains ahead of `origin/main` because it includes prior local merge commits and scoped work. Next: configure GitHub credentials, re-verify ancestry, and push normally; then continue remaining live host acceptance when browser/device access is available.

## 2026-12-15 — scheduled UX review

- Started clean on `main` at `e2b8bfb`; `main` is 9 commits ahead of `origin/main`. GitHub API confirmed upstream `main` remains `f6aff81`, an ancestor of local `main`. `git fetch origin main` still fails with Schannel `SEC_E_NO_CREDENTIALS`; no pull was claimed.
- Reviewed MM-EDITOR plan, task/acceptance matrix, decisions, Direct Interaction handoff, and P21 storage checkpoint. Existing open requests #4–#10 are already represented in current source (viewer options, initial level, warning display, zoom/spacing/palettes); P21's truncated skip-summary clarity is already addressed. No additional implementation met the evidence/value bar today; no code or generated artifact was changed.
- `pnpm run check` failed at Vitest's default fork pool (`spawn EPERM`). Fallbacks passed: `pnpm run typecheck`; `pnpm exec vitest run --pool=threads --maxWorkers=1` (203/203, 29 files); `pnpm run build` including browser bundle audit. Generated `lib/client.js` remained identical to the checked-in artifact. Browser smoke is part of CI but was not run locally.
- No repository `logs/` or root `*.log` files were found. The Edge window open at the DSH GUI showed DS Bot, not the Mindmap plugin/document; no plugin interaction or mobile/screen-reader live acceptance was performed. Existing native/integrated/device acceptance remains pending.
- No implementation commit was warranted. Review evidence was recorded in checkpoint-only commit `85b0262`; `git -c http.sslBackend=openssl push origin main` then failed because Git could not read a GitHub username (Git's prompt helper also hit a signal-pipe permission error). No history was rewritten. Next: obtain working Git credentials and push fast-forward after rechecking ancestry; continue live DSH/device acceptance when a Mindmap runtime/document is available.

## 2026-12-16 — scheduled UX review

- Started clean on `main` at `faf4498`; local `origin/main` is `f6aff81`, confirmed as latest upstream main by GitHub API and already an ancestor. `git fetch origin main` failed with Schannel `SEC_E_NO_CREDENTIALS`; no pull was claimed.
- Reviewed open repository issues #4–#10 (theme, color scheme/palette, spacing, opening level, invalid-option warnings, Fit/zoom). Source inspection found these requests already represented in `viewer-options.ts`/`preview.tsx`, with focused coverage in `viewer-options.test.ts`; no unmet code-level issue with sufficient evidence/value was identified. Ranked options/warnings and opening-level behavior highest for user value, but implemented already. No source change was warranted.
- `pnpm run check` failed at Vitest's default fork pool with sandbox `spawn EPERM`. Fallbacks passed: `pnpm run typecheck`; `pnpm exec vitest run --pool=threads --maxWorkers=1` (203/203 across 29 files); `pnpm run build` and browser bundle audit. The generated `lib/client.js` remained unchanged and passes the DSH client bundle audit.
- Live review: CUA was available, but Edge windows contained unrelated pages and no Mindmap document/runtime; browser integration is unavailable here. No plugin UI, native Files, screen-reader or mobile acceptance was performed. GitHub Actions latest-run endpoint timed out; raw CI/runtime logs were not accessible. Local repo has no root `*.log` files.
- Outcome: checkpoint-only evidence update; do not treat this as live acceptance or release readiness. Next: restore Git credentials for a normal fast-forward push, and resume native/integrated/mobile/screen-reader acceptance when the Mindmap runtime/document is available.
