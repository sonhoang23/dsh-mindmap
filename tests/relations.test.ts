import { describe,expect,it } from 'vitest'
import { buildNodeSourceMap } from '../src/client/node-source-map.ts'
import { changeRelation,readRelations,relationDefaults,remapRelations } from '../src/client/relations.ts'
import { executeNodeCommand } from '../src/client/node-editor.ts'
const source='# Root\n## Alpha\n- A leaf\n## Beta\n## Gamma\n'
const mapOf=(s=source)=>buildNodeSourceMap(s,0)
const node=(m:ReturnType<typeof mapOf>,label:string)=>m.nodes.find(n=>n.rawLabel===label)!
const connect=(s:string,a:string,b:string)=>{const m=mapOf(s);return changeRelation(m,{kind:'upsert',from:node(m,a).ref.id,to:node(m,b).ref.id,appearance:relationDefaults})}
describe('Markdown relations',()=>{
  it('supports convergence and cycles without cloning nodes',()=>{
    let s=connect(source,'Alpha','Gamma');s=connect(s,'Beta','Gamma');s=connect(s,'Gamma','Alpha')
    const state=readRelations(s,mapOf(s))
    expect(state.warning).toBeUndefined();expect(state.links).toHaveLength(3)
    expect(mapOf(s).nodes.map(n=>n.rawLabel)).toEqual(mapOf().nodes.map(n=>n.rawLabel))
    expect(s).toContain(source)
  })
  it('remaps rename and removes only incident relations on delete',()=>{
    let s=connect(source,'Alpha','Gamma');s=connect(s,'Beta','Gamma')
    const m=mapOf(s),r=executeNodeCommand(m,s,0,node(m,'Alpha').ref,{kind:'rename',label:'Renamed'})
    if(!r.ok)throw Error(r.message)
    s=remapRelations(m,r)
    const after=mapOf(s)
    expect(readRelations(s,after).links[0]?.source).toBe(node(after,'Renamed').ref.id)
    const d=executeNodeCommand(after,s,0,node(after,'Renamed').ref,{kind:'deleteSubtree'})
    if(!d.ok)throw Error(d.message)
    s=remapRelations(after,d);expect(readRelations(s,mapOf(s)).links).toHaveLength(1)
  })
  it('guards raw tree changes and rejects duplicates and self links',()=>{
    const s=connect(source,'Alpha','Gamma')
    expect(()=>connect(s,'Alpha','Gamma')).toThrow()
    expect(()=>connect(s,'Alpha','Alpha')).toThrow()
    const raw=s.replace('## Alpha','## Changed')
    expect(readRelations(raw,mapOf(raw)).warning).toBeTruthy()
    expect(readRelations(raw,mapOf(raw)).links).toEqual([])
    expect(readRelations(changeRelation(mapOf(raw),{kind:'reset'})).warning).toBeUndefined()
  })
})
