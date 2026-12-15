import {C} from "./core.mjs";
(function browserApp(){
"use strict";
const $=id=>document.getElementById(id),copy=x=>structuredClone(x),uid=()=>crypto.randomUUID(),root="Sync-Data/projects",repo="JeanTaniban/AnimationsTests",branch="main",api="https://api.github.com/repos/"+repo;
const labels={dialogue:"Dialogue",voiceover:"Voix off",vocal_note:"Commentaire vocal",text_note:"Commentaire écrit"};
let config={name:"",color:"#3885e8",id:uid(),token:"",remember:false},records={},selected="",trackId="",position=0,zoom=45,db,busy=false,polling=false,recording=null,playing=null,timer,etag="",status="Local",persistChain=Promise.resolve();
function msg(s=""){ $("message").textContent=s;}
function setStatus(s){status=s;$("status").textContent=s;}
function project(){return records[selected]?.local;}
function length(){return Math.max(10,...(project()?.clips||[]).map(c=>c.start+c.duration+2));}
function req(r){return new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
async function openDB(){const r=indexedDB.open("sync-animations-v1",1);r.onupgradeneeded=()=>{r.result.createObjectStore("meta");r.result.createObjectStore("audio");};return req(r);}
function get(store,key){return req(db.transaction(store).objectStore(store).get(key));}
function put(store,key,value){return new Promise((ok,no)=>{const t=db.transaction(store,"readwrite");t.objectStore(store).put(value,key);t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||Error("Sauvegarde interrompue"));});}
function persist(){const state=copy({records,selected});persistChain=persistChain.catch(()=>{}).then(()=>put("meta","state",state));return persistChain;}
function saveConfig(){const local={...config,token:config.remember?config.token:""};localStorage.setItem("sync-profile",JSON.stringify(local));}
function schedule(){if(config.token&&navigator.onLine)setStatus("Modifications en attente");clearTimeout(timer);timer=setTimeout(()=>sync(),2000);}
function idle(){return !busy&&!recording&&!playing;}
async function task(fn){if(!idle())return;busy=true;renderControls();try{await fn();}catch(e){msg(e.message||String(e));}finally{busy=false;render();}}
async function edit(fn){if(!project())throw Error("Créez un projet.");const old=copy(records[selected]);try{const draft=copy(old.local);fn(draft);C.validate(draft);records[selected].local=draft;records[selected].dirty=true;await persist();}catch(e){records[selected]=old;throw e;}schedule();}
function makeProject(name){const id=uid();return {schemaVersion:1,id,name,archived:false,tracks:Object.keys(labels).map((type,order)=>({id:uid(),name:labels[type],type,order,volume:1,muted:false,solo:false})),clips:[]};}
function choose(id){selected=id;trackId="";position=0;render();}
function track(){return project()?.tracks.find(t=>t.id===trackId);}
function needTrack(text){const t=track();if(!t||((t.type==="text_note")!==text))throw Error(text?"Choisissez une piste de commentaires écrits.":"Choisissez une piste audio.");return t;}
function clipInfo(t){if(!config.name.trim())throw Error("Renseignez votre prénom dans Configuration.");return {id:uid(),trackId:t.id,start:position,duration:1,offset:0,authorId:config.id,authorName:config.name,color:config.color};}
function numberPrompt(label,value,min=0){const s=prompt(label,String(value));if(s===null)return null;if(!s.trim())throw Error("Valeur vide");const n=Number(s.replace(",","."));if(!Number.isFinite(n)||n<min)throw Error("Valeur incorrecte");return n;}
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;}
function button(txt,fn){const b=el("button",txt);b.onclick=e=>{e.stopPropagation();task(fn);};return b;}
function options(node,items,value){node.replaceChildren(...items.map(([v,n])=>{const o=el("option",n);o.value=v;return o;}));node.value=value;}
function renderControls(){const p=project(),lock=busy||!!playing||!!recording,has=!!p;for(const id of ["projects","create","rename","archive","sync","play","record","import","note","addTrack","export","tracks","settings"])$(id).disabled=lock||(!has&&["rename","archive","play","record","import","note","addTrack","export","tracks"].includes(id));$("record").disabled=busy||!!playing||!has;$("record").textContent=recording?"■ Terminer":"● Micro";$("record").classList.toggle("recording",!!recording);$("stop").disabled=!playing;$("rewind").disabled=lock||!has;$("resolve").hidden=!records[selected]?.conflict;$("resolve").disabled=lock;$("position").disabled=lock;$("zoom").disabled=lock;}
function setPosition(n){position=Math.min(86400,Math.max(0,Number(n)||0));$("position").value=position.toFixed(2);const cur=$("timeline").querySelector(".cursor");if(cur){const h=$("timeline").querySelector(".trackhead");cur.style.left=(h?.offsetWidth||170)+position*zoom+"px";}}
function render(){
const p=project(),items=Object.values(records).filter(r=>!r.local.archived||r.local.id===selected||r.conflict).sort((a,b)=>a.local.name.localeCompare(b.local.name));
options($("projects"),[["","Choisir un projet"],...items.map(r=>[r.local.id,r.local.name+(r.local.archived?" (archivé)":"")+(r.conflict?" ⚠":r.dirty?" •":"")])],selected);
const ts=(p?.tracks||[]).slice().sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));if(!ts.some(t=>t.id===trackId))trackId=ts[0]?.id||"";
options($("tracks"),ts.map(t=>[t.id,t.name]),trackId);
const main=$("timeline"),sx=main.scrollLeft,sy=main.scrollTop;main.replaceChildren();
if(!p){main.append(el("p","Créez un projet ou synchronisez GitHub."));renderControls();return;}
const sheet=el("div",undefined,"sheet"),width=Math.min(1000000,length()*zoom+35),ruler=el("div",undefined,"track ruler"),rh=el("div","Temps (s)","trackhead"),rl=el("div",undefined,"lane");rl.style.width=width+"px";rl.style.backgroundSize=zoom+"px 100%";for(let s=0;s<width/zoom;s+=Math.max(1,Math.ceil(55/zoom))){const tick=el("span",String(s),"tick");tick.style.left=s*zoom+"px";rl.append(tick);}ruler.append(rh,rl);sheet.append(ruler);
function laneClick(e){if(!idle())return;setPosition(Math.max(0,(e.clientX-e.currentTarget.getBoundingClientRect().left)/zoom));}
rl.onclick=laneClick;
for(const t of ts){const row=el("div",undefined,"track"),h=el("div",undefined,"trackhead"+(t.id===trackId?" selected":"")),title=el("strong",t.name);h.append(title,el("small",labels[t.type]));h.onclick=()=>{if(idle()){trackId=t.id;render();}};
h.append(button(t.muted?"Muet ✓":"Mute",()=>edit(p=>{p.tracks.find(x=>x.id===t.id).muted=!t.muted;})),button(t.solo?"Solo ✓":"Solo",()=>edit(p=>{p.tracks.find(x=>x.id===t.id).solo=!t.solo;})),button("⋯",async()=>{const action=prompt("Piste : n = renommer, v = volume, s = supprimer, h = monter, b = descendre","n");if(action==="n"){const name=prompt("Nom de piste",t.name);if(name?.trim())await edit(p=>p.tracks.find(x=>x.id===t.id).name=name.trim());}if(action==="v"){const n=numberPrompt("Volume (0–100)",Math.round(t.volume*100));if(n!==null&&n<=100)await edit(p=>p.tracks.find(x=>x.id===t.id).volume=n/100);}if(action==="s"&&confirm("Supprimer cette piste et ses clips ?"))await edit(p=>{p.tracks=p.tracks.filter(x=>x.id!==t.id);p.clips=p.clips.filter(x=>x.trackId!==t.id);});if(action==="h"||action==="b"){const i=ts.findIndex(x=>x.id===t.id),j=i+(action==="h"?-1:1);if(j>=0&&j<ts.length)await edit(p=>{const a=ts.map(x=>x.id);[a[i],a[j]]=[a[j],a[i]];p.tracks.forEach(x=>x.order=a.indexOf(x.id));});}}));
const lane=el("div",undefined,"lane");lane.style.width=width+"px";lane.style.backgroundSize=zoom+"px 100%";lane.onclick=e=>{if(idle()){trackId=t.id;laneClick(e);$("tracks").value=trackId;main.querySelectorAll(".trackhead").forEach(x=>x.classList.remove("selected"));h.classList.add("selected");}};
const layout=C.layout(p.clips.filter(c=>c.trackId===t.id),22/zoom);lane.style.minHeight=(layout.levels*63+13)+"px";for(const {clip:c,level} of layout.rows){const b=button(t.type==="text_note"?c.text:"♪ "+c.authorName,()=>modifyClip(c));b.className="clip";b.style.left=c.start*zoom+"px";b.style.top=(10+level*63)+"px";b.style.width=Math.max(22,c.duration*zoom)+"px";b.style.backgroundColor=c.color;b.title=(c.text||"Audio")+" — "+c.authorName;b.append(el("small",c.authorName+" · "+c.duration.toFixed(1)+" s"));lane.append(b);}row.append(h,lane);sheet.append(row);}
sheet.append(el("div",undefined,"cursor"));main.append(sheet);main.scrollLeft=sx;main.scrollTop=sy;setPosition(position);renderControls();
}
async function modifyClip(c){const action=prompt("Clip : d = déplacer, t = texte, r = raccourcir, p = piste, s = supprimer","d");if(action==="d"){const n=numberPrompt("Début (secondes)",c.start);if(n!==null)await edit(p=>p.clips.find(x=>x.id===c.id).start=n);}if(action==="t"&&"text"in c){const s=prompt("Commentaire",c.text);if(s!==null)await edit(p=>p.clips.find(x=>x.id===c.id).text=s);}if(action==="r"){const n=numberPrompt("Durée (secondes, maximum "+c.duration+")",c.duration,0.01);if(n!==null){if(c.audioPath&&n>c.duration)throw Error("Durée supérieure au clip disponible");await edit(p=>p.clips.find(x=>x.id===c.id).duration=n);}}if(action==="p"){const type=project().tracks.find(t=>t.id===c.trackId).type,ts=project().tracks.filter(t=>(t.type==="text_note")===(type==="text_note"));const n=numberPrompt(ts.map((t,i)=>i+" : "+t.name).join("\n"),0);if(n!==null&&Number.isInteger(n)&&ts[n])await edit(p=>p.clips.find(x=>x.id===c.id).trackId=ts[n].id);}if(action==="s"&&confirm("Supprimer ce clip ?"))await edit(p=>p.clips=p.clips.filter(x=>x.id!==c.id));}
function path(p,suffix){return root+"/"+p.id+"/"+suffix;}
function enc(s){return b64(new TextEncoder().encode(s));}
function b64(arr){let s="";for(let i=0;i<arr.length;i+=0x6000)s+=String.fromCharCode(...arr.subarray(i,i+0x6000));return btoa(s);}
function dec(s){return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),x=>x.charCodeAt(0)));}
async function gh(endpoint,{method="GET",body,accept="application/vnd.github+json",tag="",allow404=false}={}){if(!config.token)throw Error("Token GitHub absent");const h={Accept:accept,Authorization:"Bearer "+config.token,"X-GitHub-Api-Version":"2022-11-28"};if(body)h["Content-Type"]="application/json";if(tag)h["If-None-Match"]=tag;const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);let r;try{r=await fetch(api+endpoint,{method,headers:h,body:body?JSON.stringify(body):undefined,cache:"no-store",signal:controller.signal});}catch(e){if(e.name==="AbortError")throw Error("GitHub : délai de connexion dépassé");throw e;}finally{clearTimeout(timeout);}if(r.status===304||(allow404&&r.status===404))return r;if(!r.ok){const e=Error("GitHub : HTTP "+r.status+(r.status===401?" — token invalide":r.status===403?" — accès ou quota":""));e.code=r.status;throw e;}return r;}
function contents(p){return "/contents/"+p.split("/").map(encodeURIComponent).join("/");}
async function readFile(p,allow404=false){const r=await gh(contents(p)+"?ref="+branch,{allow404});if(r.status===404)return null;return r.json();}
async function manifest(id){const m=await readFile(root+"/"+id+"/project.json",true);if(!m)return null;const p=C.validate(JSON.parse(dec(m.content)));if(p.id!==id)throw Error("Identifiant de projet distant incohérent");return {p,sha:m.sha};}
async function writeFile(p,content,sha){const r=await gh(contents(p),{method:"PUT",body:{message:"Sync : "+p,content,branch,...(sha?{sha}:{})}});return (await r.json()).content.sha;}
async function audioBlob(p,c){let b=await get("audio",p.id+"/"+c.audioPath);if(!b){const r=await gh(contents(path(p,c.audioPath))+"?ref="+branch,{accept:"application/vnd.github.raw+json"});b=await r.blob();await put("audio",p.id+"/"+c.audioPath,b);}return b;}
async function uploadAudio(p,remote){const known=new Set((remote?.clips||[]).filter(c=>c.audioPath).map(c=>c.audioPath));for(const c of p.clips){if(!c.audioPath||known.has(c.audioPath))continue;const local=await get("audio",p.id+"/"+c.audioPath);const existing=await readFile(path(p,c.audioPath),true);if(existing){if(local){const distant=await (await gh(contents(path(p,c.audioPath))+"?ref="+branch,{accept:"application/vnd.github.raw+json"})).arrayBuffer();const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",await local.arrayBuffer()),crypto.subtle.digest("SHA-256",distant)]);if(b64(new Uint8Array(a))!==b64(new Uint8Array(b)))throw Error("Conflit : audio différent pour "+c.id);}continue;}if(!local)throw Error("Audio local introuvable : "+c.id);if(local.size>10*1024*1024)throw Error("Audio supérieur à 10 Mio");await writeFile(path(p,c.audioPath),b64(new Uint8Array(await local.arrayBuffer())));}}
async function sync(force=false){
if(!idle()||polling)return;if(!config.token){setStatus("Local · token absent");return;}if(!navigator.onLine){setStatus("Hors connexion");return;}
polling=true;let locked=false;
try{
 await persistChain;
 const ref=await gh("/git/ref/heads/"+branch,{tag:force?"":etag});
 if(!idle())return;
 const changed=ref.status!==304,newTag=ref.headers.get("ETag")||etag;
 if(!changed&&!force&&!Object.values(records).some(r=>r.dirty)){setStatus(Object.values(records).some(r=>r.conflict)?"Conflit · brouillon conservé":"Synchronisé");return;}
 busy=true;locked=true;renderControls();setStatus("Synchronisation…");
 const issues=[];
 if(changed||force){
  const dir=await gh(contents(root)+"?ref="+branch,{allow404:true});
  const list=dir.status===404?[]:await dir.json();
  if(!Array.isArray(list))throw Error("Liste des projets invalide");
  for(const d of list.filter(x=>x.type==="dir"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.name))){
   try{
    const r=await manifest(d.name);if(!r)continue;const old=records[d.name];
    if(!old)records[d.name]={local:r.p,base:copy(r.p),sha:r.sha,dirty:false};
    else if(!old.dirty&&old.sha!==r.sha){old.local=r.p;old.base=copy(r.p);old.sha=r.sha;delete old.conflict;delete old.remote;}
    else if(old.dirty&&old.sha!==r.sha){try{old.local=C.merge(old.base,old.local,r.p);old.base=copy(r.p);old.sha=r.sha;delete old.conflict;delete old.remote;}catch(e){old.conflict=e.message;old.remote=r;}}
   }catch(e){issues.push(d.name+": "+e.message);}
  }
 }
 for(const r of Object.values(records)){
  if(!r.dirty||r.conflict)continue;
  try{
   const remote=await manifest(r.local.id);
   try{if(remote&&remote.sha!==r.sha){r.local=C.merge(r.base,r.local,remote.p);r.base=copy(remote.p);r.sha=remote.sha;}else if(!remote&&r.sha)throw Error("Conflit : projet distant disparu");}catch(e){r.conflict=e.message;r.remote=remote;await persist();continue;}
   await uploadAudio(r.local,remote?.p);
   const sha=await writeFile(path(r.local,"project.json"),enc(JSON.stringify(r.local,null,2)+"\n"),r.sha);
   r.base=copy(r.local);r.sha=sha;r.dirty=false;delete r.remote;await persist();
  }catch(e){issues.push(r.local.name+": "+e.message);}
 }
 await persist();etag=issues.length?"":newTag;
 const conflicts=Object.values(records).filter(r=>r.conflict);
 setStatus(conflicts.length?"Conflit · brouillon conservé":issues.length?"Erreur · réessai":Object.values(records).some(r=>r.dirty)?"En attente":"Synchronisé");
 if(conflicts.length||issues.length)msg([...conflicts.map(r=>r.local.name+" — "+r.conflict),...issues].join("\n"));
 else msg("");
}catch(e){setStatus(navigator.onLine?"Erreur de synchronisation":"Hors connexion");msg(e.message);if(locked)try{await persist();}catch(_){}}
finally{polling=false;if(locked){busy=false;render();}}
}
async function resolveConflict(){
 const r=records[selected];if(!r?.conflict)return;
 const choice=prompt("Résolution du conflit :\n1 = préférer mes modifications sur les éléments en conflit\n2 = préférer les modifications distantes sur ces éléments\n3 = conserver une copie indépendante de mon projet et récupérer la version distante","1");
 if(!["1","2","3"].includes(choice))return;
 const remote=await manifest(r.local.id);if(!remote)throw Error("Projet distant absent ; exportez le brouillon JSON.");
 await put("meta","backup-"+r.local.id+"-"+uid(),copy(r));
 if(choice==="3"){
  const p=copy(r.local);const oldId=p.id;p.id=uid();p.name+=" (copie locale)";p.archived=false;
  for(const c of p.clips.filter(x=>x.audioPath)){const b=await audioBlob(r.local,c);await put("audio",p.id+"/"+c.audioPath,b);}
  records[p.id]={local:p,base:null,sha:null,dirty:true};
  records[oldId]={local:remote.p,base:copy(remote.p),sha:remote.sha,dirty:false};choose(p.id);
 }else{
  const merged=C.merge(r.base,r.local,remote.p,choice==="1"?"local":"remote");
  r.local=merged;r.base=copy(remote.p);r.sha=remote.sha;r.dirty=!C.eq(merged,remote.p);delete r.conflict;delete r.remote;
 }
 await persist();schedule();msg("Conflit résolu ; sauvegarde locale de l'état précédent conservée.");
}
function extension(file,type){const m=(file?.name||"").match(/\.(webm|ogg|wav|mp3|m4a|aac|flac|mp4)$/i);if(m)return m[1].toLowerCase();if(type.includes("webm"))return "webm";if(type.includes("ogg"))return "ogg";if(type.includes("mp4"))return "m4a";if(type.includes("wav"))return "wav";if(type.includes("mpeg"))return "mp3";throw Error("Format audio non pris en charge");}
async function durationOf(blob){const ac=new AudioContext();try{return (await ac.decodeAudioData(await blob.arrayBuffer())).duration;}finally{await ac.close();}}
async function addAudio(blob,info){if(blob.size>10*1024*1024)throw Error("Fichier audio limité à 10 Mio pour la V0");const mime=blob.type||"application/octet-stream",ext=extension(blob,mime),duration=await durationOf(blob);if(!Number.isFinite(duration)||duration<=0)throw Error("Audio vide");const c={...info,duration,mimeType:mime,audioPath:"audio/"+info.id+"."+ext};await put("audio",selected+"/"+c.audioPath,blob);await edit(p=>p.clips.push(c));}
async function recordToggle(){if(recording){if(recording.rec.state!=="inactive")recording.rec.stop();return;}if(!idle())return;busy=true;renderControls();let stream;try{const info=clipInfo(needTrack(false));if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error("Micro indisponible : HTTPS et navigateur compatible requis");stream=await navigator.mediaDevices.getUserMedia({audio:true});const type=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(x=>MediaRecorder.isTypeSupported(x));const rec=new MediaRecorder(stream,type?{mimeType:type}:undefined),chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.onstop=async()=>{busy=true;recording=null;stream.getTracks().forEach(t=>t.stop());try{await addAudio(new Blob(chunks,{type:rec.mimeType||type||"audio/webm"}),info);msg("Enregistrement sauvegardé.");}catch(e){msg(e.message);}finally{busy=false;render();}};rec.onerror=e=>{stream.getTracks().forEach(t=>t.stop());recording=null;busy=false;msg(e.error?.message||"Erreur micro");render();};rec.start(1000);recording={rec};msg("Enregistrement en cours…");}catch(e){stream?.getTracks().forEach(t=>t.stop());msg(e.message);}finally{busy=false;renderControls();}}
async function play(){
if(!idle()||!project())return;busy=true;renderControls();const ac=new AudioContext();let nodes=[];try{await ac.resume();const p=copy(project()),from=position,clips=C.active(p).filter(c=>c.start+c.duration>from),decoded=[];
for(const c of clips){const b=await audioBlob(p,c),buffer=await ac.decodeAudioData(await b.arrayBuffer());if(c.offset+c.duration>buffer.duration+.08)throw Error("Durée audio incohérente : "+c.id);decoded.push({c,buffer});}
if(!decoded.length){await ac.close();msg("Aucun audio actif après le curseur.");return;}const when=ac.currentTime+.12,end=Math.max(from,...p.clips.map(c=>c.start+c.duration));for(const {c,buffer} of decoded){const delta=Math.max(0,from-c.start),offset=c.offset+delta,remain=Math.min(c.duration-delta,buffer.duration-offset);if(remain<=0)continue;const source=ac.createBufferSource(),gain=ac.createGain();source.buffer=buffer;gain.gain.value=p.tracks.find(t=>t.id===c.trackId).volume;source.connect(gain);gain.connect(ac.destination);source.start(when+Math.max(0,c.start-from),offset,remain);nodes.push(source);}
playing={ac,nodes,when,from,end};function frame(){if(!playing)return;setPosition(Math.min(end,from+Math.max(0,ac.currentTime-when)));if(position>=end)stop();else requestAnimationFrame(frame);}requestAnimationFrame(frame);msg("Lecture commune.");}
catch(e){nodes.forEach(n=>{try{n.stop();}catch(_){}});await ac.close();msg(e.message);}
finally{busy=false;renderControls();}}
function stop(){if(!playing)return;const p=playing;playing=null;p.nodes.forEach(n=>{try{n.stop();}catch(_){}});p.ac.close();renderControls();}
function download(name,data){const a=el("a");const url=URL.createObjectURL(new Blob([data],{type:"application/json"}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
async function init(){
if(navigator.locks){let ready;const acquired=new Promise(resolve=>ready=resolve);navigator.locks.request("sync-animations-v1",{ifAvailable:true},async lock=>{ready(!!lock);if(lock)await new Promise(()=>{});}).catch(()=>ready(true));if(!await acquired){document.querySelectorAll("button,input,select").forEach(e=>e.disabled=true);setStatus("Autre onglet actif");msg("Fermez l’autre onglet Sync puis rechargez cette page.");return;}}
db=await openDB();try{const c=JSON.parse(localStorage.getItem("sync-profile")||"null");if(c)config={...config,...c};}catch(_){}const state=await get("meta","state");if(state){records=state.records||{};selected=state.selected||"";}if(!records[selected])selected=Object.keys(records).find(k=>!records[k].local.archived)||"";
$("settings").onclick=()=>{$("name").value=config.name;$("color").value=config.color;$("token").value=config.token;$("remember").checked=config.remember;$("config").showModal();};$("closeConfig").onclick=()=>$("config").close();$("configForm").onsubmit=e=>{e.preventDefault();config={...config,name:$("name").value.trim(),color:$("color").value,token:$("token").value.trim(),remember:$("remember").checked};saveConfig();etag="";$("config").close();sync(true);};
$("projects").onchange=()=>task(async()=>{choose($("projects").value);await persist();});$("create").onclick=()=>task(async()=>{const name=prompt("Nom du nouveau projet");if(!name?.trim())return;const p=makeProject(name.trim());records[p.id]={local:p,base:null,sha:null,dirty:true};choose(p.id);await persist();schedule();});$("rename").onclick=()=>task(async()=>{const n=prompt("Nom du projet",project().name);if(n?.trim())await edit(p=>p.name=n.trim());});$("archive").onclick=()=>task(async()=>{if(confirm("Archiver ce projet ? Les données sont conservées.")){await edit(p=>p.archived=true);choose("");await persist();}});$("sync").onclick=()=>sync(true);$("resolve").onclick=()=>task(resolveConflict);$("rewind").onclick=()=>setPosition(0);
$("tracks").onchange=()=>{trackId=$("tracks").value;render();};$("position").onchange=()=>setPosition(Number($("position").value));$("zoom").oninput=()=>{zoom=Number($("zoom").value);render();};
$("addTrack").onclick=()=>task(async()=>{const key=prompt("Type : 1 dialogue, 2 voix off, 3 note vocale, 4 texte","1");const type=Object.keys(labels)[Number(key)-1];if(!type)return;const n=prompt("Nom",labels[type]);if(n?.trim()){const id=uid();await edit(p=>p.tracks.push({id,type,name:n.trim(),order:Math.max(-1,...p.tracks.map(t=>t.order))+1,volume:1,muted:false,solo:false}));trackId=id;}});$("note").onclick=()=>task(async()=>{const c=clipInfo(needTrack(true)),s=prompt("Commentaire écrit");if(s?.trim()){const n=numberPrompt("Durée d'affichage (secondes)",3,.01);if(n!==null)await edit(p=>p.clips.push({...c,text:s,duration:n}));}});
$("record").onclick=recordToggle;$("import").onclick=()=>{try{needTrack(false);$("audioFile").click();}catch(e){msg(e.message);}};$("audioFile").onchange=()=>{const f=$("audioFile").files[0];$("audioFile").value="";if(f)task(()=>addAudio(f,clipInfo(needTrack(false))));};
$("play").onclick=play;$("stop").onclick=stop;$("export").onclick=()=>task(async()=>{const r=records[selected];download(r.local.id+".json",JSON.stringify(r.conflict?{local:r.local,base:r.base,remote:r.remote?.p,conflict:r.conflict}:r.local,null,2));});
window.addEventListener("online",()=>sync(true));window.addEventListener("offline",()=>setStatus("Hors connexion"));document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync(true);});setInterval(()=>{if(!document.hidden)sync();},10000);render();setStatus(config.token?"Connexion…":"Local · token absent");if(!config.name)$("settings").click();if(config.token)sync(true);
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(e=>msg("Cache PWA indisponible : "+e.message));
}
init().catch(e=>{setStatus("Erreur");msg(e.message);});
})();
