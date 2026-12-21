import { describe, expect, it } from 'vitest'
import { canAutosaveState, dispatchEditorExport, isReadingOnlyStatePatch, prepareEditorSave } from '../src/client/editor-persistence.ts'
import { readDocumentState } from '../src/client/mindmap-state.ts'
const saved='---\nmarkmap: {wrapWidth: 280}\n---\n# Root\n'
describe('editor content save coordination',()=>{
  it('executes the right export callback in non-writable Editing mode for pair and inline files',()=>{
    let pairs=0,markdowns=0
    dispatchEditorExport(true,{exportPair:()=>{pairs++},exportMarkdown:()=>{markdowns++}})
    dispatchEditorExport(false,{exportPair:()=>{pairs++},exportMarkdown:()=>{markdowns++}})
    expect(pairs).toBe(1)
    expect(markdowns).toBe(1)
  })
  it('identifies viewport/fold-only persistence so it does not redraw the map',()=>{
    expect(isReadingOnlyStatePatch({reading:{viewport:[1.5,40,60]}})).toBe(true)
    expect(isReadingOnlyStatePatch({reading:{collapsed:['root']}})).toBe(true)
    expect(isReadingOnlyStatePatch({markmap:{layout:'tree'},reading:{viewport:[1.5,40,60]}})).toBe(false)
    expect(isReadingOnlyStatePatch({markmap:{wrapWidth:400}})).toBe(false)
    expect(isReadingOnlyStatePatch({})).toBe(false)
  })
  it('pauses automatic state writes during an unconfirmed edit and dirty draft; even forced state save cannot overwrite content',()=>{
    const base={editing:false,dirty:false,autoPersist:true,writable:true,writing:false,blocked:false,pending:true}
    expect(canAutosaveState(base)).toBe(true)
    for(const state of [{editing:true},{dirty:true},{writing:true},{writable:false},{blocked:true},{pending:false}]){
      expect(canAutosaveState({...base,...state})).toBe(false)
      expect(canAutosaveState({...base,...state},true)).toBe(false)
    }
    expect(canAutosaveState({...base,autoPersist:false})).toBe(false)
    expect(canAutosaveState({...base,autoPersist:false},true)).toBe(true)
  })
  it('combines content and pending fold remap in a single explicit save, preserving authored YAML',()=>{
    const draft=saved.replace('280','180').replace('# Root','# Root\n- child')
    const prepared=prepareEditorSave(saved,draft,{markmap:{wrapWidth:400,layout:'tree'},reading:{collapsed:[]}},true)
    expect(prepared.source.endsWith('# Root\n- child\n')).toBe(true)
    expect(readDocumentState(prepared.source)).toMatchObject({markmap:{wrapWidth:180,layout:'tree'},reading:{collapsed:[]}})
    expect(prepared.remaining).toEqual({})
  })
  it('respects autosave off; keeps raw draft when malformed YAML prevents a state merge',()=>{
    const draft=saved+'- child\n'
    const state={reading:{viewport:[2,100,120]}}
    expect(prepareEditorSave(saved,draft,state,false).source).toBe(draft)
    const broken='---\nmarkmap: [\n---\n# Keep\n'
    const result=prepareEditorSave(saved,broken,state,true)
    expect(result.source).toBe(broken)
    expect(result.warning).toBeDefined()
    expect(result.remaining.reading).toEqual(state.reading)
  })
})
