import {point,LENGTH} from './track.mjs'
import {cornerSpeed,GATES} from './race.mjs'

// Keep every HUD number out of the stepper. The dash never changes the driver.
export function clock(t) {
  const ms=Math.round(t*1000)
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
export const sectors=[3,6,8]
export function lapParts(car,index) {
  const [a,b,c]=sectors.map(n=>Math.round(car.splits[index*GATES+n-1]*1000))
  return [a,b-a,c-b].map(x=>Number.isFinite(x)?x/1000:null)
}
export function deltaText(t) {
  const ms=Math.round(t*1000)
  return (ms<0?'−':ms>0?'+':'±')+(Math.abs(ms)/1000).toFixed(3)
}
export function latestSplit(car) {
  if(!car.gate) return null
  const lap=Math.floor((car.gate-1)/GATES),i=(car.gate-1)%GATES
  if(!sectors.includes(i+1))return null
  const elapsed=car.splits[car.gate-1]
  // Reference a single complete lap, never a mixture of fastest sectors.
  const history=car.laps.slice(0,lap)
  const best=history.indexOf(Math.min(...history))
  const delta=best<0 ? null : elapsed-car.splits[best*GATES+i]
  return {lap:lap+1,sector:sectors.indexOf(i+1)+1,elapsed,delta,reference:best+1}
}

// The spline has five braking zones. Find the apex inside each window
// from actual curvature, so the arrow, distance and target agree with the road.
export const bends=[[78,128],[295,348],[368,421],[453,513],[708,778]].map(([from,to],index)=>{
  let s=from
  for(let i=from+1;i<=to;i++)if(Math.abs(point(i).k)>Math.abs(point(s).k))s=i
  return {index:index+1,s,right:point(s).k>0,kph:Math.round(cornerSpeed(s)*3.6)}
})
export function upcoming(car) {
  let entry=null
  const look=Math.max(45,Math.min(108,car.speed*2.65))
  for(const b of bends){
    let d=b.s-(car.s%LENGTH)
    if(d< -5)d+=LENGTH
    if(d>look||entry&&entry.distance<d)continue
    const stop=Math.max(0,(car.speed**2-(b.kph/3.6)**2)/28)
    const brake=car.speed>1.45+b.kph/3.6 && d<=stop+car.speed*.38
    entry={...b,distance:Math.max(0,Math.round(d)),brake}
  }
  return entry
}

// The same physical road is occupied across a lap boundary. A coloured
// side indicator names the nearest car alongside or approaching from behind.
export function trafficBehind(cars) {
  const p=cars[0], sides=[null,null]
  for(const o of cars.slice(1)){
    if(o.finished)continue
    let d=p.s-o.s
    d-=Math.round(d/LENGTH)*LENGTH
    if(d< -2.5||d>16)continue
    const offset=o.lane-p.lane
    const index=offset<0?0:1
    if(sides[index]&&sides[index].gap<Math.abs(d))continue
    sides[index]={id:o.id,gap:Math.abs(d),alongside:Math.abs(d)<4.3}
  }
  return sides
}
