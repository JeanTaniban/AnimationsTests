import {makeHeadOrigin} from "./face-head.mjs";
import {makeFaceEngine} from "./face-engine.mjs";
import {createFaceSegmenter,frameValid,unpackPreview} from "./face-data.mjs";
async function workerEngine(){
 if(!window.Worker||!window.createImageBitmap||!window.OffscreenCanvas)throw Error("Worker indisponible");
 const worker=new Worker(new URL("./face-worker.js",import.meta.url));let id=0,pending=null,terminated=false;
 const finish=(error,value)=>{if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);error?p.reject(Error(error)):p.resolve(value);};
 worker.onmessage=e=>{if(pending?.id===e.data.id)finish(e.data.error,e.data.frame);};
 worker.onerror=e=>{e.preventDefault();finish(e.message||"Erreur du moteur facial");};
 const send=(type,data={},transfer=[],timeout=12000)=>new Promise((resolve,reject)=>{if(pending)return reject(Error("Analyse déjà en cours"));const req=++id;pending={id:req,resolve,reject,timer:setTimeout(()=>finish("Analyse faciale : délai dépassé"),timeout)};try{worker.postMessage({type,id:req,...data},transfer);}catch(e){finish(e.message);}});
 try{await send("init",{},[],25000);}catch(e){worker.terminate();throw e;}
 return {async sample(video,time,stamp){const bitmap=await createImageBitmap(video);try{if(terminated)throw Error("Capture terminée");return await send("sample",{bitmap,time,stamp},[bitmap]);}catch(e){try{bitmap.close();}catch{}throw e;}},close(){if(terminated)return;terminated=true;worker.terminate();finish("Capture terminée");}};
}
export async function openFaceCamera({onPreview=()=>{},profile=null}={}){
 if(document.hidden)throw Error("Ramenez l’application au premier plan pour enregistrer.");
 if(!navigator.mediaDevices?.getUserMedia)throw Error("Caméra indisponible : HTTPS et navigateur compatible requis.");
 // Model initialization is on demand. A worker is preferred; compatible fallback uses a single bounded main-thread inference.
 let engine;try{engine=await workerEngine();}catch{engine=await makeFaceEngine();}
 let stream,video;
 const release=()=>{try{video?.pause();if(video)video.srcObject=null;}catch{}stream?.getTracks().forEach(t=>t.stop());engine?.close();};
 try{
  if(document.hidden)throw Error("Application en arrière-plan.");
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"user"},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}},audio:false});
  video=document.createElement("video");video.muted=true;video.playsInline=true;video.srcObject=stream;
  await video.play();if(document.hidden)throw Error("Application en arrière-plan.");if(!stream.getVideoTracks().length||stream.getVideoTracks().some(t=>t.readyState==="ended"))throw Error("Caméra interrompue.");
 }catch(e){release();throw e;}
 let segmenter=null,headOrigin=null;let closed=false,started=null,callback=null,lastStamp=-Infinity,lastVideoTime=-1,interval=1000/30,slow=0,preview=null,lastFrame=-1,recent=[],validRun=0,lastValid=-Infinity,latest=[],terminal=null;
 let pending=Promise.resolve(),queued=0,errors=[],deliver=async()=>{},fail=e=>{terminal=e;close();};
 const vf=typeof video.requestVideoFrameCallback==="function";
 const clear=()=>{if(callback!==null){if(vf)video.cancelVideoFrameCallback(callback);else cancelAnimationFrame(callback);}callback=null;};
 const close=()=>{if(closed)return;closed=true;clear();document.removeEventListener("visibilitychange",visibility);release();};
 const visibility=()=>{if(document.hidden)fail(Error("Application en arrière-plan."));};
 document.addEventListener("visibilitychange",visibility);
 for(const t of stream.getVideoTracks())t.addEventListener("ended",()=>fail(Error("Caméra interrompue.")),{once:true});
 const schedule=()=>{if(!closed)callback=vf?video.requestVideoFrameCallback(tick):requestAnimationFrame(tick);};
 // One segment normally writes while inference continues. Stop cleanly rather than buffering unbounded writes.
 function queue(parts){
  if(!parts.length)return;
  queued++;pending=pending.then(async()=>{for(const part of parts)await deliver(part);})
   .catch(e=>{errors.push(e.message||String(e));fail(e);}).finally(()=>queued--);
  if(queued>1&&!closed)fail(Error("Sauvegarde locale trop lente : prise arrêtée pour protéger les données."));
 }
 async function tick(now,meta){
  callback=null;if(closed)return;
  const media=meta?.mediaTime??video.currentTime;
  if(now<=lastStamp||now-lastStamp<interval-2||video.readyState<2||media===lastVideoTime){schedule();return;}
  lastVideoTime=media;lastStamp=now;const begin=performance.now();
  // captureTime, when exposed, is in the performance clock. Otherwise presentationTime is
  // the closest observable camera frame time. Never use inference completion time.
  const observed=meta?.captureTime??meta?.presentationTime??now;
  const acquired=Number.isFinite(observed)&&observed<=begin+5&&observed>=begin-2000?observed:now;
  try{
   const frame=await engine.sample(video,0,now);
   if(closed)return;
   const good=frameValid(frame);validRun=good&&acquired-lastValid<=500?validRun+1:good?1:0;
   if(good)lastValid=acquired;
   recent.push(now);while(recent.length>2&&recent[0]<now-1000)recent.shift();
   preview=unpackPreview(frame);if(preview&&headOrigin)preview={...preview,headOrigin};
   if(good){latest.push({at:acquired,frame});while(latest.length>16)latest.shift();}else latest=[];
   // During warmup, frames are used exclusively for readiness/preview. None are saved.
   if(started!==null&&acquired>=started){
    const t=Math.max(0,Math.round(acquired-started));if(t>lastFrame){
     const saved=frame.slice(0);new DataView(saved).setUint32(0,t,true);lastFrame=t;
     preview=unpackPreview(saved);if(preview&&headOrigin)preview={...preview,headOrigin};onUpdate(preview,good);queue(segmenter.push(saved));
    }
   }
   onPreview(preview,good);
   const elapsed=performance.now()-begin;slow=elapsed>28?slow+1:Math.max(0,slow-1);if(slow>=5)interval=1000/15;
   schedule();
  }catch(e){if(!closed)fail(e);}
 }
 async function waitFor(test,timeout,message){
  const end=performance.now()+timeout;
  while(true){if(terminal)throw terminal;if(closed)throw Error("Caméra fermée.");const value=test();if(value)return value;if(performance.now()>=end)throw Error(message);await new Promise(r=>setTimeout(r,35));}
 }
 let onUpdate=()=>{};
 const result={stream,profile,get preview(){return preview;},get fps(){return recent.length<2?0:Math.min(60,Math.round((recent.length-1)*1000/(recent.at(-1)-recent[0])));},
  async ready(){return waitFor(()=>validRun>=3&&performance.now()-lastValid<450,12000,"Aucun visage stable détecté. Placez-vous devant la caméra et réessayez.");},
  async snapshot(){
   const from=performance.now();return waitFor(()=>{const frames=latest.filter(x=>x.at>=from);return frames.length>=5?frames.slice(0,5).map(x=>x.frame.slice(0)):null;},4000,"Gardez la pose et le visage visible, puis réessayez.");
  },
  start(at,{onUpdate:update=()=>{},onSegment=async()=>{},onError=()=>{}}={}){
   if(closed||started!==null||document.hidden||validRun<1||performance.now()-lastValid>=500)throw Error("Visage non prêt. Réessayez.");
   headOrigin=makeHeadOrigin(latest.slice(-5).map(x=>unpackPreview(x.frame)));segmenter=createFaceSegmenter({profile,headOrigin});if(preview&&headOrigin)preview={...preview,headOrigin};
   started=at;deliver=onSegment;onUpdate=update;
   let notified=false;fail=e=>{if(!closed&&!notified){notified=true;onError(e);}};
  },
  finish(now=performance.now()){
   const duration=Math.max(0,(now-started)/1000);close();
   if(segmenter)queue(segmenter.finish(duration));return pending.then(()=>{if(errors.length)throw Error([...new Set(errors)].join(" ; "));});
  },close};
 schedule();
 return result;
}
