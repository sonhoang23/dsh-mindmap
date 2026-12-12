import { hasInlineMindmap,hydrateSidecar,parseSidecar,selectSidecar,serializeSidecar,sourceFingerprint,splitMindmap,stageSidecar } from './sidecar.ts'
import type { SidecarRecord } from './sidecar.ts'
import { patchMarkdownState } from './mindmap-state.ts'
import type { StatePatch } from './mindmap-state.ts'
import { verifyText,writeVerified } from './versioned-save.ts'
import type { VersionedText } from './versioned-save.ts'
export type { VersionedText } from './versioned-save.ts'
export type PairIO={
  readMarkdown():Promise<VersionedText>
  readSidecar():Promise<VersionedText|undefined>
  createSidecar():Promise<VersionedText>
  writeMarkdown(content:string,expected:number):Promise<number>
  writeSidecar(content:string,expected:number):Promise<number>
}
const equal=(a:VersionedText|undefined,b:VersionedText|undefined)=>a===undefined||b===undefined?a===b:a.content===b.content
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
    if(side&&selected&&!selected.changed&&parseSidecar(side.content).pending)this.warning='JSON còn bản ghi chuyển tiếp; lần lưu hợp lệ tiếp theo sẽ hoàn tất.'
    if(selected?.changed)this.warning='Markdown đã thay đổi bên ngoài; kiểm tra liên kết và vị trí đọc trước khi lưu.'
  }
  get content(){return this.virtual}
  matchesDisk(md:VersionedText,side?:VersionedText){return equal(md,this.md)&&equal(side,this.side)}
  get mtimeMs(){return this.md.mtimeMs}
  private async verify(expected:number){
    if(expected!==this.md.mtimeMs)throw Error('Phiên bản bản nháp đã thay đổi; nạp lại trước khi lưu.')
    const md=verifyText(this.md,await this.io.readMarkdown(),'Markdown')
    const side=await this.io.readSidecar()
    if(!equal(side,this.side))throw Error('JSON có nội dung thay đổi bên ngoài; nạp lại trước khi lưu.')
    return {md,side}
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
    this.side=await writeVerified({read:async()=>{const actual=await this.io.readSidecar();if(!actual)throw Error('JSON đã bị xóa; nạp lại trước khi lưu.');return actual},write:(text,mtime)=>this.io.writeSidecar(text,mtime)},side,content,'JSON')
  }
  async save(virtual:string,expected:number,configurationOnly=false):Promise<number>{
    if(this.busy)throw Error('Mindmap đang ghi file.')
    this.busy=true
    try{
      const fresh=await this.verify(expected)
      // Keep the UI's last acknowledged token until the whole save succeeds.
      // The verified fresh disk token is used for CAS, not blindly adopted.
      this.side=fresh.side
      const next=splitMindmap(virtual),before=splitMindmap(this.virtual)
      // State-only saves must never touch the original MD, even if YAML
      // serialization normalized unrelated formatting in the virtual draft.
      if(configurationOnly||next.markdown===before.markdown)next.markdown=this.md.content
      next.record.fingerprint=sourceFingerprint(next.markdown)
      const stage=stageSidecar(this.current,next.record)
      await this.writeSide(serializeSidecar(stage))
      if(next.markdown!==this.md.content){
        this.md=await writeVerified({read:()=>this.io.readMarkdown(),write:(text,mtime)=>this.io.writeMarkdown(text,mtime)},fresh.md,next.markdown,'Markdown')
      }else this.md=verifyText(fresh.md,await this.io.readMarkdown(),'Markdown')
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
  const fresh=verifyText(md,await io.readMarkdown(),'Markdown')
  const freshSide=await io.readSidecar()
  if(!equal(freshSide,side))throw Error('JSON có nội dung thay đổi bên ngoài; nạp lại trước khi chuyển đổi.')
  const next=splitMindmap(virtual)
  const previous={...splitMindmap(md.content).record,fingerprint:sourceFingerprint(md.content)}
  if(side){
    const staged=parseSidecar(side.content)
    if(!staged.pending||staged.current.fingerprint!==previous.fingerprint)throw Error('Đã có JSON khác; không ghi đè.')
  }
  const base=freshSide??await io.createSidecar()
  if(!side&&base.content!=='')throw Error('Sidecar mới không trống.')
  const stagedMtime=await io.writeSidecar(serializeSidecar(stageSidecar(previous,next.record)),base.mtimeMs)
  await writeVerified({read:()=>io.readMarkdown(),write:(text,mtime)=>io.writeMarkdown(text,mtime)},fresh,next.markdown,'Markdown')
  // Both contents are now durable. Failure here leaves a recoverable journal.
  try{await io.writeSidecar(serializeSidecar({version:1,current:next.record}),stagedMtime)}catch{/* recovery on reopen */}
}

/** Explicit, non-destructive repair of a zero-byte companion left by an
 * interrupted exclusive create. Never reset malformed/non-empty JSON. */
export async function recoverEmptySidecar(io:PairIO,md:VersionedText,side:VersionedText):Promise<void>{
  if(side.content!=='')throw Error('JSON không trống; không tự khôi phục.')
  if(!Number.isFinite(side.mtimeMs))throw Error('JSON không có phiên bản an toàn.')
  const fresh=verifyText(md,await io.readMarkdown(),'Markdown')
  const current=await io.readSidecar()
  if(!current)throw Error('JSON đã bị xóa; nạp lại trước khi khôi phục.')
  verifyText(side,current,'JSON')
  if(hasInlineMindmap(fresh.content))throw Error('Markdown có cấu hình inline; cần khôi phục/chuyển đổi thủ công.')
  const record=splitMindmap(hydrateSidecar(fresh.content)).record
  await writeVerified({read:async()=>{const v=await io.readSidecar();if(!v)throw Error('JSON đã bị xóa.');return v},write:async(text,mtime)=>{
    verifyText(fresh,await io.readMarkdown(),'Markdown')
    return io.writeSidecar(text,mtime)
  }},current,serializeSidecar({version:1,current:record}),'JSON')
}

/** Restore a user-selected backup only when the fingerprint matches the
 * current clean Markdown. Never replace a nonempty companion, or guess
 * identity from a stale graph. Only the existing pair is written. */
export async function restoreSidecarBackup(io:PairIO,md:VersionedText,backup:string,side?:VersionedText):Promise<void>{
  if(side&&side.content!=='')throw Error('JSON đã có dữ liệu; không ghi đè.')
  const fresh=verifyText(md,await io.readMarkdown(),'Markdown')
  if(hasInlineMindmap(fresh.content))throw Error('Markdown có cấu hình inline; cần chuyển đổi trước.')
  const selected=selectSidecar(parseSidecar(backup),fresh.content)
  if(selected.changed)throw Error('Bản sao JSON không khớp Markdown hiện tại.')
  const actual=await io.readSidecar()
  if(!equal(actual,side))throw Error('JSON có nội dung thay đổi bên ngoài; nạp lại trước khi khôi phục.')
  const created=actual??await io.createSidecar()
  if(created.content!=='')throw Error('JSON đã có dữ liệu; không ghi đè.')
  await writeVerified({read:async()=>{const v=await io.readSidecar();if(!v)throw Error('JSON đã bị xóa.');return v},write:async(text,mtime)=>{
    verifyText(fresh,await io.readMarkdown(),'Markdown')
    return io.writeSidecar(text,mtime)
  }},created,serializeSidecar({version:1,current:selected.record}),'JSON')
  verifyText(fresh,await io.readMarkdown(),'Markdown')
}
