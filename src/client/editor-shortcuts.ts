export type EditorShortcut = 'rename' | 'addSibling' | 'addChild' | 'deleteSubtree' | 'undo' | 'redo' | 'save' | 'escape' | 'promote' | 'demote' | 'moveUp' | 'moveDown' | 'duplicate' | 'copy' | 'cut' | 'paste' | 'navigateLeft' | 'navigateRight' | 'navigateUp' | 'navigateDown' | 'pickNode' | 'toggleFold'
export interface KeyInput { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean; isComposing?: boolean; defaultPrevented?: boolean }
export function editorShortcut(e: KeyInput, selected = false): EditorShortcut | undefined {
  if (e.isComposing || e.defaultPrevented || e.key === 'Process') return
  const mod = e.ctrlKey || e.metaKey
  const key = e.key.toLowerCase()
  if (mod && !e.altKey) {
    if (key === 'z') return e.shiftKey ? 'redo' : 'undo'
    if (key === 'y') return 'redo'
    if (key === 's') return 'save'
    if (key === 'd') return 'duplicate'
    if (key === 'c') return 'copy'
    if (key === 'x') return 'cut'
    if (key === 'v') return 'paste'
    return
  }
  if (!mod && e.altKey && !e.shiftKey) {
    if (key === 'arrowup') return 'moveUp'
    if (key === 'arrowdown') return 'moveDown'
    if (key === 'arrowleft') return 'promote'
    if (key === 'arrowright') return 'demote'
    return
  }
  if (mod || e.altKey) return
  if (key === 'escape') return 'escape'
  if (key === 'f2') return 'rename'
  if (!e.shiftKey && key === '/') return 'pickNode'
  if (!e.shiftKey && key === 'enter') return 'addSibling'
  if (!e.shiftKey && key === 'delete') return 'deleteSubtree'
  // Tab edits only on a selected canvas node. Escape deselects; ordinary
  // Tab traversal is then available again. Inputs keep native Tab and IME.
  if (selected && key === 'tab') return e.shiftKey ? 'promote' : 'addChild'
  if (selected && !e.shiftKey && key === ' ') return 'toggleFold'
  if (!e.shiftKey && key === 'insert') return 'addChild'
  if (!e.shiftKey && key === 'arrowleft') return 'navigateLeft'
  if (!e.shiftKey && key === 'arrowright') return 'navigateRight'
  if (!e.shiftKey && key === 'arrowup') return 'navigateUp'
  if (!e.shiftKey && key === 'arrowdown') return 'navigateDown'
}
export type ReadingShortcut = 'pickNode' | 'save'
export function readingShortcut(e: KeyInput): ReadingShortcut | undefined {
  if (e.isComposing || e.defaultPrevented || e.key === 'Process') return
  const mod = e.ctrlKey || e.metaKey
  if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') return 'save'
  if (mod || e.altKey || e.shiftKey) return
  if (e.key === '/') return 'pickNode'
}
export type EditingPanelShortcut = 'save' | 'undo' | 'redo' | 'pickNode'
/** Panel-level Editing shortcuts when focus is outside `<markmap-view>`. */
export function editingPanelShortcut(e: KeyInput, inEditableControl: boolean): EditingPanelShortcut | undefined {
  if (e.isComposing || e.defaultPrevented || e.key === 'Process') return
  const mod = e.ctrlKey || e.metaKey
  const key = e.key.toLowerCase()
  if (mod && !e.altKey) {
    if (!e.shiftKey && key === 's') return 'save'
    if (inEditableControl) return
    if (key === 'z') return e.shiftKey ? 'redo' : 'undo'
    if (key === 'y') return 'redo'
    return
  }
  if (inEditableControl || mod || e.altKey || e.shiftKey) return
  if (key === '/') return 'pickNode'
}
export function isTap(start: {x:number;y:number}, end:{x:number;y:number}, multiple: boolean, threshold = 8) {
  return !multiple && Math.hypot(end.x-start.x,end.y-start.y) <= threshold
}
