import { hydrateSidecar,parseSidecar,selectSidecar,serializeSidecar,sourceFingerprint,splitMindmap,stageSidecar } from './sidecar.ts'
import type { SidecarRecord } from './sidecar.ts'
import { patchMarkdownState } from './mindmap-state.ts'
import type { StatePatch } from './mindmap-state.ts'

export type VersionedText={content:string;mtimeMs:number}
export type PairIO={
  readMarkdown():Promise<VersionedText>
  readSidecar():Promise<VersionedText|undefined>
  createSidecar():Promise<VersionedText>
  writeMarkdown(content:string,expected:number):Promise<number>
  writeSidecar(content:string,expected:number):Promise<number>
}
const equal=(a:VersionedText|undefined,b:VersionedText|undefined)=>a===undefined||b===undefined?a===b:a.mtimeMs===b.mtimeMs&&sourceFingerprint(a.content)===sourceFingerprint(b.content)
/** One writer per mounted document. Check both versions on every transaction.
 * Two independent CAS writes cannot provide filesystem-wide atomicity: stage
 * both configs first, then write content, then compact the journal. */
export class PairStore{
  private busy=false
  private md:VersionedText
  private side?:VersionedText
  private current:SidecarRecord
  private virtual:string
  warning?:string
  constructor(private io:PairIO,md:VersionedText,side?:VersionedText){
    this.md=md;this.side=side
    const selected=side?selectSidecar(parseSidecar(side.content),md.content):undefined
    const record=selected?.record
    this.current=record?{...record,fingerprint:sourceFingerprint(md.content),reading:selected?.changed?{...record.reading,viewport:undefined,collapsed:undefined}:record.reading}:splitMindmap(hydrateSidecar(md.content)).record
    this.virtual=hydrateSidecar(md.content,this.current)
    if(selected?.changed)this.warning='Markdown đã thay đổi bên ngoài; kiểm tra liên kết và vị trí đọc trước khi lưu.'
  }
  get content(){return this.virtual}
  get mtimeMs(){return this.md.mtimeMs}
  private async verify(expected:number){
    if(expected!==this.md.mtimeMs||!equal(await this.io.readMarkdown(),this.md)||!equal(await this.io.readSidecar(),this.side))throw Error('Markdown hoặc JSON đã thay đổi bên ngoài. Nạp lại trước khi lưu.')
  }
  private async ensureSidecar(){
    if(!this.side){
      this.side=await this.io.createSidecar()
      if(this.side.content!=='')throw Error('Sidecar mới không trống; từ chối ghi đè.')
    }
    return this.side
  }
  private async writeSide(content:string){
    const side=await this.ensureSidecar()
    const mtimeMs=await this.io.writeSidecar(content,side.mtimeMs)
    this.side={content,mtimeMs}
  }
  async save(virtual:string,expected:number,configurationOnly=false):Promise<number>{
    if(this.busy)throw Error('Mindmap đang ghi file.')
    this.busy=true
    try{
      await this.verify(expected)
      const next=splitMindmap(virtual),before=splitMindmap(this.virtual)
      // State-only saves must never touch the original MD, even if YAML
      // serialization normalized unrelated formatting in the virtual draft.
      if(configurationOnly||next.markdown===before.markdown)next.markdown=this.md.content
      next.record.fingerprint=sourceFingerprint(next.markdown)
      const stage=stageSidecar(this.current,next.record)
      await this.writeSide(serializeSidecar(stage))
      if(next.markdown!==this.md.content){
        const mtimeMs=await this.io.writeMarkdown(next.markdown,this.md.mtimeMs)
        this.md={content:next.markdown,mtimeMs}
      }
      this.current=next.record;this.virtual=virtual
      // A failed cleanup is recoverable: either record is selected by the
      // content hash. Do not report data loss when both payloads are saved.
      if(stage.pending){
        try{await this.writeSide(serializeSidecar({version:1,current:this.current}));this.warning=undefined}
        catch{this.warning='Đã lưu nội dung và cấu hình; bản ghi chuyển tiếp còn trong JSON. Nạp lại trước khi ghi tiếp.'}
      }else this.warning=undefined
      return this.md.mtimeMs
    }finally{this.busy=false}
  }
  async persist(patch:StatePatch,expected:number){
    const next=patchMarkdownState(this.virtual,patch)
    await this.save(next,expected,true)
    return {content:next,mtimeMs:this.md.mtimeMs}
  }
}
/** Explicit migration only. Stage the old source fingerprint before cleaning
 * its content. Caller supplies a backup download and a user confirmation. */
export async function migratePair(io:PairIO,md:VersionedText,virtual:string,side?:VersionedText):Promise<void>{
  if(!equal(await io.readMarkdown(),md)||!equal(await io.readSidecar(),side))throw Error('Một file đã thay đổi. Nạp lại trước khi chuyển đổi.')
  const next=splitMindmap(virtual)
  const previous={...splitMindmap(md.content).record,fingerprint:sourceFingerprint(md.content)}
  if(side){
    const staged=parseSidecar(side.content)
    if(!staged.pending||staged.current.fingerprint!==previous.fingerprint)throw Error('Đã có JSON khác; không ghi đè.')
  }
  const base=side??await io.createSidecar()
  if(!side&&base.content!=='')throw Error('Sidecar mới không trống.')
  const stagedMtime=await io.writeSidecar(serializeSidecar(stageSidecar(previous,next.record)),base.mtimeMs)
  await io.writeMarkdown(next.markdown,md.mtimeMs)
  // Both contents are now durable. Failure here leaves a recoverable journal.
  try{await io.writeSidecar(serializeSidecar({version:1,current:next.record}),stagedMtime)}catch{/* recovery on reopen */}
}
