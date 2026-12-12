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
  const next=new Map(ids.map(id=>[id,new Set<string>()]))
  const incoming=new Map(ids.map(id=>[id,0]))
  const add=(a:string,b:string)=>{
    const set=next.get(a)
    if(!set||!next.has(b)||a===b||set.has(b))return
    set.add(b);incoming.set(b,incoming.get(b)!+1)
  }
  for(const e of structural)add(e.source,e.target)
  const topological=()=>{
    const remaining=new Map(incoming),ready=ids.filter(id=>remaining.get(id)===0)
    for(let i=0;i<ready.length;i++)for(const b of next.get(ready[i]!)!){
      const degree=remaining.get(b)!-1;remaining.set(b,degree)
      if(degree===0)ready.push(b)
    }
    return ready
  }
  let order=topological()
  if(order.length!==ids.length)return new Map()
  let position=new Map(order.map((id,i)=>[id,i]))
  const reaches=(start:string,target:string)=>{
    const seen=new Set<string>(),stack=[start]
    while(stack.length){const n=stack.pop()!;if(n===target)return true;if(seen.has(n))continue;seen.add(n);for(const v of next.get(n)??[])stack.push(v)}
    return false
  }
  for(const e of relations){
    const a=e.source,b=e.target,targets=next.get(a)
    if(e.arrow!=='one'||!targets||!next.has(b)||a===b||targets.has(b))continue
    // A forward edge in the current topological order cannot form a cycle.
    // Only backwards edges need a reachability walk; rebuild order only if
    // such an edge is actually accepted.
    const backward=position.get(a)!>=position.get(b)!
    if(backward&&reaches(b,a))continue
    add(a,b)
    if(backward){
      order=topological()
      if(order.length!==ids.length)return new Map()
      position=new Map(order.map((id,i)=>[id,i]))
    }
  }
  const ranks=new Map(ids.map(id=>[id,0]))
  for(const a of order)for(const b of next.get(a)!)
    ranks.set(b,Math.max(ranks.get(b)!,ranks.get(a)!+1))
  return ranks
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
