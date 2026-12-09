/** All overlay geometry is in CSS pixels, relative to the canvas host.
 * Never read or mutate private Markmap SVG or shadow DOM. */
export interface Rect { x:number; y:number; width:number; height:number }
export interface EditorGeometry { anchor?:Rect; viewport:Rect }
export type Direction = 'left'|'right'|'up'|'down'
export type DropPosition = 'before'|'child'|'after'
export interface DropPreview { rect?:Rect; position?:DropPosition; valid:boolean; message:string; point:{x:number;y:number} }
const clamp=(v:number,lo:number,hi:number)=>Math.min(Math.max(v,lo),Math.max(lo,hi))
export function intersects(a:Rect,b:Rect) {
  return a.x+a.width>b.x && a.x<b.x+b.width && a.y+a.height>b.y && a.y<b.y+b.height
}
export function placeOverlay(view:Rect,anchor:Rect|undefined,width:number,height:number,kind:'toolbar'|'inline'|'new'|'sibling'|'notes'|'menu'):Rect {
  const margin=6
  width=Math.max(0,Math.min(width,view.width-2*margin))
  height=Math.max(0,Math.min(height,view.height-2*margin))
  const left=view.x+margin,top=view.y+margin,right=view.x+view.width-margin,bottom=view.y+view.height-margin
  let x=left,y=top
  if(anchor&&intersects(anchor,view)){
    x=anchor.x;y=anchor.y
    if(kind==='toolbar'||kind==='menu'||kind==='notes'){
      x=anchor.x+(anchor.width-width)/2
      y=anchor.y-height-8
      if(y<top)y=anchor.y+anchor.height+8
    }else if(kind==='sibling'){
      x=anchor.x;y=anchor.y+anchor.height+12
      if(y+height>bottom)y=anchor.y-height-12
    }else if(kind==='new'){
      x=anchor.x+anchor.width+20;y=anchor.y
      if(x+width>right){x=anchor.x;y=anchor.y+anchor.height+12}
    }
  }else if(kind==='inline'||kind==='new'||kind==='sibling'||kind==='notes'){x=left+(view.width-width)/2;y=top+Math.max(0,(view.height-height)/3)}
  return {x:clamp(x,left,right-width),y:clamp(y,top,bottom-height),width,height}
}
export function directionalNode(origin:Rect,candidates:readonly {id:string;rect:Rect}[],dir:Direction):string|undefined {
  const x=origin.x+origin.width/2,y=origin.y+origin.height/2
  let best:string|undefined,score=Infinity
  for(const {id,rect} of candidates){
    const dx=rect.x+rect.width/2-x,dy=rect.y+rect.height/2-y
    const primary=dir==='left'?-dx:dir==='right'?dx:dir==='up'?-dy:dy
    const cross=dir==='left'||dir==='right'?Math.abs(dy):Math.abs(dx)
    if(primary<=1)continue
    const cost=primary+cross*2+cross*cross/Math.max(primary,1)
    if(cost<score){score=cost;best=id}
  }
  return best
}
export function dropPosition(rect:Rect,y:number):DropPosition {
  const ratio=(y-rect.y)/Math.max(1,rect.height)
  return ratio<0.25?'before':ratio>0.75?'after':'child'
}


export type InlineEditMode = 'rename'|'addChild'|'addSibling'|'updateNotes'
/** Readable editing dimensions in screen pixels, independent of map zoom.
 * Soft-wrap estimates size the field, but the textarea itself owns scrolling.
 * The viewport cap always wins over minimum preferred dimensions. */
export function inlineEditorRect(geometry:EditorGeometry,mode:InlineEditMode,value:string,compact:boolean,hasError=false):Rect {
  const {viewport:view,anchor}=geometry
  const notes=mode==='updateNotes'
  const preferred=compact?Math.max(340,view.width-12):Math.max(notes?480:360,Math.min(600,anchor?.width??0))
  const width=Math.max(0,Math.min(preferred,view.width-12))
  // Conservative estimate for mixed CJK / Latin / Markdown. No text truncation.
  const capacity=Math.max(8,Math.floor((width-40)/9))
  const wrapped=value.split(/\r?\n/).reduce((n,line)=>n+Math.max(1,Math.ceil(Array.from(line).length/capacity)),0)
  const rows=Math.max(notes?5:3,Math.min(notes?10:7,wrapped+1))
  const height=rows*24+(compact?78:68)+(hasError?36:0)
  return placeOverlay(view,anchor,width,height,mode==='rename'?'inline':notes?'notes':mode==='addSibling'?'sibling':'new')
}
