import {describe,expect,it} from 'vitest'
import {buildNodeSourceMap} from '../src/client/node-source-map.ts'
import {executeNodeCommand} from '../src/client/node-editor.ts'
import {EditHistory,frameForCommand} from '../src/client/edit-history.ts'
describe('large-map engine smoke benchmark',()=>{
  for(const count of [100,1000]){
    it('maps and edits '+count+' nodes with reversible source patches',()=>{
      const source='# Root\n\n'+Array.from({length:count},(_,i)=>'- Node '+i+'\n').join('')
      const t0=performance.now()
      const map=buildNodeSourceMap(source,0)
      const t1=performance.now()
      const history=new EditHistory({source,folded:[]})
      let working=map
      const start=performance.now()
      for(let i=0;i<5;i++){
        const node=working.nodes.find(n=>n.rawLabel==='Node '+(count-i-1))!
        const result=executeNodeCommand(working,working.source,working.revision,node.ref,{kind:'rename',label:'Edited '+i})
        if(!result.ok)throw Error(result.message)
        history.commit(frameForCommand(result,[]));working=result.map
      }
      const finish=performance.now()
      for(let i=0;i<5;i++)expect(history.undo()).toBeDefined()
      const undone=performance.now()
      expect(history.current.source).toBe(source)
      expect(map.nodes).toHaveLength(count+1)
      console.info('MM-EDITOR benchmark',JSON.stringify({nodes:count+1,parseMs:+(t1-t0).toFixed(2),fiveEditsMs:+(finish-start).toFixed(2),fiveUndoMs:+(undone-finish).toFixed(2),node:process.version,platform:process.platform}))
    })
  }
})
