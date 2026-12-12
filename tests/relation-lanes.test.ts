import {it,expect} from 'vitest'
import {relationLanes,relationGeometry} from '../src/client/relation-geometry.ts'
import {relationDefaults} from '../src/client/relations.ts'
it('fans out convergent endpoints deterministically without leaving the node boundary',()=>{
 const links=['a','b','c'].map((source,i)=>({...relationDefaults,id:'e'+i,source,target:'d',from:source,to:'d'}))
 const lanes=relationLanes(links)
 const a={x:0,y:0,width:80,height:40},b={x:200,y:0,width:80,height:40}
 const endpoints=links.map(e=>relationGeometry(a,b,e,lanes.get(e.id))!.end)
 expect(endpoints.map(p=>p.x)).toEqual([200,200,200])
 expect(new Set(endpoints.map(p=>p.y)).size).toBe(3)
 expect(endpoints.every(p=>p.y>=0&&p.y<=40)).toBe(true)
 expect(relationLanes([...links].reverse())).toEqual(lanes)
})
