import {describe,expect,it} from 'vitest'
import {LegacyStore,writeVerified} from '../src/client/versioned-save.ts'
import {readDocumentState} from '../src/client/mindmap-state.ts'
const original='---\nmarkmap: true\n---\n# Root\n## A\n'
function memory(){
  let current={content:original,mtimeMs:1},calls:number[]=[]
  let race:'touch'|'edit'|undefined
  const io={read:async()=>({...current}),write:async(content:string,expected:number)=>{
    calls.push(expected)
    if(race){current={content:race==='edit'?current.content+'## External\n':current.content,mtimeMs:current.mtimeMs+1};race=undefined}
    if(expected!==current.mtimeMs)throw Object.assign(Error('conflict'),{code:'fs-conflict'})
    current={content,mtimeMs:current.mtimeMs+1};return current.mtimeMs
  }}
  return {io,read:()=>({...current}),calls,touch:()=>{current.mtimeMs++},edit:()=>{current={content:current.content+'## External\n',mtimeMs:current.mtimeMs+1}},race:(kind:'touch'|'edit')=>{race=kind}}
}
describe('versioned legacy persistence',()=>{
  it('allows timestamp-only changes before the very first viewport save and successive drags',async()=>{
    const m=memory(),store=new LegacyStore(m.io,m.read(),async()=>{})
    m.touch()
    const first=await store.persist({reading:{viewport:[1,2,3]}},1)
    m.touch()
    const second=await store.persist({reading:{viewport:[1,20,30]}},first.mtimeMs)
    expect(readDocumentState(second.content).reading.viewport).toEqual([1,20,30])
    expect(m.calls).toEqual([2,4])
  })
  it('shares the baseline between explicit save and autosave',async()=>{
    const m=memory(),store=new LegacyStore(m.io,m.read(),async()=>{})
    const stamp=await store.save(original+'## B\n',1)
    await store.persist({reading:{viewport:[2,3,4]}},stamp)
    expect(m.read().content).toContain('## B')
    expect(readDocumentState(m.read().content).reading.viewport).toEqual([2,3,4])
  })
  it('blocks a real external content edit even when only saving viewport',async()=>{
    const m=memory(),store=new LegacyStore(m.io,m.read(),async()=>{})
    m.edit()
    await expect(store.persist({reading:{viewport:[1,2,3]}},1)).rejects.toThrow('nội dung thay đổi')
    expect(m.calls).toEqual([])
    expect(m.read().content).toContain('## External')
  })
  it('retries one CAS race on identical content, never on a real edit',async()=>{
    const m=memory(),base=m.read()
    m.race('touch')
    await writeVerified(m.io,base,original+'## New\n','Markdown')
    expect(m.calls).toEqual([1,2])
    const n=memory();n.race('edit')
    await expect(writeVerified(n.io,n.read(),original+'## New\n','Markdown')).rejects.toThrow('nội dung thay đổi')
    expect(n.calls).toEqual([1])
    expect(n.read().content).toContain('## External')
  })
})

describe('host EOL write acknowledgement',()=>{
  it('accepts exact CRLF restoration after a successful write and keeps the actual disk baseline',async()=>{
    let disk={content:'# Root\r\n## A\r\n',mtimeMs:1}
    const io={read:async()=>({...disk}),write:async(content:string,expected:number)=>{
      expect(expected).toBe(disk.mtimeMs)
      disk={content:content.replace(/\r\n/g,'\n').replace(/\n/g,'\r\n'),mtimeMs:expected+1};return disk.mtimeMs
    }}
    const next=await writeVerified(io,{...disk},'# Root\n## B\n','Markdown')
    expect(next).toEqual(disk)
    expect(next.content).toBe('# Root\r\n## B\r\n')
    await writeVerified(io,next,'# Root\n## C\n','Markdown')
    expect(disk.content).toContain('## C\r\n')
  })
  it('rejects a real post-write edit or unacknowledged EOL change',async()=>{
    for(const foreign of ['# Root\r\n## Foreign\r\n','# Root\r\n## B\r\n']){
      let disk={content:'# Root\r\n## A\r\n',mtimeMs:1}
      const io={read:async()=>({...disk}),write:async()=>{disk={content:foreign,mtimeMs:3};return 2}}
      await expect(writeVerified(io,{...disk},'# Root\n## B\n','Markdown')).rejects.toThrow('thay đổi')
    }
  })
})
