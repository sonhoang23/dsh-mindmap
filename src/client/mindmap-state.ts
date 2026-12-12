import { isMap, parseDocument } from 'yaml'

export type ViewportState = [number, number, number]
export type ReadingState = {
  viewport?: ViewportState
  collapsed?: string[]
  level?: 'document' | 'all' | '1' | '2' | '3' | '4'
  mode?: 'overview' | 'reading'
  graphLayout?: true
  hideRelations?:true
  hideStructural?:true
}
export type StatePatch = {
  markmap?: Record<string, unknown>
  reading?: Partial<Record<keyof ReadingState, unknown>>
}
const STATE = 'dsh-mindmap'
const APPEARANCE = new Set(['wrapWidth', 'layout', 'theme', 'colorScheme', 'color', 'colorDepth',
  'levelGap', 'siblingGap', 'fitPadding', 'fitMaxScale', 'minScale', 'maxScale'])
const READING = new Set(['viewport', 'collapsed', 'level', 'mode', 'graphLayout','hideRelations','hideStructural'])
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}

function split(source: string) {
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : ''
  const text = source.slice(bom.length)
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const opening = /^---[ \t]*\r?\n/.exec(text)
  if (!opening) return { bom, eol, header: '', body: text, opening: '', closing: '' }
  const rest = text.slice(opening[0].length)
  const closing = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m.exec(rest)
  if (!closing) throw new Error('Frontmatter chưa đóng; không thể lưu cấu hình an toàn.')
  return { bom, eol, header: rest.slice(0, closing.index), body: rest.slice(closing.index + closing[0].length),
    opening: opening[0], closing: closing[0] }
}

function documentOf(header: string) {
  const doc = parseDocument(header, { uniqueKeys: true })
  if (doc.errors.length || (doc.contents !== null && !isMap(doc.contents)))
    throw new Error('Frontmatter YAML không hợp lệ hoặc không phải mapping.')
  return doc
}

export function validViewport(value: unknown): ViewportState | undefined {
  if (!Array.isArray(value) || value.length !== 3 ||
      !value.every(v => typeof v === 'number' && Number.isFinite(v)) ||
      value[0] < 0.000001 || value[0] > 100 || Math.abs(value[1]) > 1e8 || Math.abs(value[2]) > 1e8) return
  return [value[0], value[1], value[2]]
}
export function readDocumentState(source: string): { markmap: Record<string, unknown>; reading: ReadingState } {
  try {
    const doc = documentOf(split(source).header)
    const value = record(doc.toJS({ maxAliasCount: 100 }))
    const raw = record(value[STATE])
    const reading: ReadingState = {}
    const viewport = validViewport(raw.viewport)
    if (viewport) reading.viewport = viewport
    if (Array.isArray(raw.collapsed) && raw.collapsed.length <= 4096 &&
        raw.collapsed.every(v => typeof v === 'string' && /^(?:root|[a-z0-9]{7})$/.test(v)))
      reading.collapsed = [...new Set(raw.collapsed as string[])]
    const level = String(raw.level)
    if (['document', 'all', '1', '2', '3', '4'].includes(level)) reading.level = level as ReadingState['level']
    if (raw.mode === 'reading' || raw.mode === 'overview') reading.mode = raw.mode
    if (raw.graphLayout === true) reading.graphLayout = true
    if(raw.hideRelations===true)reading.hideRelations=true
    if(raw.hideStructural===true)reading.hideStructural=true
    return { markmap: record(value.markmap), reading }
  } catch { return { markmap: {}, reading: {} } }
}

// Only managed fields are changed. Keep the exact body and line endings; YAML
// AST preserves comments and unknown keys (serialization may normalize spacing).
// Fail closed for ambiguous/malformed metadata rather than overwriting it.
export function patchMarkdownState(source: string, patch: StatePatch): string {
  const parts = split(source)
  const doc = documentOf(parts.header)
  let changed = false
  for (const [key, changes, allowed] of [
    ['markmap', patch.markmap, APPEARANCE], [STATE, patch.reading, READING],
  ] as const) {
    if (!changes) continue
    const entries = Object.entries(changes).filter(([k, v]) => allowed.has(k) && v !== undefined)
    if (!entries.length) continue
    const existing = doc.get(key, true)
    if (existing !== undefined && !isMap(existing) && !(key === 'markmap' && doc.get(key) === true))
      throw new Error('Không thể cập nhật mapping ' + key + ' an toàn.')
    const previous = record(record(doc.toJS({ maxAliasCount: 100 }))[key])
    const effective = entries.filter(([k, v]) => v === null ? doc.hasIn([key, k]) :
      JSON.stringify(previous[k]) !== JSON.stringify(v))
    if (!effective.length) continue
    if (!isMap(existing)) {
      const node = doc.createNode({})
      if (isMap(node)) node.flow = true
      doc.set(key, node)
    }
    for (const [k, v] of effective) {
      if (v === null) doc.deleteIn([key, k])
      else doc.setIn([key, k], v)
    }
    const map = doc.get(key, true)
    if (isMap(map) && !map.items.length && !map.comment && !map.commentBefore) {
      if (key === 'markmap') doc.set(key, true)
      else doc.delete(key)
    }
    changed = true
  }
  if (!changed) return source
  const header = doc.toString({ lineWidth: 0 }).replace(/\n/g, parts.eol)
  return parts.bom + (parts.opening || '---' + parts.eol) + header +
    (parts.closing || '---' + parts.eol + parts.eol) + parts.body
}

export function mergeStatePatch(a: StatePatch, b: StatePatch): StatePatch {
  return { markmap: { ...a.markmap, ...b.markmap }, reading: { ...a.reading, ...b.reading } }
}
export function captureViewport(transform: { k: number; x: number; y: number }, width: number, height: number): ViewportState | undefined {
  if (width <= 0 || height <= 0) return
  const { k, x, y } = transform
  const round = (n: number, digits: number) => Number(n.toFixed(digits))
  return validViewport([round(k, 7), round((width / 2 - x) / k, 2), round((height / 2 - y) / k, 2)])
}
export function viewportTranslation([k, cx, cy]: ViewportState, width: number, height: number) {
  return { k, x: width / 2 - cx * k, y: height / 2 - cy * k }
}

// An explicit edit of YAML wins over queued automatic state for that field.
// Body-only edits keep the queued state; do not silently overwrite authored
// frontmatter after the user's manual save.
export function reconcileStatePatch(base: string, draft: string, pending: StatePatch): StatePatch {
  const before = readDocumentState(base)
  const after = readDocumentState(draft)
  const unchanged = (a: Record<string, unknown>, b: Record<string, unknown>, changes: Record<string, unknown> | undefined) =>
    Object.fromEntries(Object.entries(changes ?? {}).filter(([key]) => JSON.stringify(a[key]) === JSON.stringify(b[key])))
  return {
    markmap: unchanged(before.markmap, after.markmap, pending.markmap),
    reading: unchanged(before.reading, after.reading, pending.reading),
  }
}

/** Relations are explicit content edits, not automatic reading-state patches. */
export function readRelationMetadata(source: string): unknown {
  return record(documentOf(split(source).header).toJS({ maxAliasCount: 100 })).dshRelations
}
export function writeRelationMetadata(source: string, value: unknown): string {
  const parts = split(source), doc = documentOf(parts.header)
  if (value === undefined) {
    if (!doc.has('dshRelations')) return source
    doc.delete('dshRelations')
  } else doc.set('dshRelations', value)
  return parts.bom + (parts.opening || '---' + parts.eol) +
    doc.toString({ lineWidth: 0 }).replace(/\n/g, parts.eol) +
    (parts.closing || '---' + parts.eol + parts.eol) + parts.body
}

/** Human-authored relations use a separate, opt-in YAML key. */
export function readCompactRelationMetadata(source:string):unknown{
  return record(documentOf(split(source).header).toJS({maxAliasCount:100})).relations
}
export function writeCompactRelationMetadata(source:string,value:unknown):string{
  const parts=split(source),doc=documentOf(parts.header)
  doc.set('relations',value)
  return parts.bom+(parts.opening||'---'+parts.eol)+doc.toString({lineWidth:0}).replace(/\n/g,parts.eol)+
    (parts.closing||'---'+parts.eol+parts.eol)+parts.body
}

/** Sidecar adapters alone use this virtual frontmatter. Never write the
 * virtual editor representation as a clean Markdown file. Unknown YAML
 * properties belong to the content and survive the split. */
const SIDECAR_KEYS=['markmap','dsh-mindmap','dshRelations','relations'] as const
export function extractMindmapMetadata(source:string){
  const parts=split(source),doc=documentOf(parts.header),values=record(doc.toJS({maxAliasCount:100}))
  const metadata={markmap:values.markmap,reading:values['dsh-mindmap'],graph:values.dshRelations,compact:values.relations}
  if(!SIDECAR_KEYS.some(k=>doc.has(k)))return {markdown:source,...metadata}
  for(const key of SIDECAR_KEYS)doc.delete(key)
  const keep=isMap(doc.contents)&&doc.contents.items.length>0||!!doc.comment||!!doc.commentBefore
  const markdown=keep?parts.bom+parts.opening+doc.toString({lineWidth:0}).replace(/\n/g,parts.eol)+parts.closing+parts.body:parts.bom+parts.body
  return {markdown,...metadata}
}
export function attachMindmapMetadata(source:string,metadata:{markmap?:unknown;reading?:unknown;graph?:unknown}):string{
  const parts=split(source),doc=documentOf(parts.header)
  if(SIDECAR_KEYS.some(k=>doc.has(k)))throw Error('Markdown chứa cấu hình Mindmap nội tuyến; hãy chuyển đổi trước.')
  doc.set('markmap',metadata.markmap??true)
  if(metadata.reading!==undefined)doc.set('dsh-mindmap',metadata.reading)
  if(metadata.graph!==undefined)doc.set('dshRelations',metadata.graph)
  return parts.bom+(parts.opening||'---'+parts.eol)+doc.toString({lineWidth:0}).replace(/\n/g,parts.eol)+(parts.closing||'---'+parts.eol)+parts.body
}
