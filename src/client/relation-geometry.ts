import type { ResolvedRelation } from './relations.ts'
import type { RenderResult } from '@markmap/render'

export type Point={x:number;y:number}
export type Rect=Point&{width:number;height:number}
export type RelationGeometry={start:Point;c1:Point;c2:Point;end:Point;label:Point;arrows:Point[][];bounds:Rect;points?:Point[]}
const center=(r:Rect):Point=>({x:r.x+r.width/2,y:r.y+r.height/2})
const point=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
const valid=(r:Rect)=>[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>0&&r.height>0
const boundsOf=(p:Point[]):Rect=>{
  const xs=p.map(v=>v.x),ys=p.map(v=>v.y),x=Math.min(...xs),y=Math.min(...ys)
  return {x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}
}
function arrow(tip:Point,from:Point):Point[]{
  const dx=tip.x-from.x,dy=tip.y-from.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d
  return [{x:tip.x-9*ux-4*uy,y:tip.y-9*uy+4*ux},tip,{x:tip.x-9*ux+4*uy,y:tip.y-9*uy-4*ux}]
}
export type RelationLane={source:number;target:number}
/** Deterministic endpoint fan-out, shared by live overlay, tools and export. */
export function relationLanes(links:readonly ResolvedRelation[]):Map<string,RelationLane>{
  const out=new Map(links.map(e=>[e.id,{source:0,target:0}]))
  for(const end of ['source','target'] as const){
    const groups=new Map<string,ResolvedRelation[]>(),other=end==='source'?'target':'source'
    for(const e of links){const g=groups.get(e[end])??[];g.push(e);groups.set(e[end],g)}
    for(const g of groups.values()){
      if(g.length<2)continue
      g.sort((a,b)=>a[other].localeCompare(b[other])||a.id.localeCompare(b.id))
      g.forEach((e,i)=>{out.get(e.id)![end]=.7*(i/(g.length-1)-.5)})
    }
  }
  return out
}
export function relationGeometry(a:Rect,b:Rect,e:ResolvedRelation,lane:RelationLane={source:0,target:0}):RelationGeometry|undefined{
  if(!valid(a)||!valid(b))return
  const ac=center(a),bc=center(b),dx=bc.x-ac.x,dy=bc.y-ac.y
  if(Math.abs(dx)+Math.abs(dy)<1)return
  const horizontalGap=Math.abs(dx)-(a.width+b.width)/2,verticalGap=Math.abs(dy)-(a.height+b.height)/2
  // Prefer a clear gap over the center-to-center direction when wide labels
  // overlap on one axis. This does not promise global obstacle avoidance.
  const horizontal=horizontalGap>0&&verticalGap<=0?true:verticalGap>0&&horizontalGap<=0?false:Math.abs(dx)>=Math.abs(dy)
  const sign=horizontal?Math.sign(dx):Math.sign(dy)
  const start=horizontal?{x:ac.x+sign*a.width/2,y:ac.y+a.height*lane.source}:{x:ac.x+a.width*lane.source,y:ac.y+sign*a.height/2}
  const end=horizontal?{x:bc.x-sign*b.width/2,y:bc.y+b.height*lane.target}:{x:bc.x+b.width*lane.target,y:bc.y-sign*b.height/2}
  const gap=sign*(horizontal?end.x-start.x:end.y-start.y)
  const bend=gap>0?Math.min(160,gap*.45):Math.max(4,Math.min(80,Math.abs(gap)*.25))
  // Reciprocal edges bend to opposite sides. Parallel incoming edges converge
  // at the same target without adding a second structural parent.
  const offset=Math.min(16,Math.max(3,bend*.5))*sign
  const c1=horizontal?{x:start.x+sign*bend,y:start.y+offset}:{x:start.x-offset,y:start.y+sign*bend}
  const c2=horizontal?{x:end.x-sign*bend,y:end.y+offset}:{x:end.x-offset,y:end.y-sign*bend}
  const mid=point(point(point(start,c1,.5),point(c1,c2,.5),.5),point(point(c1,c2,.5),point(c2,end,.5),.5),.5)
  const label={x:mid.x,y:mid.y-6}
  const arrows:Point[][]=[]
  if(e.arrow!=='none')arrows.push(arrow(end,c2))
  if(e.arrow==='both')arrows.push(arrow(start,c1))
  const points=[start,c1,c2,end,...arrows.flat()]
  if(e.label)points.push({x:label.x-e.label.length*6-3,y:label.y-15},{x:label.x+e.label.length*6+3,y:label.y+4})
  const box=boundsOf(points)
  return {start,c1,c2,end,label,arrows,bounds:{x:box.x-2,y:box.y-2,width:box.width+4,height:box.height+4}}
}
const fmt=(n:number)=>String(Math.round(n*100)/100)
const xy=(p:Point)=>fmt(p.x)+' '+fmt(p.y)
export const curvePath=(g:RelationGeometry)=>g.points?'M '+g.points.map(xy).join(' L '):'M '+xy(g.start)+' C '+xy(g.c1)+' '+xy(g.c2)+' '+xy(g.end)
export const arrowPath=(points:Point[])=>'M '+points.map(xy).join(' L ')
export const relationDash=(e:ResolvedRelation):number[]=>e.style==='dashed'?[7,5]:e.style==='dotted'?[2,4]:[]
/** Shared orthogonal trunk for compatible incoming arrows in a clear
 * horizontal corridor. Labels and differing styles retain independent edges.
 * If a node obstructs the route, retain the existing individual geometry. */
export function relationGeometries(links:readonly ResolvedRelation[],rectFor:(id:string)=>Rect|undefined,obstacles:readonly Rect[]=[]):Map<string,RelationGeometry>{
  const out=new Map<string,RelationGeometry>(),lanes=relationLanes(links)
  const groups=new Map<string,ResolvedRelation[]>()
  for(const e of links){
    const a=rectFor(e.source),b=rectFor(e.target)
    if(!a||!b)continue
    const g=relationGeometry(a,b,e,lanes.get(e.id));if(g)out.set(e.id,g)
    if(e.arrow==='one'&&!e.label){const key=JSON.stringify([e.target,e.color,e.style]),group=groups.get(key)??[];group.push(e);groups.set(key,group)}
  }
  const crosses=(a:Point,b:Point,r:Rect)=>{
    // Boundary touches at a source or target are allowed.
    const pad=0.5
    return a.x===b.x?a.x>r.x+pad&&a.x<r.x+r.width-pad&&Math.max(a.y,b.y)>r.y+pad&&Math.min(a.y,b.y)<r.y+r.height-pad:
      a.y===b.y&&a.y>r.y+pad&&a.y<r.y+r.height-pad&&Math.max(a.x,b.x)>r.x+pad&&Math.min(a.x,b.x)<r.x+r.width-pad
  }
  for(const group of groups.values()){
    if(group.length<2)continue
    const target=rectFor(group[0]!.target)!
    const sources=group.map(e=>rectFor(e.source)!)
    if(!valid(target)||sources.some(r=>!valid(r)))continue
    const right=Math.max(...sources.map(r=>r.x+r.width))
    const gap=target.x-right
    if(gap<24)continue
    const end={x:target.x,y:target.y+target.height/2}
    const trunk=right+gap/2
    const paths=sources.map(r=>[{x:r.x+r.width,y:r.y+r.height/2},{x:trunk,y:r.y+r.height/2},{x:trunk,y:end.y},end])
    if(paths.some(points=>points.slice(1).some((b,i)=>obstacles.some(r=>crosses(points[i]!,b,r)))))continue
    group.forEach((e,i)=>{
      const points=paths[i]!,start=points[0]!,c1=points[1]!,c2=points[2]!
      const arrows=i===0?[arrow(end,c2)]:[]
      const b=boundsOf([...points,...arrows.flat()])
      out.set(e.id,{start,c1,c2,end,points,arrows,label:{x:(start.x+c1.x)/2,y:start.y-6},bounds:{x:b.x-2,y:b.y-2,width:b.width+4,height:b.height+4}})
    })
  }
  return out
}
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c))
function merge(a:Rect,b:Rect):Rect{
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y)
  return {x,y,width:Math.max(a.x+a.width,b.x+b.width)-x,height:Math.max(a.y+a.height,b.y+b.height)-y}
}
/** Same visible endpoint geometry as SVG/PNG exports, without allocating
 * render primitives. Folded/missing endpoints never enlarge Fit. */
export function visibleRelationBounds(result:RenderResult,links:readonly ResolvedRelation[]):Rect{
  let bounds=result.bounds
  for(const g of relationGeometries(links,id=>result.layout.byId.get(id)?.rect,result.layout.nodes.map(n=>n.rect)).values())bounds=merge(bounds,g.bounds)
  return bounds
}
/** Public renderer transform target, in world coordinates. Do not impose a
 * minimum zoom here: that could clip large diagrams. Host may enforce limits. */
export function fitBounds(bounds:Rect,width:number,height:number,padding=24,maxScale=1):{k:number;x:number;y:number}|undefined{
  if(!valid(bounds)||![width,height,padding,maxScale].every(Number.isFinite)||padding<0||maxScale<=0||
    width<=2*padding||height<=2*padding)return
  const k=Math.min(maxScale,(width-2*padding)/bounds.width,(height-2*padding)/bounds.height)
  if(!Number.isFinite(k)||k<=0)return
  return {k,x:width/2-(bounds.x+bounds.width/2)*k,y:height/2-(bounds.y+bounds.height/2)*k}
}
export function withRelations(result:RenderResult,links:readonly ResolvedRelation[],scheme:'light'|'dark'):RenderResult{
  if(!links.length)return result
  const extra:RenderResult['primitives']=[]
  let bounds=result.bounds
  const background=scheme==='dark'?'#16181c':'#ffffff'
  const geometries=relationGeometries(links,id=>result.layout.byId.get(id)?.rect,result.layout.nodes.map(n=>n.rect))
  for(const e of links){
    const g=geometries.get(e.id)
    if(!g)continue
    bounds=merge(bounds,g.bounds)
    const dash=relationDash(e)
    extra.push({kind:'custom',
      svg:()=>'<g data-dsh-relation="'+escape(e.id)+'"><path d="'+curvePath(g)+'" fill="none" stroke="'+e.color+'" stroke-width="1.8" stroke-linecap="round"'+(dash.length?' stroke-dasharray="'+dash.join(' ')+'"':'')+'/>'+g.arrows.map(p=>'<path d="'+arrowPath(p)+'" fill="none" stroke="'+e.color+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>').join('')+(e.label?'<text x="'+fmt(g.label.x)+'" y="'+fmt(g.label.y)+'" font-family="sans-serif" font-size="12" text-anchor="middle" fill="'+e.color+'" stroke="'+background+'" stroke-width="3" paint-order="stroke">'+escape(e.label)+'</text>':'')+'</g>',
      canvas:ctx=>{
        ctx.save();ctx.strokeStyle=e.color;ctx.lineWidth=1.8;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash(dash)
        ctx.beginPath();ctx.moveTo(g.start.x,g.start.y);if(g.points){for(const p of g.points.slice(1))ctx.lineTo(p.x,p.y)}else ctx.bezierCurveTo(g.c1.x,g.c1.y,g.c2.x,g.c2.y,g.end.x,g.end.y);ctx.stroke();ctx.setLineDash([])
        for(const p of g.arrows){ctx.beginPath();ctx.moveTo(p[0]!.x,p[0]!.y);for(const v of p.slice(1))ctx.lineTo(v.x,v.y);ctx.stroke()}
        if(e.label){ctx.font='12px sans-serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.lineWidth=3;ctx.strokeStyle=background;ctx.strokeText(e.label,g.label.x,g.label.y);ctx.fillStyle=e.color;ctx.fillText(e.label,g.label.x,g.label.y)}
        ctx.restore()
      }
    })
  }
  return extra.length?{...result,bounds,primitives:[...result.primitives,...extra]}:result
}
