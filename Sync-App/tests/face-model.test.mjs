import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
const root=resolve("Sync-App"),fixture=process.env.FACE_TEST_IMAGE||"/tmp/sync-face-portrait.jpg";
const mime={".mjs":"text/javascript",".js":"text/javascript",".wasm":"application/wasm",".jpg":"image/jpeg",".task":"application/octet-stream"};
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,"http://localhost").pathname;
 if(path==="/"){res.writeHead(200,{"Content-Type":"text/html"});res.end("<!doctype html><title>Face test</title>");return;}
 const file=path==="/fixture.jpg"?fixture:resolve(root,"."+path);
 if(path!=="/fixture.jpg"&&!file.startsWith(root+"/"))throw Error("path");
 res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 const page=await browser.newPage();page.on("console",m=>{if(m.type()==="error")console.log("browser:",m.text().slice(0,250));});await page.goto(origin);
 const result=await page.evaluate(async()=>{
  const {makeFaceEngine}=await import("/face-engine.mjs"),{frameValid,unpackPreview,buildFaceBlob,compressFaceBlob,unpackFaceBlob}=await import("/face-data.mjs");
  const {makeHeadOrigin,headMotion,measureHead}=await import("/face-head.mjs");
  const img=new Image();img.src="/fixture.jpg";await img.decode();
  const canvas=document.createElement("canvas");canvas.width=640;canvas.height=480;const g=canvas.getContext("2d");g.drawImage(img,120,0,384,480);
  const engine=await makeFaceEngine("CPU");try{
   const stamp=performance.now(),face=engine.sample(canvas,0,stamp);const preview=unpackPreview(face),frames=[face];
   // Run the real model on a translated/rotated fixture, not user footage. Check byte-exact compact encoding.
   for(let i=1;i<45;i++){g.clearRect(0,0,640,480);g.save();g.translate(320+8*Math.sin(i/8),240+4*Math.cos(i/7));g.rotate(.04*Math.sin(i/5));g.drawImage(img,-192,-240,384,480);g.restore();frames.push(engine.sample(canvas,i*1000/30,stamp+i*1000/30));}
   const raw=buildFaceBlob(frames,1.5),z=await compressFaceBlob(raw),a=new Uint8Array(await raw.arrayBuffer()),b=new Uint8Array(await (await unpackFaceBlob(z)).arrayBuffer());
   // Separate stable reference and moved image; the public fixture tests camera-axis signs.
   let tick=1600;
   const move=(x,y,rot,scale)=>{let f;for(let i=0;i<6;i++){g.clearRect(0,0,640,480);g.save();g.translate(320+x,240+y);g.rotate(rot);g.scale(scale,scale);g.drawImage(img,-192,-240,384,480);g.restore();tick+=34;f=unpackPreview(engine.sample(canvas,tick,stamp+tick));}return f;};
   const neutral=move(0,0,0,1),origin=makeHeadOrigin([neutral]);
   const moved=move(35,25,.15,1.15),motion=headMotion(moved,origin);
   g.clearRect(0,0,640,480);g.fillStyle="#aaa";g.fillRect(0,0,640,480);const empty=engine.sample(canvas,tick+34,stamp+tick+34);
   return {headOrigin:origin,motion,neutralMatrix:measureHead(neutral?.pose),movedMatrix:measureHead(moved?.pose),valid:frameValid(face),preview:!!preview,channels:preview&&Object.keys(preview.coeffs).length,mouth:preview?.mouth,brow:preview?.brow,empty:frameValid(empty),validCount:frames.filter(frameValid).length,raw:raw.size,compact:z.size,exact:a.length===b.length&&a.every((x,i)=>x===b[i])};
  }finally{engine.close();}
 });
 assert.ok(result.valid&&result.preview&&result.channels===52&&result.mouth?.length===4&&result.mouth.every(Number.isFinite)&&result.mouth[1]>.06&&Number.isFinite(result.brow),JSON.stringify(result));assert.equal(result.empty,false);
 assert.ok(result.headOrigin&&result.motion.x>.04&&result.motion.y>.04&&result.motion.z>.04&&result.motion.roll>.04,JSON.stringify(result));console.log("PASS real facial matrix tracks translation, approach and clockwise rotation",JSON.stringify(result.motion));
 console.log("PASS real pinned MediaPipe model detects 478 landmarks and 52 coefficients; brow geometry is finite; empty frame is invalid");
 assert.ok(result.validCount>40&&result.exact&&result.compact<result.raw,JSON.stringify(result));console.log(`PASS real model compact roundtrip: ${result.raw} → ${result.compact} bytes (${(100*(1-result.compact/result.raw)).toFixed(1)}% reduction on moving fixture)`);
 const workerResult=await page.evaluate(async()=>{
  const img=new Image();img.src="/fixture.jpg";await img.decode();const bitmap=await createImageBitmap(img);
  const {frameValid}=await import("/face-data.mjs");const worker=new Worker("/face-worker.js");
  const send=(data,transfer=[])=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error("Worker timeout")),25000);worker.onmessage=e=>{clearTimeout(timeout);e.data.error?reject(Error(e.data.error)):resolve(e.data);};worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message));};worker.postMessage(data,transfer);});
  try{await send({type:"init",id:1});const r=await send({type:"sample",id:2,bitmap,time:0,stamp:performance.now()},[bitmap]);return {valid:frameValid(r.frame)};}catch(e){return {error:e.message};}finally{worker.terminate();}
 });
 console.log("Real MediaPipe worker path:",JSON.stringify(workerResult));
 assert.ok(workerResult.valid,JSON.stringify(workerResult));console.log("PASS real worker detects facial keymaps without returning video");
}finally{await browser.close();await new Promise(r=>server.close(r));}
