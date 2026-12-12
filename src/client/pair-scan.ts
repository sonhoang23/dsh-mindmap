import {companionCandidates,sidecarPath} from './sidecar.ts'

export type PairEntry={name:string;path:string;isDir:boolean;isSymlink:boolean;broken:boolean}
export type PairListing={path:string;entries:PairEntry[];truncated:boolean}
export type PairIssue={kind:'missing'|'orphan'|'ambiguous';path:string;candidates:string[]}
export type PairScan={directories:number;files:number;issues:PairIssue[];incomplete:boolean;skippedLinks:number;errors:string[]}
const basename=(p:string)=>p.split(/[\\/]/).pop()??p
const slash=(p:string)=>p.replace(/\\/g,'/').replace(/\/+$/,'')
const key=(p:string)=>/^[a-z]:[\\/]|^\\\\/i.test(p)?slash(p).toLowerCase():slash(p)
const child=(parent:string,e:PairEntry)=>e.name!=='.'&&e.name!=='..'&&e.name.length>0&& !/[\\/]/.test(e.name)&&key(e.path)===key(slash(parent)+'/'+e.name)
const known=(p:string)=>/\.mindmap\.(md|markdown)$/i.test(p)
const json=(p:string)=>/\.mindmap\.json$/i.test(p)

/** User-selected subtree only, listing names without opening file contents.
 * Never recurse into symlink rows, never infer absence from truncated/error
 * listings, and bound work for very large directories. No mutations. */
export async function scanPairNames(root:string,list:(path:string)=>Promise<PairListing>,limits={directories:100,files:5000}):Promise<PairScan>{
  const out:PairScan={directories:0,files:0,issues:[],incomplete:false,skippedLinks:0,errors:[]}
  const queue=[root],seen=new Set<string>()
  for(let i=0;i<queue.length;i++){
    if(out.directories>=limits.directories||out.files>=limits.files){out.incomplete=true;break}
    const path=queue[i]!,id=key(path)
    if(seen.has(id))continue
    seen.add(id);out.directories++
    let level:PairListing
    try{level=await list(path)}catch(e){out.incomplete=true;out.errors.push(path+': '+String(e));continue}
    if(key(level.path)!==id){out.incomplete=true;out.errors.push(path+': unexpected listing path');continue}
    const files=new Map<string,PairEntry[]>()
    let complete=!level.truncated
    for(const e of level.entries){
      if(!child(path,e)){complete=false;continue}
      if(e.isSymlink||e.broken){out.skippedLinks++;complete=false;continue}
      if(e.isDir){if(queue.length<limits.directories*2)queue.push(e.path);else out.incomplete=true;continue}
      if(out.files>=limits.files){complete=false;break}
      out.files++
      const k=e.name.toLowerCase(),group=files.get(k)??[];group.push(e);files.set(k,group)
    }
    if(!complete)out.incomplete=true
    const lookup=(candidate:string)=>(files.get(basename(candidate).toLowerCase())??[]).map(e=>e.path)
    for(const e of [...files.values()].flat()){
      if(json(e.name)){
        const candidates=companionCandidates(e.path)
        const matches=[...new Set(candidates.flatMap(lookup))]
        if(matches.length>1)out.issues.push({kind:'ambiguous',path:e.path,candidates:matches})
        else if(matches.length===0&&complete)out.issues.push({kind:'orphan',path:e.path,candidates})
        else if(matches.length===1&&key(sidecarPath(matches[0]!))!==key(e.path))
          out.issues.push({kind:'ambiguous',path:e.path,candidates:matches})
      }else if(known(e.name)){
        const expected=sidecarPath(e.path),matches=lookup(expected)
        if(matches.length>1||matches.length===1&&key(matches[0]!)!==key(expected))out.issues.push({kind:'ambiguous',path:e.path,candidates:matches})
        else if(!matches.length&&complete)out.issues.push({kind:'missing',path:e.path,candidates:[expected]})
      }
    }
  }
  return out
}
