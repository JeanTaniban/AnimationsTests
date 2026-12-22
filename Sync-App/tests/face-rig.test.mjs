import assert from "node:assert/strict";
import {ALL_POSES,VISEMES} from "../face-calibration.mjs";
import {faceRig,referencePose} from "../face-preview.mjs";
const rig=id=>faceRig(referencePose(id));
assert.equal(ALL_POSES.length,38);
assert.equal(new Set(ALL_POSES.map(p=>p.id)).size,38);
for(const p of ALL_POSES){
 const r=rig(p.id);assert.ok(Number.isFinite(r.opening)&&Number.isFinite(r.width));
 for(const n of [0,.25,.5,.75,1]){const v=faceRig(referencePose(p.id,n));assert.ok(v.opening>=1.3&&v.width>=9&&v.art.round>=0&&v.art.round<=1);}
}
assert.ok(rig("a").opening>40);assert.ok(rig("i").width>rig("e").width&&rig("e").width>rig("o").width);
assert.ok(rig("o").opening>rig("u").opening&&rig("ou").width<rig("u").width);
assert.ok(rig("m").opening<3&&rig("m").art.seal>.9&&rig("m").art.upperTeeth+rig("m").art.lowerTeeth+rig("m").art.tongue===0);
assert.ok(rig("l").art.tongueUp>.9&&rig("l").art.tongue>.8&&rig("f").art.bite>.9&&rig("s").art.lowerTeeth>.9);
assert.equal(new Set(VISEMES.map(p=>JSON.stringify([rig(p.id).opening,rig(p.id).width,rig(p.id).art]))).size,11);
assert.ok(rig("up").eyes.every(e=>e.gazeY< -12)&&rig("down").eyes.every(e=>e.gazeY>12));
assert.ok(rig("left").eyes.every(e=>e.gazeX>12)&&rig("right").eyes.every(e=>e.gazeX< -12));
assert.ok(rig("closed").eyes.every(e=>e.aperture===0)&&rig("wide").eyes.every(e=>e.aperture>rig("normal").eyes[0].aperture));
for(const [pose,channel] of [["happy","joy"],["sad","sadness"],["angry","anger"],["surprise","surprise"],["disgust","disgust"],["fear","fear"]])assert.ok(rig(pose).expression[channel]>.5,pose);
assert.ok(rig("winkL").eyes[1].aperture===0&&rig("winkR").eyes[0].aperture===0&&rig("cheeks").cheekPuff===1&&rig("jawL").shift>0&&rig("jawR").shift<0);
console.log("PASS 38 reference poses, 11 distinct visemes, teeth/tongue, gaze, asymmetric expressions and continuous interpolation");
