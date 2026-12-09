import { createElement as h, useEffect, useRef, useState } from 'react'
import { editableNodeNotes } from './node-editor.ts'
import type { NodeCommand } from './node-editor.ts'
import type { NodeRef, NodeSourceMap } from './node-source-map.ts'
import type { EditorShortcut } from './editor-shortcuts.ts'
import type { AdvancedAction } from './advanced-node-editor.ts'

export type EditorRequest = { action: EditorShortcut | 'updateNotes' | 'deletePromote'; sequence: number }
interface Props {
  map?: NodeSourceMap; selected?: string; busy: boolean; dirty: boolean; writable: boolean
  canUndo: boolean; canRedo: boolean; request?: EditorRequest
  onSelect(id?: string): void
  onCommand(ref: NodeRef, command: NodeCommand): boolean
  onHistory(action:'undo'|'redo'): void
  onSave(): void; onExport(): void; onExit(): void
  onOpenLink?: () => void
  clipboard?: {mode:'copy'|'cut';label:string;stale:boolean}
  onCapture(ref:NodeRef,mode:'copy'|'cut'):boolean
  onAdvanced(ref:NodeRef,action:AdvancedAction):boolean
  onClearClipboard():void
  onFormActive(active:boolean):void
}
type InputMode = 'rename' | 'addChild' | 'addSibling' | 'updateNotes'
const labels: Record<InputMode,string> = { rename:'Sửa tên node', addChild:'Thêm node con', addSibling:'Thêm node cùng cấp', updateNotes:'Ghi chú Markdown' }
export function NodeEditorUI(p: Props) {
  const node = p.selected ? p.map?.byId.get(p.selected) : undefined
  const [input, setInput] = useState<{mode:InputMode;ref:NodeRef;value:string} | undefined>(undefined)
  const [deleteMode,setDeleteMode] = useState<'deleteSubtree'|'deletePromote'|undefined>(undefined)
  const textRef = useRef<HTMLTextAreaElement|null>(null)
  const notes = node && p.map ? editableNodeNotes(p.map,node.ref) : undefined
  const editable = Boolean(node?.label) && !p.busy
  const root = node?.parentId === undefined
  const act = (action: InputMode | 'deleteSubtree' | 'deletePromote' | EditorShortcut) => {
    if (action === 'escape') { if(input || deleteMode){setInput(undefined);setDeleteMode(undefined)}else p.onSelect(undefined);return }
    if (p.busy) return
    if(input&&!window.confirm('Bỏ nội dung node đang nhập nhưng chưa xác nhận?'))return
    if(input)setInput(undefined)
    if(action==='undo'||action==='redo'){setInput(undefined);setDeleteMode(undefined);p.onHistory(action);return}
    if(action==='save'){if(p.writable)p.onSave();else p.onExport();return}
    if (!node || !editable) return
    if(action==='copy'||action==='cut'){if(!root)p.onCapture(node.ref,action);return}
    if(action==='paste'){if(p.clipboard&&!p.clipboard.stale)p.onAdvanced(node.ref,'pasteChild');return}
    if(action==='moveUp'||action==='moveDown'||action==='promote'||action==='demote'||action==='duplicate'){
      if(!root)p.onAdvanced(node.ref,action);return
    }
    if(action==='deleteSubtree'||action==='deletePromote'){
      if(!root){setInput(undefined);setDeleteMode(action)};return
    }
    if(action==='rename'||action==='addChild'||action==='addSibling'||action==='updateNotes'){
      if(action==='addSibling'&&root || action==='updateNotes'&&!notes) return
      setDeleteMode(undefined)
      setInput({ mode:action, ref:node.ref, value:action==='rename'?node.rawLabel!:action==='updateNotes'?notes!.text:'' })
    }
  }
  useEffect(()=>{setInput(undefined);setDeleteMode(undefined)},[p.selected,p.map?.revision])
  useEffect(()=>{if(p.request)act(p.request.action)},[p.request?.sequence])
  useEffect(()=>{p.onFormActive(Boolean(input));return()=>p.onFormActive(false)},[Boolean(input)])
  useEffect(()=>{if(input){textRef.current?.focus();if(input.mode==='rename')textRef.current?.select();textRef.current?.scrollIntoView({block:'nearest'})}},[input?.mode,input?.ref.id])
  const submit=()=>{
    if(!input||p.busy)return
    const command:NodeCommand=input.mode==='updateNotes'?{kind:'updateNotes',notes:input.value}:{kind:input.mode,label:input.value.trim()}
    if(p.onCommand(input.ref,command))setInput(undefined)
  }
  const btn=(label:string,onClick:()=>void,disabled=false,title?:string)=>h('button',{type:'button',onClick,disabled,title},label)
  const descendants=node&&p.map?p.map.nodes.filter(n=>n.path.length>node.path.length&&node.path.every((v,i)=>n.path[i]===v)).length:0
  return h('section',{className:'dsh-mm-node-editor','aria-label':'Chỉnh sửa node Mindmap'},
    h('div',{className:'dsh-mm-editor-head'},h('strong',null,'Chỉnh sửa Mindmap'),h('span',{'aria-live':'polite'},p.dirty?'● Chưa lưu':p.writable?'Đã lưu / không đổi':'Bản sao chưa chỉnh sửa'),
      btn('Thoát',p.onExit)),
    h('div',{className:'dsh-mm-editor-actions'},
      btn('Hoàn tác',()=>act('undo'),p.busy||!p.canUndo),btn('Làm lại',()=>act('redo'),p.busy||!p.canRedo),
      btn(p.writable?'Lưu MD':'Xuất MD',()=>act('save'),p.busy||p.writable&&!p.dirty),
      p.writable?btn('Xuất bản sao',p.onExport,p.busy):null),
    !p.writable?h('small',null,'File gốc chỉ đọc; chỉnh sửa bản nháp rồi xuất Markdown.'):null,
    h('label',{className:'dsh-mm-node-picker'},'Node',
      h('select',{'aria-label':'Chọn node','value':node?.ref.id??'',onChange:(e:{target:{value:string}})=>p.onSelect(e.target.value||undefined),disabled:p.busy||!p.map},
        h('option',{value:''},'Chạm node trên sơ đồ hoặc chọn tại đây'),
        ...(p.map?.nodes.map(n=>h('option',{key:n.ref.id,value:n.ref.id},'　'.repeat(Math.min(10,n.path.length))+(n.rawLabel??n.kind+' (chỉ đọc)')))??[]))),
    node?h('div',null,h('strong',{className:'dsh-mm-selected-name'},node.rawLabel??'Node chỉ đọc'),
      node.reason?h('small',{role:'status'},node.reason):null,
      h('div',{className:'dsh-mm-editor-actions'},
        btn('Sửa',()=>act('rename'),!editable),btn('+ Con',()=>act('addChild'),!editable),
        btn('+ Cùng cấp',()=>act('addSibling'),!editable||root),btn('Ghi chú',()=>act('updateNotes'),!editable||!notes,'Chỉ sửa đoạn văn thuộc node đã xác minh'),
        btn('Xóa nhánh',()=>act('deleteSubtree'),!editable||root),
        btn('Xóa, giữ con',()=>act('deletePromote'),!editable||root||node.kind!=='listItem'||!node.children.length),
        p.onOpenLink?btn('Mở liên kết',p.onOpenLink):null),
      h('details',{className:'dsh-mm-editor-advanced'},h('summary',null,'Sắp xếp và sao chép nhánh'),
        h('div',{className:'dsh-mm-editor-actions'},
          btn('↑ Lên',()=>act('moveUp'),!editable||root||node.path.at(-1)===0),
          btn('↓ Xuống',()=>act('moveDown'),!editable||root||node.path.at(-1)===(p.map?.byId.get(node.parentId??'')?.children.length??0)-1),
          btn('Nâng cấp',()=>act('promote'),!editable||root||node.path.length<2),
          btn('Hạ cấp',()=>act('demote'),!editable||root||node.path.at(-1)===0),
          btn('Nhân bản',()=>act('duplicate'),!editable||root),btn('Sao chép',()=>act('copy'),!editable||root),btn('Cắt',()=>act('cut'),!editable||root),
          btn('Dán con',()=>p.onAdvanced(node.ref,'pasteChild'),!editable||!p.clipboard||p.clipboard.stale),
          btn('Dán cùng cấp',()=>p.onAdvanced(node.ref,'pasteSibling'),!editable||root||!p.clipboard||p.clipboard.stale)))):null,
    p.clipboard?h('div',{className:'dsh-mm-editor-actions','aria-live':'polite'},h('small',null,(p.clipboard.mode==='cut'?'Đã chọn cắt (chưa xóa): ':'Đã sao chép: ')+p.clipboard.label+(p.clipboard.stale?' — bản nháp đã đổi, hãy cắt lại.':'')),btn('Bỏ clipboard',p.onClearClipboard)):null,
    input?h('form',{onSubmit:(event:{preventDefault():void})=>{event.preventDefault();submit()}},
      h('label',null,labels[input.mode],h('textarea',{ref:textRef,value:input.value,rows:input.mode==='updateNotes'?4:2,spellCheck:false,
        disabled:p.busy,onChange:(e:{target:{value:string}})=>setInput(prev=>prev?{...prev,value:e.target.value}:prev),
        onKeyDown:(e:React.KeyboardEvent<HTMLTextAreaElement>)=>{
          if(e.nativeEvent.isComposing||e.key==='Process')return
          if(e.key==='Escape'){e.stopPropagation();setInput(undefined)}
          if(e.key==='Enter'&&(input.mode!=='updateNotes'||e.ctrlKey||e.metaKey)){e.preventDefault();submit()}
        }})),
      h('div',{className:'dsh-mm-editor-actions'},h('button',{type:'submit',disabled:p.busy||input.mode!=='updateNotes'&&!input.value.trim()},'Xác nhận'),btn('Hủy',()=>setInput(undefined)))):null,
    deleteMode&&node?h('div',{role:'group','aria-label':'Xác nhận xóa'},
      h('p',null,deleteMode==='deleteSubtree'?'Xóa node và '+descendants+' node con?':'Xóa node cha và giữ '+node.children.length+' nhánh con?'),
      h('div',{className:'dsh-mm-editor-actions'},btn('Xác nhận xóa',()=>{if(p.onCommand(node.ref,{kind:deleteMode}))setDeleteMode(undefined)},p.busy),btn('Hủy',()=>setDeleteMode(undefined)))):null)
}
