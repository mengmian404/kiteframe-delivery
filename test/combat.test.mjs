import test from 'node:test'
import assert from 'node:assert/strict'
import {create,launch,tick,stage,pause,LIMIT,GAP,DURATION,ATTACK} from '../reference/combat.mjs'
function start(distance=2.22){
 const s=create('drill');launch(s);s.players[0].x=-distance/2;s.players[1].x=distance/2
 return s
}
const go=(s,n,a={},b={})=>{for(let i=0;i<n;i++)tick(s,a,b)}
test('R2 — floor, gravity, bounds and body separation',()=>{
 const s=start(5.1),[a,b]=s.players
 go(s,60,{left:true},{right:true})
 assert.equal(a.x,-LIMIT);assert.equal(b.x,LIMIT)
 go(s,120,{right:true},{left:true})
 assert.ok(Math.abs(b.x-a.x-GAP)<1e-8)
 go(s,15,{jump:true});assert.ok(a.y>1.4)
 go(s,35,{jump:true});assert.equal(a.y,0)
})
for(const [kind,move] of Object.entries(ATTACK)){
 test('R3 — '+kind+' windup, contact, recovery, miss',()=>{
  const s=start(move.reach), [p,q]=s.players
  go(s,move.wind,{[kind]:true})
  assert.equal(q.hp,100);assert.equal(stage(p),'active')
  tick(s);assert.equal(q.hp,100-move.damage)
  go(s,move.active-1);assert.equal(stage(p),'recover')
  go(s,move.recover)
  assert.equal(stage(p),'idle');assert.equal(q.hp,100-move.damage)
  const miss=start(move.reach+.01)
  go(miss,move.wind+move.active,{[kind]:true})
  assert.equal(miss.players[1].hp,100)
 })
 test('R4 — '+kind+' chip absorption and 6-frame parry boundary',()=>{
  const plain=start();go(plain,move.wind+1,{[kind]:true},{guard:true})
  assert.equal(plain.players[1].hp,100-move.chip);assert.equal(plain.event.kind,'block')
  const parry=start();go(parry,move.wind-5,{[kind]:true});go(parry,6,{},{guard:true})
  assert.equal(parry.players[1].hp,100);assert.equal(parry.event.kind,'parry')
  assert.equal(stage(parry.players[0]),'dazed')
  const late=start();go(late,move.wind-6,{[kind]:true});go(late,7,{[kind]:true},{guard:true})
  assert.equal(late.event.kind,'block')
 })
}
test('R4 — jump over active light, simultaneous exchange',()=>{
 const s=start();go(s,14,{light:true},{jump:true});assert.equal(s.players[1].hp,100)
 const trade=start();go(trade,7,{light:true},{light:true})
 assert.deepEqual(trade.players.map(x=>x.hp),[88,88]);assert.ok(trade.event.trade)
 assert.deepEqual(trade.stats.map(x=>x.hits),[1,1])
})
test('R5 — pause, draw, timeout and restarts',()=>{
 const s=start();pause(s,true)
 const copy=structuredClone(s);go(s,45,{heavy:true});assert.deepEqual(s,copy)
 pause(s,false);go(s,DURATION);assert.equal(s.winner,-1);assert.equal(s.phase,'round')
 launch(s);assert.equal(s.round,2);assert.deepEqual(s.wins,[0,0])
 s.players[1].hp=98;go(s,DURATION);assert.equal(s.winner,0)
 launch(s);s.players[1].hp=1;go(s,38,{right:true});go(s,7,{light:true})
 assert.equal(s.phase,'over');assert.deepEqual(s.wins,[2,0])
 launch(s);assert.equal(s.round,1);assert.equal(s.time,DURATION);assert.deepEqual(s.wins,[0,0])
})
test('R4/R6 — CPU uses both attacks, blocks, wins two rounds against idle',()=>{
 const s=create(),actions=new Set()
 for(let i=0;i<2;i++){
  launch(s)
  for(let k=0;k<DURATION && s.phase==='fight';k++){
   tick(s)
   const p=s.players[1]
   if(p.attack)actions.add(p.attack.type)
   if(p.guard)actions.add('guard')
  }
 }
 assert.deepEqual([...actions].sort(),['guard','heavy','light'])
 assert.deepEqual(s.wins,[0,2])
 assert.equal(s.phase,'over')
})
test('R6 — practice opponent idles, four unanswered heavies win a round',()=>{
 const s=create('drill');launch(s)
 go(s,36,{right:true})
 let hits=0
 for(let k=0;k<600 && s.phase==='fight';k++){
  const d=s.players[1].x-s.players[0].x
  tick(s,d>2.7?{right:true}:{heavy:true})
  if(s.event?.at===s.frame)hits++
 }
 assert.equal(hits,4);assert.equal(s.winner,0);assert.equal(s.players[0].hp,100)
})


function match(policy){
 const s=create(),rounds=[]
 for(let round=0;round<2;round++){
  launch(s);let attacks=0
  assert.equal(s.brain.streak,0)
  assert.equal(s.stats[1].parries,0)
  while(s.phase==='fight'){
   const [p,q]=s.players
   tick(s,policy(q.x-p.x,attacks))
   if(p.attack?.age===1)attacks++
  }
  rounds.push([s.frame,...s.players.map(p=>p.hp),s.stats[1].parries])
 }
 assert.equal(s.phase,'over')
 return rounds
}
test('R3/R4/R5 — a repeated close jab is punishable, alternating range and attack wins',()=>{
 const jab=d=>d>2.33?{right:true}:{light:true}
 const mix=(d,n)=>n%2===0?jab(d):d>2.88?{right:true}:{heavy:true}
 assert.deepEqual(match(jab),[[396,0,16,4],[374,0,16,4]])
 assert.deepEqual(match(mix),[[392,12,0,1],[373,24,0,1]])
 for(const key of ['light','heavy']){
  for(const [,player,cpu] of match(()=>({[key]:true})))assert.ok(!player&&cpu>0)
 }
})
test('R4 — read an existing wind-up only, forget old hits and respect recovery',()=>{
 function pose(){
  const s=start();s.mode='duel'
  Object.assign(s.brain,{lastHit:0,streak:2,pattern:'light',cooldown:10})
  return s
 }
 const s=pose()
 go(s,4,{light:true},{})
 assert.equal(s.players[1].guard,0)
 tick(s)
 assert.equal(s.players[1].guard,1)
 tick(s);tick(s)
 assert.equal(s.event.kind,'parry');assert.equal(s.stats[1].parries,1)
 for(const mode of ['expired','changed','recovering','distant']){
  const t=pose()
  go(t,4,{light:true},{})
  if(mode==='expired')t.frame=106
  if(mode==='changed')t.brain.pattern='heavy'
  if(mode==='recovering')t.players[1].attack={type:'heavy',age:30,used:true}
  if(mode==='distant')t.players[1].x=3.2
  tick(t)
  assert.equal(t.players[1].guard,0)
 }
})
test('R4 — parry the opening heavy by its six-frame cue, punish and reset the scoreboard',()=>{
 const s=create();launch(s)
 while(s.frame<120 && s.players[1].attack?.age!==13)tick(s)
 assert.equal(s.players[1].attack?.type,'heavy')
 for(let n=0;n<6;n++)tick(s,{guard:true})
 assert.equal(s.players[0].hp,100);assert.equal(s.stats[0].parries,1)
 for(let n=0;n<5;n++)tick(s,{right:true})
 for(let n=0;n<19;n++)tick(s,{heavy:true})
 assert.equal(s.players[1].hp,74);assert.equal(s.stats[0].hits,1)
 s.time=1;tick(s);launch(s)
 assert.deepEqual(s.stats[0],{hits:0,blocks:0,parries:0})
})
test('R2/R3/R4 — deterministic input stress: 120 matches, bounds, HP and termination',()=>{
 let seed=821
 function bits(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>16}
 for(let n=0;n<120;n++){
  const s=create();launch(s)
  for(let i=0;i<DURATION && s.phase==='fight';i++){
   const r=bits()
   tick(s,{left:r%7===1,right:r%3===2,guard:r%13===7,light:r%4===1,heavy:r%6===2,jump:r%12===3})
   const [a,b]=s.players
   assert.ok(a.x>=-LIMIT&&b.x<=LIMIT&&b.x-a.x>=GAP-1e-8)
   for(let p of [a,b])assert.ok(p.hp>=0&&p.hp<=100&&p.y>=0&&p.y<2.2)
  }
  assert.equal(s.phase,'round')
 }
})
