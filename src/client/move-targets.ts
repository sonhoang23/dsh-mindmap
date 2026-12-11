import type { NodeRef, NodeSourceMap, SourceNode } from './node-source-map.ts'

export interface MoveTargetOption {
  ref: NodeRef
  label: string
}

function visibleLabel(node:SourceNode):string{return node.rawLabel?.trim()||node.alias?.trim()||`(${node.kind})`}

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

/** Search safe move destinations by visible label or ancestor path. */
export function findMoveTargets(map:NodeSourceMap,from:NodeRef,query=''):MoveTargetOption[]{
  if(from.revision!==map.revision)return []
  const source=map.byId.get(from.id)
  if(!source)return []
  const needle=query.trim().normalize('NFKC').toLowerCase()
  const labelsByNode=segmentLabels(map)
  return map.nodes.flatMap(node=>{
    if(node.ref.id===source.ref.id||node.path.length>source.path.length&&source.path.every((part,index)=>node.path[index]===part))return []
    const label=breadcrumb(map,node,labelsByNode)
    if(needle&&!label.normalize('NFKC').toLowerCase().includes(needle))return []
    return [{ref:node.ref,label}]
  })
}
