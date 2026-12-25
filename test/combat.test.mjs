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


