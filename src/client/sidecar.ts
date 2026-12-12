import { extractMindmapMetadata,attachMindmapMetadata,readDocumentState } from './mindmap-state.ts'
import { buildNodeSourceMap } from './node-source-map.ts'
import { decodeRelationGraph,newRelationId,readRelations,relationSnapshot } from './relations.ts'
import type { RelationGraph,RelationEdge } from './relations.ts'

export type SidecarRecord={fingerprint:string;appearance:Record<string,unknown>|true;reading:Record<string,unknown>;graph?:RelationGraph}
export type SidecarFile={version:1;current:SidecarRecord;pending?:SidecarRecord}
export type MindmapPair={markdown:string;record:SidecarRecord}
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const maxBytes=5*1024*1024
export function sidecarPath(path:string):string{
  return /\.mindmap\.md$/i.test(path)?path.slice(0,-3)+'.json':path+'.mindmap.json'
}
export function sourceFingerprint(source:string):string{
  const s=source.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n')
  let a=2166136261,b=5381
  for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c}
  return [s.length,a>>>0,b>>>0].join(':')
}
function recordOf(raw:unknown):SidecarRecord{
  if(!object(raw)||typeof raw.fingerprint!=='string'||!/^\d+:\d+:\d+$/.test(raw.fingerprint)||
    !(raw.appearance===true||object(raw.appearance))||!object(raw.reading))throw Error('Cấu hình sidecar không hợp lệ.')
  // Reuse the existing safe state decoder to enforce reading bounds and known types.
  const virtual=attachMindmapMetadata('',{markmap:raw.appearance,reading:raw.reading})
  const state=readDocumentState(virtual)
  return {fingerprint:raw.fingerprint,appearance:raw.appearance,reading:state.reading,...(raw.graph===undefined?{}:{graph:decodeRelationGraph(raw.graph)})}
}
export function parseSidecar(json:string):SidecarFile{
  if(json.length>maxBytes)throw Error('Sidecar vượt quá giới hạn 5 MB.')
  const raw:unknown=JSON.parse(json)
  if(!object(raw)||raw.version!==1)throw Error('Phiên bản sidecar không hỗ trợ.')
  return {version:1,current:recordOf(raw.current),...(raw.pending===undefined?{}:{pending:recordOf(raw.pending)})}
}
export const serializeSidecar=(file:SidecarFile)=>JSON.stringify(file,null,2)+'\n'
export function selectSidecar(file:SidecarFile,markdown:string):{record:SidecarRecord;changed:boolean}{
  const hash=sourceFingerprint(markdown)
  if(file.pending?.fingerprint===hash)return {record:file.pending,changed:false}
  if(file.current.fingerprint===hash)return {record:file.current,changed:false}
  if(file.pending)throw Error('Hai file Mindmap không khớp phiên bản chuyển tiếp. Giữ cả hai file và kiểm tra trước khi ghi.')
  return {record:file.current,changed:true}
}
export function hydrateSidecar(markdown:string,record?:SidecarRecord):string{
  return attachMindmapMetadata(markdown,{markmap:record?.appearance,reading:record?.reading,graph:record?.graph})
}
export function hasInlineMindmap(source:string):boolean{
  const m=extractMindmapMetadata(source)
  return m.markmap!==undefined||m.reading!==undefined||m.graph!==undefined||m.compact!==undefined
}
function uuidGraph(graph:RelationGraph):RelationGraph{
  const ids=new Map(Object.keys(graph.anchors).map(id=>[id,id.startsWith('a-')?id:newRelationId('a')]))
  return decodeRelationGraph({...graph,anchors:Object.fromEntries(Object.entries(graph.anchors).map(([id,a])=>[ids.get(id)!,a])),
    edges:graph.edges.map(e=>({...e,id:e.id.startsWith('e-')?e.id:newRelationId('e'),from:ids.get(e.from)!,to:ids.get(e.to)!}))})
}
/** Split a virtual/legacy document into a clean source and a sidecar. For
 * migration, explicit aliases are removed only at verified source spans. */
export function splitMindmap(source:string):MindmapPair{
  const meta=extractMindmapMetadata(source)
  let markdown=meta.markdown,graph=meta.graph===undefined?undefined:decodeRelationGraph(meta.graph)
  if(meta.compact!==undefined){
    if(graph)throw Error('Không trộn hai định dạng liên kết.')
    const map=buildNodeSourceMap(source,0),state=readRelations(source,map)
    if(state.warning)throw Error(state.warning)
    let stripped=source
    for(const n of [...map.nodes].filter(n=>n.aliasSpan).sort((a,b)=>b.aliasSpan!.start-a.aliasSpan!.start)){
      const span=n.aliasSpan!;stripped=stripped.slice(0,span.start)+stripped.slice(span.end)
    }
    markdown=extractMindmapMetadata(stripped).markdown
    const clean=buildNodeSourceMap(markdown,0)
    if(clean.nodes.length!==map.nodes.length||clean.nodes.some((n,i)=>n.ref.id!==map.nodes[i]!.ref.id||n.rawLabel!==map.nodes[i]!.rawLabel))throw Error('Không thể tách ID khỏi Markdown an toàn.')
    const anchors:RelationGraph['anchors']={},ids=new Map<string,string>(),edges:RelationEdge[]=[]
    const ensure=(id:string)=>{
      const known=ids.get(id);if(known)return known
      const n=clean.byId.get(id);if(!n?.label)throw Error('Node không có phạm vi nguồn an toàn.')
      const uuid=newRelationId('a');ids.set(id,uuid);anchors[uuid]={node:id,path:[...n.path],label:n.rawLabel??''};return uuid
    }
    for(const e of state.links)edges.push({id:newRelationId('e'),from:ensure(e.source),to:ensure(e.target),style:e.style,arrow:e.arrow,color:e.color,label:e.label})
    if(edges.length)graph=decodeRelationGraph({version:1,snapshot:relationSnapshot(clean),anchors,edges})
  }else if(graph)graph=uuidGraph(graph)
  const state=readDocumentState(source)
  return {markdown,record:{fingerprint:sourceFingerprint(markdown),appearance:object(meta.markmap)?meta.markmap:true,reading:state.reading,...(graph?{graph}:{})}}
}
/** Reuse the exact original graph (including stale anchors) across raw edits.
 * Never infer identity from a changed label or duplicate text. */
export function editCleanMarkdown(virtual:string,markdown:string):string{
  const m=extractMindmapMetadata(virtual)
  return attachMindmapMetadata(markdown,{markmap:m.markmap,reading:m.reading,graph:m.graph})
}
/** Stage previous and next versions in a single sidecar before writing MD.
 * After interruption, only the exact source fingerprint chooses the record.
 * No finalization write is needed for safety. */
export function stageSidecar(current:SidecarRecord,next:SidecarRecord):SidecarFile{
  return current.fingerprint===next.fingerprint?{version:1,current:next}:{version:1,current,pending:next}
}

/** Invert the naming convention without guessing a unique source. Compound
 * .md and arbitrary .md/.markdown use different companion naming rules. */
export function companionCandidates(jsonPath:string):string[]{
  if(!/\.mindmap\.json$/i.test(jsonPath))return []
  const stem=jsonPath.slice(0,-'.mindmap.json'.length)
  const compound=jsonPath.slice(0,-'.json'.length)+'.md'
  return [...new Set([compound,...(/\.(md|markdown)$/i.test(stem)?[stem]:[])])]
}

/** Copy only a consistent source pair. Preserve ordinary Markdown text
 * exactly, including unrelated frontmatter; legacy metadata is split only
 * when creating the new copy, never by modifying the source. */
export function preparePairCopy(markdown:string,json?:string):MindmapPair{
  if(hasInlineMindmap(markdown)){
    if(json!==undefined)throw Error('Cặp nguồn chưa được chuyển đổi hoàn tất. Mở Mindmap để kiểm tra.')
    return splitMindmap(markdown)
  }
  if(json!==undefined){
    const selected=selectSidecar(parseSidecar(json),markdown)
    if(selected.changed)throw Error('JSON nguồn không khớp Markdown; kiểm tra và lưu cặp nguồn trước khi sao chép.')
    return {markdown,record:selected.record}
  }
  const record=splitMindmap(hydrateSidecar(markdown)).record
  return {markdown,record:{...record,fingerprint:sourceFingerprint(markdown)}}
}
