const fs=require('node:fs'),path=require('node:path'),url=require('node:url')
const {once}=require('node:events')
const assert=require('node:assert/strict')
if(!process.argv[2])throw Error('Supply the packed directory after npm ci --omit=dev inside it')
const dir=path.resolve(process.cwd(),process.argv[2])
const root=path.resolve(process.cwd(),'test-output')
if(!dir.startsWith(root+path.sep)||!/^starter-[\w-]+$/.test(path.basename(dir)))throw Error('Unexpected path')
const {chromium}=require('playwright-core')
async function run(){
  for(const p of ['reference','evidence','test','node_modules/playwright-core','.git','README.md'])assert.ok(!fs.existsSync(path.join(dir,p)))
  assert.ok(fs.existsSync(path.join(dir,'node_modules/three/build/three.module.js')))
  const {start}=await import(url.pathToFileURL(path.join(dir,'server.mjs')))
  const s=start(0,true);await once(s,'listening')
  const origin='http://127.0.0.1:'+s.address().port
  let browser
  try{
   browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true})
   const tab=await browser.newPage({viewport:{width:960,height:580}})
   const errors=[]
   tab.on('pageerror',err=>errors.push(err.message))
   tab.on('response',r=>{if(!r.ok()||!r.url().startsWith(origin+'/'))errors.push(r.url())})
   for(const p of ['/','/starter/']){
     await tab.goto(origin+p)
     await tab.waitForFunction(()=>document.querySelector('canvas')?.width===960)
     assert.equal(await tab.evaluate(()=>!!document.querySelector('canvas').getContext('webgl2')),true)
   }
   await tab.screenshot({path:'test-output/isolated.jpg',quality:92})
   for(const p of ['/reference/drive.mjs','/reference/index.html','/reference/telemetry.mjs','/test/browser.cjs','/package.json','/.git/config'])assert.equal((await fetch(origin+p)).status,404)
   assert.deepEqual(errors,[])
   console.log('PASS starter-only | three installed, no reference, evidence, tests or playwright-core in handout | WebGL2 at / and /starter/ | 6 disallowed paths returned 404')
  }finally{if(browser)await browser.close();s.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
