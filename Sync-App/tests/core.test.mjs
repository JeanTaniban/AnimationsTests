import {C} from "../core.mjs";
const tests=function tests(C){
const id=n=>`${String(n).padStart(8,"0")}-1111-4111-8111-111111111111`,t={id:id(2),type:"text_note",name:"Notes",order:0,volume:1,muted:false,solo:false},clip=n=>({id:id(n),trackId:t.id,start:0,duration:1,offset:0,authorId:id(9),authorName:"A",color:"#123456",text:"test"}),p={schemaVersion:1,id:id(1),name:"Test",archived:false,tracks:[t],clips:[]},a={...p,clips:[clip(3)]},b={...p,clips:[clip(4)]},out=[];
const test=(m,f)=>{if(!f())throw Error(m);out.push(m)},throws=f=>{try{f();return false}catch{return true}};
test("valid manifest",()=>C.validate(p)===p);test("independent concurrent additions",()=>C.merge(p,a,b).clips.length===2);test("independent rename and addition",()=>C.merge(p,{...p,name:"New"},a).name==="New");test("same object conflict",()=>throws(()=>C.merge(a,{...a,clips:[{...clip(3),text:"a"}]},{...a,clips:[{...clip(3),text:"b"}]})));test("delete versus edit conflict",()=>throws(()=>C.merge(a,p,{...a,clips:[{...clip(3),start:2}]})));test("orphan track conflict",()=>throws(()=>C.merge(p,{...p,tracks:[]},a)));test("invalid time rejected",()=>throws(()=>C.validate({...a,clips:[{...clip(3),duration:-1}]})));test("written notes not played",()=>C.active(a).length===0);
const at={...t,type:"dialogue"},vt={...t,id:id(5),type:"vocal_note",solo:true},ac={...clip(3),audioPath:"audio/"+id(3)+".webm",mimeType:"audio/webm"},vc={...clip(4),trackId:vt.id,audioPath:"audio/"+id(4)+".webm",mimeType:"audio/webm"},mix={...p,tracks:[at,vt],clips:[ac,vc]};test("solo filters audio",()=>C.active(C.validate(mix)).map(x=>x.id).join()===vc.id);test("unsafe audio path rejected",()=>throws(()=>C.validate({...mix,clips:[{...ac,audioPath:"../../x"}]})));test("local resolution preserves independent remote additions",()=>{const l={...a,clips:[{...clip(3),text:"local"}]},r={...a,clips:[{...clip(3),text:"remote"},clip(4)]},m=C.merge(a,l,r,"local");return m.clips.length===2&&m.clips.find(x=>x.id===id(3)).text==="local";});
test("remote resolution preserves independent local additions",()=>{const l={...a,clips:[{...clip(3),text:"local"},clip(4)]},r={...a,clips:[{...clip(3),text:"remote"}]},m=C.merge(a,l,r,"remote");return m.clips.length===2&&m.clips.find(x=>x.id===id(3)).text==="remote";});
test("resolution cannot create orphan clips",()=>throws(()=>C.merge(p,{...p,tracks:[]},a,"local")));
test("unknown preference rejected",()=>throws(()=>C.merge(p,a,b,"invalid")));
test("overlapping clips remain independently accessible",()=>{const l=C.layout([clip(3),clip(4),{...clip(5),start:1}]);return l.levels===2&&l.rows[0].level!==l.rows[1].level&&l.rows[2].level===0;});
test("minimum visual width avoids overlapping short clips",()=>C.layout([{...clip(3),duration:.1},{...clip(4),start:.2}],.5).levels===2);
const long={...ac,start:2,offset:1,duration:3,sourceDuration:5};
const near=(x,y)=>Math.abs(x-y)<1e-8;
test("left trim preserves end and advances source offset",()=>{const x=C.trim(long,"left",.5);return near(x.start,2.5)&&near(x.offset,1.5)&&near(x.duration,2.5);});
test("left extension bounded by source and timeline",()=>{const x=C.trim(long,"left",-100);return near(x.start,1)&&near(x.offset,0)&&near(x.duration,4);});
test("right trim and extension bounded by source",()=>{const x=C.trim(long,"right",100),y=C.trim(long,"right",-100);return near(x.duration,4)&&near(y.duration,.05);});
test("split preserves source ranges and distinct compatible paths",()=>{const [l,r]=C.split(long,3.2,id(6));return near(l.duration,1.2)&&near(r.offset,2.2)&&near(r.duration,1.8)&&r.audioPath==="audio/"+id(6)+".webm"&&C.validate({...mix,clips:[l,r]}).clips.length===2;});
test("split rejects endpoints",()=>throws(()=>C.split(long,2,id(6)))&&throws(()=>C.split(long,5,id(6))));
test("move keeps audio region and clamps start",()=>{const x=C.move(long,-1,vt.id);return x.start===0&&x.trackId===vt.id&&x.offset===long.offset&&x.duration===long.duration;});
test("undo and redo preserve independent remote clips",()=>{const patch=C.historyPatch(p,a),combined=C.merge(p,a,b),undone=C.applyHistory(combined,patch);return C.eq(undone,b)&&C.eq(C.applyHistory(undone,patch,true).clips.sort((x,y)=>x.id.localeCompare(y.id)),combined.clips.sort((x,y)=>x.id.localeCompare(y.id)));});
test("history refuses changed target and leaves input intact",()=>{const patch=C.historyPatch(p,a),other={...a,clips:[{...clip(3),text:"remote"}]};return throws(()=>C.applyHistory(other,patch))&&other.clips[0].text==="remote";});
test("undo track creation cannot remove remote dependent clip",()=>throws(()=>C.applyHistory(a,C.historyPatch({...p,tracks:[]},p))));
test("history split is atomic and reversible",()=>{const [l,r]=C.split(long,3.2,id(6)),before={...mix,clips:[long]},after={...mix,clips:[l,r]},patch=C.historyPatch(before,after);return C.eq(C.applyHistory(after,patch),before)&&C.eq(C.applyHistory(before,patch,true),after);});
test("history no-op and name change",()=>C.historyPatch(p,p).length===0&&C.applyHistory({...p,name:"New"},C.historyPatch(p,{...p,name:"New"})).name===p.name);
return out;};
for(const name of tests(C))console.log("PASS",name);

const mono=new Float32Array(4000);mono.fill(.5,2000);const other=new Float32Array(4000);other[999]=-.9;
let yields=0;
const w=await C.wavePeaks([mono,other],1000,async()=>{yields++;});
function check(name,condition){if(!condition)throw Error(name);console.log("PASS",name);}
check("waveform silence and multichannel transient",w.peaks[0]===0&&w.peaks[199]>=229&&w.peaks[400]===128&&w.duration===4);
const silent=C.waveColumns(w,0,.8,80),tone=C.waveColumns(w,2,2,80);
check("waveform region uses actual source offset",silent.every(x=>x===0)&&tone.every(x=>x===128));
check("waveform zoom retains transient maximum",C.waveColumns(w,0,2,2)[0]>=229);
const longWave=await C.wavePeaks([new Float32Array(600001)],1000,async()=>{yields++;});
check("waveform bounded resolution and cooperative processing",longWave.peaks.length<=120000&&yields>=18);
check("waveform columns bounded and outside source silent",C.waveColumns(w,4,1,10000).length===2048&&C.waveColumns(w,4,1,8).every(x=>x===0));

check("microphone presets and custom settings",C.micProfile(C.micPreset(true))==="raw"&&C.micProfile(C.micPreset())==="processed"&&C.micProfile({...C.micPreset(true),autoGainControl:true})==="custom");
check("microphone defaults and malformed preference normalization",C.eq(C.micPrefs(null),C.micPreset())&&C.micPrefs({noiseSuppression:false,autoGainControl:"false"}).autoGainControl===true);
check("microphone only passes recognized constraints including false",C.eq(C.micConstraints(C.micPreset(true),{noiseSuppression:true,echoCancellation:false,autoGainControl:true}),{noiseSuppression:false,autoGainControl:false}));
check("microphone report distinguishes actual false, mismatches and unknown",C.eq(C.micReport(C.micPreset(),{noiseSuppression:false,echoCancellation:true},{noiseSuppression:true,echoCancellation:true}),[{key:"noiseSuppression",requested:true,actual:false,supported:true},{key:"echoCancellation",requested:true,actual:true,supported:true},{key:"autoGainControl",requested:true,actual:null,supported:false}]));

const testId=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const approx=(a,b)=>Math.abs(a-b)<1e-6;
const fx={volume:1.5,compressor:true,threshold:-24,ratio:4};
const baseClip={id:testId(3),trackId:testId(2),authorId:testId(4),authorName:"Test",color:"#3885e8",start:8,offset:0,duration:4,sourceDuration:4,audioPath:"audio/"+testId(3)+".webm",mimeType:"audio/webm"};
const proj={schemaVersion:1,id:testId(1),name:"Test",archived:false,tracks:[{id:testId(2),type:"dialogue",name:"D",order:0,volume:1,muted:false,solo:false}],clips:[baseClip]};
const source={...baseClip,effects:fx};
check("text-only playback end",C.playbackEnd({clips:[{start:2,duration:3,text:"note"}]})===5&&C.playbackEnd({clips:[]})===0);
check("audio effect defaults and validation",C.eq(C.effects(baseClip),{volume:1,compressor:false,threshold:-24,ratio:4})&&C.validEffects(fx)&&!C.validEffects({...fx,volume:3})&&C.eq(C.validate({...proj,clips:[source]}).clips[0].effects,fx));
check("effects survive split and history",C.split(source,9,testId(6)).every(x=>C.eq(x.effects,fx))&&C.eq(C.applyHistory({...proj,clips:[source]},C.historyPatch(proj,{...proj,clips:[source]})),proj));
const sig=new Float32Array(4000);sig.fill(.2,1000,2000);sig.fill(.3,3000,3500);
const cuts=await C.silenceRegions([sig],1000,0,4,{threshold:-40,minSilence:.3,padding:.05});
check("silence removal retains speech and margins",cuts.regions.length===2&&approx(cuts.regions[0].offset,.95)&&approx(cuts.regions[0].duration,1.1)&&approx(cuts.regions[1].offset,2.95)&&approx(cuts.regions[1].duration,.6)&&approx(cuts.removed,2.3));
const allSilent=await C.silenceRegions([new Float32Array(1000)],1000,0,1);
check("all-silent audio detected safely",allSilent.allSilent&&allSilent.regions.length===0);
const tiny=new Float32Array(1000).fill(.2);tiny.fill(0,300,350);const unchanged=await C.silenceRegions([tiny],1000,0,1);
check("short pauses preserved",unchanged.removed===0&&unchanged.regions.length===1);
const kept=await C.silenceRegions([sig],1000,1,1);
check("silence analysis respects source offset",kept.removed===0&&approx(kept.regions[0].offset,1));
const parts=C.compactClips(source,cuts.regions,[testId(6)]);
check("silence compaction retains source paths and clip effects",parts[0].id===source.id&&parts[1].audioPath==="audio/"+testId(6)+".webm"&&approx(parts[1].start,9.1)&&parts.every(x=>C.eq(x.effects,fx))&&C.validate({...proj,clips:parts}).clips.length===2);
check("silence compaction atomic undo",C.eq(C.applyHistory({...proj,clips:parts},C.historyPatch({...proj,clips:[source]},{...proj,clips:parts})).clips,[source]));

const ws=C.waveSpec(proj,source);
check("processed waveform gain includes track and clip",ws.gain===1.5&&C.waveSpec({...proj,tracks:[{...proj.tracks[0],volume:.5}]},source).gain===.75);
check("compressed waveform cache changes with trim or settings",ws.variant!==C.waveSpec(proj,{...source,duration:3}).variant&&ws.variant!==C.waveSpec(proj,{...source,effects:{...fx,threshold:-35}}).variant&&ws.variant!==C.waveSpec(proj,{...source,effects:{...fx,volume:1}}).variant);
check("raw waveform cache independent of gain and offset",C.waveSpec(proj,baseClip).variant===C.waveSpec(proj,{...baseClip,offset:1,duration:3,effects:{...fx,compressor:false}}).variant);
check("waveform display scales and saturates gain",C.waveAmplitude(100,.5)===50&&C.waveAmplitude(200,2)===255&&C.waveAmplitude(200,0)===0);

{
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),track={id:id(2),name:"Notes",type:"text_note",order:0,volume:1,muted:false,solo:false},clip={id:id(3),trackId:track.id,start:1,duration:2,offset:0,authorId:id(4),authorName:"A",color:"#123456",text:"Original"},p={schemaVersion:1,id:id(1),name:"Histoire",archived:false,tracks:[track],clips:[clip]},scene={id:id(5),name:"Grotte",description:"Suite"},t={...track,id:id(6)},m=C.withScenes(p),n=C.addScene(p,scene,[t]);
const throws=f=>{try{f();return false}catch{return true}};
check("scene legacy migration preserves clip and track IDs",C.eq(m.clips,p.clips)&&m.tracks[0].id===track.id&&m.tracks[0].sceneId===p.id&&C.orderedScenes(p)[0].id===p.id&&p.schemaVersion===1);
check("new scene has independent timeline",C.sceneView(n,scene.id).clips.length===0&&C.sceneView(n,p.id).clips.length===1&&C.sceneView(n,scene.id).tracks[0].id===t.id);
const changed=C.editScene(n,scene.id,v=>v.clips.push({...clip,id:id(7),trackId:t.id,text:"Suite"}));
check("scene edit retains original timeline",C.eq(C.sceneView(changed,p.id).clips,[clip])&&C.sceneView(changed,scene.id).clips.length===1);
check("cross-scene clip placement rejected",throws(()=>C.editScene(n,scene.id,v=>v.clips.push({...clip,id:id(7)}))));
check("cross-scene track ID collision rejected",throws(()=>C.editScene(n,scene.id,v=>v.tracks.push(track))));
check("orphan scene track rejected",throws(()=>C.validate({...n,tracks:[{...track,sceneId:id(99)}]})));
const reversed=C.moveScene(changed,scene.id,-1);
check("scene order changes without audio or clip movement",C.orderedScenes(reversed)[0].id===scene.id&&C.eq(reversed.clips,changed.clips)&&C.eq(reversed.tracks,changed.tracks));
const merged=C.merge(p,n,{...p,clips:[{...clip,text:"Remote"}]});
check("v1/v2 concurrent migration preserves remote edit",C.sceneView(merged,p.id).clips[0].text==="Remote"&&C.orderedScenes(merged).length===2);
const edited={...n,artDirection:"Cartoon",scenes:n.scenes.map(s=>s.id===scene.id?{...s,description:"Nouvelle"}:s)};
const combined=C.merge(n,changed,edited);
check("scene metadata merges with independent clip edit",combined.artDirection==="Cartoon"&&C.sceneView(combined,scene.id).clips.length===1&&C.orderedScenes(combined)[1].description==="Nouvelle");
check("conflicting scene rename detected",throws(()=>C.merge(n,{...n,scenes:n.scenes.map(s=>({...s,name:"X"}))},{...n,scenes:n.scenes.map(s=>({...s,name:"Y"}))})));
const patch=C.historyPatch(p,n),undone=C.applyHistory(n,patch);
check("scene creation undo keeps legacy content and schema",C.eq(undone,m)&&C.eq(C.applyHistory(undone,patch,true),n));
check("old track history survives migration",C.applyHistory(m,C.historyPatch({...p,tracks:[{...track,name:"Before"}]},p)).tracks[0].name==="Before");
check("scene reorder undo and redo",C.eq(C.applyHistory(reversed,C.historyPatch(changed,reversed)),changed)&&C.eq(C.applyHistory(changed,C.historyPatch(changed,reversed),true),reversed));
check("shared direction history",C.applyHistory(edited,C.historyPatch(n,edited)).artDirection==="");
}

{
const named=C.withClipMetadata(baseClip,{name:"  Réplique  ",description:"  Voix calme  "});
check("clip metadata trims and preserves immutable audio reference",named.name==="Réplique"&&named.description==="Voix calme"&&named.audioPath===baseClip.audioPath&&named.authorName===baseClip.authorName&&C.eq(C.withClipMetadata(named,{name:" ",description:""}),baseClip));
check("clip metadata optional and validated in legacy and scene manifests",C.validate(proj)===proj&&C.validate({...proj,clips:[named]}).clips[0].name==="Réplique"&&C.validate(C.withScenes({...proj,clips:[named]})).clips[0].description==="Voix calme"&&!C.validClipMetadata({...named,name:42})&&!C.validClipMetadata({...named,description:"a".repeat(301)}));
check("clip label uses name or historical fallback",C.clipLabel(named)==="Réplique"&&C.clipLabel(baseClip)==="♪ Test"&&C.clipLabel({text:"Commentaire"})==="Commentaire");
const next={...proj,clips:[named]},patch=C.historyPatch(proj,next);
check("clip metadata undo redo and split preservation",C.eq(C.applyHistory(next,patch),proj)&&C.eq(C.applyHistory(proj,patch,true),next)&&C.split(named,9,testId(6)).every(x=>x.name===named.name&&x.description===named.description));
check("clip metadata survives silence compaction and independent merge",C.compactClips(named,[{offset:1,duration:1}],[])[0].description===named.description&&C.merge(proj,next,{...proj,name:"Autre nom"}).clips[0].name===named.name);
}

check("legacy microphone raw remains unprocessed; legacy processed enables anti-clip",C.eq(C.micPrefs({noiseSuppression:false,echoCancellation:false,autoGainControl:false}),C.micPreset(true))&&C.micPrefs({noiseSuppression:true}).antiClip);
check("manual gain normalization and independent switch",C.micPrefs({inputGainDb:99,antiClip:false}).inputGainDb===24&&!C.micPrefs({antiClip:false}).antiClip&&C.micPrefs({inputGainDb:-99}).inputGainDb===-24&&C.micPrefs({inputGainDb:"12"}).inputGainDb===0);
check("gain conversion and bypass",Math.abs(C.micGainFactor(6)-1.9952623)<1e-6&&C.micGainFactor(0)===1&&!C.micNeedsGraph(C.micPreset(true))&&C.micNeedsGraph({...C.micPreset(true),inputGainDb:6})&&C.micNeedsGraph(C.micPreset()));
check("manual options change profile but not browser constraints",C.micProfile({...C.micPreset(true),antiClip:true})==="custom"&&C.eq(C.micConstraints({...C.micPreset(),inputGainDb:12,antiClip:false},{autoGainControl:true}),{autoGainControl:true}));

{
const {MicLimiter,peakGain,threshold,ceiling}=await import("../mic-limiter.mjs");
const limiter=new MicLimiter(48000),N=128;
function block(l,r=l){const input=[Float32Array.from(l),Float32Array.from(r)],output=[new Float32Array(N),new Float32Array(N)];limiter.process(input,output);return output;}
const quiet=Array.from({length:N},(_,i)=>.1*Math.sin(i/8)),zeros=Array(N).fill(0);
check("limiter transparent below threshold with one block latency",block(quiet)[0].every(v=>v===0)&&block(zeros)[0].every((v,i)=>Math.abs(v-quiet[i])<1e-7));
const spikes=zeros.slice();spikes[0]=16;spikes[127]=-8;const right=Array(N).fill(.25);
block(spikes,right);const processed=block(zeros);
check("limiter anticipates both polarities and links stereo",processed.flatMap(c=>Array.from(c)).every(v=>Math.abs(v)<=ceiling+1e-7)&&Math.abs(processed[1][0]/.25-processed[0][0]/16)<1e-6&&processed[0][0]>0&&processed[0][127]<0);
check("limiter compresses high levels without hard clipping",peakGain(.4)===1&&peakGain(threshold)===1&&peakGain(1)<1&&peakGain(16)*16<=ceiling+1e-10);
const startGain=limiter.gain;for(let i=0;i<200;i++)block(quiet);
check("limiter gradually releases and recovers toward unity",startGain<.2&&limiter.gain>.99);
const random=new MicLimiter(44100);let previous=[zeros,zeros],safe=true;
for(let n=0;n<200;n++){
 const data=[0,1].map(c=>Float32Array.from({length:N},(_,i)=>Math.sin(i*1.7+n*2.9+c)*(n%5===0?15.85:.7)));
 const out=[new Float32Array(N),new Float32Array(N)];random.process(data,out);
 safe&&=out.every(ch=>ch.every(v=>Number.isFinite(v)&&Math.abs(v)<=ceiling+1e-7));previous=data;
}
check("limiter remains below ceiling over changing stereo peaks",safe);
}

{
const muted={...baseClip,muted:true},p={...proj,clips:[muted]};
check("clip mute excludes audio without changing timeline duration",C.validate(p)===p&&C.active(p).length===0&&C.playbackEnd(p)===C.playbackEnd({...proj,clips:[baseClip]}));
check("clip mute is optional and invalid values are rejected",C.active({...proj,clips:[baseClip]}).length===1&&(()=>{try{C.validate({...proj,clips:[{...baseClip,muted:"true"}]});return false;}catch{return true;}})());
check("clip mute survives split, undo and scene migration",C.split(muted,9,testId(6)).every(c=>c.muted===true)&&C.eq(C.applyHistory(p,C.historyPatch(proj,p)),proj)&&C.withScenes(p).clips[0].muted===true);
}

{
 const c={...baseClip,start:.12345678901234567,duration:1.2345678901234567,offset:.0987654321};
 const fails=fn=>{try{fn();return false;}catch{return true;}};
 check("clip time accepts exact untouched values and decimal comma",C.clipTimeValue(c,"start",String(c.start))===c.start&&C.clipTimeValue(c,"duration",String(c.duration))===c.duration&&C.clipTimeValue(c,"start","0,125")===.125);
 check("clip time normalizes floating point noise at the current end",C.clipTimeValue(c,"duration",String(c.duration+Number.EPSILON*2))===c.duration&&C.clipTimeValue({...c,duration:.3},"duration","0.30000000000000004")===.3);
 check("clip time permits meaningful edits without rounding",C.clipTimeValue(c,"duration","0,12345678901234567")===.12345678901234567&&C.clipTimeValue(c,"start","1e-3")===.001);
 check("clip time rejects true overrun negative zero and invalid text",fails(()=>C.clipTimeValue(c,"duration",String(c.duration+.000001)))&&fails(()=>C.clipTimeValue(c,"duration","0"))&&fails(()=>C.clipTimeValue(c,"start","-1"))&&fails(()=>C.clipTimeValue(c,"duration","1,2.3"))&&fails(()=>C.clipTimeValue(c,"duration",""))&&fails(()=>C.clipTimeValue(c,"duration","1e999")));
 const tiny={...c,duration:.005};
 check("clip time preserves already valid sub-10ms audio",C.clipTimeValue(tiny,"duration","0.005")===.005&&C.clipTimeValue(tiny,"duration","0,005")===.005&&fails(()=>C.clipTimeValue(tiny,"duration","0.006")));
 check("clip time keeps historical limits for intentional edits",fails(()=>C.clipTimeValue(c,"duration",".009"))&&fails(()=>C.clipTimeValue(c,"start","86401"))&&C.clipTimeValue({...c,audioPath:undefined},"duration","4")===4&&fails(()=>C.clipTimeValue({...c,audioPath:undefined},"duration","86401")));
 const odd={...c,start:86401};
 check("unchanged legacy timing remains editable",C.clipTimeValue(odd,"start","86401")===86401&&fails(()=>C.clipTimeValue(odd,"start","86402")));
}
{
 const id=n=>`${String(n).padStart(8,"0")}-1111-4111-8111-111111111111`;
 const face={id:id(2),type:"facial",name:"Visage",volume:1,muted:false,solo:true,order:0},audio={...face,id:id(3),type:"dialogue",solo:false,order:1};
 const f={id:id(4),trackId:face.id,start:1,duration:1,offset:.5,sourceDuration:2,authorId:id(9),authorName:"A",color:"#123456",facePath:"face/"+id(4)+".face"},a={id:id(5),trackId:audio.id,start:1,duration:1,offset:0,authorId:id(9),authorName:"A",color:"#123456",audioPath:"audio/"+id(5)+".wav",mimeType:"audio/wav"};
 const p={schemaVersion:1,id:id(1),name:"Test visage",archived:false,tracks:[face,audio],clips:[f,a]};
 check("face tracks validate and do not interfere with audio solo",C.validate(p)===p&&C.active(p).length===1&&C.active(p)[0].id===a.id&&!C.compatibleTracks(face,audio));
 const fails=fn=>{try{fn();return false;}catch{return true;}};
 check("face clip paths and bounds validated",fails(()=>C.validate({...p,clips:[{...f,facePath:"../a.face"}]}))&&fails(()=>C.validate({...p,clips:[{...f,trackId:audio.id}]}))&&fails(()=>C.validate({...p,clips:[{...f,duration:8}]}))&&fails(()=>C.clipTimeValue(f,"duration","1.5")));
 const [l,r]=C.split(f,1.4,id(6));const after={...p,clips:[l,r,a]};
 check("face clip split, trim, history and scenes preserve source ranges",C.validate(after)===after&&r.facePath==="face/"+id(6)+".face"&&Math.abs(r.offset-.9)<1e-9&&C.trim(f,"right",20).duration===1.5&&C.eq(C.applyHistory(after,C.historyPatch(p,after)),p)&&C.sceneView(C.withScenes(p),p.id).clips.length===2);
 const rigged={...f,rigPath:"rig/"+f.id+".json.gz"},both=C.split(rigged,1.4,id(6));
 check("animation sidecar optional and shared across split/trim",C.validate({...p,clips:both}).clips.every(x=>x.rigPath===rigged.rigPath)&&C.mediaPaths(rigged).length===2&&C.mediaPaths(f).length===1&&C.trim(rigged,"right",.1).rigPath===rigged.rigPath);
 check("invalid animation path and animation on audio rejected",fails(()=>C.validate({...p,clips:[{...f,rigPath:"../a.json"}]}))&&fails(()=>C.validate({...p,clips:[{...a,rigPath:rigged.rigPath}]})));
}

{
 const first={id:"one",facePath:"face/one.face",faceTakeId:"take",start:1,duration:1,offset:.12},next={...first,id:"two",facePath:"face/two.face",start:2},audio={id:"audio",start:1,audioPath:"audio/a.wav"},other={...first,id:"other",faceTakeId:"other",start:5};
 const clips=[first,next,audio,other],shift=C.shiftFaceClips(clips,"one",-120,true);
 check("millisecond recalage shifts only the selected facial take, preserving clip offsets and duration",shift[0].start===.88&&shift[1].start===1.88&&shift[0].offset===.12&&shift[0].duration===1&&shift[2]===audio&&shift[3]===other&&C.shiftFaceClips(clips,"one",40)[1]===next);
 let rejected=false;try{C.shiftFaceClips(clips,"one",-2000,true);}catch{rejected=true;}check("recalage never silently clamps a take outside timeline",rejected);
}
