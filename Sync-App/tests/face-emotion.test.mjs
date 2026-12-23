import assert from "node:assert/strict";
import {BLENDSHAPES,packFrame,unpackPreview,buildFaceBlob,compressFaceBlob,decodeFaceBlob,createFaceSegmenter} from "../face-data.mjs";
import {EMOTION_SETUP_POSES,buildEmotionCalibration,emotionQuality,personalizedExpressions,updateEmotionCalibration,validCalibration,validEmotionCalibration,summarizePose} from "../face-calibration.mjs";
import {faceRig} from "../face-preview.mjs";
import {buildAnimationBlob,decodeAnimationBlob,animationValues,RIG_CHANNELS} from "../face-animation.mjs";
const profile={v:2,base:BLENDSHAPES.map(()=>100),high:BLENDSHAPES.map(()=>850),geom:[0,250,300,800],vis:Array.from({length:11},()=>[60,550,0,100]),smile:[100,240,370,550,780,950]};
const sym=(key,n)=>({[key+"Left"]:n,[key+"Right"]:n});
const features={
 neutral:{}, angry:{...sym("browDown",.21),...sym("eyeSquint",.45),...sym("mouthPress",.45)},
 sad:{browInnerUp:.23,...sym("mouthFrown",.126)},
 a:{jawOpen:.8},i:{...sym("mouthStretch",.8),...sym("mouthSmile",.20)},m:{mouthClose:.9,...sym("mouthPress",.85)},
 surprise:{browInnerUp:.8,...sym("browOuterUp",.83),...sym("eyeWide",.9),jawOpen:.8},
 fear:{browInnerUp:.64,...sym("browDown",.16),...sym("browOuterUp",.65),...sym("eyeWide",.9),...sym("mouthStretch",.8)},
 happy:{...sym("mouthSmile",.78),...sym("eyeSquint",.33)},
 squint:{...sym("eyeSquint",.9),...sym("browDown",.14)},
 disgust:{...sym("noseSneer",.9),...sym("browDown",.16),...sym("mouthFrown",.12)}
};
function packed(id,t=0,{strength=1,actor=0,speech=null,geometry=true,onlyGeometry=false}={}){
 const x=.5,y=.64,scale=.35,p=Array.from({length:478},()=>({x,y,z:0})),point=(i,x,y)=>p[i]={x,y,z:0};
 const [gap,w]=({a:[.24,.62],i:[.03,.82],m:[0,.54]}[speech||id]||[.006,.55]);
 const slope=geometry?({angry:.070,sad:-.065}[id]||0)*strength:0;
 const curve=geometry?({sad:.042,angry:.008,a:.014,i:-.012}[speech||id]||0)*strength:0;
 point(33,x-scale/2,.42);point(263,x+scale/2,.42);
 point(61,x-scale*w/2,y+curve*scale);point(291,x+scale*w/2,y+curve*scale);
 point(13,x,y-gap*scale/2);point(14,x,y+gap*scale/2);point(0,x,y-(gap+.04)*scale/2);point(17,x,y+(gap+.04)*scale/2);
 point(70,.31,.34);point(107,.44,.34+slope*scale);point(300,.69,.34);point(336,.56,.34+slope*scale);
 const coeffs=BLENDSHAPES.map(categoryName=>{
  const base=actor?.18:.1,raw=onlyGeometry?base:features[id]?.[categoryName]??.1;
  let score=base+(raw-.1)*strength*(actor?.5:1);
  if(speech&&features[speech]?.[categoryName]!==undefined)score=Math.max(score,features[speech][categoryName]);
  return {categoryName,score};
 });
 return packFrame({faceLandmarks:[p],faceBlendshapes:[{categories:coeffs}],facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,-50,0,0,0,1]}]},t);
}
const f=(id,opts)=>unpackPreview(packed(id,0,opts));
const samples=opts=>Object.fromEntries(EMOTION_SETUP_POSES.map(p=>[p.id,summarizePose(Array.from({length:5},()=>f(p.id,opts)),p.id)]));
const a=updateEmotionCalibration(profile,samples()),b=updateEmotionCalibration(profile,samples({actor:1}));
assert.ok(validCalibration(a)&&validCalibration(b));assert.equal(a.v,5);assert.ok(a.sadnessPose);
const {emotion:discardEmotion,sadnessPose:discardJoint,...rest}=a;assert.deepEqual({...rest,v:2},profile);
assert.deepEqual(emotionQuality(a.emotion,a.sadnessModel,a.sadnessPose),[]);assert.deepEqual(emotionQuality(b.emotion,b.sadnessModel,b.sadnessPose),[]);assert.notDeepEqual(a.emotion,b.emotion);
for(const [p,options] of [[a,{}],[b,{actor:1}]]){
 const check=(id,k)=>faceRig(f(id,options),p).expression[k];
 assert.ok(check("angry","anger")>.97&&check("sad","sadness")>.97);
 assert.ok(check("angry","sadness")<.05&&check("sad","anger")<.05);
 for(const id of ["neutral","a","i","m","surprise","fear","happy","squint","disgust"])for(const k of ["anger","sadness"])assert.ok(check(id,k)<.05,id+" "+k+" "+check(id,k));
 for(const [id,k] of [["angry","anger"],["sad","sadness"]]){
  const values=[0,.25,.5,.75,1].map(strength=>faceRig(f(id,{...options,strength}),p).expression[k]);assert.ok(values.every((v,i)=>!i||v>=values[i-1]),JSON.stringify(values));assert.ok(values[0]<.05&&values.at(-1)>.97);
  const speaking=f(id,{...options,speech:"a"}),r=faceRig(speaking,p),legacy=faceRig(speaking,profile);
  assert.ok(r.expression[k]>.50,JSON.stringify(r.expression));assert.equal(r.jaw,legacy.jaw);assert.equal(r.opening,legacy.opening);assert.equal(r.width,legacy.width);
  if(k==="anger")assert.ok(r.eyes.every(e=>e.inner-e.outer>8));else assert.ok(r.eyes.every(e=>e.inner-e.outer< -10)&&r.sides.every(s=>s.corner>r.center+6));
 }
}
const geo=updateEmotionCalibration(profile,samples({onlyGeometry:true}));assert.deepEqual(emotionQuality(geo.emotion,geo.sadnessModel,geo.sadnessPose),[]);assert.ok(faceRig(f("sad",{onlyGeometry:true}),geo).expression.sadness>.95);assert.ok(faceRig(f("angry",{onlyGeometry:true}),geo).expression.anger>.95);
const indistinct=buildEmotionCalibration(samples({onlyGeometry:true,geometry:false}));assert.deepEqual(emotionQuality(indistinct),["anger","sadness"]);
assert.ok(validEmotionCalibration(indistinct));assert.ok(!validEmotionCalibration({anger:[[10,1,0,0,100]],sadness:[]}));
assert.throws(()=>summarizePose([f("neutral"),f("angry"),f("neutral"),f("angry"),f("neutral")],"angry"),/expression a bougé/);
assert.ok(faceRig(f("m"),profile).expression.anger<.1&&faceRig(f("squint"),profile).expression.anger<.1);
console.log("PASS actor-specific weak cues, 9 matched control poses, geometry-only expression, graded intensity, low-confidence rejection, lipsync invariance and legacy fallback");

const raw=buildFaceBlob([packed("angry"),packed("sad",100),packed("a",200),packFrame(null,300)],.4,a);
const compact=await compressFaceBlob(raw),decoded=await decodeFaceBlob(compact);
assert.deepEqual(decoded.meta.calibration,a);assert.ok(Math.abs(decoded.at(.05).brow-(decoded.at(0).brow+decoded.at(.1).brow)/2)<1e-10);
const {blob}=await buildAnimationBlob(decoded),rig=await decodeAnimationBlob(blob),get=(row,k)=>row[2+RIG_CHANNELS.indexOf(k)]/1000;
assert.deepEqual(rig.expressionCalibrated,{anger:true,sadness:true});assert.equal(rig.expressionAlgorithm,4);assert.equal(rig.version,2);
assert.deepEqual(rig.frames.map(r=>r.slice(0,2)),[[0,1],[100,1],[200,1],[300,0]]);
assert.ok(get(rig.frames[0],"expression.anger")>.97&&get(rig.frames[1],"expression.sadness")>.97&&get(rig.frames[2],"expression.anger")<.05);
for(const {timeMs,frame} of decoded.frames())if(frame)assert.deepEqual(rig.frames.find(r=>r[0]===timeMs).slice(2),animationValues(frame,a));
const seg=createFaceSegmenter({maxMs:100,profile:a}),parts=[...seg.push(packed("angry")),...seg.push(packed("sad",100)),...seg.finish(.2)];
for(const part of parts)assert.deepEqual((await decodeFaceBlob(part.blob)).meta.calibration,a);
const bytes=await raw.arrayBuffer(),n=new DataView(bytes).getUint32(8,true),header=JSON.parse(new TextDecoder().decode(bytes.slice(12,12+n)));
assert.equal(header.calibration.v,1);assert.deepEqual(header.smileCalibration,profile.smile);assert.deepEqual(header.emotionCalibration,a.emotion);assert.deepEqual(header.sadnessPose,a.sadnessPose);assert.ok(n<4096);
assert.ok(!JSON.stringify(header.emotionCalibration).includes("landmarks"));
console.log("PASS V5 embedded discriminants and reference sadness model, V1/V2 compatible header, interpolated geometry, exact rig/preview numerical channels and original timestamps across blocks");
