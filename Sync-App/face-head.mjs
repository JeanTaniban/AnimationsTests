// Rigid head motion in camera space. MediaPipe's face matrix is affine.
// Screen coordinates: +x right, +y down, +z forward (approach camera),
// +pitch look down, +yaw look right, +roll clockwise. Pure/stateless.
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x)),q=x=>Math.round(x*1000)||0;
export const HEAD_KEYS=Object.freeze(["x","y","z","pitch","yaw","roll"]);
export const HEAD_RANGES=Object.freeze({pitch:.75,yaw:1,roll:.65});
export const NEUTRAL_HEAD=Object.freeze(Object.fromEntries(HEAD_KEYS.map(k=>[k,0])));
const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2;};
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const finite=Number.isFinite;
export function measureHead(matrix){
 if(!matrix||matrix.length!==16||!Array.from(matrix).every(finite)||Math.abs(matrix[15]-1)>.02)return null;
 // The packed 4x4 can be row- or column-major. A real face has a nonzero
 // camera translation, so the homogeneous row identifies the layout.
 const row=Math.hypot(matrix[12],matrix[13],matrix[14]),col=Math.hypot(matrix[3],matrix[7],matrix[11]);
 if(Math.min(row,col)>.02)return null;
 const at=(r,c)=>row<=col?matrix[4*r+c]:matrix[4*c+r];
 const axes=[0,1,2].map(c=>[at(0,c),at(1,c),at(2,c)]),norms=axes.map(a=>Math.hypot(...a));
 if(norms.some(n=>n<.1||n>10))return null;
 const [right,up,forward]=axes.map((a,i)=>a.map(v=>v/norms[i]));
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 if(Math.abs(dot(right,up))>.25||Math.abs(dot(right,forward))>.25||Math.abs(dot(up,forward))>.25)return null;
 if(dot([right[1]*up[2]-right[2]*up[1],right[2]*up[0]-right[0]*up[2],right[0]*up[1]-right[1]*up[0]],forward)<.7)return null;
 const result=[at(0,3),-at(1,3),at(2,3),Math.atan2(-forward[1],Math.hypot(forward[0],forward[2])),Math.atan2(forward[0],forward[2]),-Math.atan2(right[1],up[1])];
 return result.every(finite)&&result.slice(0,3).every(n=>Math.abs(n)<=2000)?result:null;
}
// One numerical camera-space reference, in signed thousandths. No image.
export function validHeadOrigin(a){return Array.isArray(a)&&a.length===6&&a.every((n,i)=>Number.isInteger(n)&&Math.abs(n)<=(i<3?2000000:3142));}
export function makeHeadOrigin(frames){
 const poses=frames.map(f=>measureHead(f?.pose)).filter(Boolean);if(!poses.length)return null;
 const ref=poses[0],origin=ref.map((v,i)=>q(i<3?median(poses.map(p=>p[i])):v+median(poses.map(p=>angleDelta(p[i],v)))));
 for(let i=3;i<6;i++)origin[i]=q(Math.atan2(Math.sin(origin[i]/1000),Math.cos(origin[i]/1000)));
 return validHeadOrigin(origin)?origin:null;
}
function dead(x,d=.012){return clamp(Math.sign(x)*Math.max(0,(Math.abs(x)-d)/(1-d)));}
// Older files have no per-take origin. Use a fixed image-space reference
// rather than resetting to first frame of each 30 s block.
function imageMotion(frame){
 const a=frame?.eyes?.[0],b=frame?.eyes?.[1],n=frame?.nose;
 if(!a||!b||!n||![...a,...b,...n].every(finite))return {...NEUTRAL_HEAD};
 const dx=b[0]-a[0],dy=b[1]-a[1],span=Math.hypot(dx,dy,b[2]-a[2]);if(span<.035)return {...NEUTRAL_HEAD};
 const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
 return {x:dead((x-.5)/.24),y:dead((y-.42)/.24),z:dead(Math.log(span/.28)/.75),pitch:0,yaw:dead((n[0]-x)/span/.5),roll:dead(Math.atan2(dy,dx)/HEAD_RANGES.roll)};
}
export function headMotion(frame,origin=frame?.headOrigin){
 if(frame?.headControls)return Object.fromEntries(HEAD_KEYS.map(k=>[k,clamp(Number(frame.headControls[k])||0)]));
 if(!frame)return {...NEUTRAL_HEAD};
 const m=measureHead(frame.pose),fallback=imageMotion(frame);
 if(!m)return fallback;
 const base=validHeadOrigin(origin)?origin.map(x=>x/1000):null;
 if(!base)return {...fallback,pitch:dead(m[3]/HEAD_RANGES.pitch),yaw:dead(m[4]/HEAD_RANGES.yaw),roll:dead(m[5]/HEAD_RANGES.roll)};
 const transverse=Math.max(5,Math.abs(base[2])*.20),depth=Math.max(8,Math.abs(base[2])*.30);
 return {x:dead((m[0]-base[0])/transverse),y:dead((m[1]-base[1])/transverse),z:dead((m[2]-base[2])/depth),pitch:dead(angleDelta(m[3],base[3])/HEAD_RANGES.pitch),yaw:dead(angleDelta(m[4],base[4])/HEAD_RANGES.yaw),roll:dead(angleDelta(m[5],base[5])/HEAD_RANGES.roll)};
}
