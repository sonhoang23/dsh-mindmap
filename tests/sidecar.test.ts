import { describe,expect,it } from 'vitest'
import { sidecarPath,sourceFingerprint,splitMindmap,hydrateSidecar,parseSidecar,serializeSidecar,selectSidecar,stageSidecar,editCleanMarkdown } from '../src/client/sidecar.ts'
import { buildNodeSourceMap } from '../src/client/node-source-map.ts'
import { changeRelation,readRelations,relationDefaults } from '../src/client/relations.ts'
const body='# Root\n## A\n## B\n## C\n'
const map=(s:string)=>buildNodeSourceMap(s,0)
describe('sidecar document foundation',()=>{
  it('roundtrips pure Markdown and uses unambiguous companion paths',()=>{
    const pair=splitMindmap(hydrateSidecar(body))
    expect(pair.markdown).toBe(body)
    expect(sidecarPath('folder/test.mindmap.md')).toBe('folder/test.mindmap.json')
    expect(sidecarPath('folder/test.md')).toBe('folder/test.md.mindmap.json')
    expect(sourceFingerprint(body.replace(/\n/g,'\r\n'))).toBe(pair.record.fingerprint)
  })
  it('generates UUIDs without putting them in the content',()=>{
    const virtual=hydrateSidecar(body),m=map(virtual)
    const source=changeRelation(m,{kind:'upsert',from:m.nodes[1]!.ref.id,to:m.nodes[3]!.ref.id,appearance:relationDefaults})
    const pair=splitMindmap(source)
    expect(pair.markdown).toBe(body)
    expect(Object.keys(pair.record.graph!.anchors).every(id=>/^a-[0-9a-f-]{36}$/.test(id))).toBe(true)
    const opened=hydrateSidecar(pair.markdown,parseSidecar(serializeSidecar({version:1,current:pair.record})).current)
    expect(readRelations(opened,map(opened)).links).toHaveLength(1)
    const next=editCleanMarkdown(opened,body.replace('## A','## Changed'))
    expect(readRelations(next,map(next)).warning).toBeTruthy()
  })
  it('migrates compact aliases and grouped links, preserving unrelated metadata',()=>{
    const legacy='---\ntags: [test]\nmarkmap: true\nrelations:\n  - from: [a, b]\n    to: c\n---\n# Root\n## A {#a}\n## B {#b}\n## C {#c}\n'
    const pair=splitMindmap(legacy)
    expect(pair.markdown).toContain('tags:')
    expect(pair.markdown).not.toMatch(/relations:|markmap:|\{#/)
    const opened=hydrateSidecar(pair.markdown,pair.record)
    expect(readRelations(opened,map(opened)).links).toHaveLength(2)
  })
  it('selects old/new record after an interrupted pair write and refuses third version',()=>{
    const a=splitMindmap(hydrateSidecar(body)),b=splitMindmap(hydrateSidecar(body+'## D\n'))
    const staged=stageSidecar(a.record,b.record)
    expect(selectSidecar(staged,a.markdown).record).toEqual(a.record)
    expect(selectSidecar(staged,b.markdown).record).toEqual(b.record)
    expect(()=>selectSidecar(staged,'# Other')).toThrow()
    expect(selectSidecar({version:1,current:a.record},'# Other').changed).toBe(true)
    expect(stageSidecar(a.record,a.record).pending).toBeUndefined()
  })
})
