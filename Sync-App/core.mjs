const core=function core(){
const types=["dialogue","voiceover","vocal_note","text_note","facial"], uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const canon=x=>x===undefined?"undefined":JSON.stringify(x,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const eq=(a,b)=>canon(a)===canon(b),finite=x=>typeof x==="number"&&Number.isFinite(x);

 // A legacy project is one implicit scene; the project UUID is its stable initial scene ID.
 function orderedScenes(p){return p.schemaVersion===1?[{id:p.id,name:"Scène 1",description:"",order:0}]:[...p.scenes].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));}
 function withScenes(p){validate(p);if(p.schemaVersion===2)return p;return validate({...p,schemaVersion:2,artDirection:"",scenes:orderedScenes(p),tracks:p.tracks.map(t=>({...t,sceneId:p.id}))});}
 function sceneView(p,id){if(!p)return p;const scene=orderedScenes(p).find(s=>s.id===id);if(!scene)throw Error("Scène absente");if(p.schemaVersion===1)return p;const tracks=p.tracks.filter(t=>t.sceneId===id),ids=new Set(tracks.map(t=>t.id));return {...p,tracks,clips:p.clips.filter(c=>ids.has(c.trackId))};}
 function replaceSubset(all,old,updated){const ids=new Set(old.map(x=>x.id)),next=new Map(updated.map(x=>[x.id,x]));const result=all.flatMap(x=>ids.has(x.id)?(next.has(x.id)?[next.get(x.id)]:[]):[x]);for(const x of updated)if(!ids.has(x.id))result.push(x);return result;}
 function editScene(p,id,fn){if(p.schemaVersion===1){if(id!==p.id)throw Error("Scène absente");fn(p);return validate(p);}const old=sceneView(p,id),draft=cloneJSON(old);fn(draft);const tracks=draft.tracks.map(t=>({...t,sceneId:id})),ids=new Set(tracks.map(t=>t.id));if(draft.clips.some(c=>!ids.has(c.trackId)))throw Error("Clip hors scène");return validate({...p,tracks:replaceSubset(p.tracks,old.tracks,tracks),clips:replaceSubset(p.clips,old.clips,draft.clips)});}
 function addScene(p,scene,tracks){p=withScenes(p);if(p.scenes.some(s=>s.id===scene.id))throw Error("Scène existante");return validate({...p,scenes:[...p.scenes,{id:scene.id,name:scene.name,description:scene.description,order:Math.max(-1,...p.scenes.map(s=>s.order))+1}],tracks:[...p.tracks,...tracks.map(t=>({...t,sceneId:scene.id}))]});}
 function moveScene(p,id,delta){p=withScenes(p);if(![-1,1].includes(delta))throw Error("Déplacement invalide");const scenes=orderedScenes(p),i=scenes.findIndex(s=>s.id===id);if(i<0)throw Error("Scène absente");const j=i+delta;if(j<0||j>=scenes.length)return p;[scenes[i],scenes[j]]=[scenes[j],scenes[i]];const orders=new Map(scenes.map((s,order)=>[s.id,order]));return validate({...p,scenes:p.scenes.map(s=>({...s,order:orders.get(s.id)}))});}

const trackKind=t=>t?.type==="text_note"?"text":t?.type==="facial"?"face":t?"audio":null;
const isAudioTrack=t=>trackKind(t)==="audio";
const mediaPath=c=>c.audioPath||c.facePath;
const mediaPaths=c=>[mediaPath(c),c.rigPath].filter(Boolean);
const compatibleTracks=(a,b)=>!!a&&!!b&&trackKind(a)===trackKind(b);
const clipMetadataLimits={name:80,description:300};
function validClipMetadata(c){return Object.entries(clipMetadataLimits).every(([key,max])=>c[key]===undefined||(typeof c[key]==="string"&&c[key].length<=max));}
function withClipMetadata(c,fields){
 const out={...c};for(const key of Object.keys(clipMetadataLimits)){if(typeof fields[key]!=="string")throw Error("Métadonnées du clip invalides");const value=fields[key].trim();if(value)out[key]=value;else delete out[key];}
 if(!validClipMetadata(out))throw Error("Nom ou description du clip trop long");return out;
}
// Clip property times are parsed only when explicitly edited, never through an HTML max constraint.
function clipTimeValue(c,key,raw){
 if(!["start","duration"].includes(key)||typeof raw!=="string"||!/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][-+]?\d+)?$/.test(raw.trim()))throw Error("Saisissez un nombre de secondes valide (point ou virgule).");
 const n=Number(raw.trim().replace(",",".")),original=c[key];
 if(!finite(n))throw Error("Saisissez un nombre de secondes fini.");
 if(key==="start"&&n<0)throw Error("Le début ne peut pas être négatif.");
 if(key==="duration"&&n<=0)throw Error("La durée doit être strictement positive.");
 const near=(a,b)=>Math.abs(a-b)<=Number.EPSILON*8*Math.max(Math.abs(a),Math.abs(b),Number.MIN_VALUE);
 if(n===original||near(n,original))return original;
 const min=key==="start"?0:Math.min(.01,c.duration),max=key==="duration"&&mediaPath(c)?c.duration:86400;
 if(n<min){if(near(n,min))return min;throw Error("La valeur minimale est de "+min+" s.");}
 if(n>max){
  if(near(n,max))return max;
  throw Error(key==="duration"&&mediaPath(c)?"La durée ne peut pas dépasser "+max+" s (durée actuelle du clip). Pour l’étendre, utilisez la poignée de rognage.":"La valeur maximale est de "+max+" s.");
 }
 return n;
}
function clipLabel(c){return c.name?.trim()||(c.audioPath?"♪ "+c.authorName:c.facePath?"Visage · "+c.authorName:c.text);}
function validate(p){if(!p||![1,2].includes(p.schemaVersion)||!uuid.test(p.id)||typeof p.name!=="string"||!p.name.trim()||typeof p.archived!=="boolean"||!Array.isArray(p.tracks)||!Array.isArray(p.clips))throw Error("Manifeste invalide");
const scenes=new Set();if(p.schemaVersion===2){if(typeof p.artDirection!=="string"||!Array.isArray(p.scenes)||!p.scenes.length)throw Error("Scènes invalides");for(const s of p.scenes){if(!s||!uuid.test(s.id)||scenes.has(s.id)||typeof s.name!=="string"||!s.name.trim()||typeof s.description!=="string"||!Number.isSafeInteger(s.order)||s.order<0)throw Error("Scène invalide");scenes.add(s.id);}}else if(p.scenes!==undefined||p.artDirection!==undefined)throw Error("Version de scènes invalide");
const tracks=new Map(),ids=new Set();for(const t of p.tracks){if(!uuid.test(t.id)||tracks.has(t.id)||!types.includes(t.type)||typeof t.name!=="string"||!t.name.trim()||!finite(t.order)||!finite(t.volume)||t.volume<0||t.volume>1||typeof t.muted!=="boolean"||typeof t.solo!=="boolean")throw Error("Piste invalide");if(p.schemaVersion===2?!scenes.has(t.sceneId):t.sceneId!==undefined)throw Error("Piste hors scène");tracks.set(t.id,t);}
for(const c of p.clips){if(!uuid.test(c.id)||ids.has(c.id)||!tracks.has(c.trackId)||!uuid.test(c.authorId)||typeof c.authorName!=="string"||!/^#[0-9a-f]{6}$/i.test(c.color)||![c.start,c.duration,c.offset].every(finite)||c.start<0||c.duration<=0||c.offset<0)throw Error("Clip invalide");if(!validClipMetadata(c))throw Error("Métadonnées du clip invalides");if(c.rigPath!==undefined&&(!c.facePath||typeof c.rigPath!=="string"||!/^rig\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json(?:\.gz)?$/i.test(c.rigPath)))throw Error("Référence d’animation invalide");if(c.faceTakeId!==undefined&&(!c.facePath||!uuid.test(c.faceTakeId)))throw Error("Identifiant de prise faciale invalide");if(c.muted!==undefined&&(!c.audioPath||typeof c.muted!=="boolean"))throw Error("État muet du clip invalide");ids.add(c.id);const kind=trackKind(tracks.get(c.trackId));if(kind==="face"){if(c.audioPath!==undefined||c.text!==undefined||c.facePath!=="face/"+c.id+".face"||!finite(c.sourceDuration)||c.sourceDuration<=0||c.offset+c.duration>c.sourceDuration+1e-8)throw Error("Référence faciale invalide");}else if(c.facePath!==undefined)throw Error("Capture faciale hors piste");else if(kind==="text"){if(typeof c.text!=="string")throw Error("Texte invalide");}else if(typeof c.mimeType!=="string"||!c.mimeType||typeof c.audioPath!=="string"||!c.audioPath.startsWith("audio/"+c.id+".")||!/^audio\/[0-9a-f-]+\.(webm|ogg|wav|mp3|m4a|aac|flac|mp4)$/i.test(c.audioPath))throw Error("Référence audio invalide");if(c.effects!==undefined&&(!c.audioPath||!validEffects(c.effects)))throw Error("Effets audio invalides");}
return p;}
function merge(base,local,remote,preference){if(preference!==undefined&&!['local','remote'].includes(preference))throw Error('Préférence invalide');validate(local);validate(remote);if(base)validate(base);if(local.id!==remote.id||(base&&base.id!==local.id))throw Error("Conflit : projet différent");if([base,local,remote].some(p=>p?.schemaVersion===2)){if(base)base=withScenes(base);local=withScenes(local);remote=withScenes(remote);}if(!base){if(eq(local,remote))return local;throw Error("Conflit : création");}function pick(b,l,r,label){if(eq(l,r))return l;if(eq(b,l))return r;if(eq(b,r))return l;if(preference==="local")return l;if(preference==="remote")return r;throw Error("Conflit : "+label);}function list(key){const maps=[base,local,remote].map(p=>new Map(p[key].map(x=>[x.id,x])));return [...new Set(maps.flatMap(m=>[...m.keys()]))].map(id=>pick(...maps.map(m=>m.get(id)),key+"/"+id)).filter(x=>x!==undefined);}try{return validate({...base,name:pick(base.name,local.name,remote.name,"nom"),archived:pick(base.archived,local.archived,remote.archived,"archivage"),tracks:list("tracks"),clips:list("clips"),...(base.schemaVersion===2?{scenes:list("scenes"),artDirection:pick(base.artDirection,local.artDirection,remote.artDirection,"direction artistique")}: {})});}catch(e){throw Error("Conflit : "+e.message);}}
function active(p){const ts=p.tracks.filter(isAudioTrack);const solo=ts.some(t=>t.solo&&!t.muted);return p.clips.filter(c=>!c.muted&&ts.some(t=>t.id===c.trackId&&!t.muted&&(!solo||t.solo)));}
function layout(clips,minDuration=0){const ends=[],rows=[];for(const clip of [...clips].sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id))){let level=ends.findIndex(e=>e<=clip.start+1e-9);if(level<0)level=ends.length;ends[level]=clip.start+Math.max(clip.duration,minDuration);rows.push({clip,level});}return {rows,levels:Math.max(1,ends.length)};}
const minClip=.05;
function trim(c,edge,delta){
 if(!finite(delta)||!["left","right"].includes(edge)||!mediaPath(c))throw Error("Rognage invalide");
 const minimum=Math.min(minClip,c.duration),end=c.start+c.duration,source=Math.max(c.offset+c.duration,finite(c.sourceDuration)?c.sourceDuration:0);
 if(edge==="left"){const d=Math.max(-Math.min(c.start,c.offset),Math.min(c.duration-minimum,delta));return {...c,start:c.start+d,offset:c.offset+d,duration:end-(c.start+d),sourceDuration:source};}
 return {...c,duration:Math.max(minimum,Math.min(source-c.offset,c.duration+delta)),sourceDuration:source};
}
function move(c,start,trackId){if(!finite(start)||!uuid.test(trackId))throw Error("Déplacement invalide");return {...c,start:Math.max(0,Math.min(86400,start)),trackId};}
// Shift a take or a single facial clip, never mutate its raw timestamps or duration.
function shiftFaceClips(clips,id,ms,all=false){
 const target=clips.find(c=>c.id===id&&c.facePath);if(!target||!Number.isInteger(ms)||Math.abs(ms)>5000)throw Error("Recalage facial invalide (± 5000 ms).");
 const chosen=c=>c.id===id||all&&target.faceTakeId&&c.facePath&&c.faceTakeId===target.faceTakeId;
 const delta=ms/1000;if(clips.some(c=>chosen(c)&&(c.start+delta<-.00000001||c.start+delta>86400)))throw Error("Recalage hors timeline : décalez le son ou réduisez la correction.");
 return clips.map(c=>chosen(c)?{...c,start:Math.max(0,c.start+delta)}:c);
}
function split(c,time,id){
 if(!uuid.test(id)||id===c.id||!finite(time)||time-c.start<minClip-1e-9||c.start+c.duration-time<minClip-1e-9)throw Error("Placez le curseur à l'intérieur du clip (50 ms minimum de chaque côté).");
 const d=time-c.start,source=Math.max(c.offset+c.duration,finite(c.sourceDuration)?c.sourceDuration:0);
 const left={...c,duration:d},right={...c,id,start:time,duration:c.duration-d,offset:c.offset+d};
 if(c.audioPath){left.sourceDuration=right.sourceDuration=source;right.audioPath="audio/"+id+c.audioPath.slice(c.audioPath.lastIndexOf("."));}else if(c.facePath){left.sourceDuration=right.sourceDuration=source;right.facePath="face/"+id+".face";}
 return [left,right];
}
// Only changed objects are saved; never restore a whole shared manifest.
const cloneJSON=x=>JSON.parse(JSON.stringify(x));
function historyPatch(before,after){
 validate(before);validate(after);if(before.id!==after.id)throw Error("Projet différent");
 if(before.schemaVersion===2||after.schemaVersion===2){before=withScenes(before);after=withScenes(after);}
 const changes=[];
 if(!eq(before.name,after.name))changes.push({key:"name",before:before.name,after:after.name});
 if(before.schemaVersion===2&&!eq(before.artDirection,after.artDirection))changes.push({key:"artDirection",before:before.artDirection,after:after.artDirection});
 for(const key of before.schemaVersion===2?["tracks","clips","scenes"]:["tracks","clips"]){
  const a=new Map(before[key].map(x=>[x.id,x])),b=new Map(after[key].map(x=>[x.id,x]));
  for(const id of new Set([...a.keys(),...b.keys()])){const l=a.get(id)??null,r=b.get(id)??null;if(!eq(l,r))changes.push({key,id,before:l,after:r});}
 }
 return cloneJSON(changes);
}
function applyHistory(p,patch,redo=false){
 validate(p);const from=redo?"before":"after",to=redo?"after":"before",next=cloneJSON(p);
 if(p.schemaVersion===1&&patch.some(ch=>ch.key==="scenes"||ch.key==="artDirection"))Object.assign(next,withScenes(next));
 for(let ch of patch){
   if(next.schemaVersion===2&&ch.key==="tracks"){const adapt=t=>t&&!t.sceneId?{...t,sceneId:p.id}:t;ch={...ch,before:adapt(ch.before),after:adapt(ch.after)};}
   if(ch.key==="artDirection"){if(!eq(next.artDirection,ch[from]))throw Error("Direction artistique modifiée");next.artDirection=ch[to];continue;}
  if(ch.key==="name"){if(!eq(next.name,ch[from]))throw Error("Le nom a été modifié depuis cette action.");next.name=ch[to];continue;}
  if(!["tracks","clips","scenes"].includes(ch.key))throw Error("Historique invalide");
  const list=next[ch.key],i=list.findIndex(x=>x.id===ch.id),current=i<0?null:list[i];
  if(!eq(current,ch[from]))throw Error("Un élément de cette action a été modifié depuis.");
  if(ch[to]===null){if(i>=0)list.splice(i,1);}
  else if(i>=0)list[i]=cloneJSON(ch[to]);else list.push(cloneJSON(ch[to]));
 }
 return validate(next);
}
// Compact symmetric amplitude envelope, based on actual PCM samples.
async function wavePeaks(channels,sampleRate,yieldWork=async()=>{}){
 if(!Array.isArray(channels)||!channels.length||!finite(sampleRate)||sampleRate<=0)throw Error("PCM invalide");
 const length=channels[0].length;
 if(!length||channels.some(x=>x.length!==length))throw Error("PCM vide ou incohérent");
 const stride=Math.max(1,Math.ceil(sampleRate/200),Math.ceil(length/120000)),peaks=new Uint8Array(Math.ceil(length/stride));
 let work=0;
 for(const channel of channels){
  for(let bin=0;bin<peaks.length;bin++){
   const end=Math.min(length,(bin+1)*stride);let peak=peaks[bin]/255;
   for(let i=bin*stride;i<end;i++){
    peak=Math.max(peak,Math.abs(channel[i])||0);
    if(++work>=32768){work=0;await yieldWork();}
   }
   peaks[bin]=Math.min(255,Math.round(peak*255));
  }
 }
 return {duration:length/sampleRate,step:stride/sampleRate,peaks};
}
function waveColumns(w,start,duration,width){
 if(!w||!finite(start)||!finite(duration)||duration<=0||!finite(width)||width<1||!finite(w.step)||w.step<=0)throw Error("Fenêtre audio invalide");
 const n=Math.min(2048,Math.floor(width)),out=new Uint8Array(n);
 for(let x=0;x<n;x++){
  const a=start+duration*x/n,b=start+duration*(x+1)/n;
  if(b<=0||a>=w.duration)continue;
  const first=Math.max(0,Math.floor(a/w.step+1e-8)),last=Math.min(w.peaks.length,Math.ceil(b/w.step-1e-8));
  let value=0;for(let i=first;i<last;i++)value=Math.max(value,w.peaks[i]);out[x]=value;
 }
 return out;
}
const micKeys=["noiseSuppression","echoCancellation","autoGainControl"];
const micGainMin=-24,micGainMax=24;
function micPreset(raw=false){return {...Object.fromEntries(micKeys.map(k=>[k,!raw])),inputGainDb:0,antiClip:!raw};}
function micPrefs(p){
 const browser=Object.fromEntries(micKeys.map(k=>[k,typeof p?.[k]==="boolean"?p[k]:true]));
 return {...browser,inputGainDb:finite(p?.inputGainDb)?Math.max(micGainMin,Math.min(micGainMax,Math.round(p.inputGainDb))):0,antiClip:typeof p?.antiClip==="boolean"?p.antiClip:micKeys.some(k=>browser[k])};
}
function micProfile(p){const v=micPrefs(p);return eq(v,micPreset(true))?"raw":eq(v,micPreset())?"processed":"custom";}
function micGainFactor(db){return 10**(db/20);}
function micNeedsGraph(p){const v=micPrefs(p);return v.inputGainDb!==0||v.antiClip;}
function micConstraints(p,supported){const requested=micPrefs(p);return Object.fromEntries(micKeys.filter(k=>supported?.[k]===true).map(k=>[k,requested[k]]));}
function micReport(p,settings,supported){const requested=micPrefs(p);return micKeys.map(key=>({key,requested:requested[key],actual:typeof settings?.[key]==="boolean"?settings[key]:null,supported:supported?.[key]===true}));}

function effects(c){return {volume:c.effects?.volume??1,compressor:c.effects?.compressor??false,threshold:c.effects?.threshold??-24,ratio:c.effects?.ratio??4};}
function validEffects(e){return !!e&&typeof e==="object"&&!Array.isArray(e)&&finite(e.volume)&&e.volume>=0&&e.volume<=2&&typeof e.compressor==="boolean"&&finite(e.threshold)&&e.threshold>=-60&&e.threshold<=0&&finite(e.ratio)&&e.ratio>=1&&e.ratio<=20;}
function waveSpec(p,c){
 const fx=effects(c),gain=(p.tracks.find(t=>t.id===c.trackId)?.volume??1)*fx.volume;
 return {gain,compressor:fx.compressor,threshold:fx.threshold,ratio:fx.ratio,variant:fx.compressor?JSON.stringify([c.offset,c.duration,fx.threshold,fx.ratio,gain]):"raw"};
}
function waveAmplitude(peak,gain){return Math.max(0,Math.min(255,peak*gain));}
function playbackEnd(p){return p.clips.reduce((end,c)=>Math.max(end,c.start+c.duration),0);}
async function silenceRegions(channels,rate,offset,duration,{threshold=-40,minSilence=.3,padding=.08}={},yieldWork=async()=>{}){
 if(!channels.length||!finite(rate)||rate<=0||!finite(offset)||offset<0||!finite(duration)||duration<=0||!finite(threshold)||threshold< -60||threshold> -20||!finite(minSilence)||minSilence<.1||minSilence>2||!finite(padding)||padding<0||padding>.2)throw Error("Paramètres de silence invalides");
 const start=Math.round(offset*rate),end=Math.min(channels[0].length,Math.round((offset+duration)*rate));if(end<=start||channels.some(ch=>ch.length!==channels[0].length))throw Error("Segment audio invalide");
 const block=Math.max(1,Math.round(rate*.01)),limit=10**(threshold/20),ranges=[];let quiet=null,work=0,hasSound=false;
 function finish(at){if(quiet!==null&&at-quiet>=Math.round(minSilence*rate)){const margin=Math.round(padding*rate),a=quiet+(quiet===start?0:margin),b=at-(at===end?0:margin);if(b>a)ranges.push([a,b]);}quiet=null;}
 for(let i=start;i<end;i+=block){
  const next=Math.min(end,i+block);let rms=0;
  for(const ch of channels){let sum=0;for(let j=i;j<next;j++){sum+=ch[j]*ch[j];if(++work>=32768){work=0;await yieldWork();}}rms=Math.max(rms,Math.sqrt(sum/(next-i)));}
  if(rms<limit){if(quiet===null)quiet=i;}else{hasSound=true;finish(i);}
 }
 finish(end);
 if(!hasSound)return {regions:[],removed:duration,allSilent:true};
 const regions=[];let cursor=start;
 for(const [a,b] of ranges){if(a>cursor)regions.push({offset:cursor/rate,duration:(a-cursor)/rate});cursor=b;}
 if(cursor<end)regions.push({offset:cursor/rate,duration:(end-cursor)/rate});
 const removed=ranges.reduce((n,[a,b])=>n+(b-a)/rate,0);
 return {regions,removed,allSilent:false};
}
function compactClips(c,regions,ids){
 if(!c.audioPath||!regions.length||regions.length>32||ids.length!==regions.length-1||new Set([c.id,...ids]).size!==regions.length||ids.some(id=>!uuid.test(id)))throw Error("Découpe des silences invalide");
 let time=c.start,previous=c.offset;
 return regions.map((r,i)=>{
  if(!finite(r.offset)||!finite(r.duration)||r.duration<=0||r.offset<previous-.001||r.offset+r.duration>c.offset+c.duration+.001)throw Error("Région audio invalide");
  const id=i?ids[i-1]:c.id,out={...c,id,start:time,offset:r.offset,duration:r.duration,sourceDuration:Math.max(c.offset+c.duration,c.sourceDuration||0),audioPath:i?"audio/"+id+c.audioPath.slice(c.audioPath.lastIndexOf(".")):c.audioPath};
  previous=r.offset+r.duration;time+=r.duration;return out;
 });
}
return {orderedScenes,withScenes,sceneView,editScene,addScene,moveScene,types,trackKind,isAudioTrack,mediaPath,mediaPaths,compatibleTracks,validate,merge,active,eq,layout,trim,move,split,shiftFaceClips,minClip,historyPatch,applyHistory,wavePeaks,waveColumns,micKeys,micGainMin,micGainMax,micPreset,micPrefs,micProfile,micGainFactor,micNeedsGraph,micConstraints,micReport,effects,validEffects,playbackEnd,silenceRegions,compactClips,waveSpec,waveAmplitude,clipMetadataLimits,validClipMetadata,withClipMetadata,clipTimeValue,clipLabel};};
export const C=core();
