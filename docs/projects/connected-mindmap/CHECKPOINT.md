# Connected Mindmap checkpoint
Baseline c1305895df8ae4a1eb320b53b8c26bf8c02a0b1c; preceding layout CI 48713289501 passed.
P01 model and regression source implemented, CI pending. P02–P06 pending. Live DSH gates remain open.

P02–P04 source: relation geometry/overlay, accessible source/target picker, editable line properties, hide/show, shared draft/history and visual command remapping. P06 export primitives for SVG and PNG and source geometry tests added. CI and live acceptance pending. P05 research: Markmap custom layout can reposition a visible tree; true graph ranking needs cycle handling and layout-specific ports. Keep tree layout default; no graph layout claimed yet.

P01 CI 48731904728 passed. P02–P04/P06 integration CI 48732290875 passed pnpm run check and retained bundle artifact. P05 experimental graph layout implemented, tests added, final CI pending; live desktop/mobile acceptance and release remain open.

P06 additional source regressions: actual Markmap SVG serialization with escaped labels and folded endpoints, canvas custom primitive calls, relation edit/delete/move/undo/redo and reading metadata compatibility. Overlay caches endpoint geometry per frame. Final CI pending; real canvas PNG/browser interaction and host verification still required.
