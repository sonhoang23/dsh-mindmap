# P14 — Direct Interaction UX
Owner approved 2026-12-12; supersedes prior multi-select deferral only for relation creation. Baseline 7dfc92b34f2814bfb74a22a34e0d76b003ee42a6.
- P14.1–2: selected node perimeter connection handles, pointer capture and live dashed preview; node hit via public Markmap APIs; source/target validation; no change on cancel.
- P14.3–4: drag to empty space opens inline result name; create under document root (one structural parent) and connect selected sources atomically. Desktop modifier selection; mobile long-press or explicit multi-select mode. Keep branch drag separate. Group selection does not enable group deletion/reparenting.
- P14.5–6: click edge, contextual toolbar style/arrow/color/label/delete, endpoint drag; advanced form remains available.
- P14.7–8: bounded touch targets, cancel/escape, read-mode unchanged, revision guard, tests and live acceptance.
No extra dependency/storage schema changes. Native read-only export contract remains. No release or live acceptance claim based on CI.
