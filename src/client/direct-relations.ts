import { buildNodeSourceMap } from './node-source-map.ts'
import type { NodeSourceMap } from './node-source-map.ts'
import { executeNodeCommand } from './node-editor.ts'
import { changeRelation,readRelations,remapRelations,relationDefaults } from './relations.ts'
import type { RelationAppearance } from './relations.ts'
import { frameForCommand } from './edit-history.ts'
import type { EditFrame } from './edit-history.ts'

export type ConnectRequest={sources:readonly string[];target:string}|{sources:readonly string[];label:string}
export type ConnectionGesture={kind:'connect';sources:readonly string[]}|{kind:'endpoint';id:string;end:'source'|'target'}
export function toggleSelected(ids:readonly string[],id:string):string[]{
  return ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]
}
/** One atomic operation in the shared history; intermediate strings never
 * enter the editor, disk or history. One tree parent; all other edges are
 * independent relationships. */
export function connectNodes(map:NodeSourceMap,request:ConnectRequest,folded:readonly string[],appearance:RelationAppearance={...relationDefaults,style:'solid'}):EditFrame{
  const ids=[...new Set(request.sources)]
  if(!ids.length||ids.length>500||ids.some(id=>!map.byId.get(id)?.label))throw Error('Chọn các node nguồn Markdown hợp lệ.')
  const state=readRelations(map.source,map)
  if(state.warning)throw Error(state.warning)
  let current=map,target:string,sources=ids,frame:EditFrame={source:map.source,folded}
  if('label' in request){
    const root=map.byId.get(map.rootId)
    if(!root?.label)throw Error('Node gốc không hỗ trợ tạo nhánh kết quả; hãy tạo node đích trước.')
    const label=request.label.trim()
    if(!label)throw Error('Nhập tên node kết quả.')
    const result=executeNodeCommand(map,map.source,map.revision,root.ref,{kind:'addChild',label})
    if(!result.ok)throw Error(result.message)
    frame=frameForCommand(result,folded)
    frame.source=remapRelations(map,result)
    target=result.selection.id
    sources=ids.map(id=>result.remap?.get(id)??id)
    current=buildNodeSourceMap(frame.source,map.revision)
  }else target=request.target
  if(!current.byId.get(target)?.label||sources.includes(target))throw Error('Node đích phải khác các node nguồn.')
  const present=readRelations(current.source,current)
  if(present.warning)throw Error(present.warning)
  const missing=sources.filter(id=>!present.links.some(e=>e.source===id&&e.target===target))
  if(present.links.length+missing.length>500)throw Error('Tối đa 500 đường nối.')
  for(const id of missing){
    const source=changeRelation(current,{kind:'upsert',from:id,to:target,appearance})
    current=buildNodeSourceMap(source,map.revision)
  }
  return {...frame,source:current.source,selected:target}
}
export function retargetRelation(map:NodeSourceMap,id:string,end:'source'|'target',node:string):string{
  const state=readRelations(map.source,map)
  if(state.warning)throw Error(state.warning)
  const edge=state.links.find(e=>e.id===id)
  if(!edge)throw Error('Liên kết đã thay đổi.')
  if(edge[end]===node)return map.source
  const from=end==='source'?node:edge.source,to=end==='target'?node:edge.target
  const {style,arrow,color,label}=edge
  return changeRelation(map,{kind:'upsert',id,from,to,appearance:{style,arrow,color,label}})
}
