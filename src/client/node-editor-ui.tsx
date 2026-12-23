import { createElement as h, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { editableNodeNotes } from './node-editor.ts'
import type { NodeCommand } from './node-editor.ts'
import type { NodeRef, NodeSourceMap } from './node-source-map.ts'
import type { EditorShortcut } from './editor-shortcuts.ts'
import type { AdvancedAction } from './advanced-node-editor.ts'
import { inlineEditorRect, intersects, placeOverlay } from './editor-geometry.ts'
import type { DropPosition, DropPreview, EditorGeometry, Rect } from './editor-geometry.ts'
import { findMoveTargets, findPickerTargets, limitTargets, stepTargetIndex } from './move-targets.ts'

export type EditorRequest = { action: EditorShortcut | 'updateNotes' | 'deletePromote' | 'more'; sequence:number }
interface Props {
  map?:NodeSourceMap; selected?:string; busy:boolean; dirty:boolean; writable:boolean; compact:boolean
  geometry:EditorGeometry; canUndo:boolean; canRedo:boolean; request?:EditorRequest
  onSelect(id?:string):void
  onCommand(ref:NodeRef,command:NodeCommand):boolean
  onHistory(action:'undo'|'redo'):void
  onSave():void; onExport():void; onExit():void; onFocusCanvas():void; exportPair?:boolean
  onOpenLink?:()=>void
  onRelations():void
  multiMode?:boolean;multiCount?:number;onToggleMulti?():void
  marqueeMode?:boolean;onMarquee?():void;
  groupTarget?:'connect'|'move';onGroupTarget?(mode?:'connect'|'move'):void;onGroupAction?(action:'duplicate'|'delete'):void
  clipboard?:{mode:'copy'|'cut';label:string;stale:boolean}
  onCapture(ref:NodeRef,mode:'copy'|'cut'):boolean
  onAdvanced(ref:NodeRef,action:AdvancedAction):boolean
  onClearClipboard():void
  onFormActive(active:boolean,finish?:()=>boolean):void
  dragPreview?:DropPreview
  onDragStart(ref:NodeRef):boolean
  onDragMove(x:number,y:number):void
  onPan?(x:number,y:number):boolean
  onDragEnd(cancelled:boolean,x?:number,y?:number):void
  onMove(from:NodeRef,to:NodeRef,position:DropPosition):boolean
}
type InputMode='rename'|'addChild'|'addSibling'|'updateNotes'
type InputState={mode:InputMode;ref:NodeRef;value:string;original:string}
const labels:Record<InputMode,string>={rename:'Sửa tên node',addChild:'Node con mới',addSibling:'Node cùng cấp mới',updateNotes:'Ghi chú Markdown'}
const boxStyle=(r:Rect)=>({left:r.x,top:r.y,width:r.width,maxHeight:r.height})

export interface NodePickerMenuProps {
  map?:NodeSourceMap
  busy?:boolean
  className?:string
  onPick(id:string):void
  onClose():void
}

/** Searchable, keyboard-navigable node picker shared by Reading and Editing modes. */
export function NodePickerMenu({map,busy=false,className,onPick,onClose}:NodePickerMenuProps){
  const [query,setQuery]=useState('')
  const [index,setIndex]=useState(0)
  const rootRef=useRef<HTMLDivElement|null>(null)
  const queryRef=useRef<HTMLInputElement|null>(null)
  const targets=useMemo(()=>map?findPickerTargets(map,query):[],[map,query])
  const visible=useMemo(()=>limitTargets(targets),[targets])
  const active=visible.items[index]
  useEffect(()=>{setIndex(visible.items.length?0:-1)},[query,visible.items.length])
  useLayoutEffect(()=>{queryRef.current?.focus()},[])
  useEffect(()=>{
    const outside=(e:PointerEvent)=>{
      const target=e.target
      if(target instanceof Element&&target.closest('[data-dsh-mm-picker-trigger="true"]'))return
      if(rootRef.current&&!rootRef.current.contains(target as Node))onClose()
    }
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',esc)
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',esc)}
  },[onClose])
  return h('div',{ref:rootRef,className:'dsh-mm-direct-menu dsh-mm-picker'+(className?' '+className:''),role:'group','aria-label':'Danh sách node',onKeyDown:(e:React.KeyboardEvent<HTMLDivElement>)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}}},
    h('strong',null,'Tìm và chọn node'),
    h('label',null,'Tìm node theo tên hoặc nhánh',
      h('input',{ref:queryRef,type:'search',role:'combobox','aria-expanded':true,'aria-controls':'dsh-mm-picker-list','aria-activedescendant':active?'dsh-mm-pick-'+active.ref.id:undefined,value:query,placeholder:'Ví dụ: Beta Shared',disabled:busy||!map,spellCheck:false,
        onChange:(e:{target:{value:string}})=>setQuery(e.target.value),
        onKeyDown:(e:React.KeyboardEvent<HTMLInputElement>)=>{
          if(e.nativeEvent.isComposing)return
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();e.stopPropagation()
            setIndex(prev=>stepTargetIndex(prev,visible.items.length,e.key==='ArrowDown'?1:-1))
            return
          }
          if(e.key==='Enter'&&active){
            e.preventDefault();e.stopPropagation()
            onPick(active.ref.id)
          }
        }})),
    h('small',{role:'status'},visible.truncated?`Hiển thị ${visible.items.length} / ${targets.length} node — nhập thêm để lọc`:targets.length+' node phù hợp'),
    h('div',{id:'dsh-mm-picker-list',className:'dsh-mm-target-list',role:'listbox','aria-label':'Danh sách node'},
      visible.items.length===0?h('small',null,'Không có node khớp'):visible.items.map((target,itemIndex):React.ReactNode=>{
        const selected=itemIndex===index
        return h('button',{key:target.ref.id,id:'dsh-mm-pick-'+target.ref.id,type:'button',role:'option','aria-selected':selected,disabled:busy||!map,
          ref:selected?(el:HTMLButtonElement|null):void=>{el?.scrollIntoView?.({block:'nearest'})}:undefined,
          onMouseEnter:()=>setIndex(itemIndex),
          onClick:()=>onPick(target.ref.id)},target.label)
      })),
    h('div',{className:'dsh-mm-move-actions'},
      h('button',{type:'button',title:'Đóng danh sách','aria-label':'Đóng danh sách',onClick:onClose},'Đóng')))
}

export function NodeEditorUI(p:Props) {
  const node=p.selected?p.map?.byId.get(p.selected):undefined
  const [input,setInput]=useState<InputState|undefined>()
  const inputRef=useRef<InputState|undefined>()
  const [more,setMore]=useState(false)
  const [picker,setPicker]=useState(false)
  const [moveMode,setMoveMode]=useState(false)
  const [moveTarget,setMoveTarget]=useState('')
  const [moveQuery,setMoveQuery]=useState('')
  const [movePosition,setMovePosition]=useState<DropPosition>('child')
  const [error,setError]=useState('')
  const textRef=useRef<HTMLTextAreaElement|null>(null)
  const formRef=useRef<HTMLFormElement|null>(null)
  const menuRef=useRef<HTMLDivElement|null>(null)
  const moveQueryRef=useRef<HTMLInputElement|null>(null)
  const composing=useRef(false)
  const suppressDragClick=useRef(false)
  const live=useRef(p);live.current=p
  const panFrame=useRef(0),panPoint=useRef<{x:number;y:number}|undefined>()
  const stopPan=()=>{cancelAnimationFrame(panFrame.current);panFrame.current=0;panPoint.current=undefined}
  const panTick=()=>{panFrame.current=0;const q=panPoint.current;if(!q||!dragPointer.current?.moved)return;if(live.current.onPan?.(q.x,q.y)){live.current.onDragMove(q.x,q.y);panFrame.current=requestAnimationFrame(panTick)}}
  const dragPointer=useRef<{id:number;startX:number;startY:number;handle:HTMLButtonElement;moved:boolean}|undefined>()
  const dragEnd=(cancelled:boolean,x?:number,y?:number)=>{
    const session=dragPointer.current
    if(!session)return
    dragPointer.current=undefined;stopPan()
    if(!cancelled&&session.moved){suppressDragClick.current=true;window.setTimeout(()=>{suppressDragClick.current=false},0)}
    live.current.onDragEnd(cancelled||!session.moved,x,y)
    if(session.handle.hasPointerCapture(session.id))session.handle.releasePointerCapture(session.id)
    p.onFocusCanvas()
  }
  useEffect(()=>{
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&dragPointer.current){event.preventDefault();event.stopPropagation();dragEnd(true)}}
    window.addEventListener('keydown',escape,true)
    return()=>{window.removeEventListener('keydown',escape,true);if(dragPointer.current)dragEnd(true)}
  },[])
  const notes=more||input?.mode==='updateNotes' ? node&&p.map?editableNodeNotes(p.map,node.ref):undefined : undefined
  const editable=Boolean(node?.label)&&!p.busy
  const canCreate=!p.busy&&Boolean(p.map?.gfm&&node&&(node.label||node.kind==='heading'&&node.ast&&node.source||node.kind==='root'&&node.ref.id===p.map.rootId))
  const root=node?.parentId===undefined
  const updateInput=(next?:InputState)=>{
    inputRef.current=next;setInput(next);setError('')
    if(!next){composing.current=false;p.onFormActive(false)}
  }
  const close=(focus=false)=>{updateInput();if(focus)p.onFocusCanvas()}
  const submit=(focus=false,allowEmptyNew=false)=>{
    const current=inputRef.current
    if(!current)return true
    if(p.busy||composing.current)return false
    const value=current.mode==='updateNotes'?current.value:current.value.trim()
    if(current.mode!=='updateNotes'&&!value){
      if(allowEmptyNew&&current.mode!=='rename'){close(focus);return true}
      setError('Nhập nội dung hoặc Esc để hủy.');return false
    }
    const command:NodeCommand=current.mode==='updateNotes'?{kind:'updateNotes',notes:value}:{kind:current.mode,label:value}
    if(!p.onCommand(current.ref,command)){setError('Không thể áp dụng. Kiểm tra nội dung hoặc dùng Markdown.');return false}
    close(focus);return true
  }
  const finish=()=>{
    if(composing.current)return false
    const current=inputRef.current
    if(!current)return true
    if(current.mode==='updateNotes'&&current.value!==current.original){
      if(!window.confirm('Bỏ ghi chú chưa áp dụng?'))return false
      close();return true
    }
    return submit(false,true)
  }
  useLayoutEffect(()=>{p.onFormActive(Boolean(input),input?finish:undefined);return()=>p.onFormActive(false)},[input,p.busy,p.map?.revision])
  useLayoutEffect(()=>{
    if(input){textRef.current?.focus({preventScroll:true});if(input.mode==='rename')textRef.current?.select()}
  },[input?.mode,input?.ref.id])
  useEffect(()=>{
    const current=inputRef.current
    if(current&&(current.ref.id!==p.selected||current.ref.revision!==p.map?.revision))close()
    setMore(false);setMoveMode(false);setMoveTarget('')
  },[p.selected,p.map?.revision])
  const act=(action:EditorRequest['action'])=>{
    if(action==='escape'){
      if(inputRef.current){close(true);return}
      if(picker){setPicker(false);p.onFocusCanvas();return}
      if(moveMode){setMoveMode(false);p.onFocusCanvas();return}
      if(more){setMore(false);p.onFocusCanvas();return}
      p.onSelect(undefined);return
    }
    if(p.busy)return
    if(inputRef.current&&!finish())return
    if(action==='more'){setPicker(false);setMoveMode(false);setMore(v=>!v);return}
    if(action==='pickNode'){setMore(false);setMoveMode(false);setPicker(true);return}
    setMore(false)
    if(action==='undo'||action==='redo'){p.onHistory(action);p.onFocusCanvas();return}
    if(action==='save'){if(p.writable)p.onSave();else p.onExport();return}
    if(!node||(!editable&&!(canCreate&&(action==='addChild'||action==='addSibling'))))return
    if(action==='copy'||action==='cut'){if(!root)p.onCapture(node.ref,action);p.onFocusCanvas();return}
    if(action==='paste'){if(p.clipboard&&!p.clipboard.stale)p.onAdvanced(node.ref,'pasteChild');p.onFocusCanvas();return}
    if(action==='moveUp'||action==='moveDown'||action==='promote'||action==='demote'||action==='duplicate'){
      if(!root)p.onAdvanced(node.ref,action);p.onFocusCanvas();return
    }
    if(action==='deleteSubtree'||action==='deletePromote'){
      if(root)return
      const count=p.map?.nodes.filter(n=>n.path.length>node.path.length&&node.path.every((v,i)=>n.path[i]===v)).length??0
      if((count>0||action==='deletePromote')&&!window.confirm(action==='deleteSubtree'?'Xóa cả nhánh gồm '+(count+1)+' node?':'Xóa node cha, giữ lại node con?'))return
      p.onCommand(node.ref,{kind:action});p.onFocusCanvas();return
    }
    if(action==='rename'||action==='addChild'||action==='addSibling'||action==='updateNotes'){
      if(action==='addSibling'&&root)action='addChild'
      const mappedNotes=action==='updateNotes'&&p.map?editableNodeNotes(p.map,node.ref):undefined
      if(action==='updateNotes'&&!mappedNotes)return
      const value=action==='rename'?node.rawLabel!:action==='updateNotes'?mappedNotes!.text:''
      updateInput({mode:action,ref:node.ref,value,original:value})
      p.onFormActive(true,finish)
    }
  }
  useEffect(()=>{if(p.request)act(p.request.action)},[p.request?.sequence])
  useEffect(()=>{
     if(!more&&!moveMode)return
     const outside=(e:PointerEvent)=>{const target=e.target;if(target instanceof Element&&target.closest('.dsh-mm-direct-toolbar,.dsh-mm-global-editor'))return;if(menuRef.current&&!menuRef.current.contains(target as Node)){setMore(false);setMoveMode(false)}}
     const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'){setMore(false);setMoveMode(false);p.onFocusCanvas()}}
     document.addEventListener('pointerdown',outside);document.addEventListener('keydown',esc)
     return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',esc)}
   },[more,moveMode])
  useLayoutEffect(()=>{if(moveMode)moveQueryRef.current?.focus()},[moveMode])
  const btn=(text:string,label:string,action:()=>void,disabled=false,extra:Record<string,unknown>={})=>h('button',{type:'button',title:label,'aria-label':label,onClick:action,disabled,...extra},text)
  const view=p.geometry.viewport,anchor=p.geometry.anchor
  const visible=Boolean(anchor&&intersects(anchor,view))
  const toolbarAnchor=anchor?{...anchor,y:anchor.y-12,height:anchor.height+24}:undefined
  const toolbar=placeOverlay(view,toolbarAnchor,p.compact?288:254,p.compact?52:38,'toolbar')
  const menu=placeOverlay(view,anchor,p.compact?270:248,285,'menu')
  const moveBox=placeOverlay(view,anchor,p.compact?280:276,310,'menu')
  const inputBox=input?inlineEditorRect(p.geometry,input.mode,input.value,p.compact,Boolean(error)):undefined
  const moveTargets=useMemo(()=>node&&p.map&&moveMode?findMoveTargets(p.map,node.ref,moveQuery):[],[node?.ref.id,node?.ref.revision,p.map,moveMode,moveQuery])
  const moveVisible=useMemo(()=>limitTargets(moveTargets),[moveTargets])
  useEffect(()=>{if(moveMode&&!moveTargets.some(target=>target.ref.id===moveTarget))setMoveTarget(moveTargets[0]?.ref.id??'')},[moveMode,moveTargets,moveTarget])
  const pickNode=(id?:string)=>{p.onSelect(id);setPicker(false);p.onFocusCanvas()}
  const confirmMove=()=>{
    const target=p.map?.byId.get(moveTarget)
    if(!node||!target){setError('Chọn node đích trước khi di chuyển.');return}
    if(p.onMove(node.ref,target.ref,movePosition)){setMoveMode(false);p.onFocusCanvas()}
  }
  return h('div',{className:'dsh-mm-direct-layer','aria-label':'Công cụ chỉnh sửa trực tiếp'},
    h('div',{className:'dsh-mm-global-editor',role:'group','aria-label':'Lịch sử và lưu'},
      btn('↶','Hoàn tác',()=>act('undo'),p.busy||!p.canUndo),
      btn('↷','Làm lại',()=>act('redo'),p.busy||!p.canRedo),
      btn((p.writable?'Lưu':p.exportPair?'Xuất cặp':'Xuất MD')+(p.dirty?' •':''),p.writable?'Lưu Mindmap':p.exportPair?'Xuất bản sao Markdown và JSON':'Xuất bản sao Markdown',()=>act('save'),p.busy||p.writable&&!p.dirty&&!input),
      btn('⛓','Liên kết node (chỉnh nâng cao)',()=>{if(!inputRef.current||finish())p.onRelations()},p.busy),
      p.onToggleMulti?btn(p.multiMode||(p.multiCount??0)>1?'✓ '+(p.multiCount??0):'⊞','Chọn nhiều node để hội tụ',()=>{if(!inputRef.current||finish())p.onToggleMulti?.()},p.busy,{'aria-pressed':Boolean(p.multiMode)}):null,
      p.onMarquee?btn('▧','Kéo vùng chọn',()=>{if(!inputRef.current||finish())p.onMarquee?.()},p.busy,{'aria-pressed':Boolean(p.marqueeMode)}):null,
      btn('☷','Chọn node bằng danh sách (/)',()=>{setMore(false);setMoveMode(false);setPicker(v=>!v)},p.busy,{'aria-expanded':picker,'aria-haspopup':'true','data-dsh-mm-picker-trigger':'true'}),
      !p.compact&&!node?h('small',null,p.multiMode?'Kéo cổng để hội tụ':'Ctrl/Shift chọn nhiều'):null),
    !p.marqueeMode&&(p.multiCount??0)>1?h('div',{className:'dsh-mm-direct-toolbar dsh-mm-group-toolbar',style:boxStyle(placeOverlay(view,toolbarAnchor,p.compact?312:320,p.compact?100:84,'toolbar')),role:'group','aria-label':'Thao tác nhóm',},
      h('div',{style:{display:'flex',flexWrap:'wrap',gap:3,width:'100%',alignItems:'center'}},
        h('strong',null,p.groupTarget?(p.groupTarget==='connect'?'Chọn đích nối':'Chọn cha mới'):(p.multiCount+' node')),
        btn('Nối','Chọn node đích để nối',()=>p.onGroupTarget?.('connect'),p.busy,{'aria-pressed':p.groupTarget==='connect'}),
        btn('Chuyển','Chọn node cha mới',()=>p.onGroupTarget?.('move'),p.busy,{'aria-pressed':p.groupTarget==='move'}),
        btn('Nhân bản','Nhân bản các nhánh',()=>p.onGroupAction?.('duplicate'),p.busy),
        btn('Xóa','Xóa các nhánh đã chọn',()=>p.onGroupAction?.('delete'),p.busy),
        btn('×','Bỏ chọn nhóm',()=>p.onToggleMulti?.(),p.busy))):null,
    picker?h(NodePickerMenu,{map:p.map,busy:p.busy,onPick:pickNode,onClose:()=>{setPicker(false);p.onFocusCanvas()}}):null,
    !p.marqueeMode&&node&&!input&&(view.width>0||Boolean(dragPointer.current))?h('div',{className:'dsh-mm-direct-toolbar',style:boxStyle(toolbar),role:'group','aria-label':'Thao tác node đang chọn'},
      !visible?btn('◎','Đưa node vào vùng nhìn',()=>{p.onSelect(node.ref.id);p.onFocusCanvas()},p.busy):null,
      btn('✎','Sửa tên (F2)',()=>act('rename'),!editable),
      btn('+','Thêm node con (Tab)',()=>act('addChild'),!canCreate,{className:'dsh-mm-add'}),
      btn('≡+','Thêm cùng cấp (Enter)',()=>act('addSibling'),!canCreate||root),
      btn('−','Xóa node (Delete)',()=>act('deleteSubtree'),!editable||root),
      btn('⋯','Thao tác nâng cao',()=>act('more'),p.busy,{'aria-expanded':more}),
      btn('⠿','Kéo nhánh, hoặc chọn node đích để di chuyển bằng bàn phím',()=>{
        if(suppressDragClick.current){suppressDragClick.current=false;return}
        setMore(false);setPicker(false);setMoveTarget('');setMoveQuery('');setMovePosition('child');setError('');setMoveMode(true)
      },!editable||root,{
        className:'dsh-mm-drag-handle',
        'aria-haspopup':'true','aria-expanded':moveMode,
        onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{
          if(e.button!==0||dragPointer.current||!p.onDragStart(node.ref))return
          e.preventDefault();e.stopPropagation();setMore(false);setPicker(false)
          const handle=e.currentTarget
          dragPointer.current={id:e.pointerId,startX:e.clientX,startY:e.clientY,handle,moved:false}
          try{handle.setPointerCapture(e.pointerId)}catch{dragEnd(true)}
        },
        onPointerMove:(e:React.PointerEvent<HTMLButtonElement>)=>{
          const drag=dragPointer.current
          if(!drag||drag.id!==e.pointerId)return
          e.preventDefault();e.stopPropagation()
          if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>8)drag.moved=true
          if(drag.moved){p.onDragMove(e.clientX,e.clientY);panPoint.current={x:e.clientX,y:e.clientY};if(!panFrame.current)panFrame.current=requestAnimationFrame(panTick)}
        },
        onPointerUp:(e:React.PointerEvent<HTMLButtonElement>)=>{if(dragPointer.current?.id===e.pointerId){e.preventDefault();e.stopPropagation();dragEnd(false,e.clientX,e.clientY)}},
        onPointerCancel:(e:React.PointerEvent<HTMLButtonElement>)=>{if(dragPointer.current?.id===e.pointerId)dragEnd(true)},
        onLostPointerCapture:()=>dragEnd(true),
      }),
    ):null,
    node&&!input&&moveMode?h('div',{ref:menuRef,className:'dsh-mm-direct-menu dsh-mm-move-menu',style:boxStyle(moveBox),role:'group','aria-label':'Di chuyển nhánh',onKeyDown:(e:React.KeyboardEvent<HTMLDivElement>)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setMoveMode(false);p.onFocusCanvas()}}},
      h('strong',null,'Di chuyển nhánh'),
      h('label',null,'Tìm node theo tên hoặc nhánh',h('input',{ref:moveQueryRef,type:'search',role:'combobox','aria-expanded':true,'aria-controls':'dsh-mm-move-list','aria-activedescendant':moveTarget?'dsh-mm-move-'+moveTarget:undefined,value:moveQuery,placeholder:'Ví dụ: Beta › Shared',onChange:(e:{target:{value:string}})=>{setMoveQuery(e.target.value);setMoveTarget('')},
        onKeyDown:(e:React.KeyboardEvent<HTMLInputElement>)=>{
          if(e.nativeEvent.isComposing)return
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();e.stopPropagation()
            const current=moveVisible.items.findIndex(target=>target.ref.id===moveTarget)
            const next=stepTargetIndex(current,moveVisible.items.length,e.key==='ArrowDown'?1:-1)
            if(next>=0){setMoveTarget(moveVisible.items[next]!.ref.id);setError('')}
            return
          }
          if(e.key==='Enter'&&moveTarget){e.preventDefault();e.stopPropagation();confirmMove()}
        },disabled:p.busy,spellCheck:false})),
      h('small',{role:'status'},moveVisible.truncated?`Hiển thị ${moveVisible.items.length} / ${moveTargets.length} node — nhập thêm để lọc`:moveTargets.length+' node phù hợp'),
      h('div',{id:'dsh-mm-move-list',className:'dsh-mm-target-list',role:'listbox','aria-label':'Node đích'},
        moveVisible.items.length===0?h('small',null,'Không có node khớp'):moveVisible.items.map((target):React.ReactNode=>{
          const active=target.ref.id===moveTarget
          return h('button',{key:target.ref.id,id:'dsh-mm-move-'+target.ref.id,type:'button',role:'option','aria-selected':active,disabled:p.busy,
            ref:active?(el:HTMLButtonElement|null):void=>{el?.scrollIntoView?.({block:'nearest'})}:undefined,
            onClick:()=>{setMoveTarget(target.ref.id);setError('')}},target.label)
        })),
      h('label',null,'Vị trí',h('select',{value:movePosition,onChange:(e:{target:{value:string}})=>setMovePosition(e.target.value as DropPosition),disabled:p.busy},
        h('option',{value:'before'},'Trước node đích'),h('option',{value:'child'},'Làm node con'),h('option',{value:'after'},'Sau node đích'))),
      error?h('small',{className:'dsh-mm-inline-error',role:'alert'},error):null,
      h('div',{className:'dsh-mm-move-actions'},
        btn('Hủy','Hủy di chuyển',()=>{setMoveMode(false);p.onFocusCanvas()},p.busy),
        h('button',{type:'button',disabled:p.busy||!moveTarget,onClick:confirmMove},'Di chuyển'))):null,
    node&&!input&&more?h('div',{ref:menuRef,className:'dsh-mm-direct-menu',style:boxStyle(menu),role:'group','aria-label':'Thao tác nâng cao'},
      h('strong',null,node.rawLabel??'Node chỉ đọc'),
      node.reason?h('small',{role:'status'},node.reason):null,
      btn('Liên kết node','Tạo hoặc sửa liên kết node',()=>{setMore(false);p.onRelations()},p.busy),
      btn('Ghi chú Markdown','Sửa ghi chú Markdown',()=>act('updateNotes'),!editable||!notes),
      btn('Nhân bản','Nhân bản nhánh',()=>act('duplicate'),!editable||root),
      btn('↑ Lên','Di chuyển lên',()=>act('moveUp'),!editable||root||node.path.at(-1)===0),
      btn('↓ Xuống','Di chuyển xuống',()=>act('moveDown'),!editable||root||node.path.at(-1)===(p.map?.byId.get(node.parentId??'')?.children.length??0)-1),
      btn('Nâng cấp','Nâng cấp node',()=>act('promote'),!editable||root||node.path.length<2),
      btn('Hạ cấp','Hạ cấp node',()=>act('demote'),!editable||root||node.path.at(-1)===0),
      btn('Sao chép','Sao chép nhánh',()=>act('copy'),!editable||root),
      btn('Cắt','Cắt nhánh (đến khi dán mới di chuyển)',()=>act('cut'),!editable||root),
      btn('Dán con','Dán thành node con',()=>{p.onAdvanced(node.ref,'pasteChild');setMore(false);p.onFocusCanvas()},!editable||!p.clipboard||p.clipboard.stale),
      btn('Dán cùng cấp','Dán cùng cấp',()=>{p.onAdvanced(node.ref,'pasteSibling');setMore(false);p.onFocusCanvas()},!editable||root||!p.clipboard||p.clipboard.stale),
      btn('Xóa, giữ con','Xóa node cha và giữ con',()=>act('deletePromote'),!editable||root||node.kind!=='listItem'||!node.children.length),
      p.onOpenLink?btn('Mở liên kết','Mở liên kết',p.onOpenLink):null,
      p.clipboard?h('small',null,(p.clipboard.mode==='cut'?'Đã chọn cắt: ':'Đã sao chép: ')+p.clipboard.label+(p.clipboard.stale?' (đã cũ)':'')):null,
      p.clipboard?btn('Bỏ clipboard','Bỏ clipboard',p.onClearClipboard):null,
    ):null,
    p.dragPreview?.rect?h('div',{className:'dsh-mm-drop-target '+(p.dragPreview.valid?'dsh-mm-drop-valid':'dsh-mm-drop-invalid')+' dsh-mm-drop-'+p.dragPreview.position,
      style:{left:p.dragPreview.rect.x,top:p.dragPreview.position==='after'?p.dragPreview.rect.y+p.dragPreview.rect.height:p.dragPreview.rect.y,width:p.dragPreview.rect.width,height:p.dragPreview.position==='child'?p.dragPreview.rect.height:3},'aria-hidden':true}):null,
    p.dragPreview?h('div',{className:'dsh-mm-drag-ghost',role:'status',style:boxStyle(placeOverlay(view,{x:p.dragPreview.point.x+12,y:p.dragPreview.point.y+12,width:0,height:0},190,54,'inline'))},
      h('strong',null,node?.rawLabel??'Nhánh'),h('small',null,p.dragPreview.message)):null,
    input&&inputBox?h('form',{ref:formRef,className:'dsh-mm-inline'+(input.mode==='updateNotes'?' dsh-mm-notes':input.mode==='rename'?'':' dsh-mm-new'),style:{...boxStyle(inputBox),height:inputBox.height},
      'aria-label':labels[input.mode],onSubmit:(e:{preventDefault():void})=>{e.preventDefault();submit(true)}},
      h('textarea',{ref:textRef,rows:input.mode==='updateNotes'?5:3,wrap:'soft',value:input.value,spellCheck:false,disabled:p.busy,
        'aria-label':labels[input.mode],placeholder:labels[input.mode],
        onChange:(e:{target:{value:string}})=>updateInput({...inputRef.current!,value:input.mode==='updateNotes'?e.target.value:e.target.value.replace(/[\r\n]+/g,' ')}),
        onCompositionStart:()=>{composing.current=true},onCompositionEnd:()=>{composing.current=false},
        onBlur:(e:React.FocusEvent<HTMLTextAreaElement>)=>{
          if(input.mode==='updateNotes'||composing.current||formRef.current?.contains(e.relatedTarget as Node))return
          submit(false,true)
        },
        onKeyDown:(e:React.KeyboardEvent<HTMLTextAreaElement>)=>{
          if(e.nativeEvent.isComposing||composing.current||e.key==='Process'||e.keyCode===229)return
          if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true)}
          else if(e.key==='Enter'&&(input.mode!=='updateNotes'||e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();submit(true)}
        }}),
      h('div',{className:'dsh-mm-inline-actions'},
        h('small',null,input.mode==='updateNotes'?'Ctrl+Enter để áp dụng':'Enter để áp dụng · Esc để hủy'),
        btn('Hủy','Hủy (Esc)',()=>close(true),p.busy),
        h('button',{type:'submit',title:'Áp dụng','aria-label':'Áp dụng',disabled:p.busy},'✓ Áp dụng')),
      error?h('small',{className:'dsh-mm-inline-error',role:'alert'},error):null,
    ):null,
  )
}
