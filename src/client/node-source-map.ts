import { parse } from '@markmap/parse'
import { relationAliasPlugin } from './relation-syntax.ts'
import type { AliasMarker } from './relation-syntax.ts'

export interface SourceSpan { start: number; end: number }
export interface NodeRef { id: string; revision: number }
export interface AstNode {
  type: string
  position?: { start: { offset?: number }; end: { offset?: number } }
  children?: AstNode[]
  depth?: number
  checked?: boolean | null
  ordered?: boolean
}
interface ParsedNode {
  id: string; type: string; position?: SourceSpan; children: ParsedNode[]
  content?: unknown; data?: unknown; notes?: unknown
}
export interface SourceNode {
  ref: NodeRef
  path: readonly number[]
  parentId?: string
  children: readonly string[]
  kind: string
  source?: SourceSpan
  label?: SourceSpan
  rawLabel?: string
  alias?: string
  aliasSpan?: SourceSpan
  reason?: string
  ast?: AstNode
  astParent?: AstNode
  semantic: { content?: unknown; data?: unknown; notes?: unknown }
}
export interface NodeSourceMap {
  source: string
  revision: number
  rootId: string
  nodes: readonly SourceNode[]
  byId: ReadonlyMap<string, SourceNode>
  ast: AstNode
  offsetShift: number
  gfm: boolean
}

export function astSpan(node: AstNode, shift: number, length: number): SourceSpan | undefined {
  const a = node.position?.start.offset, b = node.position?.end.offset
  if (typeof a !== 'number' || typeof b !== 'number' || !Number.isInteger(a) || !Number.isInteger(b)) return
  const start = a + shift, end = b + shift
  if (start < shift || end < start || end > length) return
  return { start, end }
}
export const lineStart = (source: string, offset: number) => source.lastIndexOf('\n', offset - 1) + 1
export function lineEnd(source: string, offset: number) {
  const next = source.indexOf('\n', offset)
  const end = next < 0 ? source.length : next
  return end > 0 && source[end - 1] === '\r' ? end - 1 : end
}
export function containsAstType(node: AstNode, types: ReadonlySet<string>): boolean {
  return types.has(node.type) || Boolean(node.children?.some(child => containsAstType(child, types)))
}
const unsupportedInline = new Set(['html', 'break'])

function labelSpan(source: string, node: ParsedNode, ast: AstNode, span: SourceSpan, shift: number): SourceSpan | undefined {
  // AST establishes structural ownership. Local lexical recognition only
  // extracts the label inside an already verified single-line source range.
  const before = source.slice(lineStart(source, span.start), span.start)
  if (!/^ *$/.test(before.replace(/^\uFEFF/, ''))) return
  if (node.type === 'heading') {
    const text = source.slice(span.start, span.end)
    if (/[\r\n]/.test(text) || containsAstType(ast, unsupportedInline)) return
    const marker = /^#{1,6}[ \t]+/.exec(text)
    if (!marker) return // Setext or empty heading is intentionally read-only.
    const rest = text.slice(marker[0].length)
    const ending = /(?:[ \t]+#+[ \t]*|[ \t]*)$/.exec(rest)
    const end = span.start + marker[0].length + (ending?.index ?? rest.length)
    const start = span.start + marker[0].length
    return end > start ? { start, end } : undefined
  }
  if (node.type === 'listItem') {
    const paragraph = ast.children?.[0]
    if (!paragraph || paragraph.type !== 'paragraph' || containsAstType(paragraph, unsupportedInline)) return
    const p = astSpan(paragraph, shift, source.length)
    if (!p || p.start < span.start || p.end > span.end || p.end > lineEnd(source, span.start)) return
    const text = source.slice(span.start, p.end)
    const marker = /^(?:[-+*]|\d{1,9}[.)]) +/.exec(text)
    if (!marker || /[\r\n\t]/.test(text.slice(0, marker[0].length))) return
    let offset = marker[0].length
    if (typeof ast.checked === 'boolean') {
      const task = /^\[[ xX]\] +/.exec(text.slice(offset))
      if (!task) return
      offset += task[0].length
    }
    const start = span.start + offset
    const end = p.end - (/[ \t]*$/.exec(text)?.[0].length ?? 0)
    if (p.start > start || end <= start) return
    return { start, end }
  }
}

export function buildNodeSourceMap(source: string, revision: number): NodeSourceMap {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Invalid draft revision')
  let ast: AstNode | undefined
  const capture = () => (tree: unknown) => { ast = tree as AstNode }
  const markers=new WeakMap<AstNode,AliasMarker>()
  const parsed = parse(source, { plugins: [relationAliasPlugin(markers,source),capture] })
  if (!ast || ast.type !== 'root') throw new Error('Parser did not expose the source AST')
  const root = parsed.root as unknown as ParsedNode
  // Phase 0 fixture proves micromark drops an initial BOM from offsets.
  const offsetShift = source.startsWith('\uFEFF') ? 1 : 0
  const index = new Map<string, { node: AstNode; parent?: AstNode }[]>()
  const key = (kind: string, start: number, end: number) => kind + ':' + start + ':' + end
  const indexAst = (node: AstNode, parent?: AstNode) => {
    const span = astSpan(node, offsetShift, source.length)
    if (span) {
      const k = key(node.type, span.start, span.end)
      index.set(k, [...(index.get(k) ?? []), { node, parent }])
    }
    for (const child of node.children ?? []) indexAst(child, node)
  }
  indexAst(ast)
  const nodes: SourceNode[] = [], byId = new Map<string, SourceNode>()
  const walk = (node: ParsedNode, path: number[], parentId?: string) => {
    if (byId.has(node.id)) throw new Error('Duplicate renderer node ID; editing disabled')
    const mapped: SourceNode = { ref: { id: node.id, revision }, path, parentId,
      kind: node.type, children: node.children.map(n => n.id),
      semantic: { content: node.content, data: node.data, notes: node.notes } }
    const p = node.position
    if (!parsed.gfm) mapped.reason = 'GFM fallback: source editing disabled'
    else if (!p) mapped.reason = 'Synthetic or unmapped node'
    else {
      const start = p.start + offsetShift, end = p.end + offsetShift
      const matches = index.get(key(node.type, start, end))
      if (!matches || matches.length !== 1 || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
          start < offsetShift || end <= start || end > source.length) mapped.reason = 'Ambiguous source span'
      else {
        mapped.source = { start, end }
        mapped.ast = matches[0].node
        mapped.astParent = matches[0].parent
        mapped.label = labelSpan(source, node, mapped.ast, mapped.source, offsetShift)
        const block=node.type==='listItem'?mapped.ast.children?.[0]:mapped.ast
        const marker=block?markers.get(block):undefined
        if(marker){mapped.alias=marker.id;mapped.aliasSpan={start:marker.start,end:marker.end}}
        if(mapped.label&&marker&&marker.end===mapped.label.end&&marker.start>mapped.label.start)mapped.label={...mapped.label,end:marker.start}
        if (mapped.label) mapped.rawLabel = source.slice(mapped.label.start, mapped.label.end)
        else mapped.reason = 'Unsupported label syntax; use Markdown editor'
      }
    }
    nodes.push(mapped); byId.set(node.id, mapped)
    node.children.forEach((child, i) => walk(child, [...path, i], node.id))
  }
  walk(root, [])
  return { source, revision, rootId: root.id, nodes, byId, ast, offsetShift, gfm: parsed.gfm }
}
