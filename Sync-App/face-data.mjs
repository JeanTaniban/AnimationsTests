import {mouthGeometry,browGeometry,validCalibration,validSmileCalibration,validEmotionCalibration,validSadnessModel,validSadnessPose} from "./face-calibration.mjs";
import {validHeadOrigin} from "./face-head.mjs";
// SYNCFAC1, little-endian. Fixed frame layout; no pixels or identifying image.
export const MODEL_VERSION="mediapipe-face-landmarker-float16-v1";
export const LANDMARKS=478;
export const BLENDSHAPES=Object.freeze("_neutral browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight cheekPuff cheekSquintLeft cheekSquintRight eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight eyeLookInLeft eyeLookInRight eyeLookOutLeft eyeLookOutRight eyeLookUpLeft eyeLookUpRight eyeSquintLeft eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen jawRight mouthClose mouthDimpleLeft mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel mouthLeft mouthLowerDownLeft mouthLowerDownRight mouthPressLeft mouthPressRight mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper mouthSmileLeft mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft mouthUpperUpRight noseSneerLeft noseSneerRight".split(" "));
const W=4+4+LANDMARKS*3*2+BLENDSHAPES.length*2+16*4;
const MAX_BYTES=8*1024*1024;
export const FACE_SEGMENT_MS=30000;
const ZIP_MAGIC="SYNCFZ01";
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
 return {coeffs,pose,eyes:[point(33),point(263)],nose:point(1),mouth:mouthGeometry(point),brow:browGeometry(point),timeMs:v.getUint32(at,true)};
}
export function buildFaceBlob(frames,duration,profile=null,headOrigin=null){
 if(!finite(duration)||duration<=0||!frames.length||frames.length>MAX_FRAMES||!frames.some(frameValid))throw Error("Aucun visage exploitable enregistré.");
 let last=-1;for(const b of frames){if(b.byteLength!==W||frameTime(b)<=last||frameTime(b)>Math.ceil(duration*1000))throw Error("Horodatage facial incohérent.");last=frameTime(b);}
 const meta={format:magic,model:MODEL_VERSION,landmarks:LANDMARKS,blendshapes:BLENDSHAPES,landmarkScale:SCALE,frameBytes:W,frameCount:frames.length,duration};
 if(profile){if(!validCalibration(profile))throw Error("Profil facial invalide.");if(profile.v>=2){const {smile,emotion,sadnessModel,sadnessPose,...legacy}=profile;meta.calibration={...legacy,v:1};meta.smileCalibration=smile;if(profile.v>=3)meta.emotionCalibration=emotion;if(profile.v===4)meta.sadnessModel=sadnessModel;if(profile.v===5)meta.sadnessPose=sadnessPose;}else meta.calibration=profile;}
 if(headOrigin!==null){if(!validHeadOrigin(headOrigin))throw Error("Référence de tête invalide.");meta.headOrigin=headOrigin;}
 const header=new TextEncoder().encode(JSON.stringify(meta));if(header.length>4096)throw Error("En-tête facial trop grand.");const prefix=new Uint8Array(12);
 prefix.set(new TextEncoder().encode(magic));new DataView(prefix.buffer).setUint32(8,header.length,true);
 return new Blob([prefix,header,...frames],{type:"application/octet-stream"});
}
// Delta across consecutive fixed-size frames, bytewise modulo 256. Reversible exactly.
function deltaFace(bytes,reverse){
 const data=new Uint8Array(bytes),v=new DataView(bytes),base=12+v.getUint32(8,true);
 if(base>data.length||base<12||(data.length-base)%W!==0)throw Error("Structure faciale compressée invalide.");
 if(reverse){for(let i=base+W;i<data.length;i++)data[i]=(data[i]+data[i-W])&255;}
 else{for(let i=data.length-1;i>=base+W;i--)data[i]=(data[i]-data[i-W])&255;}
}
async function readBounded(stream,size,exact=false){
 const reader=stream.getReader(),out=new Uint8Array(size);let offset=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.byteLength>size)throw Error("Taille faciale décompressée excessive.");out.set(value,offset);offset+=value.byteLength;}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(exact&&offset!==size)throw Error("Taille faciale décompressée incohérente.");
 return offset===size?out:out.slice(0,offset);
}
// Store the original quantized bytes if gzip is unavailable or not beneficial.
export async function compressFaceBlob(raw){
 if(!globalThis.CompressionStream||!globalThis.DecompressionStream)return raw;
 const bytes=await raw.arrayBuffer();if(bytes.byteLength>MAX_BYTES||new TextDecoder().decode(bytes.slice(0,8))!==magic)throw Error("Source faciale brute invalide.");
 deltaFace(bytes,false);
 try{
  const compressed=await readBounded(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip")),bytes.byteLength);
  if(compressed.byteLength+12>=raw.size)return raw;
  const prefix=new Uint8Array(12);prefix.set(new TextEncoder().encode(ZIP_MAGIC));new DataView(prefix.buffer).setUint32(8,raw.size,true);
  return new Blob([prefix,compressed],{type:"application/octet-stream"});
 }catch{return raw;}
}
// Restore the exact SYNCFAC1 bytes; consumers can export an uncompressed source if required.
export async function unpackFaceBlob(blob){
 if(!blob||blob.size>MAX_BYTES||blob.size<12)throw Error("Fichier facial invalide.");
 const prefix=await blob.slice(0,12).arrayBuffer(),format=new TextDecoder().decode(prefix.slice(0,8));
 if(format===magic)return blob;
 if(format!==ZIP_MAGIC)throw Error("Format facial inconnu.");
 const size=new DataView(prefix).getUint32(8,true);
 if(size<12||size>MAX_BYTES)throw Error("Taille faciale décompressée invalide.");
 if(!globalThis.DecompressionStream)throw Error("Décompression faciale indisponible : actualisez le navigateur.");
 const raw=await readBounded(blob.slice(12).stream().pipeThrough(new DecompressionStream("gzip")),size,true);
 if(new TextDecoder().decode(raw.slice(0,8))!==magic)throw Error("Format facial compressé invalide.");
 deltaFace(raw.buffer,true);return new Blob([raw],{type:"application/octet-stream"});
}
export async function decodeFaceBlob(blob){
 const bytes=await (await unpackFaceBlob(blob)).arrayBuffer(),v=new DataView(bytes);
 if(new TextDecoder().decode(bytes.slice(0,8))!==magic)throw Error("Format facial inconnu.");
 const size=v.getUint32(8,true);if(size>4096||12+size>v.byteLength)throw Error("En-tête facial invalide.");
 let m;try{m=JSON.parse(new TextDecoder().decode(bytes.slice(12,12+size)));}catch{throw Error("En-tête facial invalide.");}
 const base=12+size;if(m.headOrigin!==undefined&&!validHeadOrigin(m.headOrigin))throw Error("Référence de tête invalide.");if(m.calibration!==undefined&&!validCalibration(m.calibration))throw Error("Calibration faciale invalide.");if(m.smileCalibration!==undefined){if(m.calibration?.v!==1||!validSmileCalibration(m.smileCalibration))throw Error("Calibration du sourire invalide.");m.calibration={...m.calibration,v:2,smile:m.smileCalibration};}if(m.emotionCalibration!==undefined){if(m.calibration?.v!==2||!validEmotionCalibration(m.emotionCalibration))throw Error("Calibration des expressions invalide.");m.calibration={...m.calibration,v:3,emotion:m.emotionCalibration};}if(m.sadnessModel!==undefined){if(m.calibration?.v!==3||!validSadnessModel(m.sadnessModel))throw Error("Calibration de tristesse invalide.");m.calibration={...m.calibration,v:4,sadnessModel:m.sadnessModel};}if(m.sadnessPose!==undefined){if(m.calibration?.v!==3||!validSadnessPose(m.sadnessPose))throw Error("Référence de tristesse invalide.");m.calibration={...m.calibration,v:5,sadnessPose:m.sadnessPose};}if(m.format!==magic||m.model!==MODEL_VERSION||m.landmarks!==LANDMARKS||m.landmarkScale!==SCALE||m.frameBytes!==W||JSON.stringify(m.blendshapes)!==JSON.stringify(BLENDSHAPES)||!Number.isInteger(m.frameCount)||m.frameCount<1||m.frameCount>MAX_FRAMES||v.byteLength!==base+m.frameCount*W||!finite(m.duration)||m.duration<=0)throw Error("Structure faciale invalide.");
 const ts=i=>v.getUint32(base+i*W,true);let previous=-1,valid=0;
 for(let i=0;i<m.frameCount;i++){const t=ts(i),flag=v.getUint8(base+i*W+4);if(t<=previous||t>Math.ceil(m.duration*1000)||flag>1)throw Error("Trame faciale invalide.");if(flag){valid++;for(let j=0;j<16;j++)if(!finite(v.getFloat32(base+i*W+poseOffset+j*4,true)))throw Error("Pose invalide.");}previous=t;}
 if(!valid)throw Error("Aucun visage exploitable.");
 const read=i=>{const f=frameView(v,base+i*W);return f&&m.headOrigin?{...f,headOrigin:m.headOrigin}:f;};
 return {meta:m,*frames(){for(let i=0;i<m.frameCount;i++)yield {timeMs:ts(i),frame:read(i)};},at(seconds){
  if(!finite(seconds)||seconds<0||seconds>m.duration)return null;
  const t=seconds*1000;let lo=0,hi=m.frameCount;
  while(lo<hi){const mid=(lo+hi)>>1;if(ts(mid)<=t)lo=mid+1;else hi=mid;}
  const i=lo-1;if(i<0||t-ts(i)>200)return null;
  const a=read(i);if(!a)return null;
  if(lo>=m.frameCount)return a;
  const b=read(lo),dt=ts(lo)-ts(i);
  if(!b||dt>200)return a;
  const f=(t-ts(i))/dt,lerp=(x,y)=>x+(y-x)*f;
  return {coeffs:Object.fromEntries(BLENDSHAPES.map(n=>[n,lerp(a.coeffs[n],b.coeffs[n])])),pose:a.pose.map((x,j)=>lerp(x,b.pose[j])),eyes:a.eyes.map((p,j)=>p.map((x,k)=>lerp(x,b.eyes[j][k]))),nose:a.nose.map((x,k)=>lerp(x,b.nose[k])),mouth:a.mouth&&b.mouth?a.mouth.map((x,k)=>lerp(x,b.mouth[k])):a.mouth,brow: Number.isFinite(a.brow)&&Number.isFinite(b.brow)?lerp(a.brow,b.brow):a.brow,timeMs:t,...(m.headOrigin?{headOrigin:m.headOrigin}:{})};
 }};
}
export function unpackPreview(b){return frameView(new DataView(b),0);}

// Streaming segmentation: each frame belongs to exactly one window; all times use the same monotonic clock.
// A missing/invalid-only window produces a timing gap, not invented keypoints.
export function createFaceSegmenter({maxMs=FACE_SEGMENT_MS,maxFrames=MAX_FRAMES,profile=null,headOrigin=null}={}){
 if(!Number.isSafeInteger(maxMs)||maxMs<1||!Number.isSafeInteger(maxFrames)||maxFrames<1||maxFrames>MAX_FRAMES)throw Error("Bornes faciales invalides.");
 let start=0,frames=[],previous=-1,closed=false;
 const flush=end=>{
  if(end<=start)return null;
  const duration=(end-start)/1000,offset=start/1000,validFrames=frames.filter(frameValid).length;
  const result={start:offset,duration,validFrames,blob:validFrames?buildFaceBlob(frames,duration,profile,headOrigin):null};
  frames=[];start=end;return result;
 };
 return {get buffered(){return frames.length;},get start(){return start/1000;},
  push(frame){
   if(closed||frame.byteLength!==W)throw Error("Trame faciale invalide.");
   const time=frameTime(frame);if(time<=previous)throw Error("Horodatage facial incohérent.");previous=time;
   const output=[];
   // Skip empty elapsed windows in one step after a stalled device; never allocate a huge queue.
   if(time-start>=maxMs){const out=flush(start+maxMs);if(out)output.push(out);if(time-start>=maxMs){const end=start+Math.floor((time-start)/maxMs)*maxMs;output.push({start:start/1000,duration:(end-start)/1000,validFrames:0,blob:null});start=end;}}
   if(frames.length>=maxFrames){const out=flush(time);if(out)output.push(out);}
   const local=frame.slice(0);new DataView(local).setUint32(0,time-start,true);frames.push(local);return output;
  },
  finish(seconds){
   if(closed)throw Error("Capture faciale terminée.");closed=true;
   if(!finite(seconds)||seconds<0)throw Error("Durée faciale invalide.");
   const end=Math.max(start,Math.ceil(seconds*1000),previous+1),out=flush(end);return out?[out]:[];
  }
 };
}
