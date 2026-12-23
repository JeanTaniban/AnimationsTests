import {BLENDSHAPES,MAX_FRAMES} from "./face-data.mjs";
import {VISEMES} from "./face-calibration.mjs";
import {HEAD_KEYS,validHeadOrigin} from "./face-head.mjs";
import {faceRig} from "./face-preview.mjs";

// Versioned, compact numerical animation stream. Values are signed thousandths.
// No pixels, actor names, images or calibration snapshots are exported.
const SCALE=1000,MAX_SIZE=4*1024*1024;
const mouth=["open","aperture","width","round","protrude","upperTeeth","lowerTeeth","tongue","tongueUp","bite","seal","shift","cornerRight","cornerLeft"];
const eyes=["aperture","blink","squint","wide","gazeX","gazeY","browDown","browInnerUp","browOuterUp"];
const expressions=["joy","sadness","anger","surprise","disgust","fear"];
export const RIG_CHANNELS_V1=Object.freeze([...BLENDSHAPES.map(s=>"blend."+s),...VISEMES.map(p=>"viseme."+p.id),"viseme.confidence",...mouth.map(s=>"mouth."+s),...["Right","Left"].flatMap(side=>eyes.map(s=>"eye."+side+"."+s)),"cheek.puff","pose.roll","pose.yaw",...expressions.map(s=>"expression."+s)]);
export const RIG_CHANNELS=Object.freeze([...RIG_CHANNELS_V1,...HEAD_KEYS.map(k=>"head."+k),"smile.intensity","smile.asymmetry","smile.closed"]);
const q=x=>Math.round(Math.max(-1,Math.min(1,Number.isFinite(x)?x:0))*SCALE)||0;
export function animationValues(frame,profile){
 const r=faceRig(frame,profile),a=r.art;
 return [...BLENDSHAPES.map(k=>r.coeffs[k]),...r.visemes,r.visemeConfidence,r.jaw,(r.opening-1.3)/44.7,r.width/47,a.round,a.protrude,a.upperTeeth,a.lowerTeeth,a.tongue,a.tongueUp,a.bite,a.seal,r.shift/26,...r.sides.map(s=>(s.corner-r.center)/35),...r.eyes.flatMap(e=>[e.aperture/31,e.blink,e.squint,e.wide,e.gazeX/17,e.gazeY/16,e.down,e.innerUp,e.outerUp]),r.cheekPuff,r.roll/.6,r.yaw/.5,...expressions.map(k=>r.expression[k]),...HEAD_KEYS.map(k=>r.head[k]),r.smile,(r.coeffs.mouthSmileLeft||0)-(r.coeffs.mouthSmileRight||0),r.smile*(1-r.jaw)].map(q);
}
export async function buildAnimationBlob(decoded){
 const frames=[];let i=0;
 for(const {timeMs,frame} of decoded.frames()){
  frames.push(frame?[timeMs,1,...animationValues(frame,decoded.meta.calibration)]:[timeMs,0]);
  if(++i%64===0)await new Promise(r=>setTimeout(r,0));
 }
 const data={format:"SYNCRIG2",version:2,headReference:validHeadOrigin(decoded.meta.headOrigin)?"take":"camera",smileCalibrated:(decoded.meta.calibration?.v||0)>=2,expressionAlgorithm:decoded.meta.calibration?.v===5?4:3,expressionCalibrated:{anger:!!decoded.meta.calibration?.emotion?.anger?.length,sadness:!!decoded.meta.calibration?.emotion?.sadness?.length||!!decoded.meta.calibration?.sadnessModel||!!decoded.meta.calibration?.sadnessPose},duration:decoded.meta.duration,scale:SCALE,calibrated:!!decoded.meta.calibration,channels:RIG_CHANNELS,frames};
 validateAnimation(data);
 const plain=new Blob([JSON.stringify(data)],{type:"application/json"});if(plain.size>MAX_SIZE)throw Error("Données d’animation trop volumineuses.");
 if(globalThis.CompressionStream&&globalThis.DecompressionStream){try{
  const blob=await new Response(plain.stream().pipeThrough(new CompressionStream("gzip"))).blob();
  if(blob.size<plain.size)return {blob,extension:"json.gz"};
 }catch{/* portable JSON fallback */}}
 return {blob:plain,extension:"json"};
}
function validateAnimation(data){
 const channels=data?.format==="SYNCRIG1"&&data.version===1?RIG_CHANNELS_V1:data?.format==="SYNCRIG2"&&data.version===2&&["take","camera"].includes(data.headReference)&&typeof data.smileCalibrated==="boolean"?RIG_CHANNELS:null;
 if(!channels||data.scale!==SCALE||!Number.isFinite(data.duration)||data.duration<=0||typeof data.calibrated!=="boolean"||JSON.stringify(data.channels)!==JSON.stringify(channels)||!Array.isArray(data.frames)||data.frames.length<1||data.frames.length>MAX_FRAMES)throw Error("Format d’animation invalide.");
 let previous=-1,valid=0;
 for(const row of data.frames){
  if(!Array.isArray(row)||!Number.isSafeInteger(row[0])||row[0]<=previous||row[0]>Math.ceil(data.duration*1000)||![0,1].includes(row[1])||row.length!==(row[1]?2+channels.length:2)||row.slice(2).some(x=>!Number.isInteger(x)||Math.abs(x)>SCALE))throw Error("Trame d’animation invalide.");
  previous=row[0];valid+=row[1];
 }
 if(!valid)throw Error("Aucune trame d’animation valide.");
 return data;
}
export async function decodeAnimationBlob(blob){
 if(!blob||blob.size<2||blob.size>MAX_SIZE)throw Error("Fichier d’animation invalide.");
 const sig=new Uint8Array(await blob.slice(0,2).arrayBuffer());let bytes;
 if(sig[0]===31&&sig[1]===139){
  if(!globalThis.DecompressionStream)throw Error("Décompression d’animation indisponible.");
  const reader=blob.stream().pipeThrough(new DecompressionStream("gzip")).getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_SIZE)throw Error("Taille d’animation excessive.");chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  bytes=await new Blob(chunks).text();
 }else bytes=await blob.text();
 return validateAnimation(JSON.parse(bytes));
}
