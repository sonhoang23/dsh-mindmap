import { buildNodeSourceMap } from './node-source-map.ts'
import type { NodeSourceMap } from './node-source-map.ts'
import { executeNodeCommand,prefixMatches } from './node-editor.ts'
import { advancedNodeCommand,moveBranchTo } from './advanced-node-editor.ts'
import { changeRelation,readRelations,remapRelations,relationDefaults } from './relations.ts'
import type { RelationAppearance } from './relations.ts'
import { frameForCommand } from './edit-history.ts'
import type { EditFrame } from './edit-history.ts'
import type { Point,Rect } from './relation-geometry.ts'

export type ConnectRequest={sources:readonly string[];target:string}|{sources:readonly string[];label:string}
export type ConnectionGesture={kind:'connect';sources:readonly string[]}|{kind:'endpoint';id:string;end:'source'|'target'}
export const gestureMoved=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)>7
/** Keep hit areas separate at low zoom and choose visible outward ports. */
export function connectionPorts(rect:Rect,view:Rect,compact:boolean):Point[]{
  const offset=compact?9:5,minimum=compact?50:36
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2
  const points=[{x:rect.x-offset,y},{x:rect.x+rect.width+offset,y},{x,y:rect.y-offset},{x,y:rect.y+rect.height+offset}]
  const visible=points.filter(p=>p.x>=view.x&&p.x<=view.x+view.width&&p.y>=view.y&&p.y<=view.y+view.height)
  if(rect.width<minimum&&rect.height<minimum)return [visible.find(p=>p===points[1])??visible[0]].filter((p):p is Point=>Boolean(p))
  if(rect.height<minimum)return visible.filter(p=>p===points[0]||p===points[1])
  if(rect.width<minimum)return visible.filter(p=>p===points[2]||p===points[3])
  return visible
}
/** Deepest common ancestor, including the single-source node itself. */
export function commonParent(map:NodeSourceMap,ids:readonly string[]):string{
  if(!ids.length)throw Error('Chưa chọn node nguồn.')
  const paths=ids.map(id=>{const n=map.byId.get(id);if(!n)throw Error('Node nguồn đã đổi.');return n.path})
  const prefix=[...paths[0]!]
  for(const path of paths)while(prefix.length&&!prefix.every((v,i)=>path[i]===v))prefix.pop()
  return map.nodes.find(n=>n.path.length===prefix.length&&n.path.every((v,i)=>prefix[i]===v))?.ref.id??map.rootId
}
export function createResultNode(map:NodeSourceMap,ids:readonly string[],label:string){
  // Try closest parent first. Mixed Markdown may not support append-child
  // at the requested depth. The existing guarded command proves each candidate.
  let parent=map.byId.get(commonParent(map,ids))
  let reason=''
  while(parent){
    const result=executeNodeCommand(map,map.source,map.revision,parent.ref,{kind:'addChild',label})
    if(result.ok)return result
    reason=result.message
    // A root-level sibling is a useful fallback for mixed heading/list trees.
    const last=map.byId.get(parent.children.at(-1)??'')
    if(last){
      const sibling=executeNodeCommand(map,map.source,map.revision,last.ref,{kind:'addSibling',label})
      if(sibling.ok)return sibling
    }
    parent=parent.parentId?map.byId.get(parent.parentId):undefined
  }
  throw Error('Không thể tạo node mà vẫn giữ nguyên cấu trúc Markdown: '+reason)
}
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
    const label=request.label.trim()
    if(!label)throw Error('Nhập tên node kết quả.')
    const result=createResultNode(map,ids,label)
    frame=frameForCommand(result,folded)
    frame.source=remapRelations(map,result)
    target=result.selection.id
    sources=ids.map(id=>{const mapped=result.remap?.get(id);if(!mapped)throw Error('Không xác định lại được node nguồn.');return mapped})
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

export type GroupAction='duplicate'|'delete'|'move'
/** Nested selected descendants are already included in their selected branch. */
export function selectedBranches(map:NodeSourceMap,ids:readonly string[]):string[]{
  const unique=new Set(ids)
  if(!unique.size||[...unique].some(id=>!map.byId.get(id)?.label||id===map.rootId))throw Error('Chọn các nhánh Markdown hợp lệ, không gồm gốc.')
  const paths=new Set([...unique].map(id=>map.byId.get(id)!.path.join('.')))
  return map.nodes.filter(n=>unique.has(n.ref.id)&&!n.path.some((_,i)=>paths.has(n.path.slice(0,i).join('.')))).map(n=>n.ref.id)
}
export function changeGroup(map:NodeSourceMap,ids:readonly string[],action:GroupAction,folded:readonly string[],destination?:string):EditFrame{
  let todo=selectedBranches(map,ids),current=map,frame:EditFrame={source:map.source,folded}
  let target=destination
  if(readRelations(map.source,map).warning)throw Error('Khôi phục liên kết trước khi thay đổi nhóm.')
  if(action==='move'){
    const d=map.byId.get(target??'')
    if(!d?.label||todo.some(id=>prefixMatches(d.path,map.byId.get(id)!.path)))throw Error('Đích di chuyển không được nằm trong nhóm nhánh.')
  }
  // Each step runs the same guarded command as single-node editing. No
  // intermediate state reaches history; any failure aborts the whole group.
  while(todo.length){
    const id=todo.shift()!,node=current.byId.get(id)
    if(!node)throw Error('Không xác định được nhánh sau khi chỉnh sửa.')
    const result=action==='delete'?executeNodeCommand(current,current.source,current.revision,node.ref,{kind:'deleteSubtree'}):
      action==='duplicate'?advancedNodeCommand(current,current.source,current.revision,node.ref,'duplicate'):
      moveBranchTo(current,current.source,current.revision,node.ref,current.byId.get(target!)!.ref,'child')
    if(!result.ok)throw Error(result.message)
    if(!result.patches.length)continue
    frame=frameForCommand(result,frame.folded)
    frame.source=remapRelations(current,result)
    const remap=result.remap
    if(!remap)throw Error('Không xác định được định danh sau khi chỉnh sửa nhóm.')
    todo=todo.map(old=>{const next=remap.get(old);if(!next)throw Error('Không xác định được nhánh còn lại.');return next})
    if(target){target=remap.get(target);if(!target)throw Error('Không xác định được node đích.')}
    current=buildNodeSourceMap(frame.source,current.revision+1)
  }
  return frame
}

export function marqueeRect(a:Point,b:Point):Rect{return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)}}
export function marqueeSelection(nodes:readonly {id:string;rect:Rect}[],area:Rect):string[]{
  return nodes.filter(({rect:r})=>{const x=r.x+r.width/2,y=r.y+r.height/2;return x>=area.x&&x<=area.x+area.width&&y>=area.y&&y<=area.y+area.height}).map(n=>n.id)
}
export function edgePanDelta(point:Point,view:Rect):Point{
  if(view.width<80||view.height<80||point.x<view.x||point.y<view.y||point.x>view.x+view.width||point.y>view.y+view.height)return {x:0,y:0}
  const axis=(v:number,start:number,size:number)=>{const margin=Math.min(48,size/4),a=v-start,b=start+size-v
    return a<margin?Math.ceil(12*(1-a/margin)):b<margin?-Math.ceil(12*(1-b/margin)):0}
  return {x:axis(point.x,view.x,view.width),y:axis(point.y,view.y,view.height)}
}
