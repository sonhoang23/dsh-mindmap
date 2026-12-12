import { readRelationMetadata, writeRelationMetadata,readCompactRelationMetadata,writeCompactRelationMetadata } from './mindmap-state.ts'
import { aliasPattern,mayHaveRelations,usesCompactRelations } from './relation-syntax.ts'
import { buildNodeSourceMap } from './node-source-map.ts'
import type { NodeSourceMap, SourceNode } from './node-source-map.ts'
import type { EditResult } from './node-editor.ts'

export type RelationStyle='solid'|'dashed'|'dotted'
export type RelationArrow='none'|'one'|'both'
export type RelationAppearance={style:RelationStyle;arrow:RelationArrow;color:string;label:string}
export type RelationEdge=RelationAppearance & {id:string;from:string;to:string}
type Anchor={node:string;path:number[];label:string}
export type RelationGraph={version:1;snapshot:string;anchors:Record<string,Anchor>;edges:RelationEdge[]}
export type ResolvedRelation=RelationEdge & {source:string;target:string}
export type RelationState={graph?:RelationGraph;format?:'compact'|'legacy';links:ResolvedRelation[];warning?:string}
export type RelationCommand={kind:'upsert';from:string;to:string;appearance:RelationAppearance;id?:string}|{kind:'delete';id:string}|{kind:'reset'}|{kind:'recover';bindings:Record<string,string>}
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
export function decodeRelationGraph(raw:unknown):RelationGraph{
  if(!obj(raw)||raw.version!==1||typeof raw.snapshot!=='string'||!/^\d+:\d+:\d+$/.test(raw.snapshot)||!obj(raw.anchors)||!Array.isArray(raw.edges)||raw.edges.length>500||Object.keys(raw.anchors).length>1000)throw Error('Dữ liệu liên kết không hợp lệ hoặc chưa hỗ trợ.')
  const anchors:Record<string,Anchor>={},anchorNodes=new Set<string>()
  for(const [id,a] of Object.entries(raw.anchors)){
    if(!validId(id,'a')||!obj(a)||typeof a.node!=='string'||!/^(?:root|[a-z0-9]{7})$/.test(a.node)||!Array.isArray(a.path)||a.path.length>100||!a.path.every(n=>Number.isSafeInteger(n)&&n>=0)||typeof a.label!=='string'||a.label.length>10000)throw Error('Định danh liên kết không hợp lệ.')
    if(anchorNodes.has(a.node))throw Error('Node liên kết có định danh trùng.')
    anchorNodes.add(a.node)
    anchors[id]={node:a.node,path:a.path as number[],label:a.label}
  }
  const ids=new Set<string>(),pairs=new Set<string>(),edges:RelationEdge[]=[]
  for(const e of raw.edges){
    if(!obj(e)||!appearance(e)||typeof e.id!=='string'||!validId(e.id,'e')||ids.has(e.id)||typeof e.from!=='string'||typeof e.to!=='string'||!Object.hasOwn(anchors,e.from)||!Object.hasOwn(anchors,e.to)||e.from===e.to||pairs.has(e.from+':'+e.to))throw Error('Liên kết không hợp lệ hoặc bị trùng.')
    ids.add(e.id);pairs.add(e.from+':'+e.to)
    edges.push({id:e.id,from:e.from,to:e.to,style:e.style,arrow:e.arrow,color:e.color,label:e.label})
  }
  return {version:1,snapshot:raw.snapshot,anchors,edges}
}
type CompactEdge=RelationAppearance & {from:string;to:string}
function aliasesOf(map:NodeSourceMap):Map<string,SourceNode>{
  const aliases=new Map<string,SourceNode>()
  for(const n of map.nodes){
    if(!n.alias)continue
    if(aliases.has(n.alias))throw Error('ID node bị trùng: '+n.alias)
    aliases.set(n.alias,n)
  }
  return aliases
}
function compactEdges(raw:unknown,map:NodeSourceMap):ResolvedRelation[]{
  if(!Array.isArray(raw)||raw.length>500)throw Error('relations phải là danh sách tối đa 500 đường nối.')
  const aliases=aliasesOf(map),links:ResolvedRelation[]=[],pairs=new Set<string>()
  for(const row of raw){
    if(!obj(row)||Object.keys(row).some(k=>!['from','to','style','arrow','color','label'].includes(k)))throw Error('Khai báo relations không hợp lệ.')
    const sources=Array.isArray(row.from)?row.from:[row.from],target=row.to
    if(!sources.length||sources.length>500||typeof target!=='string'||!aliasPattern.test(target))throw Error('Node đích hoặc danh sách nguồn không hợp lệ.')
    const targetNode=aliases.get(target)
    if(!targetNode)throw Error('Không tìm thấy ID node đích: '+target)
    const style={...relationDefaults}
    for(const field of ['style','arrow','color','label'] as const)if(Object.hasOwn(row,field))Object.assign(style,{[field]:row[field]})
    if(!appearance(style))throw Error('Kiểu liên kết không hợp lệ.')
    for(const from of sources){
      if(typeof from!=='string'||!aliasPattern.test(from)||from===target)throw Error('ID nguồn không hợp lệ hoặc tự nối.')
      const n=aliases.get(from)
      if(!n)throw Error('Không tìm thấy ID node nguồn: '+from)
      const pair=from+':'+target
      if(pairs.has(pair))throw Error('Liên kết bị trùng: '+pair)
      if(links.length>=500)throw Error('Tối đa 500 đường nối sau khi mở rộng danh sách nguồn.')
      pairs.add(pair);links.push({...style,id:'e'+(links.length+1),from,to:target,source:n.ref.id,target:targetNode.ref.id})
    }
  }
  return links
}
function persistCompact(source:string,links:readonly CompactEdge[]):string{
  const groups=new Map<string,{from:string[];to:string;style?:RelationStyle;arrow?:RelationArrow;color?:string;label?:string}>()
  for(const edge of links){
    const key=JSON.stringify([edge.to,edge.style,edge.arrow,edge.color,edge.label])
    const group=groups.get(key)
    if(group){group.from.push(edge.from);continue}
    groups.set(key,{from:[edge.from],to:edge.to,
      ...(edge.style!==relationDefaults.style?{style:edge.style}:{}),
      ...(edge.arrow!==relationDefaults.arrow?{arrow:edge.arrow}:{}),
      ...(edge.color!==relationDefaults.color?{color:edge.color}:{}),
      ...(edge.label?{label:edge.label}:{})})
  }
  return writeCompactRelationMetadata(source,[...groups.values()].map(g=>({...g,from:g.from.length===1?g.from[0]:g.from})))
}
function changeCompact(map:NodeSourceMap,command:RelationCommand,state:RelationState):string{
  if(command.kind==='recover')throw Error('Khôi phục ID thủ công chỉ áp dụng cho định dạng UUID.')
  if(command.kind==='reset')return writeCompactRelationMetadata(map.source,[])
  if(state.warning)throw Error(state.warning)
  if(command.kind==='delete')return persistCompact(map.source,state.links.filter(e=>e.id!==command.id))
  if(!appearance(command.appearance))throw Error('Kiểu liên kết không hợp lệ.')
  const a=map.byId.get(command.from),b=map.byId.get(command.to)
  if(!a?.label||!b?.label||a.ref.id===b.ref.id)throw Error('Chọn hai node Markdown khác nhau.')
  const aliases=aliasesOf(map),patches:{at:number;text:string}[]=[]
  const ensure=(n:SourceNode)=>{
    if(n.alias)return n.alias
    let id='node-'+newRelationId('a').slice(2)
    while(aliases.has(id))id='node-'+newRelationId('a').slice(2)
    aliases.set(id,n);patches.push({at:n.label!.end,text:' {#'+id+'}'})
    return id
  }
  const from=ensure(a),to=ensure(b)
  if(state.links.some(e=>e.from===from&&e.to===to&&e.id!==command.id))throw Error('Hai node đã có liên kết theo hướng này.')
  if(command.id&&!state.links.some(e=>e.id===command.id))throw Error('Liên kết đã thay đổi.')
  let source=map.source
  for(const p of patches.sort((a,b)=>b.at-a.at))source=source.slice(0,p.at)+p.text+source.slice(p.at)
  const next=persistCompact(source,[...state.links.filter(e=>e.id!==command.id),{...command.appearance,from,to}])
  const mapped=buildNodeSourceMap(next,map.revision+1)
  if(mapped.nodes.length!==map.nodes.length||mapped.nodes.some((n,i)=>n.ref.id!==map.nodes[i]!.ref.id||n.rawLabel!==map.nodes[i]!.rawLabel))throw Error('Không thể thêm ID node an toàn.')
  compactEdges(readCompactRelationMetadata(next),mapped)
  return next
}
export function readRelations(source:string,map?:NodeSourceMap):RelationState{
  try{
    const raw=readRelationMetadata(source),compact=readCompactRelationMetadata(source)
    if(compact!==undefined){
      if(raw!==undefined)throw Error('Không dùng đồng thời relations và dshRelations trong một file.')
      if(!map)throw Error('Không thể xác định ID node.')
      return {format:'compact',links:compactEdges(compact,map)}
    }
    if(raw===undefined)return {links:[]}
    const graph=decodeRelationGraph(raw)
    if(!map||graph.snapshot!==relationSnapshot(map)||Object.values(graph.anchors).some(a=>!match(a,map.byId.get(a.node))))return {graph,links:[],warning:'Cấu trúc Markdown đã đổi. Liên kết tạm ẩn để tránh trỏ nhầm; hoàn tác hoặc xác nhận xóa và tạo lại.'}
    return {format:'legacy',graph,links:graph.edges.map(e=>({...e,source:graph.anchors[e.from]!.node,target:graph.anchors[e.to]!.node}))}
  }catch(e){return {links:[],warning:e instanceof Error?e.message:String(e)}}
}
export function newRelationId(prefix:'a'|'e'):string{
  const bytes=new Uint8Array(16);crypto.getRandomValues(bytes)
  bytes[6]=(bytes[6]!&15)|64;bytes[8]=(bytes[8]!&63)|128
  const s=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
  return prefix+'-'+s.slice(0,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20)+'-'+s.slice(20)
}
const validId=(id:string,prefix:'a'|'e')=>id.startsWith(prefix)&&(/^[1-9][0-9]{0,8}$/.test(id.slice(1))||/^-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id.slice(1)))
const next=(prefix:'a'|'e',ids:string[])=>{let id=newRelationId(prefix);while(ids.includes(id))id=newRelationId(prefix);return id}
function persist(source:string,graph:RelationGraph):string{
  const used=new Set(graph.edges.flatMap(e=>[e.from,e.to]))
  const clean={...graph,anchors:Object.fromEntries(Object.entries(graph.anchors).filter(([id])=>used.has(id)))}
  return writeRelationMetadata(source,clean.edges.length?decodeRelationGraph(clean):undefined)
}
/** Candidate suggestions are not proof of historic identity; require explicit confirmation. */
export function recoveryCandidates(map:NodeSourceMap,graph:RelationGraph):Record<string,string>{
  const counts=new Map<string,number>()
  for(const n of map.nodes)if(n.label)counts.set(n.rawLabel??'',(counts.get(n.rawLabel??'')??0)+1)
  return Object.fromEntries(Object.entries(graph.anchors).flatMap(([id,a])=>{
    const n=map.byId.get(a.node)
    return match(a,n)&&counts.get(a.label)===1?[[id,n!.ref.id]]:[]
  }))
}
export function recoverRelations(map:NodeSourceMap,bindings:Record<string,string>):string{
  const state=readRelations(map.source,map),graph=state.graph
  if(!graph||!state.warning||usesCompactRelations(map.source))throw Error('Không có dữ liệu UUID cần khôi phục.')
  const anchors:RelationGraph['anchors']={},seen=new Set<string>()
  for(const id of Object.keys(graph.anchors)){
    const n=map.byId.get(bindings[id]??'')
    if(!n?.label||seen.has(n.ref.id))throw Error('Chọn một node khác nhau cho từng đầu mút cũ.')
    seen.add(n.ref.id);anchors[id]=anchorOf(n)
  }
  if(Object.keys(bindings).length!==Object.keys(anchors).length)throw Error('Danh sách đầu mút đã thay đổi.')
  return persist(map.source,{...graph,anchors,snapshot:relationSnapshot(map)})
}
export function changeRelation(map:NodeSourceMap,command:RelationCommand):string{
  if(command.kind==='recover')return recoverRelations(map,command.bindings)
  const state=readRelations(map.source,map)
  if(usesCompactRelations(map.source)){
    if(command.kind==='reset'&&readRelationMetadata(map.source)!==undefined)throw Error('Xóa thủ công một trong hai định dạng YAML trước.')
    return changeCompact(map,command,state)
  }
  if(command.kind==='reset')return writeRelationMetadata(map.source,undefined)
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
/** Batch ordinary/sidecar links with one graph validation and one YAML write.
 * Compact authored aliases retain the established per-command checked path. */
export function addRelations(map:NodeSourceMap,sources:readonly string[],target:string,style:RelationAppearance):string{
  const state=readRelations(map.source,map),ids=[...new Set(sources)]
  if(state.warning)throw Error(state.warning)
  if(!appearance(style)||!map.byId.get(target)?.label||ids.some(id=>id===target||!map.byId.get(id)?.label))throw Error('Đầu nối không hợp lệ.')
  const missing=ids.filter(id=>!state.links.some(e=>e.source===id&&e.target===target))
  if(state.links.length+missing.length>500)throw Error('Tối đa 500 đường nối.')
  if(!missing.length)return map.source
  if(usesCompactRelations(map.source)){
    let current=map
    for(const id of missing)current=buildNodeSourceMap(changeRelation(current,{kind:'upsert',from:id,to:target,appearance:style}),map.revision)
    return current.source
  }
  const graph:RelationGraph=state.graph??{version:1,snapshot:relationSnapshot(map),anchors:{},edges:[]}
  const anchors={...graph.anchors},edges=[...graph.edges],byNode=new Map(Object.entries(anchors).map(([id,a])=>[a.node,id]))
  const ensure=(node:string)=>{
    const existing=byNode.get(node);if(existing)return existing
    const id=next('a',Object.keys(anchors));anchors[id]=anchorOf(map.byId.get(node)!);byNode.set(node,id);return id
  }
  const to=ensure(target)
  for(const id of missing)edges.push({...style,id:next('e',edges.map(e=>e.id)),from:ensure(id),to})
  return persist(map.source,{...graph,anchors,edges})
}
export function remapRelations(before:NodeSourceMap,result:Extract<EditResult,{ok:true}>):string{
  if(!mayHaveRelations(before.source))return result.markdown
  const state=readRelations(before.source,before)
  if(state.format==='compact'&&!state.warning){
    const aliases=aliasesOf(result.map)
    const retained=state.links.filter(e=>aliases.has(e.from)&&aliases.has(e.to))
    return retained.length===state.links.length?result.markdown:persistCompact(result.markdown,retained)
  }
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
