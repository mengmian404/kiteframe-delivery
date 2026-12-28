import {createScene} from './scene.mjs'
import {createRace,step,DT,GATES} from './race.mjs'
import {LENGTH,point} from './track.mjs'
import {clock,lapParts,latestSplit,deltaText,trafficBehind,upcoming} from './telemetry.mjs'

const $=id=>document.getElementById(id)
const game=createRace(),held=new Set(),touch=new Map()
const keymap={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'boost'}
const text=(key,value)=>{value=String(value);if($(key).textContent!==value)$(key).textContent=value}
const colors=['#ffca38','#18e4c4','#ff5c5c','#b09aff']
const numbers=['07','32','51','86']
const recordKey='caperun.v2.best3'
let personal=Infinity
try {
  const value=Number(localStorage.getItem(recordKey))
  if(Number.isFinite(value)&&value>30)personal=value
}catch{ /* Private windows may disable storage. Records still work in memory. */ }
let help=false,acc=0,prev=null,seconds=0,lastPanel='',view,recover=false,dirty=true
let splitUntil=0,seen=0,lastTick=-1,returnAt=0

function clear(){
  held.clear();touch.clear();recover=false
  for(const b of document.querySelectorAll('[data-control]'))b.classList.remove('down')
}
function command(name){
  clear();prev=null;acc=0;dirty=true;lastTick=-1
  if(name==='garage')Object.assign(game,createRace())
  else step(game,{[name]:true})
  if(game.phase==='grid'||name==='start'||name==='reset'){
    seen=0;splitUntil=returnAt=0
    $('split').hidden=true
  }
  update()
}
function finishSheet(){
  const player=game.cars[0],best=Math.min(...game.laps)
  const results=$('results')
  results.replaceChildren()
  const add=(parent,tag,value,cls='')=>{
    const el=document.createElement(tag)
    el.textContent=value;el.className=cls;parent.append(el)
    return el
  }
  const legend=add(results,'div','','legend')
  for(const title of ['圈次','S1','S2','S3','圈速'])add(legend,'span',title)
  for(const [i,t] of game.laps.entries()){
    const hot=t===best
    const row=add(results,'div','',hot?'lapline quickest':'lapline')
    add(row,'span','L'+(i+1)+(hot?' 最快':''))
    for(const split of lapParts(player,i))add(row,'span',split.toFixed(3))
    add(row,'strong',clock(t))
  }
  const total=add(results,'div','','lapline total')
  add(total,'span','三圈总用时')
  add(total,'strong',clock(game.time))
  const was=personal,won=game.time<was
  if(won){
    personal=game.time
    try{localStorage.setItem(recordKey,String(personal))}catch{}
  }
  const headline=won?(Number.isFinite(was)?'刷新个人最佳，快了 '+(was-game.time).toFixed(3)+' 秒':'首次完成三圈'):
    '个人最佳 '+clock(personal)
  const bestIndex=game.laps.indexOf(best)
  const ids=game.laps.map((_,i)=>lapParts(player,i))
  const lost=ids[bestIndex].map((part,k)=>part-Math.min(...ids.map(row=>row[k])))
  const gap=Math.max(...lost),section=lost.indexOf(gap)+1
  const fastPart=ids.findIndex(row=>row[section-1]===Math.min(...ids.map(parts=>parts[section-1])))+1
  const tip=gap>=.05?'第 '+(bestIndex+1)+' 圈最快。下次试试第 '+fastPart+' 圈的 S'+section+' 走线，那一段快了 '+gap.toFixed(3)+' 秒。':
    '第 '+(bestIndex+1)+' 圈的三个分段都接近本场最佳。'
  text('recap',headline+'。'+tip)
}
function modal(){
  const phase=game.phase,mode=help?'help':phase
  if(lastPanel===mode)return
  lastPanel=mode;dirty=true;lastTick=-1
  document.body.dataset.phase=phase
  document.querySelector('.sheet').scrollTop=0
  $('title').hidden=phase!=='grid'
  $('record').hidden=!Number.isFinite(personal)
  if(Number.isFinite(personal))text('pb',clock(personal))
  $('hud').hidden=phase==='grid'||phase==='finish'
  $('touch').hidden=!['race','countdown'].includes(phase)
  $('cover').hidden=!['help','pause','finish'].includes(mode)
  $('controls').hidden=mode==='finish'
  $('results').hidden=$('recap').hidden=mode!=='finish'
  $('restart').hidden=mode!=='pause'
  $('garage').hidden=mode==='help'
  $('title').inert=mode!=='grid'
  $('hud').inert=mode==='pause'
  if(!$('cover').hidden){
    const finish=mode==='finish'
    text('sheet-title',finish?'完赛 · 第 '+game.cars[0].rank+' 名':help?'驾驶指南':'比赛暂停')
    text('eyebrow',finish?'CAPE RUN　/　07　　计时单　·　秒':'CAPE RUN　 /　07')
    text('proceed',finish?'再跑一场　↵':help?'返回发车区　↵':'继续比赛　↵')
    if(finish)finishSheet()
    $('proceed').focus({preventScroll:true})
  }
}
function proceed(){
  if(!view)return
  if(help){help=false;modal();$('start').focus();return}
  if(game.phase==='pause')command('pause')
  else if(['grid','finish'].includes(game.phase))command('start')
}
$('start').onclick=proceed
$('proceed').onclick=proceed
$('help').onclick=()=>{help=true;modal()}
$('pause').onclick=()=>command('pause')
$('restart').onclick=()=>command('reset')
$('garage').onclick=()=>{help=false;command('garage');$('start').focus()}
$('rescue').onclick=()=>{if(game.phase==='race')recover=true}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||!view||e.isComposing)return
  const code=e.code
  const menu=['grid','pause','finish'].includes(game.phase)
  if(menu&&(code==='Enter'||code==='Space')&&e.target.tagName==='BUTTON'){
    if(e.repeat)e.preventDefault()
    return
  }
  if(!keymap[code]&&!['KeyP','KeyC','KeyR','KeyH','Enter','Escape'].includes(code))return
  e.preventDefault()
  if(e.repeat)return
  if(code==='Enter')return proceed()
  if(help){if(code==='Escape'||code==='KeyH')proceed();return}
  if(code==='KeyH'&&game.phase==='grid')$('help').click()
  if((code==='Escape'||code==='KeyP')&&['pause','countdown','race'].includes(game.phase))command('pause')
  if(code==='KeyR'&&game.phase!=='grid')command('reset')
  if(code==='KeyC'&&game.phase==='race')recover=true
  if(keymap[code]&&!menu)held.add(code)
})
window.addEventListener('keyup',e=>held.delete(e.code))
for(const button of document.querySelectorAll('[data-control]')){
  button.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault()
    button.setPointerCapture(e.pointerId);touch.set(e.pointerId,button.dataset.control)
    button.classList.add('down')
  }
  button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>{
    touch.delete(e.pointerId)
    if(![...touch.values()].includes(button.dataset.control))button.classList.remove('down')
  }
}
function blur(){clear();if(['race','countdown'].includes(game.phase))command('pause')}
window.addEventListener('blur',blur)
document.addEventListener('visibilitychange',()=>{if(document.hidden)blur()})
const marks=Array.from({length:240},(_,i)=>point(i*LENGTH/240))
const map=$('mapSVG')
const bx=marks.map(p=>p.x),bz=marks.map(p=>p.z)
map.setAttribute('viewBox',[Math.min(...bx)-23,Math.min(...bz)-23,Math.max(...bx)-Math.min(...bx)+46,Math.max(...bz)-Math.min(...bz)+46].join(' '))
const line='M'+marks.map(p=>p.x.toFixed(2)+' '+p.z.toFixed(2)).join('L')+'Z'
map.innerHTML='<path d="'+line+'" fill="none" stroke="#081d27aa" stroke-width="16"/><path d="'+line+'" fill="none" stroke="#fffbea" stroke-width="8"/><rect x="-14" y="-4" width="28" height="8" fill="#fb6132"/>'
for(const n of [3,6]){
  const c=point(n*LENGTH/GATES)
  const mark=document.createElementNS('http://www.w3.org/2000/svg','path')
  mark.setAttribute('d','M'+(c.x-c.tz*11)+' '+(c.z+c.tx*11)+'l'+(22*c.tz)+' '+(-22*c.tx))
  mark.setAttribute('stroke','#142e38');mark.setAttribute('stroke-width','6')
  map.append(mark)
}
const elements=game.cars.map((c,i)=>{
 const el=document.createElementNS('http://www.w3.org/2000/svg','circle')
 el.setAttribute('r',i?10:13);el.setAttribute('fill',colors[i]);el.setAttribute('stroke','#0a2333');el.setAttribute('stroke-width',4)
 map.append(el);return el
})
map.append(elements[0])
function dashboard(c){
  const race=game.phase==='race',t=game.time,turn=upcoming(c)
  $('navigator').hidden=!race||!turn||t<1.2
  if(turn&&!$('navigator').hidden){
    $('navigator').classList.toggle('right',turn.right)
    $('navigator').classList.toggle('brake',turn.brake)
    text('curve','T0'+turn.index+' · '+(turn.right?'右弯':'左弯'))
    text('distance',turn.distance>5?turn.distance+' m':'弯心')
    text('limit',turn.kph)
    text('advice',turn.brake?'现在刹车':'建议弯速')
  }
  if(seen!==c.gate){
    seen=c.gate
    const info=latestSplit(c)
    if(info){
      splitUntil=t+2.7
      const hasDelta=info.delta!==null
      const name=info.sector===3?'第 '+info.lap+' 圈':'S'+info.sector
      text('splitName',name+'  '+clock(info.elapsed))
      text('splitTime',hasDelta?deltaText(info.delta):'基准')
      $('split').classList.toggle('slower',hasDelta&&info.delta>.0005)
    }
  }
  $('split').hidden=!race||t>=splitUntil
  $('tips').hidden=t>7
  $('progressBar').style.transform='scaleX('+Math.min(1,Math.max(0,c.s/LENGTH-(c.lap-1)))+')'
  $('blind').hidden=!race||t<.85
  if(!$('blind').hidden){
    const nearby=trafficBehind(game.cars)
    for(const [index,id] of ['leftCar','rightCar'].entries()){
      const target=nearby[index],el=$(id)
      el.hidden=!target
      if(target){
        el.style.setProperty('--driver',colors[target.id])
        el.classList.toggle('close',target.alongside)
        text(id,numbers[target.id]+'  '+(target.alongside?'并排':Math.round(target.gap)+'m'))
      }
    }
  }
  const notice=t<returnAt?'已减速回正':c.impact>0?'接触':c.offroad?'驶离路面':
    c.skid>0?'轮胎打滑':c.boosting?'氮气加速':c.boostLocked?'请松开氮气':
    c.drafting&&c.energy<100?'尾流充能':''
  text('hint',notice)
  $('hint').classList.toggle('warning',!!(c.impact||c.offroad||c.skid))
  text('boostKey',c.braking?'制动':c.boosting?'N₂O':c.drafting?'充能':'SPACE')
  $('energy').parentElement.classList.toggle('active',c.boosting)
}
function update(){
  modal()
  const c=game.cars[0],phase=game.phase
  if(phase==='grid'||phase==='finish'||phase==='pause'||game.ticks===lastTick)return
  lastTick=game.ticks
  text('rank',c.rank);text('lap',c.lap);text('time',clock(game.time))
  text('last',game.laps.length?'上圈 '+clock(game.laps.at(-1)):'首圈计时')
  text('speed',Math.round(c.speed*3.6))
  text('fuel','氮气 '+Math.floor(c.energy)+'%')
  $('energy').style.width=c.energy+'%'
  text('count',phase==='countdown'?Math.ceil(game.countdown):phase==='race'&&game.time<.76?'GO!':'')
  dashboard(c)
  for(const car of game.cars){
    const p=point(car.s),el=elements[car.id]
    el.style.display=car.finished?'none':''
    el.setAttribute('cx',p.x-p.tz*car.lane);el.setAttribute('cy',p.z+p.tx*car.lane)
  }
}
function frame(now){
  // Cap long stalls; the integration step always remains one sixtieth.
  const elapsed=prev===null?0:Math.max(0,Math.min((now-prev)/1000,.25))
  prev=now
  const active=game.phase!=='pause'&&game.phase!=='finish'
  if(active){
    seconds+=elapsed
    if(game.phase!=='grid'){
      const input={}
      for(const code of held)input[keymap[code]]=true
      for(const action of touch.values())input[action]=true
      acc+=elapsed
      while(acc+1e-10>=DT){
        if(recover)returnAt=game.time+1
        input.recover=recover;recover=false;step(game,input);acc-=DT
      }
    }
    update()
  }
  if(active||dirty){
    view.draw(game,seconds)
    dirty=false
  }
  requestAnimationFrame(frame)
}
text('metres',Math.round(LENGTH))
try{
  view=createScene($('world'))
  const resize=()=>{view.resize();dirty=true}
  window.addEventListener('resize',resize)
  $('world').addEventListener('webglcontextlost',e=>{e.preventDefault();blur();$('error').hidden=false})
  $('world').addEventListener('webglcontextrestored',()=>{$('error').hidden=true;resize()})
  modal();view.draw(game,0)
  text('ready','开始比赛');$('start').disabled=false
  requestAnimationFrame(frame)
}catch(error){
  text('ready','请启用 WebGL2');$('error').hidden=false;console.error(error)
}
