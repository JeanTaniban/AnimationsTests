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
export const REQUIRED_POSES=Object.freeze([
 pose("neutral","Visage neutre","Regarde devant toi, lèvres et yeux détendus.","Référence"),
 ...VISEMES,
 pose("happy","Joie","Grand sourire naturel.","Expressions"),
 pose("sad","Tristesse","Abaisse les coins de la bouche, relève le centre des sourcils.","Expressions"),
 pose("angry","Colère","Fronce les sourcils, resserre le regard.","Expressions"),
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
const GRIMACES=Object.freeze([
 ["winkL","Clin d’œil gauche","Ferme seulement ton œil gauche."],["winkR","Clin d’œil droit","Ferme seulement ton œil droit."],["cheeks","Joues gonflées","Gonfle les deux joues."],
 ["kiss","Bisou","Avance et serre les lèvres."],["smirkL","Sourire à gauche","Relève uniquement le coin gauche de ta bouche."],["smirkR","Sourire à droite","Relève uniquement le coin droit de ta bouche."],
 ["squint","Yeux plissés","Plisse les deux yeux sans les fermer."],["jawL","Mâchoire à gauche","Décale la mâchoire doucement à gauche."],["jawR","Mâchoire à droite","Décale la mâchoire doucement à droite."],
 ["brows","Sourcils levés","Lève les sourcils, bouche fermée."],["nose","Nez plissé","Fronce le nez."],["stretch","Grimace étirée","Étire la bouche sans sourire."]
].map(([id,label,hint])=>pose(id,label,hint,"Grimaces")));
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
export function summarizePose(frames){
 const valid=frames.filter(f=>f?.mouth&&Object.values(f.coeffs||{}).length===52);
 if(valid.length<3)throw Error("Repères des lèvres insuffisants. Mets ton visage face à la caméra.");
 const keys=Object.keys(valid[0].coeffs),mouth=Array.from({length:4},(_,i)=>median(valid.map(f=>f.mouth[i]))),coeffs=keys.map(k=>median(valid.map(f=>f.coeffs[k])));
 if(valid.some(f=>Math.abs(f.mouth[0]-mouth[0])>.075||Math.abs(f.mouth[1]-mouth[1])>.13))throw Error("La bouche a trop bougé. Garde la pose puis capture à nouveau.");
 return {mouth,coeffs};
}
const arr=(v,n,min,max)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isInteger(x)&&x>=min&&x<=max);
export function validCalibration(p){
 return !!p&&typeof p==="object"&&Object.keys(p).sort().join(",")==="base,geom,high,v,vis"&&p.v===1&&arr(p.base,52,0,1000)&&arr(p.high,52,0,1000)&&p.high.every((n,i)=>n>=p.base[i])&&arr(p.geom,4,0,2000)&&p.geom[1]-p.geom[0]>=25&&p.geom[3]-p.geom[2]>=20&&Array.isArray(p.vis)&&p.vis.length===VISEMES.length&&p.vis.every(a=>arr(a,4,-1500,2000));
}
export function buildCalibration(samples){
 if(REQUIRED_POSES.some(p=>!samples[p.id])||Object.keys(samples).length<REQUIRED_POSES.length+6)throw Error("Termine toutes les poses avant de sauvegarder.");
 const values=Object.values(samples),neutral=samples.neutral,closed=samples.m.mouth[0],open=Math.max(samples.a.mouth[0],samples.surprise.mouth[0]),narrow=Math.min(samples.u.mouth[1],samples.ou.mouth[1],samples.o.mouth[1]),wide=Math.max(samples.i.mouth[1],samples.e.mouth[1],neutral.mouth[1]);
 if(open-closed<.025||wide-narrow<.02)throw Error("Les formes A/M ou I/OU sont trop proches. Reprends ces poses avec une articulation plus marquée.");
 const base=neutral.coeffs.map(q),high=neutral.coeffs.map((v,i)=>q(Math.max(v,...values.map(s=>s.coeffs[i]))));
 const profile={v:1,base,high,geom:[closed,open,narrow,wide].map(q),vis:VISEMES.map(p=>samples[p.id].mouth.map(q))};
 if(!validCalibration(profile))throw Error("Calibration invalide. Reprends les poses.");return profile;
}
// Continuous lips geometry takes priority over an inferred jaw coefficient; nearest
// reference shapes only influence rounding, never force a syllable or a closed/open state.
const ROUND=[0,.03,0,.8,1,1,0,.02,0,.04,.5];
export function calibrateFrame(frame,profile){
 if(!frame||!validCalibration(profile))return frame;
 const keys=Object.keys(frame.coeffs||{}),coeffs={};
 keys.forEach((k,i)=>{const b=uq(profile.base[i]),h=uq(profile.high[i]);coeffs[k]=i===0?frame.coeffs[k]:clamp((frame.coeffs[k]-b)/Math.max(.18,h-b));});
 let lips=null;
 if(frame.mouth){
  const [g,w,curve,height]=frame.mouth,[g0,g1,w0,w1]=profile.geom.map(uq);
  const open=clamp((g-g0-Math.min(.008,(g1-g0)*.05))/(g1-g0)),width=clamp((w-w0)/(w1-w0));
  let sum=0,round=0;profile.vis.forEach((v,i)=>{const t=v.map(uq),dist=((g-t[0])/Math.max(.045,g1-g0))**2+((w-t[1])/Math.max(.035,w1-w0))**2+((height-t[3])/.15)**2;const weight=Math.exp(-9*dist);sum+=weight;round+=weight*ROUND[i];});
  lips={open,width,round:sum>.025?round/sum:clamp((coeffs.mouthPucker+coeffs.mouthFunnel)/1.5),curve};
 }
 return {...frame,coeffs,lips};
}
