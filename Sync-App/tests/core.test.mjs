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
