// SYNCFAC1, little-endian. Fixed frame layout; no pixels or identifying image.
export const MODEL_VERSION="mediapipe-face-landmarker-float16-v1";
export const LANDMARKS=478;
export const BLENDSHAPES=Object.freeze("_neutral browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight cheekPuff cheekSquintLeft cheekSquintRight eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight eyeLookInLeft eyeLookInRight eyeLookOutLeft eyeLookOutRight eyeLookUpLeft eyeLookUpRight eyeSquintLeft eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen jawRight mouthClose mouthDimpleLeft mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel mouthLeft mouthLowerDownLeft mouthLowerDownRight mouthPressLeft mouthPressRight mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper mouthSmileLeft mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft mouthUpperUpRight noseSneerLeft noseSneerRight".split(" "));
const W=4+4+LANDMARKS*3*2+BLENDSHAPES.length*2+16*4;
const MAX_BYTES=8*1024*1024;
export const MAX_FRAMES=Math.floor((MAX_BYTES-4096)/W);
export const FRAME_BYTES=W;
const SCALE=8192,magic="SYNCFAC1",finite=Number.isFinite;
const indices=Object.fromEntries(BLENDSHAPES.map((n,i)=>[n,i]));
function pointOffset(i,k){return 8+(i*3+k)*2;}
const blendOffset=8+LANDMARKS*3*2,poseOffset=blendOffset+BLENDSHAPES.length*2;
export function packFrame(result,tMs){
 const b=new ArrayBuffer(W),v=new DataView(b);v.setUint32(0,Math.max(0,Math.round(tMs)),true);
 const points=result?.faceLandmarks?.[0],coeffs=result?.faceBlendshapes?.[0]?.categories,pose=result?.facialTransformationMatrixes?.[0]?.data;
 if(points?.length!==LANDMARKS||!coeffs||pose?.length!==16)return b;
 for(let i=0;i<LANDMARKS;i++){const p=points[i];for(let k=0;k<3;k++){const x=p[["x","y","z"][k]];if(!finite(x)||x<-4||x>=4)return b;v.setInt16(pointOffset(i,k),Math.max(-32768,Math.min(32767,Math.round(x*SCALE))),true);}}
 const found=new Set();
 for(const a of coeffs){const i=indices[a.categoryName];if(i===undefined||!finite(a.score)||found.has(i))continue;found.add(i);v.setUint16(blendOffset+i*2,Math.round(Math.max(0,Math.min(1,a.score))*65535),true);}
 if(found.size!==BLENDSHAPES.length)return b;
 for(let i=0;i<16;i++){if(!finite(pose[i]))return b;v.setFloat32(poseOffset+i*4,pose[i],true);}
 v.setUint8(4,1);return b;
}
export function frameTime(b){return new DataView(b).getUint32(0,true);}
export function frameValid(b){return new DataView(b).getUint8(4)===1;}
function frameView(v,at){
 if(v.getUint8(at+4)!==1)return null;
 const coeffs={};for(let i=0;i<BLENDSHAPES.length;i++)coeffs[BLENDSHAPES[i]]=v.getUint16(at+blendOffset+i*2,true)/65535;
 const point=i=>Array.from({length:3},(_,k)=>v.getInt16(at+pointOffset(i,k),true)/SCALE);
 const pose=Array.from({length:16},(_,i)=>v.getFloat32(at+poseOffset+i*4,true));
 return {coeffs,pose,eyes:[point(33),point(263)],nose:point(1),timeMs:v.getUint32(at,true)};
}
export function buildFaceBlob(frames,duration){
 if(!finite(duration)||duration<=0||!frames.length||frames.length>MAX_FRAMES||!frames.some(frameValid))throw Error("Aucun visage exploitable enregistré.");
 let last=-1;for(const b of frames){if(b.byteLength!==W||frameTime(b)<=last||frameTime(b)>Math.ceil(duration*1000))throw Error("Horodatage facial incohérent.");last=frameTime(b);}
 const meta={format:magic,model:MODEL_VERSION,landmarks:LANDMARKS,blendshapes:BLENDSHAPES,landmarkScale:SCALE,frameBytes:W,frameCount:frames.length,duration};
 const header=new TextEncoder().encode(JSON.stringify(meta)),prefix=new Uint8Array(12);
 prefix.set(new TextEncoder().encode(magic));new DataView(prefix.buffer).setUint32(8,header.length,true);
 return new Blob([prefix,header,...frames],{type:"application/octet-stream"});
}
export async function decodeFaceBlob(blob){
 if(!blob||blob.size>MAX_BYTES||blob.size<12)throw Error("Fichier facial invalide.");
 const bytes=await blob.arrayBuffer(),v=new DataView(bytes);
 if(new TextDecoder().decode(bytes.slice(0,8))!==magic)throw Error("Format facial inconnu.");
 const size=v.getUint32(8,true);if(size>4096||12+size>v.byteLength)throw Error("En-tête facial invalide.");
 let m;try{m=JSON.parse(new TextDecoder().decode(bytes.slice(12,12+size)));}catch{throw Error("En-tête facial invalide.");}
 const base=12+size;if(m.format!==magic||m.model!==MODEL_VERSION||m.landmarks!==LANDMARKS||m.landmarkScale!==SCALE||m.frameBytes!==W||JSON.stringify(m.blendshapes)!==JSON.stringify(BLENDSHAPES)||!Number.isInteger(m.frameCount)||m.frameCount<1||m.frameCount>MAX_FRAMES||v.byteLength!==base+m.frameCount*W||!finite(m.duration)||m.duration<=0)throw Error("Structure faciale invalide.");
 const ts=i=>v.getUint32(base+i*W,true);let previous=-1,valid=0;
 for(let i=0;i<m.frameCount;i++){const t=ts(i),flag=v.getUint8(base+i*W+4);if(t<=previous||t>Math.ceil(m.duration*1000)||flag>1)throw Error("Trame faciale invalide.");if(flag){valid++;for(let j=0;j<16;j++)if(!finite(v.getFloat32(base+i*W+poseOffset+j*4,true)))throw Error("Pose invalide.");}previous=t;}
 if(!valid)throw Error("Aucun visage exploitable.");
 return {meta:m,at(seconds){
  if(!finite(seconds)||seconds<0||seconds>m.duration)return null;
  const t=seconds*1000;let lo=0,hi=m.frameCount;
  while(lo<hi){const mid=(lo+hi)>>1;if(ts(mid)<=t)lo=mid+1;else hi=mid;}
  const i=lo-1;if(i<0||t-ts(i)>200)return null;
  const a=frameView(v,base+i*W);if(!a)return null;
  if(lo>=m.frameCount)return a;
  const b=frameView(v,base+lo*W),dt=ts(lo)-ts(i);
  if(!b||dt>200)return a;
  const f=(t-ts(i))/dt,lerp=(x,y)=>x+(y-x)*f;
  return {coeffs:Object.fromEntries(BLENDSHAPES.map(n=>[n,lerp(a.coeffs[n],b.coeffs[n])])),pose:a.pose.map((x,j)=>lerp(x,b.pose[j])),eyes:a.eyes.map((p,j)=>p.map((x,k)=>lerp(x,b.eyes[j][k]))),nose:a.nose.map((x,k)=>lerp(x,b.nose[k])),timeMs:t};
 }};
}
export function unpackPreview(b){return frameView(new DataView(b),0);}
