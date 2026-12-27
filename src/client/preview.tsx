import { createElement as h, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import '@markmap/element'
import { resolveMarkdownLink } from './links.ts'
import { deepestParentLevel, shouldRefitView, readMobilePreferences, writeMobilePreferences, readingFoldLevel } from './mobile.ts'
import type { MobileView } from './mobile.ts'
import type { FoldTreeNode } from './mobile.ts'
import { toSVGString,classicTheme } from '@markmap/render'
import { toPNG } from '@markmap/canvas'
import { exportAdaptivePng } from './png-export.ts'
import { applyInitialLevel, defaultPreferences, exportScheme, initialLevels, readInitialLevel, resolveViewerOptions, visibleWarnings, savedAppearance, preferencePatch, layoutSelectionPatch } from './viewer-options.ts'
import type { InitialLevel, ViewerPreferences, ViewOptions } from './viewer-options.ts'


import { captureViewport, mergeStatePatch, patchMarkdownState, readDocumentState, reconcileStatePatch, viewportTranslation } from './mindmap-state.ts'
import type { StatePatch, ViewportState } from './mindmap-state.ts'
import { EditHistory, frameForCommand } from './edit-history.ts'
import type { EditFrame } from './edit-history.ts'
import { changeRelation,readRelations,remapRelations } from './relations.ts'
import { relationAliasPlugin,mayHaveRelations } from './relation-syntax.ts'
import { splitMindmap,editCleanMarkdown,serializeSidecar,sidecarPath } from './sidecar.ts'
import { extractMindmapMetadata } from './mindmap-state.ts'
import type { RelationCommand } from './relations.ts'
import { RelationOverlay } from './relation-overlay.tsx'
import { RelationEditor } from './relation-editor.tsx'
import { DirectRelationUI } from './direct-relation-ui.tsx'
import { MarqueeLayer } from './marquee.tsx'
import type { ConnectionDrop } from './direct-relation-ui.tsx'
import { connectNodes,retargetRelation,toggleSelected,changeGroup,edgePanDelta } from './direct-relations.ts'
import type { ConnectRequest,ConnectionGesture,GroupAction } from './direct-relations.ts'
import type { RelationAppearance } from './relations.ts'
import { withRelations,visibleRelationBounds,fitBounds } from './relation-geometry.ts'
import { connectedLayout,hybridLayout } from './relation-layout.ts'
import { buildNodeSourceMap } from './node-source-map.ts'
import type { NodeRef } from './node-source-map.ts'
import { executeNodeCommand } from './node-editor.ts'
import type { NodeCommand } from './node-editor.ts'
import { NodeEditorUI, NodePickerMenu } from './node-editor-ui.tsx'
import type { EditorRequest } from './node-editor-ui.tsx'
import { editingPanelShortcut, editorShortcut, isTap, readingShortcut } from './editor-shortcuts.ts'
import { directionalNode, dropPosition } from './editor-geometry.ts'
import type { Direction, DropPreview, EditorGeometry } from './editor-geometry.ts'
import type { Markmap } from '@markmap/view'
import { advancedNodeCommand, captureBranch, moveBranchTo } from './advanced-node-editor.ts'
import type { AdvancedAction, BranchClipboard } from './advanced-node-editor.ts'
import { canAutosaveState, dispatchEditorExport, hasStatePatch, isReadingOnlyStatePatch, prepareEditorSave } from './editor-persistence.ts'

interface ZoomTransform {
  k: number; x: number; y: number
  translate(x: number, y: number): ZoomTransform
  scale(k: number): ZoomTransform
}
interface MapEngine extends Pick<Markmap, 'hitAt' | 'layoutPoint' | 'screenRect' | 'focusNode'> {
  readonly transform: ZoomTransform
  readonly element: HTMLElement | SVGElement
  readonly foldedIds: ReadonlySet<string>
  zoomTo(transform: ZoomTransform, animate?: boolean): void
  setFoldedIds(ids: readonly string[], options?: { animate?: boolean }): void
  on(event: 'zoom' | 'fold', listener: () => void): () => void
  result?: Parameters<typeof toSVGString>[0]
  options: ViewOptions
  setOptions(options: ViewOptions): void
  fit(): void
  zoomIn(): void
  zoomOut(): void
  expandAll(): void
  foldToLevel(level: number): void
  tree?: FoldTreeNode
}

type MapElement = HTMLElement & { markdown: string; parseOptions: {plugins:ReturnType<typeof relationAliasPlugin>[]}; options: ViewOptions; warnings?: readonly string[]; mm?: MapEngine }
export interface MindmapPanelProps {
  path: string
  onSave?: (draft: string, expectedMtimeMs: number) => Promise<number>
  onPersistState?: (patch: StatePatch, expectedMtimeMs: number) => Promise<{ content: string; mtimeMs: number }>
  onOpenLink?: (target: string) => void | Promise<void>
  onOpenLocal?: () => void
  onNewLocal?: () => void
  onDirtyChange?: (dirty: boolean) => void
  onEditorStatus?: (status:{dirty:boolean;editing:boolean;saving:boolean;saveState:'idle'|'saving'|'saved'|'failed';editable:boolean})=>void
  sidecarMode?:boolean
  storageWarning?:string
  onImportSidecar?:()=>void
  onMigrate?:(virtual:string,expected:number)=>Promise<void>
  content: string
  mtimeMs?: number
  onReload?: () => void
}

const CSS = [
  '.dsh-mm-relation-overlay {position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;overflow:hidden;}',
  '.dsh-mm-connect-layer {position:absolute;inset:0;z-index:7;pointer-events:none;}',
  '.dsh-mm-marquee-layer {position:absolute;inset:0;z-index:6;pointer-events:none;} .dsh-mm-marquee-layer.active {pointer-events:auto;touch-action:none;cursor:crosshair;} .dsh-mm-marquee-rect {position:absolute;pointer-events:none;border:1.5px dashed #2683eb;box-sizing:border-box;background:#2683eb22;} .dsh-mm-marquee-tip {position:absolute;left:50%;bottom:12px;transform:translateX(-50%);pointer-events:none;background:var(--dsw-alias-bg-layer-1,#fff);padding:8px;border:1px solid #2683eb;border-radius:6px;font-size:12px;white-space:nowrap;}',
  '.dsh-mm-connect-preview {position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden;}',
  '.dsh-mindmap .dsh-mm-connect-port {position:absolute;transform:translate(-50%,-50%);pointer-events:auto;touch-action:none!important;cursor:crosshair!important;z-index:3;width:30px;height:30px;min-height:0;padding:0;border:0;background:transparent;display:grid;place-items:center;border-radius:50%;}',
  '.dsh-mm-connect-port span {pointer-events:none;width:11px;height:11px;border:2px solid white;box-shadow:0 0 0 1px #2683eb;background:#2683eb;border-radius:50%;box-sizing:border-box;} .dsh-mm-connect-port:focus-visible span,.dsh-mm-connect-port:hover span {width:15px;height:15px;} .dsh-mm-endpoint-port span {background:#d58a37;box-shadow:0 0 0 1px #d58a37;}',
  '.dsh-mm-multi-highlight,.dsh-mm-connect-target {position:absolute;pointer-events:none;box-sizing:border-box;border:2px solid #2683eb;border-radius:5px;background:#2683eb12;} .dsh-mm-connect-target {border-color:#16a34a;background:#16a34a22;}',
  '.dsh-mm-connect-hint,.dsh-mm-edge-toolbar,.dsh-mm-connect-new {position:absolute;box-sizing:border-box;border:1px solid var(--dsw-alias-border-subtle,#8887);background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));color:inherit;border-radius:8px;padding:6px;box-shadow:0 3px 14px #0003;font-size:12px;}',
  '.dsh-mm-connect-hint {pointer-events:none;z-index:4;} .dsh-mm-edge-toolbar,.dsh-mm-connect-new {pointer-events:auto;z-index:5;display:grid;gap:5px;overflow:auto;overscroll-behavior:contain;} .dsh-mm-edge-actions {display:flex;gap:3px;align-items:center;flex-wrap:wrap;} .dsh-mm-edge-actions button {flex:1 0 auto;padding:3px 6px;min-width:28px;} .dsh-mm-edge-actions input[type=color] {width:32px;height:32px;padding:2px;box-sizing:border-box;}',
  '.dsh-mm-edge-toolbar input[type=text],.dsh-mm-connect-new input {width:100%;box-sizing:border-box;min-width:0;font:inherit;border:1px solid var(--dsw-alias-border-subtle,#8887);border-radius:5px;background:transparent;color:inherit;padding:6px;} .dsh-mm-connect-new {border:2px solid #2683eb;}',
  '.dsh-mindmap-compact .dsh-mm-connect-port {width:42px;height:42px;} .dsh-mindmap-compact .dsh-mm-connect-port span {width:13px;height:13px;} .dsh-mindmap-compact .dsh-mm-edge-toolbar button,.dsh-mindmap-compact .dsh-mm-connect-new button {min-height:40px;} .dsh-mindmap-compact .dsh-mm-edge-toolbar input[type=text],.dsh-mindmap-compact .dsh-mm-connect-new input {font-size:16px;min-height:36px;}',
  '.dsh-mm-relations-panel {position:absolute;top:56px;right:8px;width:min(330px,calc(100% - 16px));max-height:calc(100% - 68px);overflow:auto;overscroll-behavior:contain;z-index:15;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));border:1px solid var(--dsw-alias-border-subtle,#8888);border-radius:8px;padding:10px;box-shadow:0 3px 14px #0003;font-size:13px;}',
  '.dsh-mm-relations-heading,.dsh-mm-relations-row {display:flex;gap:6px;align-items:center;justify-content:space-between;}',
  '.dsh-mm-relations-fields {display:grid;gap:7px;margin-top:8px;} .dsh-mm-relations-panel label {display:grid;gap:3px;min-width:0;} .dsh-mm-relations-row label {flex:1;} .dsh-mm-relations-panel select,.dsh-mm-relations-panel input {box-sizing:border-box;width:100%;min-width:0;} .dsh-mm-relations-panel button {min-height:30px;}',
  '.dsh-mindmap-compact .dsh-mm-relations-panel {top:auto;bottom:8px;max-height:52%;width:calc(100% - 16px);} .dsh-mindmap-compact .dsh-mm-relations-panel button {min-height:44px;} .dsh-mindmap-compact .dsh-mm-relations-panel select,.dsh-mindmap-compact .dsh-mm-relations-panel input {font-size:16px;min-height:36px;}',
  '.dsh-mindmap {display:flex;flex:1 1 0;flex-direction:column;min-width:0;min-height:0;height:100%;overflow:hidden;position:relative;container-type:inline-size;color:var(--dsw-alias-text-primary,inherit);}',
  '.dsh-mindmap-toolbar {display:flex;flex:none;align-items:center;gap:6px;padding:9px;border-bottom:1px solid var(--dsw-alias-border-subtle,#7775);flex-wrap:wrap;}',
  '.dsh-mindmap-grow {flex:1;}',
  '.dsh-mindmap button {font:inherit;font-size:12px;min-height:32px;padding:5px 9px;border:1px solid var(--dsw-alias-border-subtle,#8887);background:var(--dsw-alias-bg-layer-1,transparent);color:inherit;border-radius:6px;cursor:pointer;touch-action:manipulation;}',
  '.dsh-mindmap button:focus-visible,.dsh-mindmap select:focus-visible {outline:2px solid currentColor;outline-offset:2px;}',
  '.dsh-mindmap button[aria-pressed="true"] {background:var(--dsw-alias-bg-layer-3,#8883);font-weight:600;}',
  '.dsh-mindmap button:disabled {opacity:.5;cursor:default;}',
  '.dsh-mindmap-view {position:absolute;inset:0;display:block;width:100%;height:100%;min-height:0;touch-action:none;overscroll-behavior:contain;}',
  '.dsh-mindmap-editor {position:absolute;inset:0;display:block;width:100%;height:100%;min-height:0;box-sizing:border-box;resize:none;border:0;outline:0;padding:16px;background:transparent;color:inherit;font:13px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;}',
  '.dsh-mindmap-body {position:relative;flex:1 1 0;min-width:0;min-height:0;overflow:hidden;}',
  '.dsh-mindmap-feedback {position:absolute;z-index:10;top:8px;right:8px;display:flex;align-items:flex-start;gap:6px;box-sizing:border-box;width:max-content;max-width:min(360px,calc(100% - 16px));max-height:calc(100% - 16px);padding:6px 8px 6px 12px;overflow:auto;overflow-wrap:anywhere;border:1px solid var(--dsw-alias-border-subtle,#8887);border-radius:8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));color:var(--dsw-alias-text-primary,inherit);font-size:12px;line-height:1.45;box-shadow:0 2px 10px #0003;}',
  '.dsh-mindmap-feedback.dsh-mindmap-storage-notice {pointer-events:none;z-index:5;}',
  '.dsh-mindmap-feedback span {min-width:0;align-self:center;}',
  '.dsh-mindmap-feedback button {flex:none;min-height:32px;min-width:32px;font-size:18px;line-height:1;padding:0;}',
  '.dsh-mindmap-error {color:var(--dsw-alias-state-error-primary,#c33);}',
  '.dsh-mindmap-toolbar-mobile,.dsh-mindmap-mobile-controls {display:none;}',
  '.dsh-mindmap-mobile-menu {position:relative;flex:none;}',
  '.dsh-mindmap-mobile-popover {position:absolute;top:calc(100% + 7px);right:0;z-index:15;display:grid;gap:7px;padding:12px;width:264px;max-width:calc(100cqw - 22px);max-height:min(64dvh,420px);overflow:auto;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));color:var(--dsw-alias-text-primary,inherit);border:1px solid var(--dsw-alias-border-subtle,#8887);border-radius:10px;box-shadow:0 8px 24px #0003;}',
  '.dsh-mindmap-mobile-popover button {width:100%;text-align:left;}',
  '.dsh-mindmap-settings-note {font-size:11px;margin:0;line-height:1.4;}',
  '.dsh-mindmap-warnings {flex:none;max-height:100px;overflow:auto;padding:6px 12px;font-size:12px;border-bottom:1px solid var(--dsw-alias-border-subtle,#8887);}',
  '.dsh-mindmap-warnings ul {margin:4px 0;padding-left:18px;overflow-wrap:anywhere;}',
  '.dsh-mindmap-mobile-popover label {display:grid;gap:4px;font-size:12px;}',
  '.dsh-mindmap-mobile-popover select {width:100%;min-height:44px;box-sizing:border-box;font:inherit;font-size:16px;color:inherit;background:var(--dsw-alias-bg-layer-1,transparent);border:1px solid var(--dsw-alias-border-subtle,#8887);border-radius:6px;padding:8px;}',
  '@media (pointer:coarse) {.dsh-mindmap-toolbar-desktop button {min-height:44px;}}',
  '.dsh-mindmap-compact .dsh-mindmap-toolbar-desktop {display:none;}',
  '.dsh-mindmap-compact .dsh-mindmap-toolbar-mobile {display:flex;gap:6px;flex-wrap:nowrap;padding:6px 8px;min-height:56px;box-sizing:border-box;}',
  '.dsh-mindmap-compact .dsh-mindmap-toolbar-mobile button {min-height:44px;min-width:44px;font-size:13px;padding:6px 8px;}',
  '.dsh-mindmap-compact .dsh-mindmap-feedback button {min-height:44px;min-width:44px;}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-tabs {display:flex;flex:1;min-width:0;gap:3px;}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-tabs button {flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-controls {position:absolute;z-index:5;bottom:max(12px,env(safe-area-inset-bottom,0px));right:12px;display:flex;gap:4px;padding:4px;border:1px solid var(--dsw-alias-border-subtle,#8887);background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));border-radius:10px;box-shadow:0 2px 10px #0002;}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-controls button {min-width:44px;min-height:44px;font-size:18px;font-weight:600;}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-controls select {min-height:44px;min-width:78px;max-width:110px;box-sizing:border-box;padding:6px;border:1px solid var(--dsw-alias-border-subtle,#8887);border-radius:7px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));color:inherit;font:inherit;font-size:14px;touch-action:manipulation;}',
  '.dsh-mindmap-compact .dsh-mindmap-editor {font-size:16px;padding:12px;padding-bottom:max(12px,env(safe-area-inset-bottom,0px));}',
  '.dsh-mindmap-compact markmap-view::part(toolbar) {display:none;}',

  '.dsh-mindmap-reader-top {display:none;}',
  '.dsh-mindmap-compact .dsh-mindmap-reader-top {position:absolute;inset:0 0 auto;z-index:12;display:flex;justify-content:space-between;align-items:flex-start;padding:8px;pointer-events:none;}',
  '.dsh-mindmap-reader-top button,.dsh-mindmap-reader-top .dsh-mindmap-mobile-menu {pointer-events:auto;}',
  '.dsh-mindmap-reader-top > button,.dsh-mindmap-reader-top .dsh-mindmap-mobile-menu > button {min-width:44px;min-height:44px;font-size:20px;padding:4px 8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));box-shadow:0 2px 8px #0002;}',
  '.dsh-mindmap.dsh-mindmap-focus {position:fixed;inset:0;margin:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;padding:0;border:0;box-sizing:border-box;z-index:2147483000;background:var(--dsw-alias-bg-base,#fff);}',
  '.dsh-mindmap-focus::backdrop {background:var(--dsw-alias-bg-base,#fff);}',
  '.dsh-mindmap-focus .dsh-mindmap-reader-top {padding-top:max(8px,env(safe-area-inset-top,0px));padding-left:max(8px,env(safe-area-inset-left,0px));padding-right:max(8px,env(safe-area-inset-right,0px));}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-controls {right:max(8px,env(safe-area-inset-right,0px));bottom:max(8px,env(safe-area-inset-bottom,0px));padding:2px;gap:2px;}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-controls select {font-size:16px;}',
  '.dsh-mindmap-compact .dsh-mindmap-mobile-controls[data-hidden="true"] {display:none;}',
  '.dsh-mindmap-compact .dsh-mindmap-feedback {top:60px;}',
  '.dsh-mindmap-compact .dsh-mindmap-warnings {max-height:56px;}',
  '.dsh-mm-node-highlight {position:absolute;pointer-events:none;z-index:4;box-sizing:border-box;border:2px solid #2683eb;border-radius:5px;box-shadow:0 0 0 2px #2683eb44;}',
  '.dsh-mm-direct-layer {position:absolute;inset:0;z-index:8;pointer-events:none;font-size:12px;}',
  '.dsh-mm-direct-layer button,.dsh-mm-direct-layer select,.dsh-mm-direct-layer textarea {pointer-events:auto;}',
  '.dsh-mm-global-editor,.dsh-mm-direct-toolbar,.dsh-mm-direct-menu,.dsh-mm-inline {pointer-events:auto;position:absolute;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#fff));border:1px solid var(--dsw-alias-border-subtle,#8888);border-radius:8px;box-shadow:0 3px 14px #0003;color:inherit;}',
  '.dsh-mm-global-editor {top:6px;left:8px;display:flex;align-items:center;gap:3px;padding:3px;max-width:calc(100% - 16px);overflow-x:auto;overscroll-behavior:contain;scrollbar-width:thin;} .dsh-mm-global-editor button {flex:0 0 auto;} .dsh-mm-group-toolbar button {font-size:12px;flex:1 0 auto;} .dsh-mm-group-toolbar strong {font-size:12px;padding:3px;} .dsh-mindmap-compact .dsh-mm-global-editor button {min-width:38px;padding:4px 6px;}' ,
  '.dsh-mm-global-editor small {padding:0 5px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;}',
  '.dsh-mm-direct-toolbar {display:flex;align-items:center;justify-content:space-evenly;gap:2px;padding:2px;overflow:hidden;}',
  ' .dsh-mm-direct-toolbar button {flex:1 1 0;min-width:0;font-size:16px;padding:2px;border:0;line-height:1.1;} .dsh-mm-direct-toolbar .dsh-mm-add {min-width:32px;}',
  '.dsh-mm-direct-toolbar .dsh-mm-add {background:#2678d9;color:#fff;font-size:22px;font-weight:600;}',
  '.dsh-mm-direct-menu {z-index:3;display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:7px;overflow:auto;}',
  '.dsh-mm-direct-menu strong,.dsh-mm-direct-menu small,.dsh-mm-direct-menu label {grid-column:1/-1;overflow-wrap:anywhere;}',
  '.dsh-mm-direct-menu button {text-align:left;} .dsh-mm-picker {top:48px;left:8px;grid-template-columns:1fr;width:min(300px,calc(100% - 16px));max-width:calc(100% - 16px);max-height:65%;} .dsh-mm-reading-picker {top:8px;z-index:13;}',
  '.dsh-mm-move-menu {grid-template-columns:1fr;max-height:70%;} .dsh-mm-move-actions {display:flex;justify-content:flex-end;gap:6px;} .dsh-mm-move-actions button {min-height:36px;}',
  '.dsh-mm-move-menu input,.dsh-mm-picker input {width:100%;min-height:36px;box-sizing:border-box;color:inherit;background:var(--dsw-alias-bg-base,#fff);border:1px solid #8887;border-radius:5px;padding:5px 8px;font:inherit;}',
  '.dsh-mm-target-list {display:flex;flex-direction:column;gap:2px;max-height:150px;overflow-y:auto;overscroll-behavior:contain;border:1px solid #8885;border-radius:5px;padding:3px;background:var(--dsw-alias-bg-base,#fff);}',
  '.dsh-mm-target-list button {width:100%;text-align:left;padding:5px 7px;border:0;border-radius:4px;background:transparent;color:inherit;font:inherit;cursor:pointer;overflow-wrap:anywhere;}',
  '.dsh-mm-target-list button[aria-selected="true"] {background:#2678d9;color:#fff;}',
  '.dsh-mindmap-compact .dsh-mm-move-menu input,.dsh-mindmap-compact .dsh-mm-move-menu select,.dsh-mindmap-compact .dsh-mm-picker input,.dsh-mindmap-compact .dsh-mm-picker select {min-height:44px;font-size:16px;}',
  '.dsh-mindmap-compact .dsh-mm-target-list button {min-height:44px;padding:8px 10px;}',
  '.dsh-mm-direct-menu select {width:100%;min-height:36px;color:inherit;background:var(--dsw-alias-bg-base,#fff);border:1px solid #8887;border-radius:5px;}',
  '.dsh-mm-inline {z-index:4;display:flex;flex-direction:column;gap:6px;padding:8px;border:2px solid #2683eb;overflow:auto;min-height:0;}',
  '.dsh-mm-inline textarea {display:block;width:100%;flex:1 1 auto;min-width:0;min-height:32px;resize:none;border:1px solid var(--dsw-alias-border-subtle,#8887);border-radius:5px;outline:0;background:transparent;color:inherit;padding:8px;font-family:inherit;font-size:16px;line-height:1.5;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto;}',
  '.dsh-mm-inline textarea:focus {border-color:#2683eb;}',
  '.dsh-mm-inline-actions {display:flex;flex:none;align-items:center;justify-content:flex-end;gap:6px;min-width:0;flex-wrap:wrap;}',
  '.dsh-mm-inline-actions small {flex:1 1 120px;min-width:0;font-size:11px;opacity:.75;}',
  '.dsh-mm-inline button {flex:none;min-height:32px;padding:5px 10px;} .dsh-mm-inline button[type=submit] {background:#2678d9;color:#fff;border-color:#2678d9;}',
  '.dsh-mm-inline-error {flex:none;color:var(--dsw-alias-state-error-primary,#c33);overflow-wrap:anywhere;}',
  '.dsh-mm-drag-handle {cursor:grab!important;touch-action:none!important;} .dsh-mm-drag-handle:active {cursor:grabbing!important;}',
  '.dsh-mm-drop-target {position:absolute;z-index:5;pointer-events:none;box-sizing:border-box;border:2px solid #dc2626;border-radius:5px;background:#dc262611;} .dsh-mm-drop-valid {border-color:#16a34a;background:#16a34a18;}',
  '.dsh-mm-drop-before,.dsh-mm-drop-after {border:0;background:#dc2626;border-radius:2px;} .dsh-mm-drop-valid.dsh-mm-drop-before,.dsh-mm-drop-valid.dsh-mm-drop-after {background:#16a34a;}',
  '.dsh-mm-drag-ghost {pointer-events:none;position:absolute;z-index:6;box-sizing:border-box;padding:6px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;border:1px solid #2683eb;border-radius:6px;box-shadow:0 3px 12px #0004;overflow:hidden;} .dsh-mm-drag-ghost strong,.dsh-mm-drag-ghost small {display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
  '.dsh-mm-new {border-style:dashed;}  .dsh-mm-notes textarea {min-height:32px;}',
  '.dsh-mindmap-compact .dsh-mm-global-editor {top:58px;} .dsh-mindmap-compact .dsh-mm-picker {top:108px;} .dsh-mindmap-compact .dsh-mm-reading-picker {top:58px;}',
  '.dsh-mindmap-compact .dsh-mm-direct-layer button {min-height:44px;} .dsh-mindmap-compact .dsh-mm-inline textarea,.dsh-mindmap-compact .dsh-mm-direct-menu select {font-size:16px;} .dsh-mindmap-compact .dsh-mm-inline-actions small {display:none;}',
].join('')

function fileStem(path: string): string {
  const last = path.split(/[\\/]/).pop() ?? 'mindmap.md'
  return last.replace(/\.(?:md|markdown)$/i, '') || 'mindmap'
}

function download(content: Blob, name: string): void {
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

/**
 * Markdown and mindmap use the same live draft. Writes are explicit and
 * conditional on the mtime baseline, so another editor cannot be overwritten.
 */
export function MindmapPanel(props: MindmapPanelProps) {
  const { path, content, mtimeMs, onReload, onOpenLink, onSave } = props
  const [view, setView] = useState<'mindmap' | 'markdown'>('mindmap')
  const [opening] = useState(() => readDocumentState(content))
  const [layout, setLayout] = useState(() => savedAppearance(opening.markmap).layout)
  const [graphLayout,setGraphLayout]=useState(opening.reading.graphLayout===true)
  const [nodeWidth, setNodeWidth] = useState(() => savedAppearance(opening.markmap).width)
  const [compactPanel, setCompactPanel] = useState(() => window.innerWidth <= 640)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [focusMode, setFocusMode] = useState(false)
  const [mobilePreferences, setMobilePreferences] = useState(() => {
    const defaults = readMobilePreferences()
    return { ...defaults, mode: opening.reading.mode ?? defaults.mode }
  })
  const [controlsVisible, setControlsVisible] = useState(true)
  const focusTransitionUntil = useRef(0)
  const readingTimer = useRef<number | undefined>(undefined)
  const layoutFitRequest = useRef<{ path: string; epoch: number } | undefined>(undefined)
  const menuOpenRef = useRef(false)
  const focusButtonRef = useRef<HTMLButtonElement | null>(null)
  const compact = compactPanel || focusMode
  const autoWidth = compact ? 180 : 280
  const [preferences, setPreferences] = useState<ViewerPreferences>(() => savedAppearance(opening.markmap).preferences)
  const [initialLevel, setInitialLevel] = useState<InitialLevel>(() => opening.reading.level ?? readInitialLevel())
  const [mapEpoch, setMapEpoch] = useState(0)
  const [warnings, setWarnings] = useState<string[]>([])
  const [draft, setDraft] = useState(content)
  const [saved, setSaved] = useState(content)
  const [baseline, setBaseline] = useState(mtimeMs)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [busyExport, setBusyExport] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [maxFoldLevel, setMaxFoldLevel] = useState(0)
  const mobileMenuRef = useRef<HTMLDivElement | null>(null)
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null)
  const mapRef = useRef<MapElement | null>(null)
  const initializedMap = useRef<MapElement | null>(null)
  const parserSource=useRef('')
  const [rawBuffer,setRawBuffer]=useState<string|undefined>()
  const dirty = draft !== saved || rawBuffer!==undefined
  const cleanDraft=useMemo(()=>rawBuffer??(props.sidecarMode?extractMindmapMetadata(draft).markdown:draft),[draft,props.sidecarMode,rawBuffer])
  const historyRef = useRef<EditHistory | null>(null)
  if (!historyRef.current) historyRef.current = new EditHistory({ source: content, folded: opening.reading.collapsed ?? [] })
  const history = historyRef.current
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  const [revision, setRevision] = useState(history.revision)
  const [editing, setEditing] = useState(false)
  const [showRelations,setShowRelations] = useState(opening.reading.hideRelations!==true)
  const [showStructural,setShowStructural]=useState(opening.reading.hideStructural!==true)
  const [relationPanel,setRelationPanel] = useState(false)
  const [relationEdge,setRelationEdge] = useState<string|undefined>()
  const [directEdge,setDirectEdge] = useState<string|undefined>()
  const directEdgeRef=useRef<string|undefined>()
  const chooseDirectEdge=(id?:string)=>{directEdgeRef.current=id;setDirectEdge(id)}
  const [multiMode,setMultiMode]=useState(false)
  const multiModeRef=useRef(false)
  const [multiIds,setMultiIds]=useState<string[]>([])
  const multiRef=useRef<string[]>([])
  const changeMulti=(ids:string[],mode=multiModeRef.current)=>{multiRef.current=ids;setMultiIds(ids);multiModeRef.current=mode;setMultiMode(mode);if(!ids.length)chooseGroupTarget()}
  const directForm=useRef(false)
  const [marqueeMode,setMarqueeMode]=useState(false)
  const [groupTarget,setGroupTarget]=useState<'connect'|'move'|undefined>()
  const groupTargetRef=useRef<'connect'|'move'|undefined>()
  const chooseGroupTarget=(mode?:'connect'|'move')=>{groupTargetRef.current=mode;setGroupTarget(mode)}
  const groupTargetAction=useRef<(id:string)=>void>(()=>{})
  const directKeyAction=useRef<(id:string)=>void>(()=>{})
  const [editorRequest, setEditorRequest] = useState<EditorRequest | undefined>()
  const [selectedLink, setSelectedLink] = useState<string | undefined>()
  const [branchClipboard,setBranchClipboard] = useState<BranchClipboard|undefined>()
  const highlightRef = useRef<HTMLDivElement | null>(null)
  const formActive = useRef(false)
  const finishForm = useRef<(()=>boolean)|undefined>()
  const [geometry,setGeometry] = useState<EditorGeometry>({viewport:{x:0,y:0,width:0,height:0}})
  const editorMapRef = useRef<ReturnType<typeof buildNodeSourceMap>|undefined>()
  const [dragPreview,setDragPreview] = useState<DropPreview|undefined>()
  const dragSession=useRef<{map:ReturnType<typeof buildNodeSourceMap>;from:NodeRef;key?:string;result?:ReturnType<typeof moveBranchTo>}|undefined>()
  const [readingPicker, setReadingPicker] = useState(false)
  const editorMap = useMemo(() => {
    if (!editing && !mayHaveRelations(draft)) return
    try { return buildNodeSourceMap(draft, revision) } catch { return undefined }
  }, [editing, draft, revision])
  const readingMap = useMemo(() => {
    if (!readingPicker || editing || view !== 'mindmap') return undefined
    try { return buildNodeSourceMap(draft, revision) } catch { return undefined }
  }, [readingPicker, editing, view, draft, revision])
  const relations=useMemo(()=>mayHaveRelations(draft)?readRelations(draft,editorMap):{links:[]},[draft,editorMap])
  useEffect(()=>{setRelationPanel(false);setRelationEdge(undefined);chooseDirectEdge();changeMulti([],false);setMarqueeMode(false);setReadingPicker(false)},[path,mapEpoch])
  useEffect(()=>{if(editing||view!=='mindmap')setReadingPicker(false)},[editing,view])
  useEffect(()=>{if(!editing){setRelationPanel(false);setRelationEdge(undefined);chooseDirectEdge();changeMulti([],false);setMarqueeMode(false)}},[editing])
  editorMapRef.current=editorMap
  const restoreFrame = useRef<EditFrame | undefined>(undefined)
  const focusIfOutside = (mm:MapEngine,id:string) => {
    const rect=mm.screenRect(id), bounds=mm.element.getBoundingClientRect()
    if(bounds.width<=0||bounds.height<=0)return
    if(!rect||rect.x<bounds.left||rect.y<bounds.top||rect.x+rect.width>bounds.right||rect.y+rect.height>bounds.bottom)
      mm.focusNode(id,{animate:false})
  }
  const allowLeaveForm = () => !formActive.current || (finishForm.current?.() ?? false)
  const selectEditorNode = (id?: string, focus = false, keepMulti=false) => {
    if(directForm.current)return false
    const before=history.revision
    if(id!==history.current.selected&&!allowLeaveForm())return false
    // A click outside may commit an inline edit. Its old hit ID cannot be
    // used against a newly parsed tree; keep the command's selected node.
    if(history.revision!==before)return false
    if(id!==history.current.selected)formActive.current=false
    setSelectedLink(undefined)
    chooseDirectEdge()
    if(!keepMulti)changeMulti([],false)
    setSelectedId(id)
    history.context({ selected: id, folded: [...(mapRef.current?.mm?.foldedIds ?? history.current.folded)] })
    const mm=mapRef.current?.mm
    if(id&&focus&&mm)focusIfOutside(mm,id)
    return true
  }
  const toggleMultiMode=()=>{
    if(formActive.current||directForm.current||writing.current)return
    if(multiModeRef.current||multiRef.current.length>1){changeMulti([],false);return}
    const id=history.current.selected
    changeMulti(id?[id]:[],true);chooseDirectEdge()
  }
  const selectMultiple=(id:string,sticky=multiModeRef.current,ensureSelected=false)=>{
    if(directForm.current||formActive.current||writing.current||!editorMapRef.current?.byId.get(id)?.label)return false
    const current=multiRef.current.length?multiRef.current:history.current.selected?[history.current.selected]:[]
    const ids=ensureSelected&&current.includes(id)?current:toggleSelected(current,id)
    if(!selectEditorNode(ids.includes(id)?id:ids.at(-1),false,true))return false
    changeMulti(ids,sticky);return true
  }
  const toggleEditor = () => {
    if(directForm.current||!allowLeaveForm())return
    formActive.current=false
    const next=!editing
    history.breakGroup();setEditing(next);setSelectedLink(undefined);setEditorRequest(undefined)
    if (next && !compact && view === 'mindmap') window.requestAnimationFrame(() => mapRef.current?.focus({ preventScroll: true }))
  }
  const [autoPersist, setAutoPersist] = useState(Boolean(props.onPersistState))
  const [rememberPosition, setRememberPosition] = useState(true)
  const [rememberBranches, setRememberBranches] = useState(true)
  const [stateStatus, setStateStatus] = useState<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle')
  const pending = useRef<StatePatch>({})
  const appearanceEdits = useRef<Record<string, unknown>>({})
  const pendingTimer = useRef<number | undefined>(undefined)
  const firstPendingAt = useRef<number | undefined>(undefined)
  const writing = useRef(false)
  const blocked = useRef(false)
  const mounted = useRef(true)
  const renderedDraft = useRef<string | undefined>(undefined)
  const stateOnlyRenderDraft = useRef<string | undefined>(undefined)
  const camera = useRef<ViewportState | undefined>(opening.reading.viewport)
  const reading = useRef(opening.reading)
  const interacted = useRef(false)
  const restoring = useRef(false)
  const latest = useRef({ draft, saved, baseline, dirty, editing, autoPersist, rememberPosition, rememberBranches, persist: props.onPersistState })
  latest.current = { draft, saved, baseline, dirty, editing, autoPersist, rememberPosition, rememberBranches, persist: props.onPersistState }
  const syncHistory = (source: string, patch?: StatePatch) => {
    const before = history.current.source
    if (before === source) return
    if (patch) {
      try {
        history.rebase(frame => patchMarkdownState(frame, reconcileStatePatch(before, frame, patch)))
        if (history.current.source !== source) throw new Error('History rebase mismatch')
      } catch { history.reset({ source, folded: [...(mapRef.current?.mm?.foldedIds ?? [])] }) }
    } else history.reset({ source, folded: readDocumentState(source).reading.collapsed ?? [] })
    setRevision(history.revision)
    setSelectedId(history.current.selected)
  }
  const hasPending = () => hasStatePatch(pending.current)
  const canWriteState = (force=false) => canAutosaveState({...latest.current,writable:Boolean(latest.current.persist&&latest.current.baseline!==undefined),writing:writing.current,blocked:blocked.current,pending:hasPending()},force)
  const flushRef = useRef<(force?: boolean) => Promise<void>>(async () => {})
  const schedule = () => {
    window.clearTimeout(pendingTimer.current)
    if (!canWriteState()) return
    firstPendingAt.current ??= Date.now()
    const delay = Math.max(0, Math.min(1200, 5000 - (Date.now() - firstPendingAt.current)))
    pendingTimer.current = window.setTimeout(() => { void flushRef.current() }, delay)
  }
  const queueState = (patch: StatePatch) => {
    pending.current = mergeStatePatch(pending.current, patch)
    if (patch.markmap) appearanceEdits.current = { ...appearanceEdits.current, ...patch.markmap }
    if (patch.reading) {
      // Keep the in-memory camera/fold snapshot for reload and resize.
      const next = { ...reading.current }
      for (const [key, value] of Object.entries(patch.reading)) {
        if (value === null) delete (next as Record<string, unknown>)[key]
        else (next as Record<string, unknown>)[key] = value
      }
      reading.current = next
    }
    if (mounted.current && latest.current.persist && !blocked.current) setStateStatus('pending')
    schedule()
  }
  flushRef.current = async (force = false) => {
    window.clearTimeout(pendingTimer.current)
    const current = latest.current
    if (!current.persist || current.baseline === undefined || !canWriteState(force)) return
    const patch = pending.current
    pending.current = {}
    firstPendingAt.current = undefined
    writing.current = true
    if (mounted.current) { setSaving(true); setStateStatus('saving') }
    try {
      const next = await current.persist(patch, current.baseline)
      // No user draft may be replaced. Our editor is read-only during the write;
      // the equality guard also protects against a host content update.
      latest.current = { ...latest.current, baseline: next.mtimeMs, saved: next.content,
        draft: latest.current.draft === current.draft ? next.content : latest.current.draft }
      appearanceEdits.current = { ...pending.current.markmap }
      if (mounted.current) {
        if (current.draft !== next.content && latest.current.draft === next.content && isReadingOnlyStatePatch(patch))
          stateOnlyRenderDraft.current = next.content
        renderedDraft.current = next.content
        syncHistory(next.content, patch)
        setSaved(next.content)
        setDraft(value => value === current.draft ? next.content : value)
        setBaseline(next.mtimeMs)
        setStateStatus('saved')
      }
    } catch (error) {
      pending.current = mergeStatePatch(patch, pending.current)
      blocked.current = true
      if (mounted.current) {
        setStateStatus('error')
        setFeedback('Không thể lưu cấu hình: ' + (error instanceof Error ? error.message : String(error)) + '. Nạp lại file để kiểm tra phiên bản.')
      }
    } finally {
      writing.current = false
      if (mounted.current) setSaving(false)
      schedule()
    }
  }
  useEffect(() => {
    mounted.current = true
    const flush = () => { void flushRef.current() }
    const hidden = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      mounted.current = false
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', hidden)
      window.clearTimeout(pendingTimer.current)
      // Best effort only: browsers may terminate requests during page unload.
      flush()
    }
  }, [])
  // Browser refresh/close guard; host tab closure still relies on its public
  // dirty-state contract. Do not persist an unconfirmed form or create a draft file.
  useEffect(() => {
    if(!dirty&&!saving&&!editing&&stateStatus!=='pending'&&stateStatus!=='error')return
    const guard=(event:BeforeUnloadEvent)=>{
      if(!latest.current.dirty&&!writing.current&&!formActive.current&&!directForm.current&&
        !(latest.current.persist&&hasPending()))return
      event.preventDefault();event.returnValue=''
    }
    window.addEventListener('beforeunload',guard)
    return ()=>window.removeEventListener('beforeunload',guard)
  },[dirty,saving,editing,stateStatus])
  useEffect(() => { schedule() }, [dirty, saving, autoPersist, editing])
  useEffect(() => { props.onDirtyChange?.(dirty) }, [dirty, props.onDirtyChange])
  useLayoutEffect(()=>{props.onEditorStatus?.({dirty:dirty||hasPending(),editing:editing||view==='markdown',saving,saveState:saving?'saving':stateStatus==='error'?'failed':stateStatus==='saved'?'saved':'idle',editable:Boolean(onSave&&baseline!==undefined)})},[dirty,hasPending(),editing,view,saving,stateStatus,Boolean(onSave&&baseline!==undefined),props.onEditorStatus])

  // Successful actions should not leave persistent notices over the map.
  // Keep errors and actionable warnings until the user dismisses them.
  useEffect(() => {
    if (!feedback.startsWith('Đã ')) return
    const timer = window.setTimeout(() => {
      setFeedback(current => current === feedback ? '' : current)
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  useEffect(() => {
    if (dirty || writing.current) return // Do not silently discard unsaved edits during a host reload.
    // A host may echo our own autosave. Avoid reinitializing its viewport.
    if (content === latest.current.saved && mtimeMs === latest.current.baseline) return
    if (hasPending()) {
      blocked.current = true
      setStateStatus('error')
      setFeedback('File đã thay đổi bên ngoài. Nạp lại trước khi lưu cấu hình.')
      return
    }
    const next = readDocumentState(content)
    const appearance = savedAppearance(next.markmap)
    appearanceEdits.current = {}
    reading.current = next.reading
    setGraphLayout(next.reading.graphLayout===true)
    setShowRelations(next.reading.hideRelations!==true);setShowStructural(next.reading.hideStructural!==true)
    camera.current = next.reading.viewport
    setPreferences(appearance.preferences)
    setLayout(appearance.layout)
    setNodeWidth(appearance.width)
    setInitialLevel(next.reading.level ?? readInitialLevel())
    setMobilePreferences(previous => ({ ...previous, mode: next.reading.mode ?? readMobilePreferences().mode }))
    syncHistory(content)
    restoreFrame.current = undefined
    setDraft(content)
    setSaved(content)
    setBaseline(mtimeMs)
    setMapEpoch(epoch => epoch + 1)
  }, [content, mtimeMs, path])

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const update = () => { if (!focusMode) setCompactPanel(panel.clientWidth <= 640) }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [focusMode])

  // Mode is document-specific; preserve the legacy global default.
  useEffect(() => { writeMobilePreferences({ ...readMobilePreferences(), autoHide: mobilePreferences.autoHide }) }, [mobilePreferences.autoHide])
  useEffect(() => { menuOpenRef.current = mobileMenuOpen }, [mobileMenuOpen])

  // Move the existing panel to the top layer without remounting Markmap.
  // Older Safari falls back to fixed positioning; no Fullscreen API required.
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel || !focusMode) return
    let topLayer = false
    if (typeof panel.showPopover === 'function') {
      try {
        panel.setAttribute('popover', 'manual')
        panel.showPopover()
        topLayer = true
      } catch { panel.removeAttribute('popover') }
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || menuOpenRef.current) return
      event.preventDefault()
      focusTransitionUntil.current = Date.now() + 900
      setFocusMode(false)
      window.requestAnimationFrame(() => focusButtonRef.current?.focus())
    }
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('keydown', onEscape)
      if (topLayer) {
        try { panel.hidePopover() } catch { /* host may have removed the panel */ }
        panel.removeAttribute('popover')
      }
    }
  }, [focusMode])

  useEffect(() => {
    if (!compact || view !== 'mindmap' || !mobilePreferences.autoHide) {
      setControlsVisible(true)
      return
    }
    let timeout: number | undefined
    const reveal = () => {
      setControlsVisible(true)
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => setControlsVisible(false), 4500)
    }
    const panel = panelRef.current
    reveal()
    panel?.addEventListener('pointerdown', reveal, { passive: true })
    panel?.addEventListener('focusin', reveal)
    return () => {
      window.clearTimeout(timeout)
      panel?.removeEventListener('pointerdown', reveal)
      panel?.removeEventListener('focusin', reveal)
    }
  }, [compact, view, mobilePreferences.autoHide, path, focusMode])
  useEffect(() => () => window.clearTimeout(readingTimer.current), [path, mapEpoch, view])

  const fitVisibleMap=(mm:MapEngine)=>{
    if(!showRelations||!relations.links.length||!mm.result){mm.fit();return}
    const bounds=visibleRelationBounds(mm.result,relations.links),base=mm.result.bounds
    if(bounds.x===base.x&&bounds.y===base.y&&bounds.width===base.width&&bounds.height===base.height){mm.fit();return}
    const {width,height}=mm.element.getBoundingClientRect(),t=mm.transform
    const target=fitBounds(bounds,width,height,mm.options.fitPadding??24,Math.min(mm.options.fitMaxScale??1,mm.options.maxScale??Infinity))
    if(!target||!Number.isFinite(t.k)||t.k<=0){mm.fit();return}
    mm.zoomTo(t.translate((target.x-t.x)/t.k,(target.y-t.y)/t.k).scale(target.k/t.k),false)
  }
  const fitVisibleRef=useRef(fitVisibleMap)
  fitVisibleRef.current=fitVisibleMap
  const frameReading = (mm: MapEngine) => {
    window.clearTimeout(readingTimer.current)
    const level = readingFoldLevel(mm.tree, initialLevel !== 'document')
    if (level !== undefined) mm.foldToLevel(level)
    mm.fit()
    // Use the public zoom command for a dense fitted map; do not mutate Markdown.
    readingTimer.current = window.setTimeout(() => {
      const element = mapRef.current
      if (!element || element.mm !== mm || !mm.result) return
      const { width, height } = mm.result.bounds
      if (width > 0 && height > 0 &&
          Math.min(element.clientWidth / width, element.clientHeight / height) < 0.8) mm.zoomIn()
    }, 300)
  }

  const restoreCamera = (mm: MapEngine, state: ViewportState) => {
    const { width, height } = mm.element.getBoundingClientRect()
    if (width <= 0 || height <= 0) return false
    const target = viewportTranslation(state, width, height)
    const t = mm.transform
    restoring.current = true
    try {
      mm.zoomTo(t.translate((target.x - t.x) / t.k, (target.y - t.y) / t.k).scale(target.k / t.k), false)
      return true
    } finally { restoring.current = false }
  }
  const rememberCamera = (mm: MapEngine) => {
    if (restoring.current || !interacted.current) return
    const { width, height } = mm.element.getBoundingClientRect()
    const state = captureViewport(mm.transform, width, height)
    if (!state) return
    camera.current = state
    if (latest.current.rememberPosition) queueState({ reading: { viewport: state } })
  }

  // Keep the element mounted when switching to the editor so existing fold
  // state survives a Markdown round trip. Recreate only for a new document or
  // explicit reload. The initial Level setting is not a live fold command.
  useEffect(() => {
    if (view !== 'mindmap') return
    const element = mapRef.current
    if (!element) return
    const initial = initializedMap.current !== element
    let optionSource = draft
    try { optionSource = patchMarkdownState(draft, { markmap: appearanceEdits.current }) }
    catch { /* Invalid frontmatter cannot be safely saved; keep rendering. */ }
    const resolved = resolveViewerOptions(optionSource, preferences, layout, nodeWidth, autoWidth)
    if (initial) { element.parseOptions={plugins:[relationAliasPlugin(undefined,()=>parserSource.current)]};element.options = { wrapWidth: autoWidth } }
    const frame = restoreFrame.current?.source === draft ? restoreFrame.current : undefined
    if (initial || renderedDraft.current !== draft) {
      if (frame) restoring.current = true
      try { parserSource.current=draft; element.markdown = draft; renderedDraft.current = draft }
      finally { if (frame) restoring.current = false }
    }
    // The element has already parsed the source and applied document options.
    // Override only the effective in-memory view through Markmap's public API.
    const mm = element.mm
    if (!mm) return
    const savedStateOnlyDraft = stateOnlyRenderDraft.current
    stateOnlyRenderDraft.current = undefined
    const skipStateOnlyRedraw = savedStateOnlyDraft === draft
    const request = layoutFitRequest.current
    const refit = request?.path === path && request.epoch === mapEpoch
    // Layout coordinates are not interchangeable. Do not persist a zoom emitted
    // while the renderer is still applying the new layout.
    const wasRestoring = restoring.current
    if (refit) restoring.current = true
    const theme=resolved.options.theme??classicTheme
    const moved=new Set<string>()
    const hybrid=!graphLayout&&showRelations&&relations.links.length>0&&(!resolved.options.layout||resolved.options.layout.name==='tree')
    const options=showStructural&&!hybrid?resolved.options:{...resolved.options,theme:{...theme,edge:{...theme.edge,render:(...args:Parameters<typeof theme.edge.render>)=>!showStructural||moved.has(args[2].target.id)?[]:theme.edge.render(...args)}}}
    try {
      if (!skipStateOnlyRedraw)
        mm.setOptions(graphLayout?{...options,layout:connectedLayout(relations.links)}:hybrid?{...options,layout:hybridLayout(relations.links,moved)}:options)
    }
    finally { restoring.current = wasRestoring }
    setWarnings(visibleWarnings([...(element.warnings ?? []), ...resolved.warnings]))
    if (frame) {
      restoring.current = true
      try { mm.setFoldedIds(frame.folded, { animate: false }) }
      finally { restoring.current = false }
      if (camera.current) restoreCamera(mm, camera.current)
      // Only bring the selected node into view when outside the viewport.
      if (editing && frame.selected) {
        restoring.current=true
        try { focusIfOutside(mm,frame.selected) } finally { restoring.current=false }
        const bounds=mm.element.getBoundingClientRect()
        const state=captureViewport(mm.transform,bounds.width,bounds.height)
        if(state)camera.current=state
      }
      restoreFrame.current = undefined
      if (initial) initializedMap.current = element
    } else if (initial) {
      initializedMap.current = element
      interacted.current = false
      applyInitialLevel(mm, initialLevel)
      if (reading.current.collapsed !== undefined) mm.setFoldedIds(reading.current.collapsed, { animate: false })
      if (refit) {
        // Fit below, after restoring the initial folds.
      } else if (camera.current) {
        // The element's initial fit has already run. ResizeObserver retries
        // when the initially hidden panel becomes measurable.
        restoreCamera(mm, camera.current)
      } else if (compact && mobilePreferences.mode === 'reading' && reading.current.collapsed === undefined) frameReading(mm)
      else fitVisibleMap(mm)
    }
    if (refit) {
      layoutFitRequest.current = undefined
      window.clearTimeout(readingTimer.current)
      camera.current = undefined
      interacted.current = true
      // setOptions computes the final layout synchronously. fit() uses those
      // bounds and its zoom events persist the new camera, including animated fit.
      // Existing folds remain intact; if the panel is hidden Markmap defers Fit.
      fitVisibleMap(mm)
    } else if (request) layoutFitRequest.current = undefined
  }, [view, draft, preferences, layout, graphLayout, showStructural, showRelations, nodeWidth, autoWidth, initialLevel, path, mapEpoch])


  // Subscribe to the public renderer events (not private SVG DOM state).
  // Arm only after interaction, so opening/fit/restore never dirties a file.
  useEffect(() => {
    if (view !== 'mindmap') return
    const element = mapRef.current
    const mm = element?.mm
    if (!element || !mm) return
    const arm = () => { interacted.current = true }
    const offZoom = mm.on('zoom', () => rememberCamera(mm))
    const offFold = mm.on('fold', () => {
      if (!interacted.current || restoring.current) return
      if (latest.current.rememberBranches && mm.foldedIds.size <= 4096)
        queueState({ reading: { collapsed: [...mm.foldedIds].sort() } })
      rememberCamera(mm)
    })
    element.addEventListener('pointerdown', arm, { passive: true })
    element.addEventListener('wheel', arm, { passive: true })
    element.addEventListener('keydown', arm)
    return () => {
      offZoom(); offFold()
      element.removeEventListener('pointerdown', arm)
      element.removeEventListener('wheel', arm)
      element.removeEventListener('keydown', arm)
    }
  }, [view, path, mapEpoch])

  // Markmap uses a shadow root; composedPath exposes the original anchor.
  // Capture before the renderer/browser can navigate to the web origin.
  useEffect(() => {
    if (view !== 'mindmap') return
    const element = mapRef.current
    if (!element) return
    const onLink = (event: MouseEvent) => {
      const anchor = event.composedPath().find((node): node is Element =>
        node instanceof Element && node.localName === 'a')
      const href = anchor?.getAttribute('href') ?? anchor?.getAttribute('xlink:href')
      if (!href) return
      if (editing) { event.preventDefault(); return }
      const target = resolveMarkdownLink(path, href)
      if (!target) return
      event.preventDefault()
      event.stopPropagation()
      if (!onOpenLink) { setFeedback('Mở file liên kết bằng nút Mở Markdown; bản nháp cục bộ không truy cập workspace.'); return }
      void Promise.resolve().then(() => onOpenLink(target)).catch(() => {
        setFeedback('Không thể mở file: ' + target)
      })
    }
    element.addEventListener('click', onLink, true)
    return () => element.removeEventListener('click', onLink, true)
  }, [view, path, onOpenLink, mapEpoch, editing])

  // Public Markmap hit test works for canvas and SVG. Selection is an external
  // pointer-transparent overlay; no private shadow DOM mutation.
  useEffect(() => {
    if (!editing || view !== 'mindmap') return
    const el = mapRef.current, mm = el?.mm
    if (!el || !mm) return
    let start: {x:number;y:number} | undefined
    let tap = true
    let longTimer:number|undefined,longSelected=false
    const stopLong=()=>{window.clearTimeout(longTimer);longTimer=undefined}
    const pointers = new Set<number>()
    const down = (e:PointerEvent) => {
      if (pointers.size === 0) { start = {x:e.clientX,y:e.clientY}; tap = true;longSelected=false }
      pointers.add(e.pointerId)
      if (pointers.size > 1){tap=false;stopLong()}
      if(e.pointerType==='touch'&&pointers.size===1){
        const item=mm.hitAt(...mm.layoutPoint(e.clientX,e.clientY))
        if((item?.kind==='node'||item?.kind==='link')&&item.nodeId){const id=item.nodeId;longTimer=window.setTimeout(()=>{
          if(tap&&pointers.size===1&&selectMultiple(id,true,true)){longSelected=true;tap=false}
        },500)}
      }
    }
    const move = (e:PointerEvent) => { if(start && !isTap(start,{x:e.clientX,y:e.clientY},!tap)){tap=false;stopLong()} }
    const up = (e:PointerEvent) => { if(pointers.has(e.pointerId)){stopLong();move(e);pointers.delete(e.pointerId)} }
    const cancel = (e:PointerEvent) => { stopLong();if(pointers.delete(e.pointerId))tap=false }
    const hit = (e:MouseEvent) => mm.hitAt(...mm.layoutPoint(e.clientX,e.clientY))
    const select = (e:MouseEvent, context = false) => {
      if (!context && !tap) { e.preventDefault();e.stopPropagation();return }
      const item = hit(e)
      if (item?.kind === 'toggle' || item?.kind === 'action') return
      if (item?.kind === 'node' || item?.kind === 'link') {
        e.preventDefault(); e.stopPropagation()
        if(!context&&item.nodeId&&groupTargetRef.current){groupTargetAction.current(item.nodeId);return}
        if(!context&&item.nodeId&&(e.ctrlKey||e.metaKey||e.shiftKey||multiModeRef.current)){selectMultiple(item.nodeId);return}
        if(!selectEditorNode(item.nodeId))return
        if (item.kind === 'link') setSelectedLink(item.href)
        if (!compact) el.focus({preventScroll:true})
      } else if (!context) selectEditorNode(undefined)
    }
    const click = (e:MouseEvent) => select(e)
    const menu = (e:MouseEvent) => { e.preventDefault();if(longSelected||multiModeRef.current)return; select(e,true); if(history.current.selected)setEditorRequest(prev=>({action:'more',sequence:(prev?.sequence??0)+1})) }
    const double = (e:MouseEvent) => {
      const item=hit(e)
      if(!tap||multiModeRef.current||multiRef.current.length>1||item?.kind!=='node')return
      e.preventDefault();e.stopPropagation(); if(!selectEditorNode(item.nodeId))return
      setEditorRequest(prev=>({action:'rename',sequence:(prev?.sequence??0)+1}))
    }
    const key = (e:KeyboardEvent) => {
      if(e.target!==el && e.composedPath().some(n=>n instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(n.tagName)))return
      if(directEdgeRef.current&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();e.stopPropagation();directKeyAction.current(directEdgeRef.current);return}
      if(e.key==='Escape'&&(directEdgeRef.current||multiModeRef.current||multiRef.current.length>1||groupTargetRef.current)){e.preventDefault();e.stopPropagation();chooseDirectEdge();changeMulti([],false);return}
      const action=editorShortcut(e,Boolean(history.current.selected))
      if(!action)return
      e.preventDefault();e.stopPropagation()
      if(action.startsWith('navigate')){
        const map=editorMapRef.current, id=history.current.selected
        if(!map)return
        if(!id){selectEditorNode(map.rootId,true);return}
        const rect=mm.screenRect(id)
        if(!rect){selectEditorNode(id,true);return}
        const candidates=map.nodes.flatMap(n=>{const box=n.ref.id!==id?mm.screenRect(n.ref.id):undefined;return box?[{id:n.ref.id,rect:box}]:[]})
        const next=directionalNode(rect,candidates,action.slice(8).toLowerCase() as Direction)
        if(next)selectEditorNode(next,true)
        return
      }
      if(action==='toggleFold'){
        const id=history.current.selected
        const node=id?editorMapRef.current?.byId.get(id):undefined
        if(!id||!node||!node.children.length)return
        const next=mm.foldedIds.has(id)?[...mm.foldedIds].filter(foldedId=>foldedId!==id):[...mm.foldedIds,id]
        mm.setFoldedIds(next,{animate:true})
        return
      }
      setEditorRequest(prev=>({action,sequence:(prev?.sequence??0)+1}))
    }
    el.addEventListener('pointerdown',down,true);el.addEventListener('pointermove',move,true);window.addEventListener('pointerup',up,true);window.addEventListener('pointercancel',cancel,true)
    el.addEventListener('click',click,true);el.addEventListener('contextmenu',menu,true);el.addEventListener('dblclick',double,true);el.addEventListener('keydown',key,true)
    return()=>{stopLong();el.removeEventListener('pointerdown',down,true);el.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',up,true);window.removeEventListener('pointercancel',cancel,true);el.removeEventListener('click',click,true);el.removeEventListener('contextmenu',menu,true);el.removeEventListener('dblclick',double,true);el.removeEventListener('keydown',key,true)}
  },[editing,view,path,mapEpoch,compact])
  useEffect(()=>{
    const el=mapRef.current, mm=el?.mm
    if(!editing||view!=='mindmap'||!el||!mm)return
    let raf=0
    const draw=()=>{
      const rect=selectedId?mm.screenRect(selectedId):undefined, base=el.getBoundingClientRect()
      const vv=window.visualViewport
      const left=Math.max(0,(vv?.offsetLeft??0)-base.left),visibleTop=Math.max(0,(vv?.offsetTop??0)-base.top)
      const right=Math.min(base.width,(vv?(vv.offsetLeft+vv.width):window.innerWidth)-base.left)
      const bottom=Math.min(base.height,(vv?(vv.offsetTop+vv.height):window.innerHeight)-base.top)
      const top=bottom-visibleTop>180?Math.max(compact?104:46,visibleTop):visibleTop
      const anchor=rect?{x:rect.x-base.x,y:rect.y-base.y,width:rect.width,height:rect.height}:undefined
      const next={anchor,viewport:{x:left,y:top,width:Math.max(0,right-left),height:Math.max(0,bottom-top)}}
      const overlay=highlightRef.current
      if(overlay){overlay.hidden=!anchor;if(anchor)Object.assign(overlay.style,{left:anchor.x+'px',top:anchor.y+'px',width:anchor.width+'px',height:anchor.height+'px'})}
      setGeometry(prev=>JSON.stringify(prev)===JSON.stringify(next)?prev:next)
    }
    const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
    const offZoom=mm.on('zoom',schedule),offFold=mm.on('fold',schedule)
    el.addEventListener('render',schedule);const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):undefined
    resize?.observe(el);window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);schedule()
    return()=>{offZoom();offFold();el.removeEventListener('render',schedule);resize?.disconnect();window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);cancelAnimationFrame(raf)}
  },[editing,view,selectedId,revision,path,mapEpoch,compact])

  // Markmap renders asynchronously. Read available fold levels from the actual
  // rendered tree, just like its native toolbar, rather than guessing from MD.
  useEffect(() => {
    if (view !== 'mindmap') return
    const element = mapRef.current
    if (!element) return
    const refreshLevels = () => setMaxFoldLevel(deepestParentLevel(element.mm?.tree))
    element.addEventListener('render', refreshLevels)
    const frame = window.requestAnimationFrame(refreshLevels)
    return () => {
      element.removeEventListener('render', refreshLevels)
      window.cancelAnimationFrame(frame)
    }
  }, [view, path, mapEpoch])

  // Defer refitting until a panel resize settles. Re-fitting on every
  // ResizeObserver callback resets user zoom/pan during mobile gestures.
  useEffect(() => {
    if (view !== 'mindmap' || typeof ResizeObserver === 'undefined') return
    const element = mapRef.current
    if (!element) return

    let fittedSize = { width: element.clientWidth, height: element.clientHeight }
    let timeout: number | undefined
    let lastInteraction = 0
    const markInteraction = () => {
      lastInteraction = Date.now()
      window.clearTimeout(timeout)
      window.clearTimeout(readingTimer.current)
    }
    const observer = new ResizeObserver(() => {
      const nextSize = { width: element.clientWidth, height: element.clientHeight }
      if (camera.current && element.mm && nextSize.width > 0 && nextSize.height > 0) {
        if (nextSize.width !== fittedSize.width || nextSize.height !== fittedSize.height) {
          restoreCamera(element.mm, camera.current)
          fittedSize = nextSize
        }
        window.clearTimeout(timeout)
        return
      }
      if (Date.now() < focusTransitionUntil.current || (compact && mobilePreferences.mode === 'reading')) {
        fittedSize = nextSize
        window.clearTimeout(timeout)
        return
      }
      if (!shouldRefitView(fittedSize, nextSize)) return
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => {
        // Do not override a zoom or pan gesture that just happened.
        if (Date.now() - lastInteraction < 500 || Date.now() < focusTransitionUntil.current) return
        const settled = { width: element.clientWidth, height: element.clientHeight }
        if (!shouldRefitView(fittedSize, settled) || !element.mm) return
        if (camera.current) restoreCamera(element.mm, camera.current)
        else fitVisibleRef.current(element.mm)
        fittedSize = settled
      }, 200)
    })
    element.addEventListener('pointerdown', markInteraction, { passive: true })
    element.addEventListener('wheel', markInteraction, { passive: true })
    observer.observe(element)
    return () => {
      window.clearTimeout(timeout)
      observer.disconnect()
      element.removeEventListener('pointerdown', markInteraction)
      element.removeEventListener('wheel', markInteraction)
    }
  }, [view, path, mapEpoch, compact, mobilePreferences.mode])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!mobileMenuRef.current?.contains(event.target as Node)) setMobileMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMobileMenuOpen(false)
      mobileMenuButtonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileMenuOpen])

  const editContext = () => ({
    selected: selectedId,
    folded: [...(restoreFrame.current?.folded ?? mapRef.current?.mm?.foldedIds ?? history.current.folded)].sort(),
  })
  const captureEditCamera = () => {
    const mm = mapRef.current?.mm
    if (!mm) return
    const size = mm.element.getBoundingClientRect()
    const state = captureViewport(mm.transform, size.width, size.height)
    if (state) camera.current = state
    window.clearTimeout(readingTimer.current)
  }
  const applyEditFrame = (frame: EditFrame, remapFolds = true) => {
    chooseDirectEdge();changeMulti([],false)
    captureEditCamera()
    restoreFrame.current = frame
    latest.current = { ...latest.current, draft: frame.source, dirty: frame.source !== latest.current.saved }
    setDraft(frame.source)
    setSelectedId(frame.selected)
    setRevision(history.revision)
    if (remapFolds && latest.current.rememberBranches && frame.folded.length <= 4096)
      queueState({ reading: { collapsed: [...frame.folded] } })
  }
  const revealRelations=()=>{setShowRelations(true);if(reading.current.hideRelations)queueState({reading:{hideRelations:null}})}
  const openRelations=(edge?:string)=>{
    if(directForm.current||!allowLeaveForm())return
    chooseDirectEdge();setRelationEdge(edge);setRelationPanel(true);revealRelations()
  }
  const runRelationCommand=(command:RelationCommand)=>{
    if(!editing||directForm.current||writing.current||saving||history.revision!==revision||history.current.source!==latest.current.draft)return false
    if(!allowLeaveForm()||history.revision!==revision)return false
    try{
      const map=buildNodeSourceMap(history.current.source,history.revision)
      const source=changeRelation(map,command)
      if(source===map.source)return true
      history.context(editContext())
      const frame:EditFrame={...history.current,source}
      history.commit(frame);applyEditFrame(frame,false)
      // Preserve current zoom/pan; layout updates still run normally.
      return true
    }catch(error){setFeedback('Không thể sửa liên kết: '+String(error));return false}
  }
  const openDirectEdge=(id:string)=>{
    if(directForm.current||!allowLeaveForm())return
    if(!selectEditorNode(undefined))return
    setRelationPanel(false);chooseDirectEdge(id);revealRelations();mapRef.current?.focus({preventScroll:true})
  }
  const directSnapshot=(rev:number)=>{
    const map=editorMapRef.current
    if(writing.current||latest.current.editing!==true||formActive.current||!map||map.revision!==rev||rev!==history.revision||map.source!==history.current.source||map.source!==latest.current.draft)
      throw Error('Bản nháp đã đổi hoặc đang sửa/lưu.')
    return map
  }
  const canStartMarquee=()=>!writing.current&&!formActive.current&&!directForm.current&&!dragSession.current&&!groupTargetRef.current
  const selectMarquee=(ids:string[],additive:boolean)=>{
    if(!canStartMarquee())return
    const next=[...new Set([...(additive?(multiRef.current.length?multiRef.current:history.current.selected?[history.current.selected]:[]):[]),...ids])]
    if(next.length>500){setFeedback('Chọn tối đa 500 node trong một lần.');return}
    if(selectEditorNode(next.at(-1),false,true))changeMulti(next,true)
  }
  const toggleMarquee=()=>{if(canStartMarquee())setMarqueeMode(v=>!v)}
  const panNearEdge=(x:number,y:number)=>{
    const el=mapRef.current,mm=el?.mm
    if(!el||!mm)return false
    const b=el.getBoundingClientRect(),v=window.visualViewport
    const left=Math.max(b.left,v?.offsetLeft??0),top=Math.max(b.top+(compact?104:44),v?.offsetTop??0)
    const right=Math.min(b.right,v?v.offsetLeft+v.width:window.innerWidth),bottom=Math.min(b.bottom,v?v.offsetTop+v.height:window.innerHeight)
    const d=edgePanDelta({x,y},{x:left,y:top,width:right-left,height:bottom-top})
    const t=mm.transform
    if(!d.x&&!d.y||!Number.isFinite(t.k)||t.k<=0)return false
    mm.zoomTo(t.translate(d.x/t.k,d.y/t.k),false)
    return true
  }
  const beginConnection=(gesture:ConnectionGesture,rev:number)=>{
    try{
      if(directForm.current||dragSession.current)return false
      const map=directSnapshot(rev),state=readRelations(map.source,map)
      if(state.warning)throw Error(state.warning)
      if(gesture.kind==='connect'&&gesture.sources.some(id=>!map.byId.get(id)?.label))throw Error('Node nguồn không hợp lệ.')
      if(gesture.kind==='endpoint'&&!state.links.some(e=>e.id===gesture.id))throw Error('Liên kết đã đổi.')
      setRelationPanel(false);revealRelations();return true
    }catch(error){setFeedback('Không thể nối: '+String(error));return false}
  }
  const connectionTarget=(x:number,y:number,gesture:ConnectionGesture):ConnectionDrop=>{
    const el=mapRef.current,mm=el?.mm,map=editorMapRef.current
    if(!el||!mm||!map)return {kind:'invalid'}
    const b=el.getBoundingClientRect(),v=window.visualViewport
    const left=Math.max(b.left,v?.offsetLeft??0),top=Math.max(b.top+(compact?104:44),v?.offsetTop??0)
    const right=Math.min(b.right,v?v.offsetLeft+v.width:window.innerWidth),bottom=Math.min(b.bottom,v?v.offsetTop+v.height:window.innerHeight)
    if(x<left||x>right||y<top||y>bottom)return {kind:'invalid'}
    const item=mm.hitAt(...mm.layoutPoint(x,y))
    if(!item)return gesture.kind==='connect'?{kind:'empty'}:{kind:'invalid'}
    if(item.kind!=='node'&&item.kind!=='link')return {kind:'invalid'}
    const id=item.nodeId;if(!id)return {kind:'invalid'}
    const rect=mm.screenRect(id)
    if(!rect||!map.byId.get(id)?.label)return {kind:'invalid'}
    if(gesture.kind==='connect'&&gesture.sources.includes(id))return {kind:'invalid'}
    if(gesture.kind==='endpoint'){
      const state=relations,edge=state.links.find(e=>e.id===gesture.id)
      if(!edge||id===edge[gesture.end==='source'?'target':'source'])return {kind:'invalid'}
      const a=gesture.end==='source'?id:edge.source,b=gesture.end==='target'?id:edge.target
      if(state.links.some(e=>e.id!==edge.id&&e.source===a&&e.target===b))return {kind:'invalid'}
    }
    return {kind:'node',id,rect:{x:rect.x-b.left,y:rect.y-b.top,width:rect.width,height:rect.height}}
  }
  const commitConnection=(request:ConnectRequest,rev:number)=>{
    try{
      const map=directSnapshot(rev)
      history.context(editContext())
      const frame=connectNodes(map,request,history.current.folded)
      if(frame.source===map.source){selectEditorNode(frame.selected,true);return true}
      history.commit(frame);applyEditFrame(frame,true)
      revealRelations()
      // Preserve current zoom/pan; layout updates still run normally.
      setFeedback('Đã nối '+request.sources.length+' node.');return true
    }catch(error){setFeedback('Không thể nối: '+String(error));return false}
  }
  const runGroup=(action:GroupAction,target?:string)=>{
    try{
      if(directForm.current||dragSession.current)return false
      const map=directSnapshot(history.revision),ids=[...multiRef.current]
      if(action==='delete'&&!window.confirm('Xóa '+ids.length+' node đã chọn và nhánh con? Có thể hoàn tác.'))return false
      history.context(editContext())
      const frame=changeGroup(map,ids,action,history.current.folded,target)
      if(frame.source!==map.source){history.commit(frame);applyEditFrame(frame)}
      chooseGroupTarget()
      setFeedback('Đã cập nhật nhóm node.');return true
    }catch(error){setFeedback('Không thể thao tác nhóm: '+String(error));return false}
  }
  groupTargetAction.current=id=>{
    const mode=groupTargetRef.current
    if(mode==='connect'){if(commitConnection({sources:[...multiRef.current],target:id},history.revision))chooseGroupTarget()}
    else if(mode==='move')runGroup('move',id)
  }
  const commitEndpoint=(gesture:Extract<ConnectionGesture,{kind:'endpoint'}>,rev:number,target:string)=>{
    try{
      const map=directSnapshot(rev),edge=readRelations(map.source,map).links.find(e=>e.id===gesture.id)
      if(!edge)throw Error('Liên kết đã đổi.')
      const source=retargetRelation(map,gesture.id,gesture.end,target)
      if(source===map.source)return true
      history.context(editContext())
      const frame={...history.current,source}
      history.commit(frame);applyEditFrame(frame,false)
      const next=buildNodeSourceMap(source,history.revision)
      const from=gesture.end==='source'?target:edge.source,to=gesture.end==='target'?target:edge.target
      chooseDirectEdge(readRelations(source,next).links.find(e=>e.source===from&&e.target===to)?.id)
      // Preserve current zoom/pan; layout updates still run normally.
      return true
    }catch(error){setFeedback('Không thể đổi đầu nối: '+String(error));return false}
  }
  const updateDirectEdge=(id:string,appearance:RelationAppearance)=>{
    const edge=relations.links.find(e=>e.id===id)
    if(!edge)return false
    if(runRelationCommand({kind:'upsert',id,from:edge.source,to:edge.target,appearance})){
      const next=buildNodeSourceMap(history.current.source,history.revision)
      chooseDirectEdge(readRelations(next.source,next).links.find(e=>e.source===edge.source&&e.target===edge.target)?.id)
      return true
    }
    return false
  }
  const deleteDirectEdge=(id:string)=>{if(runRelationCommand({kind:'delete',id}))chooseDirectEdge()}
  directKeyAction.current=deleteDirectEdge
  const runNodeCommand = (ref: NodeRef, command: NodeCommand) => {
    if (directForm.current || writing.current || saving || history.current.source !== latest.current.draft || ref.revision !== history.revision) {
      setFeedback('Không thể chỉnh sửa: bản nháp đã thay đổi hoặc đang ghi file.')
      return false
    }
    try {
      const snapshot = buildNodeSourceMap(history.current.source, history.revision)
      const result = executeNodeCommand(snapshot, history.current.source, history.revision, ref, command)
      if (!result.ok) { setFeedback('Không thể chỉnh sửa: ' + result.message); return false }
      if (!result.patches.length) return true
      history.context(editContext())
      const frame = frameForCommand(result, history.current.folded)
      frame.source=remapRelations(snapshot,result)
      history.commit(frame)
      applyEditFrame(frame)
      return true
    } catch (error) {
      setFeedback('Không thể chỉnh sửa: ' + (error instanceof Error ? error.message : String(error)))
      return false
    }
  }
  const captureEditorBranch = (ref:NodeRef,mode:'copy'|'cut') => {
    if(directForm.current||writing.current||saving||ref.revision!==history.revision||history.current.source!==latest.current.draft)return false
    try{
      const map=buildNodeSourceMap(history.current.source,history.revision), clip=captureBranch(map,ref,mode)
      if(!clip){setFeedback('Không thể sao chép/cắt: nhánh chứa cấu trúc chưa hỗ trợ.');return false}
      setBranchClipboard(clip);setFeedback(mode==='cut'?'Đã cắt nhánh; chọn node đích và nhấn Ctrl+V để dán.':'Đã sao chép nhánh; chọn node đích và nhấn Ctrl+V để dán.');return true
    }catch(error){setFeedback('Không thể sao chép/cắt: '+String(error));return false}
  }
  const runAdvancedCommand = (ref:NodeRef,action:AdvancedAction) => {
    if(directForm.current||writing.current||saving||ref.revision!==history.revision||history.current.source!==latest.current.draft){setFeedback('Không thể chỉnh sửa: bản nháp đã đổi hoặc đang ghi file.');return false}
    try{
      const map=buildNodeSourceMap(history.current.source,history.revision)
      const result=advancedNodeCommand(map,map.source,map.revision,ref,action,branchClipboard)
      if(!result.ok){setFeedback('Không thể chỉnh sửa: '+result.message);return false}
      if(result.markdown!==map.source){
        history.context(editContext())
        const frame=frameForCommand(result,history.current.folded)
        frame.source=remapRelations(map,result)
        history.commit(frame);applyEditFrame(frame)
      }else selectEditorNode(result.selection.id)
      if(branchClipboard?.mode==='cut'&&(action==='pasteChild'||action==='pasteSibling'))setBranchClipboard(undefined)
      return true
    }catch(error){setFeedback('Không thể chỉnh sửa: '+String(error));return false}
  }
  const commitBranchMove=(map:ReturnType<typeof buildNodeSourceMap>,result:ReturnType<typeof moveBranchTo>)=>{
    if(!result.ok){setFeedback('Không thể di chuyển: '+result.message);return false}
    if(!result.patches.length)return true
    history.context(editContext())
    const frame=frameForCommand(result,history.current.folded)
    try{frame.source=remapRelations(map,result)}catch(error){setFeedback('Không thể cập nhật liên kết: '+String(error));return false}
    history.commit(frame);applyEditFrame(frame);return true
  }
  const moveBranchByKeyboard=(from:NodeRef,to:NodeRef,position:'before'|'child'|'after')=>{
    if(directForm.current||writing.current||saving||formActive.current||rawBuffer!==undefined||history.current.source!==latest.current.draft){setFeedback('Không thể di chuyển lúc đang sửa hoặc lưu.');return false}
    const map=editorMapRef.current
    if(!map||map.source!==history.current.source||map.revision!==history.revision||from.revision!==map.revision||to.revision!==map.revision){setFeedback('Không thể di chuyển: bản nháp đã đổi.');return false}
    try{return commitBranchMove(map,moveBranchTo(map,map.source,map.revision,from,to,position))}
    catch(error){setFeedback('Không thể di chuyển nhánh: '+String(error));return false}
  }
  const beginBranchDrag=(ref:NodeRef)=>{
    if(directForm.current||writing.current||saving||formActive.current||ref.revision!==history.revision)return false
    try{
      const map=editorMapRef.current
      if(!map||map.source!==history.current.source||map.revision!==history.revision||!captureBranch(map,ref,'cut')){
        setFeedback('Không thể kéo: nhánh không có phạm vi Markdown an toàn.');return false
      }
      dragSession.current={map,from:ref};return true
    }catch(error){setFeedback('Không thể kéo nhánh: '+String(error));return false}
  }
  const previewBranchDrop=(x:number,y:number)=>{
    const session=dragSession.current,el=mapRef.current,mm=el?.mm
    if(!session||!el||!mm)return
    const base=el.getBoundingClientRect(),point={x:x-base.x,y:y-base.y}
    if(session.map.revision!==history.revision||session.map.source!==history.current.source){
      session.result=undefined;setDragPreview({valid:false,point,message:'Bản nháp đã đổi'});return
    }
    const item=mm.hitAt(...mm.layoutPoint(x,y))
    const node=item?.nodeId?session.map.byId.get(item.nodeId):undefined
    const box=node?mm.screenRect(node.ref.id):undefined
    if(!node||!box||x<base.left||x>base.right||y<base.top||y>base.bottom||x<box.x||x>box.x+box.width||y<box.y||y>box.y+box.height){
      session.key=undefined;session.result=undefined
      setDragPreview({valid:false,point,message:'Kéo đến một node đích'});return
    }
    const position=dropPosition(box,y),key=node.ref.id+':'+position
    // Full validation once per destination/zone, not every pointer pixel.
    if(session.key!==key){
      session.key=key
      try{session.result=moveBranchTo(session.map,session.map.source,session.map.revision,session.from,node.ref,position)}
      catch(error){session.result={ok:false,code:'invalid-drop',message:error instanceof Error?error.message:String(error)}}
    }
    const valid=Boolean(session.result?.ok)
    setDragPreview({valid,point,rect:{x:box.x-base.x,y:box.y-base.y,width:box.width,height:box.height},position,
      message:valid?(position==='child'?'Thả để làm node con':position==='before'?'Thả để đặt trước':'Thả để đặt sau'):'Không thể đặt tại đây'})
  }
  const finishBranchDrag=(cancelled:boolean,x?:number,y?:number)=>{
    const session=dragSession.current
    if(!session)return
    if(!cancelled&&x!==undefined&&y!==undefined)previewBranchDrop(x,y)
    const result=session.result
    dragSession.current=undefined;setDragPreview(undefined)
    if(cancelled)return
    if(writing.current||saving||session.map.revision!==history.revision||session.map.source!==history.current.source){
      setFeedback('Không thể di chuyển: bản nháp đã đổi.');return
    }
    if(!result){return}
    commitBranchMove(session.map,result)
  }
  const rawEdit = (source: string) => {
    if(writing.current||saving)return
    if(props.sidecarMode){
      const raw=source
      try{source=editCleanMarkdown(history.current.source,source);setRawBuffer(undefined);if(rawBuffer!==undefined)setFeedback('')}
      catch(error){setRawBuffer(raw);setFeedback('Bản nháp YAML chưa hợp lệ; sửa tiếp hoặc xuất Markdown nháp: '+String(error));return}
    }
    if (source === history.current.source) return
    // Raw input may temporarily be invalid Markdown. Keep native textarea
    // editing semantics, clear unsafe selection and retain the prior fold IDs
    // until the next render filters them.
    history.context(editContext())
    const frame = { source, folded: history.current.folded }
    history.commit(frame, 'raw')
    applyEditFrame(frame, false)
  }
  const historyAction = (action: 'undo' | 'redo') => {
    if (directForm.current || writing.current || saving) return
    if(rawBuffer!==undefined){if(action==='undo'){setRawBuffer(undefined);setFeedback('Đã trở lại bản nháp hợp lệ gần nhất.')}return}
    history.context(editContext())
    const frame = history[action]()
    if (frame) applyEditFrame(frame)
  }

  const save = async () => {
    if(directForm.current){setFeedback('Hoàn tất hoặc hủy node kết quả trước khi lưu.');return}
    if(rawBuffer!==undefined){setFeedback('Hoàn tất chỉnh sửa YAML trước khi lưu cặp file.');return}
    if(formActive.current&&!allowLeaveForm())return
    const {draft,saved,baseline,dirty,autoPersist}=latest.current
    if (!onSave || !dirty || saving || writing.current) return
    if (baseline === undefined) {
      setFeedback('Không có phiên bản gốc an toàn để ghi. Hãy tải lại file.')
      return
    }
    const captured = pending.current
    const prepared = prepareEditorSave(saved,draft,captured,autoPersist)
    pending.current = {}
    writing.current = true
    setSaving(true)
    setFeedback('')
    try {
      const nextMtime = await onSave(prepared.source, baseline)
      pending.current = mergeStatePatch(prepared.remaining,reconcileStatePatch(saved,draft,pending.current))
      if(prepared.applied) {
        syncHistory(prepared.source,prepared.applied)
        if(renderedDraft.current===draft)renderedDraft.current=prepared.source
        if(restoreFrame.current?.source===draft)restoreFrame.current={...restoreFrame.current,source:prepared.source}
        setDraft(prepared.source)
      }
      setSaved(prepared.source)
      setBaseline(nextMtime)
      // Explicit YAML edits win over captured and newly queued state.
      appearanceEdits.current = { ...pending.current.markmap }
      blocked.current = false
      let effective = prepared.source
      try { effective = patchMarkdownState(prepared.source, pending.current) }
      catch { /* Keep the explicit Markdown save; autosave will report invalid YAML. */ }
      const nextState = readDocumentState(effective)
      const appearance = savedAppearance(nextState.markmap)
      setLayout(appearance.layout)
      setGraphLayout(nextState.reading.graphLayout===true)
      setShowRelations(nextState.reading.hideRelations!==true);setShowStructural(nextState.reading.hideStructural!==true)
      setNodeWidth(appearance.width)
      setPreferences(appearance.preferences)
      if (JSON.stringify(readDocumentState(saved).reading) !== JSON.stringify(readDocumentState(draft).reading)) {
        reading.current = nextState.reading
        camera.current = nextState.reading.viewport
        setInitialLevel(nextState.reading.level ?? readInitialLevel())
        setMobilePreferences(previous => ({ ...previous, mode: nextState.reading.mode ?? readMobilePreferences().mode }))
        restoreFrame.current=undefined
        setMapEpoch(epoch => epoch + 1)
      }
      latest.current = { ...latest.current, draft: prepared.source, saved: prepared.source, baseline: nextMtime, dirty: false }
      setStateStatus(hasPending() ? 'pending' : 'saved')
      setFeedback(prepared.warning?'Đã lưu Markdown gốc; chưa gộp cấu hình: '+prepared.warning:'Đã lưu Markdown.')
    } catch (error) {
      pending.current=mergeStatePatch(captured,pending.current)
      setStateStatus('error')
      setFeedback('Không thể lưu: ' + (error instanceof Error ? error.message : String(error)) + '. Bản nháp vẫn còn; dùng MD ↓ để xuất bản sao trước khi nạp lại.')
    } finally {
      writing.current = false
      setSaving(false)
      schedule()
    }
  }

  const exportImage = async (kind: 'svg' | 'png') => {
    const mm = mapRef.current?.mm
    const result = mm?.result
    if (!result) {
      setFeedback('Chuyển sang Mindmap và đợi sơ đồ hiển thị trước khi xuất ảnh.')
      return
    }
    const scheme = exportScheme(mm?.options.colorScheme, window.matchMedia('(prefers-color-scheme: dark)').matches)
    const exportResult=withRelations(result,showRelations?relations.links:[],scheme)
    setBusyExport(true)
    setFeedback('')
    try {
      if (kind === 'svg') {
        download(new Blob([toSVGString(exportResult, { colorScheme: scheme })], { type: 'image/svg+xml;charset=utf-8' }), fileStem(path) + '.svg')
      } else {
        const { png, reduced } = await exportAdaptivePng<unknown>(exportResult.bounds, scheme, options => toPNG(exportResult, options))
        if (png instanceof Blob) {
          download(png, fileStem(path) + '.png')
        } else if (png instanceof Uint8Array || png instanceof ArrayBuffer) {
          download(new Blob([png as BlobPart], { type: 'image/png' }), fileStem(path) + '.png')
        } else if (typeof png === 'string' && png.startsWith('data:image/png')) {
          const data = await fetch(png).then(r => r.blob())
          download(data, fileStem(path) + '.png')
        } else {
          throw new Error('Định dạng PNG không được hỗ trợ trong trình duyệt này.')
        }
        if (reduced) setFeedback('Đã giảm độ phân giải PNG. Dùng SVG nếu cần ảnh nét hơn.')
      }
    } catch (error) {
      setFeedback('Không thể xuất ảnh: ' + (error instanceof Error ? error.message : String(error)) + (kind === 'png' ? '. Hãy thử xuất SVG hoặc gập bớt nhánh.' : ''))
    } finally {
      setBusyExport(false)
    }
  }

  const button = (
    label: string,
    action: () => void,
    pressed?: boolean,
    disabled?: boolean,
    extra: Record<string, unknown> = {},
  ) => h('button', {
    type: 'button',
    onClick: action,
    ...(pressed === undefined ? {} : { 'aria-pressed': pressed }),
    disabled,
    ...extra,
  }, label)

  const toggleFocus = () => {
    focusTransitionUntil.current = Date.now() + 900
    window.clearTimeout(readingTimer.current)
    setMobileMenuOpen(false)
    setFocusMode(value => !value)
    setControlsVisible(true)
    window.requestAnimationFrame(() => focusButtonRef.current?.focus())
  }
  const switchView = (next: 'mindmap' | 'markdown') => {
    if(directForm.current)return
    if(next==='mindmap'&&rawBuffer!==undefined){setFeedback('Hoàn tất chỉnh sửa YAML trước khi mở sơ đồ.');return}
    if(!allowLeaveForm())return
    formActive.current=false
    history.breakGroup()
    setMobileMenuOpen(false)
    if (next === 'markdown' && focusMode) {
      focusTransitionUntil.current = Date.now() + 900
      setFocusMode(false)
    }
    if(next==='markdown') setEditing(false)
    setView(next)
  }
  const selectReadingMode = (mode: MobileView) => {
    setMobilePreferences(previous => ({ ...previous, mode }))
    queueState({ reading: { mode } })
    interacted.current = true
    setMobileMenuOpen(false)
    const mm = mapRef.current?.mm
    if (!mm) return
    window.clearTimeout(readingTimer.current)
    if (mode === 'reading') frameReading(mm)
    else fitVisibleMap(mm)
  }
  const changeLayout = (value: string) => {
    if (value === (graphLayout?'graph':layout)) return
    const patch = value==='graph'?{reading:{graphLayout:true,viewport:null}}:layoutSelectionPatch(value)
    if (!patch) return
    window.clearTimeout(readingTimer.current)
    camera.current = undefined
    layoutFitRequest.current = { path, epoch: mapEpoch }
    setGraphLayout(value==='graph')
    if(value!=='graph')setLayout(value as typeof layout)
    // Keep the compatible Markmap layout as fallback for other readers.
    queueState({...patch,reading:{...patch.reading,graphLayout:value==='graph'?true:null}})
    setMobileMenuOpen(false)
  }
  const layoutSelect = () => h('select', {
    'aria-label': 'Bố cục sơ đồ',
    title: 'Bố cục sơ đồ',
    value: graphLayout?'graph':layout,
    onChange: (e: { target: { value: string } }) => changeLayout(e.target.value),
  },
    h('option', { value: 'document' }, 'Theo file / mặc định'),
    h('option', { value: 'tree' }, 'Tree'),
    h('option', { value: 'two-sided' }, 'Two-sided'),
    h('option', { value: 'org-chart' }, 'Org chart'),
    h('option', { value: 'graph' }, 'Connected graph (thử nghiệm)'),
  )
  const nodeWidthSelect = () => h('select', {
    'aria-label': 'Chiều rộng node',
    title: 'Chiều rộng node',
    value: nodeWidth,
    onChange: (event: { target: { value: string } }) => {
      const value = event.target.value
      setNodeWidth(value)
      queueState({ markmap: { wrapWidth: value === 'auto' ? null : Number(value) } })
    },
  },
    h('option', { value: 'auto' }, 'Width: Auto'),
    h('option', { value: '180' }, 'Compact (180px)'),
    h('option', { value: '280' }, 'Normal (280px)'),
    h('option', { value: '400' }, 'Wide (400px)'),
    h('option', { value: '0' }, 'Unlimited'),
  )
  const selectPreference = (key: keyof ViewerPreferences, label: string, options: [string, string][]) =>
    h('label', { key }, label,
      h('select', {
        'aria-label': label,
        value: preferences[key],
        onChange: (event: { target: { value: string } }) => {
          const value = event.target.value
          setPreferences(previous => ({ ...previous, [key]: value }))
          queueState({ markmap: preferencePatch(key, value) })
        },
      }, h('option', { value: 'document' }, 'Theo file / mặc định'),
      ...options.map(([value, text]) => h('option', { key: value, value }, text))),
    )
  const setOpeningLevel = (value: InitialLevel) => {
    if (!initialLevels.includes(value)) return
    setInitialLevel(value)
    queueState({ reading: { level: value === 'document' ? null : value } })
  }
  const appearanceControls = () => h('div', { style: { display: 'grid', gap: 7 } },
    h('p',{className:'dsh-mindmap-settings-note'},props.sidecarMode?'Nội dung Markdown thuần · cấu hình JSON đi kèm.':'Định dạng cấu hình inline cũ.'),
    button('Xuất cặp MD + JSON',()=>exportPair('both'),undefined,saving),
    button('Xuất JSON cấu hình',()=>exportPair('json'),undefined,saving),
    props.onImportSidecar?button('Nhập JSON cấu hình',()=>localAction(props.onImportSidecar,true),undefined,saving):null,
    props.onMigrate?button('Tách cấu hình sang JSON',()=>{void migrateStorage()},undefined,saving||dirty):null,
    h('label',null,h('input',{type:'checkbox',checked:showRelations,onChange:(e:{target:{checked:boolean}})=>{setShowRelations(e.target.checked);if(!e.target.checked)chooseDirectEdge();queueState({reading:{hideRelations:e.target.checked?null:true}})}}),'Hiện quan hệ logic'),
    h('label',null,h('input',{type:'checkbox',checked:showStructural,onChange:(e:{target:{checked:boolean}})=>{setShowStructural(e.target.checked);queueState({reading:{hideStructural:e.target.checked?null:true}})}}),'Hiện đường phân cấp'),
    h('p', { className: 'dsh-mindmap-settings-note' }, props.sidecarMode?'Cấu hình được lưu vào JSON nếu file có quyền ghi. Markdown không thay đổi.':'Tùy chỉnh được lưu ở frontmatter của định dạng cũ.'),
    selectPreference('theme', 'Theme', [['classic', 'Classic'], ['cards', 'Cards'], ['minimal', 'Minimal']]),
    selectPreference('scheme', 'Chế độ màu', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto (hệ thống)']]),
    selectPreference('palette', 'Màu nhánh (Classic/Cards)', [['ocean', 'Ocean'], ['contrast', 'Contrast'], ['mono', 'Một màu']]),
    selectPreference('colorDepth', 'Độ sâu màu (gốc = 1)', [['0', 'Không giới hạn'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]),
    h('p', { className: 'dsh-mindmap-settings-note' }, 'Minimal không dùng bảng màu nhánh. Các node sâu hơn kế thừa màu của cấp đã chọn.'),
    selectPreference('levelGap', 'Khoảng cách cấp', [['40', 'Gọn (40px)'], ['80', 'Chuẩn (80px)'], ['120', 'Rộng (120px)']]),
    selectPreference('siblingGap', 'Khoảng cách nhánh cùng cấp', [['2', 'Gọn (2px)'], ['5', 'Chuẩn (5px)'], ['12', 'Rộng (12px)']]),
    h('p', { className: 'dsh-mindmap-settings-note' }, 'Org chart dùng khoảng cách cùng cấp gấp 3 lần. Connected graph xếp cột theo liên kết một chiều, bỏ ràng buộc vòng lặp; sơ đồ rất lớn tự dùng Tree.'),
    h('label', null, 'Level khi mở (gốc = 0)',
      h('select', {
        'aria-label': 'Level khi mở hoặc nạp lại file',
        value: initialLevel,
        onChange: (event: { target: { value: string } }) => setOpeningLevel(event.target.value as InitialLevel),
      }, ...initialLevels.map(level => h('option', { key: level, value: level },
        level === 'document' ? 'Theo file' : level === 'all' ? 'Mở tất cả' : 'Level ' + level))),
    ),
    h('p', { className: 'dsh-mindmap-settings-note' }, 'Ghi nhớ trong file; áp dụng lần mở tiếp theo nếu không có trạng thái nhánh đã lưu. Dùng nút Level để gập ngay.'),
    selectPreference('viewport', 'Fit / Zoom', [['compact', 'Panel nhỏ (padding 12px)'], ['large', 'Map lớn (padding 24px)']]),
    h('p', { className: 'dsh-mindmap-settings-note' }, 'Preset chỉ giới hạn zoom tương tác; Fit vẫn có thể thu nhỏ hơn để hiện toàn bộ sơ đồ.'),
    h('hr'),
    h('label', null, h('input', { type: 'checkbox', checked: autoPersist, disabled: !props.onPersistState,
      onChange: (e: { target: { checked: boolean } }) => setAutoPersist(e.target.checked) }), props.sidecarMode?' Tự động lưu cấu hình vào JSON':' Tự động lưu cấu hình vào MD'),
    h('label', null, h('input', { type: 'checkbox', checked: rememberPosition,
      onChange: (e: { target: { checked: boolean } }) => {
        setRememberPosition(e.target.checked)
        if (!e.target.checked) queueState({ reading: { viewport: null } })
        else {
          const mm = mapRef.current?.mm
          if (mm) {
            const size = mm.element.getBoundingClientRect()
            const state = captureViewport(mm.transform, size.width, size.height)
            if (state) queueState({ reading: { viewport: state } })
          }
        }
      } }), ' Ghi nhớ zoom và vị trí đọc'),
    h('label', null, h('input', { type: 'checkbox', checked: rememberBranches,
      onChange: (e: { target: { checked: boolean } }) => {
        setRememberBranches(e.target.checked)
        if (!e.target.checked) queueState({ reading: { collapsed: null } })
        else {
          const mm = mapRef.current?.mm
          if (mm && mm.foldedIds.size <= 4096) queueState({ reading: { collapsed: [...mm.foldedIds].sort() } })
        }
      } }), ' Ghi nhớ nhánh đóng/mở'),
    h('p', { role: 'status', className: 'dsh-mindmap-settings-note' },
      !props.onPersistState ? 'Chỉ đọc file gốc — xuất cặp MD + JSON để lưu cấu hình.' :
      dirty ? 'Tạm dừng lưu cấu hình khi có bản nháp Markdown.' :
      editing ? 'Tạm dừng tự lưu cấu hình trong chế độ sửa node.' :
      !autoPersist ? 'Tự động lưu đã tắt.' :
      stateStatus === 'error' ? 'Lỗi lưu cấu hình — kiểm tra phiên bản file.' :
      stateStatus === 'saving' ? 'Đang lưu cấu hình…' :
      stateStatus === 'pending' ? 'Chờ lưu cấu hình…' :
      stateStatus === 'saved' ? (props.sidecarMode?'Đã lưu cấu hình vào JSON.':'Đã lưu cấu hình vào MD.') : 'Tự động lưu cấu hình đang bật.'),
    props.onPersistState ? button('Lưu cấu hình ngay', () => { void flushRef.current(true) }, undefined,
      saving || dirty || editing || !hasPending() || blocked.current) : null,
    button('Xóa cấu hình hiển thị đã lưu', () => {
      if (!window.confirm('Xóa các tùy chọn Markmap được quản lý và trạng thái đọc của file này?')) return
      setPreferences(defaultPreferences)
      setLayout('document')
      setGraphLayout(false);setShowRelations(true);setShowStructural(true)
      setNodeWidth('auto')
      setInitialLevel('document')
      setMobilePreferences(previous => ({ ...previous, mode: readMobilePreferences().mode }))
      queueState({ markmap: { wrapWidth: null, layout: null, theme: null, colorScheme: null, color: null,
        colorDepth: null, levelGap: null, siblingGap: null, fitPadding: null, fitMaxScale: null, minScale: null, maxScale: null },
        reading: { viewport: null, collapsed: null, level: null, mode: null, graphLayout:null } })
      camera.current = undefined
      interacted.current = false
      setMapEpoch(epoch => epoch + 1)
    }),
  )
  const optionsButton = () => h('button', {
    type: 'button', ref: mobileMenuButtonRef,
    'aria-label': 'Tùy chọn sơ đồ',
    'aria-expanded': mobileMenuOpen, 'aria-haspopup': 'true',
    onClick: () => setMobileMenuOpen(open => !open),
  }, compact ? '⋯' : 'Tùy chỉnh')

  const reload = async () => {
    if (directForm.current || writing.current || !allowLeaveForm()) return
    if (latest.current.dirty && !window.confirm('Bỏ các thay đổi chưa lưu và nạp lại?')) return
    if (!latest.current.dirty && !blocked.current) await flushRef.current()
    if (hasPending() && !window.confirm('Còn cấu hình chưa ghi vào file. Bỏ cấu hình chưa lưu và nạp lại?')) return
    window.clearTimeout(pendingTimer.current)
    pending.current = {}
    firstPendingAt.current = undefined
    appearanceEdits.current = {}
    blocked.current = false
    setStateStatus('idle')
    setMobileMenuOpen(false)
    setFeedback('')
    const source = latest.current.saved
    const next = readDocumentState(source)
    const appearance = savedAppearance(next.markmap)
    reading.current = next.reading
    setGraphLayout(next.reading.graphLayout===true)
    setShowRelations(next.reading.hideRelations!==true);setShowStructural(next.reading.hideStructural!==true)
    camera.current = next.reading.viewport
    setPreferences(appearance.preferences)
    setLayout(appearance.layout)
    setNodeWidth(appearance.width)
    setInitialLevel(next.reading.level ?? readInitialLevel())
    setMobilePreferences(previous => ({ ...previous, mode: next.reading.mode ?? readMobilePreferences().mode }))
    formActive.current=false
    setBranchClipboard(undefined)
    history.reset({ source, folded: next.reading.collapsed ?? [] })
    setRevision(history.revision)
    setSelectedId(undefined)
    restoreFrame.current = undefined
    setDraft(source)
    setRawBuffer(undefined)
    setMapEpoch(epoch => epoch + 1)
    onReload?.()
  }
  const exportPair=(kind:'both'|'md'|'json')=>{
    if(directForm.current){setFeedback('Hoàn tất hoặc hủy node kết quả trước khi xuất.');return}
    if(formActive.current&&!allowLeaveForm())return
    const {draft,saved}=latest.current
    try{
      if(rawBuffer!==undefined){
        if(kind!=='md')throw Error('Bản nháp YAML chưa hợp lệ; chỉ có thể xuất Markdown nháp.')
        download(new Blob([rawBuffer],{type:'text/markdown;charset=utf-8'}),fileStem(path)+'.draft.md')
        setFeedback('Đã yêu cầu tải bản nháp chưa hợp lệ; JSON không thay đổi.');return
      }
      const prepared=prepareEditorSave(saved,draft,pending.current,true)
      if(prepared.warning)throw Error(prepared.warning)
      const pair=splitMindmap(prepared.source)
      const name=path.split(/[\\/]/).pop()??'mindmap.mindmap.md'
      const mdName=props.sidecarMode||/\.mindmap\.(md|markdown)$/i.test(name)?name:fileStem(path)+'.mindmap.md'
      if(kind!=='json')download(new Blob([pair.markdown],{type:'text/markdown;charset=utf-8'}),mdName)
      if(kind!=='md')download(new Blob([serializeSidecar({version:1,current:pair.record})],{type:'application/json;charset=utf-8'}),sidecarPath(mdName))
      setFeedback(kind==='both'?'Đã yêu cầu tải hai file. Nếu trình duyệt chặn file thứ hai, chọn Xuất JSON cấu hình.':kind==='md'?'Đã yêu cầu tải Markdown thuần. Xuất thêm JSON để giữ liên kết.':'Đã yêu cầu tải JSON cấu hình.')
    }catch(error){setFeedback('Không thể tách cấu hình: '+String(error)+'. File gốc không bị thay đổi.')}
  }
  const migrateStorage=async()=>{
    if(!props.onMigrate||writing.current||saving||!allowLeaveForm())return
    const {draft,saved,baseline,dirty}=latest.current
    if(dirty||baseline===undefined){setFeedback('Lưu bản nháp trước khi chuyển đổi.');return}
    if(!window.confirm('Tách cấu hình khỏi Markdown sang JSON? Bản gốc sẽ được tải xuống làm sao lưu trước khi ghi.'))return
    try{
      const prepared=prepareEditorSave(saved,draft,pending.current,true)
      if(prepared.warning)throw Error(prepared.warning)
      download(new Blob([saved],{type:'text/markdown;charset=utf-8'}),fileStem(path)+'.backup.md')
      if(!window.confirm('Xác nhận đã giữ bản sao lưu và muốn chuyển đổi file gốc?'))return
      writing.current=true;setSaving(true)
      await props.onMigrate(prepared.source,baseline)
      setFeedback('Đã chuyển đổi Markdown và JSON.')
    }catch(error){setFeedback('Không thể hoàn tất chuyển đổi: '+String(error)+'. Giữ bản sao và nạp lại để phục hồi.')}
    finally{writing.current=false;setSaving(false)}
  }
  const exportMarkdown = () => {
    if(directForm.current){setFeedback('Hoàn tất hoặc hủy node kết quả trước khi xuất.');return}
    if(props.sidecarMode){exportPair('md');return}
    if(formActive.current&&!allowLeaveForm())return
    const {draft,saved}=latest.current
    try {
      const prepared=prepareEditorSave(saved,draft,pending.current,true)
      download(new Blob([prepared.source], { type: 'text/markdown;charset=utf-8' }), fileStem(path) + '.md')
      if(prepared.warning)setFeedback('Đã tải bản nháp gốc, chưa gộp cấu hình: '+prepared.warning)
      else if (!onSave) setFeedback('Đã yêu cầu tải Markdown kèm cấu hình; file gốc không bị ghi đè.')
    } catch (error) {
      download(new Blob([draft], { type: 'text/markdown;charset=utf-8' }), fileStem(path) + '.md')
      setFeedback('Đã tải bản nháp Markdown gốc, chưa gộp cấu hình: ' + (error instanceof Error ? error.message : String(error)))
    }
  }
  const localAction = (action?: () => void,deferConfirmation=false) => {
    if(directForm.current||writing.current||!allowLeaveForm())return
    if (!deferConfirmation&&(latest.current.dirty||hasPending()) && !window.confirm('Bản nháp hoặc cấu hình chưa lưu. Tiếp tục và bỏ thay đổi?')) return
    action?.()
  }
  const mapAction = (action: 'fit' | 'zoomIn' | 'zoomOut' | 'expandAll') => {
    const mm = mapRef.current?.mm
    if (!mm) {
      setFeedback('Sơ đồ chưa sẵn sàng. Hãy thử lại khi đã hiển thị.')
      return
    }
    window.clearTimeout(readingTimer.current)
    interacted.current = true
    if(action==='fit')fitVisibleMap(mm)
    else mm[action]()
    setMobileMenuOpen(false)
  }

  // An action menu, not a persistent setting: manual node folding may change
  // the map immediately after a Level command, so reset to the "Level" prompt.
  const foldLevelSelect = () => h('select', {
    title: 'Chọn Level (mức hiển thị nhánh)',
    'aria-label': 'Chọn Level của mindmap',
    defaultValue: '',
    disabled: maxFoldLevel === 0,
    onChange: (event: { target: HTMLSelectElement }) => {
      window.clearTimeout(readingTimer.current)
      const selected = event.target.value
      event.target.value = ''
      const mm = mapRef.current?.mm
      if (!mm) {
        setFeedback('Sơ đồ chưa sẵn sàng. Hãy thử lại khi đã hiển thị.')
        return
      }
      interacted.current = true
      if (selected === 'all') {
        mm.expandAll()
        return
      }
      const level = Number(selected)
      if (selected && Number.isInteger(level) && level > 0 && level <= maxFoldLevel) {
        mm.foldToLevel(level)
      }
    },
  },
    h('option', { value: '' }, 'Level'),
    ...Array.from({ length: maxFoldLevel }, (_, i) =>
      h('option', { key: i + 1, value: String(i + 1) }, 'Level ' + (i + 1))),
    h('option', { value: 'all' }, 'All'),
  )

  const focusReadingPickerTrigger = () => {
    if (compact) {
      mobileMenuButtonRef.current?.focus()
      return
    }
    panelRef.current?.querySelector<HTMLButtonElement>('[data-dsh-mm-picker-trigger="true"]')?.focus()
  }

  const jumpToReadingNode = (id: string) => {
    const mm = mapRef.current?.mm
    if (!mm) {
      setFeedback('Sơ đồ chưa sẵn sàng. Hãy thử lại khi đã hiển thị.')
      return
    }
    window.clearTimeout(readingTimer.current)
    interacted.current = true
    mm.focusNode(id, { animate: true })
    setReadingPicker(false)
    focusReadingPickerTrigger()
  }

  const mapControl = (text: string, ariaLabel: string, action: 'fit' | 'zoomIn' | 'zoomOut') =>
    button(text, () => mapAction(action), undefined, false, {
      'aria-label': ariaLabel,
      title: ariaLabel,
    })

  const mobileMenu = () => h('div', { className: 'dsh-mindmap-mobile-menu', ref: mobileMenuRef },
    optionsButton(),
    mobileMenuOpen ? h('div', { className: 'dsh-mindmap-mobile-popover', role: 'group', 'aria-label': 'Tùy chọn và xuất file' },
      button(view === 'mindmap' ? 'Chỉnh sửa Markdown' + (dirty ? ' •' : '') : 'Xem Mindmap', () => switchView(view === 'mindmap' ? 'markdown' : 'mindmap')),
      onSave && dirty ? button('Lưu thay đổi', () => { void save() }, undefined, saving) : null,
      view === 'mindmap' ? h('div', { style: { display: 'grid', gap: 5 } },
        button('Overview — tổng quan', () => selectReadingMode('overview'), mobilePreferences.mode === 'overview'),
        button('Reading — đọc kiến thức', () => selectReadingMode('reading'), mobilePreferences.mode === 'reading'),
        button(mobilePreferences.autoHide ? 'Tắt tự ẩn điều khiển' : 'Tự ẩn điều khiển', () => {
          setMobilePreferences(previous => ({ ...previous, autoHide: !previous.autoHide }))
          setControlsVisible(true)
        }, mobilePreferences.autoHide),
        h('label', null, 'Level', foldLevelSelect()),
        !editing ? button('Tìm node', () => { setMobileMenuOpen(false); setReadingPicker(true) }, readingPicker, false, { 'data-dsh-mm-picker-trigger': 'true' }) : null,
        mapControl('Vừa màn hình', 'Vừa màn hình', 'fit'),
        mapControl('Phóng to (+)', 'Phóng to sơ đồ', 'zoomIn'),
        mapControl('Thu nhỏ (−)', 'Thu nhỏ sơ đồ', 'zoomOut'),
        button('Mở tất cả nhánh', () => mapAction('expandAll')),
      ) : null,
      warnings.length ? h('details', null, h('summary', null, 'Cảnh báo Markmap (' + warnings.length + ')'), h('ul', null, ...warnings.map(warning => h('li', { key: warning }, warning)))) : null,
      h('label', null, 'Bố cục', layoutSelect()),
      h('label', null, 'Chiều rộng node', nodeWidthSelect()),
      appearanceControls(),
      onReload ? button('Nạp lại', reload, undefined, !onReload) : null,
      props.onOpenLocal ? button('Mở Markdown', () => localAction(props.onOpenLocal)) : null,
      props.onNewLocal ? button('Tạo mới', () => localAction(props.onNewLocal)) : null,
      button('Xuất Markdown', () => { exportMarkdown(); setMobileMenuOpen(false) }, undefined, saving),
      button('Xuất SVG', () => { void exportImage('svg'); setMobileMenuOpen(false) }, undefined, view !== 'mindmap' || busyExport),
      button('Xuất PNG', () => { void exportImage('png'); setMobileMenuOpen(false) }, undefined, view !== 'mindmap' || busyExport),
    ) : null,
  )

  const handlePanelKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target
    const inEditableControl = target instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)
    if (editing) {
      if (view !== 'mindmap') return
      const shortcut = editingPanelShortcut(event.nativeEvent, inEditableControl)
      if (!shortcut) return
      if (shortcut === 'pickNode' && (directForm.current || relationPanel)) return
      event.preventDefault()
      event.stopPropagation()
      setEditorRequest(prev => ({ action: shortcut, sequence: (prev?.sequence ?? 0) + 1 }))
      return
    }
    const shortcut = readingShortcut(event.nativeEvent)
    if (!shortcut) return
    if (shortcut === 'save') {
      event.preventDefault()
      event.stopPropagation()
      if (onSave && baseline !== undefined) {
        if (dirty) void save()
      } else {
        exportMarkdown()
      }
      return
    }
    if (view !== 'mindmap' || readingPicker) return
    if (inEditableControl) return
    if (shortcut === 'pickNode') {
      event.preventDefault()
      event.stopPropagation()
      setMobileMenuOpen(false)
      setReadingPicker(true)
    }
  }

  return h('div', { className: 'dsh-mindmap' + (compact ? ' dsh-mindmap-compact' : '') + (focusMode ? ' dsh-mindmap-focus' : ''), ref: panelRef, onKeyDown: handlePanelKeyDown },
    h('style', null, CSS),
    h('div', { className: 'dsh-mindmap-toolbar dsh-mindmap-toolbar-desktop' },
      button('Mindmap', () => switchView('mindmap'), view === 'mindmap'),
      button('Markdown', () => switchView('markdown'), view === 'markdown'),
      view === 'mindmap' ? button(editing ? 'Đọc' : 'Chỉnh sửa node', toggleEditor, editing, saving) : null,
      view === 'mindmap' && !editing ? button('Tìm node', () => setReadingPicker(v => !v), readingPicker, false, { 'data-dsh-mm-picker-trigger': 'true', 'aria-expanded': readingPicker, 'aria-haspopup': 'true', 'aria-keyshortcuts': '/', title: 'Tìm và nhảy tới node (/)' }) : null,
      view === 'mindmap' ? mapControl('Fit', 'Vừa màn hình (cả đường nối)', 'fit') : null,
      layoutSelect(),
      nodeWidthSelect(),
      !compact ? h('div', { className: 'dsh-mindmap-mobile-menu', ref: mobileMenuRef },
        optionsButton(),
        mobileMenuOpen ? h('div', { className: 'dsh-mindmap-mobile-popover', role: 'group', 'aria-label': 'Tùy chỉnh cách hiển thị' }, appearanceControls()) : null,
      ) : null,
      h('span', { className: 'dsh-mindmap-grow' }),
      view === 'markdown' ? button('Hoàn tác', () => historyAction('undo'), undefined, saving || (!history.canUndo&&rawBuffer===undefined)) : null,
      view === 'markdown' ? button('Làm lại', () => historyAction('redo'), undefined, saving || !history.canRedo) : null,
      onSave ? button('Lưu' + (dirty ? ' •' : ''), () => { void save() }, undefined, !dirty || saving) : null,
      props.onOpenLocal ? button('Mở Markdown', () => localAction(props.onOpenLocal)) : null,
      props.onNewLocal ? button('Tạo mới', () => localAction(props.onNewLocal)) : null,
      onReload ? button('Nạp lại', reload, undefined, !onReload) : null,
      button('MD ↓', exportMarkdown, undefined, saving),
      button('SVG ↓', () => { void exportImage('svg') }, undefined, view !== 'mindmap' || busyExport),
      button('PNG ↓', () => { void exportImage('png') }, undefined, view !== 'mindmap' || busyExport),
    ),
    compact && view === 'markdown' ? h('div', { className: 'dsh-mindmap-toolbar dsh-mindmap-toolbar-mobile' },
      h('div', { className: 'dsh-mindmap-mobile-tabs', role: 'group', 'aria-label': 'Chế độ xem' },
        button('Mindmap', () => switchView('mindmap'), false),
        button('Markdown', () => switchView('markdown'), true),
      ),
      onSave ? button('Lưu' + (dirty ? ' •' : ''), () => { void save() }, undefined, !dirty || saving) : button('MD ↓', exportMarkdown),
      mobileMenu(),
    ) : null,
    view === 'mindmap' && warnings.length && !compact ? h('div', { className: 'dsh-mindmap-warnings', role: 'status', 'aria-live': 'polite' },
      h('strong', null, 'Cảnh báo cấu hình Markmap (' + warnings.length + ')'),
      h('ul', null, ...warnings.map(warning => h('li', { key: warning }, warning))),
    ) : null,
    h('div', { className: 'dsh-mindmap-body' },
      props.storageWarning?h('div',{className:'dsh-mindmap-feedback dsh-mindmap-storage-notice',role:'status'},props.storageWarning):null,
      feedback ? h('div', { className: 'dsh-mindmap-feedback' + (feedback.startsWith('Không') ? ' dsh-mindmap-error' : '') },
        h('span', { role: 'status' }, feedback),
        h('button', { type: 'button', 'aria-label': 'Đóng thông báo', title: 'Đóng thông báo', onClick: () => setFeedback('') }, '×'),
      ) : null,
      h('markmap-view', {
            key: path + ':' + mapEpoch,
            ref: (el: HTMLElement | null) => { mapRef.current = el as MapElement | null },
            className: 'dsh-mindmap-view',
            // <markmap-view>'s own :host sets height:400px. Inline sizing
            // wins over that shadow default and fills the flex viewport.
            style: { position: 'absolute', inset: 0, width: '100%', height: '100%', minHeight: 0, touchAction: 'none', visibility: view === 'mindmap' ? 'visible' : 'hidden' },
            toolbar: '',
            tabIndex: editing && view==='mindmap' ? 0 : -1,
            'aria-hidden': view !== 'mindmap',
            'aria-label': 'Sơ đồ tư duy của ' + fileStem(path),
          }),
      view==='mindmap'&&showRelations&&relations.links.length?h(RelationOverlay,{elementRef:mapRef,generation:path+':'+mapEpoch,links:relations.links,editing,onSelect:openDirectEdge}):null,
      editing&&view==='mindmap'&&!relationPanel?h(MarqueeLayer,{elementRef:mapRef,map:editorMap,generation:path+':'+mapEpoch,active:marqueeMode,busy:saving,compact,onSelect:selectMarquee,onExit:()=>setMarqueeMode(false),canStart:canStartMarquee}):null,
      editing&&view==='mindmap'&&!relationPanel&&!marqueeMode?h(DirectRelationUI,{elementRef:mapRef,generation:path+':'+mapEpoch,map:editorMap,selected:selectedId,sources:multiIds.length?multiIds:selectedId?[selectedId]:[],edge:relations.links.find(e=>e.id===directEdge),compact,busy:saving,warning:relations.warning,
        links:relations.links,onBegin:beginConnection,onDropTarget:connectionTarget,onPan:panNearEdge,onConnect:(gesture,rev,target)=>gesture.kind==='connect'?commitConnection({sources:gesture.sources,target},rev):commitEndpoint(gesture,rev,target),onCreate:(sources,rev,label)=>commitConnection({sources,label},rev),onUpdate:updateDirectEdge,onDelete:deleteDirectEdge,onAdvanced:id=>openRelations(id||undefined),onCancel:()=>chooseDirectEdge(),onFocusCanvas:()=>mapRef.current?.focus({preventScroll:true}),onForm:active=>{directForm.current=active}}):null,
      view==='mindmap'&&relations.warning?h('div',{className:'dsh-mindmap-feedback dsh-mindmap-error',role:'status'},relations.warning,editing?button('Khôi phục',()=>openRelations(),undefined,saving):null):null,
      editing&&view==='mindmap'&&relationPanel?h(RelationEditor,{map:editorMap,state:relations,selected:selectedId,edgeId:relationEdge,busy:saving,onClose:()=>{setRelationPanel(false);setRelationEdge(undefined)},onEdge:setRelationEdge,onCommit:runRelationCommand}):null,
      editing && view==='mindmap' && selectedId ? h('div',{ref:highlightRef,className:'dsh-mm-node-highlight','aria-hidden':true}) : null,
      readingPicker && !editing && view === 'mindmap' ? h(NodePickerMenu, { map: readingMap, className: 'dsh-mm-reading-picker', onPick: jumpToReadingNode, onClose: () => { setReadingPicker(false); focusReadingPickerTrigger() } }) : null,
      view === 'markdown' ? h('textarea', {
            className: 'dsh-mindmap-editor',
            value: cleanDraft,
            readOnly: saving,
            onChange: (event: { target: { value: string } }) => rawEdit(event.target.value),
            spellCheck: false,
            'aria-label': 'Chỉnh sửa Markdown',
          }) : null,
      compact && view === 'mindmap' ? h('div', { className: 'dsh-mindmap-reader-top' },
        button(focusMode ? '×' : '⛶', toggleFocus, focusMode, false, {
          ref: focusButtonRef, 'aria-label': focusMode ? 'Thoát Focus Mode' : 'Mở Focus Mode',
          title: focusMode ? 'Thoát Focus Mode' : 'Mở Focus Mode',
        }),
        button(editing ? 'Đọc' : 'Sửa node', toggleEditor, editing, saving),
        mobileMenu(),
      ) : null,
      compact && view === 'mindmap'
        ? h('div', { className: 'dsh-mindmap-mobile-controls', role: 'group', 'aria-label': 'Điều khiển sơ đồ', 'data-hidden': editing || !controlsVisible && !mobileMenuOpen },
            foldLevelSelect(),
            mapControl('⤢', 'Vừa màn hình', 'fit'),
          )
        : null,
      editing && view==='mindmap' ? h(NodeEditorUI, { map:editorMap, selected:multiIds.length>1||directEdge?undefined:selectedId, busy:saving, dirty, compact, geometry,multiMode,multiCount:multiIds.length,onToggleMulti:toggleMultiMode,groupTarget,onGroupTarget:chooseGroupTarget,onGroupAction:runGroup,marqueeMode,onMarquee:toggleMarquee, writable:Boolean(onSave && baseline!==undefined), canUndo:history.canUndo,canRedo:history.canRedo,request:editorRequest,
      onSelect:(id?:string)=>selectEditorNode(id,true),onCommand:runNodeCommand,onHistory:historyAction,onSave:()=>{void save()},onExport:()=>dispatchEditorExport(Boolean(props.sidecarMode),{exportPair:()=>exportPair('both'),exportMarkdown}),exportPair:Boolean(props.sidecarMode),onExit:toggleEditor,
      clipboard:branchClipboard?{mode:branchClipboard.mode,label:branchClipboard.branch.tree.node.rawLabel??'Nhánh',stale:branchClipboard.mode==='cut'&&(branchClipboard.cutRevision!==revision||branchClipboard.cutSource!==draft)}:undefined,
      onCapture:captureEditorBranch,onAdvanced:runAdvancedCommand,onClearClipboard:()=>setBranchClipboard(undefined),onFormActive:(active:boolean,finish?:()=>boolean)=>{formActive.current=active;finishForm.current=finish},onFocusCanvas:()=>mapRef.current?.focus({preventScroll:true}),
      onRelations:()=>openRelations(),dragPreview,onDragStart:beginBranchDrag,onDragMove:previewBranchDrop,onDragEnd:finishBranchDrag,onPan:panNearEdge,onMove:moveBranchByKeyboard,
      onOpenLink:selectedLink?()=>{const target=resolveMarkdownLink(path,selectedLink);if(target&&onOpenLink){void Promise.resolve().then(()=>onOpenLink(target)).catch(()=>setFeedback('Không thể mở liên kết.'))}else if(/^https?:\/\//i.test(selectedLink)){window.open(selectedLink,'_blank','noopener,noreferrer')}else setFeedback('Không thể mở liên kết này.')}:undefined }) : null,
    ),
  )
}
