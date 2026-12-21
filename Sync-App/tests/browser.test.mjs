import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
const dir=resolve("Sync-App"),types={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(dir,"."+ (p==="/" ? "/index.html":p));if(!f.startsWith(dir+"/"))throw Error("path");res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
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
 const ctx=await browser.newContext({permissions:["microphone"],serviceWorkers:"block",viewport:{width:412,height:830},isMobile:true,hasTouch:true});
 await ctx.addInitScript(()=>{window.__micRequests=[];window.__micActual=[];window.__micStreams=[];window.__recordStreams=[];const Recorder=window.MediaRecorder;window.MediaRecorder=class extends Recorder{constructor(stream,options){super(stream,options);window.__recordStreams.push(stream);}};const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async constraints=>{window.__micRequests.push(structuredClone(constraints));const stream=await gum(constraints);window.__micActual.push(stream.getAudioTracks()[0].getSettings());window.__micStreams.push(stream);return stream;};window.__audioStarts=0;window.__startArgs=[];const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.__audioStarts++;window.__startArgs.push(args);return start.apply(this,args);};});await ctx.route("https://api.github.com/**",r=>mock(r,name));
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
 await click(a,"create");await a.page.locator("#field-name").fill("Test partagé");await a.page.locator("#editorSubmit").click();await a.page.waitForFunction(()=>document.querySelector("#projects").selectedOptions[0]?.textContent.startsWith("Test partagé"));await synced(a,()=>[...files.keys()].some(k=>k.endsWith("/project.json")));assert.equal(manifest().name,"Test partagé");assert.deepEqual(manifest().tracks.filter(t=>t.type==="dialogue").map(t=>t.name),["Dialogue 1","Dialogue 2"]);assert.equal(manifest().tracks.length,5);console.log("PASS new project has two dialogue tracks");
 await click(b,"sync");await b.page.waitForFunction(()=>[...document.querySelector("#projects").options].some(o=>o.textContent==="Test partagé"));
 const id=manifest().id;await b.page.locator("#projects").selectOption(id);
 const textTrack=manifest().tracks.find(t=>t.type==="text_note").id;
 await a.page.locator("#tracks").selectOption(textTrack);await b.page.locator("#tracks").selectOption(textTrack);
 offline.add('Alice');offline.add('Bob');
 for(const [d,txt,dur] of [[a,"Idée Alice","3"],[b,"Idée Bob","4"]]){await click(d,"note");await d.page.locator("#field-text").fill(txt);await d.page.locator("#field-duration").fill(dur);await d.page.locator("#editorSubmit").click();}
 await a.page.locator(".clip").filter({hasText:"Idée Alice"}).waitFor();await b.page.locator(".clip").filter({hasText:"Idée Bob"}).waitFor();
 offline.delete('Alice');await synced(a,()=>manifest().clips.some(c=>c.text==='Idée Alice'));offline.delete('Bob');await synced(b,()=>manifest().clips.length===2);await click(a,"sync");await a.page.locator(".clip").filter({hasText:"Idée Bob"}).waitFor();
 console.log("PASS concurrent independent notes on two devices");
 await click(b,"rewind");const audioBefore=await b.page.evaluate(()=>window.__audioStarts);await click(b,"play");await b.page.waitForFunction(()=>Number(document.querySelector("#position").value)>.3);
 assert.ok(await b.page.locator("#zoom").isEnabled());await b.page.locator("#zoom").fill("60");assert.equal(await b.page.locator("#zoom").inputValue(),"60");assert.ok(await b.page.locator("#stop").isEnabled());await b.page.locator("#zoom").fill("45");await click(b,"navCursor");console.log("PASS zoom during text-only playback without changing transport");
 await b.page.locator(".ruler .lane").click({position:{x:90,y:15}});await b.page.waitForFunction(()=>Number(document.querySelector("#position").value)>2&& !document.querySelector("#stop").disabled);await b.page.locator(".ruler .lane").click({position:{x:22,y:15}});await b.page.waitForFunction(()=>Number(document.querySelector("#position").value)>.5&&Number(document.querySelector("#position").value)<1.5);await b.page.waitForFunction(()=>document.querySelector("#stop").disabled&&Number(document.querySelector("#position").value)===4);assert.equal(await b.page.evaluate(()=>window.__audioStarts),audioBefore);await click(b,"rewind");console.log("PASS text-only timeline playback, forward/backward seek and natural stop");
 offline.add('Alice');offline.add('Bob');
 for(const [d,txt] of [[a,"Alice modifie"],[b,"Bob modifie"]]){await d.page.locator(".clip").filter({hasText:"Idée Alice"}).click();await d.page.locator("#field-text").fill(txt);await d.page.locator("#editorSubmit").click();await d.page.locator(".clip").filter({hasText:txt}).waitFor();}
 offline.delete("Alice");await synced(a,()=>manifest().clips.some(c=>c.text==="Alice modifie"));offline.delete("Bob");await click(b,"sync");await b.page.locator("#resolve").waitFor({state:"visible"});const conflictGate=hold("GET","/git/ref/heads/main");await click(b,"sync");await conflictGate.entered;assert.ok(await b.page.locator("#resolve").isEnabled());await click(b,"resolve");await b.page.locator("#takeLocal").click();conflictGate.release();await b.page.locator("#resolve").waitFor({state:"hidden"});await synced(b,()=>manifest().clips.some(c=>c.text==="Bob modifie"));assert.ok(manifest().clips.some(c=>c.text==="Bob modifie"));assert.ok(manifest().clips.some(c=>c.text==="Idée Bob"));
 console.log("PASS conflict detection and local version resolution during active polling");
 await b.page.reload();await b.page.locator(".clip").filter({hasText:"Bob modifie"}).waitFor();await settled(b);
 console.log("PASS persistence across reload");
 // Layout is orientation-specific; touch scroll must move the timeline, not the page or cursor.
 const page=b.page,cdp=await b.ctx.newCDPSession(page);
 const geometry=()=>page.evaluate(()=>{const main=document.querySelector("#timeline"),head=main.querySelector(".trackhead"),footer=document.querySelector("footer"),m=main.getBoundingClientRect(),f=footer.getBoundingClientRect();return {width:innerWidth,height:innerHeight,pageW:document.documentElement.scrollWidth,pageH:document.documentElement.scrollHeight,m:{x:m.x,y:m.y,w:m.width,h:m.height,b:m.bottom},f:{x:f.x,y:f.y,r:f.right,b:f.bottom},headX:head.getBoundingClientRect().x,headW:head.offsetWidth,left:main.scrollLeft,max:main.scrollWidth-main.clientWidth,position:Number(document.querySelector("#position").value),project:document.querySelector("#projects").value};});
 async function swipe(){const g=await geometry(),x=Math.round(g.m.x+g.m.w-25),y=Math.round(g.m.y+Math.min(g.m.h-15,110));await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});for(let i=1;i<=8;i++){await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-i*15,y}]});await page.waitForTimeout(20);}await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await page.waitForTimeout(350);}
 async function verifyLayout(landscape){await page.waitForTimeout(200);const g=await geometry();assert.ok(g.pageW<=g.width+1&&g.pageH<=g.height+1,JSON.stringify(g));assert.ok(g.m.h>=110&&g.m.w>g.headW+70,JSON.stringify(g));assert.ok(g.f.r<=g.width+1&&g.f.b<=g.height+1);assert.ok(landscape?g.f.x>=g.m.x+g.m.w-1:g.f.y>=g.m.b-1);assert.ok(g.max>100);await page.locator("#navBack").click({force:true}).catch(()=>{});await page.evaluate(()=>document.querySelector("#timeline").scrollLeft=0);await page.waitForTimeout(80);const before=await geometry();await swipe();const after=await geometry();assert.ok(after.left>40,"Touch swipe must scroll: "+JSON.stringify(after));assert.ok(Math.abs(after.headX-before.headX)<2,"Track names should stay fixed");assert.equal(after.position,before.position,"Swipe must not seek");await page.locator("#navNext").click();assert.ok((await geometry()).left>after.left);await page.locator("#navCursor").click();assert.ok((await geometry()).left<10);}
 await verifyLayout(false);console.log("PASS portrait layout, native horizontal swipe and pinned track labels");
 await page.setViewportSize({width:830,height:412});await verifyLayout(true);assert.equal((await geometry()).project,id);console.log("PASS landscape layout and horizontal navigation without losing project");
 const openGeo=await geometry(),sceneBefore=await b.page.locator("#scenes").inputValue();await click(b,"foldTop");await b.page.waitForTimeout(100);const foldedGeo=await geometry();
 assert.ok(foldedGeo.m.h>openGeo.m.h+45,JSON.stringify({openGeo,foldedGeo}));assert.equal(await b.page.locator("#projects").isVisible(),false);assert.equal(await b.page.locator("#scenes").isVisible(),false);assert.equal(foldedGeo.project,id);assert.equal(await b.page.locator("#scenes").inputValue(),sceneBefore);assert.equal(foldedGeo.position,openGeo.position);
 await b.page.reload();await settled(b);assert.equal(await b.page.locator("#foldTop").getAttribute("aria-expanded"),"false");await click(b,"foldTop");assert.equal(await b.page.locator("#scenes").isVisible(),true);console.log("PASS compact landscape recovers timeline height and preserves selections across reload");

 await page.locator("#position").fill("5");await page.locator("#position").press("Tab");await page.setViewportSize({width:412,height:830});await page.waitForTimeout(200);assert.equal((await geometry()).position,5);assert.equal((await geometry()).project,id);await click(b,"rewind");console.log("PASS orientation switch preserves cursor and project");
 const ruler=await b.page.locator(".ruler .lane").boundingBox(),geo=await geometry(),sx=Math.round(geo.headX+geo.headW+18),sy=Math.round(ruler.y+ruler.height/2);
 await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:sx,y:sy}]});
 await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:sx+90,y:sy}]});await b.page.waitForTimeout(80);
 const scrubbed=await geometry();assert.ok(scrubbed.position>1.5&&scrubbed.left<2,JSON.stringify(scrubbed));
 await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await b.page.waitForTimeout(400);await click(b,"rewind");console.log("PASS touch ruler drag scrubs without scrolling");

 // Select presets and individual processing switches without opening a microphone.
 await click(b,"micSettings");await b.page.locator("#micDialog").waitFor();await click(b,"micRaw");
 for(const key of ["noiseSuppression","echoCancellation","autoGainControl"])assert.equal(await b.page.locator("#"+key).isChecked(),false);
 await click(b,"micProcessed");for(const key of ["noiseSuppression","echoCancellation","autoGainControl"])assert.equal(await b.page.locator("#"+key).isChecked(),true);
 await click(b,"micRaw");assert.equal(await b.page.locator("#inputGainDb").inputValue(),"0");assert.equal(await b.page.locator("#antiClip").isChecked(),false);await b.page.locator("#autoGainControl").check();await b.page.locator("#inputGainDb").fill("12");await b.page.locator("#antiClip").check();assert.equal(await b.page.locator("#micProfileName").textContent(),"Personnalisé");await b.page.locator("#micForm button[type=submit]").click();
 assert.equal(await b.page.locator("#micSettings").textContent(),"Micro : Personnalisé");assert.equal(await b.page.evaluate(()=>window.__micRequests.length),0);
 await b.page.reload();await settled(b);assert.equal(await b.page.locator("#micSettings").textContent(),"Micro : Personnalisé");await click(b,"micSettings");assert.ok(await b.page.locator("#autoGainControl").isChecked());assert.equal(await b.page.locator("#inputGainDb").inputValue(),"12");assert.equal(await b.page.locator("#inputGainValue").textContent(),"+12 dB");assert.ok(await b.page.locator("#antiClip").isChecked());await click(b,"micRaw");await click(b,"micCancel");assert.equal(await b.page.locator("#micSettings").textContent(),"Micro : Personnalisé");
 await click(b,"micSettings");await click(b,"micRaw");await b.page.locator("#micForm button[type=submit]").click();console.log("PASS microphone preset switches, custom persistence and cancellation");
 const dialogue=manifest().tracks.find(t=>t.type==="dialogue").id;await b.page.locator("#tracks").selectOption(dialogue);await click(b,"record");await b.page.locator("#record.preparing").waitFor();assert.equal(await b.page.locator("[data-live]").count(),0);assert.equal(Number(await b.page.locator("#position").inputValue()),0);await b.page.locator("#record.recording").waitFor();await b.page.locator("[data-live]").waitFor();await b.page.waitForFunction(()=>Number(document.querySelector("#position").value)>.4);const w=await b.page.locator("[data-live]").evaluate(e=>e.offsetWidth);await b.page.waitForTimeout(900);assert.ok(await b.page.locator("[data-live]").evaluate(e=>e.offsetWidth)>w);await click(b,"record");await b.page.waitForFunction(()=>document.querySelector("#message").textContent.includes("Enregistrement sauvegardé")||document.querySelector(".clip[title*='Audio']"));
 await settled(b);assert.equal(Number(await b.page.locator("#position").inputValue()),0);assert.equal(manifest().clips.filter(c=>c.audioPath).length,1);const c=manifest().clips.find(c=>c.audioPath);assert.ok(files.has("Sync-Data/projects/"+id+"/"+c.audioPath));assert.ok(c.offset>=1.15&&Math.abs(c.sourceDuration-c.duration-c.offset)<.02);console.log("PASS microphone pre-roll stored but excluded from timeline");
 assert.ok(await b.page.evaluate(()=>window.__recordStreams.at(-1)===window.__micStreams.at(-1)&&window.__micStreams.at(-1).getTracks().every(t=>t.readyState==="ended")));console.log("PASS raw microphone bypass and track cleanup");
 async function longPressClip(clipId){
  const before=await cursorSnapshot(b.page),mode=await b.page.locator("#editMode").getAttribute("aria-pressed");
  const node=b.page.locator('[data-clip-id="'+clipId+'"]');await node.scrollIntoViewIfNeeded();const box=await node.boundingBox();
  const x=Math.round(box.x+Math.min(box.width/2,30)),y=Math.round(box.y+box.height/2);
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});await b.page.waitForTimeout(1600);await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await assertClipMenu(b.page);assert.equal(await b.page.locator("#editor").isVisible(),false);
  assert.deepEqual(await cursorSnapshot(b.page),before);assert.equal(await b.page.locator("#editMode").getAttribute("aria-pressed"),mode);
 }
 await longPressClip(c.id);await b.page.locator("#contextMenu").getByRole("button",{name:"Édition",exact:true}).click();await b.page.locator("#editor").waitFor();assert.equal(await b.page.locator("#editorTitle").textContent(),"Modifier le clip audio");await click(b,"editorCancel");assert.equal(await b.page.locator("#editMode").getAttribute("aria-pressed"),"false");await b.page.waitForTimeout(500);
 await longPressClip(c.id);await b.page.getByRole("button",{name:"Mute · Couper le son",exact:true}).click();await synced(b,()=>manifest().clips.find(x=>x.id===c.id)?.muted===true);assert.ok(await b.page.locator('[data-clip-id="'+c.id+'"]').evaluate(e=>e.classList.contains("clip-muted")));
 await click(b,"editMode");await b.page.waitForTimeout(350);await longPressClip(c.id);await b.page.getByRole("button",{name:"Unmute · Réactiver le son",exact:true}).click();await synced(b,()=>!manifest().clips.find(x=>x.id===c.id)?.muted);await click(b,"editMode");await b.page.waitForTimeout(400);console.log("PASS touch long press opens properties, preserves playhead in both modes and mutes/unmutes");

 await click(b,"rewind");await click(b,"play");await b.page.waitForFunction(()=>!document.querySelector("#stop").disabled);await b.page.waitForFunction(()=>Number(document.querySelector("#position").value)>0);
 const seekCount=await b.page.evaluate(()=>window.__audioStarts),seekRuler=await b.page.locator(".ruler .lane").boundingBox(),seekX=Math.round(seekRuler.x+22),seekY=Math.round(seekRuler.y+15);
 await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:seekX,y:seekY}]});await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:seekX+12,y:seekY}]});await b.page.waitForTimeout(100);
 const heldPos=Number(await b.page.locator("#position").inputValue());await b.page.waitForTimeout(100);assert.equal(Number(await b.page.locator("#position").inputValue()),heldPos);
 await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await b.page.waitForFunction(n=>window.__audioStarts>n,seekCount);const seekOffset=await b.page.evaluate(()=>window.__startArgs.at(-1)[1]);assert.ok(Math.abs(seekOffset-c.offset-heldPos)<.05,{seekOffset,heldPos,offset:c.offset});await click(b,"stop");
 console.log("PASS microphone capture, growing clip, remote audio persistence and playback");console.log("PASS touch seek during audio playback reschedules the source offset");
 const micData=await b.page.evaluate(()=>({req:window.__micRequests.at(-1),actual:window.__micActual.at(-1),supported:navigator.mediaDevices.getSupportedConstraints()}));
 for(const k of ["noiseSuppression","echoCancellation","autoGainControl"])if(micData.supported[k])assert.equal(micData.req.audio[k],false);
 await click(b,"micSettings");assert.ok((await b.page.locator("#micActual").textContent()).includes("Son brut"));
 for(const k of ["noiseSuppression","echoCancellation","autoGainControl"]){const state=typeof micData.actual[k]!=="boolean"?"Non renseigné":micData.actual[k]?"Activé":"Désactivé";const label={noiseSuppression:"Réduction du bruit",echoCancellation:"Annulation de l’écho",autoGainControl:"Gain automatique (AGC)"}[k];assert.ok((await b.page.locator("#micActual").textContent()).includes(label+" : "+state));}
 await click(b,"micProcessed");await b.page.locator("#noiseSuppression").uncheck();await b.page.locator("#inputGainDb").fill("12");await b.page.locator("#micForm button[type=submit]").click();
 console.log("PASS raw recording requests and actual settings report");
 await click(b,"rewind");await b.page.locator("#position").fill("0.25");await b.page.locator("#position").press("Tab");await b.page.locator("#monitor").check();const started=await b.page.evaluate(()=>window.__audioStarts);await click(b,"record");await b.page.locator("[data-live]").waitFor();await b.page.waitForFunction(()=>Number(document.querySelector("#position").value)>1.8);assert.ok(await b.page.evaluate(()=>window.__audioStarts)>started,"Overdub must actually start an audio source");assert.ok(await b.page.locator("#record").isEnabled());await click(b,"record");await synced(b,()=>manifest().clips.filter(c=>c.audioPath).length===2);assert.equal(Number(await b.page.locator("#position").inputValue()),.25);assert.ok(manifest().clips.filter(c=>c.audioPath).some(c=>c.start===.25&&c.duration>1.5));console.log("PASS recording returns to its nonzero start including overdub");console.log("PASS recording with simultaneous playback, continued after existing audio ends");
 const customRequest=await b.page.evaluate(()=>({req:window.__micRequests.at(-1),supported:navigator.mediaDevices.getSupportedConstraints()}));for(const k of ["noiseSuppression","echoCancellation","autoGainControl"])if(customRequest.supported[k])assert.equal(customRequest.req.audio[k],k!=="noiseSuppression");console.log("PASS custom microphone processing with simultaneous playback");
 assert.ok(await b.page.evaluate(()=>window.__recordStreams.at(-1)!==window.__micStreams.at(-1)&&[window.__recordStreams.at(-1),window.__micStreams.at(-1)].every(s=>s.getTracks().every(t=>t.readyState==="ended"))));
 await click(b,"micSettings");assert.ok((await b.page.locator("#micActual").textContent()).includes("Gain d’entrée : +12 dB · Anti-clip : Activé"));await click(b,"micCancel");
 const dsp=await b.page.evaluate(async()=>{
  const ac=new OfflineAudioContext(1,48000,48000);
  await ac.audioWorklet.addModule("/mic-limiter.mjs");
  const source=ac.createBufferSource(),data=ac.createBuffer(1,48000,48000),samples=data.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=(i<24000?.05:.9)*Math.sin(i*2*Math.PI*440/48000);
  source.buffer=data;const gain=ac.createGain();gain.gain.value=10**(12/20);const limiter=new AudioWorkletNode(ac,"sync-mic-limiter",{outputChannelCount:[1]});source.connect(gain);gain.connect(limiter);limiter.connect(ac.destination);source.start();const rendered=(await ac.startRendering()).getChannelData(0);
  const peak=(from,to)=>rendered.slice(from,to).reduce((p,v)=>Math.max(p,Math.abs(v)),0);
  return {low:peak(3000,20000),high:peak(24000,47000)};
 });
 assert.ok(dsp.low>.19&&dsp.low<.21&&dsp.high>.5&&dsp.high<.892,JSON.stringify(dsp));console.log("PASS real AudioWorklet amplifies quiet audio and limits high signal, recorder uses processed stream and releases tracks");

 // Hold a real asynchronous GET and PUT open while the UI remains usable.
 function hold(method,path){let enter,release;const entered=new Promise(r=>enter=r),released=new Promise(r=>release=r);gate={name:"Bob",method,path,enter,release:released};return {entered,release};}
 async function newNote(text){await b.page.locator("#tracks").selectOption(textTrack);await click(b,"note");await b.page.locator("#field-text").fill(text);await b.page.locator("#editorSubmit").click();await b.page.locator(".clip").filter({hasText:text}).waitFor();}
 const getGate=hold("GET","/git/ref/heads/main");await click(b,"sync");await getGate.entered;
 await newNote("Pendant téléchargement");assert.ok(await b.page.locator("#play").isEnabled());getGate.release();
 await synced(b,()=>manifest().clips.some(c=>c.text==="Pendant téléchargement"));console.log("PASS edit during slow GitHub read");
 const putGate=hold("PUT","/project.json");await newNote("Instantané envoyé");await click(b,"sync");await putGate.entered;
 await newNote("Pendant envoi");await b.page.locator("#tracks").selectOption(dialogue);await b.page.locator("#position").fill("0.75");await b.page.locator("#position").press("Tab");await click(b,"record");await b.page.locator("[data-live]").waitFor();await b.page.waitForTimeout(800);
 putGate.release();assert.ok(await b.page.locator("#record").isEnabled());await click(b,"record");
 await synced(b,()=>manifest().clips.some(c=>c.text==="Pendant envoi")&&manifest().clips.some(c=>c.text==="Instantané envoyé")&&manifest().clips.filter(c=>c.audioPath).length===3);
 assert.equal(Number(await b.page.locator("#position").inputValue()),.75);console.log("PASS edit and record during slow upload without losing newer local changes");
 // PC keyboard, context menu, mouse zoom and nondestructive edit.
 const pc=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});await pc.route("https://api.github.com/**",r=>mock(r,"PC"));const dp=await pc.newPage();dp.on("pageerror",e=>failures.push(e.message));await dp.goto(origin);await dp.locator("#config").waitFor();await dp.locator("#name").fill("PC");await dp.locator("#token").fill("fake-test-token");await dp.locator("#configForm button[type=submit]").click();await dp.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");await dp.locator("#projects").selectOption(id);await dp.locator(".ruler .lane").waitFor({state:"visible"});await settled({page:dp});
 const pr=await dp.locator(".ruler .lane").boundingBox(),px=pr.x+25,py=pr.y+pr.height/2;await dp.mouse.move(px,py);await dp.mouse.down();await dp.mouse.move(px+100,py,{steps:5});assert.ok(Number(await dp.locator("#position").inputValue())>2);await dp.mouse.up();assert.equal(await dp.evaluate(()=>getSelection().toString()),"");await dp.locator("#rewind").click();console.log("PASS desktop ruler scrubbing without text selection");await dp.locator("#timeline").focus();await dp.keyboard.press("Space");await dp.waitForFunction(()=>!document.querySelector("#stop").disabled);await dp.keyboard.press("Space");await dp.waitForFunction(()=>document.querySelector("#stop").disabled);
 await dp.setViewportSize({width:1000,height:480});await dp.locator("#timeline").hover();const z=Number(await dp.locator("#zoom").inputValue());
 await dp.locator("#timeline").evaluate(e=>{e.scrollTop=0;e.scrollLeft=0;});await dp.mouse.wheel(0,160);await dp.waitForFunction(()=>document.querySelector("#timeline").scrollTop>0);assert.equal(Number(await dp.locator("#zoom").inputValue()),z);
 await dp.mouse.wheel(160,0);await dp.waitForFunction(()=>document.querySelector("#timeline").scrollLeft>0);assert.equal(Number(await dp.locator("#zoom").inputValue()),z);
 await dp.keyboard.down("Control");await dp.mouse.wheel(0,-120);await dp.keyboard.up("Control");await dp.waitForFunction(z=>Number(document.querySelector("#zoom").value)>z,z);
 console.log("PASS desktop vertical and horizontal wheel scrolling, Ctrl wheel zoom");
 await dp.setViewportSize({width:1280,height:800});await dp.locator("#rewind").click();await dp.locator("#timeline").evaluate(e=>{e.scrollTop=0;});
 const emptyRuler=dp.locator(".ruler .lane");await emptyRuler.click({button:"right",position:{x:120,y:12}});await dp.locator("#contextMenu").waitFor({state:"visible"});assert.equal(await dp.locator("#contextMenu").getByRole("button",{name:/mode édition/i}).count(),0);assert.ok(Number(await dp.locator("#position").inputValue())>1);await dp.keyboard.press("Escape");await dp.locator("#rewind").click();console.log("PASS empty timeline context keeps positioning and has no edit mode toggle");
 const orig=manifest().clips.filter(c=>c.audioPath).sort((a,b)=>b.duration-a.duration)[0];const oldCount=manifest().clips.length;
 const target=dp.locator('[data-clip-id="'+orig.id+'"]');await target.scrollIntoViewIfNeeded();
 const desktopCursor=await cursorSnapshot(dp);
 await target.click({button:"right"});await assertClipMenu(dp);assert.deepEqual(await cursorSnapshot(dp),desktopCursor);assert.ok(await dp.locator("#contextMenu").getByRole("button",{name:"Découper au curseur",exact:true}).isDisabled());
 await dp.locator("#contextMenu").getByRole("button",{name:"Édition",exact:true}).click();await dp.locator("#editor").waitFor();assert.equal(await dp.locator("#editorTitle").textContent(),"Modifier le clip audio");await dp.locator("#editorCancel").click();assert.equal(await dp.locator("#editMode").getAttribute("aria-pressed"),"false");assert.deepEqual(await cursorSnapshot(dp),desktopCursor);
 await dp.locator("#editMode").click();await target.click({button:"right"});await assertClipMenu(dp);assert.deepEqual(await cursorSnapshot(dp),desktopCursor);assert.equal(await dp.locator("#editMode").getAttribute("aria-pressed"),"true");
 await dp.locator("#contextMenu").getByRole("button",{name:"Édition",exact:true}).click();await dp.locator("#editor").waitFor();await dp.locator("#editorCancel").click();assert.equal(await dp.locator("#editMode").getAttribute("aria-pressed"),"true");assert.deepEqual(await cursorSnapshot(dp),desktopCursor);
 await target.click();assert.notDeepEqual(await cursorSnapshot(dp),desktopCursor);await dp.locator("#rewind").click();await dp.locator("#editMode").click();
 console.log("PASS desktop context menu properties first, no mode toggle or cursor jump in either mode, left click still seeks");
 await target.click({button:"right"});await dp.getByRole("button",{name:"Mute · Couper le son",exact:true}).click();await synced({page:dp,answers:[]},()=>manifest().clips.find(x=>x.id===orig.id)?.muted===true);
 await target.click({button:"right"});await dp.getByRole("button",{name:"Unmute · Réactiver le son",exact:true}).click();await synced({page:dp,answers:[]},()=>!manifest().clips.find(x=>x.id===orig.id)?.muted);console.log("PASS desktop context menu toggles mute and syncs clip independently");

 const cutAt=orig.start+orig.duration/2;
 await dp.locator("#position").fill(String(cutAt));await dp.locator("#position").press("Tab");const clip=dp.locator('[data-clip-id="'+orig.id+'"]');const cutCursor=await cursorSnapshot(dp);
 await clip.scrollIntoViewIfNeeded();const contextBox=await clip.boundingBox();await clip.click({button:"right",position:{x:contextBox.width*.8,y:contextBox.height/2}});await assertClipMenu(dp);assert.deepEqual(await cursorSnapshot(dp),cutCursor);await dp.locator("#contextMenu").getByText("Découper au curseur").click();await dp.waitForFunction(n=>document.querySelectorAll("[data-clip-id]").length===n,oldCount+1);await dp.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");
 const pair=manifest().clips.filter(x=>x.audioPath&&x.authorId===orig.authorId&&x.id!==orig.id&&Math.abs(x.offset+x.duration-orig.offset-orig.duration)<.001);assert.ok(pair.length);const right=pair.find(x=>x.start>orig.start&&x.start<orig.start+orig.duration);assert.ok(right);assert.ok(Math.abs(right.start-cutAt)<1e-8,{right,cutAt});assert.equal(files.get("Sync-Data/projects/"+id+"/"+right.audioPath).content,files.get("Sync-Data/projects/"+id+"/"+orig.audioPath).content);
 await dp.locator("#editMode").click();const edited=dp.locator('[data-clip-id="'+orig.id+'"]');await edited.scrollIntoViewIfNeeded();const grip=edited.locator(".trim-grip.right");const gr=await grip.boundingBox();await dp.mouse.move(gr.x+gr.width/2,gr.y+gr.height/2);await dp.mouse.down();await dp.mouse.move(gr.x+gr.width/2-12,gr.y+gr.height/2,{steps:5});await dp.mouse.up();await dp.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");assert.ok(manifest().clips.find(x=>x.id===orig.id).duration<right.start-orig.start);
 const rect=await edited.boundingBox();const beforeMove=manifest().clips.find(x=>x.id===orig.id).start;await dp.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await dp.mouse.down();await dp.mouse.move(rect.x+rect.width/2+40,rect.y+rect.height/2,{steps:5});await dp.mouse.up();await dp.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");assert.ok(manifest().clips.find(x=>x.id===orig.id).start>beforeMove);
 await dp.locator("#timeline").focus();await dp.keyboard.press("Control+z");await dp.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");assert.equal(manifest().clips.find(x=>x.id===orig.id).start,beforeMove);await dp.keyboard.press("Control+y");await dp.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");assert.ok(manifest().clips.find(x=>x.id===orig.id).start>beforeMove);console.log("PASS desktop Ctrl Z and Ctrl Y");
 await pc.close();await click(b,"sync");await b.page.waitForFunction(n=>document.querySelectorAll("[data-clip-id]").length===n,oldCount+1);console.log("PASS desktop keyboard, wheel, context split, trim, drag and synchronized source preservation");
 // Touch mode: drag a selected audio clip with actual touch events.
 await click(b,"editMode");await b.page.locator("#position").fill(String(right.start));await b.page.locator("#position").press("Tab");const touchClip=b.page.locator('[data-clip-id="'+right.id+'"]');await touchClip.scrollIntoViewIfNeeded();const tr=await touchClip.boundingBox();const tx=Math.round(tr.x+tr.width/2),ty=Math.round(tr.y+tr.height/2);const oldStart=manifest().clips.find(x=>x.id===right.id).start;await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:tx,y:ty}]});for(let i=1;i<=5;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:tx+i*7,y:ty}]});await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await synced(b,()=>manifest().clips.find(x=>x.id===right.id).start>oldStart);await click(b,"editMode");console.log("PASS touch drag in edit mode");
 const moved=manifest().clips.find(x=>x.id===right.id).start;
 await b.page.locator("#undo").tap();await synced(b,()=>manifest().clips.find(x=>x.id===right.id).start===oldStart);
 await b.page.locator("#redo").tap();await synced(b,()=>manifest().clips.find(x=>x.id===right.id).start===moved);
 await b.page.reload();await settled(b);assert.ok(await b.page.locator("#undo").isEnabled());
 await b.page.locator("#timeline").focus();await b.page.keyboard.press("Control+z");await synced(b,()=>manifest().clips.find(x=>x.id===right.id).start===oldStart);
 await b.page.keyboard.press("Control+Shift+z");await synced(b,()=>manifest().clips.find(x=>x.id===right.id).start===moved);
 console.log("PASS touch and keyboard undo redo persisted across reload");
 await click(a,"sync");await a.page.waitForFunction(n=>document.querySelectorAll("[data-clip-id]").length===n,oldCount+1);
 await a.page.locator("#tracks").selectOption(textTrack);await click(a,"note");await a.page.locator("#field-text").fill("Ajout distant historique");await a.page.locator("#editorSubmit").click();await a.page.locator(".clip").filter({hasText:"Ajout distant historique"}).waitFor();await synced(a,()=>manifest().clips.some(c=>c.text==="Ajout distant historique"));
 await click(b,"sync");await b.page.locator(".clip").filter({hasText:"Ajout distant historique"}).waitFor();await click(b,"undo");await synced(b,()=>manifest().clips.find(x=>x.id===right.id).start===oldStart);assert.ok(manifest().clips.some(c=>c.text==="Ajout distant historique"));
 await newNote("Nouvelle édition historique");await synced(b,()=>manifest().clips.some(c=>c.text==="Nouvelle édition historique"));assert.ok(await b.page.locator("#redo").isDisabled());
 console.log("PASS collaborative undo preserves remote additions and new edit clears redo");

 // Force a structural conflict: remote removes a track that the local version still references.
 const last=manifest(),remoteOnly={...last,tracks:last.tracks.filter(t=>t.id!==textTrack),clips:last.clips.filter(c=>c.trackId!==textTrack)};
 const manifestPath="Sync-Data/projects/"+id+"/project.json";
 offline.add("Bob");await newNote("Brouillon à remplacer");
 files.set(manifestPath,{content:Buffer.from(JSON.stringify(remoteOnly)).toString("base64"),sha:String(++sequence)});
 offline.delete("Bob");await click(b,"sync");await b.page.locator("#resolve").waitFor({state:"visible"});
 await b.page.locator("#projects").selectOption("");assert.ok(await b.page.locator("#resolve").isVisible());await click(b,"resolve");await b.page.locator("#takeRemote").click();await b.page.locator("#resolve").waitFor({state:"hidden"});await settled(b);
 await b.page.locator("#projects").selectOption(id);assert.equal(await b.page.locator(".clip").filter({hasText:"Brouillon à remplacer"}).count(),0);assert.equal(await b.page.locator("#tracks option").count(),4);assert.deepEqual(manifest(),remoteOnly);
 console.log("PASS remote choice resolves structural conflict and works when another project is selected");
 // Import deterministic four-second PCM: silence, then tone. Check actual Canvas pixels.
 const waveRate=24000,waveFrames=waveRate*4,wav=Buffer.alloc(44+waveFrames*2);
 wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(waveRate,24);wav.writeUInt32LE(waveRate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(waveFrames*2,40);
 for(let i=waveRate*2;i<waveFrames;i++)wav.writeInt16LE(Math.round(18000*Math.sin(i*2*Math.PI*440/waveRate)),44+i*2);
 const second=manifest().tracks.filter(t=>t.type==="dialogue")[1].id;
 await b.page.locator("#tracks").selectOption(second);await click(b,"rewind");
 await b.page.locator("#audioFile").setInputFiles({name:"wave-test.wav",mimeType:"audio/wav",buffer:wav});
 await synced(b,()=>manifest().clips.some(c=>c.trackId===second&&c.audioPath?.endsWith(".wav")));
 const waveClip=manifest().clips.find(c=>c.trackId===second&&c.audioPath?.endsWith(".wav")),waveNode=b.page.locator('[data-clip-id="'+waveClip.id+'"]');
 await waveNode.scrollIntoViewIfNeeded();
 const readyWave=waveNode.locator('canvas[data-state="ready"]');await readyWave.waitFor({timeout:30000});
 const heights=loc=>loc.evaluate(el=>{const ctx=el.getContext("2d"),w=el.width,h=el.height,px=ctx.getImageData(0,0,w,h).data;const height=x=>{let n=0;for(let y=0;y<h;y++)if(px[(y*w+x)*4+3]>100)n++;return n;};return [height(Math.floor(w*.25)),height(Math.floor(w*.75))];});
 const hs=await heights(readyWave);assert.ok(hs[0]<=2&&hs[1]>15,JSON.stringify(hs));
 const cacheKey="wave-v1/"+id+"/"+waveClip.audioPath;
 assert.ok(await b.page.evaluate(key=>new Promise((resolve,reject)=>{const req=indexedDB.open("sync-animations-v1");req.onsuccess=()=>{const d=req.result,r=d.transaction("meta").objectStore("meta").get(key);r.onsuccess=()=>{resolve(r.result?.peaks?.length>0);d.close();};r.onerror=reject;};req.onerror=reject;}),cacheKey));
 console.log("PASS actual PCM silence and amplitude rendered and cached in IndexedDB");
 // Verify gain-only waveform scaling, including undo/redo.
 await click(b,"editMode");await waveNode.click();await click(b,"clipEffects");await click(b,"editorSubmit");
 await b.page.locator("#field-volume").fill("50");await click(b,"editorSubmit");await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).effects?.volume===.5);
 const halfWave=waveNode.locator('canvas[data-state="ready"][data-gain="0.5"]');await halfWave.waitFor({timeout:30000});const halfHeight=(await heights(halfWave))[1];assert.ok(halfHeight>3&&halfHeight<hs[1]*.65,JSON.stringify({halfHeight,original:hs[1]}));
 await click(b,"undo");await synced(b,()=>!manifest().clips.find(c=>c.id===waveClip.id).effects);await waveNode.locator('canvas[data-state="ready"][data-gain="1"]').waitFor();assert.ok(Math.abs((await heights(readyWave))[1]-hs[1])<=1);
 await click(b,"redo");await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).effects?.volume===.5);await halfWave.waitFor();
 console.log("PASS actual waveform gain follows edit, undo and redo");
 // Edit FX on the real WAV, then check graph connections during playback.
 await waveNode.click();await click(b,"clipEffects");await click(b,"editorSubmit");
 await b.page.locator("#field-volume").fill("150");await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).effects?.volume===1.5);
 const boostedWave=waveNode.locator('canvas[data-state="ready"][data-processing="gain"][data-gain="1.5"]');await boostedWave.waitFor({timeout:30000});const boostedHeight=(await heights(boostedWave))[1];assert.ok(boostedHeight>hs[1]*1.3,JSON.stringify({boostedHeight,original:hs[1]}));
 await waveNode.click();await click(b,"clipEffects");await click(b,"editorSubmit");
 await b.page.locator("#field-compressor").selectOption("true");await b.page.locator("#field-threshold").fill("-30");await b.page.locator("#field-ratio").fill("5");await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).effects?.compressor===true);
 const compressedWave=waveNode.locator('canvas[data-state="ready"][data-processing="compressed"][data-gain="1.5"]');await compressedWave.waitFor({timeout:30000});const compressedHeight=(await heights(compressedWave))[1];
 assert.ok(compressedHeight>1&&compressedHeight<boostedHeight-2,JSON.stringify({compressedHeight,boostedHeight}));console.log("PASS offline compressor changes actual waveform pixels");
 await b.page.evaluate(()=>{window.__fxNodes=[];const old=AudioNode.prototype.connect;AudioNode.prototype.connect=function(...args){if(this instanceof DynamicsCompressorNode)window.__fxNodes.push({threshold:this.threshold.value,ratio:this.ratio.value});if(this instanceof GainNode)window.__fxNodes.push({volume:this.gain.value});return old.apply(this,args);};});
 await click(b,"rewind");await click(b,"play");await b.page.waitForFunction(()=>window.__fxNodes.some(n=>n.threshold===-30&&n.ratio===5)&&window.__fxNodes.some(n=>Math.abs(n.volume-1.5)<.001));await click(b,"stop");console.log("PASS synchronized gain and compressor parameters used by Web Audio");
 // Remove leading silence from existing WAV, verify source remains immutable, undo/redo.
 const wavPath="Sync-Data/projects/"+id+"/"+waveClip.audioPath,sourceBytes=files.get(wavPath).content;
 await waveNode.click();await click(b,"clipEffects");await b.page.locator("#field-action").selectOption("silence");await click(b,"editorSubmit");await click(b,"editorSubmit");await b.page.locator("#editorTitle").filter({hasText:"Appliquer la suppression"}).waitFor();await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).offset>1.8);const cut=manifest().clips.find(c=>c.id===waveClip.id);assert.ok(cut.duration<2.2&&cut.start===waveClip.start&&cut.effects.volume===1.5);assert.equal(files.get(wavPath).content,sourceBytes);
 await click(b,"undo");await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).offset===0);
 await click(b,"redo");await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).offset>1.8);
 await click(b,"undo");await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).offset===0);await click(b,"editMode");console.log("PASS silence removal keeps original WAV and supports undo redo");
 await click(b,"editMode");await waveNode.click();await b.page.locator("#position").fill("2");await b.page.locator("#position").press("Tab");await click(b,"splitClip");
 await synced(b,()=>manifest().clips.filter(c=>c.trackId===second&&c.audioPath).length===2);
 const waveRight=manifest().clips.find(c=>c.trackId===second&&c.audioPath&&c.id!==waveClip.id);
 assert.ok(Math.abs(waveRight.offset-2)<.01);
 const leftCanvas=b.page.locator('[data-clip-id="'+waveClip.id+'"] canvas[data-state="ready"]'),rightCanvas=b.page.locator('[data-clip-id="'+waveRight.id+'"] canvas[data-state="ready"]');
 await leftCanvas.waitFor({timeout:30000});await rightCanvas.waitFor({timeout:30000});assert.ok((await heights(leftCanvas)).every(h=>h<=2));assert.ok((await heights(rightCanvas)).every(h=>h>1&&h<boostedHeight));
 await b.ctx.addInitScript(()=>{OfflineAudioContext.prototype.decodeAudioData=function(){return Promise.reject(Error("decode intentionally disabled"));};});
 await b.page.reload();await settled(b);await b.page.locator('[data-clip-id="'+waveRight.id+'"]').scrollIntoViewIfNeeded();await rightCanvas.waitFor({timeout:30000});assert.ok((await heights(rightCanvas)).every(h=>h>1&&h<boostedHeight));
 console.log("PASS split waveform respects source offsets and survives reload without decoding");
 // Drag the waveform clip from Dialogue 2 to Dialogue 1 by touch and back by mouse.
 const first=manifest().tracks.find(t=>t.type==="dialogue").id;await click(b,"editMode");await b.page.locator("#position").fill("0");await b.page.locator("#position").press("Tab");
 const movedNode=b.page.locator('[data-clip-id="'+waveClip.id+'"]');await movedNode.scrollIntoViewIfNeeded();
 const from=await movedNode.boundingBox(),to=await b.page.locator('.lane[data-track-id="'+first+'"]').boundingBox(),g=await geometry();
 // Target a visible part of the destination lane (the first lane has stacked clips).
 const xx=Math.round(Math.max(g.headX+g.headW+18,from.x+from.width/2)),yy=Math.round(from.y+from.height/2),dest=Math.round(Math.max(g.m.y+35,to.y+10));
 assert.ok(dest<g.m.b&&dest>=to.y&&dest<to.y+to.height);
 await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:xx,y:yy}]});
 for(let i=1;i<=8;i++){await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:xx,y:Math.round(yy+(dest-yy)*i/8)}]});await b.page.waitForTimeout(20);}
 await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await synced(b,()=>manifest().clips.find(c=>c.id===waveClip.id).trackId===first);console.log("PASS cross-track touch drag");
 await b.page.setViewportSize({width:830,height:412});await b.page.locator("#position").fill("0");await b.page.locator("#position").press("Tab");
 // Use a clean desktop context for real mouse pointer events and sufficient vertical space.
 const desk=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:"block"});await desk.route("https://api.github.com/**",r=>mock(r,"Desk"));const dpage=await desk.newPage();dpage.on("pageerror",e=>failures.push(e.message));await dpage.goto(origin);await dpage.locator("#config").waitFor();await dpage.locator("#name").fill("Desk");await dpage.locator("#token").fill("fake-test-token");await dpage.locator("#configForm button[type=submit]").click();await dpage.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");await dpage.locator("#projects").selectOption(id);await dpage.locator(".ruler .lane").waitFor({state:"visible"});await settled({page:dpage});await dpage.locator("#editMode").click();const dc=dpage.locator('[data-clip-id="'+waveClip.id+'"]');await dc.scrollIntoViewIfNeeded();const dr=await dc.boundingBox(),dt=await dpage.locator('.lane[data-track-id="'+second+'"]').boundingBox();await dpage.mouse.move(dr.x+dr.width/2,dr.y+dr.height/2);await dpage.mouse.down();await dpage.mouse.move(dr.x+dr.width/2,dt.y+20,{steps:8});await dpage.mouse.up();await dpage.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");assert.equal(manifest().clips.find(c=>c.id===waveClip.id).trackId,second);await desk.close();await b.page.setViewportSize({width:412,height:830});await click(b,"sync");await b.page.waitForFunction(({id,track})=>document.querySelector('[data-clip-id="'+id+'"]')?.parentElement.dataset.trackId===track,{id:waveClip.id,track:second});console.log("PASS cross-track desktop drag and synchronized destination");



 {
 // Scene activation migrates existing resources in place, keeping one project and immutable audio.
 const beforeScenes=manifest(),originalClips=JSON.stringify(beforeScenes.clips),originalAudio=new Map([...files].filter(([p])=>p.includes("/audio/")).map(([p,v])=>[p,v.content]));
 await click(b,"createScene");await b.page.locator("#field-name").fill("Grotte");await b.page.locator("#field-description").fill("Suite de la même histoire");await click(b,"editorSubmit");
 await synced(b,()=>manifest().schemaVersion===2&&manifest().scenes.length===2);
 const scene=manifest().scenes.find(s=>s.name==="Grotte"),initialScene=beforeScenes.id;
 assert.equal(await b.page.locator("#scenes").inputValue(),scene.id);assert.equal(await b.page.locator(".clip").count(),0);
 assert.equal(JSON.stringify(manifest().clips),originalClips);assert.equal(manifest().tracks.filter(t=>t.sceneId===scene.id).length,5);
 assert.equal(manifest().tracks.filter(t=>t.sceneId===initialScene).length,beforeScenes.tracks.length);assert.equal(scene.description,"Suite de la même histoire");
 const sceneText=manifest().tracks.find(t=>t.sceneId===scene.id&&t.type==="text_note").id;
 await b.page.locator("#tracks").selectOption(sceneText);await click(b,"note");await b.page.locator("#field-text").fill("Note de la grotte");await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.some(c=>c.text==="Note de la grotte"));assert.equal(await b.page.locator(".clip").count(),1);
 await click(b,"sceneUp");await synced(b,()=>manifest().scenes.find(s=>s.id===scene.id).order===0);
 await click(b,"editScene");await b.page.locator("#field-name").fill("La grotte");await b.page.locator("#field-description").fill("Suite modifiée");await click(b,"editorSubmit");
 await synced(b,()=>manifest().scenes.find(s=>s.id===scene.id).name==="La grotte");
 await b.page.locator(".projectmenu summary").click();await click(b,"artDirection");await b.page.locator("#field-direction").fill("Cartoon doux, mêmes personnages");await click(b,"editorSubmit");
 await synced(b,()=>manifest().artDirection==="Cartoon doux, mêmes personnages");
 await click(a,"sync");await a.page.waitForFunction(()=>[...document.querySelector("#scenes").options].some(o=>o.textContent==="1. La grotte"));
 await a.page.locator("#scenes").selectOption(scene.id);await a.page.locator(".clip").filter({hasText:"Note de la grotte"}).waitFor();assert.equal(await a.page.locator(".clip").count(),1);
 await a.page.locator("#scenes").selectOption(initialScene);await a.page.waitForFunction(n=>document.querySelectorAll(".clip").length===n,beforeScenes.clips.length);assert.equal(await a.page.locator(".clip").filter({hasText:"Note de la grotte"}).count(),0);
 await b.page.reload();await settled(b);assert.equal(await b.page.locator("#scenes").inputValue(),scene.id);
 assert.ok([...originalAudio].every(([p,v])=>files.get(p).content===v));assert.equal(manifest().id,id);
 console.log("PASS scenes migrate, isolate timelines, reorder, synchronize metadata and preserve audio and selection");
 const note=manifest().clips.find(c=>c.text==="Note de la grotte"),noteNode=b.page.locator('[data-clip-id="'+note.id+'"]');
 await noteNode.click();await b.page.locator("#field-name").fill("Plan de grotte");await b.page.locator("#field-description").fill("Caméra de face");await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===note.id).name==="Plan de grotte");
 assert.equal(manifest().clips.find(c=>c.id===note.id).text,note.text);assert.ok((await noteNode.textContent()).includes("Plan de grotte"));assert.ok((await noteNode.getAttribute("title")).includes("Caméra de face"));
 await click(b,"undo");await synced(b,()=>!manifest().clips.find(c=>c.id===note.id).name);
 await click(b,"redo");await synced(b,()=>manifest().clips.find(c=>c.id===note.id).name==="Plan de grotte");
 await click(a,"sync");await a.page.locator("#scenes").selectOption(scene.id);const remoteNote=a.page.locator('[data-clip-id="'+note.id+'"]');await remoteNote.filter({hasText:"Plan de grotte"}).waitFor();
 await remoteNote.click();assert.equal(await a.page.locator("#field-description").inputValue(),"Caméra de face");assert.equal(await a.page.locator("#field-text").inputValue(),note.text);await click(a,"editorCancel");
 await b.page.reload();await settled(b);await noteNode.click();assert.equal(await b.page.locator("#field-name").inputValue(),"Plan de grotte");await click(b,"editorCancel");console.log("PASS text clip name and description synchronize, persist and support undo redo");
 await b.page.locator("#scenes").selectOption(initialScene);const audio=manifest().clips.find(c=>c.audioPath),audioNode=b.page.locator('[data-clip-id="'+audio.id+'"]'),audioPath="Sync-Data/projects/"+id+"/"+audio.audioPath,bytes=files.get(audioPath).content;
 await audioNode.click();await b.page.locator("#field-name").fill("Réplique de Marc");await b.page.locator("#field-description").fill("Voix calme");await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===audio.id).name==="Réplique de Marc");assert.equal(files.get(audioPath).content,bytes);assert.equal(manifest().clips.find(c=>c.id===audio.id).audioPath,audio.audioPath);assert.ok((await audioNode.textContent()).includes("Réplique de Marc"));
 await audioNode.click();await b.page.locator("#field-name").fill("");await b.page.locator("#field-description").fill("");await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===audio.id).name===undefined);assert.equal(manifest().clips.find(c=>c.id===audio.id).description,undefined);assert.ok((await audioNode.textContent()).includes(audio.authorName));assert.equal(files.get(audioPath).content,bytes);console.log("PASS audio clip metadata and clearing preserve original audio");
 }

 // Independent navigation test with a long real PCM source, while the audio graph is running.
 const navCtx=await browser.newContext({viewport:{width:1000,height:480},serviceWorkers:"block"});
 await navCtx.addInitScript(()=>{window.__navStarts=0;window.__navStops=0;const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;AudioBufferSourceNode.prototype.start=function(...args){window.__navStarts++;return start.apply(this,args);};AudioBufferSourceNode.prototype.stop=function(...args){window.__navStops++;return stop.apply(this,args);};});
 await navCtx.route("https://api.github.com/**",r=>mock(r,"NavPC"));
 const navPage=await navCtx.newPage(),nav={page:navPage,answers:[]};navPage.on("pageerror",e=>failures.push(e.message));
 await navPage.goto(origin);await navPage.locator("#config").waitFor();await navPage.locator("#name").fill("Navigation");await navPage.locator("#token").fill("fake-test-token");await navPage.locator("#configForm button[type=submit]").click();
 await navPage.waitForFunction(()=>document.querySelector("#status").textContent==="Synchronisé");await navPage.locator("#projects").selectOption(id);
 await navPage.locator("#scenes").selectOption(id);await navPage.locator("#tracks").selectOption(manifest().tracks.find(t=>t.sceneId===id&&t.type==="dialogue").id);
 await click(nav,"rewind");
 const navRate=24000,navFrames=navRate*12,navWav=Buffer.alloc(44+navFrames*2);
 navWav.write("RIFF",0);navWav.writeUInt32LE(navWav.length-8,4);navWav.write("WAVEfmt ",8);navWav.writeUInt32LE(16,16);navWav.writeUInt16LE(1,20);navWav.writeUInt16LE(1,22);navWav.writeUInt32LE(navRate,24);navWav.writeUInt32LE(navRate*2,28);navWav.writeUInt16LE(2,32);navWav.writeUInt16LE(16,34);navWav.write("data",36);navWav.writeUInt32LE(navFrames*2,40);
 for(let i=0;i<navFrames;i++)navWav.writeInt16LE(Math.round(1800*Math.sin(i*2*Math.PI*440/navRate)),44+i*2);
 await navPage.locator("#audioFile").setInputFiles({name:"navigation.wav",mimeType:"audio/wav",buffer:navWav});
 await synced(nav,()=>manifest().clips.some(c=>c.audioPath?.endsWith(".wav")&&c.duration>11.9));const navManifest=JSON.stringify(manifest());
 await navPage.locator("#zoom").fill("60");await click(nav,"rewind");await click(nav,"editMode");await click(nav,"play");
 await navPage.waitForFunction(()=>Number(document.querySelector("#position").value)>.2&&!document.querySelector("#stop").disabled);
 const view=()=>navPage.evaluate(()=>{const main=document.querySelector("#timeline"),head=main.querySelector(".trackhead");return {left:main.scrollLeft,top:main.scrollTop,max:main.scrollWidth-main.clientWidth,zoom:Number(document.querySelector("#zoom").value),position:Number(document.querySelector("#position").value),starts:window.__navStarts,stops:window.__navStops,manual:document.querySelector("#navCursor").classList.contains("follow-suspended"),playing:!document.querySelector("#stop").disabled,head:head.offsetWidth};});
 const startView=await view(),navBox=await navPage.locator("#timeline").boundingBox(),anchor=120;
 assert.ok(startView.starts>0&&await navPage.locator("#zoom").isEnabled());assert.ok(await navPage.locator("#editMode").isDisabled()&&await navPage.locator("#addTrack").isDisabled()&&await navPage.locator("#projects").isDisabled());
 await navPage.mouse.move(navBox.x+startView.head+anchor,navBox.y+75);
 await navPage.keyboard.down("Control");await navPage.mouse.wheel(0,-120);await navPage.keyboard.up("Control");
 await navPage.waitForFunction(z=>Number(document.querySelector("#zoom").value)>z,startView.zoom);
 const zoomed=await view();assert.ok(Math.abs((zoomed.left+anchor)/zoomed.zoom-(startView.left+anchor)/startView.zoom)<.05,{startView,zoomed});
 await navPage.keyboard.down("Shift");await navPage.mouse.wheel(0,250);await navPage.keyboard.up("Shift");
 await navPage.waitForFunction(left=>document.querySelector("#timeline").scrollLeft>left+100,zoomed.left);
 await navPage.mouse.wheel(0,180);await navPage.waitForFunction(()=>document.querySelector("#timeline").scrollTop>0);
 await navPage.locator("#zoom").fill("90");assert.equal((await view()).zoom,90);
 const maxView=await view();await navPage.locator("#navScroll").fill(String(Math.floor(maxView.max)));
 const manualView=await view();assert.ok(manualView.manual&&manualView.left>600,JSON.stringify(manualView));
 await navPage.waitForTimeout(3600);
 const afterView=await view();assert.ok(afterView.playing&&afterView.manual&&Math.abs(afterView.left-manualView.left)<2&&afterView.position>manualView.position+3&&afterView.starts===startView.starts&&afterView.stops===startView.stops,{manualView,afterView,startView});
 await click(nav,"navCursor");const centeredView=await view();assert.ok(!centeredView.manual&&centeredView.left<afterView.left&&centeredView.starts===startView.starts&&centeredView.stops===startView.stops,{centeredView,afterView});
 await click(nav,"stop");assert.equal(JSON.stringify(manifest()),navManifest);await navCtx.close();console.log("PASS live desktop zoom, Ctrl/Shift wheel, vertical scroll, manual view and recenter without audio restart or edit");
 // Touch viewport: slider and swipe while an audio clip is playing, including locked edit mode.
 await click(b,"sync");await b.page.waitForFunction(()=>[...document.querySelectorAll(".clip")].some(n=>n.textContent.includes("12.0 s")));await settled(b);
 await click(b,"rewind");if(await b.page.locator("#editMode").getAttribute("aria-pressed")!=="true")await click(b,"editMode");
 await click(b,"play");await b.page.waitForFunction(()=>Number(document.querySelector("#position").value)>.2&&!document.querySelector("#stop").disabled);
 const mobileStarts=await b.page.evaluate(()=>window.__audioStarts),mobileStartPos=Number(await b.page.locator("#position").inputValue());
 await b.page.locator("#zoom").fill("90");assert.equal(await b.page.locator("#zoom").inputValue(),"90");assert.ok(await b.page.locator("#timeline").evaluate(n=>n.classList.contains("view-playing")));
 await click(b,"navCursor");const mobileBefore=await geometry();await swipe();const mobileAfter=await geometry();
 assert.ok(mobileAfter.left>mobileBefore.left+30&&mobileAfter.position>mobileStartPos&&await b.page.locator("#stop").isEnabled()&&await b.page.evaluate(()=>window.__audioStarts)===mobileStarts,{mobileBefore,mobileAfter});
 await click(b,"navCursor");await click(b,"stop");if(await b.page.locator("#editMode").getAttribute("aria-pressed")==="true")await click(b,"editMode");assert.equal(JSON.stringify(manifest()),navManifest);
 console.log("PASS touch playback zoom and swipe with edit mode locked, no audio restart");
 // Properties must not revalidate or round untouched clip times, including sub-10 ms audio.
 const navClip=manifest().clips.find(c=>c.audioPath?.endsWith(".wav")&&c.duration>11.9);
 const navNode=b.page.locator('[data-clip-id="'+navClip.id+'"]');
 const timing=c=>[c.start,c.duration,c.offset,c.sourceDuration,c.audioPath];
 await navNode.scrollIntoViewIfNeeded();await navNode.click();
 await b.page.locator("#field-start").fill("0,12345678901234567");
 await b.page.locator("#field-duration").fill("2,123456789012345");
 await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===navClip.id).duration===2.123456789012345);
 const precise=manifest().clips.find(c=>c.id===navClip.id);
 assert.equal(precise.start,0.12345678901234567);
 assert.deepEqual(timing(precise).slice(2),timing(navClip).slice(2));
 await navNode.scrollIntoViewIfNeeded();await navNode.click();
 assert.equal(await b.page.locator("#field-start").inputValue(),String(precise.start));
 assert.equal(await b.page.locator("#field-duration").inputValue(),String(precise.duration));
 await b.page.locator("#field-name").fill("Précision conservée");
 await b.page.locator("#field-description").fill("Aucune modification temporelle");
 await click(b,"editorSubmit");
 await synced(b,()=>manifest().clips.find(c=>c.id===navClip.id).name==="Précision conservée");
 assert.deepEqual(timing(manifest().clips.find(c=>c.id===navClip.id)),timing(precise));
 console.log("PASS fractional clip times, French decimal entry and metadata-only precision preservation");

 const tiny=Buffer.from(navWav.subarray(0,44+120*2));tiny.writeUInt32LE(tiny.length-8,4);tiny.writeUInt32LE(120*2,40);
 const oldIds=new Set(manifest().clips.map(c=>c.id));
 await b.page.locator("#tracks").selectOption(manifest().tracks.find(t=>t.sceneId===id&&t.type==="dialogue").id);
 await b.page.locator("#position").fill("20");await b.page.locator("#position").press("Tab");
 await b.page.locator("#audioFile").setInputFiles({name:"tiny.wav",mimeType:"audio/wav",buffer:tiny});
 const findTiny=()=>manifest().clips.find(c=>!oldIds.has(c.id)&&c.audioPath?.endsWith(".wav")&&c.duration>0&&c.duration<.01);
 await synced(b,()=>!!findTiny());
 const tinyClip=findTiny(),tinyNode=b.page.locator('[data-clip-id="'+tinyClip.id+'"]');
 await tinyNode.scrollIntoViewIfNeeded();await tinyNode.click();
 assert.equal(await b.page.locator("#field-duration").inputValue(),String(tinyClip.duration));
 await b.page.locator("#field-name").fill("Clip très court");
 await click(b,"editorSubmit");
 await synced(b,()=>findTiny()?.name==="Clip très court");
 assert.deepEqual(timing(findTiny()),timing(tinyClip));
 await tinyNode.scrollIntoViewIfNeeded();await tinyNode.click();
 await b.page.locator("#field-duration").fill("1");
 await click(b,"editorSubmit");
 assert.ok(await b.page.locator("#editor").isVisible());
 assert.match(await b.page.locator("#field-duration").evaluate(n=>n.validationMessage),/ne peut pas dépasser/);
 assert.deepEqual(timing(findTiny()),timing(tinyClip));
 await b.page.locator("#field-duration").fill(String(tinyClip.duration));
 await b.page.locator("#field-description").fill("Correction après erreur");
 await click(b,"editorSubmit");
 await synced(b,()=>findTiny()?.description==="Correction après erreur");
 assert.deepEqual(timing(findTiny()),timing(tinyClip));
 console.log("PASS sub-10 ms audio rename, invalid overrun rejection and correction without timing changes");

 // Deletion uses an archived tombstone, never deletes audio or unrelated files.
 const audioPaths=[...files.keys()].filter(k=>k.includes("/audio/"));const unrelated="unrelated/file.txt";files.set(unrelated,{content:"YWJj",sha:"preserved"});
 await b.page.locator(".projectmenu summary").click();await click(b,"archive");await b.page.locator("#editorSubmit").click();await synced(b,()=>manifest().archived===true);assert.equal(await b.page.locator("#projects option").filter({hasText:"Test partagé"}).count(),0);
 await click(a,"sync");await a.page.waitForFunction(()=>![...document.querySelector("#projects").options].some(o=>o.textContent.includes("Test partagé")));
 assert.ok(audioPaths.every(k=>files.has(k)));assert.ok(files.has(unrelated));console.log("PASS synchronized project deletion without deleting audio or unrelated resources");
 assert.deepEqual(failures,[]);await a.ctx.close();await b.ctx.close();console.log("All browser tests passed");
}finally{await browser.close();await new Promise(r=>server.close(r));}
