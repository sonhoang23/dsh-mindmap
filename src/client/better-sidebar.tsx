/** Optional Better Sidebar integration; native code does not depend on this service. */
import { createElement as h, useEffect, useState, useCallback,useRef } from 'react'
import { sidecarPath,companionCandidates,preparePairCopy,hasInlineMindmap,parseSidecar,sourceFingerprint,splitMindmap,serializeSidecar,selectSidecar,hydrateSidecar } from './sidecar.ts'
import { scanPairNames } from './pair-scan.ts'
import {planBatchMigration,executeBatchMigration,migrationBackup,migrationPathKey,migrationSkipSummary,matchingMindmapCompanion} from './batch-migration.ts'
import type { PairListing } from './pair-scan.ts'
import { PairStore,migratePair,recoverEmptySidecar,restoreSidecarBackup } from './sidecar-store.ts'
import { LegacyStore,verifyText } from './versioned-save.ts'
import type { PairIO,VersionedText } from './sidecar-store.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { BetterSidebarService, FileViewerProps, TabComponentProps } from 'dsh-better-sidebar'
import { isMarkdownPath, shouldAutoOpenMindmap } from './detect.ts'
import { MindmapPanel } from './preview.tsx'
import type { MindmapPanelProps } from './preview.tsx'
const TAB = 'dsh-mindmap:file'
// Mounted editors only; do not reach into the host's private tab store.
const mountedMindmaps=new Map<string,number>()
const isMindmapOpen=(path:string)=>mountedMindmaps.has(migrationPathKey(path))
function fileName(path: string): string { return path.split(/[\\/]/).pop() ?? path }
function markmapIcon() { return h('span', { role: 'img', 'aria-label': 'Mindmap' }, '🧠') }
interface Scope { sessionId: string; cwd?: string }
type ReadResult =
  | { kind: 'text'; content: string; mtimeMs?: number; size: number }
  | { kind: 'binary' | 'too-large'; size: number }

function routePayload(scope: Scope, path: string): Record<string, string> {
  return {
    sessionId: scope.sessionId,
    path,
    ...(scope.cwd ? { cwd: scope.cwd } : {}),
  }
}

class SidebarRouteError extends Error { constructor(message:string,readonly code?:string){super(message)} }
async function readEnvelope<T>(response: Response): Promise<T> {
  const value = await response.json().catch(() => null) as {
    ok?: boolean
    value?: T
    error?: { message?: string; code?: string }
  } | null
  if (!response.ok || value?.ok !== true || value.value === undefined) {
    throw new SidebarRouteError(value?.error?.message ?? ('HTTP ' + response.status),value?.error?.code)
  }
  return value.value
}

/** Only Better Sidebar's authenticated, session-scoped routes touch workspace files. */
export async function readMarkdown(
  service: BetterSidebarService,
  scope: Scope,
  path: string,
  signal?: AbortSignal,
): Promise<ReadResult> {
  const response = await fetch(service.hostRouteUrl('sidebar/api/fs.read'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(routePayload(scope, path)),
    signal,
  })
  return readEnvelope<ReadResult>(response)
}

async function saveMarkdown(
  service: BetterSidebarService,
  scope: Scope,
  path: string,
  content: string,
  expectedMtimeMs: number,
): Promise<number> {
  const query = new URLSearchParams({
    ...routePayload(scope, path),
    expectedMtimeMs: String(expectedMtimeMs),
  })
  const response = await fetch(service.hostRouteUrl('sidebar/write?' + query.toString()), {
    method: 'POST',
    headers: { 'content-type': 'text/plain; charset=utf-8' },
    body: content,
  })
  const result = await readEnvelope<{ ok: true; mtimeMs?: number }>(response)
  if (typeof result.mtimeMs !== 'number') throw new Error('Máy chủ không trả về mốc phiên bản mới.')
  return result.mtimeMs
}

async function readVersioned(service:BetterSidebarService,scope:Scope,path:string,signal?:AbortSignal):Promise<VersionedText>{
  const result=await readMarkdown(service,scope,path,signal)
  if(result.kind!=='text'||typeof result.mtimeMs!=='number')throw Error('File không phải văn bản hoặc không có phiên bản an toàn.')
  return {content:result.content,mtimeMs:result.mtimeMs}
}
async function readCompanion(service:BetterSidebarService,scope:Scope,path:string,signal?:AbortSignal):Promise<VersionedText|undefined>{
  try{return await readVersioned(service,scope,path,signal)}
  catch(error){
    // v0.32.1 fs-read-error.ts: ENOENT has this exact wire code/message.
    // Permission/network/unsupported route failures must never mean absent.
    if(error instanceof SidebarRouteError&&error.code==='fs-error'&&error.message.startsWith('File not found: "'))return undefined
    throw error
  }
}
function splitPath(path:string){
  const slash=Math.max(path.lastIndexOf('/'),path.lastIndexOf('\\'))
  return {dir:slash<0?'.':slash===0?path.slice(0,1):/^[A-Za-z]:$/.test(path.slice(0,slash))?path.slice(0,slash+1):path.slice(0,slash),name:path.slice(slash+1)}
}
function joinPath(dir:string,name:string){return dir.replace(/[\\/]+$/,'')+'/'+name}
function requestedName(value:string):string{
  const trimmed=value.trim()
  if(!trimmed||trimmed==='.'||trimmed==='..'||/[\\/:*?"<>|]/.test(trimmed)||/[. ]$/.test(trimmed))throw Error('Tên file không hợp lệ.')
  return /\.mindmap\.(md|markdown)$/i.test(trimmed)?trimmed:trimmed.replace(/\.(md|markdown)$/i,'')+'.mindmap.md'
}
async function createEmpty(service:BetterSidebarService,scope:Scope,path:string):Promise<VersionedText>{
  const {dir,name}=splitPath(path)
  const response=await fetch(service.hostRouteUrl('sidebar/api/fs.createFile'),{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({...routePayload(scope,dir),name})})
  await readEnvelope<{path:string}>(response)
  const created=await readVersioned(service,scope,path)
  if(created.content!=='')throw Error('File mới không trống; từ chối ghi đè.')
  return created
}
function pairIO(service:BetterSidebarService,scope:Scope,path:string):PairIO{
  const companion=sidecarPath(path)
  return {
    readMarkdown:()=>readVersioned(service,scope,path),
    readSidecar:()=>readCompanion(service,scope,companion),
    createSidecar:()=>createEmpty(service,scope,companion),
    writeMarkdown:(content,expected)=>saveMarkdown(service,scope,path,content,expected),
    writeSidecar:(content,expected)=>saveMarkdown(service,scope,companion,content,expected)
  }
}
async function createNewPair(service:BetterSidebarService,scope:Scope,destination:string,markdown:string,side?:string){
  if(await readCompanion(service,scope,destination)||await readCompanion(service,scope,sidecarPath(destination)))throw Error('Tên đích hoặc JSON đi kèm đã tồn tại.')
  // Only exclusive-create operations; never delete/overwrite originals.
  // The host has no atomic pair-create; retain any partial new files for recovery.
  try{
    const created=await createEmpty(service,scope,destination)
    await saveMarkdown(service,scope,destination,markdown,created.mtimeMs)
    if(side!==undefined){
      const companion=sidecarPath(destination),file=await createEmpty(service,scope,companion)
      await saveMarkdown(service,scope,companion,side,file.mtimeMs)
    }
  }catch(error){throw Error('Không hoàn tất tạo cặp mới; kiểm tra file đích '+destination+'. File nguồn không bị sửa. '+String(error))}
}
async function copyMindmapPair(service:BetterSidebarService,scope:Scope,source:string,destination:string){
  const md=await readVersioned(service,scope,source)
  const json=await readCompanion(service,scope,sidecarPath(source))
  const pair=preparePairCopy(md.content,json?.content)
  verifyText(md,await readVersioned(service,scope,source),'Markdown')
  const latest=await readCompanion(service,scope,sidecarPath(source))
  if(latest?.content!==json?.content)throw Error('JSON nguồn đã thay đổi; thử lại sau khi kiểm tra.')
  await createNewPair(service,scope,destination,pair.markdown,serializeSidecar({version:1,current:pair.record}))
}
interface SidebarProps {
  path: string; scope: Scope; service: BetterSidebarService; content: string; mtimeMs?: number; onReload?: () => void; onToolbarState?:FileViewerProps['onToolbarState']
}
type LoadedPair={store?:PairStore;legacyStore?:LegacyStore;legacy:boolean;md:VersionedText;side?:VersionedText;io:PairIO}
/** Map MindmapPanel editor status to Better Sidebar toolbar state.
 * Never emit `saveState: 'saved'` while in `preview` mode, because Better
 * Sidebar reloads the entire viewer tab whenever preview transitions to saved. */
export function sidebarToolbarState(s: Parameters<NonNullable<MindmapPanelProps['onEditorStatus']>>[0]) {
  return {
    modes: false as const,
    mode: s.editing ? 'edit' as const : 'preview' as const,
    dirty: s.dirty || s.saving,
    editable: false as const,
    saveState: s.editing
      ? s.saveState
      : (s.saveState === 'failed' ? 'failed' as const : 'idle' as const),
  }
}
function SidebarMindmap({ path, scope, service, content, mtimeMs,onToolbarState }: SidebarProps) {
  useEffect(()=>{const key=migrationPathKey(path);mountedMindmaps.set(key,(mountedMindmaps.get(key)??0)+1);return()=>{const n=(mountedMindmaps.get(key)??1)-1;if(n)mountedMindmaps.set(key,n);else mountedMindmaps.delete(key)}},[path])
  const [loaded,setLoaded]=useState<LoadedPair>()
  const [error,setError]=useState('')
  const [storeWarning,setStoreWarning]=useState('')
  const [reload,setReload]=useState(0)
  const [generation,setGeneration]=useState(0)
  const active=useRef<LoadedPair|undefined>()
  const status=useRef({dirty:false,editing:false,saving:false})
  const explicit=useRef(false)
  const lastReported=useRef('')
  const report=useCallback<NonNullable<MindmapPanelProps['onEditorStatus']>>(s=>{
    status.current=s
    const value=sidebarToolbarState(s)
    const key=JSON.stringify(value)
    if(lastReported.current!==key){lastReported.current=key;onToolbarState?.(value)}
  },[onToolbarState])
  const openLink = useCallback(async (target: string) => {
    await readMarkdown(service, scope, target)
    service.openFile(scope, target)
  }, [service, scope.sessionId, scope.cwd])
  useEffect(()=>{
    const controller=new AbortController()
    const forced=explicit.current;explicit.current=false
    if(!forced&&(status.current.dirty||status.current.editing||status.current.saving))return
    setError('')
    void (async()=>{
      const io=pairIO(service,scope,path)
      const md=await readVersioned(service,scope,path,controller.signal)
      const side=await readCompanion(service,scope,sidecarPath(path),controller.signal)
      if(controller.signal.aborted||status.current.dirty||(!forced&&(status.current.editing||status.current.saving)))return
      const prior=active.current
      if(!forced&&(prior?.store?.matchesDisk(md,side)||prior?.legacyStore&&prior.legacyStore.content===md.content&&!side))return
      const legacy=hasInlineMindmap(md.content)
      if(legacy&&side){
        const staged=parseSidecar(side.content)
        if(!staged.pending||staged.current.fingerprint!==sourceFingerprint(md.content))throw Error('File chứa cấu hình inline và JSON khác. Không tự ghi đè.')
      }
      const store=legacy?undefined:new PairStore(io,md,side)
      const legacyStore=legacy&&!side?new LegacyStore({read:()=>io.readMarkdown(),write:(text,mtime)=>io.writeMarkdown(text,mtime)},md,async()=>{if(await io.readSidecar())throw Error('Có JSON đi kèm; nạp lại trước khi lưu hoặc chuyển đổi.')}):undefined
      if(!controller.signal.aborted){const next={store,legacyStore,legacy,md,side,io};active.current=next;setStoreWarning(store?.warning??'');setLoaded(next);setGeneration(v=>v+1)}
    })().catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:String(e))})
    return()=>controller.abort()
  },[service,scope.sessionId,scope.cwd,path,content,mtimeMs,reload])
  if(error&&!loaded)return h('div',{role:'alert'},h('p',null,'Không thể mở cặp Mindmap: '+error),h('button',{onClick:()=>setReload(v=>v+1)},'Thử lại'),h(MindmapPanel,{key:path+':readonly',path,content,onOpenLink:openLink}))
  if(!loaded)return h('p',{role:'status'},'Đang đọc Markdown và JSON…')
  const {store,legacyStore,md,side,io}=loaded
  const reloadPair=()=>{explicit.current=true;setReload(v=>v+1)}
  const migrate=async(virtual:string,expected:number)=>{
    const current=legacyStore?{content:legacyStore.content,mtimeMs:legacyStore.mtimeMs}:md
    if(current.mtimeMs!==expected)throw Error('Phiên bản bản nháp đã thay đổi; nạp lại trước khi chuyển đổi.')
    await migratePair(io,current,virtual,side)
    reloadPair()
  }
  return h(MindmapPanel,{key:path+':'+generation,path,content:store?.content??md.content,mtimeMs:store?.mtimeMs??md.mtimeMs,
    sidecarMode:Boolean(store),onEditorStatus:report,storageWarning:error||storeWarning||(side&&!store?'Có chuyển đổi dang dở; chọn Tách cấu hình để tiếp tục.':undefined),
    onReload:reloadPair,onOpenLink:openLink,
    onSave:store?async(draft,expected)=>{const stamp=await store.save(draft,expected);setStoreWarning(store.warning??'');return stamp}:legacyStore?(draft,expected)=>legacyStore.save(draft,expected):undefined,
    onPersistState:store?async(patch,expected)=>{const value=await store.persist(patch,expected);setStoreWarning(store.warning??'');return value}:legacyStore?(patch,expected)=>legacyStore.persist(patch,expected):undefined,
    onMigrate:store?undefined:migrate})
}
export function registerBetterSidebar(ctx: Context): void {
  ctx.effect(() => {
    const seat = ctx.inject(['betterSidebar'], scope => {
      const service = (scope as unknown as { betterSidebar?: BetterSidebarService }).betterSidebar
      return service ? registerSidebar(service) : undefined
    })
    return () => { void seat.dispose() }
  }, 'dsh-mindmap: optional Better Sidebar integration')
}
/** Manual Open with / file action mode: reads the same session-scoped file. */
export function ManualMindmap(props: { path: string; scope: Scope; service: BetterSidebarService }) {
  const { path, scope, service } = props
  const [reload, setReload] = useState(0)
  const [data, setData] = useState<ReadResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    void readMarkdown(service, scope, path, controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result) })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [service, scope.sessionId, scope.cwd, path, reload])

  if (loading) return h('p', { role: 'status' }, 'Đang mở Markdown…')
  if (error) return h('p', { role: 'alert' }, 'Không thể đọc file: ' + error)
  if (data?.kind !== 'text') return h('p', { role: 'status' }, 'File quá lớn hoặc không phải văn bản để hiển thị dưới dạng Mindmap.')
  return h(SidebarMindmap, {
    key: path + ':' + reload,
    path, scope, service, content: data.content, mtimeMs: data.mtimeMs,
    onReload: () => setReload(v => v + 1),
  })
}

export function registerSidebar(service: BetterSidebarService): () => void {
    const disposers: Array<() => void> = []
    // Ephemeral, session-scoped selection; never a third workspace file.
    const pairClipboard=new Map<string,string>()
    const viewer = (props: FileViewerProps) => {
      if (props.largeFile || props.content === undefined) {
        return h('p', { role: 'status' }, 'File này không thể mở thành sơ đồ (quá lớn hoặc không phải văn bản).')
      }
      return h(SidebarMindmap, {
        key: props.scope.sessionId+':'+props.path,
        path: props.path,
        scope: props.scope,
        service,
        content: props.content,
        mtimeMs: props.mtimeMs,onToolbarState:props.onToolbarState,
        ...(props.onReload ? { onReload: props.onReload } : {}),
      })
    }

    // Better Sidebar may choose the viewer BEFORE it has any bytes to
    // sniff. Claim .md by extension, then delegate non-Markmap files
    // to the original Markdown viewer with its original viewerId.
    // This preserves the original editor, toolbar and save behavior.
    const SmartViewer = (props: FileViewerProps) => {
      const identity=JSON.stringify([props.scope.sessionId,props.scope.cwd,props.path])
      const explicit=!props.largeFile&&props.content!==undefined&&shouldAutoOpenMindmap(props.path,props.content)
      // Once a mounted viewer has opted into Mindmap, retain its identity on
      // host content updates. SidebarMindmap owns the dirty/reload conflict
      // guard; switching back to Markdown during an edit would discard it.
      const recognized=useRef<{identity:string;match:boolean}>({identity,match:false})
      if(recognized.current.identity!==identity)recognized.current={identity,match:false}
      if(explicit)recognized.current.match=true
      const [checked,setChecked]=useState<{identity:string;match:boolean}>()
      const known=checked?.identity===identity
      if(known&&checked.match)recognized.current.match=true
      const probe=!recognized.current.match&&!known&&!props.largeFile&&props.content!==undefined&&isMarkdownPath(props.path)
      useEffect(()=>{
        if(!probe||props.content===undefined)return
        const controller=new AbortController(),content=props.content,path=props.path
        void readCompanion(service,props.scope,sidecarPath(path),controller.signal).then(side=>{
          if(!controller.signal.aborted)setChecked({identity,match:!!side&&matchingMindmapCompanion(content,side.content)})
        }).catch(()=>{if(!controller.signal.aborted)setChecked({identity,match:false})})
        return()=>controller.abort()
      },[probe,identity,props.content])
      if(recognized.current.match)return viewer(props)
      if(probe)return h('p',{role:'status'},'Đang kiểm tra cấu hình Mindmap…')
      const fallback = service.getFileViewers().find(item =>
        item.id === 'markdown' && service.isViewerEnabled(item.id),
      ) ?? service.getFileViewers().find(item =>
        item.id === 'code' && service.isViewerEnabled(item.id),
      )
      if (fallback) {
        return h(fallback.component, { ...props, viewerId: fallback.id })
      }
      return h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } },
        props.content ?? 'Không có trình xem Markdown khả dụng.')
    }

    const open = (path: string, sessionId: string) => {
      service.openTab({
        type: TAB,
        id: TAB + ':' + path,
        title: 'Mindmap: ' + fileName(path),
        path,
      }, { sessionId })
    }

    try {
      // Extension-based routing guarantees a loaded text body even when
      // Better Sidebar initially chooses the viewer without sniff bytes.
      // smartViewer then delegates regular Markdown to the exact original
      // markdown/code component, instead of rendering it as a mindmap.
      disposers.push(service.registerFileViewer({
        id: 'dsh-mindmap:auto',
        title: 'Markdown / Mindmap',
        priority: 100,
        exts: ['md', 'markdown'],
        fetchStrategy: 'fsRead',
        component: SmartViewer,
      }))

      // Lower priority than the built-in Markdown viewer: only a deliberate
      // Open With selection uses it for unmarked .md / .markdown documents.
      disposers.push(service.registerFileViewer({
        id: 'dsh-mindmap:manual',
        title: 'Mindmap',
        priority: -20,
        exts: ['md', 'markdown'],
        fetchStrategy: 'fsRead',
        component: viewer,
      }))

      // Dedicated path tab supports an explicit file-tree action even in
      // Better Sidebar versions/skins that do not list extension viewers in
      // their Open With submenu.
      disposers.push(service.registerTab({
        id: TAB,
        title: 'Mindmap',
        description: 'Xem file Markdown dưới dạng sơ đồ tư duy tương tác',
        icon: markmapIcon,
        hidden: true,
        dedupeKey: tab => tab.path,
        component: (props: TabComponentProps) =>
          props.tab.path
            ? h(ManualMindmap, {
                key: props.tab.path,
                path: props.tab.path,
                scope: props.scope,
                service,
              })
            : h('p', null, 'Chọn một file Markdown trong Files để xem Mindmap.'),
      }))

      disposers.push(service.registerFileAction({
        id: 'dsh-mindmap:view-file',
        label: 'View as Mindmap',
        icon: markmapIcon,
        order: 40,
        when: row => !row.isDir && Boolean(row.sessionId) && isMarkdownPath(row.path),
        run: row => {
          if (!row.sessionId) return
          open(row.path, row.sessionId)
        },
      }))

      disposers.push(service.registerFileAction({
        id:'dsh-mindmap:new-pair',label:'Tạo Mindmap',order:41,dirs:true,
        when:row=>row.isDir&&Boolean(row.sessionId),
        run:async row=>{if(!row.sessionId)return;const value=window.prompt('Tên Mindmap mới','Mindmap');if(value===null)return
          const path=joinPath(row.path,requestedName(value));const pair=splitMindmap(hydrateSidecar('# Mindmap\n'));await createNewPair(service,{sessionId:row.sessionId},path,pair.markdown,serializeSidecar({version:1,current:pair.record}));open(path,row.sessionId)}
      }))
      disposers.push(service.registerFileAction({
        id:'dsh-mindmap:copy-pair',label:'Sao chép cặp Mindmap',order:42,
        when:row=>!row.isDir&&Boolean(row.sessionId)&&/\.mindmap\.(md|markdown)$/i.test(row.path),
        run:async row=>{if(!row.sessionId)return;const value=window.prompt('Tên bản sao (cùng thư mục)',fileName(row.path).replace(/\.mindmap\.(md|markdown)$/i,'')+' copy');if(value===null)return
          const path=joinPath(splitPath(row.path).dir,requestedName(value));await copyMindmapPair(service,{sessionId:row.sessionId},row.path,path);open(path,row.sessionId)}
      }))

      disposers.push(service.registerFileAction({
        id:'dsh-mindmap:inspect-pair',label:'Kiểm tra / khôi phục JSON Mindmap',order:43,
        when:row=>!row.isDir&&Boolean(row.sessionId)&&/\.mindmap\.(md|markdown)$/i.test(row.path),
        run:async row=>{
          if(!row.sessionId)return
          const io=pairIO(service,{sessionId:row.sessionId},row.path)
          const md=await io.readMarkdown(),side=await io.readSidecar()
          if(!side){window.alert('Chưa có JSON đi kèm. Mindmap có thể tạo JSON khi lưu cấu hình; không thể phục hồi quan hệ đã mất nếu không có bản sao.');return}
          if(side.content===''){
            if(hasInlineMindmap(md.content)){window.alert('JSON rỗng nhưng Markdown có cấu hình cũ. Giữ cả hai và xử lý thủ công.');return}
            if(window.confirm('JSON rỗng. Tạo lại cấu hình mặc định từ Markdown hiện tại? Không thể khôi phục quan hệ đã mất.')){
              await recoverEmptySidecar(io,md,side)
              window.alert('Đã tạo lại JSON. Mở lại Mindmap để kiểm tra.')
            }
            return
          }
          const file=parseSidecar(side.content),selected=selectSidecar(file,md.content)
          window.alert(selected.changed?'Markdown và JSON khác phiên bản. Mở Mindmap để kiểm tra quan hệ; không tự ghép ID.':file.pending?'Cặp tệp khớp bản ghi chuyển tiếp. Mở Mindmap và lưu hợp lệ để hoàn tất.':'Markdown và JSON khớp phiên bản.')
        }
      }))
      disposers.push(service.registerFileAction({
        id:'dsh-mindmap:inspect-orphan',label:'Kiểm tra Markdown đi kèm',order:44,
        when:row=>!row.isDir&&Boolean(row.sessionId)&&/\.mindmap\.json$/i.test(row.path),
        run:async row=>{
          if(!row.sessionId)return
          const scope={sessionId:row.sessionId}
          // A plain Markdown companion and a compound suffix may be ambiguous.
          const candidates=companionCandidates(row.path)
          const matches:string[]=[]
          for(const path of candidates)if(await readCompanion(service,scope,path))matches.push(path)
          window.alert(matches.length?'Markdown có thể đi kèm:\n'+matches.join('\n')+'\nKhông tự ghép hoặc di chuyển file.':'Không tìm thấy Markdown đi kèm theo quy ước tên. Giữ JSON để phục hồi thủ công; không tự xóa.')
        }
      }))

    disposers.push(service.registerFileAction({
        id:'dsh-mindmap:restore-backup',label:'Khôi phục JSON từ bản sao',order:45,
        when:row=>!row.isDir&&Boolean(row.sessionId)&&isMarkdownPath(row.path),
        run:async row=>{
          if(!row.sessionId)return
          const scope={sessionId:row.sessionId},io=pairIO(service,scope,row.path)
          const md=await io.readMarkdown(),side=await io.readSidecar()
          if(side&&side.content!=='')throw Error('JSON đã có dữ liệu; không ghi đè.')
          const name=window.prompt('Tên file JSON bản sao trong cùng thư mục (không ghi đè file có dữ liệu)')
          if(name===null)return
          const trimmed=name.trim()
          if(!trimmed||!/^.+\.json$/i.test(trimmed)||/[\\/:*?"<>|]/.test(trimmed))throw Error('Chỉ nhập tên file JSON trong cùng thư mục.')
          const backupPath=joinPath(splitPath(row.path).dir,trimmed)
          const backup=await readVersioned(service,scope,backupPath)
          const selected=selectSidecar(parseSidecar(backup.content),md.content)
          if(selected.changed)throw Error('Bản sao JSON không khớp Markdown.')
          if(!window.confirm('Khôi phục cấu hình từ '+trimmed+' vào cặp Mindmap hiện tại? Không sửa Markdown hoặc bản sao.'))return
          await restoreSidecarBackup(io,md,backup.content,side)
          window.alert('Đã khôi phục JSON; mở lại Mindmap để kiểm tra.')
        }
      }))
    disposers.push(service.registerFileAction({
        id:'dsh-mindmap:scan-pairs',label:'Quét cặp Mindmap trong thư mục',order:46,dirs:true,
        when:row=>row.isDir&&Boolean(row.sessionId),
        run:async row=>{
          if(!row.sessionId)return
          const scope={sessionId:row.sessionId}
          if(!window.confirm('Quét tên các file Mindmap trong thư mục đã chọn và các thư mục con? Không đọc nội dung hoặc sửa file.'))return
          const report=await scanPairNames(row.path,async path=>{
            const response=await fetch(service.hostRouteUrl('sidebar/api/fs.tree'),{
              method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(routePayload(scope,path))
            })
            return readEnvelope<PairListing>(response)
          })
          const labels={missing:'Chưa có JSON (có thể chưa từng lưu)',orphan:'JSON không thấy MD',ambiguous:'Tên cặp chưa rõ'}
          const lines=report.issues.slice(0,25).map(i=>labels[i.kind]+': '+i.path)
          const omitted=report.issues.length-lines.length
          window.alert(['Đã kiểm tra '+report.directories+' thư mục, '+report.files+' file.',report.incomplete?'Kết quả KHÔNG đầy đủ: giới hạn quét, liên kết mềm hoặc lỗi đọc.':'Danh sách tên đầy đủ trong phạm vi quét.',report.skippedLinks?'Bỏ qua '+report.skippedLinks+' liên kết mềm/lỗi.':'',report.issues.length+' trường hợp cần kiểm tra thủ công.',...lines,omitted?'Còn '+omitted+' trường hợp chưa hiển thị; quét thư mục con.':'',...report.errors.slice(0,3),'Không xóa hoặc thay đổi file nào.'].filter(Boolean).join('\n'))
        }
      }))
    disposers.push(service.registerFileAction({
        id:'dsh-mindmap:copy-to-folder-source',label:'Chọn cặp Mindmap để sao chép',order:47,
        when:row=>!row.isDir&&Boolean(row.sessionId)&&/\.mindmap\.(md|markdown)$/i.test(row.path),
        run:row=>{
          if(!row.sessionId)return
          if(pairClipboard.size>=32&&!pairClipboard.has(row.sessionId))pairClipboard.delete(pairClipboard.keys().next().value!)
          pairClipboard.set(row.sessionId,row.path)
          window.alert('Đã chọn '+fileName(row.path)+'. Mở menu thư mục đích và chọn Dán cặp Mindmap. Chỉ sao chép bản đã lưu.')
        }
      }))
      disposers.push(service.registerFileAction({
        id:'dsh-mindmap:paste-pair',label:'Dán cặp Mindmap',order:48,dirs:true,
        when:row=>row.isDir&&Boolean(row.sessionId)&&pairClipboard.has(row.sessionId!),
        run:async row=>{
          if(!row.sessionId)return
          const source=pairClipboard.get(row.sessionId);if(!source)return
          const value=window.prompt('Tên bản sao tại thư mục đích (giữ nguyên cặp nguồn)',fileName(source))
          if(value===null)return
          const target=joinPath(row.path,requestedName(value))
          await copyMindmapPair(service,{sessionId:row.sessionId},source,target)
          pairClipboard.delete(row.sessionId)
          open(target,row.sessionId)
        }
      }))
    let batchRunning=false
    disposers.push(service.registerFileAction({
      id:'dsh-mindmap:migrate-folder',label:'Chuyển đổi Mindmap cũ sang MD + JSON',order:49,dirs:true,
      when:row=>row.isDir&&Boolean(row.sessionId),
      run:async row=>{
        if(!row.sessionId||batchRunning)return
        if(!window.confirm('Quét Mindmap cũ trong thư mục này và các thư mục con? Hãy lưu và đóng các tab đang chỉnh sửa. Chưa ghi file ở bước quét.'))return
        batchRunning=true
        try{
          const scope={sessionId:row.sessionId},io=(path:string)=>pairIO(service,scope,path)
          const plan=await planBatchMigration(row.path,async path=>{
            const response=await fetch(service.hostRouteUrl('sidebar/api/fs.tree'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(routePayload(scope,path))})
            return readEnvelope<PairListing>(response)
          },io,isMindmapOpen)
          const notes=[plan.incomplete?'Phạm vi quét chưa đầy đủ; chỉ xử lý danh sách dưới đây.':'Đã quét phạm vi cho phép.',plan.skipped.length+' mục bỏ qua.',...migrationSkipSummary(plan.skipped)]
          if(!plan.ready.length){window.alert(['Không có Mindmap cũ đủ điều kiện.',...notes].join('\n'));return}
          if(!window.confirm(['Có '+plan.ready.length+' Mindmap đủ điều kiện chuyển đổi:',...plan.ready.map(x=>x.path),...notes,'Tải bản sao lưu nội dung gốc trước khi tiếp tục?'].join('\n')))return
          const url=URL.createObjectURL(new Blob([migrationBackup(plan)],{type:'application/json;charset=utf-8'}))
          const a=document.createElement('a');a.href=url;a.download='dsh-mindmap-legacy-backup-'+Date.now()+'.json'
          document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000)
          if(!window.confirm('Kiểm tra đã tải và giữ file sao lưu JSON chứa nội dung Markdown gốc của '+plan.ready.length+' file. Xác nhận chuyển đổi các file đã liệt kê? Không ghi đè JSON hiện có.'))return
          const result=await executeBatchMigration(plan,io,isMindmapOpen)
          window.alert(['Đã chuyển đổi '+result.converted.length+'/'+plan.ready.length+' Mindmap.',...result.converted,result.failed?'Dừng tại '+result.failed.path+': '+result.failed.reason:'',result.failed?'Giữ bản sao lưu; kiểm tra cặp file lỗi trước khi thử lại.':'',result.remaining.length?'Chưa xử lý '+result.remaining.length+' file còn lại.':'','Mở lại các file để kiểm tra.'].filter(Boolean).join('\n'))
        }finally{batchRunning=false}
      }
    }))
    disposers.push(service.registerTabAction({
        id: 'dsh-mindmap:view-tab',
        label: 'Mindmap',
        title: 'Mở file này trong Mindmap',
        icon: markmapIcon,
        order: 40,
        when: tab => !tab.isDir && tab.tabType === 'editor' && isMarkdownPath(tab.path),
        run: tab => open(tab.path, tab.sessionId),
      }))
    } catch (error) {
      disposers.reverse().forEach(dispose => dispose())
      throw error
    }

    return () => { disposers.reverse().forEach(dispose => dispose()) }
}
