import { readRelationMetadata, writeRelationMetadata } from './mindmap-state.ts'
import type { NodeSourceMap, SourceNode } from './node-source-map.ts'
import type { EditResult } from './node-editor.ts'

export type RelationStyle='solid'|'dashed'|'dotted'
export type RelationArrow='none'|'one'|'both'
export type RelationAppearance={style:RelationStyle;arrow:RelationArrow;color:string;label:string}
export type RelationEdge=RelationAppearance & {id:string;from:string;to:string}
type Anchor={node:string;path:number[];label:string}
export type RelationGraph={version:1;snapshot:string;anchors:Record<string,Anchor>;edges:RelationEdge[]}
export type ResolvedRelation=RelationEdge & {source:string;target:string}
export type RelationState={graph?:RelationGraph;links:ResolvedRelation[];warning?:string}
export type RelationCommand={kind:'upsert';from:string;to:string;appearance:RelationAppearance;id?:string}|{kind:'delete';id:string}|{kind:'reset'}
export const relationDefaults:RelationAppearance={style:'dashed',arrow:'one',color:'#d58a37',label:''}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const anchorOf=(n:SourceNode):Anchor=>({node:n.ref.id,path:[...n.path],label:n.rawLabel??''})
const match=(a:Anchor,n:SourceNode|undefined)=>Boolean(n?.label&&n.ref.id===a.node&&n.rawLabel===a.label&&n.path.length===a.path.length&&n.path.every((v,i)=>v===a.path[i]))
// Guard raw edits with a versioned structural checksum and exact endpoint path,
// renderer ID and label; no heuristic label-only reattachment.
export function relationSnapshot(map:NodeSourceMap):string{
  const s=JSON.stringify(map.nodes.map(n=>[n.ref.id,n.path,n.rawLabel??'',n.kind]))
  let a=2166136261,b=5381
  for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c}
  return [s.length,a>>>0,b>>>0].join(':')
}
function appearance(v:Record<string,unknown>):v is Record<string,unknown>&RelationAppearance{
  return ['solid','dashed','dotted'].includes(String(v.style))&&['none','one','both'].includes(String(v.arrow))&&
    typeof v.color==='string'&&/^#[0-9a-f]{6}$/i.test(v.color)&&typeof v.label==='string'&&v.label.length<=120&&!/[\u0000-\u001f\u007f]/.test(v.label)
}
function decode(raw:unknown):RelationGraph{
  if(!obj(raw)||raw.version!==1||typeof raw.snapshot!=='string'||!/^\d+:\d+:\d+$/.test(raw.snapshot)||!obj(raw.anchors)||!Array.isArray(raw.edges)||raw.edges.length>500||Object.keys(raw.anchors).length>1000)throw Error('Dữ liệu liên kết không hợp lệ hoặc chưa hỗ trợ.')
  const anchors:Record<string,Anchor>={},anchorNodes=new Set<string>()
  for(const [id,a] of Object.entries(raw.anchors)){
    if(!/^a[1-9]\d{0,8}$/.test(id)||!obj(a)||typeof a.node!=='string'||!/^(?:root|[a-z0-9]{7})$/.test(a.node)||!Array.isArray(a.path)||a.path.length>100||!a.path.every(n=>Number.isSafeInteger(n)&&n>=0)||typeof a.label!=='string'||a.label.length>10000)throw Error('Định danh liên kết không hợp lệ.')
    if(anchorNodes.has(a.node))throw Error('Node liên kết có định danh trùng.')
    anchorNodes.add(a.node)
    anchors[id]={node:a.node,path:a.path as number[],label:a.label}
  }
  const ids=new Set<string>(),pairs=new Set<string>(),edges:RelationEdge[]=[]
  for(const e of raw.edges){
    if(!obj(e)||!appearance(e)||typeof e.id!=='string'||!/^e[1-9]\d{0,8}$/.test(e.id)||ids.has(e.id)||typeof e.from!=='string'||typeof e.to!=='string'||!Object.hasOwn(anchors,e.from)||!Object.hasOwn(anchors,e.to)||e.from===e.to||pairs.has(e.from+':'+e.to))throw Error('Liên kết không hợp lệ hoặc bị trùng.')
    ids.add(e.id);pairs.add(e.from+':'+e.to)
    edges.push({id:e.id,from:e.from,to:e.to,style:e.style,arrow:e.arrow,color:e.color,label:e.label})
  }
  return {version:1,snapshot:raw.snapshot,anchors,edges}
}
export function readRelations(source:string,map?:NodeSourceMap):RelationState{
  try{
    const raw=readRelationMetadata(source)
    if(raw===undefined)return {links:[]}
    const graph=decode(raw)
    if(!map||graph.snapshot!==relationSnapshot(map)||Object.values(graph.anchors).some(a=>!match(a,map.byId.get(a.node))))return {graph,links:[],warning:'Cấu trúc Markdown đã đổi. Liên kết tạm ẩn để tránh trỏ nhầm; hoàn tác hoặc xác nhận xóa và tạo lại.'}
    return {graph,links:graph.edges.map(e=>({...e,source:graph.anchors[e.from]!.node,target:graph.anchors[e.to]!.node}))}
  }catch(e){return {links:[],warning:e instanceof Error?e.message:String(e)}}
}
const next=(prefix:string,ids:string[])=>prefix+String(Math.max(0,...ids.map(id=>Number(id.slice(1))))+1)
function persist(source:string,graph:RelationGraph):string{
  const used=new Set(graph.edges.flatMap(e=>[e.from,e.to]))
  const clean={...graph,anchors:Object.fromEntries(Object.entries(graph.anchors).filter(([id])=>used.has(id)))}
  return writeRelationMetadata(source,clean.edges.length?decode(clean):undefined)
}
export function changeRelation(map:NodeSourceMap,command:RelationCommand):string{
  if(command.kind==='reset')return writeRelationMetadata(map.source,undefined)
  const state=readRelations(map.source,map)
  if(state.warning)throw Error(state.warning)
  const graph:RelationGraph=state.graph??{version:1,snapshot:relationSnapshot(map),anchors:{},edges:[]}
  if(command.kind==='delete')return persist(map.source,{...graph,edges:graph.edges.filter(e=>e.id!==command.id)})
  const a=map.byId.get(command.from),b=map.byId.get(command.to)
  if(!a?.label||!b?.label||a.ref.id===b.ref.id)throw Error('Chọn hai node Markdown khác nhau có định danh hợp lệ.')
  if(!appearance(command.appearance))throw Error('Kiểu liên kết không hợp lệ.')
  const anchors={...graph.anchors}
  const ensure=(n:SourceNode)=>{
    const known=Object.entries(anchors).find(([,v])=>match(v,n))?.[0]
    if(known)return known
    const id=next('a',Object.keys(anchors));anchors[id]=anchorOf(n);return id
  }
  const from=ensure(a),to=ensure(b)
  if(graph.edges.some(e=>e.from===from&&e.to===to&&e.id!==command.id))throw Error('Hai node đã có liên kết theo hướng này.')
  if(command.id&&!graph.edges.some(e=>e.id===command.id))throw Error('Liên kết đã thay đổi.')
  const id=command.id??next('e',graph.edges.map(e=>e.id))
  return persist(map.source,{...graph,anchors,edges:[...graph.edges.filter(e=>e.id!==id),{...command.appearance,id,from,to}]})
}
export function remapRelations(before:NodeSourceMap,result:Extract<EditResult,{ok:true}>):string{
  if(!before.source.includes('dshRelations'))return result.markdown
  const state=readRelations(before.source,before)
  if(!state.graph||state.warning)return result.markdown
  const graph=state.graph,anchors:Record<string,Anchor>={}
  for(const [id,a] of Object.entries(graph.anchors)){
    const mapped=result.remap?result.remap.get(a.node):a.node
    const n=mapped?result.map.byId.get(mapped):undefined
    if(n?.label)anchors[id]=anchorOf(n)
  }
  const edges=graph.edges.filter(e=>Object.hasOwn(anchors,e.from)&&Object.hasOwn(anchors,e.to))
  return persist(result.markdown,{...graph,snapshot:relationSnapshot(result.map),anchors,edges})
}
