import assert from "node:assert/strict";
import {BLENDSHAPES,packFrame,unpackPreview,buildFaceBlob,decodeFaceBlob,compressFaceBlob,createFaceSegmenter} from "../face-data.mjs";
import {setupPoses,REQUIRED_POSES,summarizePose,buildCalibration,validCalibration,calibrateFrame} from "../face-calibration.mjs";
import {faceRig} from "../face-preview.mjs";
const poses=setupPoses(()=>.2);assert.equal(poses.length,REQUIRED_POSES.length+6);assert.equal(new Set(poses.map(p=>p.id)).size,poses.length);
const geometry={neutral:[.008,.55],a:[.25,.62],e:[.08,.7],i:[.03,.82],o:[.11,.42],u:[.035,.33],ou:[.045,.30],m:[0,.54],l:[.085,.56],f:[.015,.56],s:[.018,.68],ch:[.05,.45],surprise:[.28,.6]};
function frame(id,t=0,jaw=.9){
 const [gap,w]=geometry[id]||geometry.neutral,x=.5,y=.64,scale=.35,p=Array.from({length:478},()=>({x,y,z:0})),point=(i,x,y)=>p[i]={x,y,z:0};
 point(33,x-scale/2,.42);point(263,x+scale/2,.42);point(61,x-scale*w/2,y);point(291,x+scale*w/2,y);point(13,x,y-gap*scale/2);point(14,x,y+gap*scale/2);point(0,x,y-(gap+.04)*scale/2);point(17,x,y+(gap+.04)*scale/2);
 const smile={smileSmall:.25,smileShy:.35,smileClosed:.5,happy:.75,smileHuge:.95}[id]??.1;
 const coeffs=BLENDSHAPES.map(categoryName=>({categoryName,score:categoryName==="jawOpen"?jaw:categoryName.startsWith("mouthSmile")?smile:categoryName.startsWith("eyeBlink")&&id==="closed"?.9:categoryName.startsWith("browDown")&&id==="angry"?.8:.1}));
 return packFrame({faceLandmarks:[p],faceBlendshapes:[{categories:coeffs}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]},t);
}
const samples=Object.fromEntries(poses.map(p=>[p.id,summarizePose(Array.from({length:5},()=>unpackPreview(frame(p.id))))]));
const profile=buildCalibration(samples);assert.ok(validCalibration(profile));assert.throws(()=>buildCalibration({...samples,a:samples.m,surprise:samples.m}));assert.throws(()=>summarizePose([unpackPreview(frame("a")),unpackPreview(frame("m")),unpackPreview(frame("a"))]));
console.log("PASS guided poses, six distinct random gestures, robust median and rejection of degenerate calibration");
const m=faceRig(unpackPreview(frame("m")),profile),a=faceRig(unpackPreview(frame("a",0,.01)),profile),ou=faceRig(unpackPreview(frame("ou")),profile),i=faceRig(unpackPreview(frame("i")),profile);
assert.ok(m.opening<3&&a.opening>36&&i.width>ou.width+20&&ou.pucker>.5,JSON.stringify({m:m.opening,a:a.opening,ou:ou.width,i:i.width,pucker:ou.pucker}));
assert.ok(faceRig(unpackPreview(frame("closed")),profile).eyes.every(e=>e.aperture<3));
console.log("PASS lips geometry overrides contradictory blendshape, M closure, A aperture, I/OU distinction and calibrated blink");
const raw=buildFaceBlob([frame("m"),frame("a",100),frame("ou",200)],.3,profile),decoded=await decodeFaceBlob(await compressFaceBlob(raw));assert.deepEqual(decoded.meta.calibration,profile);assert.deepEqual(decoded.at(.1),unpackPreview(frame("a",100)));assert.deepEqual(faceRig(decoded.at(.1),decoded.meta.calibration),faceRig(unpackPreview(frame("a",100)),profile));assert.ok(!("name" in decoded.meta.calibration));assert.equal((await decodeFaceBlob(buildFaceBlob([frame("m")],.1))).meta.calibration,undefined);
const seg=createFaceSegmenter({maxMs:100,profile});let parts=[];parts.push(...seg.push(frame("m")));parts.push(...seg.push(frame("a",110)));parts.push(...seg.finish(.2));assert.equal(parts.length,2);for(const p of parts)assert.deepEqual((await decodeFaceBlob(p.blob)).meta.calibration,profile);
console.log("PASS portable bounded numeric profile in every segment, exact raw frame preserved, legacy compatible");

// A portable animation is a derived signal, not a second raw capture.
const {buildAnimationBlob,decodeAnimationBlob,RIG_CHANNELS,animationValues}=await import("../face-animation.mjs");
const source=buildFaceBlob([frame("m"),packFrame(null,50),frame("a",100),frame("ou",200)],.3,profile);
const src=await decodeFaceBlob(source),saved=await buildAnimationBlob(src),anim=await decodeAnimationBlob(saved.blob);
assert.deepEqual(anim.channels,RIG_CHANNELS);assert.equal(anim.calibrated,true);assert.equal(anim.duration,.3);
assert.deepEqual(anim.frames.map(r=>r.slice(0,2)),[[0,1],[50,0],[100,1],[200,1]]);
for(const {timeMs,frame:f} of src.frames())if(f)assert.deepEqual(anim.frames.find(r=>r[0]===timeMs).slice(2),animationValues(f,profile));
const val=(row,name)=>row[2+RIG_CHANNELS.indexOf(name)]/anim.scale;
assert.ok(val(anim.frames[0],"mouth.open")<.05&&val(anim.frames[2],"mouth.open")>.8&&val(anim.frames[3],"mouth.round")>.5);
assert.ok(val(anim.frames[0],"mouth.upperTeeth")===0&&val(anim.frames[0],"mouth.tongue")===0);
assert.ok(!JSON.stringify(anim).includes("landmarks")&&!JSON.stringify(anim).includes('"name"'));
const bad={...anim,frames:[[0,1,1001]]};await assert.rejects(()=>decodeAnimationBlob(new Blob([JSON.stringify(bad)])));
await assert.rejects(()=>decodeAnimationBlob(new Blob([JSON.stringify({...anim,frames:anim.frames.slice().reverse()})])));
const originalCompression=globalThis.CompressionStream;
try{globalThis.CompressionStream=undefined;const plain=await buildAnimationBlob(src);assert.equal(plain.extension,"json");assert.deepEqual(await decodeAnimationBlob(plain.blob),anim);}finally{globalThis.CompressionStream=originalCompression;}
const long=await decodeFaceBlob(buildFaceBlob(Array.from({length:900},(_,i)=>frame(["m","a","ou","i"][i%4],i*33)),30,profile)),compressed=await buildAnimationBlob(long),longAnim=await decodeAnimationBlob(compressed.blob);
assert.equal(longAnim.frames.length,900);assert.equal(longAnim.frames.at(-1)[0],899*33);assert.ok(compressed.blob.size<100*1024);
console.log("PASS portable animation format, exact source timestamps, validity gaps, calibrated channels, compressed + JSON fallback; 30 s example "+compressed.blob.size+" bytes");
const {mkdtemp,writeFile,rm}=await import("node:fs/promises"),{tmpdir}=await import("node:os"),{join}=await import("node:path"),{spawnSync}=await import("node:child_process");
const tmp=await mkdtemp(join(tmpdir(),"sync-rig-"));
try{
 const file=join(tmp,"sample."+saved.extension);await writeFile(file,Buffer.from(await saved.blob.arrayBuffer()));
 for(const t of [0,.05,.1,.15,.2]){
  const result=spawnSync("python3",["Sync-App/scripts/read-rig.py",file,String(t)],{encoding:"utf8"});assert.equal(result.status,0,result.stderr);
  const values=JSON.parse(result.stdout);if(t===.05){assert.equal(values,null);continue;}
  assert.equal(Object.keys(values).length,RIG_CHANNELS.length);
  const row=anim.frames.find(r=>r[0]===t*1000);
  if(row)for(const [i,name] of RIG_CHANNELS.entries())assert.equal(values[name],row[i+2]/anim.scale);
  else assert.ok(Math.abs(values["mouth.open"]-(val(anim.frames[2],"mouth.open")+val(anim.frames[3],"mouth.open"))/2)<1e-9);
 }
 console.log("PASS independent Python decoder and interpolated numerical animation sampling");
}finally{await rm(tmp,{recursive:true,force:true});}
const {smileIntensity,buildSmileCalibration}=await import("../face-calibration.mjs");
assert.equal(profile.v,3);assert.ok(validCalibration(profile));assert.ok(profile.smile.every((v,i)=>i===0||v>=profile.smile[i-1]));
const names=["neutral","smileSmall","smileShy","smileClosed","happy","smileHuge"],targets=[0,.24,.37,.55,.78,1];
for(const [i,name] of names.entries()){const f=unpackPreview(frame(name)),r=faceRig(f,profile);assert.ok(Math.abs(r.smile-targets[i])<.006,JSON.stringify({name,actual:r.smile,target:targets[i]}));}
const unordered={...samples,smileSmall:{...samples.smileSmall,smile:.5},smileShy:{...samples.smileShy,smile:.3}};
const pooled=buildSmileCalibration(unordered);assert.ok(pooled.every((v,i)=>i===0||v>=pooled[i-1]));for(let i=1;i<=100;i++)assert.ok(smileIntensity(i/100,pooled)>=smileIntensity((i-1)/100,pooled)-1e-10);
assert.throws(()=>buildSmileCalibration(Object.fromEntries(names.map(id=>[id,{smile:.1}]))));
const {smile,emotion,...legacy}=profile,legacyProfile={...legacy,v:1};assert.ok(validCalibration(legacyProfile));assert.equal((await decodeFaceBlob(buildFaceBlob([frame("m")],.1,legacyProfile))).meta.calibration.v,1);
const rawBytes=await raw.arrayBuffer(),header=JSON.parse(new TextDecoder().decode(rawBytes.slice(12,12+new DataView(rawBytes).getUint32(8,true))));assert.equal(header.calibration.v,1);assert.deepEqual(header.smileCalibration,profile.smile);assert.ok(validCalibration(header.calibration));assert.deepEqual(header.emotionCalibration,emotion);const v2={...legacy,v:2,smile};assert.deepEqual((await decodeFaceBlob(buildFaceBlob([frame("m")],.1,v2))).meta.calibration,v2);
const {RIG_CHANNELS_V1}=await import("../face-animation.mjs");
const oldRig={format:"SYNCRIG1",version:1,duration:anim.duration,scale:anim.scale,calibrated:true,channels:RIG_CHANNELS_V1,frames:anim.frames.map(r=>r.slice(0,r[1]?2+RIG_CHANNELS_V1.length:2))};
assert.deepEqual(await decodeAnimationBlob(new Blob([JSON.stringify(oldRig)])),oldRig);
assert.equal(anim.version,2);assert.equal(anim.smileCalibrated,true);assert.equal(anim.headReference,"camera");assert.ok(anim.channels.includes("head.pitch")&&anim.channels.includes("smile.intensity"));
console.log("PASS six actor-specific smile anchors, monotone ambiguous poses, legacy V1 profile and SYNCRIG1 compatibility");
