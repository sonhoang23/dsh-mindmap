import { describe, expect, it } from 'vitest'
import { buildNodeSourceMap } from '../src/client/node-source-map.ts'
import { advancedNodeCommand, captureBranch } from '../src/client/advanced-node-editor.ts'
import type { AdvancedAction, BranchClipboard } from '../src/client/advanced-node-editor.ts'
const fixture='# Root\n\n## A\n- first\n  - leaf\n- second\n\n## B\n- last\n'
const pick=(source:string,label:string,revision=0,occurrence=0)=>{
  const map=buildNodeSourceMap(source,revision)
  const node=map.nodes.filter(n=>n.rawLabel===label)[occurrence]
  if(!node)throw Error('Missing node '+label)
  return {map,node}
}
function command(source:string,label:string,action:AdvancedAction,clip?:BranchClipboard,rev=0,occurrence=0){
  const {map,node}=pick(source,label,rev,occurrence)
  return advancedNodeCommand(map,source,rev,node.ref,action,clip)
}
function success(result:ReturnType<typeof command>){if(!result.ok)throw Error(result.code+': '+result.message);return result}
describe('advanced Markdown tree commands',()=>{
  it('moves sibling lists and headings including descendants',()=>{
    expect(success(command(fixture,'first','moveDown')).markdown).toBe(fixture.replace('- first\n  - leaf\n- second','- second\n- first\n  - leaf'))
    const heading=success(command(fixture,'B','moveUp'))
    expect(heading.markdown).toBe('# Root\n\n## B\n- last\n\n## A\n- first\n  - leaf\n- second\n')
    expect(heading.map.byId.get(heading.selection.id)?.rawLabel).toBe('B')
  })
  it('duplicates a whole subtree, keeping original ID correspondence and selecting clone',()=>{
    const result=success(command(fixture,'first','duplicate'))
    expect(result.markdown).toBe(fixture.replace('- first\n  - leaf','- first\n  - leaf\n- first\n  - leaf'))
    expect(result.map.nodes.filter(n=>n.rawLabel==='leaf')).toHaveLength(2)
    expect(result.map.byId.get(result.selection.id)?.path.at(-1)).toBe(1)
  })
  it('demotes and promotes list branches; descendants stay attached',()=>{
    const demoted=success(command(fixture,'second','demote'))
    expect(demoted.markdown).toBe(fixture.replace('  - leaf\n- second','  - leaf\n  - second'))
    const promoted=success(command(demoted.markdown,'second','promote'))
    expect(promoted.markdown).toBe(fixture)
    expect(success(command(fixture,'leaf','promote')).map.nodes.find(n=>n.rawLabel==='leaf')?.path).toEqual([0,1])
  })
  it('demotes and promotes ATX headings with nested descendants',()=>{
    const source='# Root\n\n## A\n- one\n\n## B\n### C\n- leaf\n'
    const demoted=success(command(source,'B','demote'))
    expect(demoted.markdown).toBe(source.replace('## B\n### C','### B\n#### C'))
    const restored=success(command(demoted.markdown,'B','promote'))
    expect(restored.markdown).toBe(source)
  })
  it('copies a branch into another heading, and permits copy after unrelated revisions',()=>{
    const {map,node}=pick(fixture,'first')
    const clip=captureBranch(map,node.ref,'copy')!
    const result=success(command(fixture,'B','pasteChild',clip,1))
    expect(result.markdown).toBe(fixture.trimEnd()+'\n- first\n  - leaf\n')
    expect(result.map.byId.get(result.selection.id)?.rawLabel).toBe('first')
  })
  it('stages cut without writing; atomically moves subtree on paste and remaps descendants',()=>{
    const {map,node}=pick(fixture,'first')
    const cut=captureBranch(map,node.ref,'cut')!
    expect(map.source).toBe(fixture)
    const result=success(command(fixture,'B','pasteChild',cut))
    expect(result.markdown).toBe(fixture.replace('- first\n  - leaf\n','').trimEnd()+'\n- first\n  - leaf\n')
    const oldLeaf=map.nodes.find(n=>n.rawLabel==='leaf')!
    expect(result.remap?.get(oldLeaf.ref.id)).toBe(result.map.nodes.find(n=>n.rawLabel==='leaf')?.ref.id)
    expect(result.selection.revision).toBe(1)
    expect(command(fixture,'leaf','pasteChild',cut)).toMatchObject({ok:false,code:'cycle'})
    expect(command(fixture,'B','pasteChild',cut,1)).toMatchObject({ok:false,code:'stale-cut'})
  })
  it('refuses root, opaque hidden content and incompatible destination',()=>{
    expect(command(fixture,'Root','duplicate')).toMatchObject({ok:false})
    expect(command(fixture,'first','moveUp')).toMatchObject({ok:false})
    const opaque='# Root\n\n## A\n<!-- keep -->\n\n## B\n'
    const {map,node}=pick(opaque,'A')
    expect(captureBranch(map,node.ref,'copy')).toBeUndefined()
    expect(command(opaque,'A','moveDown')).toMatchObject({ok:false})
    expect(command(fixture,'B','pasteChild')).toMatchObject({ok:false,code:'empty-clipboard'})
  })
})
