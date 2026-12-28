// Periodic cubic B-spline. The centre line, steering model and minimap
// all share this arc-length parameterisation in metres.
export const HALF = 6;
const knots = [
  [0, 0], [0, -58], [-4, -110], [-63, -162], [-147, -153],
  [-196, -82], [-146, -17], [-230, 41], [-186, 126],
  [-115, 153], [-46, 143], [-1, 113], [0, 58]
];
const N = knots.length;
const table = [];
let length = 0;
for (let i=0;i<N;i++) {
  const a=knots[(i+N-1)%N], b=knots[i], c=knots[(i+1)%N], d=knots[(i+2)%N];
  for(let j=0;j<512;j++){
    const t=j/512, u=1-t;
    const coord=(axis)=>{
      const A=a[axis], B=b[axis], C=c[axis], D=d[axis];
      return [
        (A*u*u*u + B*(4-6*t*t+3*t*t*t) + C*(1+3*t+3*t*t-3*t*t*t) + D*t*t*t)/6,
        ((B-A)*u*u + (C-B)*(1+2*t*u) + (D-C)*t*t)/2,
        (A-2*B+C)*u + (B-2*C+D)*t
      ];
    };
    const [x,dx,ddx]=coord(0), [z,dz,ddz]=coord(1);
    const speed=Math.hypot(dx,dz);
    const prev=table[table.length-1];
    if(prev) length+=Math.hypot(x-prev.x,z-prev.z);
    table.push({s:length,x,z,tx:dx/speed,tz:dz/speed,k:(dx*ddz-dz*ddx)/(speed**3)});
  }
}
const end=table[table.length-1];
export const LENGTH=length+Math.hypot(end.x-table[0].x,end.z-table[0].z);
table.push({...table[0],s:LENGTH});
export function point(s){
  s=((s%LENGTH)+LENGTH)%LENGTH;
  let lo=0,hi=table.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(table[mid].s<=s) lo=mid; else hi=mid;
  }
  const a=table[lo], b=table[hi], v=(s-a.s)/(b.s-a.s), u=1-v;
  const tx=a.tx*u+b.tx*v, tz=a.tz*u+b.tz*v;
  const h=1/Math.hypot(tx,tz);
  return {x:a.x*u+b.x*v, z:a.z*u+b.z*v,tx:tx*h,tz:tz*h,k:a.k*u+b.k*v};
}
