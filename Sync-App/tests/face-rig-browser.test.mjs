import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
const dir=resolve("Sync-App");
const server=createServer(async(req,res)=>{try{const path=resolve(dir,"."+new URL(req.url,"http://localhost").pathname);if(path===dir){res.setHeader("Content-Type","text/html");return res.end("<!doctype html><meta charset=utf-8><title>Facial rig reference sheet</title>");}if(!path.startsWith(dir+"/")||!path.endsWith(".mjs"))throw Error("path");res.setHeader("Content-Type","text/javascript");res.end(await readFile(path));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:["--no-sandbox"]});
try{
 const page=await browser.newPage({viewport:{width:1080,height:1000}});await page.goto("http://127.0.0.1:"+server.address().port);
 const result=await page.evaluate(async()=>{
  const {ALL_POSES}=await import("/face-calibration.mjs"),{drawFace,referencePose}=await import("/face-preview.mjs");
  document.body.style.cssText="margin:8px;background:#fff;display:grid;grid-template-columns:repeat(6,1fr);gap:8px;font:14px sans-serif;text-align:center";
  const signatures=[];
  for(const p of ALL_POSES){const box=document.createElement("div"),c=document.createElement("canvas");c.width=320;c.height=200;c.style.cssText="width:100%;background:#10222c;border-radius:8px";box.append(c,document.createTextNode(p.label));document.body.append(box);drawFace(c,referencePose(p.id),null,{closeUp:true});signatures.push(c.toDataURL());}
  const main=[];
  for(const id of ["neutral","headMoveRight","headMoveLeft","headMoveUp","headMoveDown","headNear"]){const box=document.createElement("div"),c=document.createElement("canvas");c.width=320;c.height=200;c.style.cssText="width:100%;background:#10222c;border-radius:8px";box.append(c,document.createTextNode("Corps · "+id));document.body.append(box);drawFace(c,referencePose(id));main.push(c);}
  const patch=c=>Array.from(c.getContext("2d").getImageData(55,145,16,19).data),tail=patch(main[0]),rightPatch=patch(main[2]); 
  return {unique:new Set(signatures).size,total:signatures.length,tailPresent:tail.some(v=>v>0),tailFixed:tail.every((v,i)=>v===rightPatch[i]),headMoved:main[0].toDataURL()!==main[2].toDataURL()};
 });
 assert.equal(result.total,54);assert.equal(result.unique,52);assert.ok(result.tailPresent&&result.tailFixed&&result.headMoved,JSON.stringify(result));
 if(process.env.FACE_RIG_SHEET)await page.screenshot({path:process.env.FACE_RIG_SHEET,fullPage:true});
 console.log("PASS 54 rendered Canvas references (52 unique including the three intentionally neutral references), anchored rear body and moving head");
}finally{await browser.close();await new Promise(r=>server.close(r));}
