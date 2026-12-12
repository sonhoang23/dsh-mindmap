import { astSpan, buildNodeSourceMap, containsAstType, lineEnd, lineStart } from './node-source-map.ts'
import type { AstNode, NodeRef, NodeSourceMap, SourceNode, SourceSpan } from './node-source-map.ts'

export interface SourcePatch extends SourceSpan { expected: string; text: string }
export type EditResult =
  | { ok: true; markdown: string; patches: SourcePatch[]; selection: NodeRef; map: NodeSourceMap; remap?: ReadonlyMap<string, string> }
  | { ok: false; code: string; message: string }

export function safeBoundary(source: string, offset: number) {
  if (offset <= 0 || offset >= source.length) return true
  const a = source.charCodeAt(offset - 1), b = source.charCodeAt(offset)
  return !(a >= 0xd800 && a <= 0xdbff && b >= 0xdc00 && b <= 0xdfff) &&
    !(source[offset - 1] === '\r' && source[offset] === '\n')
}

/** Immutable, exact-source patches; offsets are UTF-16 indices, not bytes. */
export function applySourcePatches(source: string, patches: readonly SourcePatch[]): string {
  const sorted = [...patches].sort((a, b) => a.start - b.start || a.end - b.end)
  let prior: SourcePatch | undefined
  for (const patch of sorted) {
    if (!Number.isSafeInteger(patch.start) || !Number.isSafeInteger(patch.end) ||
        patch.start < 0 || patch.end < patch.start || patch.end > source.length ||
        !safeBoundary(source, patch.start) || !safeBoundary(source, patch.end) ||
        source.slice(patch.start, patch.end) !== patch.expected ||
        (prior && (patch.start < prior.end || patch.start === prior.start)))
      throw new Error('Invalid, overlapping or stale source patch')
    prior = patch
  }
  let next = source
  for (const patch of sorted.reverse())
    next = next.slice(0, patch.start) + patch.text + next.slice(patch.end)
  return next
}

const error = (code: string, message: string): EditResult => ({ ok: false, code, message })
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const pathKey = (path: readonly number[]) => path.join('.')

/** Rename a label in a revision-bound immutable snapshot. Never infer a
 * target from rendered text or use a stale source range after a raw edit. */
export function renameNode(snapshot: NodeSourceMap, current: string, revision: number, ref: NodeRef, label: string): EditResult {
  if (snapshot.source !== current || snapshot.revision !== revision || ref.revision !== revision)
    return error('stale-revision', 'Draft changed; select the node again')
  const target = snapshot.byId.get(ref.id)
  if (!target?.label || target.rawLabel === undefined)
    return error('unsupported-node', target?.reason ?? 'Node has no verified editable label')
  if (!label || label !== label.trim() || /[\r\n\0]/.test(label))
    return error('invalid-label', 'Enter a non-empty single-line Markdown label')
  if (label === target.rawLabel)
    return { ok: true, markdown: current, patches: [], selection: ref, map: snapshot }
  if (revision === Number.MAX_SAFE_INTEGER) return error('revision-limit', 'Draft revision exhausted')
  try {
    const patch = { ...target.label, expected: target.rawLabel, text: label }
    const markdown = applySourcePatches(current, [patch])
    const next = buildNodeSourceMap(markdown, revision + 1)
    const afterByPath = new Map(next.nodes.map(node => [pathKey(node.path), node]))
    if (!next.gfm || next.nodes.length !== snapshot.nodes.length)
      return error('structure-changed', 'Label would change Markdown structure')
    const selected = afterByPath.get(pathKey(target.path))
    if (!selected || selected.rawLabel !== label || selected.alias !== target.alias)
      return error('structure-changed', 'Label would change its Markdown markers or syntax')
    for (const before of snapshot.nodes) {
      const after = afterByPath.get(pathKey(before.path))
      if (!after || before.kind !== after.kind || before.alias !== after.alias || before.children.length !== after.children.length ||
          !same(before.semantic.data, after.semantic.data) || !same(before.semantic.notes, after.semantic.notes) ||
          (before.ref.id !== ref.id && (!same(before.semantic.content, after.semantic.content) || before.rawLabel !== after.rawLabel)))
        return error('structure-changed', 'Label would change unrelated nodes or notes')
    }
    return { ok: true, markdown, patches: [patch], selection: selected.ref, map: next, remap: new Map(snapshot.nodes.map(n => [n.ref.id, afterByPath.get(pathKey(n.path))!.ref.id])) }
  } catch (cause) {
    return error('invalid-patch', cause instanceof Error ? cause.message : String(cause))
  }
}


export type StructuralCommand =
  | { kind: 'addChild' | 'addSibling'; label: string }
  | { kind: 'deleteSubtree' | 'deletePromote' }

export interface OwnedRange extends SourceSpan { blocks: readonly AstNode[] }
export function ownedRange(map: NodeSourceMap, target: SourceNode): OwnedRange | undefined {
  const { source, offsetShift } = map
  if (!target.ast || !target.source || (!target.label && target.kind!=='heading')) return
  let blocks: AstNode[] = [target.ast]
  if (target.kind === 'heading') {
    if (target.astParent !== map.ast || !target.ast.depth) return
    const siblings = map.ast.children ?? []
    const start = siblings.indexOf(target.ast)
    if (start < 0) return
    for (let i = start + 1; i < siblings.length; i++) {
      const block = siblings[i]
      if (block.type === 'heading' && (block.depth ?? 0) <= target.ast.depth) break
      blocks.push(block)
    }
  } else if (target.kind !== 'listItem' || target.astParent?.type !== 'list') return
  const spans = blocks.map(block => astSpan(block, offsetShift, source.length))
  if (spans.some(span => !span)) return
  const last = spans.at(-1)!
  if (!last) return
  const start = lineStart(source, target.source.start)
  const end = lineEnd(source, last.end)
  // Do not swallow text outside AST-owned lines (e.g. unusual inline constructs).
  if (!/^ *$/.test(source.slice(start, target.source.start).replace(/^\uFEFF/, '')) ||
      !/^[ \t]*$/.test(source.slice(last.end, end))) return
  return { start: Math.max(start, offsetShift), end, blocks }
}
export function listPrefix(map: NodeSourceMap, node: SourceNode) {
  if (node.kind !== 'listItem' || !node.source || !node.label) return
  const prefix = map.source.slice(lineStart(map.source, node.source.start), node.source.start).replace(/^\uFEFF/, '')
  const text = map.source.slice(node.source.start, node.label.start)
  const marker = /^(?:[-+*]|\d{1,9}[.)]) +/.exec(text)?.[0]
  if (!marker || !/^ *$/.test(prefix)) return
  return { indent: prefix, marker, task: typeof node.ast?.checked === 'boolean' ? '[ ] ' : '',
    childIndent: prefix + ' '.repeat(marker.length) }
}
export function eolAt(source: string, end: number) {
  if (source.startsWith('\r\n', end)) return '\r\n'
  if (source.startsWith('\n', end)) return '\n'
  return source.includes('\r\n') ? '\r\n' : '\n'
}
export function prefixMatches(path: readonly number[], prefix: readonly number[]) {
  return path.length >= prefix.length && prefix.every((value, index) => path[index] === value)
}
export function notesWithoutOrdinal(notes: unknown): unknown {
  return Array.isArray(notes) ? notes.map(note => {
    if (!note || typeof note !== 'object') return note
    const { after: _after, ...rest } = note as Record<string, unknown>
    return rest
  }) : notes
}
export const hiddenOrGlobal = new Set(['html', 'definition', 'footnoteDefinition', 'yaml'])
const promoteAllowed = new Set(['listItem', 'list', 'paragraph', 'text', 'emphasis', 'strong',
  'delete', 'inlineCode', 'link', 'image', 'linkReference', 'imageReference', 'mark'])
export function canPromoteList(node: AstNode): boolean {
  return promoteAllowed.has(node.type) && (node.children ?? []).every(canPromoteList)
}

/** A synthetic root has no editable label or AST-owned subtree. Append a
 * document-level heading/list at EOF and prove all existing paths and semantics
 * remain identical. No synthetic H1 insertion or whole-document serialization. */
export function appendDocumentChild(map:NodeSourceMap,label:string):EditResult{
  const root=map.byId.get(map.rootId)
  if(!map.gfm||root?.kind!=='root'||root.source||map.revision===Number.MAX_SAFE_INTEGER)return error('unsupported-root','Không thể thêm node cấp tài liệu an toàn.')
  if(!label||label!==label.trim()||/[\r\n\0]/.test(label))return error('invalid-label','Nhập tên node trên một dòng.')
  const last=map.byId.get(root.children.at(-1)??'')
  const eol=eolAt(map.source,map.source.length)
  const heading=last?.kind==='heading',depth=last?.ast?.depth
  const style=last?.kind==='listItem'?listPrefix(map,last):undefined
  // At document root an H2 (not a lone H1) preserves synthetic-root topology.
  const line=heading?'#'.repeat(depth??2)+' '+label:
    last?.kind==='listItem'?(style?.marker??'- ')+(style?.task??'')+label:'## '+label
  const kind=heading||!last?'heading':'listItem'
  const patch:SourcePatch={start:map.source.length,end:map.source.length,expected:'',text:eol+eol+line+eol}
  try{
    const markdown=applySourcePatches(map.source,[patch]),next=buildNodeSourceMap(markdown,map.revision+1)
    const byPath=new Map(next.nodes.map(n=>[pathKey(n.path),n])),remap=new Map<string,string>()
    if(!next.gfm||next.nodes.length!==map.nodes.length+1)return error('structure-changed','Không thể giữ cấu trúc khi thêm node cấp tài liệu.')
    for(const old of map.nodes){
      const node=byPath.get(pathKey(old.path))
      if(!node||node.kind!==old.kind||node.rawLabel!==old.rawLabel||node.alias!==old.alias||!same(node.semantic,old.semantic)||node.children.length!==old.children.length+(old.ref.id===root.ref.id?1:0))
        return error('structure-changed','Không thể giữ nguyên nội dung hoặc ghi chú.')
      remap.set(old.ref.id,node.ref.id)
    }
    const selected=byPath.get(pathKey([root.children.length]))
    if(!selected?.label||selected.kind!==kind||selected.rawLabel!==label||selected.children.length)return error('structure-changed','Tên node tạo cấu trúc Markdown khác.')
    return {ok:true,markdown,patches:[patch],map:next,selection:selected.ref,remap}
  }catch(cause){return error('invalid-patch',String(cause))}
}

/** Build expected path correspondence before mutating. Validate every
 * surviving node's semantic content, data and notes after reparsing. */
export function editNodeStructure(snapshot: NodeSourceMap, current: string, revision: number,
  ref: NodeRef, command: StructuralCommand): EditResult {
  if (snapshot.source !== current || snapshot.revision !== revision || ref.revision !== revision)
    return error('stale-revision', 'Draft changed; select the node again')
  const target = snapshot.byId.get(ref.id)
  if(target?.kind==='root'&&target.ref.id===snapshot.rootId&&command.kind==='addChild')return appendDocumentChild(snapshot,command.label)
  if (!target?.source || !target.ast || (!target.label && !(target.kind==='heading'&&(command.kind==='addChild'||command.kind==='addSibling'))))
    return error('unsupported-node', target?.reason ?? 'Node has no verified source')
  if (revision === Number.MAX_SAFE_INTEGER) return error('revision-limit', 'Draft revision exhausted')
  const owned = ownedRange(snapshot, target)
  if (!owned) return error('unsupported-range', 'Cannot prove the node subtree source range')
  const parent = target.parentId ? snapshot.byId.get(target.parentId) : undefined
  const adding = command.kind === 'addChild' || command.kind === 'addSibling'
  const promoting = command.kind === 'deletePromote'
  if (command.kind !== 'addChild' && !parent)
    return error('root-restricted', 'Cannot add a sibling or delete the document root')
  const editParent = command.kind === 'addChild' ? target : parent!
  const parentPath = editParent.path
  const index = command.kind === 'addChild' ? target.children.length : target.path.at(-1)! + (adding ? 1 : 0)
  const insertedCount = adding ? 1 : promoting ? target.children.length : 0
  const eol = eolAt(current, owned.end)
  let patch: SourcePatch
  let newKind: string | undefined
  let newLabel: string | undefined
  if (adding) {
    // TypeScript discriminant narrowing is explicit: only creation has label.
    if (!('label' in command)) return error('invalid-command', 'Missing label')
    newLabel = command.label
    if (!newLabel || newLabel !== newLabel.trim() || /[\r\n\0]/.test(newLabel))
      return error('invalid-label', 'Enter a non-empty single-line Markdown label')
    let line: string, separator = eol
    if (target.kind === 'heading') {
      const depth = target.ast.depth
      if (!depth || depth < 1 || depth > 6) return error('unsupported-depth', 'Invalid heading depth')
      const children = target.children.map(id => snapshot.byId.get(id)!)
      // Use a list when an existing heading owns only list children, or at
      // H6. Otherwise append a heading at the next valid depth.
      const listChild = command.kind === 'addChild' && (depth === 6 ||
        (children.length > 0 && children.every(child => child.kind === 'listItem')))
      if (listChild) {
        if (children.some(child => child.kind !== 'listItem')) return error('unsupported-child', 'Cannot create a list child after a heading subtree')
        const lastChild = children.at(-1)
        const style = lastChild ? listPrefix(snapshot, lastChild) : undefined
        if (lastChild && !style) return error('unsupported-list', 'Cannot verify child list marker')
        line = (style?.indent ?? '') + (style?.marker ?? '- ') + (style?.task ?? '') + newLabel
        newKind = 'listItem'
        if (owned.blocks.at(-1)?.type !== 'list') separator += eol
      } else {
        const newDepth = depth + (command.kind === 'addChild' ? 1 : 0)
        if (newDepth > 6) return error('unsupported-depth', 'Heading depth exceeds H6')
        line = '#'.repeat(newDepth) + ' ' + newLabel
        newKind = 'heading'
        separator += eol
      }
    } else {
      const style = listPrefix(snapshot, target)
      if (!style) return error('unsupported-list', 'Cannot verify list marker')
      if (command.kind === 'addChild') {
        const last = target.children.at(-1)
        const nested = last ? listPrefix(snapshot, snapshot.byId.get(last)!) : undefined
        if (last && !nested) return error('unsupported-list', 'Cannot verify nested list marker')
        line = (nested?.indent ?? style.childIndent) + (nested?.marker ?? '- ') + (nested?.task ?? '') + newLabel
      } else line = style.indent + style.marker + style.task + newLabel
      newKind = 'listItem'
    }
    patch = { start: owned.end, end: owned.end, expected: '', text: separator + line }
  } else {
    if (owned.blocks.some(block => containsAstType(block, hiddenOrGlobal)))
      return error('opaque-content', 'Subtree contains comments, definitions or hidden content; use Markdown editor')
    if (promoting) {
      // Initial safe subset: a plain list parent whose only non-label content
      // is nested lists. Reindent descendants, not a serialized replacement tree.
      if (target.kind !== 'listItem' || !target.children.length || !canPromoteList(target.ast) ||
          target.ast.children?.[0]?.type !== 'paragraph' ||
          target.ast.children.slice(1).some(block => block.type !== 'list'))
        return error('unsupported-promote', 'Promote-children is available for unambiguous nested lists only')
      const style = listPrefix(snapshot, target)
      const first = snapshot.byId.get(target.children[0])
      const childStyle = first ? listPrefix(snapshot, first) : undefined
      if (!style || !first?.source || !childStyle || childStyle.indent.length <= style.indent.length)
        return error('unsupported-promote', 'Cannot verify child indentation')
      if (target.children.some(id => listPrefix(snapshot, snapshot.byId.get(id)!)?.indent !== childStyle.indent))
        return error('unsupported-promote', 'Children use inconsistent indentation')
      const firstLine = lineStart(current, first.source.start)
      const delta = childStyle.indent.length - style.indent.length
      const raw = current.slice(firstLine, owned.end)
      const lines = raw.split(/(\r\n|\n)/)
      for (let i = 0; i < lines.length; i += 2) {
        if (!lines[i].trim()) continue
        if (!lines[i].startsWith(childStyle.indent)) return error('unsupported-promote', 'Ambiguous continuation indentation')
        lines[i] = lines[i].slice(delta)
      }
      patch = { start: owned.start, end: owned.end, expected: current.slice(owned.start, owned.end), text: lines.join('') }
    } else {
      let end = owned.end
      if (current.startsWith('\r\n', end)) end += 2
      else if (current.startsWith('\n', end)) end++
      patch = { start: owned.start, end, expected: current.slice(owned.start, end), text: '' }
    }
  }
  try {
    const markdown = applySourcePatches(current, [patch])
    const next = buildNodeSourceMap(markdown, revision + 1)
    if (!next.gfm) return error('structure-changed', 'Parser fallback after edit')
    const afterByPath = new Map(next.nodes.map(node => [pathKey(node.path), node]))
    const correspond = (path: readonly number[]): number[] | undefined => {
      if (!prefixMatches(path, parentPath) || path.length <= parentPath.length) return [...path]
      const sibling = path[parentPath.length]
      if (adding) return [...parentPath, sibling >= index ? sibling + 1 : sibling, ...path.slice(parentPath.length + 1)]
      if (sibling < index) return [...path]
      if (sibling > index) return [...parentPath, sibling - 1 + insertedCount, ...path.slice(parentPath.length + 1)]
      if (!promoting || path.length === parentPath.length + 1) return
      return [...parentPath, index + path[parentPath.length + 1], ...path.slice(parentPath.length + 2)]
    }
    const expected = new Set<string>()
    const remap = new Map<string, string>()
    for (const old of snapshot.nodes) {
      const newPath = correspond(old.path)
      if (!newPath) continue
      const key = pathKey(newPath)
      if (expected.has(key)) return error('structure-changed', 'Ambiguous node correspondence')
      expected.add(key)
      const node = afterByPath.get(key)
      if (node) remap.set(old.ref.id, node.ref.id)
      const isParent = old.ref.id === editParent.ref.id
      if (!node || old.kind !== node.kind || old.rawLabel !== node.rawLabel || old.alias !== node.alias ||
          !same(old.semantic.content, node.semantic.content) || !same(old.semantic.data, node.semantic.data) ||
          !same(isParent ? notesWithoutOrdinal(old.semantic.notes) : old.semantic.notes,
            isParent ? notesWithoutOrdinal(node.semantic.notes) : node.semantic.notes))
        return error('structure-changed', 'Edit would change unrelated Markdown nodes or notes')
    }
    const newPath = [...parentPath, index]
    let selected: SourceNode | undefined
    if (adding) {
      selected = afterByPath.get(pathKey(newPath))
      if (!selected || selected.kind !== newKind || selected.rawLabel !== newLabel || selected.children.length ||
          (Array.isArray(selected.semantic.notes) && selected.semantic.notes.length))
        return error('structure-changed', 'New label would change Markdown structure')
      expected.add(pathKey(newPath))
    } else {
      selected = afterByPath.get(pathKey(newPath)) ??
        (index > 0 ? afterByPath.get(pathKey([...parentPath, index - 1])) : undefined) ??
        afterByPath.get(pathKey(parentPath))
    }
    if (!selected || expected.size !== next.nodes.length || next.nodes.some(node => !expected.has(pathKey(node.path))))
      return error('structure-changed', 'Unexpected node topology after edit')
    return { ok: true, markdown, patches: [patch], selection: selected.ref, map: next, remap }
  } catch (cause) {
    return error('invalid-patch', cause instanceof Error ? cause.message : String(cause))
  }
}


export interface EditableNotes {
  span: SourceSpan
  /** Editor-friendly Markdown, normalized LF and without list indentation. */
  text: string
  indent: string
  existing: boolean
}

/**
 * Map only direct, contiguous paragraph notes with provable AST ownership.
 * Markmap's rendered notes omit source positions: never use them as offsets.
 * Opaque blocks (code, tables, HTML, references) stay in the raw MD editor.
 */
export function editableNodeNotes(map: NodeSourceMap, ref: NodeRef): EditableNotes | undefined {
  if (ref.revision !== map.revision || !map.gfm) return
  const target = map.byId.get(ref.id)
  if (!target?.ast || !target.source || !target.label) return
  let direct: AstNode[]
  if (target.kind === 'heading' && target.astParent === map.ast) {
    const siblings = map.ast.children ?? []
    const index = siblings.indexOf(target.ast)
    if (index < 0) return
    direct = []
    for (let i = index + 1; i < siblings.length && siblings[i].type !== 'heading'; i++) direct.push(siblings[i])
  } else if (target.kind === 'listItem' && target.astParent?.type === 'list') {
    direct = (target.ast.children ?? []).slice(1)
  } else return
  if (direct.some(block => block.type !== 'paragraph' && block.type !== 'list')) return
  const paragraphs = direct.filter(block => block.type === 'paragraph')
  if (paragraphs.some(block => containsAstType(block, hiddenOrGlobal))) return
  const semanticNotes = target.semantic.notes
  if (!Array.isArray(semanticNotes) || semanticNotes.length !== paragraphs.length ||
      semanticNotes.some(note => note?.block?.type !== 'paragraph')) return
  const source = map.source
  if (!paragraphs.length) {
    const end = lineEnd(source, target.label.end)
    // In a list, follow the first paragraph, not the full item subtree.
    // Its initial single-line label has already been verified by the mapper.
    const indent = target.kind === 'listItem' ? listPrefix(map, target)?.childIndent : ''
    if (indent === undefined) return
    return { span: { start: end, end }, text: '', indent, existing: false }
  }
  const firstIndex = direct.indexOf(paragraphs[0])
  if (paragraphs.some((block, i) => direct[firstIndex + i] !== block)) return
  const spans = paragraphs.map(block => astSpan(block, map.offsetShift, source.length))
  if (spans.some(span => !span)) return
  for (let i = 1; i < spans.length; i++)
    if (!/^\s*$/.test(source.slice(spans[i - 1]!.end, spans[i]!.start))) return
  const start = spans[0]!.start, end = spans.at(-1)!.end
  const indent = source.slice(lineStart(source, start), start)
  if (!/^ *$/.test(indent)) return
  const expected = target.kind === 'listItem' ? listPrefix(map, target)?.childIndent : ''
  if (expected === undefined || indent !== expected) return
  const lines = source.slice(start, end).split(/\r\n|\n/)
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) { lines[i] = ''; continue }
    if (!lines[i].startsWith(indent)) return // Lazy continuation is ambiguous.
    lines[i] = lines[i].slice(indent.length)
  }
  return { span: { start, end }, text: lines.join('\n'), indent, existing: true }
}

/** Edit existing direct paragraph notes, add notes to a note-free mapped node,
 * or clear its notes. Reparse and verify ownership and all other node semantics. */
export function updateNodeNotes(snapshot: NodeSourceMap, current: string, revision: number,
  ref: NodeRef, markdownNotes: string): EditResult {
  if (snapshot.source !== current || snapshot.revision !== revision || ref.revision !== revision)
    return error('stale-revision', 'Draft changed; select the node again')
  const target = snapshot.byId.get(ref.id)
  const notes = editableNodeNotes(snapshot, ref)
  if (!target || !notes) return error('unsupported-notes', 'Notes cannot be mapped safely; use Markdown editor')
  if (revision === Number.MAX_SAFE_INTEGER) return error('revision-limit', 'Draft revision exhausted')
  const value = markdownNotes.replace(/\r\n/g, '\n')
  if (/[\r\0]/.test(value) || (value && (!value.trim() || /^\n|\n$/.test(value))))
    return error('invalid-notes', 'Enter Markdown paragraphs without leading/trailing blank lines')
  if (value === notes.text)
    return { ok: true, markdown: current, patches: [], selection: ref, map: snapshot }
  const eol = eolAt(current, notes.span.end)
  const lines = value.split('\n')
  const indented = lines.map((line, i) => line && (i || !notes.existing) ? notes.indent + line : line).join(eol)
  const replacement = notes.existing ? indented :
    eol + eol + indented + (notes.span.end < current.length ? eol : '')
  try {
    const patch = { ...notes.span, expected: current.slice(notes.span.start, notes.span.end), text: replacement }
    const markdown = applySourcePatches(current, [patch])
    const next = buildNodeSourceMap(markdown, revision + 1)
    if (!next.gfm || next.nodes.length !== snapshot.nodes.length)
      return error('structure-changed', 'Notes would change Markdown tree structure')
    const byPath = new Map(next.nodes.map(node => [pathKey(node.path), node]))
    const selected = byPath.get(pathKey(target.path))
    if (!selected || editableNodeNotes(next, selected.ref)?.text !== value)
      return error('structure-changed', 'Notes would create an unsupported block or change ownership')
    for (const old of snapshot.nodes) {
      const node = byPath.get(pathKey(old.path))
      if (!node || old.kind !== node.kind || old.children.length !== node.children.length ||
          old.rawLabel !== node.rawLabel || old.alias!==node.alias || !same(old.semantic.content, node.semantic.content) ||
          !same(old.semantic.data, node.semantic.data) ||
          (old.ref.id !== ref.id && !same(old.semantic.notes, node.semantic.notes)))
        return error('structure-changed', 'Notes would change unrelated nodes')
    }
    return { ok: true, markdown, patches: [patch], selection: selected.ref, map: next, remap: new Map(snapshot.nodes.map(n => [n.ref.id, byPath.get(pathKey(n.path))!.ref.id])) }
  } catch (cause) {
    return error('invalid-patch', cause instanceof Error ? cause.message : String(cause))
  }
}

export type NodeCommand = StructuralCommand | { kind: 'rename'; label: string } | { kind: 'updateNotes'; notes: string }
export function executeNodeCommand(snapshot: NodeSourceMap, source: string, revision: number,
  ref: NodeRef, command: NodeCommand): EditResult {
  switch (command.kind) {
    case 'rename': return renameNode(snapshot, source, revision, ref, command.label)
    case 'updateNotes': return updateNodeNotes(snapshot, source, revision, ref, command.notes)
    default: return editNodeStructure(snapshot, source, revision, ref, command)
  }
}
