import {createElement as h,useEffect,useRef,useState} from 'react'
import type {NodeSourceMap} from './node-source-map.ts'
import type {Point,Rect} from './relation-geometry.ts'
import {marqueeRect,marqueeSelection,gestureMoved} from './direct-relations.ts'
type Engine={screenRect(id:string):Rect|undefined;layoutPoint(x:number,y:number):[number,number];hitAt(x:number,y:number):unknown}
type Props={elementRef:{current:(HTMLElement&{mm?:Engine})|null};map?:NodeSourceMap;generation:string;active:boolean;busy:boolean;compact:boolean;onSelect(ids:string[],additive:boolean):void;onExit():void;canStart():boolean}
type Session={id:number;start:Point;revision:number;additive:boolean}
export function MarqueeLayer(p:Props){
  const live=useRef(p);live.current=p
  const layer=useRef<HTMLDivElement|null>(null),session=useRef<Session|undefined>()
  const [rect,setRect]=useState<Rect|undefined>()
  useEffect(()=>{
    const el=p.elementRef.current,host=el?.parentElement
    if(!el||!host)return
    let suppressClick=false,timer:number|undefined
    const cancel=()=>{
      const s=session.current;session.current=undefined;setRect(undefined)
      if(s&&host.hasPointerCapture(s.id))host.releasePointerCapture(s.id)
    }
    const local=(x:number,y:number)=>{const b=el.getBoundingClientRect(),v=window.visualViewport
      const left=Math.max(b.left,v?.offsetLeft??0),top=Math.max(b.top+(live.current.compact?104:44),v?.offsetTop??0)
      const right=Math.min(b.right,v?v.offsetLeft+v.width:window.innerWidth),bottom=Math.min(b.bottom,v?v.offsetTop+v.height:window.innerHeight)
      return {x:Math.max(left,Math.min(right,x))-b.left,y:Math.max(top,Math.min(bottom,y))-b.top}}
    const down=(e:PointerEvent)=>{
      const current=live.current,mm=el.mm
      if(e.button!==0||!e.isPrimary||session.current||!mm||!current.map||current.busy||!current.canStart())return
      const explicit=current.active&&e.target===layer.current
      const shift=e.shiftKey&&e.composedPath().includes(el)&&!mm.hitAt(...mm.layoutPoint(e.clientX,e.clientY))
      if(!explicit&&!shift)return
      const point=local(e.clientX,e.clientY)
      if(point.y<(current.compact?104:44))return
      e.preventDefault();e.stopPropagation()
      session.current={id:e.pointerId,start:point,revision:current.map.revision,additive:!explicit}
      try{host.setPointerCapture(e.pointerId);setRect(marqueeRect(point,point))}catch{cancel()}
    }
    const move=(e:PointerEvent)=>{
      const s=session.current;if(!s||s.id!==e.pointerId)return
      e.preventDefault();e.stopPropagation();setRect(marqueeRect(s.start,local(e.clientX,e.clientY)))
    }
    const up=(e:PointerEvent)=>{
      const s=session.current;if(!s||s.id!==e.pointerId)return
      e.preventDefault();e.stopPropagation()
      const current=live.current,mm=el.mm,b=el.getBoundingClientRect(),end=local(e.clientX,e.clientY)
      suppressClick=true;window.clearTimeout(timer);timer=window.setTimeout(()=>{suppressClick=false},250)
      cancel()
      if(!mm||!current.map||s.revision!==current.map.revision)return
      if(gestureMoved(s.start,end)){
        const nodes=current.map.nodes.flatMap(n=>{const q=n.label?mm.screenRect(n.ref.id):undefined;return q?[{id:n.ref.id,rect:{x:q.x-b.x,y:q.y-b.y,width:q.width,height:q.height}}]:[]})
        current.onSelect(marqueeSelection(nodes,marqueeRect(s.start,end)),s.additive)
      }
      if(current.active)current.onExit()
    }
    const click=(e:MouseEvent)=>{if(suppressClick){e.preventDefault();e.stopPropagation();suppressClick=false}}
    const lost=(e:PointerEvent)=>{if(session.current?.id===e.pointerId)cancel()}
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&(session.current||live.current.active)){e.preventDefault();e.stopPropagation();cancel();live.current.onExit()}}
    host.addEventListener('pointerdown',down,true);host.addEventListener('pointermove',move,true);host.addEventListener('pointerup',up,true);host.addEventListener('pointercancel',lost,true);host.addEventListener('lostpointercapture',lost,true);host.addEventListener('click',click,true);window.addEventListener('keydown',key,true)
    return()=>{window.clearTimeout(timer);cancel();host.removeEventListener('pointerdown',down,true);host.removeEventListener('pointermove',move,true);host.removeEventListener('pointerup',up,true);host.removeEventListener('pointercancel',lost,true);host.removeEventListener('lostpointercapture',lost,true);host.removeEventListener('click',click,true);window.removeEventListener('keydown',key,true)}
  },[p.elementRef,p.generation])
  return h('div',{ref:layer,className:'dsh-mm-marquee-layer'+(p.active?' active':''),'aria-label':p.active?'Kéo vùng chọn node':undefined},
    p.active&&!rect?h('div',{className:'dsh-mm-marquee-tip'},'Kéo vùng chọn · Esc để hủy'):null,
    rect?h('div',{className:'dsh-mm-marquee-rect',style:{left:rect.x,top:rect.y,width:rect.width,height:rect.height},'aria-hidden':true}):null)
}
