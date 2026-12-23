import {makeHeadOrigin} from "./face-head.mjs";
// Named calibration samples remain local. The compact numeric transform in each .face
// header is independent of actor name, and never modifies original frames.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),q=x=>Math.round(x*1000)+0,uq=x=>x/1000;
const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2;};
const pose=(id,label,hint,group)=>({id,label,hint,group});
export const VISEMES=Object.freeze([
 pose("a","A","Ouvre largement la bouche, comme dans « papa ».","Lèvres"),
 pose("e","É / È","Prononce « été » et garde la forme des lèvres.","Lèvres"),
 pose("i","I","Étire les lèvres horizontalement, comme dans « lit ».","Lèvres"),
 pose("o","O","Arrondis les lèvres, comme dans « mot ».","Lèvres"),
 pose("u","U","Fais le U de « lune », lèvres avancées.","Lèvres"),
 pose("ou","OU","Fais le OU de « roue », lèvres serrées et rondes.","Lèvres"),
 pose("m","M / B / P","Ferme les deux lèvres, comme au début de « maman ».","Lèvres"),
 pose("l","L / LA","Tiens le L de « la », langue derrière les dents.","Lèvres"),
 pose("f","F / V","Dents du haut contre la lèvre inférieure, comme « feu ».","Lèvres"),
 pose("s","S / Z","Dents proches, comme « si ».","Lèvres"),
 pose("ch","CH / J","Lèvres légèrement avancées, comme « chat ».","Lèvres"),
]);
export const SMILE_POSES=Object.freeze([
 pose("smileSmall","Petit sourire","Relève légèrement les deux coins des lèvres, sans montrer les dents.","Sourires"),
 pose("smileShy","Sourire timide","Dessine un sourire discret, lèvres fermées, regard un peu baissé.","Sourires"),
 pose("smileClosed","Sourire moyen, lèvres fermées","Souris franchement sans ouvrir la bouche.","Sourires"),
 pose("smileHuge","Sourire exagéré","Souris au maximum, joues relevées et dents visibles.","Sourires")
]);
export const HEAD_POSES=Object.freeze([
 ["headPitchUp","Tête vers le haut","Lève le menton."],["headPitchDown","Tête vers le bas","Baisse le menton."],
 ["headYawLeft","Tête tournée à gauche","Tourne la tête vers ta gauche."],["headYawRight","Tête tournée à droite","Tourne la tête vers ta droite."],
 ["headRollLeft","Tête inclinée à gauche","Incline la tête vers ton épaule gauche."],["headRollRight","Tête inclinée à droite","Incline la tête vers ton épaule droite."],
 ["headMoveLeft","Déplacement à gauche","Décale la tête latéralement, sans la tourner."],["headMoveRight","Déplacement à droite","Décale la tête latéralement, sans la tourner."],
 ["headMoveUp","Déplacement vers le haut","Monte la tête, sans lever le menton."],["headMoveDown","Déplacement vers le bas","Descends la tête, sans baisser le menton."],
 ["headNear","Rapprochement","Avance vers la caméra."],["headFar","Éloignement","Recule par rapport à la caméra."]
].map(([id,label,hint])=>pose(id,label,hint,"Tête")));
export const REQUIRED_POSES=Object.freeze([
 pose("neutral","Visage neutre","Regarde devant toi, lèvres et yeux détendus.","Référence"),
 ...VISEMES,
 ...SMILE_POSES.slice(0,3),
 pose("happy","Joie","Grand sourire naturel, dents visibles.","Sourires"),
 SMILE_POSES[3],
 pose("sad","Tristesse","Relève l’intérieur des sourcils, laisse tomber leurs extrémités et les coins de la bouche. Garde la mâchoire détendue.","Expressions"),
 pose("angry","Colère","Rapproche et abaisse l’intérieur des sourcils, resserre le regard. Ne serre pas uniquement les lèvres.","Expressions"),
 pose("surprise","Surprise","Sourcils et yeux grand ouverts, bouche ouverte.","Expressions"),
 pose("disgust","Dégoût","Plisse le nez, relève la lèvre supérieure.","Expressions"),
 pose("fear","Peur","Écarquille les yeux, tends les lèvres.","Expressions"),
 pose("center","Regard au centre","Tête fixe, regarde droit devant.","Regard"),
 pose("up","Regard tout en haut","Tête fixe, yeux uniquement.","Regard"),
 pose("down","Regard tout en bas","Tête fixe, yeux uniquement.","Regard"),
 pose("left","Regard tout à gauche","Tête fixe, yeux uniquement.","Regard"),
 pose("right","Regard tout à droite","Tête fixe, yeux uniquement.","Regard"),
 pose("closed","Yeux fermés","Ferme les deux yeux sans serrer la mâchoire.","Regard"),
 pose("wide","Yeux grand ouverts","Ouvre les yeux au maximum.","Regard"),
 pose("normal","Yeux normaux","Regard droit, yeux ouverts naturellement.","Regard"),
]);
export const GRIMACES=Object.freeze([
 ["winkL","Clin d’œil gauche","Ferme seulement ton œil gauche."],["winkR","Clin d’œil droit","Ferme seulement ton œil droit."],["cheeks","Joues gonflées","Gonfle les deux joues."],
 ["kiss","Bisou","Avance et serre les lèvres."],["smirkL","Sourire à gauche","Relève uniquement le coin gauche de ta bouche."],["smirkR","Sourire à droite","Relève uniquement le coin droit de ta bouche."],
 ["squint","Yeux plissés","Plisse les deux yeux sans les fermer."],["jawL","Mâchoire à gauche","Décale la mâchoire doucement à gauche."],["jawR","Mâchoire à droite","Décale la mâchoire doucement à droite."],
 ["brows","Sourcils levés","Lève les sourcils, bouche fermée."],["nose","Nez plissé","Fronce le nez."],["stretch","Grimace étirée","Étire la bouche sans sourire."]
].map(([id,label,hint])=>pose(id,label,hint,"Grimaces")));
// The short upgrade preserves the user's previous lips/gaze/smile calibration.
export const EMOTION_SETUP_POSES=Object.freeze(["neutral","angry","sad","a","i","m","surprise","fear","happy","squint","disgust"].map(id=>[...REQUIRED_POSES,...GRIMACES].find(p=>p.id===id)));
export const SADNESS_SETUP_POSES=Object.freeze(["neutral","sad","angry","a","i","m","surprise","fear","happy","disgust"].map(id=>EMOTION_SETUP_POSES.find(p=>p.id===id)));
export const ALL_POSES=Object.freeze([...REQUIRED_POSES,...GRIMACES,...HEAD_POSES]);
export function setupPoses(random=Math.random){const pool=[...GRIMACES],extra=[];while(extra.length<6)extra.push(...pool.splice(Math.min(pool.length-1,Math.floor(random()*pool.length)),1));return [...REQUIRED_POSES,...extra];}
// Measurements along the eye axis and its perpendicular (independent of head roll and scale).
// MediaPipe inner lips 13/14, corners 61/291, outer lip height 0/17.
export function mouthGeometry(point){
 const a=point(33),b=point(263),dx=b[0]-a[0],dy=b[1]-a[1],scale=Math.hypot(dx,dy);
 if(!Number.isFinite(scale)||scale<.035)return null;
 const x=p=>(p[0]*dx+p[1]*dy)/scale,y=p=>(-p[0]*dy+p[1]*dx)/scale;
 const upper=point(13),lower=point(14),left=point(61),right=point(291);
 const gap=Math.abs(y(lower)-y(upper))/scale,width=Math.abs(x(right)-x(left))/scale,curve=((y(left)+y(right)-y(upper)-y(lower))/2)/scale;
 const height=Math.abs(y(point(17))-y(point(0)))/scale;
 if(![gap,width,curve,height].every(Number.isFinite)||width<.06||width>2||gap>1||height>1.5)return null;
 return [gap,width,curve,height];
}
// Inner vs outer brow slope along the eye axis perpendicular. Positive means
// inner brow lower than outer; negative means the characteristic sad brow.
export function browGeometry(point){
 const a=point(33),b=point(263),dx=b[0]-a[0],dy=b[1]-a[1],scale=Math.hypot(dx,dy);
 if(!Number.isFinite(scale)||scale<.035)return null;
 const x=p=>(p[0]*dx+p[1]*dy)/scale,y=p=>(-p[0]*dy+p[1]*dx)/scale;
 const pairs=[[107,70],[336,300]].map(([i,o])=>[point(i),point(o)]);
 if(pairs.some(([i,o])=>Math.abs(x(i)-x(o))/scale<.06))return null;
 const result=pairs.reduce((sum,[i,o])=>sum+(y(i)-y(o))/scale,0)/2;
 return Number.isFinite(result)&&Math.abs(result)<.6?result:null;
}
// Compact, observable features. The contrast terms distinguish inner brow
// raising from general brow raising, and furrowing from a worried expression.
const emoFeatures=f=>{
 const c=f.coeffs||{},v=k=>Number(c[k])||0,avg=k=>(v(k+"Left")+v(k+"Right"))/2;
 const down=avg("browDown"),inner=v("browInnerUp"),outer=avg("browOuterUp"),wide=avg("eyeWide");
 return [down,inner,avg("eyeSquint"),avg("mouthFrown"),avg("mouthPress"),avg("noseSneer"),
  inner-outer,down-inner,inner-.55*outer-.45*wide,Number.isFinite(f.mouth?.[2])?f.mouth[2]:null,Number.isFinite(f.brow)?f.brow:null];
};
// Independent measured actions, not canonical emotion directions. These
// descriptors include contextual actions so a stronger fear/surprise pose
// need not be mistaken for sadness. Never include jaw opening or viseme width.
const SAD_FEATURES=[
 ["Sourcils intérieurs",1,100,10],["Sourcils extérieurs",.6,100,10],["Froncement",.85,100,10],
 ["Yeux plissés",.65,120,14],["Yeux ouverts",.55,120,14],["Coins abaissés",1,80,10],
 ["Sourire",.7,120,14],["Lèvres serrées",.3,140,16],["Nez plissé",.3,140,16],
 ["Courbure des lèvres",.85,30,4],["Pente des sourcils",1,30,4]
];
const SAD_CONTROLS=["angry","a","i","m","surprise","fear","happy","squint","disgust"];
function sadnessFeatures(f){
 const v=k=>Number.isFinite(f.coeffs?.[k])?f.coeffs[k]:null,avg=k=>{const a=v(k+"Left"),b=v(k+"Right");return a===null||b===null?null:(a+b)/2;};
 return [v("browInnerUp"),avg("browOuterUp"),avg("browDown"),avg("eyeSquint"),avg("eyeWide"),avg("mouthFrown"),avg("mouthSmile"),avg("mouthPress"),avg("noseSneer"),Number.isFinite(f.mouth?.[2])?f.mouth[2]:null,Number.isFinite(f.brow)?f.brow:null];
}
function sadnessSummary(frames){
 const all=frames.map(sadnessFeatures);
 return SAD_FEATURES.map((_,i)=>{const a=all.map(f=>f[i]).filter(Number.isFinite);if(a.length<3)return null;const m=median(a);return [q(m),q(median(a.map(v=>Math.abs(v-m))))];});
}
export function summarizePose(frames,poseId){
 const valid=frames.filter(f=>f?.mouth&&Object.values(f.coeffs||{}).length===52);
 if(valid.length<3)throw Error("Repères des lèvres insuffisants. Mets ton visage face à la caméra.");
 const keys=Object.keys(valid[0].coeffs),mouth=Array.from({length:4},(_,i)=>median(valid.map(f=>f.mouth[i]))),coeffs=keys.map(k=>median(valid.map(f=>f.coeffs[k])));
 if(valid.some(f=>Math.abs(f.mouth[0]-mouth[0])>.075||Math.abs(f.mouth[1]-mouth[1])>.13))throw Error("La bouche a trop bougé. Garde la pose puis capture à nouveau.");
 const smile=median(valid.map(f=>((f.coeffs.mouthSmileLeft||0)+(f.coeffs.mouthSmileRight||0))/2));
 const features=valid.map(emoFeatures);
 if(["sad","angry","neutral"].includes(poseId)&&features[0].some((_,i)=>{const a=features.map(f=>f[i]).filter(Number.isFinite);return a.length>=3&&Math.max(...a)-Math.min(...a)>(i>=9?.065:.25);}))throw Error("L’expression a bougé : maintiens les sourcils et les lèvres stables, puis recapture.");
 const emotion=features[0].map((_,i)=>{const a=features.map(f=>f[i]).filter(Number.isFinite);return a.length>=3?median(a):null;});
 return {mouth,coeffs,smile,emotion,sadness:sadnessSummary(valid),headOrigin:makeHeadOrigin(valid)};
}
const arr=(v,n,min,max)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isInteger(x)&&x>=min&&x<=max);
export function validSmileCalibration(a){return arr(a,6,0,1000)&&a.every((n,i)=>i===0||n>=a[i-1])&&a[5]-a[0]>=80;}
// Each row is [feature index, direction, low, high, weight] in signed
// thousandths (except index/direction). No setup images or landmarks saved.
const EMOTION_FEATURE_COUNT=11;
const validEmotionRows=rows=>Array.isArray(rows)&&rows.length<=EMOTION_FEATURE_COUNT&&new Set(rows.map(r=>r?.[0])).size===rows.length&&rows.every(r=>Array.isArray(r)&&r.length===5&&r.every(Number.isInteger)&&r[0]>=0&&r[0]<EMOTION_FEATURE_COUNT&&[-1,1].includes(r[1])&&r[2]>=-1500&&r[3]<=1500&&r[3]-r[2]>=8&&r[4]>0&&r[4]<=1000);
export function validEmotionCalibration(e){
 return !!e&&Object.keys(e).sort().join(",")==="anger,sadness"&&Object.values(e).every(validEmotionRows);
}
// Joint sadness model: normalized neutral-to-target actions and the maximum
// *combined* response among control poses, in thousandths. No raw landmarks.
export function validSadnessModel(m){
 return !!m&&Object.keys(m).sort().join(",")==="control,rows"&&Number.isInteger(m.control)&&m.control>=0&&m.control<=920&&validEmotionRows(m.rows)&&m.rows.length>0&&m.rows.every(r=>[1,3,6,8,9,10].includes(r[0]));
}
export function validCalibration(p){
 if(!p||typeof p!=="object"||![1,2,3,4,5].includes(p.v))return false;
 const expected=p.v===5?"base,emotion,geom,high,sadnessPose,smile,v,vis":p.v===4?"base,emotion,geom,high,sadnessModel,smile,v,vis":p.v===3?"base,emotion,geom,high,smile,v,vis":p.v===2?"base,geom,high,smile,v,vis":"base,geom,high,v,vis";
 return Object.keys(p).sort().join(",")===expected&&arr(p.base,52,0,1000)&&arr(p.high,52,0,1000)&&p.high.every((n,i)=>n>=p.base[i])&&arr(p.geom,4,0,2000)&&p.geom[1]-p.geom[0]>=25&&p.geom[3]-p.geom[2]>=20&&Array.isArray(p.vis)&&p.vis.length===VISEMES.length&&p.vis.every(a=>arr(a,4,-1500,2000))&&(p.v===1||validSmileCalibration(p.smile))&&(p.v<3||validEmotionCalibration(p.emotion))&&(p.v!==4||validSadnessModel(p.sadnessModel))&&(p.v!==5||validSadnessPose(p.sadnessPose));
}
const smileIds=["neutral","smileSmall","smileShy","smileClosed","happy","smileHuge"],smileTargets=[0,.24,.37,.55,.78,1];
// Pool-adjacent-violators: ambiguous or inverted intermediate samples are
// merged rather than making an artificial discontinuity or requiring six
// mathematically distinct poses. Neutral and maximum remain fixed.
export function buildSmileCalibration(samples){
 const a=smileIds.map(id=>q(samples[id]?.smile));
 if(a.some(n=>!Number.isInteger(n)||n<0||n>1000))throw Error("Sourires incomplets.");
 const lo=a[0],hi=Math.max(...a.slice(1));if(hi-lo<80)throw Error("Le sourire maximal est trop proche du visage neutre. Reprends le neutre et le sourire exagéré.");
 const groups=[];
 for(const n of a.slice(1,-1)){groups.push({sum:clamp(n,lo,hi),count:1});while(groups.length>1){const b=groups.at(-1),a=groups.at(-2);if(a.sum/a.count<=b.sum/b.count)break;groups.splice(-2,2,{sum:a.sum+b.sum,count:a.count+b.count});}}
 return [lo,...groups.flatMap(g=>Array(g.count).fill(Math.round(g.sum/g.count))),hi];
}
export function smileIntensity(score,anchors){
 if(!validSmileCalibration(anchors))return clamp(score);
 const x=score*1000;if(x<=anchors[0])return 0;if(x>=anchors[5])return 1;
 const points=[];for(let i=0;i<anchors.length;i++){const last=points.at(-1);if(last?.x===anchors[i]){last.total+=smileTargets[i];last.count++;}else points.push({x:anchors[i],total:smileTargets[i],count:1});}
 const y=(p,i)=>i===0?0:i===points.length-1?1:p.total/p.count;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(x<=b.x){const t=(x-a.x)/(b.x-a.x);return y(a,i-1)+(y(b,i)-y(a,i-1))*t;}}
 return 1;
}
// Prefer cues specific to the target, learned against every other captured
// pose. Speech-related cues get low weight; distinct weak actions can still
// reach full strength, rather than being suppressed by the old .18 range floor.
const emotionSpecs={
 anger:{id:"angry",cues:[[0,1,1],[7,1,1],[2,1,.65],[4,1,.25],[5,1,.35],[10,1,1]]},
 sadness:{id:"sad",cues:[[1,1,.75],[3,1,1],[6,1,1],[8,1,1],[9,1,.65],[10,-1,1]]}
};
export function buildEmotionCalibration(samples){
 const model={};
 for(const [name,{id,cues}] of Object.entries(emotionSpecs)){
  const positive=samples[id]?.emotion,neutral=samples.neutral?.emotion;
  const negatives=Object.entries(samples).filter(([key])=>key!==id).map(([,s])=>s.emotion).filter(Boolean);
  model[name]=[];
  if(!positive||!neutral)continue;
  for(const [i,direction,importance] of cues){
   if(!Number.isFinite(positive[i])||!Number.isFinite(neutral[i]))continue;
   const hi=direction*positive[i],others=negatives.map(f=>f[i]).filter(Number.isFinite).map(v=>direction*v);
   const contrast=hi-Math.max(direction*neutral[i],...others),floor=i>=9?.012:.028;
   if(contrast<floor)continue;
   const low=hi-contrast*.82,weight=clamp(importance*Math.sqrt(contrast/(i>=9?.06:.16)),.05,1);
   model[name].push([i,direction,q(low),q(hi),q(weight)]);
  }
 }
 if(!validEmotionCalibration(model))throw Error("Calibration des expressions invalide.");
 return model;
}
export function emotionQuality(model,sadnessModel,sadnessPose){
 return ["anger","sadness"].filter(k=>!model?.[k]?.length&&!(k==="sadness"&&(validSadnessModel(sadnessModel)||validSadnessPose(sadnessPose))));
}
// Normalized activation of the target direction. A missing live feature
// contributes zero rather than artificially increasing the surviving weights.
// Missing control measurements are conservatively counted as positive.
function jointActivation(features,rows,missing=0){
 let total=0,weight=0;
 for(const [i,direction,lo,hi,w] of rows){
  const v=features[i],t=Number.isFinite(v)?clamp((direction*v*1000-lo)/(hi-lo)):missing;
  total+=w*t;weight+=w;
 }
 return weight?total/weight:0;
}
export function buildSadnessModel(samples){
 const positive=samples.sad?.emotion,neutral=samples.neutral?.emotion;
 const controls=Object.entries(samples).filter(([id])=>id!=="sad").map(([,s])=>s.emotion).filter(Boolean);
 if(!positive||!neutral||controls.length<8)return null;
 const rows=[];
 for(const [i,direction,importance] of emotionSpecs.sadness.cues){
  if(!Number.isFinite(positive[i])||!Number.isFinite(neutral[i]))continue;
  const lo=q(direction*neutral[i]),hi=q(direction*positive[i]),span=hi-lo;
  if(span<(i>=9?12:28))continue;
  // Prefer actions that are usually absent from the control poses, but
  // permit co-activation patterns when each action alone is ambiguous.
  const mean=controls.reduce((v,f)=>v+(Number.isFinite(f[i])?clamp((direction*f[i]*1000-lo)/span):1),0)/controls.length;
  const weight=q(clamp(importance*Math.sqrt(span/(i>=9?60:160))*(.2+.8*(1-mean)),.05,1));
  rows.push([i,direction,lo,hi,weight]);
 }
 if(!rows.length)return null;
 const control=Math.ceil(1000*Math.max(...controls.map(f=>jointActivation(f,rows,1))));
 const model={rows,control};
 return validSadnessModel(model)?model:null;
}
// V5: signed measured changes from the person's neutral face. A row is
// [descriptor, neutral, target, distanceScale, activationWeight]. Context-only
// rows (weight=0) are useful to distinguish other expressions but do not
// affect the neutral→target activation. The bounded controls are numeric
// prototypes, not images, and overlap never invalidates the target.
const validAnchor=x=>Number.isInteger(x)&&x>=-1000&&x<=1000;
export function validSadnessPose(m){
 if(!m||Object.keys(m).sort().join(",")!=="controls,rows"||!Array.isArray(m.rows)||m.rows.length>11||!m.rows.length||!Array.isArray(m.controls)||m.controls.length>SAD_CONTROLS.length)return false;
 const seen=new Set();
 for(const r of m.rows){
  if(!Array.isArray(r)||r.length!==5||!r.every(Number.isInteger))return false;
  const [i,n,t,scale,w]=r;
  if(i<0||i>=11||seen.has(i)||!validAnchor(n)||!validAnchor(t)||scale<1||scale>2000||w<0||w>1000||(w>0&&(Math.abs(t-n)<SAD_FEATURES[i][3]||scale<Math.abs(t-n))))return false;seen.add(i);
 }
 return m.rows.some(r=>r[4]>0)&&new Set(m.controls.map(r=>r?.[0])).size===m.controls.length&&m.controls.every(c=>Array.isArray(c)&&c.length===2&&Number.isInteger(c[0])&&c[0]>=0&&c[0]<SAD_CONTROLS.length&&Array.isArray(c[1])&&c[1].length===m.rows.length&&c[1].every(v=>v===null||validAnchor(v)));
}
export function buildSadnessPose(samples){
 const n=samples.neutral?.sadness,t=samples.sad?.sadness;if(!n||!t)return null;
 const rows=[];
 for(let i=0;i<SAD_FEATURES.length;i++){
  const a=n[i],b=t[i];if(!a||!b||!validAnchor(a[0])||!validAnchor(b[0]))continue;
  const [,importance,typical,floor]=SAD_FEATURES[i],span=Math.abs(b[0]-a[0]),noise=Math.max(a[1]||0,b[1]||0),threshold=Math.max(floor,noise*3+2);
  const w=span>=threshold?q(clamp(importance*Math.sqrt(span/typical)*span/(span+2*noise),.06,1)):0;
  rows.push([i,a[0],b[0],Math.max(typical,span,noise*3),w]);
 }
 const controls=SAD_CONTROLS.flatMap((id,i)=>samples[id]?.sadness?[[i,rows.map(r=>samples[id].sadness[r[0]]?.[0]??null)]]:[]);
 const m={rows,controls};return validSadnessPose(m)?m:null;
}
// Distance to an anchor across common descriptors, with finite coverage.
// Scale by typical variations as well as actor amplitude, so tiny movement
// in a descriptor cannot produce an enormous distance. Missing observations
// never increase the activation by renormalizing it.
function anchorDistance(m,values,anchor){
 let sum=0,weight=0,available=0;
 m.rows.forEach(([i,n,t,scale,w],j)=>{
  const importance=SAD_FEATURES[i][1],v=values[j],a=anchor[j];
  const k=Math.max(.35*importance,w/1000);weight+=k;
  if(!Number.isFinite(v)||!Number.isFinite(a))return;
  available+=k;sum+=k*Math.min(9,((v-a)/scale)**2);
 });
 return available>=.55*weight?Math.sqrt(sum/available):Infinity;
}
function sadnessPoseResult(m,values){
 let sum=0,weight=0,seen=0;
 m.rows.forEach(([i,n,t,scale,w],j)=>{
  if(!w)return;weight+=w;if(!Number.isFinite(values[j]))return;
  seen+=w;sum+=w*clamp((values[j]-n)/(t-n),0,1.15);
 });
 if(seen<.5*weight)return {score:0,match:null,overlap:[],distance:null};
 const target=m.rows.map(r=>r[2]),d=anchorDistance(m,values,target);
 const overlap=[];let closest=null,closestDistance=Infinity,penalty=0;
 for(const [id,a] of m.controls){
  const separation=anchorDistance(m,target,a),dist=anchorDistance(m,values,a);
  if(separation<.40){overlap.push(id);continue;} // impossible/unsafe to separate a nearly identical pose
  if(dist<closestDistance){closest=id;closestDistance=dist;}
  if(Number.isFinite(dist)&&Number.isFinite(d)){
   // Never veto the actual recorded target. Attenuation increases only
   // if a clearly differentiated control is much nearer than the target.
   penalty=Math.max(penalty,smooth((d-.30)/.45)*smooth((d-dist-.12)/.40));
  }
 }
 const score=smooth((sum/weight-.09)/.70)*(1-.98*penalty);
 return {score,match:closest!==null&&closestDistance+.12<d?SAD_CONTROLS[closest]:null,overlap:overlap.map(i=>SAD_CONTROLS[i]),distance:Number.isFinite(d)?d:null};
}
export function sadnessDiagnostics(profile,frame=null,sample=null){
 const m=profile?.sadnessPose;if(!validSadnessPose(m))return null;
 const f=frame?sadnessFeatures(frame):null;
 const values=m.rows.map(r=>sample?sample.sadness?.[r[0]]?.[0]??null:f&&Number.isFinite(f[r[0]])?f[r[0]]*1000:null);
 const target=m.rows.map(r=>r[2]),reference=sadnessPoseResult(m,target);
 const live=frame||sample?sadnessPoseResult(m,values):null;
 const strongest=m.rows.filter(r=>r[4]>0).sort((a,b)=>b[4]-a[4]).slice(0,3).map(r=>SAD_FEATURES[r[0]][0]);
 return {reference:reference.score,live:live?.score??null,match:live?.match??null,overlap:reference.overlap,strongest,controlCount:m.controls.length};
}
function withEmotionModels(profile,samples,preserveAnger=false){
 const emotion=buildEmotionCalibration(samples),sadnessModel=buildSadnessModel(samples),sadnessPose=buildSadnessPose(samples);
 if(preserveAnger)emotion.anger=profile.emotion?.anger||[];
 const {sadnessModel:previous,sadnessPose:prior,...base}=profile;
 // Keep V3 legacy signatures for earlier readers; V5 is the authority for
 // sadness, never merged with the old maximum-threshold formula.
 if(sadnessPose)return {...base,v:5,emotion,sadnessPose};
 return sadnessModel?{...base,v:4,emotion,sadnessModel}:{...base,v:3,emotion};
}
export function updateEmotionCalibration(profile,samples,{preserveAnger=false}={}){
 if(!validCalibration(profile)||profile.v<2)throw Error("Une calibration complète avec les sourires est nécessaire.");
 const required=preserveAnger?SADNESS_SETUP_POSES.slice(0,2):EMOTION_SETUP_POSES;
 if(required.some(p=>!samples[p.id]))throw Error("Termine les poses nécessaires.");
 return withEmotionModels(profile,samples,preserveAnger);
}
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
// V0.26 stored low=high-.82*(high-controlMax). Recover the control
// boundary (with a 2 milliunit quantization guard) and saturate well before
// the exact calibration median. A distinct eyebrow OR lip cue is sufficient;
// do not let an absent secondary cue dilute the expression to near zero.
function sadnessScore(features,rows){
 let best=0,total=0,weight=0;
 for(const [i,direction,low,high,w] of rows){
  if(!Number.isFinite(features[i]))continue;
  const control=high-(high-low)/.82,begin=control+2,end=control+.45*(high-control);
  const score=smooth((direction*features[i]*1000-begin)/Math.max(1,end-begin));
  best=Math.max(best,score);total+=w*score;weight+=w;
 }
 return weight?best*.95+.05*(total/weight):undefined;
}
export function personalizedExpressions(frame,profile){
 if(![3,4,5].includes(profile?.v))return {};
 const f=emoFeatures(frame),out={};
 for(const [name,rows] of Object.entries(profile.emotion)){
  if(name==="sadness"){
   if(profile.v===5&&validSadnessPose(profile.sadnessPose)){
    const features=sadnessFeatures(frame),m=profile.sadnessPose;
    out[name]=sadnessPoseResult(m,m.rows.map(r=>Number.isFinite(features[r[0]])?features[r[0]]*1000:null)).score;continue;
   }
   const score=sadnessScore(f,rows);
   if(score!==undefined)out[name]=score;
   if(profile.v===4&&validSadnessModel(profile.sadnessModel)){
    const {rows:joint,control}=profile.sadnessModel,negative=control/1000,begin=negative+.002,end=negative+.45*(1-negative);
    const combined=smooth((jointActivation(f,joint)-begin)/(end-begin));
    out[name]=Math.max(out[name]??0,combined);
   }
   continue;
  }
  let total=0,weight=0;
  for(const [i,direction,low,high,w] of rows){
   if(!Number.isFinite(f[i]))continue;
   const t=clamp((direction*f[i]*1000-low)/(high-low));
   // Smooth onset with no temporal lag. Large discordant cues do not
   // force a named emotion if the other calibrated actions are absent.
   total+=w*t*t*(3-2*t);weight+=w;
  }
  if(weight)out[name]=total/weight;
 }
 return out;
}
export function buildCalibration(samples){
 if(REQUIRED_POSES.some(p=>!samples[p.id])||Object.keys(samples).length<REQUIRED_POSES.length+6)throw Error("Termine toutes les poses avant de sauvegarder.");
 const values=Object.values(samples),neutral=samples.neutral,closed=samples.m.mouth[0],open=Math.max(samples.a.mouth[0],samples.surprise.mouth[0]),narrow=Math.min(samples.u.mouth[1],samples.ou.mouth[1],samples.o.mouth[1]),wide=Math.max(samples.i.mouth[1],samples.e.mouth[1],neutral.mouth[1]);
 if(open-closed<.025||wide-narrow<.02)throw Error("Les formes A/M ou I/OU sont trop proches. Reprends ces poses avec une articulation plus marquée.");
 const base=neutral.coeffs.map(q),high=neutral.coeffs.map((v,i)=>q(Math.max(v,...values.map(s=>s.coeffs[i]))));
 const profile=withEmotionModels({base,high,smile:buildSmileCalibration(samples),geom:[closed,open,narrow,wide].map(q),vis:VISEMES.map(p=>samples[p.id].mouth.map(q))},samples);
 if(!validCalibration(profile))throw Error("Calibration invalide. Reprends les poses.");return profile;
}
// A viseme is a visible pose, not phoneme recognition. These are continuous
// artistic parameters blended from the calibrated reference geometry.
const shape=(round,protrude,upperTeeth,lowerTeeth,tongue,tongueUp,bite,seal)=>Object.freeze({round,protrude,upperTeeth,lowerTeeth,tongue,tongueUp,bite,seal});
export const VISEME_STYLES=Object.freeze({
 a:shape(.12,0,.40,.08,.85,0,0,0),
 e:shape(.03,0,.88,.18,.22,0,0,0),
 i:shape(0,0,1,.65,.02,0,0,0),
 o:shape(.90,.32,.06,0,.32,0,0,0),
 u:shape(.80,.75,.03,0,.04,0,0,0),
 ou:shape(1,1,0,0,.02,0,0,0),
 m:shape(.06,.12,0,0,0,0,0,1),
 l:shape(.06,0,.62,.08,.9,1,0,0),
 f:shape(.06,0,1,.02,0,0,1,0),
 s:shape(.02,0,.94,1,0,0,0,0),
 ch:shape(.55,.45,.84,.48,.06,0,0,0)
});
const STYLE_KEYS=Object.keys(VISEME_STYLES.a);
function averageStyle(weights){
 const total=weights.reduce((a,b)=>a+b,0);if(total<=0)return null;
 return Object.fromEntries(STYLE_KEYS.map(k=>[k,weights.reduce((s,w,i)=>s+w*VISEME_STYLES[VISEMES[i].id][k],0)/total]));
}
export function visemeStyle(mouth,profile,coeffs={}){
 const [g,w,curve,height]=mouth,[g0,g1,w0,w1]=profile.geom.map(uq),dg=Math.max(.045,g1-g0),dw=Math.max(.035,w1-w0);
 // A sharper, normalized radial blend, with curvature and outer-lip shape.
 // Identical/ambiguous poses blend naturally; no forced discrete phoneme state.
 const weights=profile.vis.map(v=>{
  const [tg,tw,tc,th]=v.map(uq),dist=((g-tg)/dg)**2+((w-tw)/dw)**2+((curve-tc)/.14)**2*.36+((height-th)/.15)**2*.7;
  return Math.exp(-19*dist);
 });
 const influence=Math.max(...weights),style=averageStyle(weights);
 if(!style||influence<.015)return null;
 // Low confidence attenuates artistic approximations rather than adding invented
 // tongue/teeth motion. Blendshape rounding remains available as a fallback.
 const total=weights.reduce((a,b)=>a+b,0);return {...style,confidence:clamp(influence/.38),weights:weights.map(w=>w/total)};
}
export function calibrateFrame(frame,profile){
 if(!frame||!validCalibration(profile))return frame;
 const keys=Object.keys(frame.coeffs||{}),coeffs={};
 keys.forEach((k,i)=>{const b=uq(profile.base[i]),h=uq(profile.high[i]);coeffs[k]=i===0?frame.coeffs[k]:clamp((frame.coeffs[k]-b)/Math.max(.18,h-b));});
 if(profile.v>=2&&Number.isFinite(frame.coeffs.mouthSmileLeft)&&Number.isFinite(frame.coeffs.mouthSmileRight)){
  const intensity=smileIntensity((frame.coeffs.mouthSmileLeft+frame.coeffs.mouthSmileRight)/2,profile.smile);
  const limit=Math.min(intensity,1-intensity),asym=clamp((coeffs.mouthSmileLeft-coeffs.mouthSmileRight)/2,-limit,limit);
  coeffs.mouthSmileLeft=intensity+asym;coeffs.mouthSmileRight=intensity-asym;
 }
 let lips=null;
 if(frame.mouth){
  const [g,w,curve]=frame.mouth,[g0,g1,w0,w1]=profile.geom.map(uq);
  const open=clamp((g-g0-Math.min(.008,(g1-g0)*.05))/(g1-g0)),width=clamp((w-w0)/(w1-w0));
  const style=visemeStyle(frame.mouth,profile,coeffs);
  const fallback=clamp(((coeffs.mouthPucker||0)+(coeffs.mouthFunnel||0))/1.5);
  lips={open,width,round:style?style.round*style.confidence+fallback*(1-style.confidence):fallback,curve,style};
 }
 return {...frame,coeffs,lips,personalizedExpressions:personalizedExpressions(frame,profile)};
}

// A profile editor keeps the *local* pose summaries independently of the
// portable animation transform. Old profiles have only the latter; do not
// manufacture a pose from a derived threshold or require a full new setup.
export function editCalibrationPoses(profile,samples,changedIds){
 if(!validCalibration(profile))throw Error("Profil facial invalide.");
 const changed=new Set(changedIds),warnings=[];
 let next=structuredClone(profile);
 const complete=REQUIRED_POSES.every(p=>samples[p.id])&&GRIMACES.filter(p=>samples[p.id]).length>=6;
 // Preserve the unrelated historical calibration exactly for a sadness or
 // anger retouch. With only old derived settings, recapturing neutral as an
 // expression anchor must not shift the person's entire blendshape baseline.
 const general=[...changed].filter(id=>!["sad","angry"].includes(id)&&!(id==="neutral"&&(!complete||changed.has("sad"))));
 if(general.length){
  if(complete){
   const full=buildCalibration(samples);
   for(const k of ["base","high","geom","vis","smile"])next[k]=full[k];
   if(next.v===1)next.v=2;
  }else{
   const oldVis=next.vis.map(v=>[...v]);const geom=[...next.geom];
   // Viseme targets are available in every old profile, independently of
   // the original frame summaries.
   VISEMES.forEach((p,i)=>{if(changed.has(p.id)&&samples[p.id])next.vis[i]=samples[p.id].mouth.map(q);});
   const vis=id=>next.vis[VISEMES.findIndex(p=>p.id===id)],old=id=>oldVis[VISEMES.findIndex(p=>p.id===id)];
   if(changed.has("m"))geom[0]=vis("m")[0];
   if(changed.has("a")||changed.has("surprise")){
    const other=samples.surprise?q(samples.surprise.mouth[0]):Math.max(0,geom[1]===old("a")[0]?0:geom[1]);
    geom[1]=Math.max(vis("a")[0],other);
   }
   if(["u","ou","o"].some(id=>changed.has(id)))geom[2]=Math.min(...["u","ou","o"].map(id=>vis(id)[1]));
   if(["i","e","neutral"].some(id=>changed.has(id))){
    const neutral=samples.neutral?q(samples.neutral.mouth[1]):Math.max(0,geom[3]===Math.max(old("i")[1],old("e")[1])?0:geom[3]);
    geom[3]=Math.max(neutral,vis("i")[1],vis("e")[1]);
   }
   next.geom=geom;
   if(general.some(id=>smileIds.includes(id))&&next.v>=2){
    next.smile=buildSmileCalibration(Object.fromEntries(smileIds.map((id,i)=>[id,{smile:samples[id]?.smile??next.smile[i]/1000}])));
   }else if(next.v===1&&smileIds.every(id=>samples[id])){
    next.smile=buildSmileCalibration(samples);next.v=2;
   }
   // The old max has an unknown provenance. Retain it when only partial
   // samples exist, while allowing a newly captured stronger action to extend it.
   for(const id of general)if(samples[id])next.high=next.high.map((v,i)=>Math.max(v,q(samples[id].coeffs[i])));
  }
 }
 if(changed.has("angry")){
  if(next.v<2||!samples.neutral||!samples.angry)warnings.push("Colère : capture aussi le neutre pour actualiser la signature.");
  else{
   const anger=buildEmotionCalibration(samples).anger;
   if(anger.length){if(next.v===2){next.v=3;next.emotion={anger:[],sadness:[]};}next.emotion.anger=anger;}
   else warnings.push("Colère : signal trop proche des autres poses ; ancien réglage conservé.");
  }
 }
 if(changed.has("sad")||changed.has("neutral")||SAD_CONTROLS.some(id=>changed.has(id))){
  if(next.v>=2&&samples.neutral&&samples.sad){
   const model=buildSadnessPose(samples);
   if(model){
    const anger=next.emotion?.anger||[],sadness=buildEmotionCalibration(samples).sadness;
    const {sadnessModel,sadnessPose,...rest}=next;next={...rest,v:5,emotion:{anger,sadness},sadnessPose:model};
   }else warnings.push("Tristesse : aucun changement mesurable face au neutre ; ancien réglage conservé. Recapture les deux poses.");
  }else if(changed.has("sad")||changed.has("neutral")){
   warnings.push(next.v<2?"Ancien profil : capture les six sourires pour moderniser la calibration.":"Capture le neutre et la tristesse pour actualiser ce réglage ; les autres restent inchangés.");
  }
 }
 if(!validCalibration(next))throw Error("Les nouvelles références rendent les réglages incohérents. Reprends cette pose ; le profil précédent est conservé.");
 return {calibration:next,warnings};
}

// The tester has NO selected-pose argument. Its result is a measured
// similarity to the user's local reference summaries, not a probability.
export function recognizeCapturedPose(sample,samples){
 const ids=ALL_POSES.map(p=>p.id).filter(id=>samples[id]?.coeffs?.length===52&&samples[id]?.mouth?.length===4);
 if(!ids.length)return {best:null,alternatives:[],unknown:true,ambiguous:false,count:0};
 const refs=ids.map(id=>samples[id]),trackHead=ids.some(id=>HEAD_POSES.some(p=>p.id===id));
 const coefficientScales=Array.from({length:52},(_,i)=>clamp(Math.max(...refs.map(r=>r.coeffs[i]))-Math.min(...refs.map(r=>r.coeffs[i])),.035,.16));
 function distance(ref){
  const ds=[];
  for(let i=1;i<52;i++){
   if(i===25)continue; // jawOpen: measured lip gap is a better descriptor
   const a=sample.coeffs[i],b=ref.coeffs[i];if(Number.isFinite(a)&&Number.isFinite(b))ds.push(Math.min(4,Math.abs(a-b)/coefficientScales[i]));
  }
  for(const [i,scale] of [[0,.075],[1,.09],[2,.035],[3,.08]])ds.push(Math.min(4,Math.abs(sample.mouth[i]-ref.mouth[i])/scale));
  const brow=sample.sadness?.[10]?.[0],other=ref.sadness?.[10]?.[0];if(Number.isFinite(brow)&&Number.isFinite(other))ds.push(Math.min(4,Math.abs(brow-other)/35));
  if(trackHead&&sample.headOrigin?.length===6&&ref.headOrigin?.length===6){const depth=Math.max(5000,Math.abs(samples.neutral?.headOrigin?.[2]||ref.headOrigin[2])*.15);for(let i=0;i<6;i++)ds.push(Math.min(4,Math.abs(sample.headOrigin[i]-ref.headOrigin[i])/(i<3?depth:350)));}
  // A single asymmetric action (wink, gaze, etc.) must not disappear in
  // a mean over 52 mostly static coefficients.
  ds.sort((a,b)=>b-a);const top=ds.slice(0,5);
  return .72*top[0]+.28*Math.sqrt(top.reduce((s,x)=>s+x*x,0)/top.length);
 }
 const ranked=ids.map(id=>({id,distance:distance(samples[id])})).sort((a,b)=>a.distance-b.distance);
 const best=ranked[0],alternatives=ranked.slice(1).filter(r=>r.distance-best.distance<.10).slice(0,3);
 return {best:best.id,distance:best.distance,alternatives:alternatives.map(r=>r.id),unknown:best.distance>.85,ambiguous:alternatives.length>0,count:ids.length};
}
