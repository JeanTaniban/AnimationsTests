import assert from "node:assert/strict";
import {chromium,firefox} from "playwright";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {BLENDSHAPES} from "../face-data.mjs";
const dir=resolve("Sync-App");
const fake=`export const FilesetResolver={forVisionTasks:async()=>({})};export const FaceLandmarker={createFromOptions:async(_,opts)=>{let n=0;const cpu=opts.baseOptions.delegate==="CPU";globalThis.__delegates?.push(opts.baseOptions.delegate);return {detectForVideo(frame,stamp){n++;const mode=globalThis.__mode;if(mode==="slow") {const end=performance.now()+620;while(performance.now()<end){}}if(!cpu&&n>1&&mode==="error")throw Error("GPU perdu");if(!cpu&&n>1&&mode==="lost")return {};return {faceLandmarks:[Array.from({length:478},(_,i)=>({x:i===33?.3:i===263?.7:.5,y:.5,z:0}))],faceBlendshapes:[{categories:${JSON.stringify(BLENDSHAPES)}.map(categoryName=>({categoryName,score:.2}))}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]};},close(){}}}};`;
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://local").pathname;res.writeHead(200,{"Content-Type":p==="/"?"text/html":"text/javascript"});if(p==="/")return res.end("<!doctype html><title>Camera compatibility</title>");if(p==="/vendor/face/vision_bundle.mjs")return res.end(fake);const f=resolve(dir,"."+p);if(!f.startsWith(dir+"/"))throw Error("path");res.end(await readFile(f));}catch{res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const isFirefox=process.env.FACE_TEST_BROWSER==="firefox";
let browser;
try{
 browser=await (isFirefox?firefox:chromium).launch({headless:true,...(isFirefox?{firefoxUserPrefs:{"media.navigator.streams.fake":true,"media.navigator.permission.disabled":true,"media.autoplay.default":0}}:{...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--no-sandbox"]})});
 const context=await browser.newContext({...(isFirefox?{}:{permissions:["camera"]}),serviceWorkers:"block"}),page=await context.newPage();
 for(const mode of (process.env.FACE_TEST_MODE?[process.env.FACE_TEST_MODE]:["normal","callback","slow","lost","error","bitmap","frozen"])){
  await page.goto("http://127.0.0.1:"+server.address().port);
  const r=await page.evaluate(async mode=>{
   if(mode!=="normal"&&mode!=="bitmap")window.Worker=undefined;window.__mode=mode;window.__delegates=[];
   if(mode==="bitmap"){
    const create=window.createImageBitmap.bind(window);let n=0;
    window.createImageBitmap=(...args)=>++n===1?create(...args):new Promise(()=>{});
   }
   const proto=HTMLVideoElement.prototype,original=proto.requestVideoFrameCallback;
   if(mode==="callback"||mode==="frozen"){
    let n=0;
    proto.requestVideoFrameCallback=function(cb){if(++n===1&&original)return original.call(this,cb);return 123456;};
    if(mode==="frozen"){
     Object.defineProperty(HTMLMediaElement.prototype,"currentTime",{configurable:true,get(){return 0;}});
     proto.getVideoPlaybackQuality=()=>({totalVideoFrames:0});Object.defineProperty(proto,"mozPresentedFrames",{configurable:true,get(){return 0;}});
    }
   }
   const {openFaceCamera}=await import("/face-camera.mjs");
   let good=0,stamps=[],camera,error=null,poseCount=0,started=false;
   try{
    camera=await openFaceCamera({onPreview:(_,valid)=>{if(valid)good++;}});
    await camera.ready();
    if(mode==="slow"){const frames=await camera.snapshot();poseCount=frames.length;}
    camera.start(performance.now(),{onUpdate:f=>{if(f)stamps.push(f.timeMs);}});started=true;
    await new Promise(r=>setTimeout(r,mode==="slow"?1400:350));await camera.finish();
   }catch(e){error=e.message;}finally{camera?.close();}
   return {good,error,poseCount,started,stamps,delegates:window.__delegates,ended:camera?.stream.getTracks().every(t=>t.readyState==="ended"),videos:document.querySelectorAll("video").length};
  },mode);
  if(mode==="frozen"){assert.equal(r.started,false,JSON.stringify(r));assert.match(r.error,/Caméra figée/);assert.ok(r.good<=1,JSON.stringify(r));}
  else {assert.equal(r.error,null,JSON.stringify(r));assert.ok(r.good>=3,JSON.stringify(r));assert.ok(r.started);assert.ok(r.stamps.length>0,JSON.stringify(r));assert.ok(r.stamps.every((n,i)=>i===0||n>r.stamps[i-1]));}
  if(mode==="slow")assert.equal(r.poseCount,5);
  if(mode==="lost"||mode==="error"||mode==="bitmap")assert.ok(r.delegates.includes("CPU"),JSON.stringify(r));
  assert.equal(r.ended,true);assert.equal(r.videos,0);
  console.log("PASS",isFirefox?"Firefox":"Chromium",mode,r);
 }
 await context.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
