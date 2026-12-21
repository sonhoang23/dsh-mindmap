import { patchMarkdownState, reconcileStatePatch } from './mindmap-state.ts'
import type { StatePatch } from './mindmap-state.ts'

export function hasStatePatch(patch:StatePatch) {
  return Boolean(Object.keys(patch.markmap??{}).length||Object.keys(patch.reading??{}).length)
}
/** Reading-state persistence (viewport/folds) must not redraw the renderer. */
export function isReadingOnlyStatePatch(patch:StatePatch) {
  return Object.keys(patch.reading??{}).length>0&&!Object.keys(patch.markmap??{}).length
}
export function canAutosaveState(state:{editing:boolean;dirty:boolean;autoPersist:boolean;writable:boolean;writing:boolean;blocked:boolean;pending:boolean},force=false){
  return !state.editing&&!state.dirty&&(state.autoPersist||force)&&state.writable&&!state.writing&&!state.blocked&&state.pending
}
/** Explicit content save/export must honor manual YAML edits. State patching
 * failure must never prevent exporting or explicitly saving the raw draft. */
export function prepareEditorSave(saved:string,draft:string,queued:StatePatch,includeState:boolean):
  {source:string;applied?:StatePatch;remaining:StatePatch;warning?:string} {
  const patch=reconcileStatePatch(saved,draft,queued)
  if(!includeState||!hasStatePatch(patch))return {source:draft,remaining:patch}
  try{return {source:patchMarkdownState(draft,patch),applied:patch,remaining:{}}}
  catch(error){return {source:draft,remaining:patch,warning:error instanceof Error?error.message:String(error)}}
}
/** Run the non-writable Editing-mode export action for pair or inline documents. */
export function dispatchEditorExport(sidecarMode:boolean,actions:{exportPair():void;exportMarkdown():void}){
  if(sidecarMode)actions.exportPair()
  else actions.exportMarkdown()
}
