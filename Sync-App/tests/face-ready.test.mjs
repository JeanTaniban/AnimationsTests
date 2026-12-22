import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {BLENDSHAPES,decodeFaceBlob} from "../face-data.mjs";
const dir=resolve("Sync-App"),fake=`export const FilesetResolver={forVisionTasks:async()=>({})};export const FaceLandmarker={createFromOptions:async()=>{let n=0;return {detectForVideo(frame,stamp){n++;const until=performance.now()+(n===1?850:20);while(performance.now()<until){};if(n<=3||globalThis.__neverFace)return {};return {faceLandmarks:[Array.from({length:478},(_,i)=>({x:i===33?.3:i===263?.7:.5,y:.5,z:0}))],faceBlendshapes:[{categories:${JSON.stringify(BLENDSHAPES)}.map(categoryName=>({categoryName,score:.2}))}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]};},close(){}}}};`;
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://local").pathname;if(p==="/"){res.writeHead(200,{"Content-Type":"text/html"});res.end("<!doctype html><title>Warmup</title>");return;}if(p==="/vendor/face/vision_bundle.mjs"){res.writeHead(200,{"Content-Type":"text/javascript"});res.end(fake);return;}const f=resolve(dir,"."+p);if(!f.startsWith(dir+"/"))throw Error("path");res.writeHead(200,{"Content-Type":"text/javascript"});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--no-sandbox"]});
try{
 const ctx=await browser.newContext({permissions:["camera"],serviceWorkers:"block"}),page=await ctx.newPage();await page.goto("http://127.0.0.1:"+server.address().port);
 const r=await page.evaluate(async()=>{const {openFaceCamera}=await import("/face-camera.mjs");const begin=performance.now(),camera=await openFaceCamera();await camera.ready();const wait=performance.now()-begin,started=performance.now(),parts=[];let first=null;camera.start(started,{onUpdate:f=>{if(f&&first===null)first={frame:f.timeMs,delivered:performance.now()-started};},onSegment:p=>parts.push(p)});await new Promise(r=>setTimeout(r,700));await camera.finish();return {wait,first,ended:camera.stream.getTracks().every(t=>t.readyState==="ended"),bytes:Array.from(new Uint8Array(await parts[0].blob.arrayBuffer()))};});
 assert.ok(r.wait>850,r.wait);assert.ok(r.first.frame<200,JSON.stringify(r.first));assert.ok(r.first.delivered-r.first.frame>=10,JSON.stringify(r.first));assert.ok(r.ended);const decoded=await decodeFaceBlob(new Blob([Uint8Array.from(r.bytes)]));assert.ok(decoded.at(.15));console.log("PASS slow first inference and invalid frames are excluded from recording; acquisition timestamps precede inference delivery",r.first);
 const absent=await page.evaluate(async()=>{window.Worker=undefined;window.__neverFace=true;const {openFaceCamera}=await import("/face-camera.mjs"),camera=await openFaceCamera();try{await camera.ready();return {error:null};}catch(e){return {error:e.message};}finally{camera.close();window.__neverFace=false;}});
 assert.match(absent.error,/Aucun visage stable/);console.log("PASS missing face never arms a recording and returns an explicit timeout");
 await ctx.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
