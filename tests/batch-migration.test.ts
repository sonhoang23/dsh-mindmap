import {describe,it,expect} from 'vitest'
import {planBatchMigration,executeBatchMigration,migrationBackup,migrationSkipSummary,isLegacyMigrationCandidate,matchingMindmapCompanion} from '../src/client/batch-migration.ts'
import {parseSidecar,sourceFingerprint} from '../src/client/sidecar.ts'
import type {PairIO,VersionedText} from '../src/client/sidecar-store.ts'
import type {PairEntry} from '../src/client/pair-scan.ts'
const old='---\nmarkmap:\n  layout: tree\n---\n# Root\n## A\n'
function fixture(initial:Record<string,string>){
 const disk=new Map<string,VersionedText>(Object.entries(initial).map(([path,content])=>[path,{content,mtimeMs:1}]))
 let clock=1;const writes:string[]=[]
 const read=(path:string)=>{const f=disk.get(path);if(!f)throw Error('missing');return {...f}}
 const io=(path:string):PairIO=>{
  const side=path.endsWith('.mindmap.md')?path.slice(0,-3)+'.json':path+'.mindmap.json'
  const write=async(p:string,content:string,expected:number)=>{if(read(p).mtimeMs!==expected)throw Error('conflict');disk.set(p,{content,mtimeMs:++clock});writes.push(p);return clock}
  return {readMarkdown:async()=>read(path),readSidecar:async()=>disk.has(side)?read(side):undefined,createSidecar:async()=>{if(disk.has(side))throw Error('exists');disk.set(side,{content:'',mtimeMs:++clock});writes.push(side);return read(side)},writeMarkdown:(c,e)=>write(path,c,e),writeSidecar:(c,e)=>write(side,c,e)}
 }
 const list=async(path:string)=>{
  const entries=new Map<string,PairEntry>(),prefix=path+'/'
  for(const p of disk.keys())if(p.startsWith(prefix)){const tail=p.slice(prefix.length),name=tail.split('/')[0]!;entries.set(name,{name,path:prefix+name,isDir:tail.includes('/'),isSymlink:false,broken:false})}
  return {path,entries:[...entries.values()],truncated:false}
 }
 return {disk,io,list,writes}
}
describe('P21 batch migration',()=>{
  it('makes omitted skip details explicit without bloating the confirmation',()=>{
   const skipped=Array.from({length:7},(_,i)=>({path:'/ws/'+i+'.md',reason:'already paired'}))
   expect(migrationSkipSummary([])).toEqual([])
   expect(migrationSkipSummary(skipped.slice(0,5))).toHaveLength(5)
   expect(migrationSkipSummary(skipped)).toEqual([
    ...skipped.slice(0,5).map(x=>x.path+': '+x.reason),
    '2 mục bỏ qua khác chưa hiển thị; hãy quét thư mục con để xem chi tiết.',
   ])
  })
 it('only scans legacy maps; backs up exact decoded originals; converts in place and leaves ordinary Markdown alone',async()=>{
  const m=fixture({'/ws/a.md':old,'/ws/sub/b.mindmap.md':old,'/ws/ordinary.md':'---\nrelations: generic\n---\n# Ordinary\n','/ws/clean.mindmap.md':'# Clean\n'})
  const plan=await planBatchMigration('/ws',m.list,m.io)
  expect(plan.ready.map(x=>x.path)).toEqual(['/ws/a.md','/ws/sub/b.mindmap.md'])
  expect(m.writes).toEqual([])
  expect(JSON.parse(migrationBackup(plan)).files[0].content).toBe(old)
  const result=await executeBatchMigration(plan,m.io)
  expect(result.converted).toHaveLength(2);expect(result.failed).toBeUndefined()
  expect(m.disk.get('/ws/a.md')!.content).toBe('# Root\n## A\n')
  const json=m.disk.get('/ws/a.md.mindmap.json')!.content
  expect(parseSidecar(json).current.appearance).toEqual({layout:'tree'})
  expect(matchingMindmapCompanion(m.disk.get('/ws/a.md')!.content,json)).toBe(true)
  expect(matchingMindmapCompanion('# Changed',json)).toBe(false)
  expect(m.disk.get('/ws/ordinary.md')!.content).toContain('relations: generic')
  expect((await planBatchMigration('/ws',m.list,m.io)).ready).toEqual([])
 })
 it('skips existing companions, collisions, active editors and malformed relations',async()=>{
  const m=fixture({'/ws/a.md':old,'/ws/a.md.mindmap.json':'','/ws/b.md':old,'/ws/b.md.mindmap.md':old,'/ws/c.md':old,'/ws/bad.mindmap.md':'---\nmarkmap: true\nrelations: invalid\n---\n# Bad\n'})
  const plan=await planBatchMigration('/ws',m.list,m.io,p=>p==='/ws/c.md')
  expect(plan.ready).toEqual([]);expect(plan.skipped.length).toBeGreaterThanOrEqual(4);expect(m.writes).toEqual([])
  expect(isLegacyMigrationCandidate('/ws/ordinary.md','---\nrelations: generic\n---\n# Ordinary')).toBe(false)
 })
 it('stops after an external change or newly created companion, never overwrites remaining files',async()=>{
  for(const change of ['md','json','open']){
   const m=fixture({'/ws/a.md':old,'/ws/b.md':old,'/ws/c.md':old}),plan=await planBatchMigration('/ws',m.list,m.io)
   if(change==='md')m.disk.set('/ws/b.md',{content:old+'## External',mtimeMs:2})
   if(change==='json')m.disk.set('/ws/b.md.mindmap.json',{content:'{}',mtimeMs:2})
   const result=await executeBatchMigration(plan,m.io,p=>change==='open'&&p==='/ws/b.md')
   expect(result.converted).toEqual(['/ws/a.md']);expect(result.failed?.path).toBe('/ws/b.md')
   expect(result.remaining).toEqual(['/ws/c.md']);expect(m.disk.get('/ws/c.md')!.content).toBe(old)
   expect(m.writes.every(p=>p.startsWith('/ws/a.md'))).toBe(true)
  }
 })
 it('does not use incomplete or linked listings and bounds candidate work',async()=>{
  const m=fixture({'/ws/a.md':old,'/ws/b.md':old,'/ws/sub/c.md':old})
  const plan=await planBatchMigration('/ws',async p=>({...await m.list(p),truncated:true}),m.io)
  expect(plan.ready).toEqual([]);expect(plan.incomplete).toBe(true)
  const limited=await planBatchMigration('/ws',m.list,m.io,()=>false,{directories:10,files:20,markdown:10,ready:1,chars:10000})
  expect(limited.ready).toHaveLength(1);expect(limited.incomplete).toBe(true)
  expect(m.writes).toEqual([])
 })
})
