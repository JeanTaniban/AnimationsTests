import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {BLENDSHAPES,decodeFaceBlob,unpackFaceBlob} from "../face-data.mjs";
import {decodeAnimationBlob,animationValues,RIG_CHANNELS_V1} from "../face-animation.mjs";
const dir=resolve("Sync-App"),types={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
const fakeVision=`export const FilesetResolver={forVisionTasks:async()=>({})};export const FaceLandmarker={createFromOptions:async()=>({detectForVideo(frame,stamp){
 const selected=globalThis.document?.getElementById("faceSetupPose")?.textContent,label=globalThis.__mimePose||(selected==="Peur"&&globalThis.__overlapSad?"Tristesse":selected),repeat=globalThis.__sadRepeat??1;
 const poses={"Visage neutre":[.008,.55],"A":[.25,.62],"É / È":[.08,.7],"I":[.03,.82],"O":[.11,.42],"U":[.035,.33],"OU":[.045,.30],"M / B / P":[0,.54],"L / LA":[.085,.56],"F / V":[.015,.56],"S / Z":[.018,.68],"CH / J":[.05,.45],"Surprise":[.28,.6]};
 const [gap,w]=poses[label]||(label?[.008,.55]:[.10+.085*Math.sin(stamp/300),.55]),x=.5,y=.64,scale=.35,p=Array.from({length:478},()=>({x,y,z:0})),point=(i,x,y)=>p[i]={x,y,z:0};
 point(33,x-scale/2,.42);point(263,x+scale/2,.42);const curve=label==="Tristesse"?.06*repeat:0,slope=label==="Tristesse"?-.08*repeat:label==="Colère"?.08:0;point(61,x-scale*w/2,y+curve*scale);point(291,x+scale*w/2,y+curve*scale);point(70,.31,.34);point(107,.44,.34+slope*scale);point(300,.69,.34);point(336,.56,.34+slope*scale);point(13,x,y-gap*scale/2);point(14,x,y+gap*scale/2);point(0,x,y-(gap+.04)*scale/2);point(17,x,y+(gap+.04)*scale/2);
 const smile={"Petit sourire":.28,"Sourire timide":.38,"Sourire moyen, lèvres fermées":.52,"Joie":.78,"Sourire exagéré":.95,"Visage neutre":.1}[label]??(label?.length ? .1 : .4+.25*Math.sin(stamp/500));
 const rot=.22*Math.sin(stamp/400),cs=Math.cos(rot),sn=Math.sin(rot);
 const matrix=label?[1,0,0,0,0,1,0,0,0,0,1,-50,0,0,0,1]:[cs,-sn,0,3*Math.sin(stamp/300),sn,cs,0,2*Math.sin(stamp/410),0,0,1,-50+3*Math.sin(stamp/550),0,0,0,1];
 return {faceLandmarks:[p],faceBlendshapes:[{categories:${JSON.stringify(BLENDSHAPES)}.map(categoryName=>({categoryName,score:categoryName==="jawOpen"?.5+.4*Math.sin(stamp/300):categoryName.startsWith("mouthSmile")?smile:label==="Yeux fermés"&&categoryName.startsWith("eyeBlink")?.9:label==="Colère"&&categoryName.startsWith("browDown")?.24:label==="Tristesse"&&categoryName==="browInnerUp"?.1+.13*repeat:label==="Tristesse"&&categoryName.startsWith("mouthFrown")?.1+.05*repeat:.1}))}],facialTransformationMatrixes:[{data:matrix}]};},close(){}})};`;

const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;if(p==="/vendor/face/vision_bundle.mjs"){res.writeHead(200,{"Content-Type":"text/javascript"});res.end(fakeVision);return;}const f=resolve(dir,"."+ (p==="/" ? "/index.html":p));if(!f.startsWith(dir+"/"))throw Error("path");res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const files=new Map();let sequence=0;const offline=new Set(),deniedFaces=new Set();let gate=null;
function holdFace(name,path){let entered,release;const waiting=new Promise(r=>entered=r),unblock=new Promise(r=>release=r);gate={name,method:"GET",path,enter:entered,release:unblock};return {entered:waiting,release};}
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
 if(req.method()==="GET"&&deniedFaces.has(deviceName+" "+path)&&req.headers().accept?.includes("raw"))return send(503,{message:"test unavailable"});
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
 // Calibration uses the real camera session and the deterministic main-thread model fixture.
 await b.page.locator("#captureMode").selectOption("face");
 await b.page.evaluate(()=>{window.__originalWorker=window.Worker;window.Worker=undefined;});
 await click(b,"faceSetup");let unchanged=JSON.stringify(manifest());
 const selectPose=async label=>{const option=await b.page.locator("#faceSetupStep option").evaluateAll((opts,label)=>opts.find(o=>o.textContent.endsWith(" · "+label))?.value,label);assert.ok(option!==undefined,"Pose absent: "+label);await b.page.locator("#faceSetupStep").selectOption(option);};
 async function createProfile(name){
  await b.page.locator("#faceProfileName").fill(name);await click(b,"faceProfileNew");await b.page.locator("#faceSetupCapture:enabled").waitFor({timeout:20000});
  assert.equal(await b.page.locator("#faceSetupStep option").count(),54);
  const total=Number(await b.page.locator("#faceSetupProgress").getAttribute("max"));assert.equal(total,36);assert.ok(await b.page.locator("#faceSetupReference").isVisible()&&await b.page.locator("#faceSetupCanvas").isVisible());
  assert.equal(await b.page.locator("#faceSetupReference").getAttribute("data-valid"),"true");
  if(name==="Acteur 1"){await selectPose("Déplacement vers le haut");assert.ok(Number(await b.page.locator("#faceSetupReference").getAttribute("data-head-y"))<-.8);await selectPose("Sourire exagéré");assert.ok(Number(await b.page.locator("#faceSetupReference").getAttribute("data-smile"))>.9);await selectPose("Visage neutre");}
  for(let n=0;n<total;n++){await click(b,"faceSetupCapture");await b.page.waitForFunction(n=>Number(document.querySelector("#faceSetupProgress").value)===n,n+1,{timeout:10000});}
  await click(b,"faceSetupSave");await b.page.locator("#faceProfileManager").waitFor({state:"visible"});assert.equal(await b.page.locator("#faceProfileName").inputValue(),name);
 }
 await createProfile("Acteur 1");const one=await b.page.locator("#faceProfileSelect").inputValue();await b.page.setViewportSize({width:830,height:412});await createProfile("Acteur 2");const two=await b.page.locator("#faceProfileSelect").inputValue();assert.notEqual(one,two);
 await b.page.locator("#faceProfileSelect").selectOption(one);await b.page.waitForFunction(()=>document.querySelector("#faceProfileName").value==="Acteur 1");
 async function profiles(change=false){return b.page.evaluate(async change=>{
  const db=await new Promise((ok,no)=>{const r=indexedDB.open("sync-animations-v1",1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  const data=await new Promise((ok,no)=>{const r=db.transaction("meta").objectStore("meta").get("face-profiles");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  if(change){const p=data.profiles.find(p=>p.id===data.active);delete p.calibration.sadnessPose;delete p.calibration.sadnessModel;p.calibration.v=3;delete p.samples;delete p.poseIds;await new Promise((ok,no)=>{const t=db.transaction("meta","readwrite");t.objectStore("meta").put(data,"face-profiles");t.oncomplete=ok;t.onerror=()=>no(t.error);});}
  db.close();return data;
 },change);}
 async function capturePose(label){await selectPose(label);await click(b,"faceSetupCapture");await b.page.locator("#faceSetupCapture:enabled").waitFor({timeout:10000});}
 const before=await profiles(),first=before.profiles.find(p=>p.id===one);assert.equal(Object.keys(first.samples).length,36);assert.equal(first.calibration.v,5);assert.equal(Object.keys(before.profiles.find(p=>p.id===two).samples).length,36);
 // Single editor: no prior modes or duplicate gallery list.
 assert.equal(await b.page.locator("#faceProfileManager button").count(),4);await click(b,"faceProfileEdit");await b.page.locator("#faceSetupCapture:enabled").waitFor({timeout:20000});
 assert.equal(await b.page.locator("#faceSetupStep option").count(),54);assert.equal(await b.page.locator("#faceSetupStep option").filter({hasText:/^✓/}).count(),36);
 await b.page.evaluate(()=>window.__sadRepeat=.8);await capturePose("Tristesse");assert.equal(await b.page.locator("#faceSetupPose").textContent(),"Tristesse");await b.page.waitForFunction(()=>Number(document.querySelector("#faceSetupCanvas").dataset.sadness)>.9);assert.equal(await b.page.locator("#faceSetupSave").isEnabled(),true);
 // Mimic anger while sadness is selected: the estimator must not use the UI label.
 await b.page.evaluate(()=>window.__mimePose="Colère");await click(b,"faceSetupTest");await b.page.locator("#faceSetupTestResult").waitFor({state:"visible"});assert.match(await b.page.locator("#faceSetupTestResult").textContent(),/Pose reconnue : Colère/);assert.equal(await b.page.locator("#faceSetupPose").textContent(),"Tristesse");assert.deepEqual(await profiles(),before);
 await b.page.evaluate(()=>delete window.__mimePose);await click(b,"faceSetupSave");await b.page.locator("#faceProfileManager").waitFor({state:"visible"});
 const after=await profiles(),edited=after.profiles.find(p=>p.id===one);assert.equal(after.active,one);assert.equal(Object.keys(edited.samples).length,36);assert.notDeepEqual(edited.samples.sad,first.samples.sad);
 for(const id of Object.keys(first.samples).filter(k=>k!=="sad"))assert.deepEqual(edited.samples[id],first.samples[id]);
 const {sadnessPose:oldModel,emotion:oldEmotion,...oldRest}=first.calibration,{sadnessPose:newModel,emotion:newEmotion,...newRest}=edited.calibration;assert.deepEqual(oldRest,newRest);assert.deepEqual(newEmotion.anger,oldEmotion.anger);assert.deepEqual(after.profiles.find(p=>p.id===two),before.profiles.find(p=>p.id===two));
 console.log("PASS single pose list, selective recapture preserves 35 references/other actor and settings, independent snapshot test recognizes anger while sadness selected");
 // Reopen in portrait and cancel a draft capture; reference count and samples remain.
 await b.page.setViewportSize({width:320,height:700});await click(b,"faceProfileEdit");await b.page.locator("#faceSetupCapture:enabled").waitFor({timeout:20000});assert.equal(await b.page.locator("#faceSetupStep option").filter({hasText:/^✓/}).count(),36);
 assert.ok(await b.page.evaluate(()=>[...document.querySelectorAll("#faceSetupCaptureActions button:not([hidden])")].every(e=>e.scrollWidth<=e.clientWidth+2)));
 await selectPose("Tristesse");await click(b,"faceSetupTest");await b.page.locator("#faceSetupTestResult").waitFor({state:"visible"});assert.match(await b.page.locator("#faceSetupTestResult").textContent(),/Pose reconnue : Tristesse/);assert.equal(await b.page.locator("#faceSetupSave").isEnabled(),false);assert.deepEqual(await profiles(),after);
 await b.page.evaluate(()=>window.__sadRepeat=.6);await capturePose("Tristesse");await click(b,"faceSetupClose",[""]);await b.page.locator("#faceProfileManager").waitFor({state:"visible"});assert.deepEqual(await profiles(),after);assert.ok(await b.page.evaluate(()=>window.__faceStreams.at(-1).getTracks().every(t=>t.readyState==="ended")));
 console.log("PASS test is read-only, reopened pose references and portrait buttons, cancelled draft preserves saved profile");
 // An old V3 profile has only derived values, never pretend it has 36
 // recoverable examples. Two captures are enough; the remaining settings survive.
 await click(b,"faceSetupClose");const oldV3=await profiles(true);await b.page.reload();await settled(b);await b.page.locator("#captureMode").selectOption("face");
 await b.page.setViewportSize({width:830,height:412});await b.page.evaluate(()=>{window.__originalWorker=window.Worker;window.Worker=undefined;window.__sadRepeat=1;});
 await click(b,"faceSetup");assert.match(await b.page.locator("#faceSetupStatus").textContent(),/ancien profil/);await click(b,"faceProfileEdit");await b.page.locator("#faceSetupCapture:enabled").waitFor({timeout:20000});
 await capturePose("Visage neutre");await capturePose("Tristesse");await b.page.waitForFunction(()=>Number(document.querySelector("#faceSetupCanvas").dataset.sadness)>.9);
 assert.equal(await b.page.locator("#faceSetupSave").isEnabled(),true);assert.match(await b.page.locator("#faceSetupStatus").textContent(),/100 %/);
 await click(b,"faceSetupSave");await b.page.locator("#faceProfileManager").waitFor({state:"visible"});const pair=await profiles(),old=oldV3.profiles.find(p=>p.id===one),updated=pair.profiles.find(p=>p.id===one);
 assert.equal(updated.calibration.v,5);assert.equal(Object.keys(updated.samples).length,2);const {sadnessPose,emotion,...portable}=updated.calibration,{emotion:prior,...legacy}=old.calibration;assert.deepEqual({...portable,v:3},legacy);assert.deepEqual(emotion.anger,prior.anger);
 await click(b,"faceProfileEdit");await b.page.locator("#faceSetupCapture:enabled").waitFor({timeout:20000});await b.page.evaluate(()=>window.__overlapSad=true);await capturePose("Peur");
 assert.match(await b.page.locator("#faceSetupStatus").textContent(),/Poses proches : Peur/);assert.equal(await b.page.locator("#faceSetupSave").isEnabled(),true);
 await click(b,"faceSetupTest");await b.page.locator("#faceSetupTestResult").waitFor({state:"visible"});assert.match(await b.page.locator("#faceSetupTestResult").textContent(),/Poses proches : .*Tristesse.*Peur|Poses proches : .*Peur.*Tristesse/);
 await click(b,"faceSetupSave");await b.page.locator("#faceProfileManager").waitFor({state:"visible"});const updatedSad=await profiles(),sadProfile=updatedSad.profiles.find(p=>p.id===one).calibration;
 assert.equal(sadProfile.v,5);assert.deepEqual(sadProfile.emotion.anger,old.calibration.emotion.anger);assert.deepEqual(updatedSad.profiles.find(p=>p.id===two),oldV3.profiles.find(p=>p.id===two));assert.equal(Object.keys(updatedSad.profiles.find(p=>p.id===one).samples).length,3);
 console.log("PASS old profile needs only two recaptures, overlap with fear warns without blocking, preserved anger and other actor");
 await click(b,"faceSetupClose");assert.equal(await b.page.locator("#faceSetup").textContent(),"Visage : Acteur 1");
 assert.equal(JSON.stringify(manifest()),unchanged);assert.ok(await b.page.evaluate(()=>window.__faceStreams.every(s=>s.getTracks().every(t=>t.readyState==="ended"))));
 await b.page.evaluate(()=>{window.Worker=window.__originalWorker;});await b.page.reload();await settled(b);await b.page.locator("#captureMode").selectOption("face");assert.equal(await b.page.locator("#faceSetup").textContent(),"Visage : Acteur 1");
 console.log("PASS two named calibration profiles, 36 poses each, landscape and portrait, persistent choice, camera closed and nothing published");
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
 const keymap=await decodeFaceBlob(new Blob([Buffer.from(files.get(fp).content,"base64")]));assert.ok(keymap.meta.frameCount>5);assert.ok(keymap.at(.5)?.coeffs);assert.equal(keymap.meta.calibration.v,5);assert.ok(!("samples" in keymap.meta.calibration));assert.equal(keymap.meta.headOrigin.length,6);assert.ok(keymap.at(.18)?.coeffs,"Warmup must not leave a starting hole");assert.equal(fc.sourceDuration,keymap.meta.duration);
 assert.ok([...files.keys()].filter(k=>k.includes("/face/")).every(k=>k.endsWith(".face")));assert.equal(await b.page.locator("#facePreview").isVisible(),false);
 async function assertRig(c,raw){
  assert.match(c.rigPath,/^rig\/.+\.json(?:\.gz)?$/);
  const f=files.get("Sync-Data/projects/"+id+"/"+c.rigPath);assert.ok(f,"Manifest must reference an uploaded animation");
  const rig=await decodeAnimationBlob(new Blob([Buffer.from(f.content,"base64")]));assert.equal(rig.duration,raw.meta.duration);assert.equal(rig.calibrated,!!raw.meta.calibration);assert.equal(rig.frames.length,raw.meta.frameCount);assert.equal(rig.version,2);assert.equal(rig.headReference,"take");assert.equal(rig.smileCalibrated,true);assert.deepEqual(rig.expressionCalibrated,{anger:true,sadness:true});
  let i=0;for(const {timeMs,frame} of raw.frames()){assert.deepEqual(rig.frames[i++],frame?[timeMs,1,...animationValues(frame,raw.meta.calibration)]:[timeMs,0]);}
  return rig;
 }
 const firstRig=await assertRig(fc,keymap);assert.ok(firstRig.calibrated);const headX=firstRig.channels.indexOf("head.x")+2;assert.ok(new Set(firstRig.frames.filter(r=>r[1]).map(r=>r[headX])).size>5);console.log("PASS calibrated animation uploaded with exact source times and portable channels");
 // Legacy capture: remove only the optional derived reference in the mocked remote.
 // Generating it again must preserve the whole original raw source and timeline.
 async function testLegacy(){
  const entry=[...files.entries()].find(([k])=>k.endsWith("/project.json")),legacy=manifest();delete legacy.clips.find(c=>c.id===fc.id).rigPath;
  // The status can still say Synchronisé before a manual pull receives its
  // first response. Wait for the specific persisted revision, not the old
  // status; integration rebuilds clip buttons and can detach a locator.
  async function pullRevision(sha){
   await click(b,"sync");
   await b.page.waitForFunction(async ({id,sha})=>{
    const db=await new Promise((ok,no)=>{const r=indexedDB.open("sync-animations-v1",1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
    try{const state=await new Promise((ok,no)=>{const r=db.transaction("meta").objectStore("meta").get("state");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});return state?.records[id]?.sha===sha&&!state.records[id].dirty;}finally{db.close();}
   },{id,sha},{polling:100,timeout:20000});await settled(b);
  }
  files.set(entry[0],{sha:String(++sequence),content:Buffer.from(JSON.stringify(legacy)).toString("base64")});await pullRevision(files.get(entry[0]).sha);
  const clip=b.page.locator('[data-clip-id="'+fc.id+'"]');const rawHash=files.get(fp).content;
  await clip.click({button:"right"});await b.page.getByRole("button",{name:"Générer données d’animation"}).click();await synced(b,()=>manifest().clips.find(c=>c.id===fc.id).rigPath!==undefined);
  const generated=manifest().clips.find(c=>c.id===fc.id);assert.notEqual(generated.rigPath,fc.rigPath);assert.equal(files.get(fp).content,rawHash);assert.equal(generated.start,fc.start);assert.deepEqual(await assertRig(generated,keymap),firstRig);
  // Emulate a stored V0.24 rig and explicitly regenerate a V2 sidecar.
  const legacyRig={format:"SYNCRIG1",version:1,duration:firstRig.duration,scale:1000,calibrated:true,channels:RIG_CHANNELS_V1,frames:firstRig.frames.map(r=>r.slice(0,r[1]?2+RIG_CHANNELS_V1.length:2))};
  const oldPath="rig/11111111-1111-4111-8111-111111111111.json",oldSource="Sync-Data/projects/"+id+"/"+oldPath,oldContent=Buffer.from(JSON.stringify(legacyRig)).toString("base64");
  files.set(oldSource,{sha:String(++sequence),content:oldContent});const older=manifest();older.clips.find(c=>c.id===fc.id).rigPath=oldPath;files.set(entry[0],{sha:String(++sequence),content:Buffer.from(JSON.stringify(older)).toString("base64")});await pullRevision(files.get(entry[0]).sha);
  await clip.click({button:"right"});const dl=b.page.waitForEvent("download");await b.page.getByRole("button",{name:"Exporter animation JSON"}).click();assert.equal((await decodeAnimationBlob(new Blob([await readFile(await (await dl).path())]))).version,1);
  await clip.click({button:"right"});await b.page.getByRole("button",{name:"Régénérer données d’animation"}).click();await synced(b,()=>manifest().clips.find(c=>c.id===fc.id).rigPath!==oldPath);
  const updated=manifest().clips.find(c=>c.id===fc.id);assert.deepEqual(await assertRig(updated,keymap),firstRig);assert.equal(files.get(oldSource).content,oldContent);assert.equal(files.get(fp).content,rawHash);
  console.log("PASS legacy clip generation, old V1 JSON export and V2 regeneration preserve original sources and timeline");
 }
 if(process.env.FACE_LEGACY_ONLY==="1"){await testLegacy();assert.deepEqual(failures,[]);await a.ctx.close();await b.ctx.close();}else{

 console.log("PASS landscape face-only recording, floating preview toggles independently, camera closes, GitHub receives only keymaps");

 await click(a,"sync");await a.page.waitForFunction(id=>!!document.querySelector('[data-clip-id="'+id+'"]'),fc.id);await settled(a);
 await a.page.locator("#tracks").selectOption(fc.trackId);await a.page.locator("#position").fill(String(fc.start+.15));await a.page.locator("#position").press("Tab");const delayed=holdFace("Alice",fc.facePath);await click(a,"facePreviewToggle");await delayed.entered;const initial=await cursorSnapshot(a.page),aFaceCount=await a.page.evaluate(()=>window.__faceRequests.length);
 await click(a,"play");await a.page.waitForFunction(()=>document.querySelector("#play").getAttribute("aria-busy")==="true");await a.page.waitForTimeout(500);assert.deepEqual(await cursorSnapshot(a.page),initial);assert.equal(await a.page.locator("#stop").isEnabled(),false);assert.equal(await a.page.locator("#faceCanvas").getAttribute("data-valid"),"false");delayed.release();await a.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true"&&!document.querySelector("#stop").disabled);
 const jaw0=Number(await a.page.locator("#faceCanvas").getAttribute("data-jaw"));await a.page.waitForFunction(j=>document.querySelector("#faceCanvas").dataset.valid==="true"&&Math.abs(Number(document.querySelector("#faceCanvas").dataset.jaw)-j)>.02,jaw0);
 console.log("PASS cold facial source delays Play clock until download and decoding complete");
 await click(a,"facePreviewClose");assert.equal(await a.page.locator("#stop").isEnabled(),true);await click(a,"facePreviewToggle");await a.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");
 await click(a,"stop");assert.equal(await a.page.evaluate(()=>window.__faceRequests.length),aFaceCount);assert.equal(await a.page.locator("video").count(),0);
 await click(a,"facePreviewClose");console.log("PASS synchronized facial clip previews, plays and seeks on another device without camera");

 await b.page.setViewportSize({width:412,height:830});const scopeBefore={project:await b.page.locator("#projects").inputValue(),scene:await b.page.locator("#scenes").inputValue(),time:await b.page.locator("#position").inputValue()};const normalHeight=await b.page.locator("#timeline").evaluate(n=>n.clientHeight);await click(b,"foldTop");assert.equal(await b.page.locator("#projects").isVisible(),false);assert.equal(await b.page.locator("#scenes").isVisible(),false);assert.ok(await b.page.locator("#timeline").evaluate(n=>n.clientHeight)>normalHeight+70);await click(b,"facePreviewToggle");
 for(const width of [320,360,412]){await b.page.setViewportSize({width,height:830});await previewInsideTimeline(b.page);const dimensions=await b.page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,buttons:["foldTop","position","zoom","addTrack","facePreviewToggle"].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.left,r.right,r.width];})}));assert.ok(dimensions.scroll<=width+1&&dimensions.buttons.every(([l,r,w])=>l>=-1&&r<=width+1&&w>20),JSON.stringify(dimensions));assert.deepEqual({project:await b.page.locator("#projects").inputValue(),scene:await b.page.locator("#scenes").inputValue(),time:await b.page.locator("#position").inputValue()},scopeBefore);}
 await b.page.setViewportSize({width:830,height:412});assert.equal(await b.page.locator("#scenes").isVisible(),false);await previewInsideTimeline(b.page);await b.page.setViewportSize({width:412,height:830});await click(b,"facePreviewClose");await b.page.reload();await settled(b);assert.equal(await b.page.locator("#foldTop").getAttribute("aria-expanded"),"false");assert.equal(await b.page.locator("#projects").inputValue(),scopeBefore.project);assert.equal(await b.page.locator("#scenes").inputValue(),scopeBefore.scene);await click(b,"foldTop");assert.ok(await b.page.locator("#scenes").isVisible());console.log("PASS compact portrait 320/360/412, folded orientation, persisted project/scene and floating preview");
 await b.page.locator("#captureMode").selectOption("both");await b.page.locator("#tracks").selectOption(manifest().tracks.find(t=>(!t.sceneId||t.sceneId===id)&&t.type==="dialogue").id);
 await b.page.locator("#position").fill("28");await b.page.locator("#position").press("Tab");
 const previous=new Set(manifest().clips.map(c=>c.id)),micRequests=await b.page.evaluate(()=>window.__micRequests.length);
 await click(b,"record");await b.page.locator("#record.recording").waitFor({timeout:40000});assert.equal(await b.page.locator("[data-live]").count(),2);const voiceLive=await b.page.locator('.lane[data-track-id="'+audioTrack+'"] [data-live]').boundingBox(),bothTimeline=await b.page.locator("#timeline").boundingBox();assert.ok(voiceLive.y>=bothTimeline.y&&voiceLive.y+voiceLive.height<=bothTimeline.y+bothTimeline.height+1);assert.equal(await b.page.locator("#facePreview").isVisible(),false);
 await click(b,"facePreviewToggle");await b.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");await previewInsideTimeline(b.page);if(process.env.FACE_SCREENSHOTS)await b.page.screenshot({path:process.env.FACE_SCREENSHOTS+"/face-portrait.png"});await click(b,"facePreviewClose");await b.page.waitForTimeout(1200);await click(b,"record");
 await synced(b,()=>manifest().clips.filter(c=>!previous.has(c.id)).length===2);
 const pairAV=manifest().clips.filter(c=>!previous.has(c.id)),facial=pairAV.find(c=>c.facePath),voice=pairAV.find(c=>c.audioPath);assert.ok(facial&&voice);assert.equal(facial.start,voice.start);assert.equal(voice.start,28);assert.ok((await decodeFaceBlob(new Blob([Buffer.from(files.get("Sync-Data/projects/"+id+"/"+facial.facePath).content,"base64")]))).at(.18));assert.ok(Math.abs(facial.duration-voice.duration)<.45,{facial,voice});
 assert.equal(await b.page.evaluate(()=>window.__micRequests.length),micRequests+1);assert.ok(await b.page.evaluate(()=>window.__faceStreams.at(-1).getTracks().every(t=>t.readyState==="ended")));
 console.log("PASS simultaneous audio and facial capture share a timeline start and preserve independent media");
 // A broken remote facial file must not start audio if the preview is visible. Hiding it allows ordinary audio playback.
 await click(a,"sync");await a.page.waitForFunction(id=>!!document.querySelector('[data-clip-id="'+id+'"]'),facial.id);await settled(a);await a.page.locator("#tracks").selectOption(facial.trackId);await a.page.locator("#position").fill("28.2");await a.page.locator("#position").press("Tab");
 const facePath="Sync-Data/projects/"+id+"/"+facial.facePath;deniedFaces.add("Alice "+facePath);await click(a,"facePreviewToggle");await click(a,"play");const audioBefore=await a.page.evaluate(()=>window.__audioStarts);await a.page.waitForFunction(()=>document.querySelector("#message").textContent.includes("Visage indisponible"));assert.equal(await a.page.locator("#position").inputValue(),"28.20");assert.equal(await a.page.evaluate(()=>window.__audioStarts),audioBefore);assert.ok(await a.page.locator("#play").isEnabled());
 await click(a,"facePreviewClose");await click(a,"play");await a.page.waitForFunction(n=>window.__audioStarts>n,audioBefore);await click(a,"stop");await a.page.locator("#position").fill("28.2");await a.page.locator("#position").press("Tab");deniedFaces.delete("Alice "+facePath);
 const retry=holdFace("Alice",facial.facePath);await click(a,"facePreviewToggle");const retryAudio=await a.page.evaluate(()=>window.__audioStarts);await click(a,"play");await retry.entered;await a.page.waitForTimeout(400);assert.equal(await a.page.evaluate(()=>window.__audioStarts),retryAudio);assert.equal(await a.page.locator("#position").inputValue(),"28.20");retry.release();await a.page.waitForFunction(n=>window.__audioStarts>n&&document.querySelector("#faceCanvas").dataset.valid==="true",retryAudio);await click(a,"stop");await click(a,"facePreviewClose");console.log("PASS failed facial preparation blocks audio/cursor, hidden preview permits audio and retry starts both together");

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
 assert.equal(faces.length,4);assert.equal(faces[0].start,100);assert.equal(longVoice.start,100);let sum=0,longOrigin=null;
 for(const c of faces){assert.ok(Math.abs(c.start-(100+sum))<.001);sum+=c.duration;const bytes=Buffer.from(files.get("Sync-Data/projects/"+id+"/"+c.facePath).content,"base64");assert.equal(bytes.subarray(0,8).toString(),"SYNCFZ01");assert.ok(bytes.length<8*1024*1024);const d=await decodeFaceBlob(new Blob([bytes]));assert.equal(d.meta.duration,c.duration);if(!longOrigin)longOrigin=d.meta.headOrigin;assert.deepEqual(d.meta.headOrigin,longOrigin);await assertRig(c,d);}
 assert.ok(sum>=95&&Math.abs(sum-longVoice.duration)<.45,JSON.stringify({sum,audio:longVoice.duration}));assert.deepEqual(await b.page.evaluate(()=>[window.__faceRequests.length,window.__micRequests.length]),requestsBefore.map(x=>x+1));assert.ok(await b.page.evaluate(()=>window.__recordStreams.every(s=>s.getVideoTracks().length===0)&&window.__faceStreams.at(-1).getTracks().every(t=>t.readyState==="ended")));assert.ok([...files.keys()].filter(k=>k.includes("/face/")).every(k=>k.endsWith(".face")));
 console.log("PASS 95-second uninterrupted audio+face capture, three durable local checkpoints, common head origin, compressed contiguous clips and one camera/microphone acquisition");
 // The second device reads compressed sources and prefetches the next segment during playback.
 await click(a,"sync");await a.page.waitForFunction(id=>!!document.querySelector('[data-clip-id="'+id+'"]'),faces[3].id);await settled(a);
 await a.page.locator("#tracks").selectOption(faces[0].trackId);await a.page.locator("#position").fill("129");await a.page.locator("#position").press("Tab");await click(a,"facePreviewToggle");await a.page.waitForFunction(()=>document.querySelector("#faceCanvas").dataset.valid==="true");
 const cameraBefore=await a.page.evaluate(()=>window.__faceRequests.length);
 await click(a,"play");await a.page.waitForFunction(()=>Number(document.querySelector("#position").value)>130.2&&document.querySelector("#faceCanvas").dataset.valid==="true"&&Number(document.querySelector("#faceCanvas").dataset.time)<2000,null,{timeout:20000});await click(a,"stop");assert.equal(await a.page.evaluate(()=>window.__faceRequests.length),cameraBefore);await click(a,"facePreviewClose");
 const longClip=a.page.locator('[data-clip-id="'+faces[1].id+'"]');await longClip.scrollIntoViewIfNeeded();const cursor=await cursorSnapshot(a.page);await longClip.click({button:"right"});await assertClipMenu(a.page);assert.deepEqual(await cursorSnapshot(a.page),cursor);const downloaded=a.page.waitForEvent("download");await a.page.locator("#contextMenu").getByText("Exporter les keymaps").click();const dl=await downloaded;const exported=await readFile(await dl.path());assert.equal(exported.subarray(0,8).toString(),"SYNCFAC1");const stored=new Blob([Buffer.from(files.get("Sync-Data/projects/"+id+"/"+faces[1].facePath).content,"base64")]);assert.deepEqual(exported,Buffer.from(await (await unpackFaceBlob(stored)).arrayBuffer()));
 await longClip.click({button:"right"});const animatedDownload=a.page.waitForEvent("download");await a.page.locator("#contextMenu").getByText("Exporter animation JSON").click();const animFile=await animatedDownload;const exportedRig=await decodeAnimationBlob(new Blob([await readFile(await animFile.path())]));assert.deepEqual(exportedRig,await decodeAnimationBlob(new Blob([Buffer.from(files.get("Sync-Data/projects/"+id+"/"+faces[1].rigPath).content,"base64")])));
 console.log("PASS cross-segment remote playback/seek and lossless raw/animation export without camera or cursor jump");
 await a.page.locator("#position").fill("159");await a.page.locator("#position").press("Tab");const seekGate=holdFace("Alice",faces[2].facePath);await click(a,"facePreviewToggle");await click(a,"play");await seekGate.entered;const rulerTarget=await a.page.evaluate(()=>{const lane=document.querySelector(".ruler .lane").getBoundingClientRect(),zoom=Number(document.querySelector("#zoom").value);return {x:lane.left+160.45*zoom,y:lane.top+15};});assert.ok(rulerTarget.x>110&&rulerTarget.x<412,JSON.stringify(rulerTarget));await a.page.mouse.click(rulerTarget.x,rulerTarget.y);await a.page.waitForFunction(()=>Number(document.querySelector("#position").value)>160.2);const seekTime=await a.page.locator("#position").inputValue(),seekAudio=await a.page.evaluate(()=>window.__audioStarts);await a.page.waitForTimeout(400);assert.equal(await a.page.locator("#position").inputValue(),seekTime);assert.equal(await a.page.evaluate(()=>window.__audioStarts),seekAudio);seekGate.release();await a.page.waitForFunction(({t,n})=>Number(document.querySelector("#position").value)>Number(t)+.1&&window.__audioStarts>n&&document.querySelector("#faceCanvas").dataset.valid==="true",{t:seekTime,n:seekAudio});await click(a,"stop");await click(a,"facePreviewClose");console.log("PASS seek waits for uncached facial source before resuming the audio and clock");
 // Interrupted camera should save the valid tail and release hardware, not erase an earlier recording.
 await b.page.locator("#captureMode").selectOption("face");await b.page.locator("#position").fill("210");await b.page.locator("#position").press("Tab");const beforeEnded=manifest().clips.length;
 await click(b,"record");await b.page.locator("#record.recording").waitFor();await b.page.waitForTimeout(1000);await b.page.evaluate(()=>{const t=window.__faceStreams.at(-1).getVideoTracks()[0];t.stop();t.dispatchEvent(new Event("ended"));});await synced(b,()=>manifest().clips.length===beforeEnded+1);assert.ok((await b.page.locator("#message").textContent()).includes("Caméra interrompue"));
 console.log("PASS camera interruption preserves the valid facial tail and prior sources");
 // A failed local write may not publish a dangling manifest; the recovery file remains downloadable.
 await b.page.evaluate(()=>{const original=IDBObjectStore.prototype.put;let once=true;IDBObjectStore.prototype.put=function(value,key){if(once&&typeof key==="string"&&key.includes("/rig/")&&this.name==="audio"){once=false;throw new DOMException("Stockage de test saturé","QuotaExceededError");}return original.call(this,value,key);};});
 const beforeQuota=JSON.stringify(manifest());await b.page.locator("#position").fill("220");await b.page.locator("#position").press("Tab");await click(b,"record");await b.page.locator("#record.recording").waitFor();await b.page.waitForTimeout(1000);await click(b,"record");await b.page.waitForFunction(()=>document.querySelector("#message").textContent.includes("récupérable localement"));assert.equal(JSON.stringify(manifest()),beforeQuota);assert.ok(await b.page.locator("#recoverFace").isVisible());const recoverEvent=b.page.waitForEvent("download");await click(b,"recoverFace");const recovery=await recoverEvent;const recoveryBytes=await readFile(await recovery.path());assert.ok((await decodeFaceBlob(new Blob([recoveryBytes]))).meta.frameCount>5);assert.ok(await b.page.locator("#record").isEnabled());
 console.log("PASS local storage failure preserves prior manifest and makes failed facial block recoverable");
 const takeBefore=manifest().clips.filter(c=>c.faceTakeId===faces[0].faceTakeId);assert.equal(takeBefore.length,4);const shiftClip=b.page.locator('[data-clip-id="'+faces[0].id+'"]');await shiftClip.scrollIntoViewIfNeeded();await shiftClip.click({button:"right"});await b.page.getByRole("button",{name:"Recaler la synchro (ms)"}).click();await b.page.locator("#field-ms").fill("-120");await b.page.locator("#editorSubmit").click();await synced(b,()=>manifest().clips.find(c=>c.id===faces[0].id).start===faces[0].start-.12);assert.ok(takeBefore.every(c=>Math.abs(manifest().clips.find(x=>x.id===c.id).start-(c.start-.12))<1e-8));assert.equal(manifest().clips.find(c=>c.id===longVoice.id).start,longVoice.start);
 console.log("PASS manual 120 ms advance applied to all four facial blocks without moving audio");
 await testLegacy();assert.deepEqual(failures,[]);await a.ctx.close();await b.ctx.close();console.log("All facial browser tests passed");
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
