import { describe, expect, it } from 'vitest'
import { buildNodeSourceMap } from '../src/client/node-source-map.ts'
import { applySourcePatches, renameNode } from '../src/client/node-editor.ts'
import { MIXED, SIMPLE, SETEXT, TITLE_ROOT } from './fixtures/editor-markdown.ts'

describe('revision-bound source mapping', () => {
  it('distinguishes repeated labels and preserves the raw Markdown label', () => {
    const map = buildNodeSourceMap(MIXED, 7)
    const duplicate = map.nodes.filter(n => n.rawLabel === 'Trùng tên')
    expect(duplicate).toHaveLength(2)
    expect(duplicate[0].ref.id).not.toBe(duplicate[1].ref.id)
    expect(duplicate[0].label).not.toEqual(duplicate[1].label)
    const task = map.nodes.find(n => n.rawLabel === 'Công việc [link](https://example.com)')
    expect(task).toBeDefined()
    expect(task?.kind).toBe('listItem')
    expect(task?.ref.revision).toBe(7)
    expect(map.nodes.filter(n => n.rawLabel === '子节点')).toHaveLength(2)
    expect(map.nodes.some(n => n.rawLabel === 'Không phải node')).toBe(false)
  })
  it('handles BOM, CRLF and Unicode; marks ambiguous constructs read-only', () => {
    const source = '\uFEFF' + MIXED.replace(/\n/g, '\r\n')
    const map = buildNodeSourceMap(source, 0)
    const root = map.byId.get(map.rootId)!
    expect(root.rawLabel).toBe('Kho kiến thức 🌱')
    expect(source.slice(root.label!.start, root.label!.end)).toBe(root.rawLabel)
    expect(buildNodeSourceMap(TITLE_ROOT, 0).byId.get('root')?.label).toBeUndefined()
    expect(buildNodeSourceMap(SETEXT, 0).byId.get('root')?.label).toBeUndefined()
    expect(buildNodeSourceMap('# A <!-- markmap: fold -->\n', 0).byId.get('root')?.label).toBeUndefined()
  })
})

describe('source patch transaction', () => {
  it('applies disjoint spans in reverse and preserves surrounding text', () => {
    expect(applySourcePatches('abc def ghi', [
      { start: 8, end: 11, expected: 'ghi', text: 'G' },
      { start: 0, end: 3, expected: 'abc', text: 'AB' },
    ])).toBe('AB def G')
  })
  it('rejects stale, overlapping, out-of-bounds and split Unicode/CRLF patches', () => {
    const source = 'a🌱\r\nb'
    for (const patch of [
      { start: 2, end: 3, expected: source.slice(2, 3), text: 'x' },
      { start: 4, end: 4, expected: '', text: 'x' },
      { start: -1, end: 0, expected: '', text: 'x' },
      { start: 0, end: 1, expected: 'z', text: 'x' },
    ]) expect(() => applySourcePatches(source, [patch])).toThrow()
    expect(() => applySourcePatches('abc', [
      { start: 0, end: 2, expected: 'ab', text: 'x' },
      { start: 1, end: 3, expected: 'bc', text: 'y' },
    ])).toThrow()
  })
})

describe('rename node', () => {
  it('edits only the selected duplicate, even if its renderer ID changes', () => {
    const map = buildNodeSourceMap(MIXED, 1)
    const node = map.nodes.filter(n => n.rawLabel === 'Trùng tên')[1]
    const next = renameNode(map, MIXED, 1, node.ref, 'Đổi tên **mục**')
    expect(next.ok).toBe(true)
    if (!next.ok) throw Error(next.message)
    expect(next.markdown).toBe(MIXED.slice(0, node.label!.start) + 'Đổi tên **mục**' + MIXED.slice(node.label!.end))
    expect(next.map.byId.get(next.selection.id)?.rawLabel).toBe('Đổi tên **mục**')
    expect(next.selection.revision).toBe(2)
    expect(next.map.nodes.filter(n => n.rawLabel === 'Trùng tên')).toHaveLength(1)
  })
  it('preserves task checkboxes, heading closing markers, BOM, CRLF and trailing whitespace', () => {
    const source = '\uFEFF# Root ###\r\n\r\n- [x] Old  \r\n  - child\r\n'
    const map = buildNodeSourceMap(source, 2)
    const root = map.byId.get('root')!
    const next = renameNode(map, source, 2, root.ref, 'Mới 🌱')
    if (!next.ok) throw Error(next.message)
    expect(next.markdown).toBe(source.replace('Root', 'Mới 🌱'))
    const task = next.map.nodes.find(n => n.rawLabel === 'Old')!
    const final = renameNode(next.map, next.markdown, 3, task.ref, '**Công việc**')
    if (!final.ok) throw Error(final.message)
    expect(final.markdown).toBe(next.markdown.replace('Old', '**Công việc**'))
  })
  it('rejects stale snapshots, synthetic nodes and structure injection; no-op is unchanged', () => {
    const map = buildNodeSourceMap(SIMPLE, 5)
    const root = map.byId.get('root')!
    expect(renameNode(map, SIMPLE + '\n', 5, root.ref, 'Other')).toMatchObject({ ok: false, code: 'stale-revision' })
    expect(renameNode(map, SIMPLE, 6, root.ref, 'Other')).toMatchObject({ ok: false, code: 'stale-revision' })
    expect(renameNode(map, SIMPLE, 5, root.ref, 'A\n## Inject')).toMatchObject({ ok: false })
    expect(renameNode(map, SIMPLE, 5, root.ref, 'A <!-- hidden -->')).toMatchObject({ ok: false })
    expect(renameNode(map, SIMPLE, 5, root.ref, 'A ###')).toMatchObject({ ok: false })
    const synthetic = buildNodeSourceMap(TITLE_ROOT, 0)
    expect(renameNode(synthetic, TITLE_ROOT, 0, synthetic.byId.get('root')!.ref, 'A')).toMatchObject({ ok: false })
    expect(renameNode(map, SIMPLE, 5, root.ref, 'Root')).toMatchObject({ ok: true, markdown: SIMPLE, patches: [] })
  })
})
