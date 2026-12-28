import * as T from '/three.module.js';
import {point,LENGTH,HALF} from './track.mjs';
import {makeCar} from './car.mjs';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const TAU=Math.PI*2;
const {sin,cos}=Math;
function at(s,l=0,h=0){
  const p=point(s);
  return V(p.x-l*p.tz,h,p.z+l*p.tx);
}
const add=(p,x,y,z)=>V(p.x+x,p.y+y,p.z+z);
function texture(w,h,paint){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

// Static solids share vertex colours and flat normals in a few draw calls.
function batch(scene){
  let pos=[],colors=[],uv=[];
  const palette=new Map();
  const ico=new T.IcosahedronGeometry(1,0).attributes.position;
  function tri(a,b,c,key){
    if(!palette.has(key)) palette.set(key,new T.Color(key));
    const {r,g,b:blue}=palette.get(key);
    pos.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    colors.push(r,g,blue,r,g,blue,r,g,blue);
  }
  function quad(a,b,c,d,key){
    tri(a,b,c,key);tri(c,d,a,key);
  }
  function tile(a,b,c,d,from,to){
    quad(a,b,c,d,0xffffff);
    uv.push(0,from,1,from,1,to,1,to,0,to,0,from);
  }
  function rock(o,x,y,z,key,angle=0){
    const vert=i=>add(o,x*(ico.getX(i)*cos(angle)-ico.getZ(i)*sin(angle)),y*ico.getY(i),z*(ico.getZ(i)*cos(angle)+ico.getX(i)*sin(angle)));
    for(let i=0;i<ico.count;i+=3) tri(vert(i),vert(i+1),vert(i+2),key);
  }
  function box(o,w,h,d,key,angle=0){
    const ax=cos(angle)*w/2,az=sin(angle)*w/2,bx=-sin(angle)*d/2,bz=cos(angle)*d/2;
    const p=(i,j,y)=>add(o,ax*i+bx*j,y*h/2,az*i+bz*j);
    const a=p(-1,-1,-1),b=p(1,-1,-1),c=p(1,1,-1),e=p(-1,1,-1);
    const A=p(-1,-1,1),B=p(1,-1,1),C=p(1,1,1),E=p(-1,1,1);
    quad(a,b,c,e,key);quad(E,C,B,A,key);
    quad(A,B,b,a,key);quad(b,B,C,c,key);quad(c,C,E,e,key);quad(e,E,A,a,key);
  }
  function pole(a,b,r,R,key,n=6){
    const v=b.clone().sub(a).normalize();
    const u=V().crossVectors(v,Math.abs(v.y)>.85?V(1):V(0,1)).normalize();
    const w=V().crossVectors(v,u);
    let lastA,lastB;
    for(let i=0;i<=n;i++){
      const p=u.clone().multiplyScalar(cos(i*TAU/n)).addScaledVector(w,sin(i*TAU/n));
      const m=a.clone().addScaledVector(p,r),q=b.clone().addScaledVector(p,R);
      if(i){
        quad(lastA,m,q,lastB,key);
        if(R>0) tri(lastB,q,b,key);
        if(r>0) tri(m,lastA,a,key);
      }
      lastA=m;lastB=q;
    }
  }
  function finish(shadow,receive,opts={}){
    const geo=new T.BufferGeometry();
    const attribute=(data,n)=>new T.Float32BufferAttribute(data,n);
    geo.setAttribute('position',attribute(pos,3));
    geo.setAttribute('color',attribute(colors,3));
    if(uv.length) geo.setAttribute('uv',attribute(uv,2));
    geo.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...opts});
    mat.shadowSide=T.DoubleSide;
    const mesh=new T.Mesh(geo,mat);
    mesh.castShadow=shadow;mesh.receiveShadow=receive;
    mesh.matrixAutoUpdate=false;scene.add(mesh);
    pos=[];uv=[];colors=[];
    return mesh;
  }
  return {tri,quad,box,pole,rock,tile,finish};
}

function atmosphere(scene){
  const worldShader='varying vec3 p; void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}';
  const sky=new T.Mesh(new T.SphereGeometry(790,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,vertexShader:worldShader,fragmentShader:`
      varying vec3 p;
      void main(){
        vec3 dir=normalize(p-cameraPosition);
        float h=clamp(dir.y,0.,1.);
        vec3 c=mix(vec3(.89,.95,.94),vec3(.31,.787,.956),smoothstep(-.03,.225,h));
        c=mix(c,vec3(.048,.397,.792),smoothstep(.15,.78,h));
        float f=max(dot(dir,normalize(vec3(.62,.51,-.58))),0.);
        gl_FragColor=vec4(c+vec3(1.,.86,.55)*(.18*pow(f,16.)+.38*pow(f,180.)+.6*smoothstep(.9992,.9995,f)),1.);
      }`
  }));
  sky.renderOrder=-2;scene.add(sky);
  const seconds={value:0};
  const ocean=new T.Mesh(new T.PlaneGeometry(1450,1450),new T.ShaderMaterial({
    uniforms:{seconds},vertexShader:worldShader,fragmentShader:`
      varying vec3 p; uniform float seconds;
      void main(){
        vec2 v=p.xz-cameraPosition.xz;
        float d=length(v);
        vec2 q=p.xz;
        float t=seconds*.76;
        float wave=sin(q.y*5.2+sin(q.x*.88+t)+t)+sin(q.y*9.+q.x*.77-t)
              +sin(q.x*1.37+q.y*2.2+t*.5);
        vec3 c=mix(vec3(.095,.827,.81),vec3(.025,.498,.768),smoothstep(10.,95.,d));
        c=mix(c,vec3(.69,.88,.929),smoothstep(80.,445.,d));
        float peak=smoothstep(1.85,2.65,wave)*(1.-smoothstep(22.,105.,d));
        float sun=pow(max(0.,dot(normalize(v),vec2(.73,-.68))),14.);
        gl_FragColor=vec4(c+wave*.017*(1.-smoothstep(15.,90.,d))+peak*(.42+.42*sun),1.);
      }`
  }));
  ocean.rotation.x=-Math.PI/2;ocean.position.set(-90,-3.7,0);
  scene.add(ocean);
  return {sky,seconds};
}

function buildCircuit(scene,random){
  const {box,pole,rock,quad,tri,tile,finish}=batch(scene);
  const pick=arr=>arr[Math.floor(random()*arr.length)];
  const coral=0xef4438,white=0xfff8e6,navy=0x152d45,sky=0x11bcbf,yellow=0xffc346;
  const asphalt=texture(768,1024,(g,w,h)=>{
    const img=g.createImageData(w,h),d=img.data;
    for(let x=0;x<w;x++){
      const lane=Math.abs(x-w/2)*12/w;
      const shade=7*Math.exp(-((lane-1.2)**2)*5)+8*Math.exp(-((lane-3.25)**2)*4);
      const streak=random()*2-1;
      for(let y=0;y<h;y++){
        const value=88+streak+random()*19-9.5+sin(x*.06)*1.6-shade;
        const i=4*(y*w+x);
        d[i]=value-7; d[i+1]=value+1;d[i+2]=value+12;d[i+3]=255;
      }
    }
    g.putImageData(img,0,0);
    g.fillStyle='rgba(27,42,50,.14)';
    for(let i=0;i<185;i++) g.fillRect(random()*w,random()*h,random()*2,random()*58);
  });
  asphalt.wrapT=T.RepeatWrapping;
  const N=432,ds=LENGTH/N;
  const strip=(s,e,left,right,y,color)=>quad(at(s,left,y),at(s,right,y),at(e,right,y),at(e,left,y),color);
  for(let i=0;i<N;i++){
    const a=i*ds,b=(i+1)*ds;
    tile(at(a,-HALF),at(a,HALF),at(b,HALF),at(b,-HALF),i/9,(i+1)/9);
  }
  finish(false,true,{map:asphalt});
  for(let i=0;i<N;i++){
    const a=i*ds,b=(i+1)*ds;
    if(i%5===2||i%5===3) strip(a,b,-.082,.082,.018,0xf6f1d8);
    for(const sign of [-1,1]){
      strip(a,b,5.52*sign,5.69*sign,.019,white);
      strip(a,b,5.96*sign,6.76*sign,.012,(i&1)?white:coral);
      strip(a,b,6.755*sign,8.65*sign,0,0xc9b994);
      strip(a,b,6.98*sign,7.09*sign,.013,0xf9e9bf);
    }
  }
  for(let i=0;i<24;i++)for(let j=0;j<3;j++){
    strip((j-1.5)*.5,(j-.5)*.5,i*.5-6,i*.5-5.5,.032,(i+j)%2?white:0x182431);
  }
  for(let i=0;i<8;i++){
    const s=-.99-(i%2)*2-Math.floor(i/2)*7,lane=(i%2?1:-1)*2.1;
    strip(s,s+.11,lane-1.35,lane+1.35,.021,white);
    for(const r of [-1.3,1.3])strip(s-1.82,s,lane+r-.055,lane+r+.055,.021,white);
  }
  finish(false,true);
  // Ground rises along the inland edge. The outer shelf drops to sea level.
  const shore=s=>11.2+1.25*sin(s*.06)+1.1*sin(s*.118)+Math.max(0,9-Math.abs(s-39)*.32);
  const bank=s=>1.7+sin(s*.047)*1.3;
  for(let i=0;i<N;i++){
    const a=i*ds,b=(i+1)*ds;
    const A=shore(a),B=shore(b);
    quad(at(a,8.62),at(a,A,-.35),at(b,B,-.35),at(b,8.62),0xc1cc69);
    quad(at(a,A,-.35),at(a,A+2.2,-2.7),at(b,B+2.2,-2.7),at(b,B,-.35),pick([0xb68e68,0xb9906d,0xc79568]));
    quad(at(a,A+2.2,-2.7),at(a,A+5,-4.1),at(b,B+5,-4.1),at(b,B+2.2,-2.7),0xf8d397);
    quad(at(a,-8.62),at(a,-15,bank(a)),at(b,-15,bank(b)),at(b,-8.62),0x98bd4a);
    tri(at(a,-15,bank(a)),at(b,-15,bank(b)),V(-91,4,0),0x83b053);
  }
  finish(false,true);

  // Kerb walls, split guardrails and timber posts.
  for(let i=0;i<N;i++){
    const a=i*ds,b=(i+1)*ds;
    for(const side of [-1,1]){
      const inner=side*8.55,outer=side*8.94;
      const solid=side===-1 || (a>85 && a<148) || (a>313&&a<364) || (a>713&&a<757);
      const h=solid?.93:.42;
      const c=solid?(i%4<2?coral:white):white;
      quad(at(a,inner,-.02),at(b,inner,-.02),at(b,inner,h),at(a,inner,h),c);
      quad(at(a,inner,h),at(b,inner,h),at(b,outer,h),at(a,outer,h),c);
      quad(at(a,outer,-.08),at(b,outer,-.08),at(b,outer,h),at(a,outer,h),c);
      if(!solid){
        quad(at(a,inner,.75),at(b,inner,.75),at(b,inner,.88),at(a,inner,.88),0x4d7d8b);
        quad(at(a,inner,.88),at(b,inner,.88),at(b,outer,.88),at(a,outer,.88),0xd8ebe4);
        if(i%2===0) box(at(a,inner,.66),.16,.6,.16,navy);
      }
    }
  }
  finish(true,false);

  // The lighthouse sits on a rocky headland beyond the first straight.
  function lighthouse(x,z){
    const centre=(h,dx=0,dz=0)=>V(x+dx,h,z+dz);
    const part=(a,b,r,R,col)=>pole(centre(a),centre(b),r,R,col,16);
    for(let i=0;i<15;i++){
      const a=i*TAU/15;
      rock(centre(-2+random(),6*cos(a),6*sin(a)),3+random()*2,2+random(),4,pick([0xe6af79,0xc68868,0xb77458]),a);
    }
    part(-3.8,1,8.8,6.6,0xe2ad74);
    part(1,1.4,6.7,6,0xa1ba52);
    part(1.4,2.1,2.55,2.55,navy);
    for(let i=0;i<5;i++)part(2+i*1.95,3.95+i*1.95,2.16-.143*i,2.16-.143*(i+1),i%2?coral:white);
    part(11.75,12.05,1.45,2.06,navy);
    part(12.05,12.36,2.12,2.12,white);
    part(12.36,12.65,1.27,1.27,navy);
    part(12.65,14.15,1.14,1.14,0xffcb51);
    part(14.15,14.38,1.4,1.4,navy);
    part(14.38,15.52,1.65,.18,coral);
    part(15.5,16.6,.083,.025,navy);
    for(let i=0;i<12;i++){
      const a=i*TAU/12,b=(i+1)*TAU/12;
      const corner=(t,h)=>centre(h,1.93*cos(t),1.93*sin(t));
      pole(corner(a,12.33),corner(a,13),.042,.042,navy,4);
      pole(corner(a,13),corner(b,13),.05,.05,navy,4);
      if(i%2===0)pole(centre(12.62,1.1*cos(a),1.1*sin(a)),centre(14.25,1.1*cos(a),1.1*sin(a)),.075,.075,navy,4);
    }
    for(let i=0;i<3;i++){
      box(centre(3.05+3.9*i,-.63,1.95-i*.3),.38,.76,.32,navy,.3);
    }
    box(centre(2.8,3.1,-.9),3.6,2.9,3.2,white);
    box(centre(4.35,3.1,-.9),4.1,.36,3.7,coral);
    box(centre(2.5,3.1,.75),.88,1.8,.15,navy);
  }
  lighthouse(25,-50);
  function palm(base,h){
    const tip=add(base,h*(random()-.45)*.33,h,h*(random()-.5)*.3);
    const bend=base.clone().lerp(tip,.51);
    bend.x+=.34;
    pole(add(base,0,-.5,0),bend,h*.045,h*.028,0x925936,7);
    pole(bend,tip,h*.031,h*.022,0xad6a3f,7);
    const start=random()*TAU;
    for(let j=0;j<10;j++){
      const ang=j*2.4+start,L=h*(.37+random()*.2);
      const radial=(r,y,w=0)=>add(tip,L*(r*cos(ang)-w*sin(ang)),L*y,L*(r*sin(ang)+w*cos(ang)));
      const high=j>6?.29:0;
      const mid=radial(.42,.2+high),end=radial(1,high*2-.27-random()*.29);
      const leaf=pick([0x108466,0x169553,0x77ba33,0x398e3d,0x468e29]);
      for(const sign of [-1,1]){
        const side=radial(.46,.062+high,sign*.16);
        tri(tip,side,mid,leaf);
        tri(mid,side,end,leaf);
      }
    }
  }
  // Draw the nearest vegetation in sections so distant trees skip the shadow pass.
  for(let sector=0;sector<8;sector++){
    for(let i=0;i<7;i++){
      const s=(sector*7+i)*LENGTH/56+random()*4;
      const inland=at(s,-10.8-random()*5,.35);
      if(s<155||s>687||s>414&&s<545) palm(inland,6+random()*6);
      else {
        const h=5+random()*7;
        pole(inland,add(inland,0,h,0),1.5,.075,pick([0x175b43,0x166047,0x3c7544]),7);
      }
      if(s>65&&s<769&&random()>.48)palm(at(s,9.7,-.45),5.5+random()*5);
      for(let j=0;j<3;j++){
        const p=at(s+random()*11,-10-random()*5,.75);
        rock(p,1.7+random(),.7+random()*2,1.5+random(),pick([0x438340,0x579c34,0x7fb139,0x256c53]),random()*TAU);
      }
    }
    finish(true,false);
  }
  palm(V(10.52,-.25,-9.35),5.85);
  palm(V(12.8,-.1,-39),5.7);
  palm(V(10.1,-.55,22),9.7);
  // Ochre rock faces backing the western switchbacks.
  for(let i=0;i<66;i++){
    const s=i*12.9+random()*5;
    const h=6+random()*9+Math.max(0,cos((s-389)*.016))*10;
    const p=at(s,-22-random()*6,h*.1);
    rock(p,7+random()*4,h,7+random()*4,pick([0xca875b,0xe4a96a,0xedbb75,0xc38059]),i*.1);
    rock(add(p,0,h*.6,0),6.5,h*.31,7.8,pick([0x74a83c,0x86b948,0x688c40]),i*.13);
  }
  finish(true,false);
  for(let i=0;i<23;i++){
    const a=i*TAU/23, dist=325+random()*100;
    const centre=V(-89+cos(a)*dist,-10,sin(a)*dist);
    const h=17+random()*32;
    for(let j=0;j<4;j++){
      const x=(random()-.5)*99,z=(random()-.5)*62;
      rock(add(centre,x,0,z),24+random()*31,h*(.5+random()*.8),45,pick([0x487c91,0x5585a3,0x597d90]),a+j);
    }
  }
  // Sailboats on the outer channel. Taut triangular sails and coloured spinnakers.
  function boat(x,z,r,ang){
    const local=(a,b,c)=>V(x+r*(a*cos(ang)-c*sin(ang)),-3.62+r*b,z+r*(a*sin(ang)+c*cos(ang)));
    const color=pick([coral,sky,yellow,white]);
    for(const side of [-1,1]){
      quad(local(-2.6,-.17,.58*side),local(-3.1,.6,.84*side),local(3.3,.6,.6*side),local(2.35,-.17,.52*side),white);
      tri(local(3.3,.6,.6*side),local(4,.68,0),local(2.35,-.17,.52*side),white);
    }
    box(local(-.44,.88,0),2.1*r,.7*r,1.2*r,navy,ang);
    pole(local(0,.4,0),local(0,8,0),.06*r,.04*r,navy,4);
    tri(local(-.12,7.93,0),local(-3.18,1.6,.22),local(-.12,1.6,0),white);
    tri(local(.15,7.2,0),local(.15,1.22,0),local(3.5,1.22,-.22),color);
  }
  boat(37,-38,1.1,.28);boat(38,-91,1.45,-.21);
  for(let i=0;i<17;i++){
    const p=at(90+i*41,30+random()*75);
    boat(p.x,p.z,1.1+random()*1.55,random()*2.5);
  }
  finish(false,false);
  for(let i=0;i<21;i++){
    const a=i*TAU/21;
    const p=V(-90+cos(a)*350,39+random()*76,sin(a)*350);
    if(p.x>5&&p.z<0)p.y+=53;
    const w=13+random()*18;
    for(let j=0;j<6;j++){
      const t=(j-2.5)*w*.85;
      rock(add(p,t*sin(a),random()*w*.44,-t*cos(a)),w*(.75+random()*.4),w*(.25+.48*sin(Math.PI*j/5)),w,0xffffff,a+j);
    }
  }
  const clouds=finish(false,false,{emissive:0x819cb1});
  clouds.material.fog=false;

  // Championship arch. The checkerboard timing line directly below is s=0.
  for(const sign of [-1,1]){
    box(V(sign*8.97,2.75,0),.92,5.7,1.02,navy);
    box(V(sign*8.97,1.6,0),1.3,3.3,1.33,coral);
    box(V(sign*8.97,2.62,0),1.33,.41,1.36,white);
    pole(V(sign*8.97,3.26,0),V(sign*7.28,5.47,0),.16,.16,navy);
  }
  box(V(0,5.79,0),19.6,1.96,1,navy);
  box(V(0,6.79,0),19.58,.18,1.08,coral);
  box(V(0,4.81,0),19.58,.12,1.08,yellow);
  const banner=texture(2048,200,(g,w,h)=>{
    g.fillStyle='#10283d';g.fillRect(0,0,w,h);
    for(const side of [0,1]){
      g.fillStyle='#ff5943';
      g.fillRect(side*(w-400),0,400,h);
      for(let i=0;i<8;i++)for(let j=0;j<4;j++){
        if((i+j)%2===1){
          g.fillStyle='#fff4d8';
          g.fillRect(side*(w-400)+i*50,j*50,50,50);
        }
      }
    }
    g.font='italic 1000 154px Arial Black, Arial, sans-serif';
    g.textBaseline='middle';g.textAlign='center';
    g.fillStyle='#fff7d9';g.fillText('CAPE RUN',w/2,h*.535);
    for(let i=0;i<3;i++){
      for(const x of [473+i*33,1470+i*33]){
        g.fillStyle=['#00b8b7','#ffb13d','#ff5034'][i];
        g.beginPath();g.moveTo(x,150);g.lineTo(x+35,50);g.lineTo(x+58,50);g.lineTo(x+23,150);g.fill();
      }
    }
  });
  const panel=new T.Mesh(new T.PlaneGeometry(19.54,1.89),new T.MeshBasicMaterial({map:banner}));
  panel.position.set(0,5.8,.515);scene.add(panel);
  for(const s of [17,26,35,44,53,62,183,192,201,210,429,440,452,614,626,638,804,816,828,840]){
    const side=(s>75&&s<798||s>801)?1:-1;
    const b=at(s,9.68*side);
    const top=add(b,0,4.75,0);
    pole(b,top,.06,.056,navy,5);
    const tail=at(s-.45,9.68*side+side*.85,4.57);
    const edge=add(tail,0,-2.3,0);
    const flag=s%2?coral:sky;
    const a=add(top,0,-1.94,0),b1=add(tail,0,-1.42,0);
    const c=add(tail,0,-1.77,0),d=add(top,0,-2.29,0);
    quad(top,tail,b1,a,flag);
    quad(a,b1,c,d,white);
    quad(d,c,edge,add(top,0,-2.65,0),flag);
  }
  for(const [start,end,sign] of [[104,139,-1],[307,345,-1],[374,407,1],[470,496,-1],[733,761,-1]]){
    for(let s=start;s<end;s+=8){
      const lane=-sign*9.15;
      const origin=at(s,lane,1.94);
      const p=point(s);
      const loc=(x,y)=>add(origin,-x*p.tz*sign-.13*p.tx,y,x*p.tx*sign-.13*p.tz);
      box(origin,1.96,1.41,.16,navy,Math.atan2(p.tx,-p.tz));
      pole(at(s,lane,-.14),origin,.095,.095,navy,5);
      for(const k of [-.43,.32]){
        for(const h of [-1,1])quad(loc(k-.3,h*.53),loc(k+.05,h*.53),loc(k+.47,0),loc(k+.12,0),yellow);
      }
    }
  }
  finish(true,false);

  // Whitewashed cottages and terracotta roofs on the southern headland.
  const island=V(-101,0,198);
  rock(add(island,0,-6,0),57,20,33,0xd3976c,.06);
  rock(add(island,0,-6,0),55,21,32,0x81a54a,.04);
  for(let i=0;i<11;i++){
    const a=TAU*i/11;
    rock(add(island,41*cos(a),-3,23*sin(a)),10,5+random()*5,8,0xd8a47d,a);
  }
  for(let i=0;i<13;i++){
    const row=Math.floor(i/7);
    const offset=i%7-3+.6*row;
    const p=add(island,offset*9,10-offset*offset*.91+5*row,-14+row*10+random()*3);
    const h=4.2+random()*3.2;
    box(add(p,0,h-6,0),7.25,12,6.6,i%4?white:0xffd188);
    const a=add(p,-4,h,-3.81),b=add(p,4,h,-3.81);
    const c=add(p,4,h,3.81),d=add(p,-4,h,3.81);
    const crestA=add(p,-4,h+2.3,0),crestB=add(p,4,h+2.3,0);
    quad(a,b,crestB,crestA,0xd34928);
    quad(d,c,crestB,crestA,0xca4e39);
    tri(a,d,crestA,0xf6d6a4);tri(b,c,crestB,0xf6d6a4);
    box(add(p,2.2,h+1.7,.8),.88,2.5,.71,white);
    for(let w=-2;w<=2;w+=2){
      box(add(p,w,h-1.8,-3.38),1.04,1.86,.18,0x246287);
      box(add(p,w,h-2.82,-3.49),1.49,.19,.43,white);
    }
    if(row) pole(add(p,4.65,-3,0),add(p,4.65,h+4,0),1.34,.06,0x2a7455);
  }
  finish(false,false);

  // Three operating turbines mark the northern bay.
  const rotors=[];
  for(const [x,z,h] of [[-168,-203,26],[-195,-194,23],[-211,-172,27]]){
    const base=V(x,-4,z);
    pole(base,V(x,.73,z),2.65,2.35,0x647d88,10);
    pole(V(x,.73,z),V(x,h,z),1.12,.42,white,8);
    pole(V(x,.73,z),V(x,2.8,z),1.16,1.1,coral,8);
    box(V(x,h,z),1.47,1.45,3.58,white);
    finish(false,false);
    for(let k=0;k<3;k++){
      const a=k*TAU/3;
      const p=(r,w)=>V(r*cos(a)-w*sin(a),r*sin(a)+w*cos(a),0);
      quad(p(.22,-.26),p(3,-.8),p(11.1,-.32),p(11.1,.06),white);
      quad(p(.22,-.26),p(11.1,.06),p(3,.34),p(.22,.21),white);
      quad(p(11.1,-.32),p(12.6,-.21),p(12.6,-.04),p(11.1,.06),coral);
    }
    pole(V(0,0,-.47),V(0,0,.82),.83,.43,white,9);
    const rotor=finish(false,false);
    rotor.matrixAutoUpdate=true;
    rotor.position.set(x,h,z+1.93);
    rotors.push(rotor);
  }
  return rotors;
}

// A fixed-size strip pool. Wheel tracks live in world space and fade with
// race time. No geometry allocation per frame and no streaks across resets.
function rubber(scene) {
  const capacity=320, ttl=3.6;
  const geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(capacity*18),3).setUsage(T.DynamicDrawUsage);
  const ink=new T.BufferAttribute(new Float32Array(capacity*24),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('color',ink);
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geo,material);
  mesh.frustumCulled=false;
  scene.add(mesh);
  const last=Array.from({length:4},()=>({t:0,x:0,z:0,yaw:0,slip:false,lane:0}));
  const born=new Float64Array(capacity).fill(-ttl);
  let cursor=0,previous=-1;
  mesh.visible=false;
  function line(i,a,b,sign) {
    const first=i*6;
    for(let j=0;j<6;j++) {
      const rear=j===0||j===1||j===3;
      const p=rear?a:b;
      const offset=sign*.839+(j===0||j===3||j===5?-.102:.102);
      const x=p.x+offset*cos(p.yaw)+1.31*sin(p.yaw);
      const z=p.z-offset*sin(p.yaw)+1.31*cos(p.yaw);
      pos.setXYZ(first+j,x,.028,z);
    }
  }
  return (game,cars)=>{
    const now=game.time;
    if(now===previous)return;
    if(now<previous||now===0){
      born.fill(-ttl);previous=now;cursor=0;
      for(const p of last)p.slip=false;
      ink.array.fill(0);ink.needsUpdate=true;mesh.visible=false;return;
    }
    if(game.phase!=='race')return;
    previous=now;
    let changed=false;
    for(const c of game.cars){
      const obj=cars[c.id],old=last[c.id],p=obj.position;
      const slide=!c.finished&&!c.offroad&&c.speed>7&&(c.skid>0||c.braking&&c.speed>29);
      if(slide&&old.slip&&Math.abs(old.lane-c.lane)<1.6&&now-old.t<=.255){
        const end={x:p.x,z:p.z,yaw:obj.rotation.y};
        for(const sign of [-1,1]){
          line(cursor,old,end,sign);born[cursor]=now;
          cursor=(cursor+1)%capacity;
        }
        changed=true;
      }
      old.t=now;old.x=p.x;old.z=p.z;old.lane=c.lane;old.yaw=obj.rotation.y;old.slip=slide;
    }
    if(!mesh.visible&&!changed)return;
    let active=false;
    for(let i=0;i<capacity;i++){
      if(born[i]<0)continue;
      const fade=Math.max(0,1-(now-born[i])/ttl);
      for(let j=i*6;j<i*6+6;j++)ink.setXYZW(j,.006,.012,.019,fade*.53);
      if(fade>0)active=true;
      else born[i]=-ttl;
    }
    mesh.visible=active;
    if(changed)pos.needsUpdate=true;
    ink.needsUpdate=true;
  };
}

export function createScene(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(48,1,.17,1120);
  const hemi=new T.HemisphereLight(0xfffaff,0xbec8d3,1.74);
  const sun=new T.DirectionalLight(0xfff3d9,2.13);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:.5,far:116});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00028;sun.shadow.normalBias=.031;
  // Follow the car in whole shadow-map texels to keep distant edges steady.
  const sunOffset=V(-28,46,24);
  const right=V().crossVectors(V(0,1),sunOffset).normalize();
  const up=V().crossVectors(sunOffset,right).normalize();
  const texel=52/sun.shadow.mapSize.x;
  scene.add(hemi,sun,sun.target);
  scene.fog=new T.FogExp2(0xd7edfb,.0039);
  const {sky,seconds}=atmosphere(scene);
  let seed=190907;
  const rotors=buildCircuit(scene,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;});
  const cars=Array.from({length:4},(_,i)=>{
    const car=makeCar(i);
    car.traverse(m=>{
      if(m.isMesh && !m.material.transparent && !m.material.isMeshBasicMaterial){
        m.castShadow=true;m.receiveShadow=true;
      }
    });
    scene.add(car);return car;
  });
  const updateRubber=rubber(scene);
  function resize(){
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6,Math.sqrt(2100000/(w*h))));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  resize();
  let prevTime,prevPhase,clock=0,boost=0,camLane=0;
  function draw(state,t){
    const {phase}=state,hero=state.cars[0];
    const dt=prevTime==null?0:Math.min(.1,Math.max(0,t-prevTime));
    const frozen=phase==='pause'||phase==='finish';
    const grid=phase==='grid';
    if(!frozen)clock+=dt;
    prevTime=t;
    for(let i=0;i<cars.length;i++){
      const c=state.cars[i],mesh=cars[i],p=point(c.s);
      mesh.visible=i===0||(!grid&&(!c.finished||state.time-c.finishTime<1.15));
      mesh.position.set(p.x-c.lane*p.tz,.032,p.z+c.lane*p.tx);
      mesh.rotation.y=Math.atan2(-p.tx,-p.tz)-Math.atan2(c.drift||0,Math.max(17,c.speed))*.66;
      mesh.userData.update(c.s,c.steer,c.boosting,clock,c.braking);
    }
    updateRubber(state,cars);
    const car=cars[0];
    if(grid){
      const aspect=camera.aspect;
      const angle=.55+.038*sin(clock*.26);
      const tall=T.MathUtils.smoothstep(1.23-aspect,0,.52);
      const distance=8.18*Math.max(.96,(1.53-.70*tall)/aspect,1.13*tall);
      camera.position.copy(add(car.position,-sin(angle)*distance,2.03+.12*cos(clock*.42),cos(angle)*distance));
      camera.fov=39.2;
      const heading=angle-Math.atan((.293-.26*tall)*aspect*Math.tan(camera.fov*Math.PI/360));
      const y=-1.43/distance+.111+.059*tall;
      camera.lookAt(add(camera.position,sin(heading),y,-cos(heading)));
    } else {
      if(prevPhase==='grid'||prevPhase==null||phase==='countdown'||Math.abs(camLane-hero.lane)>4){
        camLane=hero.lane;boost=0;
      }
      if(!frozen){
        camLane+=(hero.lane-camLane)*(1-Math.exp(-dt*9));
        boost+=((hero.boosting?1:0)-boost)*(1-Math.exp(-dt*6));
      }
      const velocity=Math.min(1,hero.speed/48);
      const intro=phase==='countdown'||(phase==='pause'&&state.pausedFrom==='countdown');
      const zoom=intro?T.MathUtils.smoothstep(state.countdown,.15,2.72):0;
      const narrow=T.MathUtils.smoothstep(.94-camera.aspect,0,.54);
      const distance=8.22+.8*velocity+.33*boost+zoom*10.2+2.75*narrow;
      const cameraBase=at(hero.s-distance,camLane*.92,3.63+.28*velocity+zoom*4.3+narrow*.42);
      const tangent=point(hero.s),target=at(hero.s+9,hero.lane*.74,1.05);
      cameraBase.x=.52*cameraBase.x+.48*(car.position.x-distance*tangent.tx);
      cameraBase.z=.52*cameraBase.z+.48*(car.position.z-distance*tangent.tz);
      cameraBase.x-=zoom*2.3;
      camera.position.copy(cameraBase);
      target.z+=zoom*8.4;
      target.x-=zoom*1.7;
      camera.fov=52+velocity*5.3+boost*4.2-zoom*4+narrow*6;
      camera.lookAt(target);
    }
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    seconds.value=clock;
    rotors.forEach((rotor,i)=>{rotor.rotation.z=i*.83-clock*(.58+i*.056);});
    const focus=at(hero.s+8);
    for(const axis of [right,up]){
      const offset=focus.dot(axis);
      focus.addScaledVector(axis,Math.round(offset/texel)*texel-offset);
    }
    sun.target.position.copy(focus);
    sun.position.copy(focus).add(sunOffset);
    renderer.render(scene,camera);
    prevPhase=phase;
  }
  return {draw,resize};
}
