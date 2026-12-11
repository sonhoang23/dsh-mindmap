import { readCompactRelationMetadata } from './mindmap-state.ts'
import type { AstNode,SourceSpan } from './node-source-map.ts'

export const aliasPattern=/^[A-Za-z][A-Za-z0-9_-]{0,63}$/
export type AliasMarker=SourceSpan & {id:string}
export function usesCompactRelations(source:string):boolean{
  if(!source.includes('relations'))return false
  try{return readCompactRelationMetadata(source)!==undefined}catch{return false}
}
export function mayHaveRelations(source:string):boolean{
  return source.includes('dshRelations')||source.includes('relations')
}
type TextNode=AstNode & {value?:string}
/** Only a literal terminal marker in a real heading or first single-line
 * list label is stripped. Source offsets remain unchanged. */
export function relationAliasPlugin(markers?:WeakMap<AstNode,AliasMarker>,exactSource?:string|(()=>string)){
  return ()=>{
    return (tree:unknown,file:{value?:unknown})=>{
      // Markmap runs unified on an AST without the original VFile. The host
      // must supply the exact rendered Markdown (or a current-source getter).
      const source=typeof exactSource==='function'?exactSource():exactSource??(typeof file.value==='string'?file.value:'')
      if(!usesCompactRelations(source))return
      const shift=source.startsWith('\uFEFF')?1:0
      const strip=(block:AstNode)=>{
        const children=block.children
        const tail=children?.at(-1) as TextNode|undefined
        if(tail?.type!=='text'||typeof tail.value!=='string')return
        const m=/[ \t]+\{#([A-Za-z][A-Za-z0-9_-]{0,63})\}$/.exec(tail.value)
        const end=tail.position?.end.offset,start=block.position?.start.offset
        if(!m||end===undefined||start===undefined)return
        const stop=end+shift,begin=stop-m[0].length
        if(source.slice(begin,stop)!==m[0]||/[\r\n]/.test(source.slice(start+shift,stop)))return
        if(!tail.value.slice(0,m.index).trim()&&children!.length===1)return
        markers?.set(block,{id:m[1]!,start:begin,end:stop})
        if(tail.value.slice(0,m.index))tail.value=tail.value.slice(0,m.index)
        else children!.pop()
      }
      const walk=(node:AstNode)=>{
        if(node.type==='heading')strip(node)
        if(node.type==='listItem'&&node.children?.[0]?.type==='paragraph')strip(node.children[0])
        for(const c of node.children??[])walk(c)
      }
      walk(tree as AstNode)
    }
  }
}
