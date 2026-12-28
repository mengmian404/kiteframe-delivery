const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright-core')
const {once}=require('node:events')
async function verify(){
 const {start}=await import('../server.mjs')
 const server=start(0),starter=start(0,true)
 await Promise.all([once(server,'listening'),once(starter,'listening')])
 const url='http://127.0.0.1:'+server.address().port
 const src='http://127.0.0.1:'+starter.address().port
 let browser
 try{
  browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true})
  const tab=await browser.newPage({viewport:{width:1320,height:808}})
  const errors=[],external=[]
  async function guard(tab) {
  tab.on('pageerror',e=>errors.push(e.message))
  tab.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())})
  await tab.route('**/*',route=>{
   const origin=new URL(route.request().url()).origin
   if([url,src].includes(origin))return route.continue()
   external.push(origin);return route.abort()
  })
  }
  await guard(tab)
  const webgl=()=>tab.evaluate(()=>!!document.querySelector('canvas').getContext('webgl2'))
  const read=id=>tab.locator('#'+id).textContent()
  const phase=async expected=>assert.equal(await tab.locator('body').getAttribute('data-phase'),expected)
  const press=code=>tab.keyboard.press(code)
  fs.mkdirSync('test-output',{recursive:true})
  const shot=name=>tab.screenshot({path:'test-output/'+name+'.jpg',quality:91})
  await tab.goto(src+'/starter/')
  assert(await webgl())
  assert.equal((await fetch(src+'/reference/race.mjs')).status,404)
  await tab.goto(url)
  await tab.locator('#start:enabled').waitFor()
  await phase('grid');assert(await webgl())
  await shot('grid')
  await tab.locator('#help').click()
  await tab.locator('#cover').waitFor()
  await press('Escape')
  await tab.locator('#start').click()
  await phase('countdown')
  await tab.keyboard.down('w')
  await tab.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>15)
  await phase('race')
  await tab.keyboard.down('Space')
  await tab.waitForFunction(()=>parseInt(document.querySelector('#energy').style.width,10)<36)
  await tab.keyboard.up('Space');await tab.keyboard.up('w')
  await tab.keyboard.down('s')
  await tab.waitForFunction(()=>Number(document.querySelector('#speed').textContent)<3)
  await tab.keyboard.up('s')
  await tab.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await phase('pause');const frozen=await read('time')
  await tab.waitForTimeout(250);assert.equal(await read('time'),frozen)
  await press('p');await phase('race')
  await press('r');await phase('countdown')
  assert.equal(await read('time'),'0:00.000')
  console.log('PASS live Edge/Chrome '+browser.version()+' | WebGL2 starter + game, reference isolation, throttle, boost, brake, focus pause and reset')
  // Control only the display clock. The page receives keyboard events at 4 Hz.
  // A separate simulation in Node chooses the keys and never writes to the page.
  const manualClock=()=>{
   let now=1000,callbacks=[]
   window.requestAnimationFrame=f=>callbacks.push(f)
   window.testFrame=ms=>{now+=ms;const q=callbacks;callbacks=[];q.forEach(f=>f(now))}
  }
  await tab.addInitScript(manualClock)
  await tab.reload()
  await tab.locator('#start:enabled').waitFor()
  await press('Enter')
  await tab.evaluate(()=>{testFrame(0);for(let i=0;i<9;i++)testFrame(250)})
  await phase('countdown')
  await shot('lights')
  await tab.evaluate(()=>{for(let i=0;i<3;i++)testFrame(250)})
  await phase('race')
  const {createRace,step,cornerSpeed}=await import('../reference/race.mjs')
  const {point}=await import('../reference/track.mjs')
  const ref=createRace()
  step(ref,{start:true})
  for(let i=0;i<180;i++)step(ref)
  const codes={gas:'KeyW',brake:'KeyS',left:'KeyA',right:'KeyD',boost:'Space'}
  const seen=new Set(),arrows=new Set()
  let prev={},frames=0,warnings=0,sides=0
  const {lapParts,latestSplit,deltaText}=await import('../reference/telemetry.mjs')
  while(ref.phase==='race'&&frames<480){
    const car=ref.cars[0],turn=point(car.s+9).k*car.speed**2*.44-5*car.lane-1.8*car.drift
    const limit=cornerSpeed(car.s)
    const inp={left:turn< -3,right:turn>3,gas:car.speed<limit,brake:car.speed>limit+1,boost:limit>42}
    for(const k in codes)if(!!prev[k]!==inp[k])await tab.keyboard[inp[k]?'down':'up'](codes[k])
    await tab.evaluate(()=>testFrame(250))
    for(let t=0;t<15;t++)step(ref,inp)
    frames++
    const hud=await tab.evaluate(()=>{
      const el=id=>document.getElementById(id)
      return {
        curve:el('navigator').hidden?'':el('curve').textContent,
        brake:!el('navigator').hidden&&el('navigator').classList.contains('brake'),
        traffic:!el('blind').hidden&&(!el('leftCar').hidden||!el('rightCar').hidden),
        delta:el('split').hidden?'':el('splitTime').textContent
      }
    })
    if(hud.brake&&++warnings===1)await shot('braking')
    if(hud.traffic&&++sides===1)await shot('traffic')
    if(hud.curve)arrows.add(hud.curve)
    const info=latestSplit(car)
    if(ref.phase==='race'&&info&&!seen.has(car.gate)){
      seen.add(car.gate)
      assert.equal(hud.delta,info.delta===null?'基准':deltaText(info.delta))
      if(car.gate===11)await shot('sector')
    }
    if(frames===14)await shot('brake-lamps')
    if(frames===28)await shot('bend')
    if(frames===58)await shot('bay')
    if(frames%20===0){
     assert.equal(+await read('speed'),Math.round(car.speed*3.6))
     assert.equal(+await read('lap'),car.lap)
     assert.equal(+await read('rank'),car.rank)
    }
    prev=inp
  }
  for(const k in codes)if(prev[k])await tab.keyboard.up(codes[k])
  await phase('finish')
  assert.equal(ref.cars[0].rank,1)
  assert.equal(await read('sheet-title'),'完赛 · 第 1 名')
  assert.equal(await tab.locator('.lapline').count(),4)
  const times=await tab.locator('.lapline strong').allTextContents()
  const expected=[...ref.laps,ref.time].map(t=>Math.floor(Math.round(t*1000)/60000)+':'+(Math.round(t*1000)%60000/1000).toFixed(3).padStart(6,'0'))
  assert.deepEqual(times,expected)
  assert.ok(warnings>0&&sides>0)
  assert.equal(arrows.size,5)
  assert.deepEqual([...seen],[3,6,8,11,14,16,19,22])
  const sectors=await tab.locator('.lapline:not(.total)').evaluateAll(rows=>rows.map(r=>[...r.querySelectorAll('span')].slice(1).map(s=>Number(s.textContent))))
  assert.deepEqual(sectors,ref.laps.map((_,i)=>lapParts(ref.cars[0],i)))
  assert.equal(await tab.locator('.quickest').count(),1)
  await shot('finish')
  await tab.setViewportSize({width:320,height:568})
  await shot('compact-finish')
  await tab.setViewportSize({width:1320,height:808})
  console.log('PASS telemetry | 5 turns, '+warnings+' brake cues, '+sides+' traffic samples, 8 live splits and 9 sector times verified')
  await press('Enter');await phase('countdown')
  assert.equal(await read('lap'),'1');assert.equal(await read('time'),'0:00.000')
  await press('Escape');await phase('pause')
  await tab.evaluate(()=>document.getElementById('garage').click())
  await phase('grid')
  await tab.reload()
  await tab.locator('#start:enabled').waitFor()
  assert.equal(await read('pb'),expected.at(-1))
  await press('Enter')
  await tab.evaluate(()=>{testFrame(0);testFrame(250);window.dispatchEvent(new Event('blur'))})
  await phase('pause')
  await tab.evaluate(()=>{for(let i=0;i<18;i++)testFrame(250)})
  await press('p');await phase('countdown')
  assert.equal(await read('count'),'3')
  console.log('PASS garage | personal best after reload, countdown frozen during focus loss')
  await tab.close()
  await verifyTouch(browser,url,guard,manualClock)
  assert.deepEqual(external,[]);assert.deepEqual(errors,[])
  console.log('PASS keyboard replay | '+frames+' updates | position 1/4 | results '+times.join(', ')+' | restart 1/3')
  console.log('PASS network + rendering | zero off-host requests and zero page errors')
 }finally{if(browser)await browser.close();server.close();starter.close()}
}
async function verifyTouch(browser,url,guard,manualClock) {
  // Real Chromium touch points, including simultaneous steering and boost.
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const phone=await ctx.newPage()
  const cdp=await ctx.newCDPSession(phone)
  await guard(phone)
  await phone.addInitScript(manualClock)
  await phone.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Unavailable','SecurityError')}})
  })
  const shot=name=>phone.screenshot({path:'test-output/'+name+'.jpg',quality:90})
  const advance=n=>phone.evaluate(n=>{for(let i=0;i<n;i++)testFrame(250)},n)
  const value=id=>phone.locator('#'+id).textContent()
  const tap=id=>phone.locator('#'+id).tap({timeout:5000})
  await phone.goto(url)
  await phone.locator('#start:enabled').waitFor()
  await phone.evaluate(()=>testFrame(0))
  await shot('portrait-grid')
  await tap('start')
  await advance(13)
  assert.equal(await phone.locator('body').getAttribute('data-phase'),'race')
  const fingers=async(...keys)=>{
    const points=await Promise.all(keys.map(async(k,i)=>{
      const box=await phone.locator('[data-control='+k+']').boundingBox()
      return {id:i+1,x:box.x+box.width/2,y:box.y+box.height/2}
    }))
    for(let n=1;n<=keys.length;n++)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points.slice(0,n)})
    if(!keys.length)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  await fingers('gas','left','boost')
  await advance(5)
  assert.equal(await phone.locator('[data-control].down').count(),3)
  assert.equal(await value('boostKey'),'N₂O')
  assert.ok(+await value('speed')>40)
  await shot('portrait')
  await fingers()
  await advance(1)
  assert.equal(await phone.locator('[data-control].down').count(),0)
  const v=Number(await value('speed'))
  await tap('rescue');await advance(1)
  assert.ok(+await value('speed')<v*.55)
  assert.equal(await value('hint'),'已减速回正')
  await phone.setViewportSize({width:844,height:390})
  await fingers('gas')
  await advance(6)
  await shot('landscape')
  await fingers()
  await tap('pause')
  await shot('landscape-help')
  assert.equal(await phone.locator('body').getAttribute('data-phase'),'pause')
  assert.ok(await phone.locator('#proceed').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight))
  await tap('proceed')
  await advance(3)
  assert.equal(await phone.locator('body').getAttribute('data-phase'),'race')
  assert.equal(await phone.locator('[data-control].down').count(),0)
  console.log('PASS touch emulation | portrait, landscape, 3 simultaneous inputs, release, recovery, pause, storage disabled')
  await ctx.close()
}
verify().catch(e=>{console.error(e);process.exitCode=1})
