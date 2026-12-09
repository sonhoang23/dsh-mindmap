import {describe,expect,it} from 'vitest'
import {directionalNode,dropPosition,inlineEditorRect,intersects,placeOverlay} from '../src/client/editor-geometry.ts'
describe('direct editor overlay geometry',()=>{
  const view={x:0,y:50,width:320,height:240},anchor={x:100,y:120,width:90,height:28}
  it('anchors rename at the node; clamps creation and toolbar to viewport',()=>{
    expect(placeOverlay(view,anchor,160,36,'inline')).toMatchObject({x:100,y:120})
    expect(placeOverlay(view,anchor,160,36,'new').y).toBe(160)
    expect(placeOverlay(view,anchor,160,36,'sibling')).toMatchObject({x:100,y:160})
    const placed=placeOverlay(view,{x:290,y:53,width:40,height:30},240,40,'toolbar')
    expect(placed.x+placed.width).toBeLessThanOrEqual(314)
    expect(placed.y).toBe(91)
  })
  it('keeps input in reduced visual viewport when keyboard opens',()=>{
    const tiny={x:0,y:100,width:240,height:110}
    const rect=placeOverlay(tiny,{x:700,y:800,width:50,height:20},300,200,'notes')
    expect(rect.x).toBeGreaterThanOrEqual(6);expect(rect.y).toBeGreaterThanOrEqual(106)
    expect(rect.x+rect.width).toBeLessThanOrEqual(234);expect(rect.y+rect.height).toBeLessThanOrEqual(204)
    expect(intersects(anchor,tiny)).toBe(true)
  })
  it('chooses visually aligned nodes and classifies drop zones',()=>{
    const candidates=[{id:'a',rect:{x:160,y:120,width:60,height:28}},{id:'b',rect:{x:130,y:240,width:60,height:28}},{id:'c',rect:{x:0,y:120,width:60,height:28}}]
    expect(directionalNode(anchor,candidates,'right')).toBe('a')
    expect(directionalNode(anchor,candidates,'down')).toBe('b')
    expect(directionalNode(anchor,candidates,'left')).toBe('c')
    expect(dropPosition(anchor,122)).toBe('before')
    expect(dropPosition(anchor,134)).toBe('child')
    expect(dropPosition(anchor,146)).toBe('after')
  })
})


describe('readable inline editor sizing',()=>{
  const viewport={x:0,y:50,width:1000,height:650}
  it('uses readable screen-pixel minimums for tiny zoomed nodes and new labels',()=>{
    const geometry={viewport,anchor:{x:120,y:140,width:22,height:10}}
    for(const mode of ['rename','addChild','addSibling'] as const){
      const rect=inlineEditorRect(geometry,mode,'Node',false)
      expect(rect.width).toBeGreaterThanOrEqual(360)
      expect(rect.height).toBeGreaterThanOrEqual(140)
    }
    expect(inlineEditorRect(geometry,'updateNotes','',false).width).toBe(480)
  })
  it('grows for wrapped long text without changing Markdown or growing unbounded',()=>{
    const geometry={viewport,anchor:{x:850,y:600,width:80,height:30}}
    const small=inlineEditorRect(geometry,'rename','short',false)
    const long=inlineEditorRect(geometry,'rename','Nội dung cần chỉnh sửa 中文 🌱 '.repeat(40),false)
    expect(long.height).toBeGreaterThan(small.height)
    expect(long.height).toBeLessThanOrEqual(236)
    expect(long.x+long.width).toBeLessThanOrEqual(994)
    expect(long.y+long.height).toBeLessThanOrEqual(694)
  })
  it('uses nearly full mobile width and respects keyboard-reduced viewport',()=>{
    const geometry={viewport:{x:0,y:80,width:320,height:170},anchor:{x:280,y:205,width:25,height:18}}
    const rect=inlineEditorRect(geometry,'rename','Long text '.repeat(30),true,true)
    expect(rect.width).toBe(308)
    expect(rect.height).toBeLessThanOrEqual(158)
    expect(rect.x).toBeGreaterThanOrEqual(6)
    expect(rect.y).toBeGreaterThanOrEqual(86)
    expect(rect.y+rect.height).toBeLessThanOrEqual(244)
  })
})
