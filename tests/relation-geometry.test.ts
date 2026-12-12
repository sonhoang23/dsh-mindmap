import { describe,expect,it,vi } from 'vitest'
import { parse } from '@markmap/parse'
import { approximateMeasurer,renderTree,toSVGString } from '@markmap/render'
import { relationGeometry,relationDash,curvePath,withRelations,visibleRelationBounds,fitBounds } from '../src/client/relation-geometry.ts'
import { relationDefaults } from '../src/client/relations.ts'
const edge={...relationDefaults,id:'e1',from:'a1',to:'a2',source:'one',target:'two'}
describe('relation geometry',()=>{
  it('anchors on rectangle boundaries and generates arrow directions',()=>{
    const a={x:0,y:0,width:80,height:20},b={x:200,y:80,width:80,height:20}
    const g=relationGeometry(a,b,{...edge,arrow:'both'})!
    expect(g.start).toEqual({x:80,y:10});expect(g.end).toEqual({x:200,y:90})
    expect(g.arrows).toHaveLength(2);expect(curvePath(g)).toMatch(/^M 80 10 C /)
    expect(relationDash(edge)).toEqual([7,5])
    expect(relationDash({...edge,style:'solid'})).toEqual([])
  })
  it('handles vertical layout and reciprocal edges',()=>{
    const a={x:0,y:0,width:60,height:20},b={x:0,y:150,width:60,height:20}
    const g=relationGeometry(a,b,edge)!,reverse=relationGeometry(b,a,edge)!
    expect(g.start.y).toBe(20);expect(g.end.y).toBe(150)
    expect(g.c1.x).not.toBe(reverse.c2.x)
    expect(relationGeometry(a,a,edge)).toBeUndefined()
  })
})

describe('relation exports',()=>{
  it('adds escaped labels, dash and arrow paths without changing the original render',()=>{
    const {root}=parse('# Root\n## A\n- Leaf\n## B\n## C')
    const [a,b,c]=root.children
    const original=renderTree(root,{measurer:approximateMeasurer})
    const first={...edge,source:a!.id,target:c!.id,label:'A < B & "C"',arrow:'both' as const}
    const second={...edge,id:'e2',source:b!.id,target:c!.id}
    const decorated=withRelations(original,[first,second],'dark')
    const svg=toSVGString(decorated,{colorScheme:'dark'})
    expect(svg).toContain('data-dsh-relation="e1"')
    expect(svg).toContain('data-dsh-relation="e2"')
    expect(svg).toContain('A &lt; B &amp; &quot;C&quot;')
    expect(svg).toContain('stroke-dasharray="7 5"')
    expect(toSVGString(original)).not.toContain('data-dsh-relation')
    expect(decorated.bounds.width).toBeGreaterThanOrEqual(original.bounds.width)
    expect(decorated.bounds.height).toBeGreaterThanOrEqual(original.bounds.height)
    const primitive=decorated.primitives.at(-1)
    if(primitive?.kind!=='custom')throw Error('Missing canvas relation primitive')
    const canvas={save:vi.fn(),restore:vi.fn(),setLineDash:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),bezierCurveTo:vi.fn(),stroke:vi.fn(),lineTo:vi.fn(),strokeText:vi.fn(),fillText:vi.fn()}
    primitive.canvas?.(canvas as unknown as CanvasRenderingContext2D)
    expect(canvas.setLineDash).toHaveBeenCalledWith([7,5])
    expect(canvas.bezierCurveTo).toHaveBeenCalledOnce()
    expect(canvas.restore).toHaveBeenCalledOnce()
    const folded=renderTree(root,{measurer:approximateMeasurer,folded:new Set([a!.id])})
    expect(withRelations(folded,[{...first,source:a!.children[0]!.id}],'light')).toBe(folded)
  })
})

describe('P18 clear-gap routing and complete Fit',()=>{
  it('routes vertically when wide labels overlap horizontally and controls do not overshoot a short gap',()=>{
    const a={x:0,y:0,width:200,height:20},b={x:120,y:50,width:200,height:20}
    const g=relationGeometry(a,b,edge)!
    expect(g.start.y).toBe(20);expect(g.end.y).toBe(50)
    const short=relationGeometry({x:0,y:0,width:80,height:20},{x:84,y:0,width:80,height:20},edge)!
    expect(short.c1.x).toBeLessThan(short.c2.x)
  })
  it('includes exactly the export bounds and excludes a folded relation endpoint',()=>{
    const {root}=parse('# Root\n## A\n- Leaf\n## B')
    const [a,b]=root.children
    const links=[{...edge,source:a!.children[0]!.id,target:b!.id,label:'Long Vietnamese nhãn '.repeat(5)}]
    const original=renderTree(root,{measurer:approximateMeasurer})
    expect(visibleRelationBounds(original,links)).toEqual(withRelations(original,links,'light').bounds)
    const folded=renderTree(root,{measurer:approximateMeasurer,folded:new Set([a!.id])})
    expect(visibleRelationBounds(folded,links)).toEqual(folded.bounds)
  })
  it('fits bounds with negative origins and long labels in desktop and narrow viewport',()=>{
    const bounds={x:-200,y:-400,width:1400,height:2000}
    for(const [w,h] of [[1200,800],[320,540]]){
      const f=fitBounds(bounds,w!,h!,12,2)!
      expect(bounds.x*f.k+f.x).toBeGreaterThanOrEqual(12-1e-8)
      expect(bounds.y*f.k+f.y).toBeGreaterThanOrEqual(12-1e-8)
      expect((bounds.x+bounds.width)*f.k+f.x).toBeLessThanOrEqual(w!-12+1e-8)
      expect((bounds.y+bounds.height)*f.k+f.y).toBeLessThanOrEqual(h!-12+1e-8)
    }
    expect(fitBounds(bounds,0,400)).toBeUndefined()
    expect(fitBounds({x:0,y:0,width:1,height:1},400,400,12,1)?.k).toBe(1)
  })
})
