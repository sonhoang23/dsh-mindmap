import {describe,it,expect} from 'vitest'
import {parse} from '@markmap/parse'
import {treeLayout,renderTree,approximateMeasurer,toSVGString} from '@markmap/render'
import {hybridLayout} from '../src/client/relation-layout.ts'
import {relationGeometries,curvePath,withRelations,visibleRelationBounds} from '../src/client/relation-geometry.ts'
import {relationDefaults} from '../src/client/relations.ts'
const edge=(id:string,source:string,target:string)=>({...relationDefaults,style:'solid' as const,id,source,target,from:source,to:target})
describe('P20 hybrid convergence',()=>{
  it('puts the result to the right, centered between sources, without relocating the ordinary siblings or changing parents',()=>{
    const {root}=parse('# Root\n## A\n## B\n## Result\n- Next\n## Unrelated')
    const [a,b,c,d]=root.children
    const sizes=new Map<string,{width:number;height:number}>()
    const visit=(n:typeof root)=>{sizes.set(n.id,{width:100,height:24});n.children.forEach(visit)}
    visit(root)
    const options={sizes,folded:new Set<string>()}
    const original=treeLayout.layout(root,options),moved=new Set<string>()
    const links=[edge('e1',a!.id,c!.id),edge('e2',b!.id,c!.id)]
    const actual=hybridLayout(links,moved).layout(root,options)
    const rect=(id:string)=>actual.byId.get(id)!.rect
    expect(rect(c!.id).x).toBeGreaterThanOrEqual(rect(a!.id).x+rect(a!.id).width+80)
    expect(rect(c!.id).y+12).toBe((rect(a!.id).y+rect(b!.id).y)/2+12)
    expect(rect(d!.id)).toEqual(original.byId.get(d!.id)!.rect)
    expect(actual.byId.get(c!.id)?.parent?.node.id).toBe(root.id)
    expect(rect(c!.children[0]!.id).x).toBeGreaterThan(rect(c!.id).x)
    expect(moved).toEqual(new Set([c!.id]))
  })
  it('bundles compatible edges with a single arrow and keeps the endpoint selectable',()=>{
    const rects=new Map([['a',{x:0,y:0,width:80,height:20}],['b',{x:0,y:80,width:80,height:20}],['c',{x:200,y:40,width:80,height:20}]])
    const links=[edge('e1','a','c'),edge('e2','b','c')]
    const out=relationGeometries(links,id=>rects.get(id),[...rects.values()])
    expect(curvePath(out.get('e1')!)).toBe('M 80 10 L 140 10 L 140 50 L 200 50')
    expect(out.get('e2')!.end).toEqual({x:200,y:50})
    expect([...out.values()].flatMap(g=>g.arrows)).toHaveLength(1)
    const blocked=relationGeometries(links,id=>rects.get(id),[{x:125,y:20,width:30,height:30}])
    expect(blocked.get('e1')?.points).toBeUndefined()
    expect(relationGeometries([{...links[0]!,label:'specific'},links[1]!],id=>rects.get(id)).get('e2')?.points).toBeUndefined()
  })
  it('shares route geometry between Fit and SVG, and excludes hidden endpoints',()=>{
    const {root}=parse('# Root\n## A\n## B\n## C')
    const [a,b,c]=root.children,links=[edge('e1',a!.id,c!.id),edge('e2',b!.id,c!.id)]
    const original=renderTree(root,{measurer:approximateMeasurer,layout:hybridLayout(links)})
    const svg=withRelations(original,links,'dark')
    expect(visibleRelationBounds(original,links)).toEqual(svg.bounds)
    expect(toSVGString(svg,{colorScheme:'dark'})).toContain('data-dsh-relation="e1"')
    expect(relationGeometries(links,id=>id===a!.id?undefined:original.layout.byId.get(id)?.rect).size).toBe(1)
  })
})
