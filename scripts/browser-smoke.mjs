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
let browser
try{
  browser=await chromium.launch({headless:true})
  const source='# Root\n## Alpha\n## Beta\n## Gamma\n'
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1200,height:800},hasTouch:mobile,isMobile:mobile,acceptDownloads:true})
    const page=await context.newPage()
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
      ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Document,{
        resourceAddress:'dsh-resource://file/session/browser/test.mindmap.md',
        content:{kind:'bytes',data:new TextEncoder().encode(source)},
        useTabInfo:()=>({tab:{actions:{openResource:()=>{}}}}),
      }))
    },source)
    await page.waitForFunction(()=>document.querySelector('markmap-view')?.mm?.result?.layout?.byId?.size>=4)
    const canvas=page.locator('markmap-view')
    assert((await canvas.boundingBox()).width>250,'usable canvas')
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
    if(!mobile){
      // Scope F2 to the canvas; keyboard CRUD uses the same direct editor.
      await canvas.focus()
      await page.keyboard.press('F2')
      const label=page.locator('.dsh-mm-inline textarea')
      await label.waitFor()
      await label.fill('Alpha edited')
      await label.press('Enter')
      await page.waitForFunction(()=>document.querySelector('markmap-view')?.markdown?.includes('Alpha edited'))
      // Native browser context has no source-write permission.
      assert.equal(await page.getByRole('button',{name:'Lưu Mindmap',exact:true}).count(),0)
    }
    assert.deepEqual(errors,[],'uncaught browser errors')
    console.log('Browser '+(mobile?'mobile touch viewport':'desktop')+' native fixture passed')
    await context.close()
  }
}finally{
  await browser?.close()
  await new Promise(resolve=>server.close(resolve))
}
