import {makeHeadOrigin} from "./face-head.mjs";
import {makeFaceEngine} from "./face-engine.mjs";
import {createFaceSegmenter,frameValid,unpackPreview} from "./face-data.mjs";
async function workerEngine(){
 if(!window.Worker||!window.createImageBitmap||!window.OffscreenCanvas)throw Error("Worker indisponible");
 const worker=new Worker(new URL("./face-worker.js",import.meta.url));let id=0,pending=null,terminated=false;
 const finish=(error,value)=>{if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);error?p.reject(Error(error)):p.resolve(value);};
 worker.onmessage=e=>{if(pending?.id===e.data.id)finish(e.data.error,e.data.frame);};
 worker.onerror=e=>{e.preventDefault();finish(e.message||"Erreur du moteur facial");};
 const send=(type,data={},transfer=[],timeout=4500)=>new Promise((resolve,reject)=>{if(pending)return reject(Error("Analyse déjà en cours"));const req=++id;pending={id:req,resolve,reject,timer:setTimeout(()=>finish("Analyse faciale : délai dépassé"),timeout)};try{worker.postMessage({type,id:req,...data},transfer);}catch(e){finish(e.message);}});
 try{await send("init",{},[],25000);}catch(e){worker.terminate();throw e;}
 return {async sample(video,time,stamp){
  // Some browser/driver combinations stall while converting the camera image,
  // before the worker even receives a request. Bound that stage too.
  let timer,expired=false;const bitmap=await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>{expired=true;reject(Error("Image caméra : délai dépassé"));},4500);
   createImageBitmap(video).then(b=>{if(expired||terminated){b.close();if(!expired){clearTimeout(timer);reject(Error("Capture terminée"));}}else{clearTimeout(timer);resolve(b);}},e=>{clearTimeout(timer);reject(e);});
  });try{if(terminated)throw Error("Capture terminée");return await send("sample",{bitmap,time,stamp},[bitmap]);}catch(e){try{bitmap.close();}catch{}throw e;}},close(){if(terminated)return;terminated=true;worker.terminate();finish("Capture terminée");}};
}
export async function openFaceCamera({onPreview=()=>{},onStatus=()=>{},profile=null}={}){
 if(document.hidden)throw Error("Ramenez l’application au premier plan pour enregistrer.");
 if(!navigator.mediaDevices?.getUserMedia)throw Error("Caméra indisponible : HTTPS et navigateur compatible requis.");
 // Model initialization is on demand. A worker is preferred; compatible fallback uses a single bounded main-thread inference.
 let engine;try{engine=await workerEngine();}catch{engine=await makeFaceEngine();}
 let stream,video;
 const release=()=>{try{video?.pause();if(video){video.srcObject=null;video.remove();}}catch{}stream?.getTracks().forEach(t=>t.stop());try{engine?.close();}catch{}};
 try{
  if(document.hidden)throw Error("Application en arrière-plan.");
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"user"},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}},audio:false});
  video=document.createElement("video");video.muted=true;video.playsInline=true;video.srcObject=stream;
  await video.play();if(document.hidden)throw Error("Application en arrière-plan.");if(!stream.getVideoTracks().length||stream.getVideoTracks().some(t=>t.readyState==="ended"))throw Error("Caméra interrompue.");
 }catch(e){release();throw e;}
 let segmenter=null,headOrigin=null;let closed=false,started=null,callback=null,lastStamp=-Infinity,lastVideoTime=-1,lastNativeCount=-1,lastQuality=-1,lastNewDelivery=performance.now(),interval=1000/30,slow=0,preview=null,lastFrame=-1,recent=[],validRun=0,lastValid=-Infinity,lastValidDelivery=-Infinity,lastInference=0,latest=[],terminal=null,recovered=false,recovering=false,invalidRun=0,everGood=false,hasReady=false;
 let pending=Promise.resolve(),queued=0,errors=[],deliver=async()=>{},fail=e=>{terminal=e;close();};
 // Native frame callbacks can stop on a detached video, even while the stream is live.
 // Race each callback against an independent watchdog; never run two inferences.
 let native=typeof video.requestVideoFrameCallback==="function",watchdog=null,poll=null,generation=0;
 const usePolling=()=>{native=false;if(!video.isConnected){video.setAttribute("aria-hidden","true");video.tabIndex=-1;video.style.cssText="position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1";document.body.append(video);}};
 const clear=()=>{generation++;if(callback!==null){try{video.cancelVideoFrameCallback(callback);}catch{}callback=null;}clearTimeout(watchdog);clearTimeout(poll);watchdog=poll=null;};
 const close=()=>{if(closed)return;closed=true;clear();document.removeEventListener("visibilitychange",visibility);release();};
 const visibility=()=>{if(document.hidden)fail(Error("Application en arrière-plan."));};
 document.addEventListener("visibilitychange",visibility);
 for(const t of stream.getVideoTracks())t.addEventListener("ended",()=>fail(Error("Caméra interrompue.")),{once:true});
 const schedule=()=>{
  if(closed)return;
  const gen=++generation;
  const dispatch=(now,meta)=>{if(closed||gen!==generation)return;clear();void tick(now,meta);};
  if(native){
   try{callback=video.requestVideoFrameCallback(dispatch);watchdog=setTimeout(()=>{if(gen!==generation||closed)return;usePolling();dispatch(performance.now());},300);return;}catch{usePolling();}
  }else usePolling();
  poll=setTimeout(()=>dispatch(performance.now()),Math.max(16,interval-2));
 };
 const qualityCount=()=>{try{return Math.max(video.getVideoPlaybackQuality?.().totalVideoFrames||0,video.mozPresentedFrames||0);}catch{return 0;}};
 const fresh=()=>performance.now()-lastValidDelivery<450&&performance.now()-lastValid<Math.max(500,Math.min(2500,lastInference+450));
 async function recover(error){
  if(closed)return;
  if(started!==null||recovered){fail(error);return;}
  recovered=recovering=true;validRun=0;latest=[];lastValid=lastValidDelivery=-Infinity;lastInference=0;invalidRun=0;
  onStatus("Relance du moteur facial (CPU)…");
  try{
   try{engine.close();}catch{} engine=null;const next=await makeFaceEngine("CPU");if(closed){next.close();return;}engine=next;recovering=false;schedule();
  }catch(e){if(!closed)fail(Error("Moteur facial indisponible : "+e.message));}
 }
 // One segment normally writes while inference continues. Stop cleanly rather than buffering unbounded writes.
 function queue(parts){
  if(!parts.length)return;
  queued++;pending=pending.then(async()=>{for(const part of parts)await deliver(part);})
   .catch(e=>{errors.push(e.message||String(e));fail(e);}).finally(()=>queued--);
  if(queued>1&&!closed)fail(Error("Sauvegarde locale trop lente : prise arrêtée pour protéger les données."));
 }
 async function tick(now,meta){
  if(closed)return;
  const media=meta?.mediaTime??video.currentTime,count=meta?.presentedFrames,quality=qualityCount();
  // Prefer a real presented-frame counter over mediaTime, which can repeat or
  // advance even when video frames are not being refreshed.
  const different=Number.isFinite(count)&&count>0?count>lastNativeCount
   :quality>0?quality>lastQuality&&!(lastQuality<1&&media===lastVideoTime):media!==lastVideoTime;
  if(now<=lastStamp||now-lastStamp<interval-2||video.readyState<2||!different){
   if(native&&performance.now()-lastNewDelivery>500)usePolling();
   schedule();return;
  }
  lastVideoTime=video.currentTime;if(Number.isFinite(count))lastNativeCount=count;lastQuality=quality;lastStamp=now;const begin=performance.now();
  // captureTime, when exposed, is in the performance clock. Otherwise presentationTime is
  // the closest observable camera frame time. Never use inference completion time.
  const observed=meta?.captureTime??meta?.presentationTime??now;
  const acquired=Number.isFinite(observed)&&observed<=begin+5&&observed>=begin-2000?observed:now;
  try{
   const frame=await engine.sample(video,0,now);
   if(closed)return;
   const delivered=performance.now(),elapsed=delivered-begin;
   const good=frameValid(frame),gap=Math.max(500,Math.min(2500,Math.max(elapsed,lastInference)+350));
   validRun=good&&acquired-lastValid<=gap?validRun+1:good?1:0;
   lastInference=elapsed;lastNewDelivery=delivered;
   if(good){lastValid=acquired;lastValidDelivery=delivered;invalidRun=0;everGood=true;}else invalidRun++;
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
   onPreview(preview,good,{stableFrames:Math.min(3,validRun)});
   if(started===null&&!hasReady&&!recovered&&everGood&&invalidRun>=6){await recover(Error("Suivi facial interrompu."));return;}
   slow=elapsed>28?slow+1:Math.max(0,slow-1);if(slow>=5)interval=1000/15;
   // Yield to UI/ready timers after a heavy synchronous CPU inference.
   if(elapsed>100)poll=setTimeout(schedule,50);else schedule();
  }catch(e){if(!closed)await recover(e);}
 }
 async function waitFor(test,timeout,message){
  const end=performance.now()+timeout;
  while(true){if(terminal)throw terminal;if(closed)throw Error("Caméra fermée.");const value=test();if(value)return value;if(performance.now()>=end)throw Error(typeof message==="function"?message():message);await new Promise(r=>setTimeout(r,35));}
 }
 let onUpdate=()=>{};
 const result={stream,profile,get preview(){return preview;},get fps(){return recent.length<2?0:Math.min(60,Math.round((recent.length-1)*1000/(recent.at(-1)-recent[0])));},
  async ready(){const result=await waitFor(()=>!recovering&&validRun>=3&&fresh(),18000,()=>performance.now()-lastNewDelivery>3000&&!recovering?"Caméra figée : aucune nouvelle image reçue. Fermez les autres applications utilisant la webcam et réessayez.":"Aucun visage stable détecté. Placez-vous devant la caméra et réessayez.");hasReady=true;return result;},
  async snapshot(){
   const from=performance.now();return waitFor(()=>{const frames=latest.filter(x=>x.at>=from);return frames.length>=5?frames.slice(0,5).map(x=>x.frame.slice(0)):null;},Math.min(12000,Math.max(4000,6*(lastInference+interval)+500)),"Gardez la pose et le visage visible, puis réessayez.");
  },
  start(at,{onUpdate:update=()=>{},onSegment=async()=>{},onError=()=>{}}={}){
   if(closed||started!==null||document.hidden||validRun<3||!fresh())throw Error("Visage non prêt. Réessayez.");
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
