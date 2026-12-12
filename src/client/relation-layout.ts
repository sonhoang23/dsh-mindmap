import { treeLayout } from '@markmap/render'
import type { ViewOptions } from './viewer-options.ts'
import type { ResolvedRelation } from './relations.ts'

type Layout=NonNullable<ViewOptions['layout']>
type Constraint={source:string;target:string}
export const maxGraphNodes=1500
/** Keep all structural parent constraints. Add one-way relation constraints
 * only when they cannot create a cycle. Feedback remains visible but is not a
 * positioning constraint; undirected/bidirectional links do not imply order. */
export function graphRanks(ids:readonly string[],structural:readonly Constraint[],relations:readonly ResolvedRelation[]):Map<string,number>{
  const index=new Map(ids.map((id,i)=>[id,i]))
  if(index.size!==ids.length)return new Map()
  const next=ids.map(()=>new Set<number>()),incoming=new Int32Array(ids.length)
  const add=(a:number,b:number)=>{
    if(a===b||next[a]!.has(b))return false
    next[a]!.add(b);incoming[b]=incoming[b]!+1;return true
  }
  for(const e of structural){const a=index.get(e.source),b=index.get(e.target);if(a!==undefined&&b!==undefined)add(a,b)}
  const order=()=>{
    const degree=incoming.slice(),ready:number[]=[]
    for(let i=0;i<ids.length;i++)if(degree[i]===0)ready.push(i)
    for(let i=0;i<ready.length;i++)for(const b of next[ready[i]!]!){degree[b]=degree[b]!-1;if(degree[b]===0)ready.push(b)}
    return ready
  }
  const structuralOrder=order()
  if(structuralOrder.length!==ids.length)return new Map()
  const positions=new Int32Array(ids.length)
  structuralOrder.forEach((id,i)=>{positions[id]=i})
  let ordered=true
  // Reuse a generation-stamped visited array and stack instead of allocating
  // a Set/string walk for every accepted constraint.
  const seen=new Uint32Array(ids.length),stack:number[]=[]
  let generation=0
  const reaches=(start:number,target:number)=>{
    if(start===target)return true
    if(!next[start]!.size)return false
    generation++
    if(generation>0xffffffff){seen.fill(0);generation=1}
    stack.length=0;stack.push(start);seen[start]=generation
    while(stack.length){
      const n=stack.pop()!
      for(const v of next[n]!){
        if(v===target)return true
        if(seen[v]!==generation){seen[v]=generation;stack.push(v)}
      }
    }
    return false
  }
  for(const e of relations){
    if(e.arrow!=='one')continue
    const a=index.get(e.source),b=index.get(e.target)
    if(a===undefined||b===undefined||a===b||next[a]!.has(b))continue
    const forward=ordered&&positions[a]!<positions[b]!
    if(!forward&&reaches(b,a))continue
    add(a,b)
    // A backwards accepted constraint invalidates the fast path. Do not
    // rebuild the complete order per edge; use bounded walks until final rank.
    if(!forward)ordered=false
  }
  const finalOrder=ordered?structuralOrder:order()
  if(finalOrder.length!==ids.length)return new Map()
  const ranks=new Int32Array(ids.length)
  for(const a of finalOrder)for(const b of next[a]!)ranks[b]=Math.max(ranks[b]!,ranks[a]!+1)
  return new Map(ids.map((id,i)=>[id,ranks[i]!]))
}
/** Two deterministic barycentric sweeps cluster related nodes in nearby
 * ranks. This is a heuristic, not an optimal obstacle-routing solver. */
export function orderGraphColumns(columns:readonly (readonly string[])[],edges:readonly Constraint[]):string[][]{
  const order=columns.map(c=>[...c]),rank=new Map<string,number>()
  order.forEach((c,i)=>c.forEach(id=>rank.set(id,i)))
  const neighbors=new Map<string,string[]>()
  for(const e of edges){
    if(!rank.has(e.source)||!rank.has(e.target)||rank.get(e.source)===rank.get(e.target))continue
    for(const [a,b] of [[e.source,e.target],[e.target,e.source]] as const){const list=neighbors.get(a)??[];list.push(b);neighbors.set(a,list)}
  }
  const positions=new Map<string,number>()
  const update=(i:number)=>order[i]!.forEach((id,j)=>positions.set(id,(j+.5)/order[i]!.length))
  order.forEach((_,i)=>update(i))
  const sweep=(indices:number[],forward:boolean)=>{
    for(const i of indices){
      const score=new Map(order[i]!.map(id=>{
        const n=(neighbors.get(id)??[]).filter(a=>forward?rank.get(a)!<i:rank.get(a)!>i)
        return [id,n.length?n.reduce((sum,a)=>sum+positions.get(a)!,0)/n.length:positions.get(id)!]
      }))
      order[i]!.sort((a,b)=>score.get(a)!-score.get(b)!);update(i)
    }
  }
  const indices=order.map((_,i)=>i)
  sweep(indices,true);sweep([...indices].reverse(),false);sweep(indices,true)
  return order
}
export function connectedLayout(links:readonly ResolvedRelation[]):Layout{
  return {name:'dsh-connected-graph',layout(root,options){
    const base=treeLayout.layout(root,options)
    if(!links.length||base.nodes.length>maxGraphNodes)return base
    const ids=base.nodes.map(n=>n.node.id)
    const structural=base.nodes.flatMap(n=>n.parent?[{source:n.parent.node.id,target:n.node.id}]:[])
    const ranks=graphRanks(ids,structural,links)
    if(!ranks.size||Math.max(...ranks.values())>128)return base
    const columns=new Map<number,typeof base.nodes>()
    for(const n of base.nodes){const rank=ranks.get(n.node.id)!;const col=columns.get(rank)??[];col.push(n);columns.set(rank,col)}
    let x=0,minY=Infinity,maxY=-Infinity,right=0
    const rowGap=Math.max(22,(options.siblingGap??5)*3),colGap=Math.max(80,options.levelGap??80)
    const sorted=[...columns].sort((a,b)=>a[0]-b[0]),byId=base.byId
    const ordered=orderGraphColumns(sorted.map(([,nodes])=>nodes.map(n=>n.node.id)),[...structural,...links])
    for(const ids of ordered){
      const nodes=ids.map(id=>byId.get(id)!)
      const height=nodes.reduce((sum,n)=>sum+n.rect.height,0)+rowGap*(nodes.length-1)
      let y=-height/2,width=0
      for(const n of nodes){
        n.rect={...n.rect,x,y}
        width=Math.max(width,n.rect.width);minY=Math.min(minY,y);maxY=Math.max(maxY,y+n.rect.height)
        y+=n.rect.height+rowGap
      }
      right=x+width;x=right+colGap
    }
    return {...base,bounds:{x:0,y:minY,width:right,height:maxY-minY}}
  }}
}

/** P20: only relocate the convergent target subtree; ordinary tree branches
 * retain their coordinates. Structural parent identity remains untouched. */
export function hybridLayout(links:readonly ResolvedRelation[],moved=new Set<string>()):Layout{
  return {name:'dsh-hybrid-convergence',layout(root,options){
    moved.clear()
    const base=treeLayout.layout(root,options)
    if(base.nodes.length>maxGraphNodes)return base
    const groups=new Map<string,Set<string>>()
    for(const e of links){
      if(e.arrow!=='one'||!base.byId.has(e.source)||!base.byId.has(e.target))continue
      const ids=groups.get(e.target)??new Set<string>();ids.add(e.source);groups.set(e.target,ids)
    }
    const candidates=[...groups].filter(([,ids])=>ids.size>1)
    if(!candidates.length)return base
    const structural=base.nodes.flatMap(n=>n.parent?[{source:n.parent.node.id,target:n.node.id}]:[])
    const ranks=graphRanks(base.nodes.map(n=>n.node.id),structural,links)
    candidates.sort(([a],[b])=>(ranks.get(a)??0)-(ranks.get(b)??0))
    const children=new Map<string,typeof base.nodes>()
    for(const n of base.nodes)if(n.parent){const id=n.parent.node.id,list=children.get(id)??[];list.push(n);children.set(id,list)}
    const gap=Math.max(80,options.levelGap??80)
    const pad=12
    for(const [target,ids] of candidates){
      const node=base.byId.get(target)!
      if(!node.parent||!ranks.has(target)||[...ids].some(id=>(ranks.get(id)??0)>=ranks.get(target)!))continue
      const branch=[node]
      for(let i=0;i<branch.length;i++)branch.push(...(children.get(branch[i]!.node.id)??[]))
      const members=new Set(branch.map(n=>n.node.id))
      if([...ids].some(id=>members.has(id)))continue
      const sources=[...ids].map(id=>base.byId.get(id)!.rect)
      const center=sources.reduce((sum,r)=>sum+r.y+r.height/2,0)/sources.length
      const right=Math.max(...sources.map(r=>r.x+r.width))
      const dy=center-node.rect.y-node.rect.height/2
      let dx=Math.max(0,right+gap-node.rect.x)
      // Reserve a clear column for the translated subtree, without moving
      // unrelated branches or touching the underlying Markdown hierarchy.
      for(const n of base.nodes){
        if(members.has(n.node.id))continue
        for(const b of branch){
          const top=b.rect.y+dy,bottom=top+b.rect.height
          if(top<n.rect.y+n.rect.height+pad&&bottom>n.rect.y-pad)
            dx=Math.max(dx,n.rect.x+n.rect.width+pad-b.rect.x)
        }
      }
      for(const b of branch)b.rect={...b.rect,x:b.rect.x+dx,y:b.rect.y+dy}
      moved.add(target)
    }
    if(!moved.size)return base
    let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity
    for(const n of base.nodes){const r=n.rect;x=Math.min(x,r.x);y=Math.min(y,r.y);right=Math.max(right,r.x+r.width);bottom=Math.max(bottom,r.y+r.height)}
    return {...base,bounds:{x,y,width:right-x,height:bottom-y}}
  }}
}
