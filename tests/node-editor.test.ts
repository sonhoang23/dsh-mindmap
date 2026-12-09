import { describe, expect, it } from 'vitest'
import { buildNodeSourceMap } from '../src/client/node-source-map.ts'
import { applySourcePatches, editNodeStructure, renameNode, editableNodeNotes, updateNodeNotes, executeNodeCommand } from '../src/client/node-editor.ts'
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


describe('safe structural commands', () => {
  function edit(source: string, rawLabel: string, command: Parameters<typeof editNodeStructure>[4], occurrence = 0) {
    const map = buildNodeSourceMap(source, 0)
    const node = map.nodes.filter(n => n.rawLabel === rawLabel)[occurrence]
    if (!node) throw Error('Missing fixture node ' + rawLabel)
    return editNodeStructure(map, source, 0, node.ref, command)
  }
  function success(result: ReturnType<typeof editNodeStructure>) {
    if (!result.ok) throw Error(result.code + ': ' + result.message)
    return result
  }
  it('adds a sibling after a full nested list subtree and before the next sibling', () => {
    const result = success(edit(SIMPLE, 'one', { kind: 'addSibling', label: 'new sibling' }))
    expect(result.markdown).toBe(SIMPLE.replace('  - inner\n- two', '  - inner\n- new sibling\n- two'))
    const selected = result.map.byId.get(result.selection.id)!
    expect(selected.rawLabel).toBe('new sibling')
    expect(result.map.byId.get(selected.parentId!)?.rawLabel).toBe('A')
  })
  it('adds a nested child with marker-aware indentation and preserves task state', () => {
    const source = '# Root\r\n\r\n- [x] parent\r\n- sibling\r\n'
    const result = success(edit(source, 'parent', { kind: 'addChild', label: '子 🌱' }))
    expect(result.markdown).toBe(source.replace('- [x] parent', '- [x] parent\r\n  - 子 🌱'))
    const selected = result.map.byId.get(result.selection.id)!
    expect(result.map.byId.get(selected.parentId!)?.rawLabel).toBe('parent')
  })
  it('adds a heading sibling after its complete subtree and a list child to a heading owning lists', () => {
    const sibling = success(edit(SIMPLE, 'A', { kind: 'addSibling', label: 'A2' }))
    expect(sibling.markdown).toBe(SIMPLE.replace('- two\n\n## B', '- two\n\n## A2\n\n## B'))
    const child = success(edit(SIMPLE, 'A', { kind: 'addChild', label: 'more' }))
    expect(child.markdown).toBe(SIMPLE.replace('- two\n\n## B', '- two\n- more\n\n## B'))
  })
  it('adds a heading child to a root with headings, and a list child at H6', () => {
    const result = success(edit(SIMPLE, 'Root', { kind: 'addChild', label: 'C' }))
    expect(result.map.byId.get(result.selection.id)?.kind).toBe('heading')
    expect(result.markdown).toBe(SIMPLE.trimEnd() + '\n\n## C\n')
    const deepest = '# Root\n\n###### Deep\n'
    expect(success(edit(deepest, 'Deep', { kind: 'addChild', label: 'leaf' })).markdown)
      .toBe('# Root\n\n###### Deep\n\n- leaf\n')
  })
  it('preserves ordered markers and starts new task siblings unchecked', () => {
    const ordered = '# Root\n\n3. first\n4. second\n'
    expect(success(edit(ordered, 'first', { kind: 'addSibling', label: 'between' })).markdown)
      .toBe('# Root\n\n3. first\n3. between\n4. second\n')
    const tasks = '# Root\n\n- [x] first\n- [ ] second\n'
    expect(success(edit(tasks, 'first', { kind: 'addSibling', label: 'between' })).markdown)
      .toBe('# Root\n\n- [x] first\n- [ ] between\n- [ ] second\n')
  })
  it('deletes only a selected list subtree, including its descendants', () => {
    const result = success(edit(SIMPLE, 'one', { kind: 'deleteSubtree' }))
    expect(result.markdown).toBe(SIMPLE.replace('- one\n  - inner\n', ''))
    expect(result.map.nodes.some(n => n.rawLabel === 'inner')).toBe(false)
    expect(result.map.byId.get(result.selection.id)?.rawLabel).toBe('two')
  })
  it('deletes a heading subtree with owned plain notes but preserves unrelated sections', () => {
    const source = '# Root\n\n## A\nA note.\n- leaf\n\n## B\nB note.\n'
    const result = success(edit(source, 'A', { kind: 'deleteSubtree' }))
    expect(result.markdown).toBe(source.replace('## A\nA note.\n- leaf\n', ''))
    expect(result.map.nodes.some(n => n.rawLabel === 'leaf')).toBe(false)
  })
  it('promotes children of an unambiguous list parent while retaining their subtree', () => {
    const source = '# Root\n\n- parent\n  - first\n    - nested\n  - second\n- next\n'
    const result = success(edit(source, 'parent', { kind: 'deletePromote' }))
    expect(result.markdown).toBe('# Root\n\n- first\n  - nested\n- second\n- next\n')
    expect(result.map.byId.get(result.selection.id)?.rawLabel).toBe('first')
  })
  it('refuses root deletion, hidden definitions/comments, ambiguous promotion and structural injection', () => {
    expect(edit(SIMPLE, 'Root', { kind: 'deleteSubtree' })).toMatchObject({ ok: false, code: 'root-restricted' })
    expect(edit(SIMPLE, 'Root', { kind: 'addSibling', label: 'no' })).toMatchObject({ ok: false })
    expect(edit(MIXED, 'Trùng tên', { kind: 'deleteSubtree' }, 1)).toMatchObject({ ok: false, code: 'opaque-content' })
    expect(edit(SIMPLE, 'A', { kind: 'deletePromote' })).toMatchObject({ ok: false, code: 'unsupported-promote' })
    expect(edit(SIMPLE, 'one', { kind: 'addSibling', label: 'bad\n- injected' })).toMatchObject({ ok: false })
    expect(edit(SIMPLE, 'one', { kind: 'addSibling', label: '[x] task' })).toMatchObject({ ok: false })
  })
})


describe('direct paragraph notes', () => {
  const source = '# Root\n\n## A\nFirst **note**.\nContinued.\n\nSecond paragraph.\n\n- child\n\n## B\nKeep this.\n'
  function get(source: string, label: string) {
    const map = buildNodeSourceMap(source, 0)
    const node = map.nodes.find(n => n.rawLabel === label)!
    if (!node) throw Error('Missing fixture node ' + label)
    return { map, node }
  }
  function success(result: ReturnType<typeof updateNodeNotes>) {
    if (!result.ok) throw Error(result.code + ': ' + result.message)
    return result
  }
  it('edits contiguous heading notes without changing node labels, child list or next section', () => {
    const { map, node } = get(source, 'A')
    const notes = editableNodeNotes(map, node.ref)!
    expect(notes.text).toBe('First **note**.\nContinued.\n\nSecond paragraph.')
    const value = 'Mới **ghi chú** 🌱.\nDòng tiếp.\n\n[Link](https://example.com)'
    const result = success(updateNodeNotes(map, source, 0, node.ref, value))
    expect(result.markdown).toBe(source.slice(0, notes.span.start) + value + source.slice(notes.span.end))
    expect(editableNodeNotes(result.map, result.selection)?.text).toBe(value)
  })
  it('retains CRLF and list continuation indentation', () => {
    const source = '# Root\r\n\r\n- item\r\n\r\n  First note.\r\n  Continued.\r\n\r\n  - child\r\n- sibling\r\n'
    const { map, node } = get(source, 'item')
    expect(editableNodeNotes(map, node.ref)?.text).toBe('First note.\nContinued.')
    const result = success(updateNodeNotes(map, source, 0, node.ref, 'Ghi chú.\nDòng hai.'))
    expect(result.markdown).toBe(source.replace('First note.\r\n  Continued.', 'Ghi chú.\r\n  Dòng hai.'))
  })
  it('adds notes to a note-free heading and list item using the same command dispatcher', () => {
    const { map, node } = get(SIMPLE, 'A')
    const result = success(executeNodeCommand(map, SIMPLE, 0, node.ref, { kind: 'updateNotes', notes: 'A note.' }))
    expect(editableNodeNotes(result.map, result.selection)?.text).toBe('A note.')
    expect(result.markdown).toBe(SIMPLE.replace('## A\n- one', '## A\n\nA note.\n\n- one'))
    const item = get(SIMPLE, 'one')
    const listResult = success(updateNodeNotes(item.map, SIMPLE, 0, item.node.ref, 'Note for one.'))
    expect(editableNodeNotes(listResult.map, listResult.selection)?.text).toBe('Note for one.')
    expect(listResult.markdown).toBe(SIMPLE.replace('- one\n  - inner', '- one\n\n  Note for one.\n\n  - inner'))
  })
  it('clears an existing note and treats an unchanged edit as a no-op', () => {
    const { map, node } = get(source, 'B')
    const noOp = success(updateNodeNotes(map, source, 0, node.ref, 'Keep this.'))
    expect(noOp.patches).toHaveLength(0)
    const result = success(updateNodeNotes(map, source, 0, node.ref, ''))
    expect(result.markdown).toBe(source.replace('Keep this.', ''))
    expect(editableNodeNotes(result.map, result.selection)?.text).toBe('')
  })
  it('refuses ambiguous notes, stale refs and structural or opaque block injection', () => {
    const { map, node } = get(source, 'A')
    for (const text of ['### new heading', '- new item', '~~~\ncode\n~~~', '<!-- hidden -->'])
      expect(updateNodeNotes(map, source, 0, node.ref, text)).toMatchObject({ ok: false })
    expect(updateNodeNotes(map, source + '\n', 0, node.ref, 'Other')).toMatchObject({ ok: false, code: 'stale-revision' })
    const mixed = buildNodeSourceMap(MIXED, 0)
    const repeated = mixed.nodes.filter(n => n.rawLabel === 'Trùng tên')
    // The first duplicate has list children but no directly owned notes.
    expect(editableNodeNotes(mixed, repeated[0].ref)?.text).toBe('')
    // The second duplicate owns a table, fence, comment and definition.
    expect(editableNodeNotes(mixed, repeated[1].ref)).toBeUndefined()
    const split = '# Root\n\n## A\nOne.\n\n- child\n\nTwo.\n'
    const disjoint = get(split, 'A')
    expect(editableNodeNotes(disjoint.map, disjoint.node.ref)).toBeUndefined()
  })
})
