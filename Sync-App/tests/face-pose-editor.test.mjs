import assert from "node:assert/strict";
import {BLENDSHAPES,packFrame,unpackPreview,buildFaceBlob,decodeFaceBlob,compressFaceBlob} from "../face-data.mjs";
import {summarizePose,buildEmotionCalibration,buildSadnessModel,buildSadnessPose,validSadnessPose,validCalibration,editCalibrationPoses,recognizeCapturedPose,personalizedExpressions,sadnessDiagnostics} from "../face-calibration.mjs";
import {faceRig} from "../face-preview.mjs";
import {buildAnimationBlob,decodeAnimationBlob,RIG_CHANNELS} from "../face-animation.mjs";
const profile={v:3,base:BLENDSHAPES.map(()=>100),high:BLENDSHAPES.map(()=>850),geom:[0,250,300,800],vis:Array.from({length:11},()=>[60,550,0,100]),smile:[100,240,370,550,780,950],emotion:{anger:[[0,1,300,450,700]],sadness:[]}};
const sym=(key,n)=>({[key+"Left"]:n,[key+"Right"]:n});
function frame({inner=.10,outer=.1,frown=.1,down=.1,wide=.1,squint=.1,smile=.1,nose=.1,gap=.008,width=.55,curve=0,brow=0}={}){
 const x=.5,y=.64,scale=.35,p=Array.from({length:478},()=>({x,y,z:0})),point=(i,x,y)=>p[i]={x,y,z:0};
 point(33,x-scale/2,.42);point(263,x+scale/2,.42);point(61,x-scale*width/2,y+curve*scale);point(291,x+scale*width/2,y+curve*scale);
 point(13,x,y-gap*scale/2);point(14,x,y+gap*scale/2);point(0,x,y-(gap+.04)*scale/2);point(17,x,y+(gap+.04)*scale/2);
 point(70,.31,.34);point(107,.44,.34+brow*scale);point(300,.69,.34);point(336,.56,.34+brow*scale);
 const values={browInnerUp:inner,...sym("browOuterUp",outer),...sym("mouthFrown",frown),...sym("browDown",down),...sym("eyeWide",wide),...sym("eyeSquint",squint),...sym("mouthSmile",smile),...sym("noseSneer",nose)};
 return packFrame({faceLandmarks:[p],faceBlendshapes:[{categories:BLENDSHAPES.map(categoryName=>({categoryName,score:values[categoryName]??.1}))}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,-50,0,0,0,1]}]},0);
}
const neutral=frame(),sad=frame({inner:.135,outer:.16,frown:.085,wide:.07,brow:.014,curve:-.008}),repeat=frame({inner:.128,outer:.148,frown:.088,wide:.076,brow:.011,curve:-.006}),anger=frame({down:.65,brow:.10,squint:.4}),fear=sad,joy=frame({smile:.8,curve:-.04}),a=frame({gap:.24,width:.65});
const summary=b=>summarizePose(Array.from({length:5},()=>unpackPreview(b)));
const samples={neutral:summary(neutral),sad:summary(sad),fear:summary(fear),angry:summary(anger),happy:summary(joy),a:summary(a)};
assert.equal(buildEmotionCalibration(samples).sadness.length,0);
assert.equal(buildSadnessModel(samples),null);
const original=structuredClone(profile),result=editCalibrationPoses(profile,samples,["neutral","sad"]),p=result.calibration;
assert.equal(p.v,5);assert.ok(validCalibration(p)&&validSadnessPose(p.sadnessPose));assert.deepEqual(profile,original);
assert.equal(sadnessDiagnostics(p).reference,1);assert.ok(sadnessDiagnostics(p).overlap.includes("fear"));
assert.equal(personalizedExpressions(unpackPreview(neutral),p).sadness,0);
assert.equal(personalizedExpressions(unpackPreview(sad),p).sadness,1);
assert.ok(personalizedExpressions(unpackPreview(repeat),p).sadness>.85);
assert.ok(personalizedExpressions(unpackPreview(joy),p).sadness<.08);
for(const b of [neutral,sad,repeat,anger,joy,a]){
 const f=unpackPreview(b),before=faceRig(f,profile),after=faceRig(f,p);
 assert.equal(before.expression.anger,after.expression.anger);assert.equal(before.opening,after.opening);assert.equal(before.width,after.width);
}
const {emotion,sadnessPose,...rest}=p,{emotion:oldEmotion,...oldRest}=profile;
assert.deepEqual({...rest,v:3},oldRest);assert.deepEqual(emotion.anger,oldEmotion.anger);
const pair=editCalibrationPoses(profile,{neutral:samples.neutral,sad:samples.sad},["neutral","sad"]);assert.equal(pair.calibration.v,5);
const alone=editCalibrationPoses(profile,{sad:samples.sad},["sad"]);assert.deepEqual(alone.calibration,profile);assert.ok(alone.warnings.length);
const indistinct=editCalibrationPoses(profile,{neutral:samples.neutral,sad:samples.neutral},["neutral","sad"]);assert.deepEqual(indistinct.calibration,profile);assert.ok(indistinct.warnings.length);
assert.equal(buildSadnessPose({neutral:samples.neutral,sad:samples.neutral}),null);
console.log("PASS overlapping fear/target, old threshold model has zero lines, signed weak changes, exact 100% reference, repeated pose >85%, neutral 0%, prior anger/lipsync unchanged; no invented response for identical neutral");

// Change only a reference, and recognize the actual snapshot independently.
const changed={...samples,sad:summary(repeat)},retouch=editCalibrationPoses(p,changed,["sad"]);
for(const id of Object.keys(samples).filter(k=>k!=="sad"))assert.deepEqual(changed[id],samples[id]);
assert.equal(retouch.calibration.v,5);assert.notDeepEqual(retouch.calibration.sadnessPose,p.sadnessPose);assert.deepEqual(retouch.calibration.emotion.anger,p.emotion.anger);
const r=recognizeCapturedPose(summary(joy),samples);assert.equal(r.best,"happy");assert.ok(!r.unknown&&!r.ambiguous);
const tied=recognizeCapturedPose(summary(sad),samples);assert.ok(tied.ambiguous&&[tied.best,...tied.alternatives].includes("sad")&&[tied.best,...tied.alternatives].includes("fear"));
const unknown=recognizeCapturedPose(summary(frame({inner:.95,outer:.96,wide:.95})),samples);assert.ok(unknown.unknown);
const vis=editCalibrationPoses(profile,{a:summary(a)},["a"]);assert.deepEqual(vis.calibration.vis[0],samples.a.mouth.map(v=>Math.round(v*1000)));assert.deepEqual(vis.calibration.vis.slice(1),profile.vis.slice(1));
console.log("PASS selective edits, partial legacy migration, independent recognition, ambiguity and unknown");

const raw=buildFaceBlob([sad],.1,p),decoded=await decodeFaceBlob(await compressFaceBlob(raw));assert.deepEqual(decoded.meta.calibration,p);
const rig=await decodeAnimationBlob((await buildAnimationBlob(decoded)).blob);assert.equal(rig.expressionAlgorithm,4);assert.equal(rig.frames[0][2+RIG_CHANNELS.indexOf("expression.sadness")],1000);
const bytes=await raw.arrayBuffer(),n=new DataView(bytes).getUint32(8,true);assert.ok(n<4096);const header=JSON.parse(new TextDecoder().decode(bytes.slice(12,12+n)));assert.equal(header.calibration.v,1);assert.ok(!("samples" in header)&&!("samples" in header.calibration));assert.deepEqual(header.sadnessPose,p.sadnessPose);
assert.ok(!validSadnessPose({...p.sadnessPose,controls:Array(10).fill([0,[]])}));
console.log("PASS V5 numeric header, roundtrip, metadata validation, original timing and exact rig intensity");
