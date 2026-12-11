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
  const reaches=(start:string,target:string)=>{
    const seen=new Set<string>(),stack=[start]
    while(stack.length){const n=stack.pop()!;if(n===target)return true;if(seen.has(n))continue;seen.add(n);for(const v of next.get(n)??[])stack.push(v)}
    return false
  }
  for(const e of [...relations].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}))){
    if(e.arrow!=='one'||!next.has(e.source)||!next.has(e.target)||reaches(e.target,e.source))continue
    add(e.source,e.target)
  }
  const ranks=new Map(ids.map(id=>[id,0])),ready=ids.filter(id=>incoming.get(id)===0)
  for(let i=0;i<ready.length;i++){
    const a=ready[i]!
    for(const b of next.get(a)!){
      ranks.set(b,Math.max(ranks.get(b)!,ranks.get(a)!+1))
      const degree=incoming.get(b)!-1;incoming.set(b,degree)
      if(degree===0)ready.push(b)
    }
  }
  return ready.length===ids.length?ranks:new Map()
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
    for(const [,nodes] of [...columns].sort((a,b)=>a[0]-b[0])){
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
