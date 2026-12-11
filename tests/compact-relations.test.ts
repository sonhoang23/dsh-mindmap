import { describe,expect,it } from 'vitest'
import { parse } from '@markmap/parse'
import { buildNodeSourceMap } from '../src/client/node-source-map.ts'
import { relationAliasPlugin } from '../src/client/relation-syntax.ts'
import { readRelations,changeRelation,relationDefaults,remapRelations } from '../src/client/relations.ts'
import { executeNodeCommand } from '../src/client/node-editor.ts'
import { advancedNodeCommand,moveBranchTo } from '../src/client/advanced-node-editor.ts'
import { readCompactRelationMetadata,patchMarkdownState } from '../src/client/mindmap-state.ts'
const source="---\nmarkmap: true\ndsh-mindmap:\n  graphLayout: true\nrelations:\n  - from: [knowledge, skill, tools]\n    to: product\n    style: solid\n  - from: product\n    to: knowledge\n    style: dashed\n    label: Phản hồi\n---\n\n# Modern Freedom\n\n## Kiến thức {#knowledge}\n\n## Kỹ năng {#skill}\n\n## Công cụ {#tools}\n\n## Sản phẩm số {#product}\n"
const map=(s=source)=>buildNodeSourceMap(s,0)
const read=(s=source)=>readRelations(s,map(s))
const pick=(m:ReturnType<typeof map>,alias:string)=>m.nodes.find(n=>n.alias===alias)!
describe('human-friendly Markdown relations',()=>{
  it('expands grouped sources and scalar feedback, strips aliases in source and renderer',()=>{
    const m=map(),state=read()
    expect(state.warning).toBeUndefined()
    expect(state.format).toBe('compact')
    expect(state.links.map(e=>[e.from,e.to,e.style])).toEqual([['knowledge','product','solid'],['skill','product','solid'],['tools','product','solid'],['product','knowledge','dashed']])
    expect(m.nodes.map(n=>n.rawLabel)).toEqual(['Modern Freedom','Kiến thức','Kỹ năng','Công cụ','Sản phẩm số'])
    let renderedSource=source
    const renderPlugin=relationAliasPlugin(undefined,()=>renderedSource)
    const render=parse(source,{plugins:[renderPlugin]})
    expect(render.root.children.map(n=>n.id)).toEqual(m.nodes.slice(1).map(n=>n.ref.id))
    expect(JSON.stringify(render.root.children.map(n=>n.content))).not.toContain('{#')
    renderedSource=source.replace('Kiến thức {#knowledge}','Đọc {#knowledge}')
    const updated=parse(renderedSource,{plugins:[renderPlugin]})
    expect(updated.root.children.map(n=>n.id)).toEqual(map(renderedSource).nodes.slice(1).map(n=>n.ref.id))
    expect(state.links[0]).toMatchObject({arrow:'one',color:'#d58a37',label:''})
  })
  it('supports list aliases, duplicate labels, closing heading markers and CRLF',()=>{
    const s='---\r\nrelations:\r\n  - from: one\r\n    to: two\r\n---\r\n# Root\r\n## Same {#one} ##\r\n- Same {#two}\r\n'
    const m=map(s)
    expect(m.nodes.map(n=>[n.rawLabel,n.alias])).toEqual([['Root',undefined],['Same','one'],['Same','two']])
    expect(read(s).links).toHaveLength(1)
  })
  it('does not reinterpret plain legacy labels or escaped/code markers',()=>{
    const old='# Root\n## Label {#x}\n'
    expect(map(old).nodes[1]?.rawLabel).toBe('Label {#x}')
    const s='---\nrelations: []\n---\n# Root\n## Code `{#code}`\n## Escaped \\{#escaped}\n'
    expect(map(s).nodes.filter(n=>n.alias)).toHaveLength(0)
  })
  it('fails closed on duplicate IDs, unknown targets, self edges, duplicate pairs and mixed formats',()=>{
    for(const s of [source.replace('{#skill}','{#knowledge}'),source.replace('to: product','to: missing'),source.replace('to: product','to: knowledge'),source.replace('[knowledge, skill, tools]','[knowledge, knowledge]'),source.replace('relations:','dshRelations: {}\nrelations:')]){
      expect(read(s).warning).toBeTruthy();expect(read(s).links).toEqual([])
    }
  })
  it('keeps links on raw rename/reorder and visual rename/move',()=>{
    const raw=source.replace('Kiến thức {#knowledge}','Học hỏi {#knowledge}')
    expect(read(raw).links).toHaveLength(4)
    const m=map(),r=executeNodeCommand(m,source,0,pick(m,'knowledge').ref,{kind:'rename',label:'Học hỏi'})
    if(!r.ok)throw Error(r.message)
    const renamed=remapRelations(m,r)
    expect(renamed).toContain('Học hỏi {#knowledge}')
    expect(read(renamed).links).toHaveLength(4)
    const n=map(renamed),move=moveBranchTo(n,renamed,0,pick(n,'knowledge').ref,pick(n,'tools').ref,'after')
    if(!move.ok)throw Error(move.message)
    expect(read(remapRelations(n,move)).links).toHaveLength(4)
  })
  it('removes incident links after visual delete and does not duplicate aliases on copy',()=>{
    const m=map(),dup=advancedNodeCommand(m,source,0,pick(m,'skill').ref,'duplicate')
    if(!dup.ok)throw Error(dup.message)
    const duplicated=remapRelations(m,dup)
    expect(map(duplicated).nodes.filter(n=>n.alias==='skill')).toHaveLength(1)
    expect(read(duplicated).links).toHaveLength(4)
    const d=executeNodeCommand(m,source,0,pick(m,'skill').ref,{kind:'deleteSubtree'})
    if(!d.ok)throw Error(d.message)
    expect(read(remapRelations(m,d)).links).toHaveLength(3)
  })
  it('visual relation editing stays compact and assigns IDs for untagged endpoints',()=>{
    const s=source+'\n## New node\n',m=map(s)
    const next=changeRelation(m,{kind:'upsert',from:m.nodes.at(-1)!.ref.id,to:pick(m,'product').ref.id,appearance:{...relationDefaults,style:'solid'}})
    const alias=map(next).nodes.find(n=>n.rawLabel==='New node')?.alias!
    expect(alias).toMatch(/^node-[0-9a-f-]{36}$/)
    expect(next).not.toContain('dshRelations:')
    expect(read(next).links).toHaveLength(5)
    expect(readCompactRelationMetadata(next)).toEqual(expect.arrayContaining([expect.objectContaining({from:['knowledge','skill','tools',alias],to:'product',style:'solid'})]))
    const state=read(next),e=state.links.find(e=>e.from===alias)!
    const changed=changeRelation(map(next),{kind:'upsert',id:e.id,from:e.source,to:e.target,appearance:{...relationDefaults,label:'Updated'}})
    expect(read(changed).links.find(e=>e.from===alias)?.label).toBe('Updated')
    expect(read(patchMarkdownState(changed,{reading:{viewport:[1,2,3]}})).links).toHaveLength(5)
    const reset=changeRelation(map(changed),{kind:'reset'})
    expect(readCompactRelationMetadata(reset)).toEqual([])
    expect(map(reset).nodes.find(n=>n.alias==='product')?.rawLabel).toBe('Sản phẩm số')
  })
})
