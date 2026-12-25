const assert=require('node:assert/strict')
const path=require('node:path')
const {once}=require('node:events')
const {chromium}=require('playwright-core')

async function run(){
  const server=(await import('../server.mjs')).start(0)
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  let browser
  try{
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true})
    const page=await browser.newPage({viewport:{width:1160,height:792}})
    const errors=[],external=[],responses=new Set()
    const artifact=name=>path.resolve(__dirname,'../test-output',name+'.png')
    await page.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin===origin)return route.continue()
      external.push(url.origin);return route.abort()
    })
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{
      if(!r.ok())errors.push(r.status()+' '+new URL(r.url()).pathname)
      else responses.add(new URL(r.url()).pathname)
    })
    page.setDefaultTimeout(15000)
    const check=async (selector,value)=>page.waitForFunction(([q,v])=>document.querySelector(q)?.textContent.trim()===v,[selector,String(value)])
    const read=selector=>page.locator(selector).textContent()
    const press=k=>page.keyboard.press(k)
    const hold=async(k,fn)=>{
      await page.keyboard.down(k)
      try {await fn()} finally {await page.keyboard.up(k)}
    }
    const ready=()=>page.waitForFunction(()=>document.getElementById('go')?.dataset.text==='开始对战')
    const rendered=async()=>{
      const gl=await page.evaluate(()=>{
        const c=document.querySelector('canvas')
        return [!!c?.getContext('webgl2'), c.width,c.height]
      })
      assert.ok(gl[0]&&gl[1]>500&&gl[2]>300,'A working WebGL2 device is required')
    }
    await page.goto(origin+'/starter/');await rendered()
    await page.goto(origin+'/');await ready();await rendered()
    assert.ok(responses.has('/three.module.js')&&responses.has('/three.core.js'))
    await page.screenshot({path:artifact('ready')})
    console.log('R1 PASS | starter + reference WebGL2, localhost assets | '+browser.version())
    // Movement and strikes under keyboard control, no game-state injection.
    await page.click('#drill');await page.click('#go')
    await hold('d',()=>check('#timer','44'))
    await press('p')
    const time=await read('#timer')
    await check('#tag','已暂停')
    await press('k')
    await page.waitForFunction(t=>performance.now()-t>420,await page.evaluate(()=>performance.now()))
    assert.equal(await read('#timer'),time)
    await check('#right output',100)
    await page.click('#go')
    await press('j');await check('#right output',88)
    await press('p');await check('#tag','已暂停')
    await page.click('#go')
    await hold('d',()=>page.waitForFunction(t=>Number(document.querySelector('#timer').textContent)<=t-2,Number(time)))
    await press('k');await check('#right output',62)
    assert.equal(await read('#left output'),'100')
    console.log('R2/R3/R6 PASS | practice D, P, J, K | 100 -> 88 -> 62')
    await page.click('#duel')
    await check('#right output',100)
    await check('#timer',45)
    await page.keyboard.down('s')
    await press('Enter')
    // A transition clears input. Guard after the start command.
    await page.keyboard.up('s')
    await hold('s',()=>check('#left output',94))
    await page.screenshot({path:artifact('guard')})
    console.log('R4 PASS | guarded first CPU charge, 94 HP')
    await page.click('#duel');await press('Enter')
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await check('#tag','已暂停');await press('p')
    await check('#tag','赤铜独角仙拿下一局')
    assert.equal(await page.locator('#right i.won').count(),1)
    await press('Enter');await check('#round','第 2 局')
    await check('#tag','对手获胜')
    assert.equal(await page.locator('#right i.won').count(),2)
    await page.screenshot({path:artifact('final')})
    await page.click('#go');await press('p')
    await check('#round','第 1 局');await check('#left output',100)
    assert.equal(await page.locator('i.won').count(),0)
    assert.deepEqual(external,[]);assert.deepEqual(errors,[])
    console.log('R5 PASS | blur pause, CPU 2:0, restart | no external requests or page errors')
  }finally{
    if(browser)await browser.close()
    server.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
