import { buildNodeSourceMap } from './node-source-map.ts'
import type { NodeRef, NodeSourceMap, SourceSpan } from './node-source-map.ts'

export interface SourcePatch extends SourceSpan { expected: string; text: string }
export type EditResult =
  | { ok: true; markdown: string; patches: SourcePatch[]; selection: NodeRef; map: NodeSourceMap }
  | { ok: false; code: string; message: string }

function safeBoundary(source: string, offset: number) {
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
    if (!selected || selected.rawLabel !== label)
      return error('structure-changed', 'Label would change its Markdown markers or syntax')
    for (const before of snapshot.nodes) {
      const after = afterByPath.get(pathKey(before.path))
      if (!after || before.kind !== after.kind || before.children.length !== after.children.length ||
          !same(before.semantic.data, after.semantic.data) || !same(before.semantic.notes, after.semantic.notes) ||
          (before.ref.id !== ref.id && (!same(before.semantic.content, after.semantic.content) || before.rawLabel !== after.rawLabel)))
        return error('structure-changed', 'Label would change unrelated nodes or notes')
    }
    return { ok: true, markdown, patches: [patch], selection: selected.ref, map: next }
  } catch (cause) {
    return error('invalid-patch', cause instanceof Error ? cause.message : String(cause))
  }
}
