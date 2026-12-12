import {describe,it,expect} from 'vitest'
import {buildNodeSourceMap} from '../src/client/node-source-map.ts'
import {connectNodes,retargetRelation,toggleSelected,connectionPorts,gestureMoved} from '../src/client/direct-relations.ts'
import {readRelations} from '../src/client/relations.ts'
import {EditHistory} from '../src/client/edit-history.ts'
import {hydrateSidecar,splitMindmap} from '../src/client/sidecar.ts'
const body='# Root\n## A\n## B\n## C\n## D\n'
const map=(s=hydrateSidecar(body))=>buildNodeSourceMap(s,0)
const by=(m:ReturnType<typeof map>,label:string)=>m.nodes.find(n=>n.rawLabel===label)!.ref.id
const sources=(m:ReturnType<typeof map>)=>['A','B','C'].map(n=>by(m,n))
describe('direct connection transactions',()=>{
  it('creates three edges in a single undo step without changing clean Markdown',()=>{
    const m=map(),h=new EditHistory({source:m.source,folded:[]})
    const frame=connectNodes(m,{sources:sources(m),target:by(m,'D')},[])
    h.commit(frame)
    expect(readRelations(frame.source,map(frame.source)).links).toHaveLength(3)
    expect(splitMindmap(frame.source).markdown).toBe(body)
    expect(h.undo()?.source).toBe(m.source)
    expect(h.redo()?.source).toBe(frame.source)
    expect(connectNodes(map(frame.source),{sources:sources(m),target:by(m,'D')},[]).source).toBe(frame.source)
  })
  it('creates exactly one new result node, links all sources, and undoes both together',()=>{
    const m=map(),h=new EditHistory({source:m.source,folded:[]})
    const frame=connectNodes(m,{sources:sources(m),label:'Result'},[])
    const next=map(frame.source),edges=readRelations(frame.source,next).links
    expect(next.nodes.filter(n=>n.rawLabel==='Result')).toHaveLength(1)
    expect(edges.map(e=>e.target)).toEqual(Array(3).fill(by(next,'Result')))
    h.commit(frame);expect(h.undo()?.source).toBe(m.source)
  })
  it('rejects self/invalid sources atomically and toggles unique selection',()=>{
    const m=map()
    expect(()=>connectNodes(m,{sources:sources(m),target:by(m,'A')},[])).toThrow()
    expect(()=>connectNodes(m,{sources:['missing'],label:'Result'},[])).toThrow()
    expect(toggleSelected(['a','b'],'a')).toEqual(['b'])
    expect(toggleSelected(['a'],'b')).toEqual(['a','b'])
  })
  it('retargets either endpoint while retaining legacy edge ID and appearance',()=>{
    const m=map(),frame=connectNodes(m,{sources:[by(m,'A')],target:by(m,'B')},[]),first=map(frame.source)
    const edge=readRelations(frame.source,first).links[0]!
    const next=retargetRelation(first,edge.id,'target',by(first,'D'))
    const e=readRelations(next,map(next)).links[0]!
    expect(e).toMatchObject({id:edge.id,source:edge.source,target:by(first,'D'),style:edge.style,color:edge.color})
    const moved=retargetRelation(map(next),e.id,'source',by(first,'C'))
    expect(readRelations(moved,map(moved)).links[0]?.source).toBe(by(first,'C'))
    expect(()=>retargetRelation(first,edge.id,'target',edge.source)).toThrow()
  })
  it('supports existing compact syntax and preserves authored IDs',()=>{
    const m=map('---\nrelations: []\n---\n# Root\n## A {#a}\n## B {#b}\n## C {#c}\n## D {#d}\n')
    const frame=connectNodes(m,{sources:sources(m),target:by(m,'D')},[])
    expect(readRelations(frame.source,map(frame.source)).links).toHaveLength(3)
    expect(frame.source).toContain('## A {#a}')
    expect(frame.source).not.toContain('dshRelations:')
  })
})

describe('direct gesture geometry',()=>{
  it('exposes four outward ports for large nodes and a single distinct touch target at low zoom',()=>{
    const view={x:0,y:0,width:320,height:240}
    expect(connectionPorts({x:100,y:80,width:90,height:60},view,false)).toHaveLength(4)
    expect(connectionPorts({x:100,y:80,width:20,height:15},view,true)).toEqual([{x:129,y:87.5}])
    expect(connectionPorts({x:100,y:80,width:90,height:15},view,true)).toHaveLength(2)
    expect(connectionPorts({x:100,y:80,width:15,height:90},view,true)).toHaveLength(2)
    expect(connectionPorts({x:306,y:80,width:12,height:15},view,true)).toEqual([{x:297,y:87.5}])
    expect(gestureMoved({x:0,y:0},{x:4,y:4})).toBe(false)
    expect(gestureMoved({x:0,y:0},{x:8,y:0})).toBe(true)
  })
})
