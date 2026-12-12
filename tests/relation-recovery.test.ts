import {describe,it,expect} from 'vitest'
import {buildNodeSourceMap} from '../src/client/node-source-map.ts'
import {connectNodes} from '../src/client/direct-relations.ts'
import {readRelations,recoveryCandidates,recoverRelations} from '../src/client/relations.ts'
import {hydrateSidecar,editCleanMarkdown,splitMindmap} from '../src/client/sidecar.ts'
describe('explicit UUID recovery',()=>{
 it('preserves every edge and UUID after confirmed rebinding without writing IDs into MD',()=>{
  const body='# Root\n## A\n## B\n## C\n',m=buildNodeSourceMap(hydrateSidecar(body),0)
  const frame=connectNodes(m,{sources:[m.nodes[1]!.ref.id],target:m.nodes[2]!.ref.id},[])
  const original=readRelations(frame.source,buildNodeSourceMap(frame.source,0)).links[0]!
  const edited=editCleanMarkdown(frame.source,body.replace('## A','## Renamed'))
  const next=buildNodeSourceMap(edited,1),stale=readRelations(edited,next)
  expect(stale.warning).toBeTruthy()
  const candidates=recoveryCandidates(next,stale.graph!)
  expect(candidates[original.from]).toBeUndefined()
  expect(()=>recoverRelations(next,candidates)).toThrow()
  const fixed=recoverRelations(next,{...candidates,[original.from]:next.nodes[1]!.ref.id})
  expect(readRelations(fixed,buildNodeSourceMap(fixed,2)).links[0]).toMatchObject({id:original.id,from:original.from,to:original.to})
  expect(splitMindmap(fixed).markdown).toBe(body.replace('## A','## Renamed'))
 })
})
