import { describe, expect, it } from 'vitest'
import { parse } from '@markmap/parse'
import * as view from '@markmap/view'
import { MIXED, SIMPLE, TITLE_ROOT, SETEXT } from './fixtures/editor-markdown.ts'

interface Position { start: number; end: number }
interface Node { id: string; type: string; position?: Position; children: Node[]; notes: unknown[] }
interface AstNode { type: string; position?: { start: { offset?: number }; end: { offset?: number } }; children?: AstNode[] }
const flat = (root: Node): Node[] => [root, ...root.children.flatMap(flat)]
const astFlat = (root: AstNode): AstNode[] => [root, ...(root.children ?? []).flatMap(astFlat)]
function inspect(source: string) {
  let ast: AstNode | undefined
  const capture = () => (tree: unknown) => { ast = tree as AstNode }
  const parsed = parse(source, { plugins: [capture] })
  expect(ast?.type).toBe('root')
  return { parsed, ast: ast!, nodes: flat(parsed.root as Node) }
}
describe('MM-EDITOR Phase 0 pinned Markmap contract', () => {
  it('maps heading and listItem source positions to the parser AST, not displayed text', () => {
    const { parsed, ast, nodes } = inspect(MIXED)
    expect(parsed.gfm).toBe(true)
    const items = astFlat(ast)
    const offsets = nodes.filter(n => n.position).map(n => {
      const p = n.position!
      expect(items.some(a => a.type === n.type && a.position?.start.offset === p.start && a.position?.end.offset === p.end)).toBe(true)
      return MIXED.slice(p.start, p.end)
    })
    expect(offsets).toContain('# Kho kiến thức 🌱')
    expect(offsets).toContain('## Trùng tên')
    expect(offsets.filter(s => s === '- 子节点')).toHaveLength(2)
    expect(offsets).not.toContain('## Không phải heading')
    expect(new Set(nodes.map(n => n.id)).size).toBe(nodes.length)
    const duplicates = nodes.filter(n => n.position && MIXED.slice(n.position.start, n.position.end) === '## Trùng tên')
    expect(duplicates).toHaveLength(2)
    expect(duplicates[0].id).not.toBe(duplicates[1].id)
    expect(nodes.some(n => n.notes.length > 0)).toBe(true)
  })
  it('keeps root mapping conservative and verifies Setext source range', () => {
    const synthetic = inspect(TITLE_ROOT).parsed.root
    expect(synthetic.type).toBe('root')
    expect(synthetic.position).toBeUndefined()
    const root = inspect(SIMPLE).parsed.root
    expect(root.type).toBe('heading')
    expect(root.id).toBe('root')
    expect(root.position).toBeDefined()
    const setext = inspect(SETEXT).parsed.root
    expect(setext.position).toBeDefined()
    expect(SETEXT.slice(setext.position!.start, setext.position!.end)).toBe('Heading\n=======')
  })
  it('measures BOM and CRLF offset behavior without assuming byte offsets', () => {
    for (const source of [MIXED.replace(/\n/g, '\r\n'), '\uFEFF' + MIXED, '\uFEFF' + MIXED.replace(/\n/g, '\r\n')]) {
      const { nodes } = inspect(source)
      const root = nodes[0]
      expect(root.position).toBeDefined()
      const actualStart = source.indexOf('# Kho kiến thức 🌱')
      const shift = actualStart - root.position!.start
      expect([0, 1]).toContain(shift)
      expect(source.slice(root.position!.start + shift, root.position!.end + shift)).toBe('# Kho kiến thức 🌱')
      for (const node of nodes.filter(n => n.position)) {
        const p = node.position!
        expect(source.slice(p.start + shift, p.end + shift)).toMatch(/^(?:#{1,6} |[-+*] |\d+\. )/)
      }
      console.info('MM-EDITOR source offset shift:', JSON.stringify({ bom: source.startsWith('\uFEFF'), crlf: source.includes('\r\n'), shift }))
    }
  })
  it('finds the exported renderer engine and required public runtime methods', () => {
    const exported = Object.entries(view).find(([, value]) => typeof value === 'function' &&
      typeof value.prototype?.hitAt === 'function' && typeof value.prototype?.layoutPoint === 'function')
    expect(exported).toBeDefined()
    const [name, ctor] = exported!
    const proto = (ctor as { prototype: Record<string, unknown> }).prototype
    for (const method of ['hitAt', 'layoutPoint', 'screenRect', 'focusNode', 'zoomTo', 'setFoldedIds', 'on'])
      expect(typeof proto[method], method).toBe('function')
    console.info('MM-EDITOR exported renderer:', name)
  })
})
