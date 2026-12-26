/**
 * Deterministic 60 Hz simulation. World units are metres in a miniature diorama.
 * Input: {left,right,jump,light,heavy,guard}. Empty objects idle both players.
 */
export const HZ = 60, LIMIT = 5.15, GAP = 2.18, DURATION = 45 * HZ
export const ATTACK = {
  light: {wind:6, active:4, recover:13, reach:2.35, height:0.91, damage:12, chip:2, knock:0.095, stun:11},
  heavy: {wind:18, active:6, recover:24, reach:2.95, height:1.65, damage:26, chip:6, knock:0.17, stun:17}
}
function beetle(side){
  return {
    x:-side*2.55, y:0, vy:0, vx:0, face:side,
    hp:100, stun:0, attack:null, guard:0, stride:0, walking:0,
    jumpHeld:false, guardHeld:false, flash:0, parried:0
  }
}
export function create(mode='duel'){
  return {
    mode, players:[beetle(1),beetle(-1)], wins:[0,0], phase:'ready',
    round:1, time:DURATION, frame:0, pause:false, winner:null, event:null,
    stats:[0,1].map(()=>({hits:0,blocks:0,parries:0})),
    brain:{cooldown:20,index:0,guard:0,retreat:0,lastHit:-101,pattern:null,streak:0,counter:false}
  }
}
export function launch(s){
  if(s.phase==='fight')return
  if(s.phase==='over')Object.assign(s,create(s.mode))
  else if(s.phase==='round'){
    const {wins,round,mode}=s
    Object.assign(s,create(mode),{wins,round:round+1})
  }
  s.phase='fight'
}
export function pause(s,desired=!s.pause){if(s.phase==='fight')s.pause=desired}
function result(s){
  const [a,b]=s.players
  if(a.hp>0 && b.hp>0 && s.time>0)return
  s.winner = a.hp===b.hp ? -1 : a.hp>b.hp ? 0 : 1
  if(s.winner>=0)s.wins[s.winner]++
  s.phase=s.wins.includes(2)?'over':'round'
}
export function stage(p){
  if(p.hp<=0)return 'down'
  if(p.stun)return p.parried?'dazed':'hurt'
  if(p.attack){
    const a=ATTACK[p.attack.type],t=p.attack.age
    return t<a.wind?'wind':t<a.wind+a.active?'active':'recover'
  }
  if(p.y>0)return 'air'
  if(p.guard>0)return 'guard'
  return p.walking?'walk':'idle'
}
function update(p,input){
  const jump=input.jump&&!p.jumpHeld
  const freshGuard=input.guard&&!p.guardHeld
  p.jumpHeld=Boolean(input.jump)
  p.guardHeld=Boolean(input.guard)
  p.walking=0
  p.flash=Math.max(0,p.flash-1)
  p.parried=Math.max(0,p.parried-1)
  p.x+=p.vx
  p.vx*=0.78
  if(Math.abs(p.vx)<0.001)p.vx=0
  if(p.stun>0){
    p.stun--
    p.guard=0
  }else if(!p.attack && p.y<=0){
    if(input.guard){
      p.guard=freshGuard?1:p.guard?Math.min(p.guard+1,99):7
    }else{
      p.guard=0
      if(jump)p.vy=0.188
      else if(input.heavy || input.light){
        p.attack={type:input.heavy?'heavy':'light',age:0,used:false}
      }
    }
  }
  if(!p.stun && !p.attack && !p.guard){
    p.walking=Number(!!input.right)-Number(!!input.left)
    p.x+=p.walking*(p.y>0?0.056:0.074)
    p.stride+=p.walking*0.29
  }
  if(p.y>0||p.vy>0){
    p.y+=p.vy
    p.vy-=.009
    if(p.y<=0){p.y=0;p.vy=0}
  }
}
function separate(a,b){
  a.x=Math.max(-LIMIT,Math.min(LIMIT-GAP,a.x))
  b.x=Math.max(-LIMIT+GAP,Math.min(LIMIT,b.x))
  const extra=GAP-(b.x-a.x)
  if(extra>0){
    a.x=Math.max(-LIMIT,Math.min(LIMIT-GAP,a.x-extra/2))
    b.x=a.x+GAP
  }
}
function strike(p,q){
  if(!p.attack || p.attack.used || stage(p)!=='active')return null
  const type=p.attack.type,a=ATTACK[type]
  if(Math.abs(q.x-p.x)>a.reach || q.y>a.height)return null
  p.attack.used=true
  const kind=q.guard>0 ? q.guard<=6?'parry':'block':'hit'
  const damage=kind==='parry'?0:kind==='block'?a.chip:a.damage
  return {kind,damage,type,x:(p.x+q.x)/2,y:q.y+1.05,side:p.face}
}
function resolve(p,q,event){
  const {kind,damage,type}=event
  const move=ATTACK[type]
  if(kind==='parry'){
    p.attack=null;p.stun=26;p.parried=26;p.vx=-.10*p.face
    return
  }
  q.hp=Math.max(0,q.hp-damage)
  q.flash=kind==='block'?4:7
  q.vx=p.face*(kind==='block' ? .04 : move.knock)
  if(kind==='hit'){
    q.attack=null
    q.stun=move.stun
    if(type==='heavy'&&!q.y)q.vy=.067
  }
}
function advance(p){
  if(!p.attack)return
  const a=ATTACK[p.attack.type]
  if(++p.attack.age>=a.wind+a.active+a.recover)p.attack=null
}
// Log each side separately, including two simultaneous hits. The opponent
// observes contact only, never a key press or an attack outside its reach.
function record(s,hit,i){
  if(!hit)return
  if(hit.kind==='hit')s.stats[i].hits++
  else s.stats[1-i][hit.kind==='block'?'blocks':'parries']++
  const bot=s.brain
  if(i!==0||s.mode!=='duel')return
  if(hit.kind==='hit'){
    bot.streak=s.frame-bot.lastHit<=105 && hit.type===bot.pattern?bot.streak+1:1
    bot.lastHit=s.frame
    bot.pattern=hit.type
  }
  if(hit.kind==='parry'){
    bot.streak=1
    bot.pattern=hit.type
    bot.lastHit=s.frame
    bot.counter=true
    bot.guard=bot.retreat=0
  }
}
// All attacks are sampled before damage so simultaneous strikes can trade.
export function tick(s,a={},b=undefined){
  if(s.pause || s.phase!=='fight')return
  if(b===undefined)b=s.mode==='drill'?{}:computer(s)
  const [p,q]=s.players
  update(p,a);update(q,b);separate(p,q)
  const l=strike(p,q),r=strike(q,p)
  record(s,l,0);record(s,r,1)
  if(l)resolve(p,q,l)
  if(r)resolve(q,p,r)
  if(l||r)s.event={...(l||r),trade:!!(l&&r),at:s.frame+1}
  advance(p);advance(q)
  s.frame++;s.time--
  result(s)
}
// The opponent pursues, signals a heavy charge, alternates close jabs and
// shielding and occasionally backs out. It cannot read the player's inputs.
export function computer(s){
  const [p,q]=s.players,d=q.x-p.x,bot=s.brain
  if(q.stun||q.attack||q.y>0){bot.counter=false;return {}}
  // React to a visible wind-up after two similar hits. No cancelling an
  // existing action. Changing attack, backing off or waiting beats this read.
  if(bot.counter){
    if(!p.parried)bot.counter=false
    else if(d>ATTACK.heavy.reach-.1)return {left:true}
    else {bot.counter=false;bot.cooldown=16;return {heavy:true}}
  }
  if(bot.guard>0){bot.guard--;return {guard:true}}
  if(bot.retreat>0){bot.retreat--;return {right:q.x<LIMIT-.1}}
  if(bot.streak>=2 && s.frame-bot.lastHit<=105 && p.attack && p.attack.type===bot.pattern &&
      d<=ATTACK[bot.pattern].reach && p.attack.age>=ATTACK[bot.pattern].wind-2 && stage(p)==='wind'){
    bot.guard=5
    return {guard:true}
  }
  if(bot.cooldown>0){bot.cooldown--;return {left:d>2.1}}
  if(d>2.76)return {left:true}
  const plan=['heavy','light','block','light','heavy','back','light']
  const next=plan[bot.index%plan.length]
  if(next==='light' && d>ATTACK.light.reach-.04)return {left:true}
  bot.index++
  bot.cooldown=8+Math.max(0,3-s.round)*3
  if(next==='block'){bot.guard=19;return {guard:true}}
  if(next==='back'){bot.retreat=11;return {right:true}}
  return {[next]:true}
}
