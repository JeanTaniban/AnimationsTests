import assert from "node:assert/strict";
import {BLENDSHAPES,LANDMARKS,FRAME_BYTES,packFrame,frameValid,buildFaceBlob,decodeFaceBlob} from "../face-data.mjs";
const result=(jaw=.2)=>({faceLandmarks:[Array.from({length:LANDMARKS},()=>({x:.5,y:.6,z:-.1}))],faceBlendshapes:[{categories:BLENDSHAPES.map(categoryName=>({categoryName,score:categoryName==="jawOpen"?jaw:.1}))}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]});
assert.equal(BLENDSHAPES.length,52);
const a=packFrame(result(.2),0),b=packFrame(result(.8),100),gap=packFrame({},200),last=packFrame(result(.5),500);
assert.equal(a.byteLength,FRAME_BYTES);assert.ok(frameValid(a));assert.ok(!frameValid(gap));
const blob=buildFaceBlob([a,b,gap,last],.7),d=await decodeFaceBlob(blob);
assert.equal(d.meta.landmarks,478);assert.ok(Math.abs(d.at(.05).coeffs.jawOpen-.5)<.0001);assert.equal(d.at(.25),null);assert.equal(d.at(.45),null);assert.ok(Math.abs(d.at(.5).coeffs.jawOpen-.5)<.0001);assert.equal(d.at(.8),null);console.log("PASS facial format, quantization, interpolation and tracking loss");
assert.throws(()=>buildFaceBlob([gap],.3));assert.throws(()=>buildFaceBlob([b,a],.3));assert.throws(()=>buildFaceBlob([last],.1));await assert.rejects(decodeFaceBlob(new Blob(["video"])));assert.ok(!frameValid(packFrame({...result(),faceLandmarks:[[]]},0)));
console.log("PASS rejects invalid captures, timestamps and non-keypoint media");

const {compressFaceBlob,unpackFaceBlob,createFaceSegmenter,FACE_SEGMENT_MS,MAX_FRAMES,frameTime}=await import('../face-data.mjs');
// Non-static synthetic face with spatial detail, distinct coefficients and motion (not real user data).
function motion(frame){const t=frame/30;const r=result(.5+.4*Math.sin(t*5));r.faceLandmarks[0]=r.faceLandmarks[0].map((p,i)=>({x:.5+.24*Math.sin(i*.17)+.02*Math.sin(t*2+i*.013)+.002*Math.sin(frame*.21+i*.37),y:.5+.28*Math.cos(i*.13)+.03*Math.sin(t*1.7+i*.07),z:.13*Math.sin(i*.09)+.007*Math.cos(t*2+i*.025)}));r.faceBlendshapes[0].categories.forEach((v,i)=>{v.score=.5+.4*Math.sin(t*3+i*.2);});r.facialTransformationMatrixes[0].data[12]=.02*Math.sin(t*2);return r;}
const raw=buildFaceBlob(Array.from({length:900},(_,i)=>packFrame(motion(i),i*1000/30)),30),zip=await compressFaceBlob(raw);
assert.ok(zip.size<raw.size*.8,`compression ${zip.size}/${raw.size}`);
assert.deepEqual(new Uint8Array(await (await unpackFaceBlob(zip)).arrayBuffer()),new Uint8Array(await raw.arrayBuffer()));
const z=await decodeFaceBlob(zip);assert.equal(z.meta.frameCount,900);assert.equal(z.meta.duration,30);assert.deepEqual(z.at(10.3),(await decodeFaceBlob(raw)).at(10.3));
console.log(`PASS lossless delta+gzip: ${raw.size} → ${zip.size} bytes (${(100*(1-zip.size/raw.size)).toFixed(1)}% reduction on synthetic motion), legacy raw decodes exactly`);
const truncated=zip.slice(0,zip.size-8);await assert.rejects(decodeFaceBlob(truncated));
const prefix=new Uint8Array(await zip.slice(0,12).arrayBuffer());new DataView(prefix.buffer).setUint32(8,9*1024*1024,true);await assert.rejects(decodeFaceBlob(new Blob([prefix,zip.slice(12)])));new DataView(prefix.buffer).setUint32(8,20,true);await assert.rejects(decodeFaceBlob(new Blob([prefix,zip.slice(12)])));
// Browser without gzip support keeps the valid legacy raw encoding.
const CS=globalThis.CompressionStream;globalThis.CompressionStream=undefined;try{assert.equal(await compressFaceBlob(raw),raw);}finally{globalThis.CompressionStream=CS;}
console.log('PASS bounded decompression rejects forged size, truncated payload and supports raw fallback');
const segmenter=createFaceSegmenter();let end=0,count=0,segments=0;async function verify(part){assert.equal(Math.round(part.start*1000),Math.round(end*1000));end=part.start+part.duration;assert.ok(part.duration<=30.001);assert.ok(part.blob);assert.ok(part.blob.size<=8*1024*1024);const d=await decodeFaceBlob(part.blob);assert.equal(d.meta.duration,part.duration);count+=d.meta.frameCount;segments++;}
// Five minutes at 30 FPS with varying frames and non-integer timestamps; only one small window buffered.
for(let i=0;i<9000;i++){for(const s of segmenter.push(packFrame(motion(i),i*1000/30)))await verify(s);assert.ok(segmenter.buffered<=901);}
for(const s of segmenter.finish(300))await verify(s);assert.equal(count,9000);assert.equal(segments,10);assert.equal(end,300);
console.log('PASS five-minute segmentation, all 9000 samples retained, contiguous exact timeline, bounded buffer');
const missing=createFaceSegmenter({maxMs:1000,maxFrames:3});const parts=[];for(const [t,f] of [[0,result()],[100,result()],[200,result()],[300,result()],[1000,{}],[1500,{}],[3000,result()],[3100,result()]])parts.push(...missing.push(packFrame(f,t)));parts.push(...missing.finish(3.2));
assert.deepEqual(parts.map(p=>[p.start,p.duration,!!p.blob]),[[0,.3,true],[.3,1,true],[1.3,1,false],[2.3,.9,true]].map(x=>x));
assert.equal(missing.buffered,0);assert.throws(()=>missing.push(packFrame(result(),3300)));
console.log('PASS segment frame-limit rollover, tracking-loss gap and final partial segment');
// Cross-language compatibility: exported raw bytes exactly match Python conversion of a compressed GitHub source.
const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{execFileSync}=await import('node:child_process');
const dir=await mkdtemp(join(tmpdir(),'sync-face-codec-'));try{const input=join(dir,'source.face'),output=join(dir,'raw.face');await writeFile(input,Buffer.from(await zip.arrayBuffer()));execFileSync('python3',['Sync-App/scripts/unpack-face.py',input,output]);assert.deepEqual(await readFile(output),Buffer.from(await raw.arrayBuffer()));assert.throws(()=>execFileSync('python3',['Sync-App/scripts/unpack-face.py',input,output],{stdio:'pipe'}));}finally{await rm(dir,{recursive:true,force:true});}
console.log('PASS Python CLI decodes exact quantized data and refuses overwriting an existing file');
const {faceRig}=await import('../face-preview.mjs');
const rig=coeffs=>faceRig({coeffs});const neutral=rig({}),happy=rig({mouthSmileLeft:1,mouthSmileRight:1,cheekSquintLeft:.7,cheekSquintRight:.7,jawOpen:.4}),angry=rig({browDownLeft:1,browDownRight:1,eyeSquintLeft:.7,eyeSquintRight:.7,mouthPressLeft:.8,mouthPressRight:.8,noseSneerLeft:.7,noseSneerRight:.7}),sad=rig({browInnerUp:1,mouthFrownLeft:1,mouthFrownRight:1}),surprise=rig({eyeWideLeft:1,eyeWideRight:1,browInnerUp:1,browOuterUpLeft:1,browOuterUpRight:1,jawOpen:1,mouthFunnel:.7}),wink=rig({eyeBlinkRight:1,eyeLookOutLeft:1,eyeLookInRight:1,mouthSmileLeft:1});
assert.ok(happy.width>neutral.width&&happy.sides.every(s=>s.corner<neutral.center)&&happy.eyes[0].aperture<neutral.eyes[0].aperture);assert.ok(angry.eyes.every(e=>e.inner>e.outer+10&&e.aperture<neutral.eyes[0].aperture)&&angry.opening<=neutral.opening);assert.ok(sad.eyes.every(e=>e.inner<e.outer-10)&&sad.sides.every(s=>s.corner>neutral.center));assert.ok(surprise.eyes.every(e=>e.aperture>neutral.eyes[0].aperture)&&surprise.opening>35);assert.equal(wink.eyes[0].aperture,0);assert.ok(wink.eyes[1].aperture>0&&wink.eyes.every(e=>e.gazeX>0)&&wink.sides[1].corner<wink.sides[0].corner);assert.ok(rig({mouthPucker:1}).width<neutral.width);
console.log('PASS expressive continuous rig: asymmetric wink/gaze/smile, anger brows, sadness, surprise and puckering');
