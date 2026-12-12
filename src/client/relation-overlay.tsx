import { createElement as h, useEffect, useState } from 'react'
import type { ResolvedRelation } from './relations.ts'
import { relationGeometries,curvePath,arrowPath,relationDash } from './relation-geometry.ts'
import type { Rect,RelationGeometry } from './relation-geometry.ts'

import type { RenderResult } from '@markmap/render'

type Engine={result?:RenderResult;screenRect(id:string):Rect|undefined;transform:{x:number;y:number;k:number};element:HTMLElement|SVGElement;on(event:'zoom'|'fold',listener:()=>void):()=>void}
type ElementRef={current:(HTMLElement&{mm?:Engine})|null}
type Frame={x:number;y:number;k:number;edges:{edge:ResolvedRelation;geometry:RelationGeometry}[]}
export function RelationOverlay(p:{elementRef:ElementRef;generation:string;links:ResolvedRelation[];editing:boolean;onSelect(id:string):void}){
  const [frame,setFrame]=useState<Frame>({x:0,y:0,k:1,edges:[]})
  useEffect(()=>{
    const el=p.elementRef.current,mm=el?.mm
    if(!el||!mm||!p.links.length){setFrame({x:0,y:0,k:1,edges:[]});return}
    let raf=0,until=0
    const refresh=()=>{
      raf=0
      const t=mm.transform,base=el.getBoundingClientRect(),engine=mm.element.getBoundingClientRect()
      const x=t.x+engine.x-base.x,y=t.y+engine.y-base.y,k=t.k
      if(!Number.isFinite(k)||k<=0)return
      const cache=new Map<string,Rect|undefined>()
      const world=(id:string):Rect|undefined=>{
        if(cache.has(id))return cache.get(id)
        const rect=mm.screenRect(id)
        const value=rect?{x:(rect.x-base.x-x)/k,y:(rect.y-base.y-y)/k,width:rect.width/k,height:rect.height/k}:undefined
        cache.set(id,value);return value
      }
      const obstacles=mm.result?.layout.nodes.flatMap(n=>{const r=world(n.node.id);return r?[r]:[]})??[]
      const geometries=relationGeometries(p.links,world,obstacles)
      const edges=p.links.flatMap(edge=>{
        const geometry=geometries.get(edge.id)
        return geometry?[{edge,geometry}]:[]
      })
      setFrame({x,y,k,edges})
      if(performance.now()<until)raf=requestAnimationFrame(refresh)
    }
    const schedule=()=>{if(!raf)raf=requestAnimationFrame(refresh)}
    const animate=()=>{until=performance.now()+600;schedule()}
    const offZoom=mm.on('zoom',schedule),offFold=mm.on('fold',animate)
    el.addEventListener('render',animate)
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):undefined
    observer?.observe(el)
    animate()
    return()=>{cancelAnimationFrame(raf);offZoom();offFold();el.removeEventListener('render',animate);observer?.disconnect()}
  },[p.elementRef,p.generation,p.links])
  if(!p.links.length)return null
  return h('svg',{className:'dsh-mm-relation-overlay','aria-hidden':true},
    h('g',{transform:'translate('+frame.x+' '+frame.y+') scale('+frame.k+')'},
      ...frame.edges.map(({edge,geometry:g})=>h('g',{key:edge.id},
        h('path',{d:curvePath(g),fill:'none',stroke:edge.color,strokeWidth:1.8,strokeLinecap:'round',strokeDasharray:relationDash(edge).join(' ')}),
        ...g.arrows.map((a,i)=>h('path',{key:i,d:arrowPath(a),fill:'none',stroke:edge.color,strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round'})),
        edge.label?h('text',{x:g.label.x,y:g.label.y,textAnchor:'middle',fontSize:12,fontFamily:'sans-serif',fill:edge.color,stroke:'var(--dsw-alias-bg-base, #fff)',strokeWidth:3,paintOrder:'stroke'},edge.label):null,
        p.editing?h('path',{d:curvePath(g),fill:'none',stroke:'transparent',strokeWidth:Math.max(12,18/frame.k),style:{pointerEvents:'stroke',cursor:'pointer'},onClick:(e:React.MouseEvent)=>{e.stopPropagation();p.onSelect(edge.id)}}):null))))
}
