import { createElement as h,useRef,useState,useMemo } from 'react'
import { MindmapPanel } from './preview.tsx'
import type { MindmapPanelProps } from './preview.tsx'
import { hasInlineMindmap,hydrateSidecar,parseSidecar,selectSidecar,sidecarPath } from './sidecar.ts'
/** Native has no supported write API. Read a user-selected companion and
 * export copies; no browser-local path or private host call. */
export function PortableMindmapPanel(p:MindmapPanelProps){
  const [imported,setImported]=useState<{json:string;source:string;epoch:number}>()
  const [error,setError]=useState('')
  const input=useRef<HTMLInputElement|null>(null)
  const loaded=useMemo(()=>{
    try{
      if(hasInlineMindmap(p.content))return {content:p.content,sidecarMode:false,storageWarning:undefined}
      const record=imported?.source===p.content?selectSidecar(parseSidecar(imported.json),p.content):undefined
      return {content:hydrateSidecar(p.content,record?.record),sidecarMode:true,storageWarning:record?.changed?'Markdown và JSON khác phiên bản; kiểm tra liên kết.':undefined}
    }catch(e){return {content:p.content,sidecarMode:false,storageWarning:String(e)}}
  },[p.content,imported])
  const open=async(file:File)=>{
    try{
      if(file.size>5*1024*1024)throw Error('JSON vượt quá 5 MB.')
      const json=await file.text()
      if(hasInlineMindmap(p.content))throw Error('Hãy xuất cặp MD + JSON từ file inline trước.')
      const selected=selectSidecar(parseSidecar(json),p.content)
      if(selected.changed)throw Error('JSON không khớp Markdown hiện tại. Mở đúng cặp file.')
      setError('');setImported(prev=>({json,source:p.content,epoch:(prev?.epoch??0)+1}))
    }catch(e){setError(String(e))}
  }
  return h('div',{style:{height:'100%',minHeight:0,display:'flex',flexDirection:'column'}},
    h('input',{type:'file',accept:'.json,application/json',hidden:true,ref:input,onChange:(e:{currentTarget:HTMLInputElement})=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void open(file)}}),
    error?h('p',{role:'alert'},error):null,
    h(MindmapPanel,{...p,...loaded,key:p.path+':'+(imported?.epoch??0),onImportSidecar:loaded.sidecarMode?()=>input.current?.click():undefined,
      storageWarning:loaded.storageWarning??(loaded.sidecarMode&&!imported?'Native chỉ đọc. Nhập '+(sidecarPath(p.path).split(/[\\/]/).pop()??'JSON')+' nếu có, hoặc xuất cặp file.':undefined)}))
}
