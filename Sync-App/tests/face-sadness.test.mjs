import assert from "node:assert/strict";
import {BLENDSHAPES,buildFaceBlob,packFrame,decodeFaceBlob,compressFaceBlob,unpackPreview} from "../face-data.mjs";
import {personalizedExpressions,validCalibration} from "../face-calibration.mjs";
import {faceRig} from "../face-preview.mjs";
import {buildAnimationBlob,decodeAnimationBlob,RIG_CHANNELS} from "../face-animation.mjs";
const profile={v:3,base:BLENDSHAPES.map(()=>100),high:BLENDSHAPES.map(()=>850),geom:[0,250,300,800],vis:Array.from({length:11},()=>[60,550,0,100]),smile:[100,240,370,550,780,950],emotion:{anger:[[0,1,300,450,700]],sadness:[[3,1,360,400,1000],[10,-1,50,100,800]]}};
assert.ok(validCalibration(profile));
function frame(frown,brow,down=.1){
 const coeffs=Object.fromEntries(BLENDSHAPES.map(k=>[k,.1]));
 for(const side of ["Left","Right"]){coeffs["mouthFrown"+side]=frown;coeffs["browDown"+side]=down;}
 return {coeffs,mouth:[.02,.55,.01,.06],brow,timeMs:0};
}
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const prior=(frown,brow)=>(1000*smooth((frown*1000-360)/40)+800*smooth((-brow*1000-50)/50))/1800;
const reference=frame(.4,-.1),repeat=frame(.369,-.045);
assert.ok(prior(.369,-.045)<.10,"reproduces old score near 10%");
assert.ok(personalizedExpressions(reference,profile).sadness>.99);
const enhanced=personalizedExpressions(repeat,profile).sadness;
assert.ok(enhanced>.80,"V3 same-expression repeat was "+enhanced);
for(const [frown,brow] of [[.1,0],[.351,-.039],[.21,-.03],[.15,null]])assert.equal(personalizedExpressions(frame(frown,brow),profile).sadness,0);
assert.ok(personalizedExpressions(frame(.355,-.039),profile).sadness<.05,"small control noise must stay low");
for(const n of [.1,.2,.3,.35,.36,.37,.38,.4,.7]){
 const f=frame(.369,-.045,n);const t=Math.max(0,Math.min(1,(n*1000-300)/150));assert.equal(personalizedExpressions(f,profile).anger,700*t*t*(3-2*t)/700);
}
let previous=0;
for(let n=.10;n<=.41;n+=.001){const score=personalizedExpressions(frame(n,-.045),profile).sadness;assert.ok(score>=previous-1e-10);previous=score;}
const r=faceRig(repeat,profile),n=faceRig({...repeat,coeffs:{...repeat.coeffs,mouthFrownLeft:.1,mouthFrownRight:.1},brow:0},profile);
assert.equal(r.jaw,n.jaw);assert.equal(r.width,n.width);assert.equal(r.opening,n.opening);
assert.ok(r.sides.every(s=>s.corner>r.center+6)&&r.eyes.every(e=>e.inner<e.outer));
console.log("PASS V0.26 sadness regression, same V3 profile: "+Math.round(prior(.369,-.045)*100)+"% → "+Math.round(enhanced*100)+"%; control poses inactive and anger exactly unchanged");

// A target whose individual actions appear more strongly in DIFFERENT
// control poses used to have no selected sadness cues at all. The joint
// activation separates the combination without suppressing a real action.
const {buildEmotionCalibration,buildSadnessModel,updateEmotionCalibration,emotionQuality,validSadnessModel,SADNESS_SETUP_POSES}=await import("../face-calibration.mjs");
const vector=(inner,frown)=>[.1,inner,.1,frown,.1,.1,inner-.1,.1-inner,inner-.1,0,0];
const poses=Object.fromEntries(SADNESS_SETUP_POSES.map(p=>[p.id,{emotion:vector(.1,.1)}]));
poses.sad={emotion:vector(.35,.35)};
poses.surprise={emotion:vector(.60,.1)};
poses.disgust={emotion:vector(.1,.60)};
assert.equal(buildEmotionCalibration(poses).sadness.length,0);
const joint=buildSadnessModel(poses);assert.ok(validSadnessModel(joint),JSON.stringify(joint));
const upgraded=updateEmotionCalibration(profile,poses,{preserveAnger:true});
assert.equal(upgraded.v,4);assert.deepEqual(upgraded.emotion.anger,profile.emotion.anger);assert.deepEqual(emotionQuality(upgraded.emotion,upgraded.sadnessModel),[]);
const {sadnessModel,emotion,...unchanged}=upgraded,{emotion:originalEmotion,...priorRest}=profile;
assert.deepEqual({...unchanged,v:3},priorRest);
const jointFrame=(inner,frown)=>{const f=frame(frown,0);f.coeffs.browInnerUp=inner;return f;};
for(const [inner,frown] of [[.1,.1],[.6,.1],[.1,.6]])assert.equal(personalizedExpressions(jointFrame(inner,frown),upgraded).sadness,0);
assert.ok(personalizedExpressions(jointFrame(.60,.12),upgraded).sadness<.15,"slightly perturbed control");
assert.ok(personalizedExpressions(jointFrame(.35,.35),upgraded).sadness>.99);
assert.ok(personalizedExpressions(jointFrame(.32,.32),upgraded).sadness>.85);
assert.ok(personalizedExpressions(jointFrame(.31,.28),upgraded).sadness>.55);
assert.ok(!validSadnessModel({...joint,control:990}));
assert.equal(buildSadnessModel({...poses,fear:poses.sad}),null,"indistinguishable reference must not train");
const point=Array.from({length:478},()=>({x:.5,y:.6,z:0}));point[33]={x:.3,y:.4,z:0};point[263]={x:.7,y:.4,z:0};point[61]={x:.4,y:.6,z:0};point[291]={x:.6,y:.6,z:0};
const packed=packFrame({faceLandmarks:[point],faceBlendshapes:[{categories:Object.entries(jointFrame(.32,.32).coeffs).map(([categoryName,score])=>({categoryName,score}))}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,-50,0,0,0,1]}]},0);
const blob=buildFaceBlob([packed],.2,upgraded),decoded=await decodeFaceBlob(await compressFaceBlob(blob));assert.deepEqual(decoded.meta.calibration,upgraded);
const raw=await blob.arrayBuffer(),nbytes=new DataView(raw).getUint32(8,true),header=JSON.parse(new TextDecoder().decode(raw.slice(12,12+nbytes)));assert.equal(header.calibration.v,1);assert.deepEqual(header.emotionCalibration,upgraded.emotion);assert.deepEqual(header.sadnessModel,joint);assert.ok(nbytes<4096);
const rig=await decodeAnimationBlob((await buildAnimationBlob(decoded)).blob);assert.ok(rig.expressionCalibrated.sadness&&rig.expressionAlgorithm===3);assert.ok(rig.frames[0][2+RIG_CHANNELS.indexOf("expression.sadness")]>=850);
const old=await decodeFaceBlob(buildFaceBlob([packed],.2,profile));assert.deepEqual(old.meta.calibration,profile);
console.log("PASS joint-only sadness pattern, matched control rejection, preserved anger/profile settings, V3/V4 header round-trip and rig export");
