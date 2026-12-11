import { describe,expect,it } from 'vitest'
import { relationGeometry,relationDash,curvePath } from '../src/client/relation-geometry.ts'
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
