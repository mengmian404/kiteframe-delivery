import {create,launch,tick,pause,HZ,stage,ATTACK} from './combat.mjs'
import {makeStage} from './scene.mjs'
const el=id=>document.getElementById(id)
const keyNames={KeyA:'left',KeyD:'right',KeyW:'jump',KeyS:'guard',KeyJ:'light',KeyK:'heavy'}
const players=['left','right'].map(id=>{
  const root=el(id)
  return {hp:root.querySelector('output'),bar:root.querySelector('b'),wins:root.querySelectorAll('i')}
})
let s=create(),buttons={},tap={},last=performance.now(),acc=0,age=0
let draw
try{draw=makeStage(el('screen'))}catch(err){
  el('error').hidden=false
  el('prompt').hidden=true
  throw err
}
function clear(){buttons={};tap={};acc=0}
function seconds(){return Math.ceil(s.time/HZ)}
function start(){
  if(s.pause)pause(s,false)
  else if(s.phase!=='fight')launch(s)
  clear();sync()
}
function setMode(mode){s=create(mode);clear();sync()}
function toggle(){pause(s);clear();sync()}
el('duel').onclick=()=>setMode('duel')
el('drill').onclick=()=>setMode('drill')
el('go').onclick=start
el('pause').onclick=toggle
function put(node,text){if(node.textContent!==text)node.textContent=text}
function sync(){
  const drill=s.mode==='drill',ready=s.phase==='ready',over=s.phase==='over'
  const active=s.phase==='fight'
  const drawRound=s.winner===-1
  const won=s.winner===0
  const interactive=active&&!s.pause
  el('pause').disabled=!active
  put(el('pause'),s.pause?'▶　继续':'Ⅱ　暂停')
  el('duel').setAttribute('aria-pressed',String(!drill));el('drill').setAttribute('aria-pressed',String(drill))
  put(el('opponent'),drill?'练习':'CPU')
  el('prompt').hidden=interactive
  if(!interactive){
    const name=drill?'练习搭档':won?'翡翠锹甲':'赤铜独角仙'
    put(el('tag'),ready?drill?'固定搭档 · 不还手':'苔木林 · 先赢两局':s.pause?'已暂停':drawRound?'平局 · 不计胜场':over?won?'你赢得了比赛':'对手获胜':(won?'翡翠锹甲':name)+'拿下一局')
    const txt=ready?drill?'开始练习':'开始对战':s.pause?'继续':over?'再打一场':'下一局'
    if(el('go').dataset.text!==txt){
      el('go').dataset.text=txt
      el('go').replaceChildren(document.createTextNode(txt),Object.assign(document.createElement('kbd'),{textContent:'↵'}))
    }
  }
  const summary=s.stats[0]
  const help=drill?'按 D 靠近。J 轻击扣 12，K 重击扣 26。收招结束后才能再次出招。':'对手会记住重复的招式。叹号亮起青环时按 S，反制后向前一步再按 K 追击。'
  put(el('tip'),!ready&&!active?
    '本局战报　命中 '+summary.hits+' 次　·　格挡 '+summary.blocks+' 次　·　完美反制 '+summary.parries+' 次　·　造成 '+(100-s.players[1].hp)+' 点伤害':help)
  el('coach').hidden=!interactive||!drill
  updateHUD()
}
function updateHUD(){
  for(let i=0;i<2;i++){
    const n=players[i],hp=s.players[i].hp
    if(n.hp.textContent!==String(hp)){put(n.hp,String(hp));n.bar.style.width=hp+'%'}
    n.wins.forEach((dot,j)=>dot.classList.toggle('won',j<s.wins[i]))
  }
  put(el('timer'),String(seconds()).padStart(2,'0'))
  put(el('round'),'第 '+s.round+' 局')
  const e=s.event
  if(!el('coach').hidden){
    const [p,q]=s.players,d=q.x-p.x
    const state=stage(p)
    const label={air:'腾空',wind:'蓄力',active:'出招',recover:'收招',guard:'防守',walk:'移动',idle:'就绪'}
    const range=d<=ATTACK.light.reach?'轻重击均可':d<=ATTACK.heavy.reach?'仅重击可达':'向右靠近'
    put(el('reach'),range)
    put(el('action'),label[state]||'等待')
    put(el('hits'),'命中 '+s.stats[0].hits)
  }
  let msg=''
  if(e&&s.frame-e.at<31&&s.phase==='fight'&&!s.pause){
    const mine=(e.side===1)===(e.kind==='hit')
    const who=mine?'我方':'对手'
    const tone=e.trade?'trade':mine?'mine':'rival'
    if(el('event').dataset.tone!==tone)el('event').dataset.tone=tone
    msg=e.trade?'同时命中':who+' · '+(e.kind==='parry'?'完美反制':e.kind==='block'?'格挡  −'+e.damage:(e.type==='heavy'?'重击':'轻击')+'  −'+e.damage)
  }
  put(el('event'),msg)
}
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return
  const key=keyNames[e.code]
  if(key){
    e.preventDefault()
    if(s.phase==='fight'&&!s.pause)tap[key]=buttons[key]=true
  }else if(e.code==='KeyP'||e.code==='Escape'){e.preventDefault();toggle()}
  else if(e.code==='Enter'){e.preventDefault();if(s.pause||s.phase!=='fight')start()}
})
window.addEventListener('keyup',e=>{delete buttons[keyNames[e.code]]})
function unfocus(){pause(s,true);clear();sync()}
window.addEventListener('blur',unfocus)
document.addEventListener('visibilitychange',()=>{if(document.hidden)unfocus()})
function loop(t){
  const dt=Math.min(.25,Math.max(0,(t-last)/1000))
  last=t
  if(!s.pause)age+=dt
  if(s.phase==='fight'&&!s.pause){
    acc+=dt*HZ
    while(acc>=1&&s.phase==='fight'){
      tick(s,{...buttons,...tap});tap={};acc--
    }
    if(s.phase!=='fight')sync()
    else updateHUD()
  }
  draw(s,age)
  requestAnimationFrame(loop)
}
sync()
draw(s,age)
requestAnimationFrame(loop)
