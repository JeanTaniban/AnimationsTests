import {makeFaceEngine} from "./face-engine.mjs";
import {createFaceSegmenter,frameTime,frameValid,unpackPreview} from "./face-data.mjs";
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
export async function openFaceCamera(){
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
 const segmenter=createFaceSegmenter();let closed=false,started=null,callback=null,lastStamp=-Infinity,lastVideoTime=-1,interval=1000/30,slow=0,preview=null,lastFrame=-1,recent=[];
 let pending=Promise.resolve(),queued=0,errors=[],deliver=async()=>{},fail=()=>{};
 const clear=()=>{if(callback!==null)cancelAnimationFrame(callback);callback=null;};
 const close=()=>{if(closed)return;closed=true;clear();release();};
 const schedule=fn=>{if(!closed)callback=requestAnimationFrame(fn);};
 // One segment normally writes while inference continues. Stop cleanly rather than buffering unbounded writes.
 function queue(parts){
  if(!parts.length)return;
  queued++;pending=pending.then(async()=>{for(const part of parts)await deliver(part);})
   .catch(e=>{errors.push(e.message||String(e));fail(e);}).finally(()=>queued--);
  if(queued>1&&!closed)fail(Error("Sauvegarde locale trop lente : prise arrêtée pour protéger les données."));
 }
 const result={stream,get preview(){return preview;},get fps(){return recent.length<2?0:Math.min(60,Math.round((recent.length-1)*1000/(recent.at(-1)-recent[0])));},start(at,{onUpdate=()=>{},onSegment=async()=>{},onError=()=>{}}={}){
  if(closed||started!==null||document.hidden)throw Error("Capture faciale indisponible.");started=at;deliver=onSegment;
  let notified=false;fail=e=>{if(!closed&&!notified){notified=true;onError(e);}};
  for(const t of stream.getVideoTracks())t.addEventListener("ended",()=>fail(Error("Caméra interrompue.")),{once:true});
  async function tick(now){
   callback=null;if(closed)return;
   if(now<at||now<=lastStamp||now-lastStamp<interval-2||video.readyState<2||video.currentTime===lastVideoTime){schedule(tick);return;}
   lastVideoTime=video.currentTime;lastStamp=now;const begin=performance.now();
   try{
    const frame=await engine.sample(video,now-at,now);
    if(closed)return;
    if(frameTime(frame)>lastFrame){lastFrame=frameTime(frame);const parts=segmenter.push(frame);recent.push(now);while(recent.length>2&&recent[0]<now-1000)recent.shift();preview=unpackPreview(frame);onUpdate(preview,frameValid(frame));queue(parts);}
    const elapsed=performance.now()-begin;slow=elapsed>28?slow+1:Math.max(0,slow-1);if(slow>=5)interval=1000/15;
    schedule(tick);
   }catch(e){fail(e);}
  }
  schedule(tick);
 },finish(now=performance.now()){
  const duration=Math.max(0,(now-started)/1000);close();
  queue(segmenter.finish(duration));return pending.then(()=>{if(errors.length)throw Error([...new Set(errors)].join(" ; "));});
 },close};
 return result;
}
