import { describe, expect, it } from 'vitest'
import { EditHistory, frameForCommand } from '../src/client/edit-history.ts'
import { buildNodeSourceMap } from '../src/client/node-source-map.ts'
import { executeNodeCommand } from '../src/client/node-editor.ts'
const frame = (source: string, selected = 'root', folded: string[] = []) => ({ source, selected, folded })
describe('shared edit history', () => {
  it('undoes and redoes selection and folds with monotonic revisions', () => {
    const h = new EditHistory(frame('a','root',['a']))
    h.commit(frame('b','b',['b']))
    expect(h.undo()).toEqual(frame('a','root',['a']))
    expect(h.revision).toBe(2)
    expect(h.redo()).toEqual(frame('b','b',['b']))
    expect(h.revision).toBe(3)
    h.undo(); h.commit(frame('c')); expect(h.canRedo).toBe(false)
  })
  it('coalesces raw typing only inside one group and does not record no-op', () => {
    const h = new EditHistory(frame('a'))
    h.commit(frame('ab'), 'raw', 10); h.commit(frame('abc'), 'raw', 20)
    h.breakGroup(); h.commit(frame('abcd'), 'raw', 30)
    expect(h.commit(frame('abcd'))).toBe(false)
    expect(h.undo()?.source).toBe('abc')
    expect(h.undo()?.source).toBe('a')
  })
  it('bounds entries and bytes; reset discards stale history', () => {
    const h = new EditHistory(frame('a'), 1, 100)
    h.commit(frame('b')); h.commit(frame('c')); h.undo(); expect(h.canUndo).toBe(false)
    h.reset(frame('external')); expect(h.canUndo || h.canRedo).toBe(false)
    const small = new EditHistory(frame('a'.repeat(100)), 80, 10)
    small.commit(frame('b')); expect(small.canUndo).toBe(false)
  })
  it('rebases all history frames on metadata-only save atomically', () => {
    const h = new EditHistory(frame('a')); h.commit(frame('b'))
    h.rebase(s => 'meta:' + s)
    expect(h.current.source).toBe('meta:b'); expect(h.undo()?.source).toBe('meta:a')
    expect(() => h.rebase(() => { throw Error('invalid') })).toThrow()
    expect(h.current.source).toBe('meta:a')
  })
  it('remaps renamed descendant IDs, retains unrelated folds and opens only selected ancestors', () => {
    const source = '# Root\n\n## A\n- branch\n  - leaf\n\n## B\n- other\n'
    const map = buildNodeSourceMap(source, 0)
    const a = map.nodes.find(n => n.rawLabel === 'A')!, b = map.nodes.find(n => n.rawLabel === 'B')!
    const branch = map.nodes.find(n => n.rawLabel === 'branch')!
    const result = executeNodeCommand(map, source, 0, a.ref, {kind:'rename',label:'New A'})
    if (!result.ok) throw Error(result.message)
    const next = frameForCommand(result,[a.ref.id,branch.ref.id,b.ref.id])
    expect(next.folded).toContain(result.remap!.get(branch.ref.id))
    expect(next.folded).toContain(b.ref.id)
    const child = executeNodeCommand(map,source,0,a.ref,{kind:'addChild',label:'new'})
    if (!child.ok) throw Error(child.message)
    expect(frameForCommand(child,[a.ref.id,b.ref.id]).folded).toEqual([b.ref.id])
  })
})
