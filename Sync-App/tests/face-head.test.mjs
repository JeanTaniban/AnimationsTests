import assert from "node:assert/strict";
import {measureHead,makeHeadOrigin,headMotion,HEAD_KEYS,NEUTRAL_HEAD,HEAD_RANGES,validHeadOrigin} from "../face-head.mjs";
import {BLENDSHAPES,packFrame,unpackPreview,buildFaceBlob,decodeFaceBlob,createFaceSegmenter} from "../face-data.mjs";
import {buildAnimationBlob,decodeAnimationBlob,animationValues,RIG_CHANNELS} from "../face-animation.mjs";
const near=(a,b,tol=.002)=>assert.ok(Math.abs(a-b)<tol,JSON.stringify({a,b,tol}));
// Camera-space R = Ry(yaw) Rx(pitch) Rz(-screen roll).
function matrix(x=0,y=0,z=-50,pitch=0,yaw=0,roll=0){
 const cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw),cr=Math.cos(-roll),sr=Math.sin(-roll);
 return [cy*cr+sy*sp*sr,-cy*sr+sy*sp*cr,sy*cp,x,cp*sr,cp*cr,-sp,-y,-sy*cr+cy*sp*sr,sy*sr+cy*sp*cr,cy*cp,z,0,0,0,1];
}
const args=[3,4,-43,.24,.31,.16],mat=matrix(...args);
for(const [i,n] of measureHead(mat).entries())near(n,args[i]);
const transposed=mat.map((_,i)=>mat[4*(i%4)+Math.floor(i/4)]);assert.deepEqual(measureHead(transposed),measureHead(mat));
assert.equal(measureHead(new Array(16).fill(0)),null);assert.equal(measureHead(mat.map((x,i)=>i===15?2:x)),null);
const origin=makeHeadOrigin([matrix(),matrix(),matrix(3,3,-45)].map(pose=>({pose})));assert.ok(validHeadOrigin(origin));assert.deepEqual(origin,[0,0,-50000,0,0,0]);assert.deepEqual(headMotion({pose:matrix()},origin),NEUTRAL_HEAD);
for(let axis=0;axis<6;axis++){const v=[0,0,-50,0,0,0];v[axis]+=[5,5,7.5,HEAD_RANGES.pitch/2,HEAD_RANGES.yaw/2,HEAD_RANGES.roll/2][axis];const h=headMotion({pose:matrix(...v)},origin);for(let i=0;i<6;i++)i===axis?near(h[HEAD_KEYS[i]],.494,.015):near(h[HEAD_KEYS[i]],0);}
assert.ok(headMotion({pose:matrix(-5,-5,-57.5,-.4,-.5,-.3)},origin).x<-.45);assert.ok(headMotion({pose:matrix(0,0,-70)},origin).z<-.99);
console.log("PASS rigid head matrix layout, signs, all six independent axes, stable neutral and bounded approach");
function packed(t,pose){
 const p=Array.from({length:478},()=>({x:.5,y:.5,z:0}));p[33]={x:.32,y:.42,z:0};p[263]={x:.68,y:.42,z:0};p[1]={x:.5,y:.55,z:-.05};p[61]={x:.40,y:.64,z:0};p[291]={x:.60,y:.64,z:0};p[13]={x:.50,y:.631,z:0};p[14]={x:.50,y:.649,z:0};p[0]={x:.5,y:.62,z:0};p[17]={x:.5,y:.66,z:0};
 return packFrame({faceLandmarks:[p],faceBlendshapes:[{categories:BLENDSHAPES.map(categoryName=>({categoryName,score:.15}))}],facialTransformationMatrixes:[{data:pose}]},t);
}
const segmenter=createFaceSegmenter({maxMs:100,headOrigin:origin}),parts=[];
parts.push(...segmenter.push(packed(0,matrix())),...segmenter.push(packed(50,matrix(2,1,-48,.1,.1,.1))),...segmenter.push(packed(100,matrix(2,1,-48,.1,.1,.1))),...segmenter.push(packed(150,matrix(5,3,-45,.25,.25,.25))),...segmenter.finish(.2));
assert.equal(parts.length,2);
const [a,b]=await Promise.all(parts.map(p=>decodeFaceBlob(p.blob)));assert.deepEqual(a.meta.headOrigin,origin);assert.deepEqual(b.meta.headOrigin,origin);
assert.deepEqual(headMotion(a.at(.05)),headMotion(b.at(0)));
assert.ok(headMotion(b.at(.025)).x>headMotion(b.at(0)).x&&headMotion(b.at(.025)).x<headMotion(b.at(.05)).x);
const bad=buildFaceBlob([packed(0,matrix())],.1,null,origin);await assert.rejects(async()=>decodeFaceBlob(new Blob([new Uint8Array(await bad.arrayBuffer()).slice(0,15)])));
assert.throws(()=>buildFaceBlob([packed(0,matrix())],.1,null,[1,2,3]));
const {blob}=await buildAnimationBlob(b),data=await decodeAnimationBlob(blob);assert.equal(data.format,"SYNCRIG2");assert.equal(data.headReference,"take");assert.equal(data.smileCalibrated,false);
for(const {timeMs,frame} of b.frames()){const row=data.frames.find(r=>r[0]===timeMs);assert.deepEqual(row.slice(2),animationValues(frame,b.meta.calibration));for(const k of HEAD_KEYS)near(row[2+RIG_CHANNELS.indexOf("head."+k)]/1000,headMotion(frame)[k],.001);}
const old=await decodeFaceBlob(buildFaceBlob([packed(0,matrix()),packed(25,matrix(2,1,-48,.1,.1,.1))],.1));assert.equal(old.meta.headOrigin,undefined);assert.ok(headMotion(old.at(.025)).pitch>0);
console.log("PASS immutable reference across blocks, interpolation, bounded header, old raw fallback and direct SYNCRIG2 head export");
