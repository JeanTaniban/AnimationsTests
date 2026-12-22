import {makeHeadOrigin} from "./face-head.mjs";
// Named calibration samples remain local. The compact numeric transform in each .face
// header is independent of actor name, and never modifies original frames.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),q=x=>Math.round(x*1000),uq=x=>x/1000;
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
export function summarizePose(frames,poseId){
 const valid=frames.filter(f=>f?.mouth&&Object.values(f.coeffs||{}).length===52);
 if(valid.length<3)throw Error("Repères des lèvres insuffisants. Mets ton visage face à la caméra.");
 const keys=Object.keys(valid[0].coeffs),mouth=Array.from({length:4},(_,i)=>median(valid.map(f=>f.mouth[i]))),coeffs=keys.map(k=>median(valid.map(f=>f.coeffs[k])));
 if(valid.some(f=>Math.abs(f.mouth[0]-mouth[0])>.075||Math.abs(f.mouth[1]-mouth[1])>.13))throw Error("La bouche a trop bougé. Garde la pose puis capture à nouveau.");
 const smile=median(valid.map(f=>((f.coeffs.mouthSmileLeft||0)+(f.coeffs.mouthSmileRight||0))/2));
 const features=valid.map(emoFeatures);
 if(["sad","angry","neutral"].includes(poseId)&&features[0].some((_,i)=>{const a=features.map(f=>f[i]).filter(Number.isFinite);return a.length>=3&&Math.max(...a)-Math.min(...a)>(i>=9?.065:.25);}))throw Error("L’expression a bougé : maintiens les sourcils et les lèvres stables, puis recapture.");
 const emotion=features[0].map((_,i)=>{const a=features.map(f=>f[i]).filter(Number.isFinite);return a.length>=3?median(a):null;});
 return {mouth,coeffs,smile,emotion,headOrigin:makeHeadOrigin(valid)};
}
const arr=(v,n,min,max)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isInteger(x)&&x>=min&&x<=max);
export function validSmileCalibration(a){return arr(a,6,0,1000)&&a.every((n,i)=>i===0||n>=a[i-1])&&a[5]-a[0]>=80;}
// Each row is [feature index, direction, low, high, weight] in signed
// thousandths (except index/direction). No setup images or landmarks saved.
const EMOTION_FEATURE_COUNT=11;
export function validEmotionCalibration(e){
 return !!e&&Object.keys(e).sort().join(",")==="anger,sadness"&&Object.values(e).every(rows=>Array.isArray(rows)&&rows.length<=EMOTION_FEATURE_COUNT&&new Set(rows.map(r=>r?.[0])).size===rows.length&&rows.every(r=>Array.isArray(r)&&r.length===5&&r.every(Number.isInteger)&&r[0]>=0&&r[0]<EMOTION_FEATURE_COUNT&&[-1,1].includes(r[1])&&r[2]>=-1500&&r[3]<=1500&&r[3]-r[2]>=8&&r[4]>0&&r[4]<=1000));
}
export function validCalibration(p){
 if(!p||typeof p!=="object"||![1,2,3].includes(p.v))return false;
 const expected=p.v===3?"base,emotion,geom,high,smile,v,vis":p.v===2?"base,geom,high,smile,v,vis":"base,geom,high,v,vis";
 return Object.keys(p).sort().join(",")===expected&&arr(p.base,52,0,1000)&&arr(p.high,52,0,1000)&&p.high.every((n,i)=>n>=p.base[i])&&arr(p.geom,4,0,2000)&&p.geom[1]-p.geom[0]>=25&&p.geom[3]-p.geom[2]>=20&&Array.isArray(p.vis)&&p.vis.length===VISEMES.length&&p.vis.every(a=>arr(a,4,-1500,2000))&&(p.v===1||validSmileCalibration(p.smile))&&(p.v!==3||validEmotionCalibration(p.emotion));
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
export function emotionQuality(model){
 return ["anger","sadness"].filter(k=>!model?.[k]?.length);
}
export function updateEmotionCalibration(profile,samples){
 if(!validCalibration(profile)||profile.v<2)throw Error("Une calibration complète avec les sourires est nécessaire.");
 if(EMOTION_SETUP_POSES.some(p=>!samples[p.id]))throw Error("Termine les poses de contrôle.");
 return {...profile,v:3,emotion:buildEmotionCalibration(samples)};
}
export function personalizedExpressions(frame,profile){
 if(profile?.v!==3)return {};
 const f=emoFeatures(frame),out={};
 for(const [name,rows] of Object.entries(profile.emotion)){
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
 const profile={v:3,base,high,smile:buildSmileCalibration(samples),emotion:buildEmotionCalibration(samples),geom:[closed,open,narrow,wide].map(q),vis:VISEMES.map(p=>samples[p.id].mouth.map(q))};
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
