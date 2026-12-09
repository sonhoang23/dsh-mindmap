import { describe, expect, it } from 'vitest'
import { captureViewport, patchMarkdownState, readDocumentState, viewportTranslation, mergeStatePatch, reconcileStatePatch } from '../src/client/mindmap-state.ts'

describe('Markdown-backed mindmap state', () => {
  it('creates compact frontmatter and preserves the Markdown body exactly', () => {
    const body = '# Title\r\n\r\n- item  \r\n'
    const next = patchMarkdownState(body, { markmap: { wrapWidth: 400 }, reading: { viewport: [1.8, 420, 310] } })
    expect(next.endsWith(body)).toBe(true)
    expect(next).toContain('markmap: {')
    expect(readDocumentState(next)).toEqual({ markmap: { wrapWidth: 400 }, reading: { viewport: [1.8, 420, 310] } })
  })
  it('keeps unrelated metadata, comments, BOM and body; converts markmap true', () => {
    const input = '\uFEFF---\r\n# keep me\r\ntitle: Example\r\nmarkmap: true\r\n---\r\n# Body\r\n'
    const next = patchMarkdownState(input, { markmap: { layout: 'tree' }, reading: { collapsed: [] } })
    expect(next.startsWith('\uFEFF---\r\n')).toBe(true)
    expect(next).toContain('# keep me')
    expect(next).toContain('title: Example')
    expect(next.endsWith('# Body\r\n')).toBe(true)
    expect(readDocumentState(next).reading.collapsed).toEqual([])
  })
  it('changes only explicitly supplied keys and is idempotent', () => {
    const input = '---\nmarkmap: {wrapWidth: 280, theme: cards, custom: abc}\ndsh-mindmap: {level: "3"}\n---\n# A\n'
    const patch = { markmap: { wrapWidth: 400 }, reading: { viewport: [2, 1, 2] } }
    const next = patchMarkdownState(input, patch)
    expect(readDocumentState(next).markmap).toEqual({ wrapWidth: 400, theme: 'cards', custom: 'abc' })
    expect(readDocumentState(next).reading.level).toBe('3')
    expect(patchMarkdownState(next, patch)).toBe(next)
    expect(readDocumentState(patchMarkdownState(next, { markmap: { wrapWidth: null } })).markmap.wrapWidth).toBeUndefined()
  })
  it('rejects invalid YAML / unsafe mappings and ignores malformed reading state', () => {
    expect(() => patchMarkdownState('---\nmarkmap: [\n---\n# A', { markmap: { layout: 'tree' } })).toThrow()
    expect(() => patchMarkdownState('---\nmarkmap: false\n---\n# A', { markmap: { layout: 'tree' } })).toThrow()
    expect(() => patchMarkdownState('---\n# not closed', { reading: { level: 'all' } })).toThrow()
    expect(readDocumentState('---\ndsh-mindmap: {viewport: [0, 1, 2], collapsed: [invalid!]}\n---\n# A').reading).toEqual({})
  })
  it('keeps the world center when the panel size changes', () => {
    const state = captureViewport({ k: 2, x: -300, y: -100 }, 800, 400)!
    expect(state).toEqual([2, 350, 150])
    expect(viewportTranslation(state, 400, 200)).toEqual({ k: 2, x: -500, y: -200 })
    expect(captureViewport({ k: 2, x: 0, y: 0 }, 0, 400)).toBeUndefined()
  })
  it('coalesces changes without losing earlier independent keys', () => {
    expect(mergeStatePatch({ markmap: { wrapWidth: 400 }, reading: { level: '3' } }, { reading: { collapsed: [] } }))
      .toEqual({ markmap: { wrapWidth: 400 }, reading: { level: '3', collapsed: [] } })
  })
})

describe('manual editor precedence', () => {
  it('retains pending view state after body-only edits, but not explicit YAML edits', () => {
    const source = '---\nmarkmap: {wrapWidth: 280, layout: tree}\ndsh-mindmap: {level: "2"}\n---\n# Body'
    const pending = { markmap: { wrapWidth: 400, layout: 'two-sided' }, reading: { level: '3', viewport: [1.8, 420, 310] } }
    expect(reconcileStatePatch(source, source + '\n- more', pending)).toEqual(pending)
    const edited = source.replace('280', '180').replace('"2"', '"4"')
    expect(reconcileStatePatch(source, edited, pending)).toEqual({
      markmap: { layout: 'two-sided' }, reading: { viewport: [1.8, 420, 310] },
    })
  })
})
