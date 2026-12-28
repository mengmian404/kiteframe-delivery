import * as THREE from '/three.module.js';

// Distances are metres. All non-animated parts share the same two vertex-coloured draws.
const liveries = [
  [0xff870a,0x102946,0xfff2ce,'07'],
  [0x0cd3be,0x123058,0xffde50,'32'],
  [0xe73344,0xffedd2,0x292441,'51'],
  [0x7954df,0xffb02b,0xfff8df,'86']
];
const tire = 0x141922, ink = 0x0a1522, gun = 0x303b49, silver = 0xb2c6cb;
const paint = new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,specular:0x383d42,shininess:48});
const satin = new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,specular:0x15191e,shininess:24});
const lit = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
const flare = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false,
  blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,forceSinglePass:true});
const shade = new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide});
shade.forceSinglePass=true;
const tau = 2*Math.PI;
const colours = new Map();
function rgb(hex) {
  if (!colours.has(hex)) colours.set(hex,new THREE.Color(hex).toArray());
  return colours.get(hex);
}
function batch(){
  const vertices=[], colors=[];
  function tri(a,b,c,color,cb=color,cc=color){
    vertices.push(...a,...b,...c);
    colors.push(...rgb(color),...rgb(cb),...rgb(cc));
  }
  function q(a,b,c,d,color,other=color){
    tri(a,b,c,color,color,other); tri(a,c,d,color,other,other);
  }
  function poly(points,col){
    for (let j=2;j<points.length;j++) tri(points[0],points[j-1],points[j],col);
  }
  function connect(a,b,col,closed=true){
    for(let j=0;j<a.length-(closed?0:1);j++){
      let k=(j+1)%a.length;
      q(a[j],a[k],b[k],b[j],Array.isArray(col)?col[j]:col);
    }
  }
  function prism(a,b,col){
    connect(a,b,col); poly(a,col); poly(b,col);
  }
  function finish(mat){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    if(!mat.isMeshBasicMaterial) g.computeVertexNormals();
    return new THREE.Mesh(g,mat);
  }
  return {tri,q,poly,connect,prism,finish};
}
const mix=(a,b,t)=>a.map((v,j)=>v+(b[j]-v)*t);
const shift=(a,x,y,z)=>a.map(([u,v,w])=>[u+x,v+y,w+z]);
function rect(map,x,y,w,h,r=0){
  return (r ? [[-w+r,-h],[w-r,-h],[w,-h+r],[w,h-r],[w-r,h],[-w+r,h],[-w,h-r],[-w,-h+r]]
            : [[-w,-h],[w,-h],[w,h],[-w,h]]).map(([u,v])=>map(u+x,v+y));
}
function circle(map,r,n=24){
  return Array.from({length:n},(_,j)=>map(Math.cos(tau*j/n)*r,Math.sin(tau*j/n)*r));
}
function strip(B,map,x,y,w,h,col,r=0){B.poly(rect(map,x,y,w,h,r),col)}

// Hand-drawn slanted race numerals. Mapping them onto each surface avoids a texture atlas.
function numbers(B,map,text,unit,col){
  const code={0:'abcdef',1:'bc',2:'abged',3:'abgcd',5:'afgcd',6:'afgecd',7:'abc',8:'abcdefg'};
  const seg=[[0,.68,1],[.36,.34,0],[.36,-.34,0],[0,-.68,1],[-.36,-.34,0],[-.36,.34,0],[0,0,1]];
  [...text].forEach((digit,i)=>{
    for(const k of code[digit]){
      const [u,v,flat]=seg[k.charCodeAt(0)-97];
      const f=(x,y)=>map(unit*(u+(flat?x:y)+(v+(flat?y:x))*.145+(i-.5)*1.05),unit*(v+(flat?y:x)));
      strip(B,f,0,0,flat?.37:.35,.114,col,.061);
    }
  });
}
function roundel(B,map,text,r){
  B.poly(circle((x,y)=>map(x,y,0),r,32),ink);
  B.poly(circle((x,y)=>map(x,y,.002),r*.926,32),0xfff3da);
  numbers(B,(x,y)=>map(x,y,.004),text,r*.672,0x112643);
}
function wingMark(B,map,col){
  // A compact hand-lettered team badge follows the top of the airfoil.
  const runs=[
    [[.38,.46],[-.26,.46],[-.4,.31],[-.4,-.32],[-.26,-.46],[.38,-.46]],
    [[-.4,-.46],[-.4,.32],[-.22,.46],[.26,.46],[.4,.32],[.4,-.46]],
    [[-.39,-.46],[-.39,.46],[.22,.46],[.4,.3],[.4,.075],[.22,-.065],[-.39,-.065]],
    [[.4,.46],[-.4,.46],[-.4,-.46],[.4,-.46]]
  ];
  runs.forEach((points,j)=>{
    const pt=(x,y)=>map((x+y*.16+(j-1.5)*1.15)*.165,y*.172);
    const line=([x,y],[u,v])=>{
      const d=Math.hypot(u-x,v-y),a=(u-x)/d*.085,b=(v-y)/d*.085;
      B.q(pt(x-a-b,y-b+a),pt(u+a-b,v+b+a),pt(u+a+b,v+b-a),pt(x-a+b,y-b-a),col);
    };
    for(let k=1;k<points.length;k++)line(points[k-1],points[k]);
    if(j===1||j===3)line([-.38,-.02],[.32,-.02]);
  });
}

function wheelGeometry(){
  const B=batch();
  const ring=(x,r,n=24)=>circle((y,z)=>[x,y,z],r,n);
  const profile=[[-.117,.277],[-.113,.306],[-.095,.328],[-.072,.337],[.072,.337],[.096,.328],[.112,.31],[.119,.272],[.116,.232],[.119,.224],[.116,.211],[.103,.201],[.071,.193]];
  const cols=[tire,0x1d232d,tire,0x191d24,tire,0x222732,0x161b23,0x242934,gun,0xd3e0df,0x687582,gun];
  for(let j=1;j<profile.length;j++)B.connect(ring(...profile[j-1]),ring(...profile[j]),cols[j-1]);
  B.poly(ring(-.117,.277),tire);
  B.poly(ring(.071,.194),ink);
  B.poly(ring(.074,.159),0x525962);
  B.poly(ring(.075,.11),gun);
  for(let j=0;j<8;j++){
    const a=j*tau/8;
    const p=(r,offset,x)=>[x,Math.cos(a+offset)*r,Math.sin(a+offset)*r];
    const edge=[p(.045,-.36,.118),p(.194,-.014,.11),p(.196,.19,.11),p(.045,.24,.118)];
    B.connect(edge,shift(edge,-.024,0,0),0x596272);
    B.poly(edge,0xf1e5ce);
    B.q(p(.082,.055,.119),p(.177,.068,.115),p(.177,.114,.115),p(.082,.138,.119),silver);
  }
  B.connect(ring(.106,.07,12),ring(.126,.062,12),0x798897);
  B.poly(ring(.126,.062,12),ink);
  B.poly(ring(.128,.037,8),0xf89423);
  return B.finish(satin).geometry;
}

function contactPatch(){
  const pos=[],col=[];
  function point(i,t,a){
    const x=Math.cos(i*tau/36),z=Math.sin(i*tau/36);
    pos.push(Math.sign(x)*Math.sqrt(Math.abs(x))*1.19*t,.012,Math.sign(z)*Math.sqrt(Math.abs(z))*2.31*t);
    col.push(.003,.007,.014,a);
  }
  for(let i=0;i<36;i++){
    point(i,0,.87); point(i,.79,.68);point(i+1,.79,.68);
    point(i,.79,.68);point(i,1,0);point(i+1,1,0);
    point(i,.79,.68);point(i+1,1,0);point(i+1,.79,.68);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,4));
  return g;
}
let wheel,shadow;
const axle=[-1.31,1.31];
export function makeCar(i=0){
  const [body,band,pin,no]=liveries[i%4];
  const G=new THREE.Group(),B=batch(),L=batch(),F=batch(),stop=batch();
  G.name='Cape Run • '+no;
  wheel ??= wheelGeometry();
  shadow ??= contactPatch();
  G.add(new THREE.Mesh(shadow,shade));
  const wheels=[];
  for(const s of [-1,1])for(const z of axle){
    const w=new THREE.Mesh(wheel,satin);
    w.scale.x=s;w.position.set(s*.839,.338,z); G.add(w);
    w.rotation.order='YXZ';wheels.push(w);
  }
  // Lofted fenders. The raised shoulders are sampled on the same stations as the wheel wells.
  const stations=[
    [-2.1,.775,.495],[-2.055,.851,.526],[-1.925,.902,.581],
    [-1.7,.948,.635],[-1.31,.966,.694],[-.95,.935,.741],
    [-.78,.91,.758],[-.49,.896,.766],[.48,.896,.788],[.86,.933,.802],
    [1.31,.984,.828],[1.68,.983,.837],[1.934,.951,.818],[2.045,.921,.804],[2.085,.872,.776]
  ];
  const sections=new Set([...stations.map(p=>p[0]),-1.74,-.89,.89,1.74]);
  for(const z of axle)for(let j=0;j<=14;j++)sections.add(z-.398*Math.cos(j*Math.PI/14));
  const profile=z=>{
    const i=Math.max(1,stations.findIndex(([k])=>k>=z));
    const a=stations[i-1],b=stations[i];
    return mix(a,b,(z-a[0])/(b[0]-a[0]));
  };
  const stripe=[0,.123,.148,.172,.598,.736,.818,.912,.973,1,1,.987,.959];
  const panels=[band,pin,body,body,body,body,body,body,body,body,band,ink];
  function section(z,s){
    const [,w,h]=profile(z),d=Math.abs(Math.abs(z)-1.31);
    const swell=Math.max(0,1-d*d/.52);
    const base=d<=.398001?.34+Math.sqrt(Math.max(0,.398**2-d*d)):.127;
    const edge=Math.max(base+.038,h-.08+swell*.067);
    const deck=[h,h,h,h,h-.004,h+.062*swell,h+.116*swell-.009,h+.101*swell-.02,
      Math.max(h+.064*swell-.04,edge+.024),edge,base+(edge-base)*.248,base+(edge-base)*.133,base];
    return stripe.map((t,j)=>[s*t*w,deck[j],z]);
  }
  const zs=[...sections].sort((a,b)=>a-b);
  for(const s of [-1,1]){
    let prev;
    for(const z of zs){
      const ring=section(z,s);
      if(prev){
        B.connect(prev,ring,panels,false);
        const off=Math.abs((prev[0][2]+z)*.5);
        if(Math.abs(off-1.31)<.398){
          const a=prev.at(-1),b=ring.at(-1);
          B.q(a,b,[s*.717,b[1],b[2]],[s*.717,a[1],a[2]],ink);
          B.q(a,b,[b[0]+s*.007,b[1]+.025,b[2]],[a[0]+s*.007,a[1]+.025,a[2]],gun);
        }
      }
      prev=ring;
    }
    for(const z of [-2.1,2.085]){
      const p=section(z,s);
      const centre=[0,.127,z];
      for(let j=1;j<p.length;j++)B.tri(centre,p[j-1],p[j],body);
    }
    // Opaque well liners and inset rocker, swept air intake ahead of the rear axle.
    for(const z of axle)B.poly(circle((u,v)=>[s*.71,Math.max(.055,.338+v),z+u],.389),ink);
    const flank=(u,v)=>[s*(profile(u)[1]+.004),v,u];
    const side=(u,v)=>flank(u*s,v);
    const sidePanel=[[-.895,.16],[-.81,.116],[.813,.116],[.915,.18],[.89,.218],[-.876,.205]].map(([u,v])=>flank(u,v));
    B.prism(sidePanel,shift(sidePanel,s*.042,0,0),band);
    for(const z of [-.825,-.49,.48,.83]){
      const end=z===-.825?-.49:z===-.49?.48:z===.48?.83:.89;
      strip(B,flank,(z+end)/2,.31,(end-z)/2,.041,band);
      strip(B,flank,(z+end)/2,.366,(end-z)/2,.009,pin);
    }
    B.poly([[.354,.534],[.765,.654],[.848,.593],[.772,.303],[.66,.298]].map(([u,v])=>[s*(profile(u)[1]+.016),v,u]),ink);
    for(let n=0;n<3;n++){
      const a=.516+n*.086;
      B.q(flank(a,.57),flank(a+.028,.58),[s*.963,.384,a+.134],[s*.96,.38,a+.108],gun);
    }
    roundel(B,(x,y,t)=>[s*(.905+t),.484+y,-.073-x*s],no,.226);
    const seam=(z,y)=>[s*(profile(z)[1]+.006),y,z];
    for(const [[u,v],[z,y]] of [
      [[-.69,.68],[-.686,.415]],[[-.686,.415],[-.642,.225]],
      [[.33,.674],[.321,.512]],[[.321,.512],[.193,.23]]]){
      B.q(seam(u,v),seam(z,y),seam(z+.009,y),seam(u+.009,v),0x49312e);
    }
    strip(B,side,-s*.614,.56,.086,.016,pin,.012);
    strip(B,side,s*.257,.631,.073,.015,gun,.012);
    for(let k=0;k<3;k++){
      const z=-1.537+k*.083;
      const slit=(j,t)=>{
        const [x,y,d]=section(z+t+(j-5)*.02,s)[j];
        return [x,y+.006,d];
      };
      for(let j=5;j<7;j++)B.q(slit(j,0),slit(j+1,0),slit(j+1,.035),slit(j,.035),ink);
    }
  }
  B.q([-.719,.128,-2.08],[.719,.128,-2.08],[.719,.128,2.07],[-.719,.128,2.07],ink);

  // Wraparound greenhouse, including dark seals, a tinted horizon and a narrow B pillar.
  const cab=[
    [-.834,.78,.752,.763],[-.748,.777,.817,.839],[-.171,.648,1.17,1.222],
    [-.078,.64,1.202,1.245],[.448,.639,1.208,1.254],[.568,.652,1.179,1.224],
    [1.267,.772,.839,.86],[1.326,.791,.802,.83]
  ];
  const roof=[0,.123,.148,.172,.51,.62,.70];
  const roofCols=[band,pin,body,body,body,body];
  function roofPoint(k,x,s){
    const [z,w,y,h]=cab[k];
    return [s*x*w/.7,h+(y-h)*Math.pow(x/.7,5),z];
  }
  for(const s of [-1,1]){
    for(let k=0;k<7;k++){
      const glass=k===1||k===5;
      const a=roof.map(x=>roofPoint(k,x,s)),b=roof.map(x=>roofPoint(k+1,x,s));
      if(!glass) B.connect(a,b,roofCols,false);
      else {
        for(let j=0;j<roof.length-1;j++){
          const edge=j===5;
          const t=k===1?0x132c44:0x345773,u=k===1?0x427491:0x0c2033;
          B.q(a[j],a[j+1],b[j+1],b[j],edge?body:t,edge?body:u);
        }
        for(const t of [.024,.953]){
          const row=roof.slice(0,6).map((x,j)=>mix(a[j],b[j],t));
          const end=roof.slice(0,6).map((x,j)=>mix(a[j],b[j],t+.022));
          B.connect(shift(row,0,.004,0),shift(end,0,.004,0),ink,false);
        }
        if(k===5){
          // Five stepped horizontal sun blades with narrow, bright leading edges.
          const glassRow=(t,h,d)=>roof.slice(0,6).map((x,j)=>{
            const [u,v,w]=mix(a[j],b[j],t);
            return [u,v+h,w+d];
          });
          for(let r=0;r<5;r++){
            const t=.34+.132*r;
            B.connect(glassRow(t,.003,.004),glassRow(t,.002,.081),gun,false);
            B.connect(glassRow(t,.002,.081),glassRow(t,-.017,.081),ink,false);
          }
        }
      }
      const bottom=([z,w,y,h])=>[s*.784,.75+(z+.835)*.024,z];
      const A=bottom(cab[k]),D=bottom(cab[k+1]),C=b.at(-1),P=a.at(-1);
      B.q(A,D,C,P,body);
      if(k>=1&&k<=5){
        const pt=(u,v)=>{
          const p=mix(mix(A,D,u),mix(P,C,u),v);
          p[0]+=s*.009;return p;
        };
        const left=k===1?.102:k===4?.075:0,right=k===5?.845:k===3?.957:1;
        const y1=k===1?.356:.097,y2=k===5?.38:.095;
        B.q(pt(left,y1),pt(right,y2),pt(right,.925),pt(left,.924),0x0c1c2d,0x335977);
        B.q(pt(left,y1-.031),pt(right,y2-.031),pt(right,y2),pt(left,y1),ink);
      }
    }
    const mount=[ [s*.757,.828,-.553],[s*.953,.835,-.496],[s*.955,.879,-.44],[s*.741,.855,-.49] ];
    B.prism(mount,shift(mount,0,-.022,0),ink);
    const mirror=rect((x,y)=>[s*(.96+x),.898+y,-.432],0,0,.115,.055,.033);
    B.prism(mirror,mirror.map(([x,y,z])=>[s*.96+(x-s*.96)*.62,y-.018,z-.151]),body);
    strip(B,(x,y)=>[s*(.96+x),.898+y,-.43],0,0,.097,.041,0x546c7b,.021);
  }
  roundel(B,(x,y,t)=>[x,1.253-y*.017+t,.19-y],no,.244);
  roundel(B,(x,y,t)=>[x,.68-y*.148+t,-1.435-y],no,.21);

  // Recessed engine cover with inset cooling vanes.
  for(const s of [-1,1]){
    for(let j=0;j<5;j++){
      const z=1.358+.067*j,y=profile(z)[2]+.009;
      B.q([s*.195,y,z],[s*.661,y+.019,z],[s*.659,y+.016,z+.046],[s*.195,y-.001,z+.046],ink);
      B.q([s*.195,y,z],[s*.661,y+.019,z],[s*.661,y+.024,z+.012],[s*.195,y+.005,z+.012],gun);
    }
  }
  // Front fascia, lamps and deep splitter.
  const face=(x,y)=>[x,y,-2.106],rear=(x,y)=>[x,y,2.09];
  strip(B,face,0,.324,.758,.136,ink,.046);
  strip(B,(x,y)=>[x,y,-2.11],0,.311,.356,.078,gun,.018);
  for(const s of [-1,1]){
    for(let j=0;j<2;j++)strip(L,(x,y)=>[x,y,-2.118],s*(.47+j*.162),.367,.073,.049,0xfff5c6,.012);
    strip(L,(x,y)=>[x,y,-2.117],s*.56,.242,.14,.017,0xff8c13,.011);
    const fin=[[.027,.506,-2.096],[.202,.506,-2.096],[.202,.205,-2.096],[.027,.205,-2.096]].map(([x,y,z])=>[s*x,y,z+.012]);
    B.poly(fin,band);
  }
  const splitter=rect((x,z)=>[x,.144,z],0,-1.985,.907,.184,.113);
  B.prism(splitter,shift(splitter,0,-.053,0),ink);

  // Black tail mask, turbine grille, twin three-piece stop lamps and reversing lights.
  strip(B,rear,0,.548,.837,.178,band,.059);
  strip(B,(x,y)=>[x,y,2.094],0,.55,.812,.141,ink,.047);
  strip(B,(x,y)=>[x,y,2.097],0,.272,.842,.119,gun,.053);
  strip(B,(x,y)=>[x,y,2.099],0,.263,.803,.096,ink,.029);
  strip(B,(x,y)=>[x,y,2.101],0,.509,.162,.088,0xffefc8,.016);
  numbers(B,(x,y)=>[x,.51+y,2.106],no,.09,ink);
  for(const s of [-1,1]){
    for(let j=0;j<5;j++){
      strip(B,(x,y)=>[x,y,2.102],s*.261,.458+.044*j,.082,.008,gun);
    }
    for(let j=0;j<3;j++){
      const x=s*(.426+j*.136);
      strip(B,(x,y)=>[x,y,2.099],x,.563,.062,.094,0x8b1118,.021);
      strip(L,(x,y)=>[x,y,2.103],x,.578,.054,.068,j===2?0xd64010:0xc10821,.014);
      strip(L,(x,y)=>[x,y,2.105],x,.606,.047,.012,j===2?0xffb253:0xff5a52,.006);
      strip(stop,(x,y)=>[x,y,2.11],x,.578,.055,.068,0xff1c13,.009);
      strip(stop,(x,y)=>[x,y,2.111],x,.59,.051,.034,0xffada3,.008);
    }
    strip(L,(x,y)=>[x,y,2.104],s*.753,.521,.026,.031,0xfff6d3,.009);
    for(let j=0;j<3;j++){
      const a=s*(.074+.135*j);
      const plate=[[a,.141,1.846],[a,.122,2.141],[a,.32,2.099],[a,.319,1.85]];
      B.prism(plate,shift(plate,s*.019,0,0),gun);
    }
    const exit=(r,z)=>circle((u,v)=>[s*.599+u,.255+v,z],r,16);
    B.connect(exit(.098,2.095),exit(.09,2.167),0x748496);
    B.connect(exit(.091,2.167),exit(.074,2.168),silver);
    B.poly(exit(.074,2.164),ink);
    // Additive shells fade to black (zero contribution) at the tips of the jets.
    const stream=(rings)=>{
      let prev;
      for(const [r,z,c] of rings){
        const next=exit(r,z);
        if(prev)for(let j=0;j<next.length;j++){
          const k=(j+1)%next.length;
          F.q(prev.ring[j],prev.ring[k],next[k],next[j],prev.c,c);
        }
        prev={ring:next,c};
      }
    };
    stream([[.071,2.169,0x49a6ff],[.089,2.261,0x066eca],[.042,2.543,0x003697],[.002,2.948,0]]);
    stream([[.041,2.17,0xfafaff],[.044,2.31,0x94eaff],[.002,2.714,0x001642]]);
    F.poly(exit(.044,2.184),0xecfffd);
    const glow=(u,v)=>[s*.599+u,.024,2.45+v*2.2];
    const points=circle(glow,.264,12);
    points.forEach((pt,k)=>F.tri(pt,points[(k+1)%points.length],glow(0,0),0,0,0x0653ac));
    // Angled wing struts and raked tip plates.
    const strut=[[.804,1.701],[.804,1.869],[1.047,1.966],[1.047,1.891]].map(([y,z])=>[s*.54,y,z]);
    B.prism(strut,shift(strut,s*.041,0,0),ink);
    const tip=[[.948,1.76],[1.034,1.717],[1.148,2.044],[1.145,2.1],[.959,2.079]].map(([y,z])=>[s*.913,y,z]);
    B.prism(tip,shift(tip,s*.027,0,0),body);
    B.poly([[.976,1.835],[1.037,1.87],[1.109,2.044],[.978,2.039]].map(([y,z])=>[s*.942,y,z]),band);
  }
  const blade=[[1.025,1.756],[1.048,1.73],[1.081,1.892],[1.103,2.059],[1.042,2.057],[1.021,1.924]].map(([y,z])=>[-.921,y,z]);
  B.prism(blade,shift(blade,1.842,0,0),band);
  wingMark(B,(x,y)=>[x,1.088-y*.164,1.906-y],pin);
  strip(B,(x,y)=>[x,y,2.061],0,1.089,.904,.009,pin);
  for(const s of [-1,1]){
    B.q([s*.631,1.054,1.735],[s*.724,1.054,1.735],[s*.808,1.112,2.058],[s*.715,1.112,2.058],pin);
  }
  const shell=B.finish(paint),lights=L.finish(lit),jets=F.finish(flare);
  // High-mounted stop light and soft reflected light fall behind the spoiler.
  strip(stop,(x,y)=>[x,y,2.098],0,.697,.274,.018,0xff321b,.006);
  strip(stop,(x,y)=>[x,y,2.101],0,.698,.25,.008,0xffdfb4,.005);
  for(const side of [-1,1]){
    const o=[side*.62,.038,2.23]
    const ring=circle((x,z)=>[o[0]+x,.035,o[2]+z*2.1],.34,16)
    for(let j=0;j<ring.length;j++)stop.tri(ring[j],ring[(j+1)%ring.length],o,0,0,0x890a02)
  }
  const lamps=stop.finish(flare);
  G.add(shell,lights,jets,lamps);lamps.visible=false;
  jets.visible=false;
  G.userData.update=(distance,steer,boosting,seconds,braking)=>{
    lamps.visible=braking;
    for(const w of wheels){
      w.rotation.x=-distance/.337;
      if(w.position.z<0)w.rotation.y=-steer*.425;
    }
    jets.visible=!!boosting;
    if(boosting){
      jets.scale.z=.92+.23*Math.sin(seconds*56)+.18*Math.cos(seconds*43);
      jets.position.z=2.17*(1-jets.scale.z);
    }
  };
  return G;
}
