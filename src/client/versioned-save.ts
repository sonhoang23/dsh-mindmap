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
export async function writeVerified(io:TextIO,baseline:VersionedText,content:string,label:string):Promise<VersionedText>{
  const actual=verifyText(baseline,await io.read(),label)
  if(actual.content===content)return actual
  try{return {content,mtimeMs:await io.write(content,actual.mtimeMs)}}
  catch(error){
    // Retry one CAS failure only with a full reread. A concurrently modified
    // file is never overwritten. Unrelated errors are propagated unchanged.
    if((error as {code?:string}|null)?.code!=='fs-conflict')throw error
    const fresh=await io.read()
    if(fresh.content===content)return fresh // prior write already visible
    verifyText(baseline,fresh,label)
    return {content,mtimeMs:await io.write(content,fresh.mtimeMs)}
  }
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
