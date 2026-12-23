import type { NodeRef, NodeSourceMap, SourceNode } from './node-source-map.ts'

export interface MoveTargetOption {
  ref: NodeRef
  label: string
}

function visibleLabel(node:SourceNode):string{return node.rawLabel?.trim()||node.alias?.trim()||`(${node.kind})`}

function searchKey(value:string):string{return value.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[Đđ]/g,'d').toLowerCase()}

function segmentLabels(map:NodeSourceMap):Map<string,string>{
  const labels=new Map(map.nodes.map(node=>[node.ref.id,visibleLabel(node)]))
  const markDuplicates=(siblings:SourceNode[])=>{
    const counts=new Map<string,number>()
    for(const sibling of siblings){const label=visibleLabel(sibling);counts.set(label,(counts.get(label)??0)+1)}
    const indices=new Map<string,number>()
    for(const sibling of siblings){
      const label=visibleLabel(sibling),total=counts.get(label)??0
      if(total<2)continue
      const index=(indices.get(label)??0)+1
      indices.set(label,index);labels.set(sibling.ref.id,`${label} (${index})`)
    }
  }
  for(const parent of map.nodes){
    if(parent.children.length<2)continue
    markDuplicates(parent.children.map(id=>map.byId.get(id)).filter((node):node is SourceNode=>Boolean(node)))
  }
  const roots=map.nodes.filter(node=>node.parentId===undefined)
  if(roots.length>1)markDuplicates(roots)
  return labels
}

function breadcrumb(map:NodeSourceMap,node:SourceNode,segments:ReadonlyMap<string,string>):string{
  const labels:string[]=[]
  const seen=new Set<string>()
  let current:SourceNode|undefined=node
  while(current&&!seen.has(current.ref.id)&&labels.length<=map.nodes.length){
    seen.add(current.ref.id)
    labels.unshift(segments.get(current.ref.id)??visibleLabel(current))
    current=current.parentId?map.byId.get(current.parentId):undefined
  }
  return labels.join(' › ')
}

function searchNodeTargets(
  map:NodeSourceMap,
  query:string,
  include:(node:SourceNode)=>boolean,
  format?:(node:SourceNode,pathLabel:string)=>string,
):MoveTargetOption[]{
  const tokens=searchKey(query.trim()).split(/\s+/).filter(Boolean)
  const labelsByNode=segmentLabels(map)
  return map.nodes.flatMap(node=>{
    if(!include(node))return []
    const raw=breadcrumb(map,node,labelsByNode)
    const label=format?format(node,raw):raw
    if(tokens.length){
      const haystack=searchKey(label)
      if(!tokens.every(token=>haystack.includes(token)))return []
    }
    return [{ref:node.ref,label}]
  })
}

/** Search safe move destinations by visible label or ancestor path. */
export function findMoveTargets(map:NodeSourceMap,from:NodeRef,query=''):MoveTargetOption[]{
  if(from.revision!==map.revision)return []
  const source=map.byId.get(from.id)
  if(!source)return []
  return searchNodeTargets(map,query,node=>!(node.ref.id===source.ref.id||node.path.length>source.path.length&&source.path.every((part,index)=>node.path[index]===part)))
}

/** Search all mapped and read-only nodes by label or ancestor path for picker navigation. */
export function findPickerTargets(map:NodeSourceMap,query=''):MoveTargetOption[]{
  return searchNodeTargets(map,query,()=>true,(node,label)=>node.label?label:`${label} (chỉ đọc)`)
}

/** Step an active listbox index with wrap-around when navigating filtered targets. */
export function stepTargetIndex(current:number,length:number,delta:-1|1):number{
  if(length<=0)return -1
  if(current<0||current>=length)return delta>0?0:length-1
  return (current+delta+length)%length
}

/** Cap visible listbox DOM items on huge maps while reporting omitted matches. */
export function limitTargets(targets:readonly MoveTargetOption[],limit=150):{items:readonly MoveTargetOption[];truncated:number}{
  if(targets.length<=limit)return {items:targets,truncated:0}
  return {items:targets.slice(0,limit),truncated:targets.length-limit}
}
