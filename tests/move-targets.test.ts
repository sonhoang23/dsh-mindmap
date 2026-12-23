import {describe,expect,it} from 'vitest'
import {buildNodeSourceMap} from '../src/client/node-source-map.ts'
import {findMoveTargets,findPickerTargets,limitTargets,stepTargetIndex} from '../src/client/move-targets.ts'

const source='# Root\n## Alpha\n### Shared\n- moving\n  - nested\n## Beta\n### Shared\n'

describe('searchable move destinations',()=>{
  const map=buildNodeSourceMap(source,3)
  const moving=map.nodes.find(node=>node.rawLabel==='moving')!

  it('adds ancestor context so duplicate labels are distinguishable',()=>{
    const duplicates=findMoveTargets(map,moving.ref).filter(target=>target.label.endsWith('Shared'))
    expect(duplicates.map(target=>target.label)).toEqual(['Root › Alpha › Shared','Root › Beta › Shared'])
  })

  it('adds sibling ordinals when duplicate labels make full paths identical',()=>{
    const repeated=buildNodeSourceMap('# World\n## Root\n### Group\n#### Shared\n## Root\n### Group\n#### Shared\n## Source\n- moving\n',0)
    const sourceNode=repeated.nodes.find(node=>node.rawLabel==='moving')!
    const duplicates=findMoveTargets(repeated,sourceNode.ref).filter(target=>target.label.endsWith('Shared'))
    expect(duplicates.map(target=>target.label)).toEqual([
      'World › Root (1) › Group › Shared',
      'World › Root (2) › Group › Shared',
    ])
    expect(findMoveTargets(repeated,sourceNode.ref,'root (2) › group › shared').map(target=>target.label)).toEqual(['World › Root (2) › Group › Shared'])
  })

  it('precomputes ordinals for wide sibling groups',()=>{
    const wide='# Root\n'+Array.from({length:250},()=> '## Repeated\n').join('')+'## Source\n- moving\n'
    const wideMap=buildNodeSourceMap(wide,0)
    const sourceNode=wideMap.nodes.find(node=>node.rawLabel==='moving')!
    const matches=findMoveTargets(wideMap,sourceNode.ref,'Repeated')
    expect(matches).toHaveLength(250)
    expect(matches[0]?.label).toBe('Root › Repeated (1)')
    expect(matches[249]?.label).toBe('Root › Repeated (250)')
  })

  it('searches labels and ancestors case-insensitively',()=>{
    expect(findMoveTargets(map,moving.ref,'bEtA › sHaReD').map(target=>target.label)).toEqual(['Root › Beta › Shared'])
    expect(findMoveTargets(map,moving.ref,'beta shared').map(target=>target.label)).toEqual(['Root › Beta › Shared'])
    expect(findMoveTargets(map,moving.ref,'nested')).toEqual([])
  })

  it('matches accented labels with or without Vietnamese diacritics',()=>{
    const vietnamese=buildNodeSourceMap('# Gốc\n## Kiến thức\n### Định hướng\n- moving\n',0)
    const sourceNode=vietnamese.nodes.find(node=>node.rawLabel==='moving')!
    expect(findMoveTargets(vietnamese,sourceNode.ref,'kien thuc').map(target=>target.label)).toContain('Gốc › Kiến thức')
    expect(findMoveTargets(vietnamese,sourceNode.ref,'dinh huong').map(target=>target.label)).toContain('Gốc › Kiến thức › Định hướng')
    expect(findMoveTargets(vietnamese,sourceNode.ref,'goc huong').map(target=>target.label)).toContain('Gốc › Kiến thức › Định hướng')
    expect(findMoveTargets(vietnamese,sourceNode.ref,'kiến thuc').map(target=>target.label)).toContain('Gốc › Kiến thức')
  })

  it('excludes the source and its descendants and rejects stale refs',()=>{
    const targets=findMoveTargets(map,moving.ref)
    expect(targets.some(target=>target.ref.id===moving.ref.id)).toBe(false)
    expect(targets.some(target=>target.label.endsWith('nested'))).toBe(false)
    expect(findMoveTargets(map,{...moving.ref,revision:4})).toEqual([])
  })

  it('searches all editable and read-only nodes in the picker with breadcrumb and diacritic folding',()=>{
    const mixed=buildNodeSourceMap('---\ntitle: Tài liệu\n---\n# Gốc\n## Định hướng\n### Chia sẻ\n<div>khối</div>\n## Khác\n### Chia sẻ\n',0)
    const all=findPickerTargets(mixed)
    expect(all.some(target=>target.label.includes('(chỉ đọc)'))).toBe(true)
    expect(findPickerTargets(mixed,'dinh huong › chia se').map(target=>target.label)).toEqual([
      '(root) › Gốc › Định hướng › Chia sẻ',
    ])
    const readOnly=findPickerTargets(mixed,'chi doc')
    expect(readOnly.length).toBeGreaterThan(0)
    expect(readOnly.every(target=>target.label.includes('(chỉ đọc)'))).toBe(true)
  })

  it('steps active listbox index with wrap-around and caps oversized target lists',()=>{
    expect(stepTargetIndex(0,0,1)).toBe(-1)
    expect(stepTargetIndex(-1,3,1)).toBe(0)
    expect(stepTargetIndex(-1,3,-1)).toBe(2)
    expect(stepTargetIndex(2,3,1)).toBe(0)
    expect(stepTargetIndex(0,3,-1)).toBe(2)
    const many=Array.from({length:160},(_,i)=>({ref:{id:`n${i}`,revision:0},label:`Node ${i}`}))
    expect(limitTargets(many,150)).toEqual({items:many.slice(0,150),truncated:10})
    expect(limitTargets(many.slice(0,5),150)).toEqual({items:many.slice(0,5),truncated:0})
  })
})
