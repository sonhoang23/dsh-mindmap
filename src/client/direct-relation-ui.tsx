import {createElement as h,useEffect,useRef,useState} from 'react'
import type {NodeSourceMap} from './node-source-map.ts'
import type {ResolvedRelation,RelationAppearance} from './relations.ts'
import type {ConnectionGesture} from './direct-relations.ts'
import {relationGeometries,curvePath} from './relation-geometry.ts'
import type {Point,Rect,RelationGeometry} from './relation-geometry.ts'
import {intersects,placeOverlay} from './editor-geometry.ts'
import {connectionPorts,gestureMoved} from './direct-relations.ts'
import type { RenderResult } from '@markmap/render'
type Engine={result?:RenderResult;screenRect(id:string):Rect|undefined;transform:{k:number};on(event:'zoom'|'fold',listener:()=>void):()=>void}
type ElementRef={current:(HTMLElement&{mm?:Engine})|null}
export type ConnectionDrop={kind:'node';id:string;rect:Rect}|{kind:'empty'}|{kind:'invalid'}
type Props={
  elementRef:ElementRef;generation:string;map?:NodeSourceMap;selected?:string;sources:readonly string[];
  edge?:ResolvedRelation;compact:boolean;busy:boolean;warning?:string;
  onBegin(gesture:ConnectionGesture,revision:number):boolean;
  onDropTarget(x:number,y:number,gesture:ConnectionGesture):ConnectionDrop;
  onPan?(x:number,y:number):boolean;
  links:readonly ResolvedRelation[];
  onConnect(gesture:ConnectionGesture,revision:number,target:string):boolean;
  onCreate(sources:readonly string[],revision:number,label:string):boolean;
  onUpdate(id:string,appearance:RelationAppearance):boolean;onDelete(id:string):void;
  onAdvanced(id:string):void;onCancel():void;onFocusCanvas():void;
  onForm(active:boolean):void
}
type Snapshot={view:Rect;nodes:{id:string;rect:Rect}[];edge?:RelationGeometry}
type Drag={pointer:number;handle:HTMLButtonElement;key:string;port:Point;title:string;endpoint:boolean;gesture:ConnectionGesture;revision:number;start:Point;origins:Point[];moved:boolean}
type Preview={origins:Point[];point:Point;drop:ConnectionDrop}
type NewNode={sources:readonly string[];revision:number;point:Point}
const middle=(r:Rect)=>({x:r.x+r.width/2,y:r.y+r.height/2})

const box=(r:Rect)=>({left:r.x,top:r.y,width:r.width,maxHeight:r.height})
const validPoint=(p:Point,v:Rect)=>p.x>=v.x&&p.x<=v.x+v.width&&p.y>=v.y&&p.y<=v.y+v.height
const appearance=(e:ResolvedRelation):RelationAppearance=>({style:e.style,arrow:e.arrow,color:e.color,label:e.label})
function EdgeToolbar({edge,compact,rect,disabled,onUpdate,onDelete,onAdvanced,onCancel}:{edge:ResolvedRelation;compact:boolean;rect:Rect;disabled:boolean;onUpdate(a:RelationAppearance):boolean;onDelete():void;onAdvanced():void;onCancel():void}){
  const [label,setLabel]=useState(edge.label)
  const composing=useRef(false)
  useEffect(()=>{setLabel(edge.label)},[edge.id,edge.label])
  const patch=(a:Partial<RelationAppearance>)=>onUpdate({...appearance(edge),label,...a})
  const button=(text:string,title:string,fn:()=>void,active=false)=>h('button',{type:'button',title,'aria-label':title,'aria-pressed':active,disabled,onClick:fn},text)
  const commitLabel=()=>!composing.current&&(label===edge.label||patch({label}))
  return h('div',{className:'dsh-mm-edge-toolbar',style:box(rect),role:'group','aria-label':'Chỉnh sửa đường nối'},
    h('div',{className:'dsh-mm-edge-actions'},
      button('━','Nét liền',()=>patch({style:'solid'}),edge.style==='solid'),
      button('┄','Nét đứt',()=>patch({style:'dashed'}),edge.style==='dashed'),
      button('┈','Nét chấm',()=>patch({style:'dotted'}),edge.style==='dotted'),
      button(edge.arrow==='one'?'→':edge.arrow==='both'?'↔':'—','Đổi kiểu mũi tên',()=>patch({arrow:edge.arrow==='one'?'both':edge.arrow==='both'?'none':'one'})),
      h('input',{type:'color',value:edge.color,'aria-label':'Màu đường nối',disabled,onChange:(e:{target:{value:string}})=>patch({color:e.target.value})}),
      button('×','Xóa đường nối',onDelete),button('⋯','Tùy chọn nâng cao',onAdvanced),button('✓','Lưu nhãn và đóng',()=>{if(commitLabel())onCancel()})),
    h('input',{type:'text',value:label,maxLength:120,placeholder:'Nhãn đường nối',disabled,'aria-label':'Nhãn đường nối',onChange:(e:{target:{value:string}})=>setLabel(e.target.value),
      onCompositionStart:()=>{composing.current=true},onCompositionEnd:()=>{composing.current=false},
      onKeyDown:(e:React.KeyboardEvent<HTMLInputElement>)=>{if(e.nativeEvent.isComposing||composing.current)return;if(e.key==='Enter'){e.preventDefault();commitLabel()}else if(e.key==='Escape'){e.preventDefault();setLabel(edge.label);onCancel()}}}),
    label!==edge.label?h('small',null,'Enter hoặc ✓ để lưu nhãn'):null)
}
export function DirectRelationUI(p:Props){
  const live=useRef(p);live.current=p
  const drag=useRef<Drag|undefined>()
  const [dragging,setDragging]=useState(false)
  const panFrame=useRef(0),panPoint=useRef<Point|undefined>()
  const stopPan=()=>{cancelAnimationFrame(panFrame.current);panFrame.current=0;panPoint.current=undefined}
  const [snapshot,setSnapshot]=useState<Snapshot>({view:{x:0,y:0,width:0,height:0},nodes:[]})
  const [preview,setPreview]=useState<Preview|undefined>()
  const [newNode,setNewNode]=useState<NewNode|undefined>()
  const [label,setLabel]=useState('')
  const [error,setError]=useState('')
  const text=useRef<HTMLInputElement|null>(null),composing=useRef(false)
  const confirmTouch=useRef<{id:number;x:number;y:number}|undefined>()
  const sourceKey=p.sources.join('|')
  const edgeKey=p.edge?JSON.stringify(p.edge):''
  useEffect(()=>{
    const el=p.elementRef.current,mm=el?.mm
    if(!el||!mm)return
    let raf=0,until=0
    const refresh=()=>{
      raf=0
      const b=el.getBoundingClientRect(),v=window.visualViewport
      const left=Math.max(0,(v?.offsetLeft??0)-b.left),top=Math.max(0,(v?.offsetTop??0)-b.top,p.compact?104:44)
      const right=Math.min(b.width,(v?v.offsetLeft+v.width:window.innerWidth)-b.left),bottom=Math.min(b.height,(v?v.offsetTop+v.height:window.innerHeight)-b.top)
      const view={x:left,y:top,width:Math.max(0,right-left),height:Math.max(0,bottom-top)}
      const local=(id:string):Rect|undefined=>{const q=mm.screenRect(id);return q?{x:q.x-b.x,y:q.y-b.y,width:q.width,height:q.height}:undefined}
      const nodes=p.sources.flatMap(id=>{const rect=local(id);return rect?[{id,rect}]:[]})
      let edge:RelationGeometry|undefined
      if(p.edge){
        const a=local(p.edge.source),b=local(p.edge.target),k=mm.transform.k
        if(a&&b&&Number.isFinite(k)&&k>0){
          const world=(r:Rect)=>({x:r.x/k,y:r.y/k,width:r.width/k,height:r.height/k})
          const rectFor=(id:string)=>{const r=local(id);return r?world(r):undefined}
          const obstacles=mm.result?.layout.nodes.flatMap(n=>{const r=rectFor(n.node.id);return r?[r]:[]})??[]
          const g=relationGeometries(p.links,rectFor,obstacles).get(p.edge.id)
          const scale=(q:Point)=>({x:q.x*k,y:q.y*k})
          if(g)edge={...g,start:scale(g.start),end:scale(g.end),c1:scale(g.c1),c2:scale(g.c2),label:scale(g.label),points:g.points?.map(scale)}
        }
      }
      const next={view,nodes,edge};setSnapshot(old=>JSON.stringify(old)===JSON.stringify(next)?old:next)
      if(performance.now()<until)raf=requestAnimationFrame(refresh)
    }
    const schedule=()=>{if(!raf)raf=requestAnimationFrame(refresh)}
    const animate=()=>{until=performance.now()+600;schedule()}
    const offZoom=mm.on('zoom',schedule),offFold=mm.on('fold',animate)
    el.addEventListener('render',animate)
    const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):undefined;ro?.observe(el)
    window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule)
    animate()
    return()=>{cancelAnimationFrame(raf);offZoom();offFold();ro?.disconnect();el.removeEventListener('render',animate);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule)}
  },[p.elementRef,p.generation,p.map?.revision,sourceKey,edgeKey,p.compact,p.links])
  const release=(s:Drag)=>{drag.current=undefined;stopPan();setDragging(false);if(s.handle.hasPointerCapture(s.pointer))s.handle.releasePointerCapture(s.pointer)}
  const cancelDrag=()=>{if(drag.current)release(drag.current);setPreview(undefined)}
  const cancelNew=()=>{setNewNode(undefined);setError('');setLabel('');live.current.onForm(false);live.current.onFocusCanvas()}
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&(drag.current||newNode)){e.preventDefault();e.stopPropagation();cancelDrag();if(newNode)cancelNew()}}
    window.addEventListener('keydown',escape,true)
    return()=>window.removeEventListener('keydown',escape,true)
  },[newNode])
  useEffect(()=>()=>{if(drag.current)release(drag.current);live.current.onForm(false)},[])
  useEffect(()=>{if(drag.current&&drag.current.revision!==p.map?.revision)cancelDrag();if(newNode&&newNode.revision!==p.map?.revision)cancelNew()},[p.map?.revision])
  useEffect(()=>{if(newNode)text.current?.focus({preventScroll:true})},[newNode])
  const localPoint=(x:number,y:number)=>{const b=p.elementRef.current?.getBoundingClientRect();return {x:x-(b?.left??0),y:y-(b?.top??0)}}
  const updatePreview=(s:Drag,x:number,y:number)=>{
    const el=live.current.elementRef.current,mm=el?.mm
    const ids=s.gesture.kind==='connect'?s.gesture.sources:live.current.edge?[s.gesture.end==='source'?live.current.edge.target:live.current.edge.source]:[]
    const origins=ids.flatMap(id=>{const r=mm?.screenRect(id);return r?[localPoint(r.x+r.width/2,r.y+r.height/2)]:[]})
    setPreview({origins:origins.length?origins:s.origins,point:localPoint(x,y),drop:live.current.onDropTarget(x,y,s.gesture)})
  }
  const panTick=()=>{panFrame.current=0;const s=drag.current,q=panPoint.current;if(!s?.moved||!q)return;if(live.current.onPan?.(q.x,q.y)){updatePreview(s,q.x,q.y);panFrame.current=requestAnimationFrame(panTick)}}
  const move=(e:React.PointerEvent<HTMLButtonElement>)=>{
    const s=drag.current;if(!s||s.pointer!==e.pointerId)return
    e.preventDefault();e.stopPropagation()
    const pt=localPoint(e.clientX,e.clientY)
    if(gestureMoved(s.start,pt))s.moved=true
    if(s.moved){updatePreview(s,e.clientX,e.clientY);panPoint.current={x:e.clientX,y:e.clientY};if(!panFrame.current)panFrame.current=requestAnimationFrame(panTick)}
  }
  const finish=(e:React.PointerEvent<HTMLButtonElement>)=>{
    const s=drag.current;if(!s||s.pointer!==e.pointerId)return
    e.preventDefault();e.stopPropagation()
    const point=localPoint(e.clientX,e.clientY)
    const moved=s.moved||gestureMoved(s.start,point)
    const drop=live.current.onDropTarget(e.clientX,e.clientY,s.gesture)
    release(s);setPreview(undefined)
    if(!moved||s.revision!==live.current.map?.revision)return
    if(drop.kind==='node'){live.current.onConnect(s.gesture,s.revision,drop.id);live.current.onFocusCanvas()}
    else if(drop.kind==='empty'&&s.gesture.kind==='connect'){
      setNewNode({sources:s.gesture.sources,revision:s.revision,point});setLabel('');setError('');live.current.onForm(true)
    }
  }
  const handle=(key:string,point:Point,gesture:ConnectionGesture,origins:Point[],title:string,endpoint=false)=>{
    if(!dragging&&!validPoint(point,snapshot.view))return null
    return h('button',{key,type:'button',className:'dsh-mm-connect-port'+(endpoint?' dsh-mm-endpoint-port':''),
      style:{left:point.x,top:point.y},title,'aria-label':title,disabled:p.busy||!!p.warning||!!newNode,
      onClick:(e:React.MouseEvent)=>{e.stopPropagation();if(e.detail===0&&gesture.kind==='connect')p.onAdvanced('')},
      onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{
        if(e.button!==0||drag.current||p.map===undefined||!p.onBegin(gesture,p.map.revision))return
        e.preventDefault();e.stopPropagation()
        const button=e.currentTarget
        drag.current={pointer:e.pointerId,handle:button,key,port:point,title,endpoint,gesture,revision:p.map.revision,start:localPoint(e.clientX,e.clientY),origins,moved:false}
        try{button.setPointerCapture(e.pointerId);setDragging(true)}catch{cancelDrag()}
      },onPointerMove:move,onPointerUp:finish,
      onPointerCancel:(e:React.PointerEvent<HTMLButtonElement>)=>{if(drag.current?.pointer===e.pointerId)cancelDrag()},
      onLostPointerCapture:()=>{if(drag.current)cancelDrag()}},h('span',{'aria-hidden':true}))
  }
  const view=snapshot.view,primary=snapshot.nodes.find(n=>n.id===p.selected)??snapshot.nodes.at(-1)
  const active=primary&&p.map?.byId.get(primary.id)?.label&&intersects(primary.rect,view)
  const frozen=dragging?drag.current:undefined
  const sourcePorts=frozen?[handle(frozen.key,frozen.port,frozen.gesture,frozen.origins,frozen.title,frozen.endpoint)]:active&&!p.edge&&!newNode?connectionPorts(primary.rect,view,p.compact).map((point,i)=>handle('source-'+i,point,{kind:'connect',sources:[...p.sources]},
    snapshot.nodes.map(n=>n.id===primary.id?point:middle(n.rect)),p.sources.length>1?'Kéo để hội tụ '+p.sources.length+' node':'Kéo để nối node')):[]
  const edge=snapshot.edge,toolbar=edge&&p.edge?placeOverlay(view,{...edge.label,width:1,height:1},p.compact?310:320,p.compact?164:126,'toolbar'):undefined
  const newBox=newNode?placeOverlay(view,{...newNode.point,width:1,height:1},p.compact?340:300,110,'inline'):undefined
  const destination=preview?.drop.kind==='node'?preview.drop.rect:undefined
  const endpoint=preview?(destination?middle(destination):preview.point):undefined
  const submit=()=>{
    if(!newNode||composing.current||p.busy)return
    if(!label.trim()){setError('Nhập nội dung node.');return}
    if(p.onCreate(newNode.sources,newNode.revision,label.trim()))cancelNew()
    else setError('Không thể tạo node; kiểm tra thông báo hoặc hủy.')
  }
  return h('div',{className:'dsh-mm-connect-layer','aria-label':'Kết nối trực tiếp'},
    ...snapshot.nodes.filter(n=>n.id!==p.selected&&intersects(n.rect,view)).map(n=>h('div',{key:n.id,className:'dsh-mm-multi-highlight',style:{left:n.rect.x,top:n.rect.y,width:n.rect.width,height:n.rect.height},'aria-hidden':true})),
    ...sourcePorts,
    edge&&p.edge? h('svg',{className:'dsh-mm-connect-preview','aria-hidden':true},h('path',{d:curvePath(edge),stroke:'#2683eb',strokeWidth:3,fill:'none',opacity:.65})):null,
    !frozen&&edge&&p.edge&&!newNode?handle('edge-source',edge.start,{kind:'endpoint',id:p.edge.id,end:'source'},[edge.end],'Kéo đổi node nguồn',true):null,
    !frozen&&edge&&p.edge&&!newNode?handle('edge-target',edge.end,{kind:'endpoint',id:p.edge.id,end:'target'},[edge.start],'Kéo đổi node đích',true):null,
    preview&&endpoint?h('svg',{className:'dsh-mm-connect-preview','aria-hidden':true},
      ...preview.origins.map((a,i)=>{const right=Math.max(...preview.origins.map(p=>p.x));const trunk=right+(endpoint.x-right)/2;const d=preview.origins.length>1&&endpoint.x>right+24?'M '+a.x+' '+a.y+' H '+trunk+' V '+endpoint.y+' H '+endpoint.x:'M '+a.x+' '+a.y+' L '+endpoint.x+' '+endpoint.y;return h('path',{key:i,d,stroke:preview.drop.kind==='invalid'?'#dc2626':'#2683eb',strokeWidth:2,strokeDasharray:'6 4',fill:'none'})})):null,
    destination?h('div',{className:'dsh-mm-connect-target',style:{left:destination.x,top:destination.y,width:destination.width,height:destination.height}}):null,
    preview?h('div',{className:'dsh-mm-connect-hint',role:'status',style:box(placeOverlay(view,{x:preview.point.x+12,y:preview.point.y+12,width:0,height:0},210,48,'inline'))},preview.drop.kind==='node'?'Thả để nối node':preview.drop.kind==='empty'?'Thả để tạo node mới':'Không thể nối tại đây'):null,
    p.edge&&toolbar&&!preview&&!newNode?h(EdgeToolbar,{key:p.edge.id,edge:p.edge,compact:p.compact,rect:toolbar,disabled:p.busy||!!p.warning,onUpdate:a=>p.onUpdate(p.edge!.id,a),onDelete:()=>p.onDelete(p.edge!.id),onAdvanced:()=>p.onAdvanced(p.edge!.id),onCancel:p.onCancel}):null,
    newNode&&newBox?h('form',{className:'dsh-mm-connect-new',style:box(newBox),'aria-label':'Tạo node kết quả',onSubmit:(e:React.FormEvent)=>{e.preventDefault();submit()}},
      h('strong',null,newNode.sources.length>1?'Hội tụ '+newNode.sources.length+' node':'Tạo node kết quả'),
      h('input',{ref:text,value:label,placeholder:'Nhập nội dung node mới','aria-label':'Nội dung node mới',disabled:p.busy,onChange:(e:{target:{value:string}})=>setLabel(e.target.value),onCompositionStart:()=>{composing.current=true},onCompositionEnd:()=>{composing.current=false},onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(!e.nativeEvent.isComposing&&!composing.current)submit()}}}),
      h('div',{className:'dsh-mm-edge-actions'},h('button',{type:'button',onClick:cancelNew},'Hủy'),h('button',{type:'button',disabled:p.busy,onClick:submit,
        onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{if(e.pointerType==='touch'&&e.isPrimary){confirmTouch.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.preventDefault();e.stopPropagation()}},
        onPointerCancel:()=>{confirmTouch.current=undefined},
        onPointerUp:(e:React.PointerEvent<HTMLButtonElement>)=>{const start=confirmTouch.current;confirmTouch.current=undefined;if(!start||start.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>12)return;const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)return;e.preventDefault();e.stopPropagation();submit()}
      },'✓ Tạo')),
      error?h('small',{role:'alert'},error):null):null)
}
