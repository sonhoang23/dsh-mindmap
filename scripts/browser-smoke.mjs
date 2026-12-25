// Browser regression on the actual built client; a small public-registration
// fixture substitutes for DSH. This is not a live DSH/device acceptance test.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const deps=process.env.MINDMAP_BROWSER_DEPS
if(!deps)throw Error('Set MINDMAP_BROWSER_DEPS to a directory containing pinned Playwright and React packages.')
const require=createRequire(resolve(deps,'package.json'))
const { chromium }=require('playwright')
const files=new Map()
// UMD files are not package-exported; resolve relative to package entry.
files.set('/react.js',resolve(require.resolve('react'),'../umd/react.development.js'))
files.set('/react-dom.js',resolve(require.resolve('react-dom'),'../umd/react-dom.development.js'))
files.set('/client.js',resolve('lib/client.js'))
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden;font:14px sans-serif}</style></head><body><div id="root"></div><script src="/react.js"></script><script src="/react-dom.js"></script><script>window.__ModuleLoader__={load(entry){window.plugin=entry.factory(name=>{if(name==="react")return React;if(name==="react/jsx-runtime")return {jsx:React.createElement,jsxs:React.createElement,Fragment:React.Fragment};throw Error("Unexpected external "+name)})}}</script><script src="/client.js"></script></body></html>'
const server=createServer(async(req,res)=>{
  try{
    if(req.url==='/'){res.setHeader('content-type','text/html; charset=utf-8');res.end(html);return}
    const path=files.get(req.url)
    if(!path){res.statusCode=404;res.end();return}
    res.setHeader('content-type','text/javascript; charset=utf-8');res.end(await readFile(path))
  }catch(e){res.statusCode=500;res.end(String(e))}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))

// Better Sidebar integration fixture: public viewer registration + session-
// scoped JSON envelopes and CAS write semantics, without a real DSH host.
async function testIntegrated(browser,url){
  const context=await browser.newContext({viewport:{width:1200,height:800}})
  const page=await context.newPage()
  page.setDefaultTimeout(12000)
  const path='/workspace/demo.mindmap.md',companion='/workspace/demo.mindmap.json'
  const initial='# Root\n## A\n## B\n'
  let tick=1
  const disk=new Map([[path,{content:initial,mtimeMs:tick}]])
  const writes=[],errors=[]
  const state=(p)=>disk.get(p)
  const ok=(value)=>({ok:true,value}),fail=(code,message)=>({ok:false,error:{code,message}})
  await page.route('**/sidebar/**',async route=>{
    const request=route.request(),u=new URL(request.url())
    let payload
    if(u.pathname.endsWith('/api/fs.read')){
      payload=request.postDataJSON()
      const file=state(payload.path)
      await route.fulfill({status:file?200:400,json:file?ok({kind:'text',size:Buffer.byteLength(file.content),...file}):fail('fs-error','File not found: "'+payload.path+'"')})
    }else if(u.pathname.endsWith('/api/fs.tree')){
      payload=request.postDataJSON()
      const dir=payload.path
      const prefix=dir.replace(/\/$/,'')+'/'
      const rows=new Map()
      for(const target of disk.keys())if(target.startsWith(prefix)){
        const name=target.slice(prefix.length).split('/')[0]
        if(name)rows.set(name,{name,path:prefix+name,isDir:target.slice(prefix.length).includes('/'),isSymlink:false,broken:false})
      }
      await route.fulfill({json:ok({path:dir,entries:[...rows.values()],truncated:false})})
    }else if(u.pathname.endsWith('/api/fs.createFile')){
      payload=request.postDataJSON()
      const target=payload.path+'/'+payload.name
      if(state(target)){await route.fulfill({status:400,json:fail('fs-error','exists')});return}
      disk.set(target,{content:'',mtimeMs:++tick})
      await route.fulfill({json:ok({path:target})})
    }else if(u.pathname.endsWith('/write')){
      const target=u.searchParams.get('path'),old=state(target),expected=Number(u.searchParams.get('expectedMtimeMs'))
      if(!old||old.mtimeMs!==expected){await route.fulfill({status:409,json:fail('fs-conflict','File changed')});return}
      const file={content:request.postData(),mtimeMs:++tick}
      disk.set(target,file);writes.push(target)
      await route.fulfill({json:ok({ok:true,mtimeMs:file.mtimeMs})})
    }else await route.fulfill({status:404,json:fail('unsupported','Unexpected route '+u.pathname)})
  })
  try{
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url)
    await page.evaluate(({path,initial})=>{
      const components={},viewers={},actions={},dispose=()=>{},slots={inject:(_name,fn)=>fn(),register:(d,c)=>{components[d.key]=c;return dispose}}
      const betterSidebar={
        hostRouteUrl:route=>new URL(route,location.href).href,
        registerFileViewer:d=>{viewers[d.id]=d;return dispose},
        registerFileAction:d=>{actions[d.id]=d;return dispose},registerTabAction:()=>dispose,registerTab:()=>dispose,
        getFileViewers:()=>[],isViewerEnabled:()=>true,
        openFile:()=>{},openTab:()=>{},
      }
      const scope={slots,documentPreviews:{register:()=>dispose},sidebarRightTabs:{register:()=>dispose},effect:fn=>fn(),betterSidebar}
      const ctx={effect:fn=>fn(),inject:(_keys,fn)=>{fn(scope);return {dispose}}}
      window.plugin.apply(ctx)
      const viewer=viewers['dsh-mindmap:auto']
      if(!viewer)throw Error('Better Sidebar viewer missing')
      const root=ReactDOM.createRoot(document.getElementById('root'))
      window.toolbarStatus=[]
      window.fixtureAction=(id,row)=>actions[id].run({...row,sessionId:'browser',root:'/workspace',fail:m=>{throw Error(m)}})
      window.mountIntegrated=(body,mtimeMs,generation,filePath=path)=>root.render(React.createElement(viewer.component,{key:generation,path:filePath,content:body,mtimeMs,scope:{sessionId:'browser'},onToolbarState:s=>window.toolbarStatus.push(s)}))
      window.mountIntegrated(initial,1,1)
    },{path,initial})
    await page.waitForFunction(()=>document.querySelector('markmap-view')?.mm?.result?.layout?.byId?.size===3)
    await page.getByRole('button',{name:'Markdown',exact:true}).click()
    const editor=page.getByRole('textbox',{name:'Chỉnh sửa Markdown',exact:true})
    await editor.fill(initial+'## Saved via host\n')
    await page.getByRole('button',{name:'Lưu •',exact:true}).click()
    await page.waitForFunction(()=>window.toolbarStatus.some(s=>s.saveState==='saved'))
    assert(state(path).content.includes('Saved via host'),'Markdown written')
    assert(!/dshRelations:|markmap:/.test(state(path).content),'clean Markdown')
    assert.equal(JSON.parse(state(companion).content).version,1)
    assert(writes.includes(companion)&&writes.includes(path),'both files saved')
    const saved={...state(path)}
    // Invoke the registered public menu descriptors against the same routed
    // host fixture. This tests the actual integration callbacks, not host UI.
    const messages=[]
    page.on('dialog',async d=>{
      messages.push(d.message())
      if(d.type()==='prompt')await d.accept(d.message().includes('JSON bản sao')?'backup.json':'copied.mindmap.md')
      else await d.accept()
    })
    const action=(id,path,isDir=false)=>page.evaluate(({id,path,isDir})=>window.fixtureAction('dsh-mindmap:'+id,{path,isDir}),{id,path,isDir})
    await action('copy-to-folder-source',path)
    await action('paste-pair','/workspace/sub',true)
    assert.equal(state('/workspace/sub/copied.mindmap.md').content,saved.content)
    assert.equal(state('/workspace/sub/copied.mindmap.json').content,state(companion).content)
    disk.set('/workspace/restore.mindmap.md',{content:saved.content,mtimeMs:++tick})
    disk.set('/workspace/backup.json',{content:state(companion).content,mtimeMs:++tick})
    await action('restore-backup','/workspace/restore.mindmap.md')
    assert.equal(state('/workspace/restore.mindmap.json').content,state(companion).content)
    disk.set('/workspace/orphan.mindmap.json',{content:state(companion).content,mtimeMs:++tick})
    disk.set('/workspace/lazy.mindmap.md',{content:'# Lazy\n',mtimeMs:++tick})
    const scanWrites=writes.length
    await action('scan-pairs','/workspace',true)
    assert(messages.some(m=>m.includes('orphan.mindmap.json')&&m.includes('lazy.mindmap.md')),'scan found both name issues')
    assert.equal(writes.length,scanWrites,'scan never writes')
    console.log('Browser simulated Better Sidebar pair copy, backup restoration and read-only subtree scan passed')
    // Batch conversion runs through registered folder action, including actual backup download.
    const legacy='---\nmarkmap: true\n---\n# Legacy\n## Item\n'
    disk.set('/workspace/legacy/a.md',{content:legacy,mtimeMs:++tick})
    disk.set('/workspace/legacy/sub/b.mindmap.md',{content:legacy,mtimeMs:++tick})
    disk.set('/workspace/legacy/ordinary.md',{content:'# Ordinary\n',mtimeMs:++tick})
    const [backup]=await Promise.all([page.waitForEvent('download'),action('migrate-folder','/workspace/legacy',true)])
    const backupData=JSON.parse(await readFile(await backup.path(),'utf8'))
    assert.equal(backupData.files.length,2);assert.equal(backupData.files[0].content,legacy)
    assert.equal(state('/workspace/legacy/a.md').content,'# Legacy\n## Item\n')
    assert.equal(JSON.parse(state('/workspace/legacy/a.md.mindmap.json').content).version,1)
    assert.equal(state('/workspace/legacy/ordinary.md').content,'# Ordinary\n')
    assert(!state('/workspace/legacy/ordinary.md.mindmap.json'))
    const migrated=state('/workspace/legacy/a.md')
    await page.evaluate(({content,mtimeMs})=>window.mountIntegrated(content,mtimeMs,'legacy','/workspace/legacy/a.md'),migrated)
    await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('# Legacy'))
    await page.getByRole('button',{name:'Markdown',exact:true}).click()
    await editor.fill(migrated.content+'## Local legacy draft\n')
    const foreign={content:migrated.content+'## External\n',mtimeMs:++tick}
    disk.set('/workspace/legacy/a.md',foreign)
    await page.evaluate(({content,mtimeMs})=>window.mountIntegrated(content,mtimeMs,'legacy','/workspace/legacy/a.md'),foreign)
    await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Chỉnh sửa Markdown"]')?.value?.includes('Local legacy draft'))
    // Restore the test fixture without mutating the real user workspace.
    disk.set('/workspace/legacy/a.md',migrated)
    console.log('P21 batch migration, downloaded backup, plain Markdown reopen and draft protection passed')
    // Reopen from disk, then mutate the actual backing MD behind a dirty draft.
    await page.evaluate(({content,mtimeMs})=>window.mountIntegrated(content,mtimeMs,2),saved)
    await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Saved via host'))
    const startStatus=await page.evaluate(()=>window.toolbarStatus.length)
    const configWrites=writes.length
    await page.getByRole('combobox',{name:'Bố cục sơ đồ',exact:true}).selectOption('two-sided')
    await page.waitForFunction(start=>{
      const slice=window.toolbarStatus.slice(start)
      return slice.some(s=>s.dirty===true)&&slice.at(-1)?.dirty===false
    },startStatus)
    assert(await page.evaluate(start=>!window.toolbarStatus.slice(start).some(s=>s.saveState==='saved'),startStatus),'preview autosave suppresses saved state to avoid tab reload')
    assert.equal(state(path).content,saved.content)
    assert(writes.length>configWrites&&writes.slice(configWrites).every(x=>x===companion),'configuration-only writes touch JSON only')
    assert.equal(JSON.parse(state(companion).content).current.appearance.layout,'two-sided')
    await page.getByRole('button',{name:'Markdown',exact:true}).click()
    await editor.fill(saved.content+'## Local draft\n')
    assert(await page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented}),'dirty draft guards unload')
    const external=saved.content+'## External change\n'
    disk.set(path,{content:external,mtimeMs:++tick})
    const before=writes.length
    await page.getByRole('button',{name:'Lưu •',exact:true}).click()
    await page.getByText(/Không thể lưu:.*thay đổi bên ngoài/).waitFor()
    assert.equal(await editor.inputValue(),saved.content+'## Local draft\n')
    assert.equal(state(path).content,external)
    assert.equal(writes.length,before,'no write on conflict')
    assert.deepEqual(errors,[])
    console.log('Browser simulated Better Sidebar save, reopen and conflict draft protection passed')
  }finally{await context.close()}
}

let browser
try{
  browser=await chromium.launch({headless:true})
  const source='# Root\n## Alpha\n## Beta\n## Gamma\n'
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1200,height:800},hasTouch:mobile,isMobile:mobile,acceptDownloads:true})
    const page=await context.newPage()
    page.setDefaultTimeout(12000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://127.0.0.1:'+server.address().port)
    await page.evaluate(source=>{
      const components={}
      const dispose=()=>{}
      const scope={
        slots:{inject:(_name,fn)=>fn(),register:(d,c)=>{components[d.key]=c;return dispose}},
        documentPreviews:{register:()=>dispose},
        sidebarRightTabs:{register:()=>dispose},
        effect:fn=>fn(),
      }
      const ctx={effect:fn=>fn(),inject:(keys,fn)=>{if(!keys.includes('betterSidebar'))fn(scope);return {dispose}}}
      window.plugin.apply(ctx)
      const Document=components['dsh-mindmap:document']
      if(!Document)throw Error('Native document was not registered')
      const root=ReactDOM.createRoot(document.getElementById('root'))
      window.mountNative=(body,name='test.mindmap.md')=>root.render(React.createElement(Document,{
        key:name,resourceAddress:'dsh-resource://file/session/browser/'+name,
        content:{kind:'bytes',data:new TextEncoder().encode(body)},
        useTabInfo:()=>({tab:{actions:{openResource:()=>{}}}}),
      }))
      window.mountNative(source)
    },source)
    await page.waitForFunction(()=>document.querySelector('markmap-view')?.mm?.result?.layout?.byId?.size>=4)
    const canvas=page.locator('markmap-view')
    assert((await canvas.boundingBox()).width>250,'usable canvas')
    if(!mobile){
      const beforeMarkdown=await page.evaluate(()=>document.querySelector('markmap-view')?.markdown)
      await page.getByRole('button',{name:'Tìm node',exact:true}).click()
      const readingSearch=page.getByRole('combobox',{name:'Tìm node theo tên hoặc nhánh',exact:true})
      await readingSearch.waitFor()
      await page.keyboard.press('Escape')
      await readingSearch.waitFor({state:'detached'})
      assert(await page.evaluate(()=>document.activeElement?.getAttribute('data-dsh-mm-picker-trigger')==='true'),'Escape restores focus to Reading picker trigger')
      await page.keyboard.press('/')
      await readingSearch.waitFor()
      await readingSearch.fill('root beta')
      await page.getByRole('option',{name:/Beta/}).waitFor()
      await readingSearch.press('Enter')
      await readingSearch.waitFor({state:'detached'})
      assert(await page.evaluate(()=>document.activeElement?.getAttribute('data-dsh-mm-picker-trigger')==='true'),'Enter pick restores focus to Reading picker trigger')
      const afterMarkdown=await page.evaluate(()=>document.querySelector('markmap-view')?.markdown)
      assert.equal(afterMarkdown,beforeMarkdown)
      assert(afterMarkdown?.endsWith(source))
    }
    await page.getByRole('button',{name:mobile?'Sửa node':'Chỉnh sửa node',exact:true}).click()
    const select=async(index)=>{
      const p=await page.evaluate(i=>{
        const mm=document.querySelector('markmap-view').mm
        const id=mm.tree.children[i].id
        const r=mm.screenRect(id)
        return {x:r.x+r.width/2,y:r.y+r.height/2}
      },index)
      if(mobile)await page.touchscreen.tap(p.x,p.y)
      else await page.mouse.click(p.x,p.y)
    }
    await select(0)
    await page.getByRole('group',{name:'Thao tác node đang chọn'}).waitFor()
    // Exercise the actual inline editor on both desktop and touch viewport.
    if(mobile)await page.getByRole('button',{name:'Sửa tên (F2)',exact:true}).tap()
    else{await canvas.focus();await page.keyboard.press('F2')}
    const label=page.locator('.dsh-mm-inline textarea')
    await label.waitFor()
    await label.fill('Alpha edited')
    if(mobile)await page.getByRole('button',{name:'Áp dụng',exact:true}).tap()
    else await label.press('Enter')
    await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Alpha edited'))
    assert.equal(await page.getByRole('button',{name:'Lưu Mindmap',exact:true}).count(),0)
    if(!mobile){
      // Create a sibling, remove it, undo and redo the deletion.
      await page.getByRole('button',{name:'Thêm cùng cấp (Enter)',exact:true}).click()
      await label.fill('Temporary sibling')
      await label.press('Enter')
      await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Temporary sibling'))
      await page.getByRole('button',{name:'Xóa node (Delete)',exact:true}).click()
      await page.waitForFunction(()=>!document.querySelector('markmap-view')?.markdown?.includes('Temporary sibling'))
      await page.getByRole('button',{name:'Hoàn tác',exact:true}).click()
      await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Temporary sibling'))
      await page.getByRole('button',{name:'Làm lại',exact:true}).click()
      await page.waitForFunction(()=>!document.querySelector('markmap-view')?.markdown?.includes('Temporary sibling'))
      // Select three branches and perform the real pointer drag to blank canvas.
      // Use a deterministic tree layout and actual marquee pointer gesture;
      // node toolbars can overlap another branch after undo/redo.
      await page.getByRole('combobox',{name:'Bố cục sơ đồ',exact:true}).selectOption('tree')
      await page.getByRole('button',{name:'Kéo vùng chọn',exact:true}).click()
      // Layout switches animate Fit. Compute pointer coordinates only once
      // the actual screen rectangles have settled, not on the first frame.
      await page.evaluate(async()=>{
        const mm=document.querySelector('markmap-view').mm
        let prior='',stable=0
        const deadline=performance.now()+5000
        while(performance.now()<deadline){
          await new Promise(r=>setTimeout(r,60))
          const next=JSON.stringify(mm.tree.children.map(n=>mm.screenRect(n.id)))
          stable=next===prior?stable+1:0;prior=next
          if(stable>=8)return
        }
        throw Error('Layout did not settle')
      })
      const area=await page.waitForFunction(()=>{
        const el=document.querySelector('markmap-view'),mm=el.mm
        const root=mm.screenRect(mm.tree.id),rs=mm.tree.children.map(n=>mm.screenRect(n.id))
        if(rs.length!==3||!root||rs.some(r=>!r))return false
        const x=Math.floor(Math.min(...rs.map(r=>r.x)))-8,y=Math.floor(Math.min(...rs.map(r=>r.y)))-8
        const right=Math.ceil(Math.max(...rs.map(r=>r.x+r.width)))+8,bottom=Math.ceil(Math.max(...rs.map(r=>r.y+r.height)))+8
        const start=document.elementFromPoint(x,y)
        if(x<=root.x+root.width||!start?.classList.contains('dsh-mm-marquee-layer'))return false
        return {x,y,right,bottom}
      }).then(h=>h.jsonValue())
      console.log('Settled marquee area',JSON.stringify(area))
      await page.mouse.move(area.x,area.y)
      await page.mouse.down()
      await page.mouse.move(area.right,area.bottom,{steps:12})
      await page.mouse.up()
      const port=page.getByRole('button',{name:'Kéo để hội tụ 3 node',exact:true}).first()
      try{await port.waitFor()}catch(error){
        console.error('Convergence selection diagnostic',JSON.stringify(await page.evaluate(()=>({multi:document.querySelector('[aria-label="Chọn nhiều node để hội tụ"]')?.textContent,marquee:document.querySelector('[aria-label="Kéo vùng chọn"]')?.getAttribute('aria-pressed'),ports:[...document.querySelectorAll('.dsh-mm-connect-port')].map(e=>({title:e.getAttribute('aria-label'),rect:e.getBoundingClientRect().toJSON()})),group:document.querySelector('[aria-label="Thao tác nhóm"]')?.textContent,rects:document.querySelector('markmap-view')?.mm?.tree?.children.map(n=>({id:n.id,rect:document.querySelector('markmap-view').mm.screenRect(n.id)}))}))))
        throw error
      }
      // Select a reachable port, not a port overlapped by the group toolbar.
      const from=await page.waitForFunction(()=>{
        for(const e of document.querySelectorAll('[aria-label="Kéo để hội tụ 3 node"]')){
          const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
          if(e.contains(document.elementFromPoint(x,y)))return b.toJSON()
        }
        return false
      }).then(h=>h.jsonValue())
      const to=await page.evaluate(()=>{
        const el=document.querySelector('markmap-view'),mm=el.mm,b=el.getBoundingClientRect()
        for(const y of [.35,.65,.5,.8])for(const x of [.2,.8,.3,.7,.5]){
          const point={x:b.left+x*b.width,y:b.top+y*b.height}
          if(document.elementFromPoint(point.x,point.y)===el&&!mm.hitAt(...mm.layoutPoint(point.x,point.y)))return point
        }
        return null
      })
      assert(from&&to,'find visible port and blank destination')
      await page.mouse.move(from.x+from.width/2,from.y+from.height/2)
      await page.mouse.down()
      await page.mouse.move(to.x,to.y,{steps:12})
      await page.mouse.up()
      const result=page.getByRole('textbox',{name:'Nội dung node mới',exact:true})
      await result.waitFor()
      await result.fill('Result from three')
      await result.press('Enter')
      await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Result from three'))
      const edges=page.locator('.dsh-mm-relation-overlay > g > g')
      await page.waitForFunction(()=>document.querySelectorAll('.dsh-mm-relation-overlay > g > g').length===3)
      assert.equal(await edges.count(),3)
      // P20: verify the actual result rectangle and bundled arrow, not only the edge count.
      await page.waitForFunction(()=>{
        const mm=document.querySelector('markmap-view')?.mm
        if(!mm?.result||mm.tree.children.length!==4)return false
        const sources=mm.tree.children.slice(0,3).map(n=>mm.result.layout.byId.get(n.id)?.rect)
        const target=mm.result.layout.byId.get(mm.tree.children[3].id)?.rect
        const paths=[...document.querySelectorAll('.dsh-mm-relation-overlay > g > g > path:first-child')]
        return target&&sources.every(r=>r&&target.x>r.x+r.width)&&paths.length===3&&paths.every(p=>p.getAttribute('d')?.includes(' L '))
      })
      console.log('P20 actual Tree convergence: result lies beyond sources and orthogonal paths render')
      await page.getByRole('button',{name:'Hoàn tác',exact:true}).click()
      await page.waitForFunction(()=>!document.querySelector('markmap-view')?.markdown?.includes('Result from three'))
      await page.getByRole('button',{name:'Làm lại',exact:true}).click()
      await page.waitForFunction(()=>document.querySelectorAll('.dsh-mm-relation-overlay > g > g').length===3)
      // Check actual downloaded copies, not internal virtual frontmatter.
      const downloads=[]
      const received=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Expected two pair downloads, received '+downloads.length)),12000)
        page.on('download',d=>{downloads.push(d);if(downloads.length===2){clearTimeout(timeout);resolve()}})
      })
      await page.getByRole('button',{name:'Xuất bản sao Markdown và JSON',exact:true}).click()
      await received
      const md=downloads.find(d=>d.suggestedFilename().endsWith('.md'))
      const json=downloads.find(d=>d.suggestedFilename().endsWith('.json'))
      assert(md&&json,'both pair files downloaded')
      const exported=await readFile(await md.path(),'utf8')
      assert(exported.includes('Result from three')&&!exported.includes('dshRelations:'),'clean Markdown export')
      const record=JSON.parse(await readFile(await json.path(),'utf8'))
      assert.equal(record.current.graph.edges.length,3)
      console.log('Browser desktop CRUD, undo/redo, pointer convergence, and two-file export passed')
      // Reopen the downloaded clean Markdown in a new document and import
      // its actual downloaded JSON through the public file picker.
      await page.evaluate(body=>window.mountNative(body,'reopened.mindmap.md'),exported)
      await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Result from three')&&!document.querySelector('.dsh-mm-relation-overlay'))
      await page.getByRole('button',{name:'Tùy chọn sơ đồ',exact:true}).click()
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Nhập JSON cấu hình',exact:true}).click()])
      await chooser.setFiles(await json.path())
      await page.waitForFunction(()=>document.querySelectorAll('.dsh-mm-relation-overlay > g > g').length===3)
      await page.getByRole('button',{name:'Vừa màn hình (cả đường nối)',exact:true}).click()
      await page.waitForFunction(()=>{
        const el=document.querySelector('markmap-view'),mm=el?.mm
        if(!mm?.result)return false
        const b=el.getBoundingClientRect()
        return [...mm.result.layout.byId.keys()].every(id=>{const r=mm.screenRect(id);return r&&r.x>=b.left-1&&r.y>=b.top-1&&r.x+r.width<=b.right+1&&r.y+r.height<=b.bottom+1})
      })
      console.log('Browser portable pair reopen/import and desktop Fit passed')
      await page.getByRole('combobox',{name:'Bố cục sơ đồ',exact:true}).selectOption('graph')
      await page.getByRole('button',{name:'Vừa màn hình (cả đường nối)',exact:true}).click()
      await page.waitForFunction(()=>{
        const overlay=document.querySelector('.dsh-mm-relation-overlay'),g=overlay?.querySelector('g'),b=overlay?.getBoundingClientRect(),r=g?.getBoundingClientRect()
        return b&&r&&r.width>0&&r.x>=b.left-2&&r.y>=b.top-2&&r.right<=b.right+2&&r.bottom<=b.bottom+2
      })
      console.log('Browser connected graph relation overlay fits viewport')
      // Observe rendering a large real Markdown document, without conflating
      // this wall-time sample with the pure graph rank benchmark.
      for(const count of [100,1000,1500]){
        const body='# Large\n'+Array.from({length:count},(_,i)=>'## Node '+i+'\n').join('')
        const start=performance.now()
        await page.evaluate(({body,count})=>window.mountNative(body,'large-'+count+'.mindmap.md'),{body,count})
        await page.waitForFunction(n=>document.querySelector('markmap-view')?.mm?.result?.layout?.byId?.size===n+1,count)
        console.log('Browser render sample',JSON.stringify({nodes:count+1,ms:Math.round(performance.now()-start)}))
      }
    }else{
      // Chromium touch input (not synthetic DOM mouse events): drag the
      // selected node's reachable connection port into empty canvas.
      const port=page.getByRole('button',{name:'Kéo để nối node',exact:true}).first()
      await port.waitFor()
      const points=await page.waitForFunction(()=>{
        const el=document.querySelector('markmap-view'),mm=el.mm,b=el.getBoundingClientRect()
        let from
        for(const e of document.querySelectorAll('[aria-label="Kéo để nối node"]')){
          const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
          if(e.contains(document.elementFromPoint(x,y))){from={x,y};break}
        }
        if(!from)return false
        for(const yy of [.4,.6,.7,.3])for(const xx of [.2,.8,.35,.65,.5]){
          const to={x:b.left+b.width*xx,y:b.top+b.height*yy}
          if(to.y>=b.top+120&&Math.hypot(to.x-from.x,to.y-from.y)>60&&document.elementFromPoint(to.x,to.y)===el&&!mm.hitAt(...mm.layoutPoint(to.x,to.y)))return {from,to}
        }
        return false
      }).then(h=>h.jsonValue())
      const cdp=await context.newCDPSession(page)
      const {from,to}=points
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:0}]})
      for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*i/12,y:from.y+(to.y-from.y)*i/12,id:0}]})
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await cdp.detach()
      const result=page.getByRole('textbox',{name:'Nội dung node mới',exact:true})
      await result.fill('Touch result')
      await page.getByRole('button',{name:'✓ Tạo',exact:true}).tap()
      try{
        await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Touch result')&&document.querySelectorAll('.dsh-mm-relation-overlay > g > g').length===1)
      }catch(error){
        console.error('Mobile touch creation diagnostic',JSON.stringify(await page.evaluate(()=>{
          const el=document.querySelector('markmap-view'),mm=el?.mm
          return {source:el?.markdown,feedback:[...document.querySelectorAll('.dsh-mindmap-feedback,[role="alert"],.dsh-mm-connect-new')].map(e=>e.textContent),input:document.querySelector('.dsh-mm-connect-new input')?.value,edges:document.querySelectorAll('.dsh-mm-relation-overlay > g > g').length,folded:[...(mm?.foldedIds??[])],visible:[...(mm?.result?.layout?.byId?.keys()??[])],layout:mm?.options?.layout,active:document.activeElement?.outerHTML?.slice(0,500)}
        })))
        throw error
      }
      await page.getByRole('button',{name:'Hoàn tác',exact:true}).tap()
      await page.waitForFunction(()=>!document.querySelector('markmap-view')?.markdown?.includes('Touch result'))
      console.log('Browser mobile touch port drag, create and undo passed')
    }
    assert.deepEqual(errors,[],'uncaught browser errors')
    console.log('Browser '+(mobile?'mobile touch viewport':'desktop')+' native fixture passed')
    await context.close()
  }
  await testIntegrated(browser,'http://127.0.0.1:'+server.address().port)
}finally{
  await browser?.close()
  await new Promise(resolve=>server.close(resolve))
}
