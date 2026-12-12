import {describe,expect,it} from 'vitest'
import {PairStore,migratePair,recoverEmptySidecar,restoreSidecarBackup} from '../src/client/sidecar-store.ts'
import type {PairIO,VersionedText} from '../src/client/sidecar-store.ts'
import {editCleanMarkdown,parseSidecar,selectSidecar,sourceFingerprint,companionCandidates,preparePairCopy} from '../src/client/sidecar.ts'
import {buildNodeSourceMap} from '../src/client/node-source-map.ts'
import {changeRelation,readRelations,relationDefaults} from '../src/client/relations.ts'

const body='# Root\n## A\n## B\n'
function memory(initial=body){
  let md:VersionedText={content:initial,mtimeMs:1},side:VersionedText|undefined,clock=1
  let failMD=false,failCleanup=false
  const calls:string[]=[]
  const io:PairIO={
    readMarkdown:async()=>({...md}),
    readSidecar:async()=>side?{...side}:undefined,
    createSidecar:async()=>{if(side)throw Error('exists');calls.push('create');side={content:'',mtimeMs:++clock};return {...side}},
    writeMarkdown:async(content,expected)=>{calls.push('md');if(failMD||expected!==md.mtimeMs)throw Error('md conflict');md={content,mtimeMs:++clock};return md.mtimeMs},
    writeSidecar:async(content,expected)=>{calls.push('json');if(expected!==side?.mtimeMs||(failCleanup&&!parseSidecar(content).pending))throw Error('json conflict');side={content,mtimeMs:++clock};return side.mtimeMs}
  }
  return {io,calls,md:()=>({...md}),side:()=>side?{...side}:undefined,failMD:()=>{failMD=true},failCleanup:()=>{failCleanup=true},
    touchMD:()=>{md={...md,mtimeMs:++clock}},touchSide:()=>{if(side)side={...side,mtimeMs:++clock}},externalMD:()=>{md={content:body+'## external\n',mtimeMs:++clock}},externalSide:()=>{side={content:'{}',mtimeMs:++clock}}}
}
describe('sidecar transactions',()=>{
  it('creates JSON lazily and never rewrites Markdown for reading/appearance saves',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md())
    expect(m.side()).toBeUndefined()
    await store.persist({markmap:{layout:'two-sided'}},1)
    expect(m.calls).toEqual(['create','json'])
    expect(m.md()).toEqual({content:body,mtimeMs:1})
    expect(parseSidecar(m.side()!.content).current.appearance).toMatchObject({layout:'two-sided'})
    const opened=new PairStore(m.io,m.md(),m.side())
    expect(opened.content).toContain('two-sided')
  })
  it('saves UUID relations without changing the Markdown and reloads them',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md())
    const map=buildNodeSourceMap(store.content,0)
    const next=changeRelation(map,{kind:'upsert',from:map.nodes[1]!.ref.id,to:map.nodes[2]!.ref.id,appearance:relationDefaults})
    await store.save(next,1)
    expect(m.calls).not.toContain('md')
    const reopened=new PairStore(m.io,m.md(),m.side())
    expect(readRelations(reopened.content,buildNodeSourceMap(reopened.content,0)).links).toHaveLength(1)
    expect(m.md().content).toBe(body)
  })
  it('rejects concurrent external changes to either file before any write',async()=>{
    for(const external of ['externalMD','externalSide'] as const){
      const m=memory(),store=new PairStore(m.io,m.md())
      m[external]()
      await expect(store.persist({markmap:{layout:'tree'}},1)).rejects.toThrow('thay đổi')
      expect(m.calls).toEqual([])
    }
  })
  it('keeps old record after Markdown write failure',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md())
    m.failMD()
    await expect(store.save(editCleanMarkdown(store.content,body+'## C\n'),1)).rejects.toThrow('md conflict')
    expect(m.md().content).toBe(body)
    const journal=parseSidecar(m.side()!.content)
    expect(journal.pending).toBeDefined()
    expect(selectSidecar(journal,body).record.fingerprint).toBe(sourceFingerprint(body))
    expect(new PairStore(m.io,m.md(),m.side()).content).not.toContain('## C')
  })
  it('recovers new record after final cleanup fails',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md()),next=body+'## C\n'
    m.failCleanup()
    await store.save(editCleanMarkdown(store.content,next),1)
    expect(m.md().content).toBe(next)
    const journal=parseSidecar(m.side()!.content)
    expect(journal.pending).toBeDefined()
    expect(new PairStore(m.io,m.md(),m.side()).content).toContain('## C')
  })
  it('migrates inline metadata only explicitly and preserves recovery record',async()=>{
    const old='---\nmarkmap:\n  layout: tree\n---\n'+body,m=memory(old)
    await migratePair(m.io,m.md(),old)
    expect(m.md().content).toBe(body)
    expect(parseSidecar(m.side()!.content).current.appearance).toEqual({layout:'tree'})
    expect(m.calls).toEqual(['create','json','md','json'])
  })
})

describe('sidecar timestamp regression',()=>{
  it('refreshes both tokens on identical content, and saves repeated drags without rewriting MD',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md())
    m.touchMD()
    const first=await store.persist({reading:{viewport:[1,2,3]}},1)
    m.touchSide();m.touchMD()
    const next=await store.persist({reading:{viewport:[1,30,40]}},first.mtimeMs)
    expect(parseSidecar(m.side()!.content).current.reading.viewport).toEqual([1,30,40])
    expect(next.mtimeMs).toBe(m.md().mtimeMs)
    expect(m.calls).not.toContain('md')
    expect(m.md().content).toBe(body)
  })
})

it('reopens convergence with clean Markdown and stable UUIDs',async()=>{
  const {connectNodes}=await import('../src/client/direct-relations.ts')
  const m=memory('# Root\n## A\n## B\n## C\n'),store=new PairStore(m.io,m.md())
  const map=buildNodeSourceMap(store.content,0)
  const frame=connectNodes(map,{sources:map.nodes.slice(1).map(n=>n.ref.id),label:'Result'},[])
  const edges=readRelations(frame.source,buildNodeSourceMap(frame.source,0)).links
  await store.save(frame.source,1)
  expect(m.md().content).toContain('## Result')
  expect(m.md().content).not.toMatch(/dshRelations|markmap:|\{#/)
  expect(store.matchesDisk(m.md(),m.side())).toBe(true)
  const reopened=new PairStore(m.io,m.md(),m.side())
  expect(readRelations(reopened.content,buildNodeSourceMap(reopened.content,0)).links).toEqual(edges)
})

describe('P16 explicit interrupted-create repair',()=>{
  it('repairs only an empty companion and leaves Markdown byte-for-byte intact',async()=>{
    const m=memory(),side=await m.io.createSidecar()
    await recoverEmptySidecar(m.io,m.md(),side)
    expect(m.md().content).toBe(body)
    expect(parseSidecar(m.side()!.content).current.fingerprint).toBe(sourceFingerprint(body))
    expect(m.calls).toEqual(['create','json'])
  })
  it('refuses external Markdown or companion changes without a write',async()=>{
    for(const change of ['externalMD','externalSide'] as const){
      const m=memory(),md=m.md(),side=await m.io.createSidecar()
      m[change]()
      await expect(recoverEmptySidecar(m.io,md,side)).rejects.toThrow()
      expect(m.calls).toEqual(['create'])
    }
  })
  it('refuses legacy inline Markdown and nonempty JSON',async()=>{
    const legacy=memory('---\nmarkmap: true\n---\n'+body)
    const empty=await legacy.io.createSidecar()
    await expect(recoverEmptySidecar(legacy.io,legacy.md(),empty)).rejects.toThrow()
    const m=memory(),store=new PairStore(m.io,m.md())
    await store.persist({markmap:{layout:'tree'}},1)
    await expect(recoverEmptySidecar(m.io,m.md(),m.side()!)).rejects.toThrow()
    expect(m.calls).toEqual(['create','json'])
  })
})

it('does not acknowledge config-only save when Markdown changes during JSON write',async()=>{
  const m=memory(),store=new PairStore(m.io,m.md())
  const write=m.io.writeSidecar
  m.io.writeSidecar=async(content,expected)=>{
    const stamp=await write(content,expected)
    m.externalMD()
    return stamp
  }
  await expect(store.persist({markmap:{layout:'tree'}},1)).rejects.toThrow('thay đổi')
  expect(m.md().content).toContain('external')
  expect(m.calls).not.toContain('md')
  expect(selectSidecar(parseSidecar(m.side()!.content),m.md().content).changed).toBe(true)
})

describe('P16 backup restoration',()=>{
  async function backup(){
    const m=memory(),store=new PairStore(m.io,m.md()),map=buildNodeSourceMap(store.content,0)
    await store.save(changeRelation(map,{kind:'upsert',from:map.nodes[1]!.ref.id,to:map.nodes[2]!.ref.id,appearance:relationDefaults}),1)
    return m.side()!.content
  }
  it('restores missing or interrupted empty companion, preserving UUIDs and Markdown',async()=>{
    const json=await backup()
    for(const empty of [false,true]){
      const m=memory(),side=empty?await m.io.createSidecar():undefined
      await restoreSidecarBackup(m.io,m.md(),json,side)
      expect(parseSidecar(m.side()!.content)).toEqual(parseSidecar(json))
      expect(m.md().content).toBe(body)
      expect(m.calls).toEqual(['create','json'])
    }
  })
  it('refuses stale backup, malformed backup, existing JSON and changed MD before any write',async()=>{
    const json=await backup()
    for(const mode of ['stale','malformed','existing','changed'] as const){
      const m=memory(mode==='stale'?body+'## Different\n':body),md=m.md()
      if(mode==='existing')m.externalSide()
      if(mode==='changed')m.externalMD()
      await expect(restoreSidecarBackup(m.io,md,mode==='malformed'?'{}':json,m.side())).rejects.toThrow()
      expect(m.calls).toEqual([])
    }
  })
  it('rejects another writer creating the missing companion during confirmation',async()=>{
    const json=await backup(),m=memory()
    m.externalSide()
    await expect(restoreSidecarBackup(m.io,m.md(),json)).rejects.toThrow('thay đổi')
    expect(m.calls).toEqual([])
  })
  it('keeps ambiguous companion names as candidates and preserves compound suffix case',()=>{
    expect(companionCandidates('dir/A.mindmap.json')).toEqual(['dir/A.mindmap.md'])
    expect(companionCandidates('dir/A.MINDMAP.json')).toEqual(['dir/A.MINDMAP.md'])
    expect(companionCandidates('dir/A.md.mindmap.json')).toEqual(['dir/A.md.mindmap.md','dir/A.md'])
    expect(companionCandidates('dir/A.mindmap.markdown.mindmap.json')).toEqual(['dir/A.mindmap.markdown.mindmap.md','dir/A.mindmap.markdown'])
    expect(companionCandidates('dir/A.json')).toEqual([])
  })
})

describe('P16 pair journal verification and cross-folder copy',()=>{
  it('does not write Markdown when another writer replaces staged JSON',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md()),write=m.io.writeSidecar
    m.io.writeSidecar=async(content,expected)=>{const stamp=await write(content,expected);m.externalSide();return stamp}
    await expect(store.save(editCleanMarkdown(store.content,body+'## New\n'),1)).rejects.toThrow('thay đổi')
    expect(m.md().content).toBe(body);expect(m.calls).not.toContain('md')
    expect(m.side()!.content).toBe('{}')
  })
  it('does not acknowledge a changed JSON during Markdown write; retains old UI baseline',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md()),write=m.io.writeMarkdown
    m.io.writeMarkdown=async(content,expected)=>{const stamp=await write(content,expected);m.externalSide();return stamp}
    const old=store.content
    await expect(store.save(editCleanMarkdown(old,body+'## New\n'),1)).rejects.toThrow('thay đổi')
    expect(store.content).toBe(old);expect(store.mtimeMs).toBe(1)
    expect(m.md().content).toContain('## New');expect(m.side()!.content).toBe('{}')
  })
  it('does not report a cleanup conflict as successful storage',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md()),write=m.io.writeSidecar
    m.io.writeSidecar=async(content,expected)=>{
      if(!parseSidecar(content).pending){m.externalSide();throw Error('cleanup conflict')}
      return write(content,expected)
    }
    await expect(store.save(editCleanMarkdown(store.content,body+'## New\n'),1)).rejects.toThrow('thay đổi')
    expect(m.side()!.content).toBe('{}');expect(store.mtimeMs).toBe(1)
  })
  it('copies matching JSON without changing the source text or UUIDs; refuses stale source',async()=>{
    const m=memory(),store=new PairStore(m.io,m.md()),map=buildNodeSourceMap(store.content,0)
    await store.save(changeRelation(map,{kind:'upsert',from:map.nodes[1]!.ref.id,to:map.nodes[2]!.ref.id,appearance:relationDefaults}),1)
    const pair=preparePairCopy(m.md().content,m.side()!.content)
    expect(pair.markdown).toBe(body);expect(pair.record).toEqual(parseSidecar(m.side()!.content).current)
    expect(()=>preparePairCopy(body+'## Changed\n',m.side()!.content)).toThrow('không khớp')
    const raw='---\ntitle: Example\n---\n# Root\n'
    expect(preparePairCopy(raw).markdown).toBe(raw)
  })
})

it('P20 Windows: saves a convergent result and another edit when host restores CRLF on MD and JSON',async()=>{
  const {connectNodes}=await import('../src/client/direct-relations.ts')
  const {restoredWriteText}=await import('../src/client/versioned-save.ts')
  const m=memory('# Root\r\n## A\r\n## B\r\n## C\r\n')
  const write=m.io.writeMarkdown
  m.io.writeMarkdown=async(content,expected)=>write(restoredWriteText(m.md().content,content),expected)
  const writeJSON=m.io.writeSidecar
  m.io.writeSidecar=async(content,expected)=>writeJSON(content.replace(/\r\n/g,'\n').replace(/\n/g,'\r\n'),expected)
  // A pre-existing CRLF companion is typical of a Windows checkout.
  const first=new PairStore(m.io,m.md())
  // Create the initial companion using ordinary IO, then simulate a CRLF checkout.
  m.io.writeSidecar=writeJSON
  await first.persist({markmap:{layout:'tree'}},1)
  const initialSide=m.side()!
  await writeJSON(initialSide.content.replace(/\n/g,'\r\n'),initialSide.mtimeMs)
  m.io.writeSidecar=async(content,expected)=>writeJSON(restoredWriteText(m.side()!.content,content),expected)
  const store=new PairStore(m.io,m.md(),m.side()),map=buildNodeSourceMap(store.content,0)
  const frame=connectNodes(map,{sources:map.nodes.slice(1).map(n=>n.ref.id),label:'Result'},[])
  // Mixed LF draft is accepted only if the host restores the exact expected content.
  const draft=frame.source.replace(/\r\n/g,'\n')
  const stamp=await store.save(draft,1)
  expect(m.md().content).toContain('## Result\r\n')
  expect(store.matchesDisk(m.md(),m.side())).toBe(true)
  expect(parseSidecar(m.side()!.content).pending).toBeUndefined()
  await store.persist({reading:{viewport:[1,2,3]}},stamp)
  const reopened=new PairStore(m.io,m.md(),m.side())
  expect(readRelations(reopened.content,buildNodeSourceMap(reopened.content,0)).links).toHaveLength(3)
})
