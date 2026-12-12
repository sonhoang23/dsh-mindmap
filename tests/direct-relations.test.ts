import {describe,it,expect} from 'vitest'
import {buildNodeSourceMap} from '../src/client/node-source-map.ts'
import {connectNodes,retargetRelation,toggleSelected,connectionPorts,gestureMoved,changeGroup,selectedBranches,marqueeRect,marqueeSelection,edgePanDelta} from '../src/client/direct-relations.ts'
import {readRelations} from '../src/client/relations.ts'
import {EditHistory} from '../src/client/edit-history.ts'
import {executeNodeCommand} from '../src/client/node-editor.ts'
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

describe('P15 result placement with real-world Markdown',()=>{
  for(const [name,body,parent] of [
    ['siblings under branch','# Root\n## Tư duy phản biện\n- A\n- B\n- C\n','Tư duy phản biện'],
    ['synthetic multiple H1','# A\n# B\n# C\n',undefined],
    ['no H1','## A\n## B\n## C\n',undefined],
    ['pure list','- A\n- B\n- C\n',undefined],
    ['ordered list','1. A\n2. B\n3. C\n',undefined],
    ['Setext root','Root\n====\n## A\n## B\n## C\n',undefined],
    ['mixed branches','# A\n- B\n# C\n',undefined],
    ['BOM + CRLF','\uFEFF## A\r\n## B\r\n## C\r\n',undefined],
  ] as const){
    it('creates one result in '+name,()=>{
      const m=map(hydrateSidecar(body)),frame=connectNodes(m,{sources:sources(m),label:'phải học'},[])
      const next=map(frame.source),target=next.byId.get(frame.selected!)!,links=readRelations(frame.source,next).links
      expect(next.nodes.length).toBe(m.nodes.length+1)
      expect(target.rawLabel).toBe('phải học')
      if(parent)expect(next.byId.get(target.parentId!)?.rawLabel).toBe(parent)
      expect(links.map(e=>e.target)).toEqual(Array(3).fill(target.ref.id))
      expect(splitMindmap(frame.source).markdown).not.toMatch(/dshRelations|\{#/)
      for(const label of ['A','B','C'])expect(next.nodes.filter(n=>n.rawLabel===label)).toHaveLength(1)
    })
  }
  it('creates a single-source child in the source branch',()=>{
    const m=map(),id=by(m,'A'),frame=connectNodes(m,{sources:[id],label:'Result'},[])
    const next=map(frame.source)
    expect(next.byId.get(frame.selected!)?.parentId).toBe(id)
  })
  it('preserves existing notes, duplicate labels, links and UUID anchors while creating a result',()=>{
    const m=map(hydrateSidecar('## Branch\n- A\n- A\n- B\n\n## Other\nA note.\n- C\n'))
    const ids=m.nodes.filter(n=>['A','B'].includes(n.rawLabel??'')).map(n=>n.ref.id)
    const first=connectNodes(m,{sources:[ids[0]!],target:by(m,'C')},[]),before=map(first.source)
    const edge=readRelations(first.source,before).links[0]!
    const frame=connectNodes(before,{sources:ids,label:'Result'},[])
    const next=map(frame.source),links=readRelations(frame.source,next).links
    expect(links).toHaveLength(4)
    expect(links.find(e=>e.id===edge.id)).toMatchObject({from:edge.from,to:edge.to})
    expect(frame.source).toContain('A note.')
  })
})

describe('P15 atomic group commands',()=>{
  it('duplicates and deletes distinct selected branches in one undo frame',()=>{
    const m=map(),ids=sources(m)
    const copy=changeGroup(m,ids,'duplicate',[])
    expect(map(copy.source).nodes.length).toBe(m.nodes.length+3)
    const del=changeGroup(m,ids,'delete',[])
    expect(map(del.source).nodes.map(n=>n.rawLabel)).toEqual(['Root','D'])
    const h=new EditHistory({source:m.source,folded:[]});h.commit(del);expect(h.undo()?.source).toBe(m.source)
  })
  it('moves selected branches together and prevents moving into themselves',()=>{
    const m=map(),ids=sources(m),d=by(m,'D')
    const next=map(changeGroup(m,ids,'move',[],d).source)
    expect(next.byId.get(by(next,'D'))?.children).toHaveLength(3)
    expect(()=>changeGroup(m,ids,'move',[],ids[0])).toThrow()
  })
  it('normalizes overlapping branch selections',()=>{
    const m=map(hydrateSidecar('# Root\n## A\n### A1\n## B\n'))
    expect(selectedBranches(m,[by(m,'A'),by(m,'A1'),by(m,'B')])).toEqual([by(m,'A'),by(m,'B')])
    expect(()=>selectedBranches(m,[m.rootId])).toThrow()
  })
})

it('selects only centers within a reversed marquee and clamps auto-pan',()=>{
 const a=marqueeRect({x:100,y:100},{x:10,y:10})
 expect(marqueeSelection([{id:'a',rect:{x:20,y:20,width:10,height:10}},{id:'b',rect:{x:100,y:100,width:30,height:30}}],a)).toEqual(['a'])
 const v={x:0,y:0,width:400,height:300}
 expect(edgePanDelta({x:2,y:150},v).x).toBeGreaterThan(0)
 expect(edgePanDelta({x:399,y:150},v).x).toBeLessThan(0)
 expect(edgePanDelta({x:200,y:150},v)).toEqual({x:0,y:0})
 expect(edgePanDelta({x:-1,y:150},v)).toEqual({x:0,y:0})
})

it('batches many convergence edges in a large map without adding inline IDs',()=>{
 const body='# Root\n'+Array.from({length:1000},(_,i)=>'## Node '+i).join('\n')+'\n',m=map(hydrateSidecar(body))
 const ids=m.nodes.slice(1,101).map(n=>n.ref.id),target=m.nodes.at(-1)!.ref.id
 const frame=connectNodes(m,{sources:ids,target},[])
 expect(readRelations(frame.source,map(frame.source)).links).toHaveLength(100)
 expect(splitMindmap(frame.source).markdown).toBe(body)
})

describe('P15 CRUD and relation integrity',()=>{
 it('adds directly to a synthetic root, renames and deletes the new child without modifying old nodes',()=>{
  const m=map(hydrateSidecar('## A\n## B\n## C\n'))
  const root=m.byId.get(m.rootId)!
  expect(root.kind).toBe('root')
  const added=executeNodeCommand(m,m.source,m.revision,root.ref,{kind:'addChild',label:'Result'})
  if(!added.ok)throw Error(added.message)
  const renamed=executeNodeCommand(added.map,added.markdown,added.map.revision,added.selection,{kind:'rename',label:'Kết quả'})
  if(!renamed.ok)throw Error(renamed.message)
  const deleted=executeNodeCommand(renamed.map,renamed.markdown,renamed.map.revision,renamed.selection,{kind:'deleteSubtree'})
  if(!deleted.ok)throw Error(deleted.message)
  expect(deleted.map.nodes.map(n=>n.rawLabel)).toEqual(m.nodes.map(n=>n.rawLabel))
 })
 it('retains linked UUIDs on group move, creates no copied links, and deletes only incident links',()=>{
  const m=map(),frame=connectNodes(m,{sources:sources(m),target:by(m,'D')},[]),before=map(frame.source)
  const initial=readRelations(frame.source,before).links
  const moved=changeGroup(before,sources(before),'move',[],by(before,'D')),next=map(moved.source)
  expect(readRelations(moved.source,next).links.map(e=>[e.id,e.from,e.to])).toEqual(initial.map(e=>[e.id,e.from,e.to]))
  const dup=changeGroup(before,[by(before,'A'),by(before,'B')],'duplicate',[])
  expect(readRelations(dup.source,map(dup.source)).links).toHaveLength(3)
  const del=changeGroup(before,[by(before,'A'),by(before,'B')],'delete',[])
  expect(readRelations(del.source,map(del.source)).links.map(e=>e.id)).toEqual([initial[2]!.id])
 })
})
