import { describe,expect,it } from 'vitest'
import { parse } from '@markmap/parse'
import { graphRanks,connectedLayout,orderGraphColumns } from '../src/client/relation-layout.ts'
import { relationDefaults } from '../src/client/relations.ts'
import { readDocumentState,patchMarkdownState } from '../src/client/mindmap-state.ts'
const link=(id:string,source:string,target:string)=>({...relationDefaults,id,source,target,from:'a1',to:'a2'})
describe('experimental connected layout',()=>{
  it('ranks convergent nodes after sources and ignores a feedback cycle',()=>{
    const ids=['root','a','b','c']
    const structural=ids.slice(1).map(target=>({source:'root',target}))
    const ranks=graphRanks(ids,structural,[link('e1','a','c'),link('e2','b','c'),link('e3','c','a')])
    expect(ranks.get('root')).toBe(0)
    expect(ranks.get('a')).toBe(1);expect(ranks.get('b')).toBe(1);expect(ranks.get('c')).toBe(2)
  })
  it('repositions actual visible tree nodes without losing parent references or folds',()=>{
    const {root}=parse('# Root\n## A\n- Leaf\n## B\n## C')
    const [a,b,c]=root.children
    const sizes=new Map<string,{width:number;height:number}>()
    const visit=(n:typeof root)=>{sizes.set(n.id,{width:80,height:24});n.children.forEach(visit)}
    visit(root)
    const result=connectedLayout([link('e1',a!.id,c!.id),link('e2',b!.id,c!.id),link('e3',c!.id,a!.id)]).layout(root,{sizes,folded:new Set([a!.id])})
    expect(result.byId.has(a!.children[0]!.id)).toBe(false)
    expect(result.byId.get(c!.id)?.parent?.node.id).toBe(root.id)
    expect(result.byId.get(c!.id)!.rect.x).toBeGreaterThan(result.byId.get(a!.id)!.rect.x)
    expect(result.byId.get(a!.id)!.rect.y).not.toBe(result.byId.get(b!.id)!.rect.y)
    expect(result.bounds.width).toBeGreaterThan(0)
  })
  it('persists opt-in mode separately from portable Markmap layout',()=>{
    const source=patchMarkdownState('# Root',{markmap:{layout:'two-sided'},reading:{graphLayout:true}})
    expect(readDocumentState(source)).toMatchObject({markmap:{layout:'two-sided'},reading:{graphLayout:true}})
    expect(readDocumentState(patchMarkdownState(source,{reading:{graphLayout:null}})).reading.graphLayout).toBeUndefined()
  })
})

it('orders related columns deterministically and persists independent reading filters',()=>{
 const columns=[['a','b'],['d','c']]
 const order=orderGraphColumns(columns,[{source:'a',target:'c'},{source:'b',target:'d'}])
 expect(order).toEqual([['a','b'],['c','d']])
 expect(columns).toEqual([['a','b'],['d','c']])
 const source=patchMarkdownState('# Root',{reading:{hideRelations:true,hideStructural:true}})
 expect(readDocumentState(source).reading).toMatchObject({hideRelations:true,hideStructural:true})
 expect(readDocumentState(patchMarkdownState(source,{reading:{hideStructural:null}})).reading.hideStructural).toBeUndefined()
})
