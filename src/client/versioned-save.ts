import { patchMarkdownState } from './mindmap-state.ts'
import type { StatePatch } from './mindmap-state.ts'

export type VersionedText={content:string;mtimeMs:number}
export type TextIO={
  read():Promise<VersionedText>
  write(content:string,expected:number):Promise<number>
}
/** A timestamp is a CAS token, not proof that document content changed.
 * Compare complete decoded text (the host's read contract), never a hash
 * alone. Accept a fresh token only if the entire saved text is unchanged. */
export function verifyText(baseline:VersionedText,actual:VersionedText,label:string):VersionedText{
  if(actual.content!==baseline.content)throw Error(label+' có nội dung thay đổi bên ngoài; nạp lại trước khi lưu.')
  if(!Number.isFinite(actual.mtimeMs))throw Error(label+' không có phiên bản ghi an toàn.')
  return actual
}
/** Better Sidebar v0.32.1 restores the majority EOL style of the first
 * 4096 decoded characters on write. Match only that exact transformation,
 * never normalize the disk baseline before a CAS check. */
export function restoredWriteText(previous:string,requested:string):string{
  const sample=previous.slice(0,4096),crlf=sample.split('\r\n').length-1,lf=sample.split('\n').length-1
  return crlf>lf-crlf?requested.replace(/\r\n/g,'\n').replace(/\n/g,'\r\n'):requested
}
async function confirmWrite(io:TextIO,previous:VersionedText,content:string,stamp:number,label:string):Promise<VersionedText>{
  const actual=await io.read()
  if(actual.content===content)return verifyText({content,mtimeMs:stamp},actual,label)
  // Only accept an exact host-restored payload with the acknowledged write
  // token. A foreign edit (even another EOL-only change) remains a conflict.
  if(actual.mtimeMs===stamp&&actual.content===restoredWriteText(previous.content,content))
    return verifyText({content:actual.content,mtimeMs:stamp},actual,label)
  throw Error(label+' có nội dung thay đổi bên ngoài sau khi ghi; nạp lại trước khi lưu.')
}
export async function writeVerified(io:TextIO,baseline:VersionedText,content:string,label:string):Promise<VersionedText>{
  const actual=verifyText(baseline,await io.read(),label)
  if(actual.content===content)return actual
  let stamp:number
  try{stamp=await io.write(content,actual.mtimeMs)}
  catch(error){
    // Retry one CAS failure only with a full reread. A concurrently modified
    // file is never overwritten. Unrelated errors are propagated unchanged.
    if((error as {code?:string}|null)?.code!=='fs-conflict')throw error
    const fresh=await io.read()
    if(fresh.content===content)return fresh // prior write already visible
    verifyText(baseline,fresh,label)
    const retryStamp=await io.write(content,fresh.mtimeMs)
    return confirmWrite(io,fresh,content,retryStamp,label)
  }
  return confirmWrite(io,actual,content,stamp,label)
}
/** Per-open-document baseline, shared by explicit save and autosave.
 * Never use the initial host prop after a successful local write. */
export class LegacyStore{
  private busy=false
  private saved:VersionedText
  constructor(private io:TextIO,initial:VersionedText,private assertNoSidecar:()=>Promise<void>){this.saved=initial}
  get content(){return this.saved.content}
  get mtimeMs(){return this.saved.mtimeMs}
  private async transaction(expected:number,transform:(source:string)=>string):Promise<VersionedText>{
    if(this.busy)throw Error('Mindmap đang lưu.')
    if(expected!==this.saved.mtimeMs)throw Error('Phiên bản bản nháp đã thay đổi; nạp lại trước khi lưu.')
    this.busy=true
    try{
      await this.assertNoSidecar()
      const next=transform(this.saved.content)
      this.saved=await writeVerified(this.io,this.saved,next,'Markdown')
      return this.saved
    }finally{this.busy=false}
  }
  async save(draft:string,expected:number){return (await this.transaction(expected,()=>draft)).mtimeMs}
  persist(patch:StatePatch,expected:number){return this.transaction(expected,s=>patchMarkdownState(s,patch))}
}
