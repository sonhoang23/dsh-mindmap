import { applySourcePatches, canPromoteList, eolAt, hiddenOrGlobal, listPrefix, notesWithoutOrdinal, ownedRange, prefixMatches, safeBoundary, editNodeStructure } from './node-editor.ts'
import type { EditResult, SourcePatch } from './node-editor.ts'
import { astSpan, buildNodeSourceMap, containsAstType } from './node-source-map.ts'
import type { NodeRef, NodeSourceMap, SourceNode } from './node-source-map.ts'
import type { DropPosition } from './editor-geometry.ts'
import { usesCompactRelations } from './relation-syntax.ts'

export type AdvancedAction = 'moveUp'|'moveDown'|'promote'|'demote'|'duplicate'|'pasteChild'|'pasteSibling'
type Tree = { node: SourceNode; children: Tree[]; copied?: boolean; depthDelta?: number; changedChildren?: boolean }
type Branch = {
  raw: string; tree: Tree; kind: 'heading'|'listItem'; indent: string; depth: number;
  headings: {offset:number;depth:number}[]; plainList: boolean
}
export interface BranchClipboard {
  readonly mode: 'copy'|'cut'
  readonly branch: Branch
  readonly originalId: string
  readonly cutSource?: string
  readonly cutRevision?: number
}
type Good = Extract<EditResult,{ok:true}>
const fail = (code:string,message:string): EditResult => ({ok:false,code,message})
const equal = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b)
const key = (path:readonly number[]) => path.join('.')
const treeOf = (m:NodeSourceMap,id:string):Tree => {
  const node=m.byId.get(id)
  if(!node)throw Error('Missing node')
  return {node,children:node.children.map(child=>treeOf(m,child))}
}
const at = (tree:Tree,path:readonly number[]):Tree => path.reduce((p,i)=>p.children[i],tree)
function cloneTree(tree:Tree,copied:boolean,delta=0):Tree{
  return {...tree,copied,depthDelta:tree.node.kind==='heading'?delta:0,children:tree.children.map(n=>cloneTree(n,copied,delta))}
}
function branchOf(map:NodeSourceMap,node:SourceNode):Branch|undefined{
  if(!node.label||!node.ast||!node.parentId||(node.kind!=='heading'&&node.kind!=='listItem'))return
  const range=ownedRange(map,node)
  if(!range||range.blocks.some(block=>containsAstType(block,hiddenOrGlobal)))return
  const raw=map.source.slice(range.start,range.end)
  if(raw.length>1024*1024)return // bounded in-memory clipboard / operation
  const headings:Branch['headings']=[]
  if(node.kind==='heading'){
    for(const block of range.blocks){
      if(block.type!=='heading')continue
      const span=astSpan(block,map.offsetShift,map.source.length)
      if(!span||!block.depth||!map.source.slice(span.start,span.end).startsWith('#'.repeat(block.depth)+' '))return
      headings.push({offset:span.start-range.start,depth:block.depth})
    }
  }
  const style=listPrefix(map,node)
  if(node.kind==='listItem'&&!style)return
  return {raw,tree:treeOf(map,node.ref.id),kind:node.kind,indent:style?.indent??'',depth:node.ast.depth??0,headings,plainList:canPromoteList(node.ast)}
}
export function captureBranch(map:NodeSourceMap,ref:NodeRef,mode:'copy'|'cut'):BranchClipboard|undefined{
  if(ref.revision!==map.revision||!map.gfm)return
  const node=map.byId.get(ref.id)
  if(!node)return
  const branch=branchOf(map,node)
  if(!branch)return
  return {mode,branch,originalId:ref.id,...(mode==='cut'?{cutSource:map.source,cutRevision:map.revision}:{})}
}
function rebaseBranch(branch:Branch,indent:string,depth:number,copied:boolean):{raw:string;tree:Tree}|undefined{
  let raw=branch.raw
  const delta=branch.kind==='heading'?depth-branch.depth:0
  if(branch.kind==='heading'){
    if(branch.headings.some(h=>h.depth+delta<1||h.depth+delta>6))return
    for(const h of [...branch.headings].reverse())
      raw=raw.slice(0,h.offset)+'#'.repeat(h.depth+delta)+raw.slice(h.offset+h.depth)
  }else if(indent!==branch.indent){
    if(!branch.plainList)return
    const lines=raw.split(/(\r\n|\n)/)
    for(let i=0;i<lines.length;i+=2){
      if(!lines[i].trim())continue
      if(!lines[i].startsWith(branch.indent))return
      lines[i]=indent+lines[i].slice(branch.indent.length)
    }
    raw=lines.join('')
  }
  return {raw,tree:cloneTree(branch.tree,copied,delta)}
}
function expectedData(tree:Tree){
  const data=tree.node.semantic.data
  return tree.depthDelta && data && typeof data==='object' && 'depth' in data && typeof data.depth==='number'
    ? {...data,depth:data.depth+tree.depthDelta}:data
}
function verify(map:NodeSourceMap,patches:SourcePatch[],expected:Tree,selected:Tree):EditResult{
  try{
    const markdown=applySourcePatches(map.source,patches)
    const next=buildNodeSourceMap(markdown,map.revision+1)
    if(!next.gfm)return fail('structure-changed','Parser fallback after structural edit')
    const byPath=new Map(next.nodes.map(n=>[key(n.path),n]))
    const remap=new Map<string,string>()
    let selection:NodeRef|undefined,count=0,valid=true
    const walk=(tree:Tree,path:number[])=>{
      const found=byPath.get(key(path)),old=tree.node
      count++
      if(!found||found.kind!==old.kind||found.rawLabel!==old.rawLabel||found.alias!==old.alias||found.children.length!==tree.children.length||
        !equal(found.semantic.content,old.semantic.content)||!equal(found.semantic.data,expectedData(tree))||
        !equal(tree.changedChildren?notesWithoutOrdinal(found.semantic.notes):found.semantic.notes,
          tree.changedChildren?notesWithoutOrdinal(old.semantic.notes):old.semantic.notes)){valid=false;return}
      if(!tree.copied)remap.set(old.ref.id,found.ref.id)
      if(tree===selected)selection=found.ref
      tree.children.forEach((child,i)=>walk(child,[...path,i]))
    }
    walk(expected,[])
    if(!valid||count!==next.nodes.length||!selection)return fail('structure-changed','Edit would change unrelated nodes or Markdown structure')
    return {ok:true,markdown,patches,selection,map:next,remap}
  }catch(e){return fail('invalid-patch',e instanceof Error?e.message:String(e))}
}
function makePatch(source:string,start:number,end:number,text:string):SourcePatch{return {start,end,expected:source.slice(start,end),text}}
function sameContainer(a:SourceNode,b:SourceNode){
  if(a.parentId!==b.parentId||a.kind!==b.kind)return false
  return a.kind==='heading'?a.ast?.depth===b.ast?.depth:a.astParent===b.astParent
}
function insertion(map:NodeSourceMap,target:SourceNode,branch:Branch,asChild:boolean,before=false){
  const range=ownedRange(map,target)
  if(!range||!target.ast||!target.label||(!asChild&&!target.parentId))return
  const source=map.source,eol=eolAt(source,range.end)
  let indent='',depth=0,separator=eol
  if(branch.kind==='heading'){
    if(target.kind!=='heading'||(!asChild&&!target.parentId))return
    depth=(target.ast.depth??0)+(asChild?1:0)
    if(depth<1||depth>6)return
    separator+=eol
  }else if(target.kind==='listItem'){
    const style=listPrefix(map,target)
    if(!style)return
    const last=asChild&&target.children.length?map.byId.get(target.children.at(-1)!):undefined
    const nested=last?listPrefix(map,last):undefined
    if(last&&!nested)return
    indent=asChild?(nested?.indent??style.childIndent):style.indent
  }else if(asChild&&target.kind==='heading'){
    const children=target.children.map(id=>map.byId.get(id)!)
    if(children.some(n=>n.kind!=='listItem'))return
    const last=children.at(-1)
    const style=last?listPrefix(map,last):undefined
    if(last&&!style)return
    indent=style?.indent??''
    if(range.blocks.at(-1)?.type!=='list')separator+=eol
  }else return
  const rebased=rebaseBranch(branch,indent,depth,true)
  if(!rebased)return
  const offset=before?range.start:range.end
  return {patch:makePatch(source,offset,offset,before?rebased.raw+separator:separator+rebased.raw),tree:rebased.tree}
}
function pasteCopy(map:NodeSourceMap,target:SourceNode,branch:Branch,asChild:boolean,before=false,preserveAliases=false):EditResult{
  const insert=insertion(map,target,branch,asChild,before)
  if(!insert)return fail('unsupported-paste','Cannot insert this branch at the selected location')
  const tree=treeOf(map,map.rootId)
  const parent=asChild?at(tree,target.path):at(tree,target.path.slice(0,-1))
  const index=asChild?parent.children.length:target.path.at(-1)!+(before?0:1)
  parent.children.splice(index,0,insert.tree);parent.changedChildren=true
  const result=verify(map,[insert.patch],tree,insert.tree)
  if(!result.ok||preserveAliases||!usesCompactRelations(map.source))return result
  const root=result.map.byId.get(result.selection.id)!
  const copied=result.map.nodes.filter(n=>prefixMatches(n.path,root.path)&&n.aliasSpan)
  if(!copied.length)return result
  // New copies have new identities; the original branch keeps its relations.
  const markdown=applySourcePatches(result.markdown,copied.map(n=>makePatch(result.markdown,n.aliasSpan!.start,n.aliasSpan!.end,'')))
  const next=buildNodeSourceMap(markdown,map.revision+1)
  if(next.nodes.length!==result.map.nodes.length||next.nodes.some((n,i)=>n.ref.id!==result.map.nodes[i]!.ref.id||n.rawLabel!==result.map.nodes[i]!.rawLabel))return fail('structure-changed','Cannot safely remove copied node IDs')
  return {...result,markdown,map:next,patches:[diffPatch(map.source,markdown)]}
}
function diffPatch(before:string,after:string):SourcePatch{
  let start=0,end=before.length,nextEnd=after.length
  while(start<end&&start<nextEnd&&before[start]===after[start])start++
  while(start>0&&(!safeBoundary(before,start)||!safeBoundary(after,start)))start--
  while(end>start&&nextEnd>start&&before[end-1]===after[nextEnd-1]){end--;nextEnd--}
  while(end<before.length&&nextEnd<after.length&&(!safeBoundary(before,end)||!safeBoundary(after,nextEnd))){end++;nextEnd++}
  return makePatch(before,start,end,after.slice(start,nextEnd))
}
function pasteCut(map:NodeSourceMap,target:SourceNode,clipboard:BranchClipboard,asChild:boolean,before=false):EditResult{
  if(clipboard.cutSource!==map.source||clipboard.cutRevision!==map.revision)
    return fail('stale-cut','Draft changed since cut; select the branch and cut again')
  const original=map.byId.get(clipboard.originalId)
  if(!original||prefixMatches(target.path,original.path))return fail('cycle','Cannot move a branch into itself or its descendants')
  const removed=editNodeStructure(map,map.source,map.revision,original.ref,{kind:'deleteSubtree'})
  if(!removed.ok)return removed
  const newTargetId=removed.remap?.get(target.ref.id)
  const newTarget=newTargetId?removed.map.byId.get(newTargetId):undefined
  if(!newTarget)return fail('stale-target','Destination no longer maps after cut')
  const pasted=pasteCopy(removed.map,newTarget,clipboard.branch,asChild,before,true)
  if(!pasted.ok)return pasted
  const next=buildNodeSourceMap(pasted.markdown,map.revision+1)
  const selected=next.byId.get(pasted.selection.id)
  if(!selected)return fail('structure-changed','Cannot resolve pasted branch')
  const remap=new Map<string,string>()
  for(const [old,intermediate] of removed.remap??[]) {
    const mapped=pasted.remap?.get(intermediate);if(mapped)remap.set(old,mapped)
  }
  const byPath=new Map(next.nodes.map(n=>[key(n.path),n]))
  for(const node of map.nodes.filter(n=>prefixMatches(n.path,original.path))){
    const mapped=byPath.get(key([...selected.path,...node.path.slice(original.path.length)]))
    if(!mapped)return fail('structure-changed','Cannot remap moved subtree')
    remap.set(node.ref.id,mapped.ref.id)
  }
  const patch=diffPatch(map.source,pasted.markdown)
  if(applySourcePatches(map.source,[patch])!==pasted.markdown)return fail('invalid-patch','Cut/paste patch mismatch')
  return {ok:true,markdown:pasted.markdown,patches:[patch],selection:selected.ref,map:next,remap}
}

export function advancedNodeCommand(map:NodeSourceMap,source:string,revision:number,ref:NodeRef,action:AdvancedAction,clipboard?:BranchClipboard):EditResult{
  if(map.source!==source||map.revision!==revision||ref.revision!==revision)return fail('stale-revision','Draft changed; select the node again')
  if(!map.gfm||revision>=Number.MAX_SAFE_INTEGER-1)return fail('unsupported-source','Source editing unavailable')
  const target=map.byId.get(ref.id)
  if(!target?.label||!target.ast)return fail('unsupported-node','Node has no verified source')
  if(action==='pasteChild'||action==='pasteSibling'){
    if(!clipboard)return fail('empty-clipboard','Copy or cut a branch first')
    return clipboard.mode==='cut'?pasteCut(map,target,clipboard,action==='pasteChild'):pasteCopy(map,target,clipboard.branch,action==='pasteChild')
  }
  const branch=branchOf(map,target)
  const range=ownedRange(map,target)
  if(!branch||!range||!target.parentId)return fail('unsupported-branch','Root or opaque branch cannot be moved/copied safely')
  if(action==='duplicate')return pasteCopy(map,target,branch,false)
  const tree=treeOf(map,map.rootId),parent=at(tree,target.path.slice(0,-1)),index=target.path.at(-1)!
  const selected=parent.children[index]
  const previous=parent.children[index-1]
  const neighbor=action==='moveDown'?parent.children[index+1]:previous
  if(action==='moveUp'||action==='moveDown'){
    if(!neighbor||!sameContainer(target,neighbor.node))return fail('unsupported-sibling','No compatible sibling in this direction')
    const otherRange=ownedRange(map,neighbor.node),otherBranch=branchOf(map,neighbor.node)
    if(!otherRange||!otherBranch)return fail('unsupported-sibling','Adjacent branch cannot be moved safely')
    const [a,b]=range.start<otherRange.start?[range,otherRange]:[otherRange,range]
    const gap=source.slice(a.end,b.start)
    if(a.end>b.start||!/^\s*$/.test(gap))return fail('ambiguous-gap','Unowned content between branches')
    const text=source.slice(b.start,b.end)+gap+source.slice(a.start,a.end)
    const sibling=index+(action==='moveUp'?-1:1)
    ;[parent.children[index],parent.children[sibling]]=[parent.children[sibling],parent.children[index]]
    parent.changedChildren=true
    return verify(map,[makePatch(source,a.start,b.end,text)],tree,selected)
  }
  if(action==='demote'){
    if(!previous||!sameContainer(target,previous.node))return fail('unsupported-demote','Select a node with a compatible previous sibling')
    const previousRange=ownedRange(map,previous.node)
    if(!previousRange||previousRange.end>range.start||!/^\s*$/.test(source.slice(previousRange.end,range.start)))
      return fail('ambiguous-gap','Cannot verify sibling boundary')
    const inserted=insertion(map,previous.node,branch,true)
    if(!inserted)return fail('unsupported-demote','Cannot nest this branch safely')
    // Replace only the target and its preceding whitespace with the
    // verified child insertion; keep the previous sibling source intact.
    const moved=cloneTree(inserted.tree,false,inserted.tree.depthDelta??0)
    parent.children.splice(index,1);parent.changedChildren=true
    previous.children.push(moved);previous.changedChildren=true
    return verify(map,[makePatch(source,previousRange.end,range.end,inserted.patch.text)],tree,moved)
  }
  if(action==='promote'){
    if(!parent.node.parentId||target.kind!==parent.node.kind)return fail('unsupported-promote','No compatible grandparent; root cannot be bypassed')
    const parentRange=ownedRange(map,parent.node)
    if(!parentRange||range.start<parentRange.start||range.end>parentRange.end)return fail('unsupported-promote','Cannot verify parent range')
    const indent=parent.node.kind==='listItem'?listPrefix(map,parent.node)?.indent:''
    if(indent===undefined)return fail('unsupported-promote','Cannot verify indentation')
    const moved=rebaseBranch(branch,indent,parent.node.ast?.depth??0,false)
    if(!moved)return fail('unsupported-promote','Cannot rebase subtree safely')
    const eol=eolAt(source,parentRange.end)
    const left=source.slice(parentRange.start,range.start),right=source.slice(range.end,parentRange.end)
    // Remove the exact owned lines, retaining all other source (including
    // whitespace). The separating newline is added only if needed.
    // If the selected branch was last, the existing gap already separates
    // the promoted branch from its former parent. For an interior branch,
    // remove only the first following EOL, then add a separator at the end.
    const remaining=right ? left+right.replace(/^\r?\n/,'') : left
    const trailing=remaining.match(/(?:\r?\n)+$/)?.[0]??''
    const missing=Math.max(0,(target.kind==='heading'?2:1)-(trailing.match(/\n/g)?.length??0))
    const separator=eol.repeat(missing)
    const grand=at(tree,target.path.slice(0,-2)),parentIndex=parent.node.path.at(-1)!
    parent.children.splice(index,1);parent.changedChildren=true
    grand.children.splice(parentIndex+1,0,moved.tree);grand.changedChildren=true
    return verify(map,[makePatch(source,parentRange.start,parentRange.end,remaining+separator+moved.raw)],tree,moved.tree)
  }
  return fail('invalid-command','Unknown structural command')
}


/** Atomic drag/drop transaction. The source and destination refs belong to the
 * same exact draft revision. Reuse guarded remove/insert and verify the final
 * tree; a rejected or cancelled drop never mutates the original source. */
export function moveBranchTo(map:NodeSourceMap,source:string,revision:number,from:NodeRef,to:NodeRef,position:DropPosition):EditResult{
  if(map.source!==source||map.revision!==revision||from.revision!==revision||to.revision!==revision)
    return fail('stale-revision','Draft changed; start the drag again')
  if(!map.gfm||revision>=Number.MAX_SAFE_INTEGER-1)return fail('unsupported-source','Source editing unavailable')
  const original=map.byId.get(from.id),target=map.byId.get(to.id)
  if(!original?.parentId||!target?.label)return fail('unsupported-drop','Root cannot move; destination must be mapped')
  if(prefixMatches(target.path,original.path))return fail('cycle','Cannot move a branch into itself or its descendants')
  if(position!=='child'&&!target.parentId)return fail('unsupported-drop','Cannot place a sibling beside the root')
  const clip=captureBranch(map,from,'cut')
  if(!clip)return fail('unsupported-branch','Branch contains unsupported or opaque Markdown')
  const index=original.path.at(-1)!
  const targetIndex=target.path.at(-1)!
  const unchanged=(position==='child'&&original.parentId===target.ref.id&&index===target.children.length-1)||
    (original.parentId===target.parentId&&((position==='before'&&index===targetIndex-1)||(position==='after'&&index===targetIndex+1)))
  if(unchanged)return {ok:true,markdown:source,patches:[],selection:from,map}
  return pasteCut(map,target,clip,position==='child',position==='before')
}
