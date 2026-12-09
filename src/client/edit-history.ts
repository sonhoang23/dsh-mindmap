import type { EditResult } from './node-editor.ts'

export interface EditFrame {
  source: string
  selected?: string
  folded: readonly string[]
}
type Group = 'raw' | 'visual'
const bytes = (frame: EditFrame) => frame.source.length * 2 + frame.folded.reduce((n, id) => n + id.length * 2, 0) + (frame.selected?.length ?? 0) * 2
const copy = (frame: EditFrame): EditFrame => ({ ...frame, folded: [...frame.folded] })

/** One history per mounted file; revisions always advance, including undo.
 * Raw consecutive keystrokes can coalesce; commands are individual steps.
 * History stores no persistent IDs or extra files. */
export class EditHistory {
  private past: EditFrame[] = []
  private future: EditFrame[] = []
  private frame: EditFrame
  private version = 0
  private group?: Group
  private lastAt = 0
  constructor(initial: EditFrame, private maxEntries = 80, private maxBytes = 12 * 1024 * 1024) {
    this.frame = copy(initial)
  }
  get current() { return copy(this.frame) }
  get revision() { return this.version }
  get canUndo() { return this.past.length > 0 }
  get canRedo() { return this.future.length > 0 }
  breakGroup() { this.group = undefined }
  private trim() {
    let total = [...this.past, ...this.future].reduce((sum, frame) => sum + bytes(frame), 0)
    while (this.past.length + this.future.length > this.maxEntries || total > this.maxBytes) {
      const removed = this.past.length ? this.past.shift() : this.future.shift()
      if (!removed) break
      total -= bytes(removed)
    }
  }
  reset(frame: EditFrame) {
    this.frame = copy(frame); this.past = []; this.future = []; this.version++; this.breakGroup()
  }
  /** Update selection/folds without creating an undo step. */
  context(frame: Pick<EditFrame, 'selected' | 'folded'>) {
    this.frame = copy({ ...this.frame, ...frame })
  }
  commit(next: EditFrame, group: Group = 'visual', now = Date.now()): boolean {
    if (next.source === this.frame.source) { this.context(next); return false }
    const coalesce = group === 'raw' && this.group === 'raw' && now >= this.lastAt && now - this.lastAt <= 700 && this.past.length > 0
    if (!coalesce) this.past.push(copy(this.frame))
    this.future = []; this.frame = copy(next); this.version++; this.group = group; this.lastAt = now; this.trim()
    return true
  }
  undo(): EditFrame | undefined {
    const frame = this.past.pop()
    if (!frame) return
    this.future.push(copy(this.frame)); this.frame = frame; this.version++; this.breakGroup(); this.trim()
    return this.current
  }
  redo(): EditFrame | undefined {
    const frame = this.future.pop()
    if (!frame) return
    this.past.push(copy(this.frame)); this.frame = frame; this.version++; this.breakGroup(); this.trim()
    return this.current
  }
  /** Metadata-only save updates snapshots atomically; on failure the caller
   * can reset safely rather than leave history based on a stale document. */
  rebase(transform: (source: string) => string) {
    const update = (frame: EditFrame) => ({ ...frame, source: transform(frame.source) })
    const past = this.past.map(update), future = this.future.map(update), current = update(this.frame)
    this.past = past; this.future = future; this.frame = current; this.version++; this.breakGroup(); this.trim()
  }
}
export function frameForCommand(result: Extract<EditResult, {ok:true}>, folded: readonly string[]): EditFrame {
  const ids = new Set<string>()
  for (const id of folded) {
    const mapped = result.remap ? result.remap.get(id) : id
    if (mapped && result.map.byId.get(mapped)?.children.length) ids.add(mapped)
  }
  // Make selected new node visible, but don't expand unrelated branches.
  let parent = result.map.byId.get(result.selection.id)?.parentId
  while (parent) { ids.delete(parent); parent = result.map.byId.get(parent)?.parentId }
  return { source: result.markdown, selected: result.selection.id, folded: [...ids].sort() }
}
