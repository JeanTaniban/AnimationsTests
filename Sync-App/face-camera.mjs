import {makeFaceEngine} from "./face-engine.mjs";
import {MAX_FRAMES,frameTime,frameValid,buildFaceBlob,unpackPreview} from "./face-data.mjs";
async function workerEngine(){
 if(!window.Worker||!window.createImageBitmap||!window.OffscreenCanvas)throw Error("Worker indisponible");
 const worker=new Worker(new URL("./face-worker.js",import.meta.url));let id=0,pending=null;
 const finish=(error,value)=>{if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);error?p.reject(Error(error)):p.resolve(value);};
 worker.onmessage=e=>{if(pending?.id===e.data.id)finish(e.data.error,e.data.frame);};
 worker.onerror=e=>{e.preventDefault();finish(e.message||"Erreur du moteur facial");};
 const send=(type,data={},transfer=[],timeout=12000)=>new Promise((resolve,reject)=>{if(pending)return reject(Error("Analyse déjà en cours"));const req=++id;pending={id:req,resolve,reject,timer:setTimeout(()=>finish("Analyse faciale : délai dépassé"),timeout)};try{worker.postMessage({type,id:req,...data},transfer);}catch(e){finish(e.message);}});
 try{await send("init",{},[],25000);}catch(e){worker.terminate();throw e;}
 return {async sample(video,time,stamp){const bitmap=await createImageBitmap(video);try{return await send("sample",{bitmap,time,stamp},[bitmap]);}catch(e){try{bitmap.close();}catch{}throw e;}},close(){worker.terminate();finish("Capture terminée");}};
}
export async function openFaceCamera(){
 if(!navigator.mediaDevices?.getUserMedia)throw Error("Caméra indisponible : HTTPS et navigateur compatible requis.");
 // Model initialization is on demand. A worker is preferred; compatible fallback uses a single bounded main-thread inference.
 let engine;try{engine=await workerEngine();}catch{engine=await makeFaceEngine();}
 let stream,video;
 const release=()=>{try{video?.pause();if(video)video.srcObject=null;}catch{}stream?.getTracks().forEach(t=>t.stop());engine?.close();};
 try{
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"user"},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}},audio:false});
  video=document.createElement("video");video.muted=true;video.playsInline=true;video.srcObject=stream;
  await video.play();if(!stream.getVideoTracks().length||stream.getVideoTracks().some(t=>t.readyState==="ended"))throw Error("Caméra interrompue.");
 }catch(e){release();throw e;}
 const frames=[];let closed=false,started=null,callback=null,lastStamp=-Infinity,lastVideoTime=-1,interval=1000/30,slow=0,stopping=false,preview=null;
 const clear=()=>{if(callback!==null){cancelAnimationFrame(callback);}callback=null;};
 const close=()=>{if(closed)return;closed=true;clear();release();};
 const schedule=fn=>{if(closed||stopping)return;callback=requestAnimationFrame(fn);};
 const result={stream,get frames(){return frames.length;},get preview(){return preview;},get fps(){return interval>40?15:30;},start(at,{onUpdate=()=>{},onLimit=()=>{},onError=()=>{}}={}){
  if(closed||started!==null)throw Error("Capture faciale indisponible.");started=at;
  let notified=false;const fail=e=>{if(!closed&&!stopping&&!notified){notified=true;onError(e);}};
  for(const t of stream.getVideoTracks())t.addEventListener("ended",()=>fail(Error("Caméra interrompue.")),{once:true});
  async function tick(now,meta){
   callback=null;if(closed||stopping)return;
   const stamp=meta?.captureTime??now;
   if(stamp<at||stamp<=lastStamp||stamp-lastStamp<interval-2||video.readyState<2||(!meta&&video.currentTime===lastVideoTime)){schedule(tick);return;}
   lastVideoTime=video.currentTime;lastStamp=stamp;const begin=performance.now();
   try{
    const frame=await engine.sample(video,stamp-at,stamp);
    if(closed||stopping)return;
    if(!frames.length||frameTime(frame)>frameTime(frames.at(-1))){frames.push(frame);preview=unpackPreview(frame);onUpdate(preview,frameValid(frame));}
    const elapsed=performance.now()-begin;slow=elapsed>28?slow+1:Math.max(0,slow-1);if(slow>=5)interval=1000/15;
    if(frames.length>=MAX_FRAMES){stopping=true;onLimit();return;}schedule(tick);
   }catch(e){fail(e);}
  }
  schedule(tick);
 },finish(now=performance.now()){
  const duration=Math.max(0,(now-started)/1000);close();
  const kept=frames.filter(f=>frameTime(f)<=Math.ceil(duration*1000));return {blob:buildFaceBlob(kept,duration),duration,validFrames:kept.filter(frameValid).length};
 },close};
 return result;
}
