import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {BLENDSHAPES,decodeFaceBlob,unpackFaceBlob} from "../face-data.mjs";
const dir=resolve("Sync-App"),types={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
const fakeVision=`export const FilesetResolver={forVisionTasks:async()=>({})};export const FaceLandmarker={createFromOptions:async()=>({detectForVideo(frame,stamp){return {faceLandmarks:[Array.from({length:478},(_,i)=>({x:i===33?.3:i===263?.7:.5,y:.5,z:-.05}))],faceBlendshapes:[{categories:${JSON.stringify(BLENDSHAPES)}.map(categoryName=>({categoryName,score:categoryName==="jawOpen"?.5+.4*Math.sin(stamp/300):.1}))}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]};},close(){}})};`;
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;if(p==="/vendor/face/vision_bundle.mjs"){res.writeHead(200,{"Content-Type":"text/javascript"});res.end(fakeVision);return;}const f=resolve(dir,"."+ (p==="/" ? "/index.html":p));if(!f.startsWith(dir+"/"))throw Error("path");res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const files=new Map();let sequence=0;const offline=new Set();let gate=null;
const prefix="/repos/JeanTaniban/AnimationsTests";
function manifest(){const all=[...files.entries()].filter(([k])=>k.endsWith("/project.json"));assert.equal(all.length,1);return JSON.parse(Buffer.from(all[0][1].content,"base64").toString("utf8"));}
async function mock(route,deviceName){
 const req=route.request(),u=new URL(req.url()),p=decodeURIComponent(u.pathname.slice(prefix.length));
 const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,PUT,OPTIONS","access-control-expose-headers":"ETag","etag":'"'+sequence+'"'};
 const send=(status,value,raw=false)=>route.fulfill({status,headers,contentType:raw?"application/octet-stream":"application/json",body:value===undefined?undefined:raw?value:JSON.stringify(value)});
 if(req.method()==="OPTIONS")return send(204);
 if(offline.has(deviceName))return route.abort("internetdisconnected");
 if(gate&&gate.name===deviceName&&gate.method===req.method()&&p.includes(gate.path)){const g=gate;gate=null;g.enter();await g.release;}
 if(p==="/git/ref/heads/main")return req.headers()["if-none-match"]===headers.etag?send(304):send(200,{object:{sha:String(sequence)}});
 if(!p.startsWith("/contents/"))return send(404,{});
 const path=p.slice(10);
 if(req.method()==="PUT"){const b=req.postDataJSON(),old=files.get(path);if((old&&b.sha!==old.sha)||(!old&&b.sha))return send(409,{message:"conflict"});const data={content:b.content,sha:String(++sequence)};files.set(path,data);return send(200,{content:{sha:data.sha}});}
 if(path==="Sync-Data/projects"){const dirs=new Set([...files.keys()].filter(k=>k.startsWith(path+"/")).map(k=>k.slice(path.length+1).split("/")[0]));return send(200,[...dirs].map(name=>({name,type:"dir"})));}
 const data=files.get(path);if(!data)return send(404,{});
 if(req.headers().accept?.includes("raw"))return send(200,Buffer.from(data.content,"base64"),true);
 return send(200,data);
}
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--no-sandbox"]});
const failures=[];
async function device(name){
 const ctx=await browser.newContext({permissions:["microphone","camera"],serviceWorkers:"block",viewport:{width:412,height:830},isMobile:true,hasTouch:true});
 await ctx.addInitScript(()=>{window.__faceRequests=[];window.__faceStreams=[];window.__micRequests=[];window.__micActual=[];window.__micStreams=[];window.__recordStreams=[];const Recorder=window.MediaRecorder;window.MediaRecorder=class extends Recorder{constructor(stream,options){super(stream,options);window.__recordStreams.push(stream);}};const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async constraints=>{if(constraints.video){window.__faceRequests.push(structuredClone(constraints));if(window.__denyCamera)throw new DOMException("Caméra refusée","NotAllowedError");const stream=await gum(constraints);window.__faceStreams.push(stream);return stream;}window.__micRequests.push(structuredClone(constraints));const stream=await gum(constraints);window.__micActual.push(stream.getAudioTracks()[0].getSettings());window.__micStreams.push(stream);return stream;};window.__audioStarts=0;window.__startArgs=[];const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.__audioStarts++;window.__startArgs.push(args);return start.apply(this,args);};});await ctx.route("https://api.github.com/**",r=>mock(r,name));
 const page=await ctx.newPage();page.on("pageerror",e=>failures.push(e.message));const answers=[];
 page.on("dialog",async d=>{if(!answers.length){failures.push("Unexpected dialog: "+d.message());await d.dismiss();return;}const a=answers.shift();if(a===null)await d.dismiss();else await d.accept(a);});
 await page.goto(origin);await page.locator("#config").waitFor({state:"visible"});await page.locator("#name").fill(name);await page.locator("#token").fill("fake-test-token");await page.locator("#remember").check();await page.locator("#configForm button[type=submit]").click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");
 return {ctx,page,answers};
}
async function click(d,id,answers=[]){d.answers.push(...answers);await d.page.locator("#"+id).click();}
async function cursorSnapshot(page){return page.evaluate(()=>({time:document.querySelector("#position").value,left:document.querySelector("#timeline .cursor").style.left}));}
async function assertClipMenu(page){const menu=page.locator("#contextMenu");await menu.waitFor({state:"visible"});assert.equal(await menu.locator("button").first().textContent(),"Édition");assert.equal(await menu.getByRole("button",{name:/mode édition/i}).count(),0);}
async function settled(d){await d.page.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé"&&!document.querySelector("#projects").disabled&&![...document.querySelector("#projects").options].some(o=>o.textContent.endsWith(" •")));}
async function synced(d,predicate){for(let i=0;i<8;i++){if(predicate()){await settled(d);return;}await click(d,"sync");await d.page.waitForTimeout(300);}assert.ok(predicate(),JSON.stringify(manifest()));await settled(d);}
try{
 const a=await device("Alice"),b=await device("Bob");
 await click(b,"create");await b.page.locator("#field-name").fill("Capture faciale de test");await click(b,"editorSubmit");await synced(b,()=>[...files.keys()].some(k=>k.endsWith("/project.json")));
 const id=manifest().id;await click(a,"sync");await a.page.waitForFunction(id=>[...document.querySelector("#projects").options].some(o=>o.value===id),id);await a.page.locator("#projects").selectOption(id);await settled(a);
 const audioTrack=manifest().tracks.find(t=>t.type==="dialogue").id;await b.page.locator("#tracks").selectOption(audioTrack);
 // Real fake microphone control case, without any camera or facial model.
 await click(b,"record");await b.page.locator("#record.recording").waitFor();await b.page.waitForTimeout(600);await click(b,"record");await synced(b,()=>manifest().clips.some(c=>c.audioPath));
 // Facial capture: fake camera and deterministic model contract; the real model is tested separately.
 assert.equal(await b.page.evaluate(()=>window.__faceRequests.length),0);assert.equal(await b.page.locator("#captureMode").inputValue(),"audio");assert.equal(await b.page.locator("#facePreviewToggle").isVisible(),false);assert.equal(manifest().tracks.filter(t=>t.type==="facial").length,0);
 console.log("PASS audio-only mode never starts camera or adds a facial track");
 await b.page.setViewportSize({width:830,height:412});await b.page.locator("#captureMode").selectOption("face");
 assert.ok(await b.page.locator("#facePreviewToggle").isVisible());assert.equal(await b.page.locator("#facePreview").isVisible(),false);
 await b.page.locator("#position").fill("24");await b.page.locator("#position").press("Tab");
 const hBefore=await b.page.locator("#timeline").evaluate(n=>n.clientHeight);
 async function previewInsideTimeline(page){const overlay=await page.locator("#facePreview").boundingBox(),timeline=await page.locator("#timeline").boundingBox(),nav=await page.locator(".navigation").boundingBox();assert.ok(overlay.y>=timeline.y-1&&overlay.y+overlay.height<=nav.y+1&&overlay.x+overlay.width<=timeline.x+timeline.width+1,JSON.stringify({overlay,timeline,nav}));}
 await click(b,"facePreviewToggle");assert.ok(await b.page.locator("#facePreview").isVisible());assert.equal(await b.page.locator("#timeline").evaluate(n=>n.clientHeight),hBefore);await previewInsideTimeline(b.page);await click(b,"foldTop");await previewInsideTimeline(b.page);await click(b,"foldTop");
 await click(b,"facePreviewClose");assert.equal(await b.page.locator("#facePreview").isVisible(),false);
 await click(b,"record");await b.page.locator("#editor").waitFor();assert.match(await b.page.locator("#editorDescription").textContent(),/PUBLIC/);await click(b,"editorSubmit");
 await b.page.locator("#record.recording").waitFor({timeout:40000});await click(b,"facePreviewToggle");
 await b.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");const t0=Number(await b.page.locator("#faceCanvas").getAttribute("data-time"));await previewInsideTimeline(b.page);const faceLive=await b.page.locator("[data-live]").boundingBox(),faceTimeline=await b.page.locator("#timeline").boundingBox();assert.ok(faceLive.y>=faceTimeline.y&&faceLive.y+faceLive.height<=faceTimeline.y+faceTimeline.height+1);if(process.env.FACE_SCREENSHOTS)await b.page.screenshot({path:process.env.FACE_SCREENSHOTS+"/face-landscape.png"});
 assert.equal(await b.page.locator("video").count(),0);assert.ok(await b.page.evaluate(()=>window.__faceStreams.at(-1).getVideoTracks().every(t=>t.readyState==="live")));
 await click(b,"facePreviewClose");assert.ok(await b.page.locator("#record.recording").isVisible());await b.page.waitForTimeout(650);
 await click(b,"facePreviewToggle");await b.page.waitForFunction(t=>Number(document.querySelector("#faceCanvas").dataset.time)>t+350,t0);
 await b.page.waitForTimeout(1200);await click(b,"facePreviewClose");await click(b,"record");await synced(b,()=>manifest().clips.some(c=>c.facePath));
 const fc=manifest().clips.find(c=>c.facePath),fp="Sync-Data/projects/"+id+"/"+fc.facePath;
 assert.equal(fc.start,24);assert.equal(await b.page.evaluate(()=>window.__faceStreams.at(-1).getVideoTracks().every(t=>t.readyState==="ended")),true);
 const keymap=await decodeFaceBlob(new Blob([Buffer.from(files.get(fp).content,"base64")]));assert.ok(keymap.meta.frameCount>5);assert.ok(keymap.at(.5)?.coeffs);assert.equal(fc.sourceDuration,keymap.meta.duration);
 assert.ok([...files.keys()].filter(k=>k.includes("/face/")).every(k=>k.endsWith(".face")));assert.equal(await b.page.locator("#facePreview").isVisible(),false);
 console.log("PASS landscape face-only recording, floating preview toggles independently, camera closes, GitHub receives only keymaps");

 await click(a,"sync");await a.page.waitForFunction(id=>!!document.querySelector('[data-clip-id="'+id+'"]'),fc.id);await settled(a);
 await a.page.locator("#tracks").selectOption(fc.trackId);await a.page.locator("#position").fill(String(fc.start+.15));await a.page.locator("#position").press("Tab");await click(a,"facePreviewToggle");await a.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");
 const jaw0=Number(await a.page.locator("#faceCanvas").getAttribute("data-jaw")),aFaceCount=await a.page.evaluate(()=>window.__faceRequests.length);
 await click(a,"play");await a.page.waitForFunction(j=>document.querySelector("#faceCanvas").dataset.valid==="true"&&Math.abs(Number(document.querySelector("#faceCanvas").dataset.jaw)-j)>.02,jaw0);
 await click(a,"facePreviewClose");assert.equal(await a.page.locator("#stop").isEnabled(),true);await click(a,"facePreviewToggle");await a.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");
 await click(a,"stop");assert.equal(await a.page.evaluate(()=>window.__faceRequests.length),aFaceCount);assert.equal(await a.page.locator("video").count(),0);
 await click(a,"facePreviewClose");console.log("PASS synchronized facial clip previews, plays and seeks on another device without camera");

 await b.page.setViewportSize({width:412,height:830});await b.page.locator("#captureMode").selectOption("both");await b.page.locator("#tracks").selectOption(manifest().tracks.find(t=>(!t.sceneId||t.sceneId===id)&&t.type==="dialogue").id);
 await b.page.locator("#position").fill("28");await b.page.locator("#position").press("Tab");
 const previous=new Set(manifest().clips.map(c=>c.id)),micRequests=await b.page.evaluate(()=>window.__micRequests.length);
 await click(b,"record");await b.page.locator("#record.recording").waitFor({timeout:40000});assert.equal(await b.page.locator("[data-live]").count(),2);const voiceLive=await b.page.locator('.lane[data-track-id="'+audioTrack+'"] [data-live]').boundingBox(),bothTimeline=await b.page.locator("#timeline").boundingBox();assert.ok(voiceLive.y>=bothTimeline.y&&voiceLive.y+voiceLive.height<=bothTimeline.y+bothTimeline.height+1);assert.equal(await b.page.locator("#facePreview").isVisible(),false);
 await click(b,"facePreviewToggle");await b.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");await previewInsideTimeline(b.page);if(process.env.FACE_SCREENSHOTS)await b.page.screenshot({path:process.env.FACE_SCREENSHOTS+"/face-portrait.png"});await click(b,"facePreviewClose");await b.page.waitForTimeout(1200);await click(b,"record");
 await synced(b,()=>manifest().clips.filter(c=>!previous.has(c.id)).length===2);
 const pairAV=manifest().clips.filter(c=>!previous.has(c.id)),facial=pairAV.find(c=>c.facePath),voice=pairAV.find(c=>c.audioPath);assert.ok(facial&&voice);assert.equal(facial.start,voice.start);assert.equal(voice.start,28);assert.ok(Math.abs(facial.duration-voice.duration)<.45,{facial,voice});
 assert.equal(await b.page.evaluate(()=>window.__micRequests.length),micRequests+1);assert.ok(await b.page.evaluate(()=>window.__faceStreams.at(-1).getTracks().every(t=>t.readyState==="ended")));
 console.log("PASS simultaneous audio and facial capture share a timeline start and preserve independent media");

 await b.page.locator("#captureMode").selectOption("face");await b.page.evaluate(()=>window.__denyCamera=true);const beforeDenied=JSON.stringify(manifest());
 await click(b,"record");await b.page.waitForFunction(()=>document.querySelector("#message").textContent.includes("Caméra refusée"));assert.equal(JSON.stringify(manifest()),beforeDenied);assert.ok(await b.page.locator("#record").isEnabled());await b.page.evaluate(()=>window.__denyCamera=false);
 await b.page.locator("#captureMode").selectOption("audio");assert.equal(await b.page.locator("#record").textContent(),"● Micro");assert.equal(await b.page.locator("#facePreview").isVisible(),false);
 console.log("PASS camera denial leaves data unchanged and audio capture is immediately available");
 // Real elapsed 95-second combined take: exercise the former hard stop, local checkpoints, and a single microphone/camera session.
 await b.page.locator("#captureMode").selectOption("both");await b.page.locator("#tracks").selectOption(audioTrack);await b.page.locator("#position").fill("100");await b.page.locator("#position").press("Tab");
 const priorLong=new Set(manifest().clips.map(c=>c.id)),beforeLong=JSON.stringify(manifest()),requestsBefore=await b.page.evaluate(()=>[window.__faceRequests.length,window.__micRequests.length]);
 await click(b,"record");await b.page.locator("#record.recording").waitFor({timeout:40000});
 const localParts=()=>b.page.evaluate(async({id,prior})=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open("sync-animations-v1",1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});const get=(store,key)=>new Promise((ok,no)=>{const r=db.transaction(store).objectStore(store).get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});try{const state=await get("meta","state"),clips=state.records[id].local.clips.filter(c=>c.facePath&&!prior.includes(c.id));return Promise.all(clips.map(async c=>({...c,bytes:(await get("audio",id+"/"+c.facePath))?.size||0})));}finally{db.close();}},{id,prior:[...priorLong]});
 for(const boundary of [30,60,90]){
  await b.page.waitForFunction(t=>parseFloat(document.querySelector("#recordClock").textContent)>t+1,boundary,{timeout:40000});
  const parts=await localParts();assert.equal(parts.length,boundary/30);assert.ok(parts.every(c=>c.bytes>0&&c.bytes<8*1024*1024));assert.equal(JSON.stringify(manifest()),beforeLong);assert.ok(await b.page.locator("#record.recording").isVisible());
  console.log(`Long take: ${boundary} s, ${parts.length} checkpoint(s) saved locally, still recording`);
  if(boundary===30){await click(b,"facePreviewToggle");await b.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");await click(b,"facePreviewClose");}
 }
 await b.page.waitForFunction(()=>parseFloat(document.querySelector("#recordClock").textContent)>=95.1,null,{timeout:10000});await click(b,"record");
 await synced(b,()=>manifest().clips.filter(c=>!priorLong.has(c.id)).length===5);
 const longPair=manifest().clips.filter(c=>!priorLong.has(c.id)),faces=longPair.filter(c=>c.facePath).sort((a,b)=>a.start-b.start),longVoice=longPair.find(c=>c.audioPath);
 assert.equal(faces.length,4);assert.equal(faces[0].start,100);assert.equal(longVoice.start,100);let sum=0;
 for(const c of faces){assert.ok(Math.abs(c.start-(100+sum))<.001);sum+=c.duration;const bytes=Buffer.from(files.get("Sync-Data/projects/"+id+"/"+c.facePath).content,"base64");assert.equal(bytes.subarray(0,8).toString(),"SYNCFZ01");assert.ok(bytes.length<8*1024*1024);const d=await decodeFaceBlob(new Blob([bytes]));assert.equal(d.meta.duration,c.duration);}
 assert.ok(sum>=95&&Math.abs(sum-longVoice.duration)<.45,JSON.stringify({sum,audio:longVoice.duration}));assert.deepEqual(await b.page.evaluate(()=>[window.__faceRequests.length,window.__micRequests.length]),requestsBefore.map(x=>x+1));assert.ok(await b.page.evaluate(()=>window.__recordStreams.every(s=>s.getVideoTracks().length===0)&&window.__faceStreams.at(-1).getTracks().every(t=>t.readyState==="ended")));assert.ok([...files.keys()].filter(k=>k.includes("/face/")).every(k=>k.endsWith(".face")));
 console.log("PASS 95-second uninterrupted audio+face capture, three durable local checkpoints, compressed contiguous clips and one camera/microphone acquisition");
 // The second device reads compressed sources and prefetches the next segment during playback.
 await click(a,"sync");await a.page.waitForFunction(id=>!!document.querySelector('[data-clip-id="'+id+'"]'),faces[3].id);await settled(a);
 await a.page.locator("#tracks").selectOption(faces[0].trackId);await a.page.locator("#position").fill("129");await a.page.locator("#position").press("Tab");await click(a,"facePreviewToggle");await a.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");
 const cameraBefore=await a.page.evaluate(()=>window.__faceRequests.length);
 await click(a,"play");await a.page.waitForFunction(()=>Number(document.querySelector("#position").value)>130.2&&document.querySelector("#faceCanvas").dataset.valid==="true"&&Number(document.querySelector("#faceCanvas").dataset.time)<2000,null,{timeout:20000});await click(a,"stop");assert.equal(await a.page.evaluate(()=>window.__faceRequests.length),cameraBefore);await click(a,"facePreviewClose");
 const longClip=a.page.locator('[data-clip-id="'+faces[1].id+'"]');await longClip.scrollIntoViewIfNeeded();const cursor=await cursorSnapshot(a.page);await longClip.click({button:"right"});await assertClipMenu(a.page);assert.deepEqual(await cursorSnapshot(a.page),cursor);const downloaded=a.page.waitForEvent("download");await a.page.locator("#contextMenu").getByText("Exporter les keymaps").click();const dl=await downloaded;const exported=await readFile(await dl.path());assert.equal(exported.subarray(0,8).toString(),"SYNCFAC1");const stored=new Blob([Buffer.from(files.get("Sync-Data/projects/"+id+"/"+faces[1].facePath).content,"base64")]);assert.deepEqual(exported,Buffer.from(await (await unpackFaceBlob(stored)).arrayBuffer()));
 console.log("PASS cross-segment remote playback/seek and lossless raw export without camera or cursor jump");
 // Interrupted camera should save the valid tail and release hardware, not erase an earlier recording.
 await b.page.locator("#captureMode").selectOption("face");await b.page.locator("#position").fill("210");await b.page.locator("#position").press("Tab");const beforeEnded=manifest().clips.length;
 await click(b,"record");await b.page.locator("#record.recording").waitFor();await b.page.waitForTimeout(1000);await b.page.evaluate(()=>{const t=window.__faceStreams.at(-1).getVideoTracks()[0];t.stop();t.dispatchEvent(new Event("ended"));});await synced(b,()=>manifest().clips.length===beforeEnded+1);assert.ok((await b.page.locator("#message").textContent()).includes("Caméra interrompue"));
 console.log("PASS camera interruption preserves the valid facial tail and prior sources");
 // A failed local write may not publish a dangling manifest; the recovery file remains downloadable.
 await b.page.evaluate(()=>{const original=IDBObjectStore.prototype.put;let once=true;IDBObjectStore.prototype.put=function(value,key){if(once&&typeof key==="string"&&key.includes("/face/")&&this.name==="audio"){once=false;throw new DOMException("Stockage de test saturé","QuotaExceededError");}return original.call(this,value,key);};});
 const beforeQuota=JSON.stringify(manifest());await b.page.locator("#position").fill("220");await b.page.locator("#position").press("Tab");await click(b,"record");await b.page.locator("#record.recording").waitFor();await b.page.waitForTimeout(1000);await click(b,"record");await b.page.waitForFunction(()=>document.querySelector("#message").textContent.includes("récupérable localement"));assert.equal(JSON.stringify(manifest()),beforeQuota);assert.ok(await b.page.locator("#recoverFace").isVisible());const recoverEvent=b.page.waitForEvent("download");await click(b,"recoverFace");const recovery=await recoverEvent;const recoveryBytes=await readFile(await recovery.path());assert.ok((await decodeFaceBlob(new Blob([recoveryBytes]))).meta.frameCount>5);assert.ok(await b.page.locator("#record").isEnabled());
 console.log("PASS local storage failure preserves prior manifest and makes failed facial block recoverable");
 assert.deepEqual(failures,[]);await a.ctx.close();await b.ctx.close();console.log("All facial browser tests passed");
}finally{await browser.close();await new Promise(r=>server.close(r));}
