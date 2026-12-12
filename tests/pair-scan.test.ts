import {describe,expect,it} from 'vitest'
import {scanPairNames} from '../src/client/pair-scan.ts'
import type {PairEntry,PairListing} from '../src/client/pair-scan.ts'
const row=(name:string,isDir=false,isSymlink=false,parent='/ws'):PairEntry=>({name,path:parent+'/'+name,isDir,isSymlink,broken:false})
const level=(path:string,entries:PairEntry[],truncated=false):PairListing=>({path,entries,truncated})
describe('P16 bounded pair name scan',()=>{
 it('finds orphan, lazy/missing companion and ambiguous legacy naming without reading content',async()=>{
   const result=await scanPairNames('/ws',async()=>level('/ws',[row('ok.mindmap.md'),row('ok.mindmap.json'),row('lost.mindmap.json'),row('lazy.mindmap.md'),row('plain.md'),row('plain.md.mindmap.md'),row('plain.md.mindmap.json')]))
   expect(result.incomplete).toBe(false)
   expect(result.issues.map(i=>[i.kind,i.path])).toEqual([['orphan','/ws/lost.mindmap.json'],['missing','/ws/lazy.mindmap.md'],['ambiguous','/ws/plain.md.mindmap.json']])
 })
 it('traverses only real descendants and never infers absence from a partial listing',async()=>{
   const calls:string[]=[]
   const result=await scanPairNames('/ws',async path=>{calls.push(path);return path==='/ws'?level(path,[row('child',true),row('link',true,true),row('unknown.mindmap.json'),{...row('bad',true),path:'/outside'}]):level(path,[row('unseen.mindmap.md',false,false,path)],true)})
   expect(calls).toEqual(['/ws','/ws/child'])
   expect(result.issues).toEqual([])
   expect(result.incomplete).toBe(true)
   expect(result.skippedLinks).toBe(1)
 })
 it('reports errors and caps recursive work',async()=>{
   const result=await scanPairNames('/ws',async path=>{if(path!=='/ws')throw Error('denied');return level(path,[row('a',true),row('b',true),row('c',true)])},{directories:2,files:10})
   expect(result.directories).toBe(2);expect(result.incomplete).toBe(true);expect(result.errors).toHaveLength(1)
 })
 it('flags uncertain case on case-sensitive paths and handles Windows path case',async()=>{
   const p=await scanPairNames('/ws',async()=>level('/ws',[row('A.mindmap.md'),row('a.mindmap.json')]))
   expect(p.issues.every(x=>x.kind==='ambiguous')).toBe(true)
   const w=await scanPairNames('C:\\Work',async()=>level('c:\\work',[{...row('A.mindmap.md'),path:'C:\\Work\\A.mindmap.md'},{...row('a.mindmap.json'),path:'C:\\Work\\a.mindmap.json'}]))
   expect(w.issues).toEqual([]);expect(w.incomplete).toBe(false)
 })
})
