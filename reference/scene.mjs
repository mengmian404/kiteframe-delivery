import * as T from '/three.module.js'
import {ATTACK,stage} from './combat.mjs'

const PI=Math.PI,TAU=2*PI
const ramp=(a,b,x)=>Math.max(0,Math.min(1,(x-a)/(b-a)))
const smooth=x=>x*x*(3-2*x)
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
}
const materials=new Map()
function paint(color){
  if(typeof color!=='string')return color
  if(!materials.has(color)){
    const m=color.startsWith('!')?new T.MeshBasicMaterial({color:color.slice(1)}):
      new T.MeshStandardMaterial({color,roughness:.63,metalness:.08,flatShading:true})
    materials.set(color,m)
  }
  return materials.get(color)
}
const poly=new T.IcosahedronGeometry(1,1)
const round=new T.SphereGeometry(1,18,12),facet=new T.IcosahedronGeometry(1,0)
function shape(parent,geo,mat,x=0,y=0,z=0,sx=1,sy=1,sz=1){
  const m=new T.Mesh(geo,paint(mat))
  m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m)
  return m
}
const oval=(p,col,x,y,z,rx,ry,rz=rx,geo=round)=>shape(p,geo,col,x,y,z,rx,ry,rz)
function rod(p,col,a,b,ra,rb=ra,n=7){
  const u=new T.Vector3(...a),v=new T.Vector3(...b)
  const mid=u.clone().add(v).multiplyScalar(.5)
  const m=shape(p,new T.CylinderGeometry(rb,ra,u.distanceTo(v),n),col,...mid.toArray())
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize())
  return m
}
function disk(g,radius,height,col,zScale=1,width=.025){
  const m=shape(g,new T.RingGeometry(radius-width,radius,72),col,0,height,0)
  m.rotation.x=-PI/2;m.scale.y=zScale;return m
}
// Merge opaque scenery by material once, so repeated bark and leaves cost few draws.
function freeze(g){
  g.updateWorldMatrix(true,true)
  const inv=g.matrixWorld.clone().invert()
  const buckets=new Map()
  g.traverse(m=>{
    if(!m.isMesh)return
    const mat=m.material
    if(!buckets.has(mat))buckets.set(mat,{pos:[],norm:[]})
    const out=buckets.get(mat)
    const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,m.matrixWorld))
    out.pos.push(...geo.attributes.position.array);out.norm.push(...geo.attributes.normal.array)
    geo.dispose()
  })
  g.clear()
  for(const [mat,b] of buckets){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(b.pos,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(b.norm,3))
    shape(g,geo,mat)
  }
}
function radial(col,opacity,power=2){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{tone:{value:new T.Color(col)},power:{value:power},alpha:{value:opacity}},
    vertexShader:'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:`varying vec2 v;uniform vec3 tone;uniform float alpha;uniform float power;
     void main(){ float a=pow(max(0.,1.-2.*length(v-.5)),power);gl_FragColor=vec4(tone,a*alpha);
     #include <colorspace_fragment>
     }`
  })
}
function backdrop(root){
  let seed=4923
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const far=group(root), set=group(root)
  const sky=new T.ShaderMaterial({
    depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec2 v;
    void main(){
     vec2 p=(v-vec2(.5,.43))*vec2(2.,1.);
     float d=length(p);
     vec3 teal=vec3(.019,.168,.17), edge=vec3(.002,.025,.047);
     vec3 col=mix(teal,edge,smoothstep(.09,.49,d));
     col+=vec3(.65,.45,.13)*pow(max(0.,1.-2.5*d),3.);
     col=mix(col,vec3(1.,.82,.39),1.-smoothstep(.097,.098,d));
     gl_FragColor=vec4(col,1.);
     #include <colorspace_fragment>
    }`
  })
  shape(root,new T.PlaneGeometry(60,30),sky,0,1,-23)
  // Staggered trunks, scalloped canopies and sloped boughs frame a moonlit opening.
  for(let layer=0;layer<3;layer++){
    const hue=['!#326365','!#184851','!#0a313b'][layer]
    const leaf=['!#346b65','!#1a5554','!#0e3f48'][layer]
    for(let i=0;i<20;i++){
      const x=(i-9.5)*1.8+random()-.5,z=-18+layer*5+random()
      const h=4+random()*10,r=.28+random()*.62
      if(Math.abs(x)<4.5){
        oval(far,hue,x,-3.8+layer*.65,z,3.2,1.45,1.4,poly);continue
      }
      const lean=x*.09*(random()-.24)
      rod(far,hue,[x,-7,z],[x+lean,h,z],r,r*.56,7)
      for(let j=0;j<3;j++){
        const y=h*(j+1)/4-2, s=random()>.5?-1:1
        rod(far,hue,[x+lean*.45,y,z],[x+s*2.9,y+2,z+.3],r*.54,.15,6)
        oval(far,leaf,x+2.4*s,y+2.8,z,2.8,1.45,1.65,poly)
      }
      oval(far,hue,x,-3.4,z,4,2.1,2.1,poly)
    }
  }
  for(let i=0;i<260;i++){
    const x=(random()-.5)*28
    oval(far,'!#3f7767',x,-2.55+Math.abs(x)*.055+random()*.46,-15+random()*4,.36,.7,.5,facet)
  }
  for(let s of [-1,1]){
    rod(far,'!#09262e',[s*7.4,-6,-4.2],[s*8.8,8.5,-4],1.18,.75)
    rod(far,'!#09262e',[s*8.3,3.6,-4],[s*3.5,5.3,-4.2],.36,.1)
    for(let i=0;i<21;i++){
      const x=s*(3.8+random()*5.6),y=4.74+random()*.8
      const a=oval(far,i%2?'!#173d3e':'!#092d35',x,y,-4.2+random(),.52,.97,.31,poly)
      a.rotation.z=(random()-.5)*2
    }
  }
  freeze(far)
  // The central log is flattened in Z to keep its front bark in view.
  const flat=.48
  shape(set,new T.CylinderGeometry(6.39,6.51,2.2,44),'#623d37',0,-1.18,0,1,1,flat)
  for(let i=0;i<52;i++){
    const a=i*TAU/52
    const x=6.36*Math.cos(a),z=6.36*flat*Math.sin(a)
    const strip=shape(set,new T.CylinderGeometry(.46,.54,2.4,6),['#7a4b37','#5b3637','#895239','#60443a'][i%4],x,-1.31-random()*.12,z,1,1,flat)
    strip.rotation.y=a*.55
  }
  shape(set,new T.CylinderGeometry(6.54,6.6,.15,72),'#9a613f',0,-.095,0,1,1,flat)
  shape(set,new T.CylinderGeometry(6.26,6.28,.06,72),'#db9851',0,-.03,0,1,1,flat)
  for(const [r,w] of [[1.15,.05],[1.25,.02],[2.5,.04],[3.1,.035],[3.19,.045],[4.5,.066],[5.6,.04],[6.1,.07]]){
    disk(set,r,.008,'#b27848',flat,w)
  }
  disk(set,5.95,.013,'!#ffe7a0',flat,.034)
  for(let i=0;i<8;i++){
    const a=i*PI/4
    const m=shape(set,new T.RingGeometry(.08,.17,4),'!#ffe7a0',5.78*Math.sin(a),.016,5.78*flat*Math.cos(a))
    m.rotation.x=-PI/2;m.scale.y=.7
  }
  for(let i=0;i<9;i++){
    const x=(i-4)*2.2+random()*.4,z=-3.4-random()*.6
    const h=.65+random()*.9
    if(Math.abs(x)<2)continue
    rod(set,'#e9c38e',[x,-1.2,z],[x+.12,h-.55,z],.31,.13)
    oval(set,'#dc5836',x+.12,h-.52,z,.69,.39,.62,poly)
    for(let k=0;k<4;k++)oval(set,'#fff0c3',x-.2+k*.184,h-.42+Math.sin(k)*.11,z+.48,.076,.053,.075,facet)
  }
  for(let i=0;i<120;i++){
    const x=(random()-.5)*18,z=random()*1.3-3.71
    if(Math.abs(x)<3)continue
    const leaf=oval(set,i%3===0?'#4f914a':'#277462',x,-.36+random()*.56,z,.14,.3+random()*.68,.11,facet)
    leaf.rotation.z=random()*1.8-.9
  }
  // Near silhouettes at the sides stay below the playable lane.
  for(let s of [-1,1])for(let i=0;i<42;i++){
    const x=s*(3.65+random()*3.6)
    const leaf=oval(set,['#164b3e','#205344','#0b3e43'][i%3],x,-1.13+random()*.52,2.7+random()*.8,.26,.48+random()*.53,.18,facet)
    leaf.rotation.z=s*(random()*1.8-.9)
  }
  freeze(set)
  const motes=group(root)
  const glints=[]
  for(let i=0;i<52;i++){
    const x=13*(random()-.5),y=random()*6-.1,z=-random()*5-.25
    const dot=oval(motes,i%3?'!#fff2af':'!#9ce1d0',x,y,z,.025,.025,.025,facet)
    glints.push({dot,x,y,r:random()*.038+.017})
  }
  return t=>glints.forEach(({dot,x,y,r},i)=>{
    dot.position.y=y+Math.sin(t*.79+i*1.8)*.23
    dot.position.x=x+Math.sin(t*.34+i*3.5)*.25
    dot.scale.setScalar(r*(.61+.35*Math.sin(t*2+i)))
  })
}
function armor(hex){
  return new T.MeshStandardMaterial({color:hex,roughness:.31,metalness:.25})
}
const groundGlow=radial('#301623',.91,1.12)
function actor(scene,side){
  const root=group(scene)
  const shadow=shape(root,new T.PlaneGeometry(3.1,2.05),groundGlow,0,.025,0)
  shadow.rotation.x=-PI/2
  const pivot=group(root),body=group(pivot,0,.88,0),shell=group(body,-.36,.06,0),head=group(body,.52,.12,0)
  // Both models face +X in their local space. The rival turns 180° around Y.
  pivot.rotation.y=side===1?-.17:PI+.17
  pivot.scale.x=.91
  const hero=side===1
  const plate=armor(hero?'#13c9ba':'#ff6535')
  const under=armor(hero?'#0d616b':'#8f3041')
  const rim=armor(hero?'#aedec2':'#fdb749')
  const edge=hero?'#ffe588':'#ffe9b2'
  const dark=hero?'#112b42':'#41283a'
  const black=armor('#101d29')
  const pale='!#fff2bd',yellow='!#ffd057'
  const leftLegs=[]
  oval(body,dark,-.08,-.11,0,.82,.47,.56)
  // Elytra halves split at the dorsal seam and overlap the abdomen.
  oval(shell,under,-.08,-.01,0,.76,.62,.63)
  for(let sign of [-1,1]){
    const z=sign*.23
    const half=oval(shell,plate,-.12,.14,z,.74,.58,.434)
    half.rotation.z=.29
    oval(shell,rim,-.37,.44,sign*.546,.12,.078,.036)
    for(let k=0;k<3;k++){
      const x=-.44+k*.31
      oval(shell,k===1?rim:under,x,.09+Math.sin(k)*.08,sign*.644,.081,.105,.023)
    }
    for(let k=0;k<3;k++){
      const hip=new T.Vector3((k-1)*.56,-.22,.31*sign)
      const knee=new T.Vector3(),ankle=new T.Vector3(),axis=new T.Vector3(),up=new T.Vector3(0,1,0)
      const first=shape(pivot,new T.CylinderGeometry(.123,.1,1,7),dark)
      const second=shape(pivot,new T.CylinderGeometry(.068,.123,1,7),dark)
      const joint=oval(pivot,under,0,0,0,.13,.14,.14)
      const foot=oval(pivot,black,0,0,0,.184,.103,.125)
      function segment(mesh,a,b){
        axis.subVectors(b,a)
        mesh.position.lerpVectors(a,b,.5)
        mesh.scale.y=axis.length()
        mesh.quaternion.setFromUnitVectors(up,axis.normalize())
      }
      // The feet stay planted in pivot space as the carapace pitches.
      const shoulder=hip.clone()
      leftLegs.push((p,t,stance,dead)=>{
        shoulder.copy(hip).applyMatrix4(body.matrix)
        const phase=p.stride+PI*k+(sign<0?PI:0)
        const stride=p.walking ? .19*Math.sin(phase):0
        const lift=p.walking ? .16*Math.max(0,Math.cos(phase)):0
        if(dead){
          ankle.set((k-1)*.89,-.78+.038*Math.cos(phase+t*7),.69*sign).applyMatrix4(body.matrix)
          knee.set((k-1)*.71,-.34,.57*sign).applyMatrix4(body.matrix)
        }else{
          ankle.set(-.145+(k-1)*.96+stride+stance*.09,.101+lift+(p.y>.1 ? .175:0),sign*.73)
          knee.lerpVectors(shoulder,ankle,.48)
          knee.y+=.15+.02*Math.sin(t*2.9+phase)
          knee.z+=sign*.145
          knee.x+=(k-1)*.087
        }
        foot.position.copy(ankle);joint.position.copy(knee)
        segment(first,shoulder,knee);segment(second,knee,ankle)
      })
    }
  }
  oval(head,dark,.03,.025,0,.53,.48,.52)
  oval(head,plate,-.02,.196,0,.56,.45,.55)
  for(let sign of [-1,1]){
    const z=sign*.43
    oval(head,edge,.327,.057,z,.184,.188,.093)
    oval(head,black,.376,.071,z*1.15,.113,.135,.055)
    oval(head,'!#fff8db',.404,.123,z*1.26,.037,.041,.026)
    const brow=oval(head,under,.303,.25,z,.235,.074,.088)
    brow.rotation.z=-.29
    rod(head,dark,[-.15,.42,z*.71],[-.24,.726,z*.97],.039,.027)
    rod(head,dark,[-.24,.726,z*.97],[-.03,.81,z*1.11],.03,.025)
    oval(head,rim,-.03,.81,z*1.11,.092,.063,.073)
  }
  const weapon=group(head,.327,-.098,0)
  for(let sign of [-1,1]){
    const z=sign*.22
    if(hero){
      // Forked stag jaws: paired curved blades with an inner tooth.
      rod(weapon,under,[0,0,z],[.337,-.085,z*1.67],.14,.117)
      rod(weapon,edge,[.337,-.085,z*1.67],[.632,.057,z*1.34],.121,.09)
      rod(weapon,edge,[.632,.057,z*1.34],[.784,.318,z*.71],.09,.01)
      rod(weapon,edge,[.471,-.021,z*1.52],[.532,.127,z*.69],.069,.005)
    }else{
      rod(weapon,edge,[0,0,z],[.27,-.02,z*1.26],.114,.081)
      rod(weapon,edge,[.27,-.02,z*1.26],[.44,.16,z],.081,.007)
    }
  }
  if(!hero){
    // A single swept horn with a split golden tip distinguishes the rival.
    rod(weapon,under,[.03,.17,0],[.377,.355,0],.239,.179)
    rod(weapon,edge,[.377,.355,0],[.55,.783,0],.182,.079)
    for(let sign of [-1,1])rod(weapon,edge,[.55,.783,0],[.53+sign*.144,.985,0],.08,.004)
  }
  const guard=shape(pivot,new T.TorusGeometry(.83,.046,8,44),'!#b5f8ff',.91,1,0)
  guard.rotation.y=1.05
  const badge=group(pivot,0,2.29,0)
  rod(badge,yellow,[0,.01,0],[0,.326,0],.047,.108)
  oval(badge,pale,0,-.116,0,.065,.065,.066,facet)
  const cue=shape(badge,new T.TorusGeometry(.345,.025,8,40),'!#8affe8',0,.1,0)
  const stunStars=[]
  for(let i=0;i<3;i++)stunStars.push(oval(pivot,yellow,0,2.15,0,.1,.155,.1,facet))
  const hurt=shape(pivot,new T.PlaneGeometry(3,2.7),radial('#ff8939',.66),0,.93,.8)
  return (p,t)=>{
    const state=stage(p)
    const hit=p.attack,rule=hit?ATTACK[hit.type]:null
    const heavy=hit?.type==='heavy'
    const wind=state==='wind'?smooth(hit.age/rule.wind):0
    const thrust=state==='active'?1:state==='recover'?1-smooth(ramp(0,rule.recover,hit.age-rule.wind-rule.active)):0
    const guardOn=state==='guard',hurtNow=state==='hurt'||state==='dazed',dead=state==='down'
    const recoil=hurtNow?Math.min(1,p.stun/8):0,step=p.walking?Math.sin(p.stride):0
    const breath=.037*Math.sin(t*3.5+side)
    root.position.x=p.x
    pivot.position.y=p.y
    shadow.scale.setScalar(1/(1+p.y*.42))
    body.position.y=.88+breath+.07*Math.abs(step)-.15*wind-(guardOn ? .154:0)- (dead ? .19:0)
    body.position.x=-.14+thrust*(heavy ? .26:.13)-wind*.14-recoil*.19
    body.rotation.z=dead?2.86:recoil*.44+wind*.17-thrust*.186+step*.052
    shell.rotation.z=.11*Math.sin(t*3.2+side)+wind*.15
    head.rotation.z=wind*(heavy?-.56:-.2)+thrust*(heavy ? .43:.16)+(guardOn?-.36:0)+breath
    head.position.x=.52+thrust*(heavy ? .22:.11)-(guardOn ? .08:0)
    weapon.rotation.z=.045*Math.sin(t*4)+thrust*.1-wind*.13
    weapon.scale.x=.69+thrust*(heavy ? .51:.28)
    badge.visible=heavy&&hit.age<=rule.wind
    cue.visible=heavy&&hit.age>rule.wind-6
    badge.scale.setScalar(1+wind*.52)
    guard.visible=guardOn;guard.scale.setScalar(p.guard<=6?1.16:.96)
    guard.material=paint(p.guard<=6?'!#fff2aa':'!#b5f8ff')
    hurt.visible=p.flash>0&&!dead;hurt.material.uniforms.alpha.value=p.flash/8
    body.updateMatrix()
    for(const placeFeet of leftLegs)placeFeet(p,t,thrust,dead)
    stunStars.forEach((m,i)=>{
      m.visible=state==='dazed';m.rotation.z=t*3
      m.position.x=.39*Math.cos(t*8+i*TAU/3);m.position.z=.39*Math.sin(t*8+i*TAU/3)
    })
  }
}
function sparks(scene){
  const fx=group(scene)
  const rays=Array.from({length:11},(_,i)=>oval(fx,'!#ffec83',0,0,0,.05,.24,.04,facet))
  return s=>{
    const hit=s.event
    fx.visible=!!hit && s.phase==='fight' && s.frame-hit.at<14
    if(!fx.visible)return
    fx.position.set(hit.x,hit.y,.9)
    const k=(s.frame-hit.at)/14,r=.22+.94*k
    rays.forEach((m,i)=>{
      const a=i*TAU/rays.length
      m.scale.set(.06*(1-k),.17*(1-k),.046)
      m.position.set(r*Math.sin(a),r*Math.cos(a),.02*i)
      m.rotation.z=-a
      m.material=paint(hit.kind==='hit'?i%2?'!#ff9c39':'!#fff4ae':'!#c1fbff')
    })
  }
}
export function makeStage(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,16/9,.1,70)
  scene.background=new T.Color('#163d42')
  const sky=new T.HemisphereLight(0xfffff5,0xb3918b,1.68)
  const key=new T.DirectionalLight(0xffedc4,2.04);key.position.set(-3,8,6)
  const rim=new T.DirectionalLight(0xffcc7b,2.64);rim.position.set(2,5,-5)
  scene.add(sky,key,rim)
  const forest=backdrop(scene),left=actor(scene,1),right=actor(scene,-1),fx=sparks(scene)
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  function resize(){
    const {clientWidth:w,clientHeight:h}=canvas
    camera.aspect=w/h
    camera.fov=2*Math.atan(3.87/14.6*Math.max(1,(16/9)/camera.aspect))*180/PI
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))
    renderer.setSize(w,h,false)
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  return (s,t)=>{
    const n=s.event?s.frame-s.event.at:50
    const shake=!reduced.matches&&s.phase==='fight'&&n<8&&s.event.kind==='hit'?(1-n/8)*(s.event.type==='heavy' ? .108:.043):0
    camera.position.set(Math.sin(n*3)*shake,3.97+Math.cos(n*4)*shake,14.4)
    camera.lookAt(0,1.1,0)
    forest(t);left(s.players[0],t);right(s.players[1],t);fx(s)
    renderer.render(scene,camera)
  }
}
