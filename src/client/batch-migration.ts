import {extractMindmapMetadata} from './mindmap-state.ts'
import {buildNodeSourceMap} from './node-source-map.ts'
import {readRelations} from './relations.ts'
import {companionCandidates,hasInlineMindmap,parseSidecar,selectSidecar,sidecarPath,splitMindmap} from './sidecar.ts'
import {migratePair} from './sidecar-store.ts'
import type {PairIO,VersionedText} from './sidecar-store.ts'
import type {PairListing,PairEntry} from './pair-scan.ts'

export type MigrationCandidate={path:string;md:VersionedText}
export type MigrationPlan={root:string;ready:MigrationCandidate[];skipped:{path:string;reason:string}[];directories:number;read:number;incomplete:boolean}
export type MigrationLimits={directories:number;files:number;markdown:number;ready:number;chars:number}
const defaults:MigrationLimits={directories:100,files:5000,markdown:300,ready:40,chars:8*1024*1024}
const slash=(p:string)=>p.replace(/\\/g,'/').replace(/\/+$/,'')
export const migrationPathKey=(p:string)=>/^[a-z]:[\\/]|^\\\\/i.test(p)?slash(p).toLowerCase():slash(p)
const basename=(p:string)=>p.split(/[\\/]/).pop()??p
const child=(parent:string,e:PairEntry)=>e.name!=='.'&&e.name!=='..'&&e.name.length>0&&!/[\\/]/.test(e.name)&&migrationPathKey(e.path)===migrationPathKey(slash(parent)+'/'+e.name)
const markdown=(p:string)=>/\.(md|markdown)$/i.test(p)
const compound=(p:string)=>/\.mindmap\.(md|markdown)$/i.test(p)
const object=(v:unknown)=>v!==null&&typeof v==='object'&&!Array.isArray(v)

/** Plain .md requires explicit Mindmap metadata, not an arbitrary relations key.
 * Compound files explicitly opt in. Stale or malformed graphs are never migrated. */
export function isLegacyMigrationCandidate(path:string,source:string):boolean{
  const meta=extractMindmapMetadata(source)
  const marked=compound(path)||meta.markmap===true||object(meta.markmap)||meta.reading!==undefined||meta.graph!==undefined
  return marked&&hasInlineMindmap(source)
}
export function validateLegacyMigration(source:string):void{
  const graph=readRelations(source,buildNodeSourceMap(source,0))
  if(graph.warning)throw Error(graph.warning)
  const pair=splitMindmap(source)
  if(hasInlineMindmap(pair.markdown))throw Error('Không thể tách toàn bộ cấu hình nội tuyến.')
}
/** Keep the blocking confirmation readable while making truncated skip lists explicit. */
export function migrationSkipSummary(skipped:MigrationPlan['skipped'],limit=5):string[]{
  const examples=skipped.slice(0,Math.max(0,limit)).map(x=>x.path+': '+x.reason)
  const omitted=skipped.length-examples.length
  return omitted>0?[...examples,omitted+' mục bỏ qua khác chưa hiển thị; hãy quét thư mục con để xem chi tiết.']:examples
}
/** Ordinary Markdown with a valid, matching companion can reopen as a Mindmap.
 * A malformed or mismatching companion never hijacks an ordinary viewer. */
export function matchingMindmapCompanion(source:string,json:string):boolean{
  try{return !hasInlineMindmap(source)&&!selectSidecar(parseSidecar(json),source).changed}catch{return false}
}
/** Read-only bounded scan. Skip linked/truncated listings, existing companions
 * (even empty), ambiguous filenames and active editors. Never create files here. */
export async function planBatchMigration(root:string,list:(path:string)=>Promise<PairListing>,io:(path:string)=>PairIO,isOpen:(path:string)=>boolean=()=>false,limits:MigrationLimits=defaults):Promise<MigrationPlan>{
  const plan:MigrationPlan={root,ready:[],skipped:[],directories:0,read:0,incomplete:false}
  const queue=[root],seen=new Set<string>()
  let files=0,chars=0
  const skip=(path:string,reason:string)=>plan.skipped.push({path,reason})
  outer:for(let i=0;i<queue.length;i++){
    if(plan.directories>=limits.directories){plan.incomplete=true;break}
    const path=queue[i]!,key=migrationPathKey(path)
    if(seen.has(key))continue
    seen.add(key);plan.directories++
    let level:PairListing
    try{level=await list(path)}catch(e){skip(path,String(e));plan.incomplete=true;continue}
    if(migrationPathKey(level.path)!==key||level.truncated||level.entries.some(e=>!child(path,e))){skip(path,'Danh sách thư mục không đầy đủ hoặc không hợp lệ.');plan.incomplete=true;continue}
    files+=level.entries.length
    if(files>limits.files){plan.incomplete=true;break}
    const byName=new Map<string,PairEntry[]>()
    for(const e of level.entries){const k=e.name.toLowerCase(),group=byName.get(k)??[];group.push(e);byName.set(k,group)}
    for(const e of level.entries){
      if(e.isSymlink||e.broken){skip(e.path,'Bỏ qua liên kết mềm hoặc mục lỗi.');plan.incomplete=true;continue}
      if(e.isDir){if(e.name.startsWith('.')||e.name==='node_modules'){skip(e.path,'Bỏ qua thư mục ẩn hoặc node_modules.');continue}queue.push(e.path);continue}
      if(!markdown(e.name))continue
      if(plan.read>=limits.markdown||plan.ready.length>=limits.ready){plan.incomplete=true;break outer}
      if(isOpen(e.path)){skip(e.path,'Đang mở trong Mindmap; lưu và đóng trước.');continue}
      const companion=sidecarPath(e.path)
      if((byName.get(e.name.toLowerCase())?.length??0)>1||
        (byName.get(basename(companion).toLowerCase())?.length??0)>0||
        companionCandidates(companion).some(p=>migrationPathKey(p)!==migrationPathKey(e.path)&&byName.has(basename(p).toLowerCase()))){
        skip(e.path,'Đã có JSON hoặc tên cặp không rõ; không ghi đè.');continue
      }
      try{
        const pair=io(e.path);plan.read++
        const md=await pair.readMarkdown()
        if(!isLegacyMigrationCandidate(e.path,md.content))continue
        if(!Number.isFinite(md.mtimeMs))throw Error('Không có phiên bản an toàn.')
        if(await pair.readSidecar()){skip(e.path,'Đã có JSON; không ghi đè.');continue}
        validateLegacyMigration(md.content)
        if(chars+md.content.length>limits.chars){plan.incomplete=true;break outer}
        chars+=md.content.length
        plan.ready.push({path:e.path,md})
      }catch(error){skip(e.path,String(error))}
    }
  }
  return plan
}
export const migrationBackup=(plan:MigrationPlan)=>JSON.stringify({version:1,kind:'dsh-mindmap-legacy-backup',root:plan.root,files:plan.ready.map(x=>({path:x.path,content:x.md.content}))},null,2)+'\n'
/** Independent CAS transactions; stop at first error so an interrupted pair is
 * not concealed by later successes. The original backup covers every item. */
export async function executeBatchMigration(plan:MigrationPlan,io:(path:string)=>PairIO,isOpen:(path:string)=>boolean=()=>false):Promise<{converted:string[];failed?:{path:string;reason:string};remaining:string[]}>{
  const converted:string[]=[]
  for(let i=0;i<plan.ready.length;i++){
    const item=plan.ready[i]!
    try{
      if(isOpen(item.path))throw Error('File đang mở; lưu và đóng trước.')
      const pair=io(item.path),actual=await pair.readMarkdown()
      if(actual.content!==item.md.content)throw Error('Markdown đã thay đổi sau khi quét.')
      if(await pair.readSidecar())throw Error('JSON xuất hiện sau khi quét; không ghi đè.')
      validateLegacyMigration(actual.content)
      await migratePair(pair,actual,actual.content)
      converted.push(item.path)
    }catch(error){return {converted,failed:{path:item.path,reason:String(error)},remaining:plan.ready.slice(i+1).map(x=>x.path)}}
  }
  return {converted,remaining:[]}
}
