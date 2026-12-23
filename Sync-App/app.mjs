import {C} from "./core.mjs";
import {decodeFaceBlob,compressFaceBlob,unpackFaceBlob,unpackPreview} from "./face-data.mjs";
import {ALL_POSES,HEAD_POSES,setupPoses,summarizePose,buildCalibration,validCalibration,REQUIRED_POSES,VISEMES,editCalibrationPoses,recognizeCapturedPose,sadnessDiagnostics,emotionQuality} from "./face-calibration.mjs";
import {drawFace,referencePose,faceRig} from "./face-preview.mjs";
import {buildAnimationBlob,decodeAnimationBlob} from "./face-animation.mjs";
import {PROFILE_ROOT,profileId,validateProfileDoc,profilesFrom,loadProfileRecords,withLocalProfiles,pendingProfile,plannedProfile,integrateProfile,resolveProfile} from "./face-profile-sync.mjs";
(function browserApp(){
"use strict";
const $=id=>document.getElementById(id),copy=x=>structuredClone(x),uid=()=>crypto.randomUUID(),root="Sync-Data/projects",repo="JeanTaniban/AnimationsTests",branch="main",api="https://api.github.com/repos/"+repo;
const labels={dialogue:"Dialogue",voiceover:"Voix off",vocal_note:"Commentaire vocal",text_note:"Commentaire écrit",facial:"Expressions faciales"};
let config={name:"",color:"#3885e8",id:uid(),token:"",remember:false},records={},selected="",sceneId="",trackId="",position=0,zoom=45,db,busy=false,polling=false,recording=null,playing=null,timer,etag="",status="Local",persistChain=Promise.resolve(),monitorEnabled=false,lastPan=0,followSuspended=false,viewLeft=0,viewTop=0,suppressClickUntil=0,gesture=null,syncAgain=false,folderShas=new Map(),editMode=false,selectedClip='',drag=null,scrub=null,preparing=false,micPrefs=C.micPreset(),micLast=null;
let captureMode="audio",lastAudioTrack="",facePreviewOpen=false,facePaint=0,playPreparing=false;const faceCache=new Map(),facePending=new Map(),faceFailures=new Set();
let faceProfiles=[],faceProfileRecords={},activeFaceProfile="",setup=null,preparingFaceSession=null,profileSharing="",profileStorageError="",profilePersisting=false;
function msg(s=""){ $("message").textContent=s;}
function setStatus(s){status=s;$("status").textContent=s;$("foldScope").dataset.status=s;$("foldTop").dataset.alert=String(/conflit|erreur/i.test(s));}
function fullProject(){return records[selected]?.local;}
function currentScene(){const p=fullProject();if(!p)return null;const scenes=C.orderedScenes(p);return scenes.find(s=>s.id===sceneId)||scenes[0];}
function project(){const p=fullProject();return p?C.sceneView(p,currentScene().id):p;}
function renderSceneBar(){const p=fullProject(),s=currentScene();if(s&&sceneId!==s.id){sceneId=s.id;trackId="";selectedClip="";position=0;}else if(!s)sceneId="";
 const scenes=p?C.orderedScenes(p):[];options($("scenes"),scenes.length?scenes.map((s,i)=>[s.id,(i+1)+". "+s.name]):[["","Aucune scène"]],sceneId);
 $("sceneDescription").textContent=s?.description||"";$("sceneDescription").title=s?.description||"";
 const scope=[p?.name,s?.name].filter(Boolean).join(" / ")||"Aucun projet";$("foldScope").textContent=scope;$("foldScope").title=scope;$("foldTop").title=scope;
 renderSceneControls();}
function renderSceneControls(){const p=fullProject(),scenes=p?C.orderedScenes(p):[],i=scenes.findIndex(s=>s.id===currentScene()?.id),lock=busy||!!playing||!!recording||!!drag||!!scrub||!p;
 for(const id of ["scenes","createScene","editScene","artDirection","sceneUp","sceneDown"])$(id).disabled=lock;
 $("sceneUp").disabled=lock||i<=0;$("sceneDown").disabled=lock||i<0||i>=scenes.length-1;}
function chooseScene(id){const p=fullProject();if(!p||!C.orderedScenes(p).some(s=>s.id===id))throw Error("Scène absente");sceneId=id;trackId="";selectedClip="";closeMenu();position=0;render();$("timeline").scrollLeft=0;$("timeline").scrollTop=0;refreshNavigation();}
function sceneFields(s){return [{key:"name",label:"Nom de la scène",value:s.name},{key:"description",label:"Description",kind:"textarea",required:false,value:s.description}];}
async function createScene(){const p=fullProject(),v=await ask("Nouvelle scène",sceneFields({name:"Scène "+(C.orderedScenes(p).length+1),description:""}),{submit:"Créer",description:"Cette scène fait partie de « "+p.name+" » et partage sa direction artistique."});if(!v?.name.trim())return;const id=uid();await editFull(d=>C.addScene(d,{id,name:v.name.trim(),description:v.description},makeProject("Pistes").tracks));chooseScene(id);await persist();}
async function editSceneProperties(){const s=currentScene(),v=await ask("Propriétés de la scène",sceneFields(s));if(!v?.name.trim())return;await editFull(d=>{const p=C.withScenes(d);return {...p,scenes:p.scenes.map(x=>x.id===s.id?{...x,name:v.name.trim(),description:v.description}:x)};});}
async function editArtDirection(){const p=fullProject(),v=await ask("Direction artistique du projet",[{key:"direction",label:"Direction artistique commune",kind:"textarea",required:false,value:p.artDirection||""}],{description:"Style, personnages et règles de continuité pour toutes les scènes du projet."});if(!v)return;await editFull(d=>({...C.withScenes(d),artDirection:v.direction}));}

function length(){return Math.max(20,...(project()?.clips||[]).map(c=>c.start+c.duration+2),recording?recording.info.start+elapsed(recording)+12:0);}
function elapsed(r){return Math.max(0,(performance.now()-r.started)/1000);}
function req(r){return new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
async function openDB(){const r=indexedDB.open("sync-animations-v1",1);r.onupgradeneeded=()=>{r.result.createObjectStore("meta");r.result.createObjectStore("audio");};return req(r);}
function get(store,key){return req(db.transaction(store).objectStore(store).get(key));}
function put(store,key,value){return new Promise((ok,no)=>{const t=db.transaction(store,"readwrite");t.objectStore(store).put(value,key);t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||Error("Sauvegarde interrompue"));});}
function persist(){const state=copy({records,selected,sceneId});persistChain=persistChain.catch(()=>{}).then(()=>put("meta","state",state));return persistChain;}
function saveConfig(){const local={...config,token:config.remember?config.token:""};localStorage.setItem("sync-profile",JSON.stringify(local));}
function schedule(){if(!polling&&config.token&&navigator.onLine)setStatus("Modifications en attente");clearTimeout(timer);timer=setTimeout(()=>sync(),2000);}
function idle(){return !busy&&!profilePersisting&&!recording&&!playing&&!drag&&!scrub&&!$("config").open&&!$("editor").open&&!$("micDialog").open&&!$("faceSetupDialog").open;}
async function task(fn){if(!idle())return;busy=true;renderControls();try{await fn();}catch(e){msg(e.message||String(e));}finally{busy=false;render();}}
const HISTORY_LIMIT=50;
function historyOf(r){return r?.history||{undo:[],redo:[]};}
async function edit(fn){const s=currentScene();if(!s)throw Error("Créez un projet.");return editFull(d=>C.editScene(d,s.id,fn));}
async function editFull(fn){if(!fullProject())throw Error("Créez un projet.");const id=selected,old=copy(records[id]),r=records[id];try{
 const original=copy(old.local),draft=fn(original)||original;C.validate(draft);const patch=C.historyPatch(old.local,draft);
 if(C.eq(old.local,draft))return;
 const hist=historyOf(r);r.history={undo:patch.length?[...hist.undo,patch].slice(-HISTORY_LIMIT):hist.undo,redo:[]};
 r.local=draft;r.dirty=true;await persist();
 }catch(e){records[id]=old;throw e;}schedule();}
async function historyStep(redo=false){
 const id=selected,r=records[id];if(!r||r.conflict||r.resolution)return;
 const old=copy(r),hist=historyOf(r),from=redo?"redo":"undo",to=redo?"undo":"redo",patch=hist[from].at(-1);if(!patch)return;
 let next;
 try{next=C.applyHistory(r.local,patch,redo);}
 catch(e){if(!await confirmAction("Action impossible à "+(redo?"rétablir":"annuler"),e.message+" Les modifications actuelles restent intactes. Ignorer cette entrée de l’historique ?","Ignorer"))return;
  try{r.history={...hist,[from]:hist[from].slice(0,-1)};await persist();}catch(err){records[id]=old;throw err;}msg("Entrée ignorée, projet inchangé.");return;
 }
 try{r.local=next;r.history={...hist,[from]:hist[from].slice(0,-1),[to]:[...hist[to],patch].slice(-HISTORY_LIMIT)};r.dirty=polling||!r.base||!C.eq(next,r.base);await persist();}
 catch(e){records[id]=old;throw e;}
 schedule();msg(redo?"Action rétablie.":"Action annulée.");
}
function renderHistoryControls(){
 const r=records[selected],hist=historyOf(r),lock=busy||!!playing||!!recording||!!drag||!r||!!r.conflict||!!r.resolution;
 $("undo").disabled=lock||!hist.undo.length;$("redo").disabled=lock||!hist.redo.length;
 $("undo").title="Annuler (Ctrl+Z) · "+hist.undo.length+" action(s)";$("redo").title="Rétablir (Ctrl+Y) · "+hist.redo.length+" action(s)";
}
function makeProject(name){const id=uid();return {schemaVersion:1,id,name,archived:false,tracks:[["dialogue","Dialogue 1"],["dialogue","Dialogue 2"],...Object.entries(labels).filter(([type])=>type!=="dialogue"&&type!=="facial")].map(([type,name],order)=>({id:uid(),name,type,order,volume:1,muted:false,solo:false})),clips:[]};}
function choose(id){selected=id;sceneId="";trackId="";selectedClip="";closeMenu();position=0;render();$("timeline").scrollLeft=0;$("timeline").scrollTop=0;refreshNavigation();}
function track(){return project()?.tracks.find(t=>t.id===trackId);}
function needTrack(text){const t=track();if(!t||(text?t.type!=="text_note":!C.isAudioTrack(t)))throw Error(text?"Choisissez une piste de commentaires écrits.":"Choisissez une piste audio.");return t;}
function clipInfo(t){if(!config.name.trim())throw Error("Renseignez votre prénom dans Configuration.");return {id:uid(),trackId:t.id,start:position,duration:1,offset:0,authorId:config.id,authorName:config.name,color:config.color};}
function ask(title,fields,{submit="Enregistrer",description="",danger=""}={}){
 const dialog=$("editor"),form=$("editorForm"),body=$("editorFields");
 $("editorTitle").textContent=title;$("editorDescription").textContent=description;$("editorDescription").hidden=!description;$("editorSubmit").textContent=submit;
 $("editorDanger").hidden=!danger;$("editorDanger").textContent=danger;body.replaceChildren();
 const nodes={},changed=new Set();for(const f of fields){
  const label=el("label",f.label),node=el(f.kind==="select"?"select":f.kind==="textarea"?"textarea":"input");
  node.id="field-"+f.key;node.name=f.key;label.htmlFor=node.id;
  if(f.kind==="select")options(node,f.options,String(f.value??""));else{
   if(f.kind!=="textarea")node.type=f.kind==="decimal"?"text":f.kind||"text";
   node.value=String(f.value??"");
   if(f.kind==="decimal"){
    // Text + decimal keyboard avoids browser floating-point min/max and locale conversions.
    node.inputMode="decimal";node.autocomplete="off";
    const markChanged=()=>{changed.add(f.key);node.setCustomValidity("");};
    node.addEventListener("input",markChanged);node.addEventListener("change",markChanged);
   }else{if(f.min!==undefined)node.min=f.min;if(f.max!==undefined)node.max=f.max;if(f.kind==="number")node.step="any";}
   if(f.kind==="textarea")node.rows=4;
  }
  if(f.maxLength!==undefined)node.maxLength=f.maxLength;if(f.placeholder!==undefined)node.placeholder=f.placeholder;node.required=f.kind!=="decimal"&&f.required!==false;label.append(node);body.append(label);nodes[f.key]=node;
 }
 return new Promise(resolve=>{
  let value=null;
  function finish(v){value=v;dialog.close();}
  form.onsubmit=e=>{
   e.preventDefault();if(!form.reportValidity())return;
   const out={};for(const f of fields){
    const n=nodes[f.key];
    if(f.kind==="decimal"){
     if(!changed.has(f.key)||n.value.trim()===String(f.value))continue;
     try{const parsed=f.parse(n.value);if(parsed!==f.value)out[f.key]=parsed;}
     catch(err){n.setCustomValidity(err.message);n.reportValidity();return;}
    }else out[f.key]=f.kind==="number"?Number(n.value):n.value;
   }
   finish(out);
  };
  $("editorCancel").onclick=()=>finish(null);$("editorDanger").onclick=()=>finish({danger:true});
  dialog.onclose=()=>resolve(value);dialog.showModal();
 });
}
async function confirmAction(title,description,submit="Confirmer"){return !!(await ask(title,[],{description,submit}));}
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;}
function button(txt,fn){const b=el("button",txt);b.onclick=e=>{e.stopPropagation();task(fn);};return b;}
function options(node,items,value){node.replaceChildren(...items.map(([v,n])=>{const o=el("option",n);o.value=v;return o;}));node.value=value;}
function conflictTarget(){const selectedRecord=records[selected];return selectedRecord?.conflict||selectedRecord?.resolution&&selectedRecord.resolution.choice!=="delete"?selectedRecord:Object.values(records).find(r=>r.conflict||r.resolution&&r.resolution.choice!=="delete");}
const micLabels={noiseSuppression:"Réduction du bruit",echoCancellation:"Annulation de l’écho",autoGainControl:"Gain automatique (AGC)"};
const micNames={raw:"Son brut",processed:"Son traité",custom:"Personnalisé"};
function supportedMic(){return navigator.mediaDevices?.getSupportedConstraints?.()||{};}
function showMicSummary(){const profile=C.micProfile(micPrefs);$("micSettings").textContent="Micro : "+micNames[profile];$("micSettings").title="Réglages du microphone — "+micNames[profile];}
function gainLabel(db){return (db>0?"+":"")+db+" dB";}
function renderMicDialog(p){
 const supported=supportedMic(),profile=C.micProfile(p);
 $("micRaw").setAttribute("aria-pressed",String(profile==="raw"));$("micProcessed").setAttribute("aria-pressed",String(profile==="processed"));$("micProfileName").textContent=micNames[profile];
 for(const key of C.micKeys){$(key).checked=p[key];$(key+"Support").textContent=supported[key]?"":"Non annoncé par ce navigateur";}
 $("inputGainDb").value=p.inputGainDb;$("inputGainValue").textContent=gainLabel(p.inputGainDb);$("antiClip").checked=p.antiClip;
 const report=$("micActual");report.replaceChildren();
 if(!micLast){report.textContent="Aucune mesure depuis l’ouverture de Sync. Lancez une prise pour vérifier les réglages réellement appliqués.";return;}
 report.append(el("strong","Dernière acquisition — "+micNames[C.micProfile(micLast.requested)]));
 for(const row of C.micReport(micLast.requested,micLast.settings,micLast.supported)){
  const state=row.actual===null?"Non renseigné":row.actual?"Activé":"Désactivé";
  report.append(el("div",micLabels[row.key]+" : "+state+(row.actual!==null&&row.actual!==row.requested?" (différent du choix)":"")));
 }
 if(micLast.captureReady)report.append(el("div","Gain d’entrée : "+gainLabel(micLast.requested.inputGainDb)+" · Anti-clip : "+(micLast.requested.antiClip?"Activé":"Désactivé")));
 const format=[Number.isFinite(micLast.settings.sampleRate)?micLast.settings.sampleRate+" Hz":"",Number.isFinite(micLast.settings.channelCount)?micLast.settings.channelCount+" canal(aux)":"",Number.isFinite(micLast.settings.sampleSize)?micLast.settings.sampleSize+" bits":""].filter(Boolean).join(" · ");if(format)report.append(el("small",format));
}
function bindMic(){
 let draft=C.micPrefs(micPrefs);
 $("micSettings").onclick=()=>{if(!idle())return;draft=C.micPrefs(micPrefs);renderMicDialog(draft);$("micDialog").showModal();};
 $("micRaw").onclick=()=>{draft=C.micPreset(true);renderMicDialog(draft);};
 $("micProcessed").onclick=()=>{draft=C.micPreset();renderMicDialog(draft);};
 for(const key of C.micKeys)$(key).onchange=()=>{draft={...draft,[key]:$(key).checked};renderMicDialog(draft);};
 $("inputGainDb").oninput=()=>{draft=C.micPrefs({...draft,inputGainDb:Number($("inputGainDb").value)});renderMicDialog(draft);};
 $("antiClip").onchange=()=>{draft={...draft,antiClip:$("antiClip").checked};renderMicDialog(draft);};
 $("micCancel").onclick=()=>$("micDialog").close();
 $("micForm").onsubmit=e=>{e.preventDefault();try{localStorage.setItem("sync-mic-v1",JSON.stringify(draft));}catch(err){msg("Réglages micro non sauvegardés : "+err.message);return;}micPrefs=C.micPrefs(draft);$("micDialog").close();showMicSummary();queueWavePaint();};
 $("micDialog").addEventListener("close",()=>{queueWavePaint();});
 showMicSummary();
}
function normalPlayback(){return !!playing&&!playing.overdub&&!recording;}
function canZoom(){return !!project()&&!busy&&!recording&&!drag&&!scrub&&!gesture?.moved&&!document.querySelector("dialog[open]")&&(!playing||normalPlayback()&&!playing.seeking);}
function renderControls(){const p=project(),lock=busy||!!playing||!!recording,has=!!p;for(const id of ["projects","create","rename","archive","sync","play","record","import","note","addTrack","export","tracks","settings"])$(id).disabled=lock||(!has&&["rename","archive","play","record","import","note","addTrack","export","tracks"].includes(id));$("play").textContent=playPreparing?"Préparation…":"▶ Lecture";$("play").setAttribute("aria-busy",String(playPreparing));$("record").disabled=busy||(!recording&&!!playing)||!has;$("record").textContent=preparing?"Préparation…":recording?"■ Terminer":captureMode==="face"?"● Visage":captureMode==="both"?"● Micro + visage":"● Micro";$("record").classList.toggle("preparing",preparing);$("record").classList.toggle("recording",!!recording);$("stop").disabled=!playing||!!recording;$("micSettings").disabled=lock;$("monitor").disabled=lock;$("monitor").checked=monitorEnabled;$("rewind").disabled=lock||!has;const target=conflictTarget(),profileConflict=profileConflictTarget();$("resolve").hidden=!target&&!profileConflict;$("resolve").disabled=lock||!!(target?.resolution&&polling)||!target&&!!profileConflict&&polling;$("resolve").textContent=target?.resolution?"Résolution en attente":"Résoudre le conflit";$("position").disabled=lock;$("zoom").disabled=busy||!!recording||!has||!!playing&&!normalPlayback();$("timeline").classList.toggle("view-playing",normalPlayback());renderEditControls();renderHistoryControls();renderSceneControls();renderFaceControls();}
function headWidth(){return $("timeline").querySelector(".trackhead")?.offsetWidth||110;}
function setPosition(n,forceInput=false){position=Math.min(86400,Math.max(0,Number(n)||0));const input=$("position");if(forceInput||document.activeElement!==input||input.disabled)input.value=position.toFixed(2);if(editMode)renderEditControls();const cur=$("timeline").querySelector(".cursor");if(cur)cur.style.left=headWidth()+position*zoom+"px";queueFacePaint();}
function refreshNavigation(){
 queueWavePaint();
 const main=$("timeline"),max=Math.max(0,main.scrollWidth-main.clientWidth),from=main.scrollLeft/zoom,to=from+Math.max(0,main.clientWidth-headWidth())/zoom;
 $("navScroll").max=String(max);$("navScroll").value=String(Math.round(main.scrollLeft));
 $("navScroll").disabled=!project()||max<1;$("navBack").disabled=!project()||main.scrollLeft<1;$("navNext").disabled=!project()||main.scrollLeft>=max-1;$("navCursor").disabled=!project();
 $("visibleTime").textContent=project()?Math.floor(from)+"–"+Math.ceil(to)+" s":"0–0 s";
 const manual=normalPlayback()&&followSuspended,button=$("navCursor");button.classList.toggle("follow-suspended",manual);button.title=manual?"Réactiver le suivi du curseur":"Recentrer sur le curseur";button.setAttribute("aria-label",button.title);
}
function rememberViewScroll(){const main=$("timeline");viewLeft=main.scrollLeft;viewTop=main.scrollTop;}
function manualNavigation(){lastPan=performance.now();if(normalPlayback())followSuspended=true;}
function followCursor(force=false){const main=$("timeline"),w=Math.max(1,main.clientWidth-headWidth()),px=position*zoom;
 if(!force&&(normalPlayback()?followSuspended:performance.now()-lastPan<3000))return;
 if(force||px<main.scrollLeft||px>main.scrollLeft+w-24){main.scrollLeft=Math.max(0,px-w*.38);rememberViewScroll();}
 refreshNavigation();
}
function navigateTo(px){manualNavigation();$("timeline").scrollLeft=px;rememberViewScroll();refreshNavigation();}
function bindTopFold(){
 const control=$("foldTop");let folded=false;try{folded=localStorage.getItem("sync-top-folded")==="true";}catch(_){}
 const update=()=>{document.body.classList.toggle("top-folded",folded);control.setAttribute("aria-expanded",String(!folded));control.setAttribute("aria-label",folded?"Afficher les commandes projet et scènes":"Replier les commandes projet et scènes");control.textContent=folded?"Projets ▾":"Projets ▴";};
 update();control.onclick=()=>{folded=!folded;update();closeMenu();document.querySelector(".projectmenu").open=false;try{localStorage.setItem("sync-top-folded",String(folded));}catch(_){}requestAnimationFrame(()=>{setPosition(position);refreshNavigation();});};
}
function bindNavigation(){
 const main=$("timeline");
 main.addEventListener("scroll",()=>{
  // Native scrollbar, touch/momentum and keyboard scrolls are also manual. Ignore our own follow/rebuild scroll.
  if(normalPlayback()&&(Math.abs(main.scrollLeft-viewLeft)>1||Math.abs(main.scrollTop-viewTop)>1))manualNavigation();
  rememberViewScroll();refreshNavigation();
 },{passive:true});
 function seek(e){const r=scrub?.lane?.getBoundingClientRect();if(!r)return;const target=Math.max(0,(e.clientX-r.left)/zoom);setPosition(scrub.session?Math.min(scrub.session.end,target):target);}
 main.addEventListener("pointerdown",e=>{
  const lane=e.target.closest(".ruler .lane"),session=playing&&!playing.overdub&&!recording&&!busy&&!scrub?playing:null;if(!lane||(!idle()&&!session)||e.button!==0)return;
  e.preventDefault();e.stopImmediatePropagation();scrub={id:e.pointerId,lane,session,original:position};if(session){session.seeking=true;stopSources(session);}lane.setPointerCapture(e.pointerId);main.classList.add("scrubbing");seek(e);
 },{capture:true,passive:false});
 main.addEventListener("pointermove",e=>{if(scrub?.id!==e.pointerId)return;e.preventDefault();e.stopImmediatePropagation();seek(e);},{capture:true,passive:false});
 function finishScrub(e,cancel=false){if(scrub?.id!==e.pointerId)return;const {lane,session,original}=scrub;if(!cancel)seek(e);else if(session)setPosition(original);scrub=null;main.classList.remove("scrubbing");if(lane.hasPointerCapture(e.pointerId))lane.releasePointerCapture(e.pointerId);lastPan=performance.now();suppressClickUntil=performance.now()+350;if(session&&playing===session)resumeSeek(session);queueWavePaint();e.stopImmediatePropagation();}
 main.addEventListener("pointerup",e=>finishScrub(e),true);
 main.addEventListener("pointercancel",e=>finishScrub(e,true),true);
 main.addEventListener("lostpointercapture",e=>finishScrub(e,true),true);
 main.addEventListener("pointerdown",e=>{if(drag||scrub)return;if(e.pointerType==="mouse"&&e.button!==0)return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,left:main.scrollLeft,top:main.scrollTop,moved:false,type:e.pointerType,eligible:!!e.target.closest(".lane")};},{passive:true});
 main.addEventListener("pointermove",e=>{
  if(!gesture||gesture.id!==e.pointerId)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(Math.abs(dx)>8||Math.abs(dy)>8)gesture.moved=true;
  if(!gesture.moved)return;manualNavigation();suppressClickUntil=performance.now()+350;
  if(gesture.type==="mouse"&&gesture.eligible&&e.buttons===1){main.scrollLeft=gesture.left-dx;main.scrollTop=gesture.top-dy;e.preventDefault();}
 },{passive:false});
 const finish=e=>{if(gesture?.id!==e.pointerId)return;if(gesture.moved||Math.abs(main.scrollLeft-gesture.left)>4||Math.abs(main.scrollTop-gesture.top)>4||e.type==="pointercancel"){manualNavigation();suppressClickUntil=performance.now()+350;}gesture=null;};
 main.addEventListener("pointerup",finish,{passive:true});main.addEventListener("pointercancel",finish,{passive:true});main.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")finish(e);},{passive:true});
 main.addEventListener("click",e=>{if(performance.now()<suppressClickUntil){e.stopImmediatePropagation();e.preventDefault();}},true);
 main.addEventListener("wheel",e=>{if((e.ctrlKey||e.metaKey)&&e.deltaY&&project()){e.preventDefault();if(!canZoom())return;const x=Math.max(0,e.clientX-main.getBoundingClientRect().left-headWidth());changeZoom(zoom*Math.exp(-Math.sign(e.deltaY)*.18),x);}else{manualNavigation();if(e.shiftKey&&e.deltaY){const unit=e.deltaMode===1?16:e.deltaMode===2?main.clientWidth:1;main.scrollLeft+=e.deltaY*unit;e.preventDefault();}refreshNavigation();}}, {passive:false});
 $("navScroll").oninput=()=>navigateTo(Number($("navScroll").value));
 $("navBack").onclick=()=>navigateTo(main.scrollLeft-Math.max(60,(main.clientWidth-headWidth())*.8));
 $("navNext").onclick=()=>navigateTo(main.scrollLeft+Math.max(60,(main.clientWidth-headWidth())*.8));
 $("navCursor").onclick=()=>{followSuspended=false;lastPan=0;followCursor(true);};
 new ResizeObserver(()=>{setPosition(position);refreshNavigation();}).observe(main);
 const orientation=matchMedia("(orientation:landscape)");orientation.addEventListener("change",()=>requestAnimationFrame(()=>{setPosition(position);refreshNavigation();}));
}
function currentClip(){return project()?.clips.find(c=>c.id===selectedClip);}
function closeMenu(){$("contextMenu").hidden=true;}
function clipMetadataFields(c={}){return [{key:"name",label:"Nom du clip (facultatif)",value:c.name||"",required:false,maxLength:C.clipMetadataLimits.name,placeholder:"Ex. Réplique de Marc"},{key:"description",label:"Description courte (facultative)",kind:"textarea",value:c.description||"",required:false,maxLength:C.clipMetadataLimits.description,placeholder:"Intention, contexte, indication de jeu…"}];}
function renderEditControls(){
 const lock=busy||!!playing||!!recording||!!drag,c=currentClip(),has=!!project();
 $("editMode").disabled=lock||!has;$("editMode").setAttribute("aria-pressed",String(editMode));$("editMode").textContent=editMode?"✓ Édition":"✎ Édition";
 $("editActions").hidden=!editMode;
 $("splitClip").disabled=lock||!c||position-c.start<C.minClip-1e-8||c.start+c.duration-position<C.minClip-1e-8;
 $("clipEffects").disabled=lock||!c?.audioPath;$("clipProperties").disabled=lock||!c;$("removeClip").disabled=lock||!c;
 $("selectionInfo").textContent=c?(c.name?.trim()||c.authorName)+" · "+c.start.toFixed(2)+" s · "+c.duration.toFixed(2)+" s":"Sélectionnez un clip";$("selectionInfo").title=c?.description||"";
}
function changeZoom(value,x){if(!canZoom()){$("zoom").value=String(zoom);return;}const main=$("timeline"),w=Math.max(0,main.clientWidth-headWidth()),anchor=Math.min(w,Math.max(0,x??w/2)),time=(main.scrollLeft+anchor)/zoom;const next=Math.max(15,Math.min(120,Math.round(value)));if(next===zoom)return;zoom=next;$("zoom").value=String(zoom);render();navigateTo(Math.max(0,time*zoom-anchor));}
function selectClip(id){const c=project()?.clips.find(x=>x.id===id);selectedClip=c?.id||"";if(c){trackId=c.trackId;$("tracks").value=trackId;}const main=$("timeline");main.querySelectorAll("[data-clip-id]").forEach(n=>n.classList.toggle("clip-selected",n.dataset.clipId===selectedClip));main.querySelectorAll(".trackhead").forEach(n=>n.classList.toggle("selected",n.nextElementSibling?.dataset.trackId===trackId));renderEditControls();queueFacePaint();}
function toggleEdit(){if(!idle()||!project())return;closeMenu();editMode=!editMode;render();}
function beginClipDrag(e,c,node){
 if(!editMode||!idle()||e.button!==0)return;e.stopPropagation();closeMenu();selectClip(c.id);
 const main=$("timeline");let edge=e.target.dataset.edge||"move";
 // Chromium/Android may retarget a touch to a nearby trim grip even when the
 // contact coordinates are in the middle of a short clip. Use the actual hit geometry.
 if(e.pointerType==="touch"){
  edge="move";for(const grip of node.querySelectorAll(".trim-grip")){const r=grip.getBoundingClientRect();if(e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom){edge=grip.dataset.edge;break;}}
 }
 drag={id:e.pointerId,clip:copy(c),node,edge,x:e.clientX,y:e.clientY,scroll:main.scrollLeft,preview:copy(c),moved:false};node.setPointerCapture(e.pointerId);
}
function moveClipDrag(e){
 const d=drag;if(!d||d.id!==e.pointerId)return;const main=$("timeline"),dx=(e.clientX-d.x+main.scrollLeft-d.scroll)/zoom,dy=e.clientY-d.y;
 if(!d.moved&&Math.abs(e.clientX-d.x)<5&&Math.abs(dy)<5)return;
 d.moved=true;e.preventDefault();e.stopPropagation();let next;
 if(d.edge==="move"){
  // The dragged clip itself overlaps the destination. Hit-test lane geometry instead.
  const bounds=main.getBoundingClientRect(),ruler=main.querySelector(".ruler")?.getBoundingClientRect(),inside=e.clientX>=bounds.left&&e.clientX<=bounds.right&&e.clientY>=Math.max(bounds.top,ruler?.bottom||bounds.top)&&e.clientY<bounds.bottom;
  const lane=inside?[...main.querySelectorAll(".lane[data-track-id]")].find(n=>{const r=n.getBoundingClientRect();return e.clientY>=r.top&&e.clientY<r.bottom;}):null;
  const target=project().tracks.find(t=>t.id===lane?.dataset.trackId),original=project().tracks.find(t=>t.id===d.clip.trackId),compatible=C.compatibleTracks(target,original);
  main.querySelectorAll(".drop-target").forEach(n=>n.classList.remove("drop-target"));if(compatible)lane.classList.add("drop-target");
  next=C.move(d.clip,d.clip.start+dx,compatible?target.id:d.clip.trackId);
 }else next=C.trim(d.clip,d.edge,dx);
 d.preview=next;d.node.style.left=next.start*zoom+"px";d.node.style.width=Math.max(22,next.duration*zoom)+"px";
 d.node.style.transform=d.edge==="move"?"translateY("+dy+"px)":"";d.node.classList.add("dragging");
 d.node.querySelector("small").textContent=next.start.toFixed(2)+" s · "+next.duration.toFixed(2)+" s";
}
function endClipDrag(e,cancel=false){
 const d=drag;if(!d||d.id!==e.pointerId)return;e.stopPropagation();if(d.moved&&!cancel)moveClipDrag(e);drag=null;$("timeline").querySelectorAll(".drop-target").forEach(n=>n.classList.remove("drop-target"));
 if(d.node.hasPointerCapture(e.pointerId))d.node.releasePointerCapture(e.pointerId);
 if(cancel){render();return;}
 if(!d.moved){renderEditControls();return;}
 suppressClickUntil=performance.now()+350;lastPan=performance.now();
 task(async()=>{await edit(p=>{const i=p.clips.findIndex(c=>c.id===d.clip.id);if(i<0)throw Error("Clip indisponible");p.clips[i]=d.preview;});trackId=d.preview.trackId;selectedClip=d.preview.id;});
}
async function splitSelected(){
 const c=currentClip();if(!c)return;const [left,right]=C.split(c,position,uid());
 if(C.mediaPath(c)){const blob=await mediaBlob(project(),c);await put("audio",selected+"/"+C.mediaPath(right),blob);}
 await edit(p=>{const i=p.clips.findIndex(x=>x.id===c.id);p.clips.splice(i,1,left,right);});selectedClip=right.id;msg("Clip découpé sans modifier la source.");
}
async function removeSelected(){const c=currentClip();if(c&&await confirmAction("Supprimer ce clip ?","Le fichier source reste conservé.","Supprimer")){await edit(p=>p.clips=p.clips.filter(x=>x.id!==c.id));selectedClip="";}}
async function toggleClipMute(c){
 await edit(p=>{const target=p.clips.find(x=>x.id===c.id);if(!target?.audioPath)throw Error("Clip audio indisponible");if(target.muted)delete target.muted;else target.muted=true;});
 msg(c.muted?"Son du clip rétabli.":"Clip muet.");
}
function showMenu(e){
 if(!project()||!idle())return;e.preventDefault();const lane=e.target.closest(".lane"),node=e.target.closest("[data-clip-id]");if(!lane)return;
 if(lane.dataset.trackId){trackId=lane.dataset.trackId;$("tracks").value=trackId;}
 // A clip context menu targets the clip, not a new playback position. Empty lanes still seek.
 if(!node)setPosition(Math.max(0,(e.clientX-lane.getBoundingClientRect().left)/zoom));
 selectClip(node?.dataset.clipId||"");
 const menu=$("contextMenu");menu.replaceChildren();const add=(label,fn,disabled=false)=>{const item=el("button",label);item.disabled=disabled;item.onclick=()=>{closeMenu();fn();};menu.append(item);};
 const c=currentClip();
 if(c){add("Édition",()=>task(()=>modifyClip(c)));if(c.audioPath){add(c.muted?"Unmute · Réactiver le son":"Mute · Couper le son",()=>task(()=>toggleClipMute(c)));add("Effets audio",()=>task(()=>clipEffects(c)));}if(c.facePath){add("Recaler la synchro (ms)",()=>task(()=>recalibrateTiming(c)));add("Exporter les keymaps",()=>task(async()=>download(c.id+".face",await unpackFaceBlob(await mediaBlob(project(),c)))));add("Exporter animation JSON",()=>task(()=>exportAnimation(c)));add(c.rigPath?"Régénérer données d’animation":"Générer données d’animation",()=>task(()=>deriveAnimation(c)));}add("Découper au curseur",()=>task(splitSelected),position-c.start<C.minClip||c.start+c.duration-position<C.minClip);add("Supprimer le clip",()=>task(removeSelected));}
 else{const t=track();if(t&&C.isAudioTrack(t)&&lane.dataset.trackId)add(t.muted?"Unmute · Réactiver la piste":"Mute · Couper la piste",()=>task(()=>edit(p=>{const target=p.tracks.find(x=>x.id===t.id);target.muted=!target.muted;})));add("Enregistrer ici",recordToggle,!track()||(captureMode==="face"?track().type==="text_note":!C.isAudioTrack(track())));add("Ajouter un commentaire",()=>$("note").click(),track()?.type!=="text_note");}
 menu.hidden=false;menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-menu.offsetWidth-5))+"px";menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-menu.offsetHeight-5))+"px";
}
function bindEditing(){
 const main=$("timeline");$("undo").onclick=()=>task(()=>historyStep(false));$("redo").onclick=()=>task(()=>historyStep(true));$("editMode").onclick=toggleEdit;$("splitClip").onclick=()=>task(splitSelected);$("clipProperties").onclick=()=>{const c=currentClip();if(c)task(()=>modifyClip(c));};$("removeClip").onclick=()=>task(removeSelected);$("clipEffects").onclick=()=>{const c=currentClip();if(c?.audioPath)task(()=>clipEffects(c));};
 main.addEventListener("pointermove",moveClipDrag);main.addEventListener("pointerup",e=>endClipDrag(e));main.addEventListener("pointercancel",e=>endClipDrag(e,true));main.addEventListener("lostpointercapture",e=>{if(drag?.id===e.pointerId)endClipDrag(e,true);});
 // Android can dispatch a native contextmenu or no contextmenu at all. Use the same menu for both input paths.
 let hold=null,heldPointerId=null,ignoreContextUntil=0;
 const cancelHold=()=>{if(hold){clearTimeout(hold.timer);hold=null;}};
 const openHeld=(target,x,y,id)=>{
  cancelHold();if(!target.isConnected||drag?.moved||scrub)return;
  if(drag?.id===id){const d=drag;drag=null;if(d.node.hasPointerCapture(id))d.node.releasePointerCapture(id);}
  if(!idle())return;gesture=null;heldPointerId=id;suppressClickUntil=Infinity;ignoreContextUntil=Infinity;
  showMenu({target,clientX:x,clientY:y,preventDefault(){}});
 };
 main.addEventListener("pointerdown",e=>{
  cancelHold();if(e.pointerType!=="touch"||e.button!==0||!idle()||!e.target.closest(".lane[data-track-id]")||e.target.closest(".trim-grip"))return;
  const target=e.target,x=e.clientX,y=e.clientY,id=e.pointerId;
  hold={id,x,y,timer:setTimeout(()=>openHeld(target,x,y,id),500)};
 },true);
 main.addEventListener("pointermove",e=>{if(hold?.id===e.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>5)cancelHold();},true);
 for(const type of ["pointerup","pointercancel","lostpointercapture"])main.addEventListener(type,e=>{if(hold?.id===e.pointerId)cancelHold();},true);
 for(const type of ["pointerup","pointercancel"])document.addEventListener(type,e=>{if(heldPointerId!==e.pointerId)return;heldPointerId=null;suppressClickUntil=performance.now()+350;ignoreContextUntil=performance.now()+500;},true);
 // A browser may cancel a touch without delivering pointerup on a page losing focus.
 window.addEventListener("blur",()=>{cancelHold();if(heldPointerId!==null){heldPointerId=null;suppressClickUntil=performance.now()+350;ignoreContextUntil=performance.now()+500;}});
 main.addEventListener("contextmenu",e=>{
  e.preventDefault();if(performance.now()<ignoreContextUntil)return;
  if(hold){openHeld(e.target,e.clientX,e.clientY,hold.id);return;}
  if(drag||gesture?.moved||e.pointerType==="touch")return;showMenu(e);
 });
 document.addEventListener("pointerdown",e=>{if(!e.target.closest("#contextMenu"))closeMenu();});
 document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){closeMenu();return;}
  if(e.repeat||e.altKey||e.target.closest("input,textarea,select,[contenteditable=true],dialog")||document.querySelector("dialog[open]"))return;
  if(e.ctrlKey||e.metaKey){const k=e.key.toLowerCase();if(k==="z"||k==="y"){e.preventDefault();const redo=k==="y"||e.shiftKey;if(!$(redo?"redo":"undo").disabled)task(()=>historyStep(redo));}return;}
  if(e.code==="Space"){e.preventDefault();if(recording)return;if(playing)stop();else play();}
  else if(e.key.toLowerCase()==="e"){e.preventDefault();toggleEdit();}
  else if(editMode&&idle()&&e.key.toLowerCase()==="s"&&!$("splitClip").disabled){e.preventDefault();task(splitSelected);}
  else if(editMode&&idle()&&e.key==="Delete"&&currentClip()){e.preventDefault();task(removeSelected);}
 });
}
// Waveforms are optional visual data. No manifest edits or Git uploads.
const waveMemory=new Map(),waveFailed=new Map(),WAVE_CACHE_LIMIT=64;
let waveFrame=0,waveJob=false;
function waveKey(p,c,spec){const raw="wave-v1/"+p.id+"/"+c.audioPath;return spec.compressor?"wave-fx-v1/"+p.id+"/"+c.audioPath+"/"+spec.variant:raw;}
function waveDiskKey(p,c,spec){return spec.compressor?"wave-fx-v1/"+p.id+"/"+c.audioPath:waveKey(p,c,spec);}

function validWave(w){return !!w&&w.peaks instanceof Uint8Array&&w.peaks.length>0&&w.peaks.length<=120000&&Number.isFinite(w.step)&&w.step>0&&Number.isFinite(w.duration)&&w.duration>0;}
function rememberWave(key,w){waveMemory.delete(key);waveMemory.set(key,w);while(waveMemory.size>WAVE_CACHE_LIMIT)waveMemory.delete(waveMemory.keys().next().value);}
function queueWavePaint(){if(!db||waveFrame||document.hidden)return;waveFrame=requestAnimationFrame(()=>{waveFrame=0;refreshWaves();});}
function waveVisible(node,main){
 const r=node.getBoundingClientRect(),m=main.getBoundingClientRect(),left=Math.max(r.left+node.clientLeft,m.left+main.clientLeft+headWidth()),right=Math.min(r.left+node.clientLeft+node.clientWidth,m.left+main.clientLeft+main.clientWidth);
 if(right-left<1||r.bottom<=m.top+30||r.top>=m.bottom)return null;
 return {left:Math.max(0,left-r.left-node.clientLeft),width:right-left,total:Math.max(1,node.clientWidth)};
}
function paintWave(canvas,w,c,vis,spec,key){
 const left=Math.max(0,Math.floor(vis.left)),width=Math.max(1,Math.ceil(vis.width)),n=Math.min(2048,width),height=44;
 const start=(spec.compressor?0:c.offset)+c.duration*left/vis.total,duration=c.duration*Math.min(width,vis.total-left)/vis.total;
 if(duration<=0)return;
 const signature=[left,width,vis.total,c.offset,c.duration,key,spec.gain].join("/");
 if(canvas.dataset.signature===signature&&canvas.dataset.state==="ready")return;
 canvas.width=n;canvas.height=height;canvas.style.left=left+"px";canvas.style.width=width+"px";
 const ctx=canvas.getContext("2d");if(!ctx)return;
 const values=C.waveColumns(w,start,duration,n);ctx.fillStyle="rgba(255,255,255,0.82)";
 for(let x=0;x<n;x++){const amplitude=Math.max(1,Math.round(C.waveAmplitude(values[x],spec.compressor?1:spec.gain)/255*(height-4)));ctx.fillRect(x,Math.floor((height-amplitude)/2),1,amplitude);}
 canvas.dataset.signature=signature;canvas.dataset.state="ready";canvas.dataset.sourceOffset=String(c.offset);canvas.dataset.sourceDuration=String(c.duration);canvas.dataset.processing=spec.compressor?"compressed":"gain";canvas.dataset.gain=String(spec.gain);
}
function waveCanWork(){return !document.hidden&&!busy&&!recording&&!playing&&!drag&&!gesture&&!scrub&&!document.querySelector("dialog[open]");}
async function waveYield(){await new Promise(r=>setTimeout(r,0));while(!waveCanWork())await new Promise(r=>setTimeout(r,100));}
async function loadWave(p,c,key,spec){
 waveJob=true;
 try{
  const diskKey=waveDiskKey(p,c,spec),cached=await get("meta",diskKey).catch(()=>null);let w=spec.compressor?(cached?.variant===spec.variant?cached.wave:null):cached;
  if(!validWave(w)){
   await waveYield();if(project()?.id!==p.id)return;
   const blob=await audioBlob(p,c);await waveYield();if(project()?.id!==p.id)return;
   const offline=new OfflineAudioContext(1,1,24000);let buffer=await offline.decodeAudioData(await blob.arrayBuffer());
   if(spec.compressor){
    await waveYield();if(project()?.id!==p.id)return;
    const rate=buffer.sampleRate,remain=Math.min(c.duration,buffer.duration-c.offset);if(remain<=0)throw Error("Segment audio vide");
    const rendered=new OfflineAudioContext(Math.min(2,buffer.numberOfChannels),Math.max(1,Math.ceil(c.duration*rate)),rate),source=rendered.createBufferSource();
    source.buffer=buffer;connectEffects(rendered,source,spec,rendered.destination);source.start(0,c.offset,remain);buffer=await rendered.startRendering();
   }
   const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
   w=await C.wavePeaks(channels,buffer.sampleRate,waveYield);
   try{await put("meta",diskKey,spec.compressor?{variant:spec.variant,wave:w}:w);}catch(_){} // Cache failure must not block editing.
  }
  rememberWave(key,w);waveFailed.delete(key);
 }catch(e){waveFailed.set(key,performance.now()+30000);if(waveFailed.size>128)waveFailed.delete(waveFailed.keys().next().value);}
 finally{waveJob=false;queueWavePaint();}
}
function refreshWaves(){
 const p=project(),main=$("timeline");if(!p)return;
 const byId=new Map(p.clips.map(c=>[c.id,c]));let candidate;
 for(const canvas of main.querySelectorAll("canvas.waveform")){
  const node=canvas.parentElement,c=byId.get(node.dataset.clipId);if(!c?.audioPath)continue;
  const vis=waveVisible(node,main);if(!vis)continue;
  const spec=C.waveSpec(p,c),key=waveKey(p,c,spec),w=waveMemory.get(key);
  if(w){if(!drag||drag.node!==node)paintWave(canvas,w,c,vis,spec,key);}
  else{canvas.dataset.state="pending";if(!candidate&&(waveFailed.get(key)||0)<=performance.now())candidate={p:{id:p.id},c:copy(c),key,spec};}
 }
 if(candidate&&!waveJob&&waveCanWork())loadWave(candidate.p,candidate.c,candidate.key,candidate.spec);
}
function attachWave(node){node.classList.add("audio-clip");const canvas=el("canvas",undefined,"waveform");canvas.setAttribute("aria-hidden","true");canvas.dataset.state="pending";node.append(canvas);}
function render(){
 renderSceneBar();const view=project(),p=view&&recording?.facePlan?.newTrack&&!view.tracks.some(t=>t.id===recording.facePlan.newTrack.id)?{...view,tracks:[...view.tracks,recording.facePlan.newTrack]}:view,items=Object.values(records).filter(r=>!r.local.archived||r.local.id===selected||r.conflict).sort((a,b)=>a.local.name.localeCompare(b.local.name));
options($("projects"),[["","Choisir un projet"],...items.map(r=>[r.local.id,r.local.name+(r.local.archived?" (archivé)":"")+(r.conflict?" ⚠":r.dirty?" •":"")])],selected);
const ts=(p?.tracks||[]).slice().sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));if(!ts.some(t=>t.id===trackId))trackId=ts[0]?.id||"";
options($("tracks"),ts.map(t=>[t.id,t.name]),trackId);
const main=$("timeline"),sx=main.scrollLeft,sy=main.scrollTop;main.classList.toggle("edit-mode",editMode);if(!p?.clips.some(c=>c.id===selectedClip))selectedClip="";main.replaceChildren();
if(!p){main.append(el("p","Créez un projet ou synchronisez GitHub."));renderControls();refreshNavigation();return;}
const sheet=el("div",undefined,"sheet"),width=Math.max(main.clientWidth-headWidth(),Math.min(1000000,Math.max(length(),position+10)*zoom+35)),ruler=el("div",undefined,"track ruler"),rh=el("div","Temps (s)","trackhead"),rl=el("div",undefined,"lane");rl.style.width=width+"px";rl.style.backgroundSize=zoom+"px 100%";for(let s=0;s<width/zoom;s+=Math.max(1,Math.ceil(55/zoom),Math.ceil(width/zoom/1800))){const tick=el("span",String(s),"tick");tick.style.left=s*zoom+"px";rl.append(tick);}ruler.append(rh,rl);sheet.append(ruler);
function laneClick(e){if(!idle())return;setPosition(Math.max(0,(e.clientX-e.currentTarget.getBoundingClientRect().left)/zoom));}
rl.onclick=laneClick;
for(const t of ts){const row=el("div",undefined,"track"),h=el("div",undefined,"trackhead"+(t.id===trackId?" selected":"")),title=el("strong",t.name);h.append(title);if(t.name!==labels[t.type])h.append(el("small",labels[t.type]));h.onclick=()=>{if(idle()){trackId=t.id;render();}};
const tools=el("div",undefined,"tracktools");const mute=button("M",()=>edit(p=>{p.tracks.find(x=>x.id===t.id).muted=!t.muted;})),solo=button("S",()=>edit(p=>{p.tracks.find(x=>x.id===t.id).solo=!t.solo;}));mute.title="Muet";solo.title="Solo";mute.setAttribute("aria-label","Muet "+t.name);solo.setAttribute("aria-label","Solo "+t.name);mute.classList.toggle("active",t.muted);solo.classList.toggle("active",t.solo);
tools.append(mute,solo,button("⋯",async()=>{
 const v=await ask("Modifier la piste",[{key:"name",label:"Nom",value:t.name},...(t.type==="facial"?[]:[{key:"volume",label:"Volume (%)",kind:"number",min:0,max:100,value:Math.round(t.volume*100)}]),{key:"order",label:"Position",kind:"select",value:String(ts.findIndex(x=>x.id===t.id)),options:ts.map((x,i)=>[String(i),String(i+1)])}],{danger:"Supprimer la piste"});
 if(!v)return;if(v.danger){if(await confirmAction("Supprimer cette piste ?","Ses clips seront retirés de la timeline.","Supprimer"))await edit(p=>{p.tracks=p.tracks.filter(x=>x.id!==t.id);p.clips=p.clips.filter(x=>x.trackId!==t.id);});return;}
 if(!v.name.trim())throw Error("Nom vide");await edit(p=>{const target=p.tracks.find(x=>x.id===t.id);target.name=v.name.trim();if(v.volume!==undefined)target.volume=v.volume/100;const a=ts.map(x=>x.id);a.splice(a.indexOf(t.id),1);a.splice(Number(v.order),0,t.id);p.tracks.forEach(x=>x.order=a.indexOf(x.id));});
}));h.append(tools);
const lane=el("div",undefined,"lane");lane.dataset.trackId=t.id;lane.style.width=width+"px";lane.style.backgroundSize=zoom+"px 100%";lane.onclick=e=>{if(idle()){trackId=t.id;laneClick(e);if(editMode){selectedClip="";main.querySelectorAll(".clip-selected").forEach(x=>x.classList.remove("clip-selected"));renderEditControls();}$("tracks").value=trackId;main.querySelectorAll(".trackhead").forEach(x=>x.classList.remove("selected"));h.classList.add("selected");}};
const liveInfo=recording&&(recording.facePlan?.info.trackId===t.id?{...recording.facePlan.info,start:recording.facePlan.info.start+(recording.faceLiveStart||0)}:recording.info.trackId===t.id?recording.info:null),layout=C.layout(p.clips.filter(c=>c.trackId===t.id),22/zoom);lane.style.minHeight=((layout.levels+(liveInfo?1:0))*63+13)+"px";for(const {clip:c,level} of layout.rows){const b=el("button",C.clipLabel(c),"clip");b.type="button";b.dataset.clipId=c.id;b.classList.toggle("clip-selected",editMode&&selectedClip===c.id);b.classList.toggle("clip-muted",!!c.muted);b.onclick=e=>{e.stopPropagation();if(!idle())return;if(editMode){selectClip(c.id);setPosition(c.start+Math.max(0,Math.min(c.duration,(e.clientX-b.getBoundingClientRect().left)/zoom)));renderEditControls();}else task(()=>modifyClip(c));};b.ondblclick=e=>{if(editMode&&idle()){e.preventDefault();task(()=>modifyClip(c));}};if(editMode){b.addEventListener("pointerdown",e=>beginClipDrag(e,c,b));if(C.mediaPath(c)){for(const edge of ["left","right"]){const grip=el("span",undefined,"trim-grip "+edge);grip.dataset.edge=edge;grip.title=edge==="left"?"Rogner le début":"Rogner la fin";b.append(grip);}}}b.style.left=c.start*zoom+"px";b.style.top=(10+level*63)+"px";b.style.width=Math.max(22,c.duration*zoom)+"px";b.style.backgroundColor=c.color;b.title=[c.name,(c.text||(c.facePath?"Expressions faciales":"Audio"))+" — "+c.authorName+(c.effects?" · FX":""),c.description,c.muted?"Son coupé":""].filter(Boolean).join("\n");b.append(el("small",(c.muted?"Muet · ":"")+c.authorName+" · "+c.duration.toFixed(1)+" s"));if(c.audioPath)attachWave(b);if(c.facePath)b.classList.add("facial-clip");lane.append(b);}if(liveInfo){const live=el("div",t.type==="facial"?"● Expressions":"● Enregistrement","clip live");live.dataset.live="true";live.dataset.liveStart=String(liveInfo.start);live.style.left=liveInfo.start*zoom+"px";live.style.top=(10+layout.levels*63)+"px";live.style.backgroundColor=liveInfo.color;live.append(el("small","0,0 s"));lane.append(live);}row.append(h,lane);sheet.append(row);}
sheet.append(el("div",undefined,"cursor"));main.append(sheet);main.scrollLeft=sx;main.scrollTop=sy;rememberViewScroll();setPosition(position);renderControls();refreshNavigation();if(recording)updateLive(false);
}
async function clipEffects(c){
 if(!c.audioPath)return;
 const fx=C.effects(c),v=await ask("Effets audio",[{key:"action",label:"Traitement",kind:"select",value:"mix",options:[["mix","Volume et compression"],["silence","Supprimer les silences"]]}],{submit:"Continuer",description:"Les sources audio restent intactes. Les effets sont synchronisés."});if(!v)return;
 if(v.action==="mix"){
  const settings=await ask("Volume et compression",[{key:"volume",label:"Volume (%)",kind:"number",min:0,max:200,value:fx.volume*100},{key:"compressor",label:"Compression dynamique",kind:"select",value:String(fx.compressor),options:[["false","Désactivée"],["true","Activée"]]},{key:"threshold",label:"Seuil (dB)",kind:"number",min:-60,max:0,value:fx.threshold},{key:"ratio",label:"Ratio (x:1)",kind:"number",min:1,max:20,value:fx.ratio}],{description:"Compression avant le volume du clip. Le volume de piste reste indépendant."});if(!settings)return;
  const effects={volume:settings.volume/100,compressor:settings.compressor==="true",threshold:settings.threshold,ratio:settings.ratio};
  if(!C.validEffects(effects))throw Error("Réglages invalides");
  await edit(p=>{p.clips.find(x=>x.id===c.id).effects=effects;});msg("Effets audio enregistrés.");return;
 }
 const opt=await ask("Supprimer les silences",[{key:"threshold",label:"Seuil de silence (dBFS)",kind:"number",min:-60,max:-20,value:-40},{key:"minSilence",label:"Silence minimal (ms)",kind:"number",min:100,max:2000,value:300},{key:"padding",label:"Marge autour de la voix (ms)",kind:"number",min:0,max:200,value:80}],{submit:"Analyser",description:"Les pauses courtes sont préservées. Seul ce clip est raccourci."});if(!opt)return;
 msg("Analyse des silences…");const blob=await audioBlob(project(),c),ac=new AudioContext();let buffer;
 try{buffer=await ac.decodeAudioData(await blob.arrayBuffer());}finally{await ac.close();}
 const result=await C.silenceRegions(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),buffer.sampleRate,c.offset,c.duration,{threshold:opt.threshold,minSilence:opt.minSilence/1000,padding:opt.padding/1000},()=>new Promise(r=>setTimeout(r,0)));
 if(result.allSilent){msg("Clip entièrement sous le seuil : aucune suppression. Essayez un seuil plus bas.");return;}
 if(result.removed<.001){msg("Aucun silence suffisamment long détecté.");return;}
 if(result.regions.length>32||(result.regions.length-1)*blob.size>50*1024*1024)throw Error("Trop de segments ou de copies audio : augmentez la durée minimale des silences.");
 if(!await confirmAction("Appliquer la suppression ?",result.removed.toFixed(2)+" s retirées · "+result.regions.length+" segment(s) conservé(s). Les autres clips ne bougent pas. Annulable avec Ctrl+Z.","Appliquer"))return;
 const segments=C.compactClips(c,result.regions,Array.from({length:result.regions.length-1},()=>uid()));
 for(const part of segments.slice(1))await put("audio",selected+"/"+part.audioPath,blob);
 await edit(p=>{const i=p.clips.findIndex(x=>x.id===c.id);p.clips.splice(i,1,...segments);});selectedClip=c.id;msg(result.removed.toFixed(2)+" s de silence retirées.");
}
async function recalibrateTiming(c){
 const count=c.faceTakeId?project().clips.filter(x=>x.facePath&&x.faceTakeId===c.faceTakeId).length:1;
 const fields=[{key:"ms",label:"Décalage (ms)",kind:"decimal",value:0,parse:raw=>{const n=Number(raw.trim().replace(",","."));if(!raw.trim()||!Number.isInteger(n)||Math.abs(n)>5000)throw Error("Saisis un nombre entier entre -5000 et +5000 ms.");return n;}}];
 if(count>1)fields.push({key:"scope",label:"Appliquer à",kind:"select",value:"take",options:[["take","Toute la prise ("+count+" clips)"],["clip","Ce clip uniquement"]]});
 const v=await ask("Recaler le lipsync",fields,{description:"Valeur négative : visage plus tôt. Positive : visage plus tard. Le son et les keymaps bruts restent inchangés.",submit:"Appliquer"});
 if(!v||!v.ms)return;await edit(p=>{p.clips=C.shiftFaceClips(p.clips,c.id,v.ms,v.scope==="take");});msg("Recalage facial appliqué : "+(v.ms>0?"+":"")+v.ms+" ms.");
}
async function modifyClip(c){
 const original=project().tracks.find(t=>t.id===c.trackId),type=original.type,ts=project().tracks.filter(t=>C.compatibleTracks(t,original));
 const fields=[{key:"start",label:"Début (s)",kind:"decimal",value:c.start,parse:raw=>C.clipTimeValue(c,"start",raw)},{key:"duration",label:"Durée (s)",kind:"decimal",value:c.duration,parse:raw=>C.clipTimeValue(c,"duration",raw)},{key:"trackId",label:"Piste",kind:"select",value:c.trackId,options:ts.map(t=>[t.id,t.name])}];
 if(type==="text_note")fields.unshift({key:"text",label:"Commentaire",kind:"textarea",value:c.text});fields.unshift(...clipMetadataFields(c));
 const v=await ask(type==="text_note"?"Modifier le commentaire":type==="facial"?"Modifier la capture faciale":"Modifier le clip audio",fields,{description:c.authorName+" · "+c.duration.toFixed(2)+" s",danger:"Supprimer le clip"});
 if(!v)return;
 if(v.danger){if(await confirmAction("Supprimer ce clip ?","Le fichier source reste dans l’historique Git.","Supprimer"))await edit(p=>p.clips=p.clips.filter(x=>x.id!==c.id));return;}
 const {name,description,...rest}=v;await edit(p=>{const i=p.clips.findIndex(x=>x.id===c.id);p.clips[i]=C.withClipMetadata({...p.clips[i],...rest},{name,description});});
}
function path(p,suffix){return root+"/"+p.id+"/"+suffix;}
function enc(s){return b64(new TextEncoder().encode(s));}
function blob64(blob){return new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(String(reader.result).split(",")[1]);reader.onerror=()=>no(reader.error);reader.readAsDataURL(blob);});}
function b64(arr){let s="";for(let i=0;i<arr.length;i+=0x6000)s+=String.fromCharCode(...arr.subarray(i,i+0x6000));return btoa(s);}
function dec(s){return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),x=>x.charCodeAt(0)));}
async function gh(endpoint,{method="GET",body,accept="application/vnd.github+json",tag="",allow404=false}={}){if(!config.token)throw Error("Token GitHub absent");const h={Accept:accept,Authorization:"Bearer "+config.token,"X-GitHub-Api-Version":"2022-11-28"};if(body)h["Content-Type"]="application/json";if(tag)h["If-None-Match"]=tag;const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);let r;try{r=await fetch(api+endpoint,{method,headers:h,body:body?JSON.stringify(body):undefined,cache:"no-store",signal:controller.signal});}catch(e){if(e.name==="AbortError")throw Error("GitHub : délai de connexion dépassé");throw e;}finally{clearTimeout(timeout);}if(r.status===304||(allow404&&r.status===404))return r;if(!r.ok){const e=Error("GitHub : HTTP "+r.status+(r.status===401?" — token invalide":r.status===403?" — accès ou quota":""));e.code=r.status;throw e;}return r;}
function contents(p){return "/contents/"+p.split("/").map(encodeURIComponent).join("/");}
async function readFile(p,allow404=false){const r=await gh(contents(p)+"?ref="+branch,{allow404});if(r.status===404)return null;return r.json();}
async function manifest(id){const m=await readFile(root+"/"+id+"/project.json",true);if(!m)return null;const p=C.validate(JSON.parse(dec(m.content)));if(p.id!==id)throw Error("Identifiant de projet distant incohérent");return {p,sha:m.sha};}
async function writeFile(p,content,sha){const r=await gh(contents(p),{method:"PUT",body:{message:"Sync : "+p,content,branch,...(sha?{sha}:{})}});return (await r.json()).content.sha;}
async function mediaBlob(p,c,source=C.mediaPath(c)){if(!source)throw Error("Source absente");let b=await get("audio",p.id+"/"+source);if(!b){const r=await gh(contents(path(p,source))+"?ref="+branch,{accept:"application/vnd.github.raw+json"});b=await r.blob();await put("audio",p.id+"/"+source,b);}return b;}
const audioBlob=mediaBlob;
async function uploadMedia(p,remote){
 const known=new Set((remote?.clips||[]).flatMap(C.mediaPaths));
 for(const c of p.clips)for(const source of C.mediaPaths(c)){
  if(known.has(source))continue;
  const local=await get("audio",p.id+"/"+source),existing=await readFile(path(p,source),true);
  if(existing){if(local){const distant=await (await gh(contents(path(p,source))+"?ref="+branch,{accept:"application/vnd.github.raw+json"})).arrayBuffer();const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",await local.arrayBuffer()),crypto.subtle.digest("SHA-256",distant)]);if(b64(new Uint8Array(a))!==b64(new Uint8Array(b)))throw Error("Conflit : source différente pour "+c.id);}known.add(source);continue;}
  if(!local)throw Error("Source locale introuvable : "+c.id);if(local.size>10*1024*1024)throw Error("Source supérieure à 10 Mio");
  if(source===c.facePath)await decodeFaceBlob(local);
  if(source===c.rigPath){const rig=await decodeAnimationBlob(local);if(Math.abs(rig.duration-c.sourceDuration)>.001)throw Error("Durée d’animation incohérente.");}
  await writeFile(path(p,source),await blob64(local));known.add(source);
 }
}
async function deriveAnimation(c){
 const p=project(),decoded=await decodeFaceBlob(await mediaBlob(p,c)),{blob,extension}=await buildAnimationBlob(decoded),rigPath="rig/"+uid()+"."+extension;
 await put("audio",p.id+"/"+rigPath,blob);
 await edit(draft=>{const target=draft.clips.find(x=>x.id===c.id);if(!target||target.facePath!==c.facePath)throw Error("Clip facial modifié.");target.rigPath=rigPath;});msg("Données d’animation générées. Synchronisation en attente.");
}
async function exportAnimation(c){
 const p=project(),blob=c.rigPath?await mediaBlob(p,c,c.rigPath):(await buildAnimationBlob(await decodeFaceBlob(await mediaBlob(p,c)))).blob;
 const data=await decodeAnimationBlob(blob);if(Math.abs(data.duration-c.sourceDuration)>.001)throw Error("Durée d’animation incohérente.");
 download(c.id+".rig.json",new Blob([JSON.stringify(data)],{type:"application/json"}));
}
function refreshProjectList(){
 const items=Object.values(records).filter(r=>!r.local.archived||r.local.id===selected||r.conflict).sort((a,b)=>a.local.name.localeCompare(b.local.name));
 const entries=[["","Choisir un projet"],...items.map(r=>[r.local.id,r.local.name+(r.local.archived?" (archivé)":"")+(r.conflict?" ⚠":r.dirty?" •":"")])];
 const node=$("projects");if(!C.eq([...node.options].map(o=>[o.value,o.textContent]),entries))options(node,entries,selected);
}
async function waitToIntegrate(){
 // Do not touch the live model during editing, playback, recording or a gesture.
 while(!idle()||gesture||drag||performance.now()-lastPan<350)await new Promise(r=>setTimeout(r,100));
}
function integrate(results){
 const before=fullProject();let changed=false;
 for(const {id,remote,base,missing,operation} of results){
  const live=records[id];
  if(operation){
   if(!live||live.resolution?.id!==operation.id)continue;
   delete live.resolution;delete live.history;
   if(missing){
    if(C.eq(live.local,base)){delete records[id];if(selected===id){selected="";trackId="";position=0;changed=true;}}
    else{live.base=null;live.sha=null;live.conflict="Projet distant absent ; nouvelles modifications locales conservées";live.remote=null;live.dirty=true;}
    continue;
   }
   try{const next=C.eq(live.local,base)?remote.p:C.merge(base,live.local,remote.p);if(!C.eq(next,live.local)){live.local=copy(next);if(id===selected)changed=true;}live.base=copy(remote.p);live.sha=remote.sha;live.dirty=!C.eq(live.local,remote.p);delete live.conflict;delete live.remote;}
   catch(e){live.base=copy(remote.p);live.sha=remote.sha;live.conflict=e.message;live.remote=copy(remote);live.dirty=true;}
   continue;
  }
  // An older request cannot replace a user-approved resolution queued during that request.
  if(live?.resolution)continue;
  if(missing){if(live?.sha){live.conflict="Conflit : projet distant disparu";live.remote=null;}continue;}
  if(!remote)continue;
  if(!live){records[id]={local:copy(remote.p),base:copy(remote.p),sha:remote.sha,dirty:false};continue;}
  if(!base&&live.sha===remote.sha)continue;
  const ancestor=base||live.base;
  try{
   const next=live.dirty||base?C.merge(ancestor,live.local,remote.p):remote.p;
   if(!C.eq(next,live.local)){live.local=copy(next);if(id===selected)changed=true;}
   live.base=copy(remote.p);live.sha=remote.sha;live.dirty=!C.eq(live.local,remote.p);delete live.conflict;delete live.remote;
  }catch(e){
   // A successful upload is the new remote baseline; preserve later local edits.
   if(base){live.base=copy(base);live.sha=remote.sha;}
   live.conflict=e.message;live.remote=copy(remote);live.dirty=true;
  }
 }
 if(project()?.archived&&!records[selected]?.conflict){selected="";trackId="";position=0;changed=true;}
 if(changed||before!==fullProject())render();else{refreshProjectList();renderControls();}
}
function profileConflictTarget(){return Object.values(faceProfileRecords).find(r=>r.conflict);}
const profilePending=()=>Object.values(faceProfileRecords).some(pendingProfile);
function profileSyncLabel(){
 if(profileStorageError)return "Erreur de stockage des profils : "+profileStorageError;
 if(profileConflictTarget())return "Conflit de profil · résoudre depuis Sync.";
 if(!config.token)return "Profils locaux · configure GitHub pour synchroniser.";
 if(!navigator.onLine)return "Profils locaux · hors connexion.";
 if(profilePending())return profileSharing==="accepted"?"Profils à synchroniser à la fermeture.":"Profils locaux · autorisation de partage requise (Sync).";
 return polling?"Vérification des profils GitHub…":status.startsWith("Erreur")?"Profils locaux · synchronisation à vérifier.":"Profils synchronisés via GitHub (dépôt public).";
}
function authorizeProfileSharing(manual=false){
 if(!profilePending()||profileSharing==="accepted"||profileSharing==="declined"&&!manual)return;
 const accepted=window.confirm("Synchroniser les profils faciaux sur GitHub PUBLIC ? Le nom, les réglages et les mesures numériques des poses seront visibles dans le dépôt et son historique. Aucune photo ni vidéo. Autorise uniquement les personnes consentantes.");
 profileSharing=accepted?"accepted":"declined";localStorage.setItem("sync-face-profile-sharing",profileSharing);
}
async function persistFaceRecords(next,active=activeFaceProfile){
 if(profilePersisting)throw Error("Sauvegarde des profils en cours");
 profilePersisting=true;renderFaceControls();
 try{const profiles=profilesFrom(next),selected=profiles.some(p=>p.id===active)?active:"";
  await put("meta","face-profiles",{profiles,active:selected,sync:{version:1,records:next}});
  faceProfileRecords=next;faceProfiles=profiles;activeFaceProfile=selected;
 }finally{profilePersisting=false;renderFaceControls();}
}
async function syncProfileSnapshot(snapshot,token,allowWrite,issues){
 if(profileStorageError)return [];
 const response=await gh(contents(PROFILE_ROOT)+"?ref="+branch,{allow404:true}),list=response.status===404?[]:await response.json();
 if(!Array.isArray(list)||list.length>=1000)throw Error("Liste des profils distante invalide ou trop grande");
 const files=new Map();for(const f of list){if(f.type!=="file"||!f.name.endsWith(".json"))continue;const id=f.name.slice(0,-5);if(profileId(id))files.set(id,f);}
 const results=[];
 for(const id of new Set([...Object.keys(snapshot),...files.keys()])){
  const r=snapshot[id],file=files.get(id),path=PROFILE_ROOT+"/"+id+".json";
  try{
   if(config.token!==token)throw Error("Configuration modifiée");
   let remote=null;
   if(file){
    // The directory SHA is the blob SHA. Reuse an already validated copy.
    if(file.sha&&file.sha===r?.sha&&r.base)remote={doc:r.base,sha:r.sha};
    else if(file.sha&&file.sha===r?.remote?.sha)remote=r.remote;
    else{const m=await readFile(path,true);if(!m||typeof m.sha!=="string"||!m.sha||typeof m.content!=="string")throw Error("Profil distant modifié ou illisible ; réessai");remote={doc:validateProfileDoc(JSON.parse(dec(m.content)),id),sha:m.sha};}
   }
   results.push({id,remote});
   if(!allowWrite)continue;
   let draft;try{draft=plannedProfile(r,remote);}catch(e){continue;}
   if(!draft||C.eq(draft,remote?.doc))continue;
   if(config.token!==token)throw Error("Configuration modifiée");
   const sha=await writeFile(path,enc(JSON.stringify(validateProfileDoc(draft,id))+"\n"),remote?.sha);if(typeof sha!=="string"||!sha)throw Error("Confirmation GitHub invalide ; réessai");
   results[results.length-1]={id,remote:{doc:copy(draft),sha},ack:{local:copy(r.local)}};
  }catch(e){issues.push("Profil "+(r?.local?.name||id)+" : "+e.message);}
 }
 return results;
}
async function integrateProfiles(results){
 if(!results.length)return;
 const next=copy(faceProfileRecords);
 for(const {id,remote,ack} of results){const r=integrateProfile(next[id],remote,ack);if(r)next[id]=r;else delete next[id];}
 if(!C.eq(next,faceProfileRecords))await persistFaceRecords(next);
}
async function sync(force=false,manual=false){
 if(polling){if(force)syncAgain=true;if(manual&&idle()&&config.token&&navigator.onLine)authorizeProfileSharing(true);return;}
 if(!idle())return;
 if(!config.token){setStatus("Local · token absent");return;}if(!navigator.onLine){setStatus("Hors connexion");return;}
 authorizeProfileSharing(manual);
 polling=true;renderControls();const token=config.token,snapshot=copy(records),profileSnapshot=copy(faceProfileRecords),results=new Map(),issues=[],nextFolders=new Map(folderShas);let newTag=etag,profileResults=[];
 try{
  await persistChain;
  const ref=await gh("/git/ref/heads/"+branch,{tag:force?"":etag});
  const changed=ref.status!==304;newTag=ref.headers.get("ETag")||etag;
  if(!changed&&!force&&!Object.values(snapshot).some(r=>r.resolution||r.dirty&&!r.conflict)&&!(profileSharing==="accepted"&&Object.values(profileSnapshot).some(pendingProfile)))return;
  setStatus("Synchronisation…");
  // Profile errors must not block synchronization of projects and recordings.
  try{profileResults=await syncProfileSnapshot(profileSnapshot,token,profileSharing==="accepted",issues);}catch(e){issues.push("Profils : "+e.message);}
  const remotes=new Map();
  if(changed||force){
   const dir=await gh(contents(root)+"?ref="+branch,{allow404:true}),list=dir.status===404?[]:await dir.json();
   if(!Array.isArray(list))throw Error("Liste des projets invalide");
   const ids=new Set();
   for(const d of list.filter(x=>x.type==="dir"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.name))){
    ids.add(d.name);
    if(!force&&d.sha&&folderShas.get(d.name)===d.sha&&snapshot[d.name]&&!snapshot[d.name].dirty)continue;
    try{const r=await manifest(d.name);remotes.set(d.name,r);if(r){results.set(d.name,{id:d.name,remote:r});if(d.sha)nextFolders.set(d.name,d.sha);}else if(snapshot[d.name]?.sha)results.set(d.name,{id:d.name,missing:true});}catch(e){issues.push(d.name+": "+e.message);nextFolders.delete(d.name);}
   }
   for(const [id,r] of Object.entries(snapshot))if(r.sha&&!ids.has(id)){results.set(id,{id,missing:true});remotes.set(id,null);nextFolders.delete(id);}
  }
  for(const [id,r] of Object.entries(snapshot)){
   if(!r.resolution&&(!r.dirty||r.conflict))continue;
   try{
    if(config.token!==token)throw Error("Configuration modifiée");
    const remote=r.resolution?await manifest(id):remotes.has(id)?remotes.get(id):await manifest(id);
    if(r.resolution){
     const operation=copy(r.resolution),base=copy(r.local);
     if(operation.choice==="remote"){
      results.set(id,remote?{id,remote,base,operation}:{id,missing:true,base,operation});
     }else{
      // Delete is a synchronized tombstone, not destructive Git history rewriting.
      const draft=C.validate(operation.choice==="delete"?{...copy(remote?.p||r.local),archived:true}:copy(r.local));
      if(remote&&C.eq(draft,remote.p)){results.set(id,{id,remote,base,operation});}
      else{
       await uploadMedia(draft,remote?.p);
       if(config.token!==token)throw Error("Configuration modifiée");
       const sha=await writeFile(path(draft,"project.json"),enc(JSON.stringify(draft,null,2)+"\n"),remote?.sha);
       results.set(id,{id,remote:{p:copy(draft),sha},base,operation});
      }
     }
     nextFolders.delete(id);continue;
    }
    if(remote)results.set(id,{id,remote});
    if(!remote&&r.sha){results.set(id,{id,missing:true});continue;}
    let draft;
    try{draft=remote&&remote.sha!==r.sha?C.merge(r.base,r.local,remote.p):r.local;}catch(e){continue;}
    if(remote&&C.eq(draft,remote.p))continue;
    await uploadMedia(draft,remote?.p);
    const sha=await writeFile(path(draft,"project.json"),enc(JSON.stringify(draft,null,2)+"\n"),remote?.sha||r.sha);
    // Rebase edits made while this immutable snapshot was being sent.
    results.set(id,{id,remote:{p:copy(draft),sha},base:copy(r.local)});nextFolders.delete(id);
   }catch(e){issues.push(r.local.name+": "+e.message);nextFolders.delete(id);}
  }
 }catch(e){issues.push(e.message);}
 finally{
  try{
   if(results.size||profileResults.length){await waitToIntegrate();if(config.token===token){if(results.size){integrate([...results.values()]);await persist();}await integrateProfiles(profileResults);}}
   if(config.token===token){etag=issues.length?"":newTag;folderShas=issues.length?new Map():nextFolders;}
   else{etag="";folderShas.clear();syncAgain=true;}
  }catch(e){issues.push(e.message);etag="";folderShas.clear();}
  polling=false;renderControls();
  const conflicts=Object.values(records).filter(r=>r.conflict),profileConflicts=Object.values(faceProfileRecords).filter(r=>r.conflict),pending=Object.values(records).some(r=>r.resolution),dirty=Object.values(records).some(r=>r.resolution||r.dirty&&!r.conflict)||profileSharing==="accepted"&&profilePending();
  setStatus(!navigator.onLine?"Hors connexion":issues.length?"Erreur · réessai":pending?"Résolution en attente":(conflicts.length||profileConflicts.length)?"Conflit · brouillon conservé":dirty?"Modifications en attente":config.token?(profilePending()&&profileSharing!=="accepted"?"Synchronisé · profils locaux":"Synchronisé"):"Local · token absent");
  if(conflicts.length||profileConflicts.length||issues.length)msg([...conflicts.map(r=>r.local.name+" — "+r.conflict),...profileConflicts.map(r=>"Profil "+(r.local.name||r.remote?.doc?.name||r.local.id)+" — "+r.conflict),...issues].join("\n"));
  if(syncAgain||(!issues.length&&dirty)){const forceNext=syncAgain;syncAgain=false;clearTimeout(timer);timer=setTimeout(()=>sync(forceNext),2000);}
 }
}
async function queueResolution(r,choice){
 const id=r.local.id,old=copy(r);
 // Preserve manifest, base and conflict details locally before any destructive choice.
 await put("meta","backup-"+id+"-"+uid(),old);
 try{
  r.resolution={id:uid(),choice};r.dirty=true;
  if(choice==="delete"){r.local={...copy(r.local),archived:true};delete r.conflict;delete r.remote;}
  await persist();
 }catch(e){records[id]=old;throw e;}
 if(choice==="delete"&&selected===id){choose("");await persist();}
 etag="";folderShas.delete(id);if(polling)syncAgain=true;
 schedule();setStatus(choice==="delete"?"Suppression en attente":"Résolution en attente");
 msg(choice==="delete"?"Projet retiré de la liste ; synchronisation en attente.":"Choix enregistré. La prochaine synchronisation appliquera cette version.");
}
function askResolution(r,profile=false){
 const dialog=$("conflictDialog");$("conflictProject").textContent=profile?"Profil facial : "+(r.local.name||r.remote?.doc?.name||r.local.id):r.local.name;
 $("conflictDescription").textContent=profile?"Choisis la version complète de ce profil (calibration et poses). Les deux versions sont conservées en sauvegarde locale.":"Choisissez la version complète du projet à conserver. Il n’y aura pas de fusion entre les deux.";
 $("conflictRemoteHint").textContent=profile?"Conserve la version GitHub de ce profil, ou sa suppression.":"Remplace ce projet local par la dernière version GitHub. Si elle a disparu, retire le projet local.";
 $("conflictLocalHint").textContent=profile?"Publie la version de ce profil sur cet appareil, sans modifier les autres profils.":"Remplace la version GitHub de ce projet par celle de cet appareil, sans modifier les autres projets.";
 return new Promise(resolve=>{let choice=null;const finish=v=>{choice=v;dialog.close();};$("takeRemote").onclick=()=>finish("remote");$("takeLocal").onclick=()=>finish("local");$("cancelConflict").onclick=()=>finish(null);dialog.onclose=()=>resolve(choice);dialog.showModal();});
}
async function resolveConflict(){
 const r=conflictTarget();if(r){if(r.resolution&&polling)return;const choice=await askResolution(r);if(choice)await queueResolution(r,choice);return;}
 const profile=profileConflictTarget();if(!profile||polling)return;
 const choice=await askResolution(profile,true);if(!choice)return;
 const id=profile.local.id,next=copy(faceProfileRecords);await put("meta","backup-profile-"+id+"-"+uid(),profile);
 const resolved=resolveProfile(profile,choice);if(resolved)next[id]=resolved;else delete next[id];
 await persistFaceRecords(next);etag="";schedule();if(choice==="local"&&profileSharing!=="accepted")msg("Version locale conservée. Autorise son partage via Sync pour la publier.");
}
function extension(file,type){const m=(file?.name||"").match(/\.(webm|ogg|wav|mp3|m4a|aac|flac|mp4)$/i);if(m)return m[1].toLowerCase();if(type.includes("webm"))return "webm";if(type.includes("ogg"))return "ogg";if(type.includes("mp4"))return "m4a";if(type.includes("wav"))return "wav";if(type.includes("mpeg"))return "mp3";throw Error("Format audio non pris en charge");}
async function durationOf(blob){const ac=new AudioContext();try{return (await ac.decodeAudioData(await blob.arrayBuffer())).duration;}finally{await ac.close();}}
async function addAudio(blob,info,preRoll=0){if(blob.size>10*1024*1024)throw Error("Fichier audio limité à 10 Mio pour la V0");const mime=blob.type||"application/octet-stream",ext=extension(blob,mime),sourceDuration=await durationOf(blob),offset=Math.max(0,preRoll),duration=sourceDuration-offset;if(!Number.isFinite(duration)||duration<=0)throw Error("Prise trop courte ou audio vide");const c={...info,offset,duration,sourceDuration,mimeType:mime,audioPath:"audio/"+info.id+"."+ext};await put("audio",selected+"/"+c.audioPath,blob);await edit(p=>p.clips.push(c));}
function facialTracks(p=project()){return (p?.tracks||[]).filter(t=>t.type==="facial").sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));}
function renderFaceControls(){
 const p=project(),has=!!p,tracks=facialTracks(p),available=has&&(captureMode!=="audio"||tracks.length>0||!!recording?.faceSession);
 const toggle=$("facePreviewToggle");toggle.hidden=!available;if(!available)facePreviewOpen=false;
 toggle.setAttribute("aria-expanded",String(facePreviewOpen));toggle.textContent=facePreviewOpen?"Visage ▴":"Visage ▾";toggle.title=facePreviewOpen?"Masquer l’aperçu facial":"Afficher l’aperçu facial";
 $("facePreview").hidden=!available||!facePreviewOpen;
 $("captureMode").disabled=busy||!!recording||!!playing||!has;
 const targets=[...tracks.map(t=>[t.id,t.name]),["new","Nouvelle piste visage"]],node=$("faceTarget"),value=targets.some(([id])=>id===node.value)&&!(node.value==="new"&&tracks.length&&$("faceTargetWrap").hidden)?node.value:targets[0][0];
 if(!C.eq([...node.options].map(o=>[o.value,o.textContent]),targets))options(node,targets,value);
 node.disabled=$("captureMode").disabled;$("faceTargetWrap").hidden=captureMode!=="both"||!tracks.length;
 if(captureMode==="face")$("micSettings").disabled=true;
 const setupButton=$("faceSetup"),profile=faceProfiles.find(p=>p.id===activeFaceProfile);setupButton.hidden=!has||captureMode==="audio";setupButton.disabled=$("captureMode").disabled||profilePersisting;setupButton.textContent=profile?"Visage : "+profile.name:"Setup visage";setupButton.title="Setup facial recognition · "+(profile?.name||"Non calibré");
 queueFacePaint();
}
async function saveProfiles(profiles,active){
 if(profileStorageError)throw Error("Profils : stockage local non récupérable ; anciens profils préservés.");
 const next=withLocalProfiles(faceProfileRecords,profiles),changed=!C.eq(next,faceProfileRecords);
 await persistFaceRecords(next,active);if(changed)schedule();
}
function setupStatus(text){$("faceSetupStatus").textContent=text;}
const poseAnimations=new WeakMap();
function paintReference(canvas,id,animate=false){
 const token={};poseAnimations.set(canvas,token);
 const paint=t=>drawFace(canvas,referencePose(id,t),null,{closeUp:true});
 if(!animate){paint(1);return;}
 const movement=HEAD_POSES.some(p=>p.id===id),start=performance.now();paint(0);
 function tick(now){if(poseAnimations.get(canvas)!==token||!$("faceSetupDialog").open||!canvas.getClientRects().length)return;const t=Math.min(1,(now-start)/(movement?2100:650)),phase=movement?(1-Math.cos(3*Math.PI*t))/2:t*t*(3-2*t);paint(phase);if(t<1)requestAnimationFrame(tick);}
 requestAnimationFrame(tick);
}
function poseLabel(id){return ALL_POSES.find(p=>p.id===id)?.label||id;}
function quality(p){return emotionQuality(p?.emotion,p?.sadnessModel,p?.sadnessPose);}
function showProfileManager(){
 $("faceProfileManager").hidden=false;$("faceSetupWizard").hidden=true;$("faceSetupClose").textContent="Fermer";$("faceSetupClose").disabled=false;
 options($("faceProfileSelect"),[["","Sans calibration"],...faceProfiles.map(p=>[p.id,p.name+(faceProfiles.some(x=>x.id!==p.id&&x.name.toLocaleLowerCase()===p.name.toLocaleLowerCase())?" · "+p.id.slice(0,6):"")])],activeFaceProfile);
 $("faceProfileSyncStatus").textContent=profileSyncLabel();
 const profile=faceProfiles.find(p=>p.id===activeFaceProfile);$("faceProfileName").value=profile?.name||"";
 for(const id of ["faceProfileEdit","faceProfileRename","faceProfileDelete"])$(id).disabled=!profile;
 const count=Object.keys(profile?.samples||{}).length;
 setupStatus(!profile?"Aucun profil actif.":count?"Profil actif : "+profile.name+" · "+count+" poses conservées.":"Profil actif : "+profile.name+" · ancien profil : réglages conservés, références individuelles non stockées.");
}
function setupName(){
 const name=$("faceProfileName").value.trim();if(!name||name.length>60)throw Error("Saisis un nom de profil.");return name;
}
function setupComplete(s){return s.required.every(id=>s.samples[id]);}
function reportCalibration(p,warnings=[]){
 if(warnings.length)return warnings.join(" ");
 const d=sadnessDiagnostics(p);
 if(d?.overlap.length)return "Référence tristesse : "+Math.round(d.reference*100)+" %. Poses proches : "+d.overlap.map(poseLabel).join(", ")+". Vérifie avec Tester.";
 const missing=quality(p);
 if(missing.includes("sadness"))return "Tristesse : pas de signature mesurable. Les autres réglages restent utilisables. Reprends le neutre et la tristesse.";
 if(missing.includes("anger"))return "Colère : signal peu distinct. Vérifie avec Tester.";
 return d?"Référence tristesse : "+Math.round(d.reference*100)+" %. Vérifie avec Tester.":"Pose enregistrable. Vérifie avec Tester.";
}
function refreshDraft(s){
 s.reviewCalibration=null;s.warnings=[];
 if(s.existing){const result=editCalibrationPoses(s.existing.calibration,s.samples,s.changed);s.reviewCalibration=result.calibration;s.warnings=result.warnings;}
 else if(setupComplete(s))s.reviewCalibration=buildCalibration(s.samples);
}
function renderSetupPose(){
 if(!setup)return;const s=setup,pose=s.poses[s.index],count=Object.keys(s.samples).length,requiredCount=s.required.filter(id=>s.samples[id]).length;
 const existing=!!s.existing,dirty=s.changed.size>0;
 options($("faceSetupStep"),s.poses.map((p,i)=>[String(i),(s.samples[p.id]?"✓ ":s.required.includes(p.id)&&!existing?"○ ":"– ")+p.group+" · "+p.label]),String(s.index));
 $("faceSetupCount").textContent=existing?count+" poses conservées":requiredCount+" / "+s.required.length;
 $("faceSetupProgress").max=existing?Math.max(1,s.poses.length):s.required.length;$("faceSetupProgress").value=existing?count:requiredCount;
 $("faceSetupPose").textContent=pose.label;$("faceSetupHint").textContent=pose.hint;paintReference($("faceSetupReference"),pose.id);
 $("faceSetupStep").disabled=s.capturing;
 $("faceSetupCapture").textContent=s.samples[pose.id]?"Recapturer":"Capturer";$("faceSetupCapture").disabled=!s.ready||s.capturing;
 $("faceSetupTest").disabled=!s.ready||s.capturing;
 $("faceSetupSave").hidden=!existing&&!setupComplete(s);$("faceSetupSave").disabled=s.capturing||!dirty||!s.reviewCalibration;
 $("faceSetupClose").disabled=s.capturing;
}
function endSetup(){
 const s=setup;setup=null;s?.camera?.close();
}
async function beginSetup(existing){
 const name=existing?.name||setupName();if(!existing&&faceProfiles.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error("Ce nom de profil existe déjà.");
 // Keep the original guided 36 poses for new profiles. Other references are
 // available, but not required; older profiles have no recoverable pose IDs.
 const required=existing?(existing.poseIds||REQUIRED_POSES.map(p=>p.id)).filter(id=>ALL_POSES.some(p=>p.id===id)):setupPoses().map(p=>p.id);
 const samples=copy(existing?.samples||{}),ids=[...new Set([...required,...Object.keys(samples),...ALL_POSES.map(p=>p.id)])].filter(id=>ALL_POSES.some(p=>p.id===id));
 const poses=ids.map(id=>ALL_POSES.find(p=>p.id===id));
 const s={id:existing?.id||uid(),name,existing,required,poses,samples,changed:new Set(),index:0,ready:false,capturing:false,camera:null,reviewCalibration:existing?.calibration||null,warnings:[]};setup=s;
 $("faceProfileManager").hidden=true;$("faceSetupWizard").hidden=false;$("faceSetupClose").textContent="Retour aux profils";
 $("faceSetupLevels").textContent="En attente du visage";$("faceSetupTestResult").hidden=true;setupStatus("Préparation de la caméra…");renderSetupPose();
 try{
  const {openFaceCamera}=await import("./face-camera.mjs");
  const camera=await openFaceCamera({onStatus:status=>{if(setup===s&&!s.ready)setupStatus(status);},onPreview:(frame,good,progress)=>{if(setup!==s)return;const p=s.reviewCalibration||existing?.calibration,r=drawFace($("faceSetupCanvas"),frame&&s.samples.neutral?.headOrigin?{...frame,headOrigin:s.samples.neutral.headOrigin}:frame,p,{closeUp:true});
   const info=frame?(s.changed.size&&s.reviewCalibration?"Brouillon":p?"Profil actuel":"Sans profil")+" · Colère "+Math.round(r.expression.anger*100)+" % · Tristesse "+Math.round(r.expression.sadness*100)+" %":"Visage non détecté";
   if($("faceSetupLevels").textContent!==info)$("faceSetupLevels").textContent=info;
   if(!s.ready&&good)setupStatus("Visage détecté · stabilisation "+progress.stableFrames+"/3…");}});
  if(setup!==s){camera.close();return;}s.camera=camera;await camera.ready();if(setup!==s)return;s.ready=true;renderSetupPose();
  setupStatus(existing?Object.keys(samples).length?"Choisis une pose à modifier, ou mime librement et appuie sur Tester.":"Ancien profil : réglages conservés. Pour corriger la tristesse, capture seulement le neutre et la tristesse, puis Enregistrer.":"Capture les 36 poses guidées. Tu peux aussi tester une pose à tout moment.");
 }catch(e){if(setup===s){endSetup();showProfileManager();setupStatus(e.message);}}
}
function testPoseText(s,frames,measured){
 const result=recognizeCapturedPose(measured,s.samples),p=s.reviewCalibration||s.existing?.calibration;
 const coeffs=Object.fromEntries(Object.keys(frames[0].coeffs).map((k,i)=>[k,measured.coeffs[i]])),medianFrame={...frames[0],coeffs,mouth:measured.mouth,brow:measured.sadness?.[10]?measured.sadness[10][0]/1000:null},rig=faceRig(medianFrame,p);
 let text=!result.count?"Aucune référence individuelle conservée.":result.unknown?"Pose non reconnue parmi les "+result.count+" références.":result.ambiguous?"Poses proches : "+[result.best,...result.alternatives].map(poseLabel).join(" / "):"Pose reconnue : "+poseLabel(result.best);
 const emotions={joy:"Joie",sadness:"Tristesse",anger:"Colère",surprise:"Surprise",disgust:"Dégoût",fear:"Peur"};
 const ranked=Object.entries(rig.expression).sort((a,b)=>b[1]-a[1]);
 if(!result.count||result.unknown){
  if(ranked[0][1]>.35)text+=" · Estimation : "+emotions[ranked[0][0]];
  else{const vi=rig.visemes.indexOf(Math.max(...rig.visemes));if(vi>=0&&rig.visemes[vi]>.50&&rig.visemeConfidence>.6)text+=" · Forme de bouche estimée : "+VISEMES[vi].label;}
 }
 text+=" · Commandes du rig : "+ranked.slice(0,2).map(([k,v])=>emotions[k]+" "+Math.round(v*100)+" %").join(", ");
 const d=sadnessDiagnostics(p,null,measured);if(d)text+=" · Tristesse "+Math.round(d.live*100)+" % (référence "+Math.round(d.reference*100)+" %)"+(d.overlap.length?" · Références proches : "+d.overlap.map(poseLabel).join(", "):"");
 return text;
}
function bindFaceSetup(){
 const dialog=$("faceSetupDialog"),action=fn=>async()=>{if(profilePersisting)return;try{await fn();}catch(e){setupStatus(e.message);}};
 const leave=()=>!setup?.changed.size||window.confirm("Quitter sans enregistrer les poses modifiées ?");
 $("faceSetup").onclick=()=>{if(!idle())return;showProfileManager();dialog.showModal();};
 $("faceSetupClose").onclick=()=>{if(profilePersisting)return;if(setup){if(!setup.capturing&&leave()){endSetup();showProfileManager();}}else dialog.close();};
 dialog.oncancel=e=>{if(profilePersisting||setup?.capturing||!leave())e.preventDefault();};
 dialog.onclose=()=>{endSetup();renderControls();if(profilePending()){if(polling)syncAgain=true;else sync();}};
 $("faceProfileSelect").onchange=action(async()=>{await saveProfiles(faceProfiles,$("faceProfileSelect").value);showProfileManager();});
 $("faceProfileNew").onclick=action(()=>beginSetup(null));
 $("faceProfileEdit").onclick=action(()=>beginSetup(faceProfiles.find(p=>p.id===activeFaceProfile)));
 $("faceSetupAnimate").onclick=()=>{if(setup)paintReference($("faceSetupReference"),setup.poses[setup.index].id,true);};
 $("faceProfileRename").onclick=action(async()=>{const name=setupName();if(faceProfiles.some(p=>p.id!==activeFaceProfile&&p.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error("Ce nom existe déjà.");await saveProfiles(faceProfiles.map(p=>p.id===activeFaceProfile?{...p,name}:p),activeFaceProfile);showProfileManager();});
 $("faceProfileDelete").onclick=action(async()=>{if(!window.confirm("Supprimer ce profil de tous les appareils après synchronisation ? Les prises et l’historique Git restent inchangés."))return;await saveProfiles(faceProfiles.filter(p=>p.id!==activeFaceProfile),"");showProfileManager();});
 $("faceSetupStep").onchange=()=>{if(setup&&!setup.capturing){setup.index=Number($("faceSetupStep").value);renderSetupPose();}};
 $("faceSetupCapture").onclick=action(async()=>{const s=setup;if(!s?.ready||s.capturing)return;s.capturing=true;renderSetupPose();$("faceSetupTestResult").hidden=true;setupStatus("Garde la pose…");
  try{
   const frames=await s.camera.snapshot();if(setup!==s)return;const id=s.poses[s.index].id;
   const sample=summarizePose(frames.map(unpackPreview),id);s.samples[id]=sample;s.changed.add(id);
   try{refreshDraft(s);setupStatus(s.reviewCalibration?poseLabel(id)+" capturée. "+reportCalibration(s.reviewCalibration,s.warnings):poseLabel(id)+" capturée.");}catch(e){setupStatus(e.message);}
   // Only the initial guided setup advances automatically. On editing an
   // existing profile stay on the selected pose so it can be tested/repeated.
   if(!s.existing&&!setupComplete(s)){const next=s.poses.findIndex(p=>s.required.includes(p.id)&&!s.samples[p.id]);if(next>=0)s.index=next;}
  }finally{if(setup===s){s.capturing=false;renderSetupPose();}}
 });
 $("faceSetupTest").onclick=action(async()=>{const s=setup;if(!s?.ready||s.capturing)return;s.capturing=true;renderSetupPose();$("faceSetupTestResult").hidden=true;setupStatus("Test : garde ton mime…");
  try{const packed=await s.camera.snapshot();if(setup!==s)return;const frames=packed.map(unpackPreview).filter(Boolean),measured=summarizePose(frames);$("faceSetupTestResult").textContent=testPoseText(s,frames,measured);$("faceSetupTestResult").hidden=false;setupStatus("Test terminé · aucune référence modifiée.");}
  finally{if(setup===s){s.capturing=false;renderSetupPose();}}
 });
 $("faceSetupSave").onclick=action(async()=>{const s=setup;if(!s||s.capturing||!s.changed.size||!s.reviewCalibration)return;
  refreshDraft(s);if(!s.reviewCalibration)throw Error("Termine les poses guidées.");
  const profile={id:s.id,name:s.name,calibration:s.reviewCalibration,poseIds:s.required,samples:copy(s.samples)};s.capturing=true;renderSetupPose();
  try{await saveProfiles([...faceProfiles.filter(p=>p.id!==s.id),profile],profile.id);endSetup();showProfileManager();setupStatus("Profil enregistré : "+profile.name+" · "+Object.keys(profile.samples).length+" poses conservées. "+reportCalibration(profile.calibration,s.warnings));}
  finally{if(setup===s){s.capturing=false;renderSetupPose();}}
 });
}
function setFacePreview(open){facePreviewOpen=!!open;renderFaceControls();}
function faceStatus(text){const n=$("facePreviewStatus");if(n.textContent!==text)n.textContent=text;}
function queueFacePaint(){if(!facePreviewOpen||facePaint||!db)return;facePaint=requestAnimationFrame(()=>{facePaint=0;paintFace();});}
function visibleFaceTracks(p){
 let tracks=facialTracks(p).filter(t=>!t.muted);if(tracks.some(t=>t.solo))tracks=tracks.filter(t=>t.solo);
 if(tracks.some(t=>t.id===trackId))tracks=tracks.filter(t=>t.id===trackId);return tracks;
}
function faceAt(p,time){return visibleFaceTracks(p).map(t=>p.clips.filter(c=>c.trackId===t.id&&c.facePath&&time>=c.start&&time<c.start+c.duration).sort((a,b)=>b.start-a.start||a.id.localeCompare(b.id))[0]).find(Boolean);}
function nextFace(p,time,seconds=5){
 const ids=new Set(visibleFaceTracks(p).map(t=>t.id));return p.clips.filter(c=>c.facePath&&ids.has(c.trackId)&&c.start>time&&c.start-time<=seconds).sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id))[0];
}
function faceCalibrationLabel(p){return !p?"Sans profil":p.v>=3&&!quality(p).length?"Profil calibré":"Profil · expressions à affiner";}
function paintFace(){
 if(!facePreviewOpen||$("facePreview").hidden)return;
 const canvas=$("faceCanvas"),session=recording?.faceSession||preparingFaceSession;
 if(session){drawFace(canvas,session.preview,session.profile);faceStatus(session.preview?(recording?"Capture · ":"Préparation · ")+session.fps+" FPS · "+faceCalibrationLabel(session.profile):"Visage non détecté");return;}
 const p=project();if(!p){drawFace(canvas,null);faceStatus("Aucune capture");return;}
 const c=faceAt(p,position);
 if(!c){drawFace(canvas,null);faceStatus(preparing&&captureMode!=="audio"?"Préparation caméra…":"Aucune capture au curseur");if(playing){const next=nextFace(p,position);if(next)loadFace(p,next);}return;}
 const key=p.id+"/"+c.facePath,decoded=faceCache.get(key);
 if(decoded){
  faceCache.delete(key);faceCache.set(key,decoded);const frame=decoded.at(c.offset+position-c.start);drawFace(canvas,frame,decoded.meta.calibration);faceStatus(frame?(p.tracks.find(t=>t.id===c.trackId)?.name||"Expressions")+" · "+faceCalibrationLabel(decoded.meta.calibration):"Visage non détecté");
  if(playing){const next=nextFace(p,position);if(next&&next.id!==c.id)loadFace(p,next);}
  return;
 }
 drawFace(canvas,null);faceStatus(faceFailures.has(key)?"Capture indisponible":"Chargement de la capture…");loadFace(p,c);
}
function loadFace(p,c,{priority=false,retry=false}={}){
 const key=p.id+"/"+c.facePath;if(faceCache.has(key))return Promise.resolve(faceCache.get(key));if(facePending.has(key))return facePending.get(key);
 if(retry)faceFailures.delete(key);if(faceFailures.has(key)||(!priority&&facePending.size>=2))return Promise.resolve(null);
 const promise=mediaBlob(p,c).then(decodeFaceBlob).then(d=>{
  if(Math.abs(d.meta.duration-c.sourceDuration)>.001)throw Error("Durée faciale incohérente");
  faceFailures.delete(key);faceCache.set(key,d);while(faceCache.size>4)faceCache.delete(faceCache.keys().next().value);return d;
 }).catch(()=>{faceFailures.add(key);return null;}).finally(()=>{facePending.delete(key);queueFacePaint();});facePending.set(key,promise);return promise;
}
async function prepareFacePlayback(p,from){
 if(!facePreviewOpen)return;
 const c=faceAt(p,from)||nextFace(p,from);if(!c)return;
 const key=p.id+"/"+c.facePath;
 if(!faceCache.has(key))faceStatus("Préparation du visage…");
 const ready=await loadFace(p,c,{priority:true,retry:true});
 if(!ready&&facePreviewOpen)throw Error("Visage indisponible : réessayez ou masquez l’aperçu pour lire le son.");
 if(facePreviewOpen)paintFace();
}
function planFace(){
 const p=project(),ts=facialTracks(p);let t=captureMode==="both"?ts.find(x=>x.id===$("faceTarget").value):ts.find(x=>x.id===trackId)||ts[0];
 let newTrack;if(!t){newTrack=t={id:uid(),type:"facial",name:labels.facial,order:Math.max(-1,...p.tracks.map(t=>t.order))+1,volume:1,muted:false,solo:false};}
 return {info:clipInfo(t),newTrack,calibration:faceProfiles.find(p=>p.id===activeFaceProfile)?.calibration||null,takeId:uid()};
}
async function prepareFace(profile){
 if(localStorage.getItem("sync-face-sharing")!=="accepted"){
  if(!await confirmAction("Capture faciale","Seuls les points du visage, coefficients, mouvements de tête et paramètres numériques d’animation seront conservés et synchronisés dans le dépôt GitHub PUBLIC. Aucune photo ni vidéo n’est enregistrée. Autorisez uniquement votre propre visage ou une personne consentante.","Autoriser"))return null;
  localStorage.setItem("sync-face-sharing","accepted");
 }
 const {openFaceCamera}=await import("./face-camera.mjs");
 msg("Préparation du visage… garde la tête en position neutre jusqu’au départ.");
 const camera=await openFaceCamera({profile,onStatus:status=>msg(status),onPreview:()=>queueFacePaint()});preparingFaceSession=camera;
 try{await camera.ready();return camera;}catch(e){camera.close();preparingFaceSession=null;throw e;}
}
async function saveFaceSegment(r,part){
 const plan=r.facePlan,stats=r.faceStats;
 if(part.blob){
  const info={...plan.info,id:stats.attempted++===0?plan.info.id:uid(),start:plan.info.start+part.start};
  const c={...info,duration:part.duration,sourceDuration:part.duration,offset:0,facePath:"face/"+info.id+".face",faceTakeId:plan.takeId};
  const blob=await compressFaceBlob(part.blob);let rig;
  try{const decoded=await decodeFaceBlob(part.blob);rig=await buildAnimationBlob(decoded);c.rigPath="rig/"+info.id+"."+rig.extension;await put("audio",selected+"/"+c.facePath,blob);await put("audio",selected+"/"+c.rigPath,rig.blob);await edit(p=>{if(plan.newTrack&&!p.tracks.some(t=>t.id===plan.newTrack.id))p.tracks.push(plan.newTrack);p.clips.push(c);});}
  catch(e){
   try{await put("audio","recovery-face/"+info.id,blob);$("recoverFace").hidden=false;$("recoverFace").dataset.key=info.id;}
   catch{throw Error(e.message+" — ce bloc facial n’a pas pu être sauvegardé. Les blocs précédents restent conservés.");}
   throw Error(e.message+" — bloc facial récupérable localement.");
  }
  plan.newTrack=null;stats.saved++;stats.bytes+=blob.size+rig.blob.size;stats.rawBytes+=part.blob.size;
 }else stats.gaps+=part.duration;
 r.faceLiveStart=part.start+part.duration;
 if(recording===r&&!r.stopping){render();if(!r.rec)revealLiveTrack(plan.info.trackId);}
}
function finishFaceCapture(r,now=performance.now()){
 if(!r?.faceSession||r.faceFinished)return;
 r.faceFinished=true;try{r.faceDone=Promise.resolve(r.faceSession.finish(now)).catch(e=>{r.faceError=e.message||String(e);});}catch(e){r.faceError=e.message;r.faceSession.close();}
}
async function finishFaceReport(r){
 await r.faceDone;
 const stats=r.faceStats;if(stats?.saved)schedule();
 const message=stats?.saved?`Capture faciale sauvegardée (${stats.saved} ${stats.saved===1?"bloc":"blocs"}, ${(stats.bytes/1024/1024).toFixed(2)} Mio).`:r.faceError?"Aucun bloc facial sauvegardé.":"Aucun visage exploitable enregistré.";
 return [message,stats?.gaps>=.01?`${stats.gaps.toFixed(1)} s sans suivi valide (trou conservé).`:"",r.faceError||""].filter(Boolean).join(" ");
}
function stopCapture(r,reason=""){
 if(!r||recording!==r||r.stopping)return;r.stopping=true;r.stopReason=reason;
 finishFaceCapture(r);
 if(r.rec){if(r.rec.state!=="inactive")r.rec.stop();}
 else finishFaceOnly(r);
}
function startFaceSession(r){
 if(!r.faceSession)return;
 r.faceStats={attempted:0,saved:0,gaps:0,bytes:0,rawBytes:0};r.faceLiveStart=0;
 r.faceSession.start(r.started,{onUpdate:()=>queueFacePaint(),onSegment:part=>saveFaceSegment(r,part),onError:e=>stopCapture(r,e.message||String(e))});
}
function revealLiveTrack(id){
 const main=$("timeline"),live=[...main.querySelectorAll("[data-live]")].find(n=>n.parentElement.dataset.trackId===id);
 if(live){const box=main.getBoundingClientRect(),target=live.getBoundingClientRect(),ruler=main.querySelector(".ruler").offsetHeight;if(target.bottom>box.bottom||target.top<box.top+ruler)main.scrollTop+=target.top-box.top-ruler-10;}
}
function liveClock(r){function frame(){if(recording!==r)return;updateLive();requestAnimationFrame(frame);}requestAnimationFrame(frame);}
async function finishFaceOnly(r){
 if(recording!==r)return;busy=true;recording=null;stop();setPosition(r.info.start);followCursor(true);$("recordClock").textContent="";
 try{const report=await finishFaceReport(r);if(r.faceStats?.saved)trackId=r.info.trackId;msg([r.stopReason,report].filter(Boolean).join(" "));}
 catch(e){msg(e.message);}
 finally{busy=false;render();followCursor(true);}
}
async function recordFaceOnly(){
 if(!idle())return;busy=true;preparing=true;renderControls();let camera,ac;
 try{
  const facePlan=planFace(),p=copy(project()),monitor=monitorEnabled;camera=await prepareFace(facePlan.calibration);if(!camera){msg("Capture faciale annulée.");return;}
  let decoded=[];if(monitor&&C.active(p).length){ac=new AudioContext();await ac.resume();decoded=await prepareMix(ac,p,facePlan.info.start);}
  await camera.ready();if(document.hidden)throw Error("Application en arrière-plan.");
  const started=performance.now()+(ac?20:0),r={info:facePlan.info,facePlan,faceSession:camera,started,monitor,rec:null};
  recording=r;preparingFaceSession=null;preparing=false;if(ac)startMix(ac,p,r.info.start,decoded,ac.currentTime+.02,true);
  startFaceSession(r);trackId=r.info.trackId;render();
  revealLiveTrack(trackId);
  liveClock(r);msg("Capture faciale en cours. Seuls les keymaps sont enregistrés.");
 }catch(e){camera?.close();recording=null;stop();if(ac&&ac.state!=="closed")ac.close().catch(()=>{});msg(e.message);}
 finally{preparingFaceSession=null;preparing=false;busy=false;renderControls();}
}
function updateLive(follow=true){
 const r=recording;if(!r)return;
 const time=elapsed(r),main=$("timeline");let lives=[...main.querySelectorAll("[data-live]")];
 if(lives.some(live=>r.info.start*zoom+time*zoom+40>live.parentElement.offsetWidth)){render();lives=[...main.querySelectorAll("[data-live]")];}
 for(const live of lives){const span=Math.max(0,r.info.start+time-Number(live.dataset.liveStart));live.style.width=Math.max(22,span*zoom)+"px";live.querySelector("small").textContent=span.toFixed(1)+" s";}
 if(follow){setPosition(r.info.start+time);followCursor();}
 $("recordClock").textContent=time.toFixed(1)+" s";
}
async function prepareMix(ac,p,from){
 await ac.resume();const decoded=[];
 for(const c of C.active(p).filter(c=>c.start+c.duration>from)){
  const b=await audioBlob(p,c),buffer=await ac.decodeAudioData(await b.arrayBuffer());
  if(c.offset+c.duration>buffer.duration+.08)throw Error("Durée audio incohérente : "+c.id);
  decoded.push({c,buffer});
 }
 return decoded;
}
// Shared effect graph for playback and offline waveform rendering.
function connectEffects(ac,source,spec,destination){
 const gain=ac.createGain();gain.gain.value=spec.gain;
 if(spec.compressor){const compressor=ac.createDynamicsCompressor();compressor.threshold.value=spec.threshold;compressor.ratio.value=spec.ratio;compressor.attack.value=.003;compressor.release.value=.25;compressor.knee.value=12;source.connect(compressor);compressor.connect(gain);}
 else source.connect(gain);
 gain.connect(destination);return gain;
}
function startMix(ac,p,from,decoded,when,overdub=false){
 const nodes=[],end=Math.max(from,C.playbackEnd(p));
 try{for(const {c,buffer} of decoded){const delta=Math.max(0,from-c.start),offset=c.offset+delta,remain=Math.min(c.duration-delta,buffer.duration-offset);if(remain<=0)continue;const source=ac.createBufferSource();source.buffer=buffer;const output=connectEffects(ac,source,C.waveSpec(p,c),ac.destination);nodes.push({source,output});source.start(when+Math.max(0,c.start-from),offset,remain);}}
 catch(e){stopSources({nodes});throw e;}
 const session={ac,nodes,when,from,end,overdub,p,decoded,seeking:false};playing=session;
 if(!overdub){function frame(){if(playing!==session)return;if(session.seeking){requestAnimationFrame(frame);return;}setPosition(Math.min(end,from+Math.max(0,(ac?ac.currentTime:performance.now()/1000)-when)));followCursor();if(position>=end)stop();else requestAnimationFrame(frame);}requestAnimationFrame(frame);}
}
function stopSources(session){for(const {source,output} of session.nodes){try{source.stop();}catch(_){}try{source.disconnect();output.disconnect();}catch(_){}}session.nodes=[];}
async function resumeSeek(session){
 if(position>=session.end){stop();return;}
 const from=position,attempt=(session.seekAttempt||0)+1;session.seekAttempt=attempt;
 try{
  // Scrubbing already pauses sources and the transport; keep them paused until the visible keymaps are ready.
  if(facePreviewOpen)await prepareFacePlayback(session.p,from);
  if(playing!==session||session.seekAttempt!==attempt||scrub?.session===session)return;
  startMix(session.ac,session.p,from,session.decoded,session.ac?session.ac.currentTime+.035:performance.now()/1000);
 }catch(e){if(playing===session&&session.seekAttempt===attempt&&!scrub){stop();msg(e.message);}}
}
// Keep a real pre-roll in the source; only expose the part after the ready signal.
function startRecorderReady(rec){
 return new Promise((resolve,reject)=>{
  let started=null,first=false,timer,timeout;
  const cleanup=()=>{clearTimeout(timer);clearTimeout(timeout);rec.removeEventListener("start",onStart);rec.removeEventListener("dataavailable",onData);rec.removeEventListener("error",onError);rec.removeEventListener("stop",onStop);};
  const fail=message=>{cleanup();reject(Error(message));};
  const check=()=>{if(started===null||!first)return;clearTimeout(timer);const wait=1200-(performance.now()-started);if(wait>0){timer=setTimeout(check,wait);return;}cleanup();resolve(started);};
  const onStart=()=>{started=performance.now();check();},onData=e=>{if(e.data.size){first=true;check();}},onError=()=>fail("Le micro n’a pas démarré correctement."),onStop=()=>fail("Le micro s’est arrêté pendant la préparation.");
  rec.addEventListener("start",onStart);rec.addEventListener("dataavailable",onData);rec.addEventListener("error",onError);rec.addEventListener("stop",onStop);
  timeout=setTimeout(()=>fail("Le micro ne fournit pas de données. Vérifiez le périphérique."),8000);
  try{rec.start(250);}catch(e){fail(e.message);}
 });
}
async function recordToggle(){
 if(recording){stopCapture(recording);return;}
 if(captureMode==="face"){await recordFaceOnly();return;}
 if(!idle())return;busy=true;preparing=true;renderControls();msg("Préparation du micro… attendez le signal d’enregistrement.");let stream,captureStream,ac,rec,limiter,failed=false,camera,facePlan;
 const cleanup=()=>{if(captureStream!==stream)captureStream?.getTracks().forEach(t=>t.stop());stream?.getTracks().forEach(t=>t.stop());if(ac&&ac.state!=="closed")ac.close().catch(()=>{});};
 const failCapture=()=>{failed=true;if(recording)stopCapture(recording,"Micro interrompu.");else if(rec?.state==="recording")rec.stop();};
 try{
  const info=clipInfo(needTrack(false)),p=copy(project()),monitor=monitorEnabled;
  if(captureMode==="both"){facePlan=planFace();camera=await prepareFace(facePlan.calibration);if(!camera){msg("Capture annulée.");return;}}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error("Micro indisponible : HTTPS et navigateur compatible requis");
  const requested=C.micPrefs(micPrefs),supported=supportedMic(),processed=C.micNeedsGraph(requested);
  if(monitor||processed){ac=new AudioContext();await ac.resume();}
  micLast=null;
  stream=await navigator.mediaDevices.getUserMedia({audio:C.micConstraints(requested,supported)});
  micLast={requested,supported,settings:stream.getAudioTracks()[0]?.getSettings?.()||{}};
  const discrepancies=C.micReport(requested,micLast.settings,supported).filter(x=>x.actual!==x.requested);
  if(discrepancies.length)msg("Micro en préparation — certains traitements ne sont pas vérifiables ou diffèrent du choix.");
  captureStream=stream;
  if(processed){
   // The microphone graph terminates at the recorder, not the speakers.
   const source=ac.createMediaStreamSource(stream),gain=ac.createGain(),destination=ac.createMediaStreamDestination();
   captureStream=destination.stream;
   const channels=micLast.settings.channelCount;
   if(channels===1||channels===2)destination.channelCount=channels;
   gain.gain.value=C.micGainFactor(requested.inputGainDb);source.connect(gain);
   if(requested.antiClip){
    if(!ac.audioWorklet||!window.AudioWorkletNode)throw Error("Anti-clip non pris en charge par ce navigateur. Désactivez-le ou utilisez un navigateur compatible.");
    await ac.audioWorklet.addModule(new URL("./mic-limiter.mjs",import.meta.url));
    limiter=new AudioWorkletNode(ac,"sync-mic-limiter",{outputChannelCount:[destination.channelCount]});
    limiter.onprocessorerror=failCapture;gain.connect(limiter);limiter.connect(destination);
   }else gain.connect(destination);
  }
  for(const t of stream.getAudioTracks())t.addEventListener("ended",failCapture,{once:true});
  if(stream.getAudioTracks().some(t=>t.readyState==="ended")||failed)throw Error("Le microphone s’est interrompu.");
  micLast.captureReady=true;
  const decoded=monitor?await prepareMix(ac,p,info.start):[];
  const type=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(x=>MediaRecorder.isTypeSupported(x));
  if(failed)throw Error("Le microphone s’est interrompu.");
  rec=new MediaRecorder(captureStream,type?{mimeType:type}:undefined);const chunks=[];let bytes=0;
  rec.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);bytes+=e.data.size;if(bytes>=9*1024*1024&&rec.state==="recording"){if(recording)stopCapture(recording,"Limite de taille audio atteinte.");else rec.stop();}}};
  rec.onerror=e=>{failed=true;msg(e.error?.message||"Erreur micro");if(recording)stopCapture(recording,"Erreur micro.");else if(rec.state==="recording")rec.stop();};
  rec.onstop=async()=>{
   const r=recording;if(!r)return;busy=true;finishFaceCapture(r);recording=null;stop();setPosition(r.info.start);followCursor(true);cleanup();$("recordClock").textContent="";
   const blob=new Blob(chunks,{type:rec.mimeType||type||"audio/webm"}),messages=[];
   await r.faceDone; // Serialize the last facial write and the audio manifest edit.
   try{if(failed)throw Error("Capture interrompue");await addAudio(blob,info,r.preRoll);messages.push("Enregistrement sauvegardé.");}
   catch(e){if(blob.size){try{await put("audio","recovery/"+info.id,blob);messages.push(e.message+" — copie de la prise conservée localement. Exportez-la avec Récupérer la prise.");$("recover").hidden=false;$("recover").dataset.key=info.id; }catch(_){messages.push(e.message+" — sauvegarde de secours impossible.");}}else messages.push(e.message);}
   try{if(r.facePlan)messages.push(await finishFaceReport(r));}
   catch(e){messages.push(e.message);}
   finally{msg([r.stopReason,...messages].filter(Boolean).join(" "));busy=false;render();followCursor(true);}
  };
  const capturedAt=await startRecorderReady(rec);
  if(failed||rec.state!=="recording")throw Error("Le micro s’est interrompu pendant la préparation.");
  if(camera){msg("Micro prêt · validation du suivi facial…");await camera.ready();if(document.hidden)throw Error("Application en arrière-plan.");}
  if(failed||rec.state!=="recording")throw Error("Le micro s’est interrompu pendant la préparation.");
  const readyAt=performance.now()+(monitor?20:0),preRoll=(readyAt-capturedAt)/1000;
  recording={rec,info,started:readyAt,monitor,preRoll,facePlan,faceSession:camera};preparingFaceSession=null;preparing=false;
  if(monitor)startMix(ac,p,info.start,decoded,ac.currentTime+.02,true);
  startFaceSession(recording);render();if(facePlan)revealLiveTrack(info.trackId);liveClock(recording);
  msg((monitor?"Enregistrement en cours · lecture active · casque conseillé.":"Enregistrement en cours · vous pouvez parler.")+(discrepancies.length?" Réglages micro partiellement vérifiés.":""));
 }catch(e){if(rec&&rec.state==="recording"){rec.onstop=null;rec.stop();}camera?.close();recording=null;stop();cleanup();msg(e.message);}
 finally{preparingFaceSession=null;preparing=false;busy=false;renderControls();}
}
async function play(){
 if(!idle()||!project())return;busy=true;playPreparing=true;renderControls();let ac;
 try{const p=copy(project()),from=position;if(C.playbackEnd(p)<=from){msg("Aucun clip après le curseur.");return;}
  followSuspended=false;lastPan=0;rememberViewScroll();msg("Préparation de la lecture…");
  // Resume Web Audio during the user gesture, in parallel with facial download/decoding.
  if(C.active(p).length)ac=new AudioContext();
  const [decoded]=await Promise.all([ac?prepareMix(ac,p,0):Promise.resolve([]),prepareFacePlayback(p,from)]);
  // The preview may have been opened while audio was being decoded; re-check before the transport starts.
  if(facePreviewOpen)await prepareFacePlayback(p,from);
  startMix(ac||null,p,from,decoded,ac?ac.currentTime+.12:performance.now()/1000);msg(ac?"Lecture commune.":"Lecture de la timeline · sans audio actif.");}
 catch(e){if(ac&&ac.state!=="closed")await ac.close();msg(e.message);}
 finally{playPreparing=false;busy=false;renderControls();}
}
function stop(){if(!playing)return;const p=playing;playing=null;followSuspended=false;stopSources(p);p.ac?.close();if(scrub?.session===p){const {lane,id}=scrub;scrub=null;$("timeline").classList.remove("scrubbing");if(lane.hasPointerCapture(id))lane.releasePointerCapture(id);}renderControls();refreshNavigation();queueWavePaint();}

function download(name,data){const a=el("a");const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:"application/json"}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
async function init(){
if(navigator.locks){let ready;const acquired=new Promise(resolve=>ready=resolve);navigator.locks.request("sync-animations-v1",{ifAvailable:true},async lock=>{ready(!!lock);if(lock)await new Promise(()=>{});}).catch(()=>ready(true));if(!await acquired){document.querySelectorAll("button,input,select").forEach(e=>e.disabled=true);setStatus("Autre onglet actif");msg("Fermez l’autre onglet Sync puis rechargez cette page.");return;}}
db=await openDB();const savedProfiles=await get("meta","face-profiles");try{faceProfileRecords=loadProfileRecords(savedProfiles);faceProfiles=profilesFrom(faceProfileRecords);}catch(e){profileStorageError=e.message;faceProfiles=(savedProfiles?.profiles||[]).filter(p=>p&&typeof p.id==="string"&&typeof p.name==="string"&&validCalibration(p.calibration));}activeFaceProfile=faceProfiles.some(p=>p.id===savedProfiles?.active)?savedProfiles.active:"";profileSharing=localStorage.getItem("sync-face-profile-sharing")||"";bindFaceSetup();try{const c=JSON.parse(localStorage.getItem("sync-profile")||"null");if(c)config={...config,...c};monitorEnabled=localStorage.getItem("sync-monitor")==="true";micPrefs=C.micPrefs(JSON.parse(localStorage.getItem("sync-mic-v1")||"null"));}catch(_){}const state=await get("meta","state");if(state){records=state.records||{};selected=state.selected||"";sceneId=state.sceneId||"";}if(!records[selected])selected=Object.keys(records).find(k=>!records[k].local.archived)||"";
$("settings").onclick=()=>{$("name").value=config.name;$("color").value=config.color;$("token").value=config.token;$("remember").checked=config.remember;$("config").showModal();};$("closeConfig").onclick=()=>{$("config").close();queueWavePaint();};$("configForm").onsubmit=e=>{e.preventDefault();config={...config,name:$("name").value.trim(),color:$("color").value,token:$("token").value.trim(),remember:$("remember").checked};saveConfig();etag="";folderShas.clear();$("config").close();queueWavePaint();sync(true);};
$("projects").onchange=()=>task(async()=>{choose($("projects").value);await persist();});
 $("scenes").onchange=()=>task(async()=>{chooseScene($("scenes").value);await persist();});
 $("createScene").onclick=()=>task(createScene);$("editScene").onclick=()=>task(editSceneProperties);$("artDirection").onclick=()=>{document.querySelector(".projectmenu").open=false;task(editArtDirection);};
 for(const [id,delta] of [["sceneUp",-1],["sceneDown",1]])$(id).onclick=()=>task(()=>editFull(p=>C.moveScene(p,currentScene().id,delta)));
$("create").onclick=()=>task(async()=>{const v=await ask("Nouveau projet",[{key:"name",label:"Nom du projet",value:""}],{submit:"Créer"});if(!v?.name.trim())return;const p=makeProject(v.name.trim());records[p.id]={local:p,base:null,sha:null,dirty:true};choose(p.id);await persist();schedule();});
$("rename").onclick=()=>task(async()=>{const v=await ask("Renommer le projet",[{key:"name",label:"Nom du projet",value:project().name}]);if(v?.name.trim())await editFull(p=>{p.name=v.name.trim();return p;});});
$("archive").onclick=()=>task(async()=>{const r=records[selected];if(!r)return;document.querySelector(".projectmenu").open=false;if(await confirmAction("Supprimer le projet ?","« "+r.local.name+" » disparaîtra de Sync sur tous les appareils après synchronisation. Les audios et l’historique Git seront conservés.","Supprimer"))await queueResolution(r,"delete");});
$("sync").onclick=()=>sync(true,true);$("resolve").onclick=()=>task(resolveConflict);$("rewind").onclick=()=>{setPosition(0);navigateTo(0);lastPan=0;};
$("tracks").onchange=()=>{trackId=$("tracks").value;render();};$("position").onchange=()=>{setPosition(Number($("position").value),true);render();followCursor(true);};$("zoom").oninput=()=>changeZoom(Number($("zoom").value));
$("addTrack").onclick=()=>task(async()=>{const v=await ask("Ajouter une piste",[{key:"type",label:"Type",kind:"select",value:"dialogue",options:Object.entries(labels)},{key:"name",label:"Nom (facultatif)",required:false,value:""}],{submit:"Ajouter"});if(!v)return;const id=uid();await edit(p=>p.tracks.push({id,type:v.type,name:v.name.trim()||labels[v.type],order:Math.max(-1,...p.tracks.map(t=>t.order))+1,volume:1,muted:false,solo:false}));trackId=id;});
$("note").onclick=()=>task(async()=>{const c=clipInfo(needTrack(true)),v=await ask("Nouveau commentaire",[{key:"text",label:"Commentaire",kind:"textarea",value:""},...clipMetadataFields(),{key:"duration",label:"Durée (s)",kind:"number",min:.01,max:86400,value:3}],{submit:"Ajouter"});if(v?.text.trim())await edit(p=>p.clips.push(C.withClipMetadata({...c,text:v.text,duration:v.duration},v)));});
$("monitor").onchange=()=>{monitorEnabled=$("monitor").checked;localStorage.setItem("sync-monitor",String(monitorEnabled));};
$("recover").onclick=()=>task(async()=>{const id=$("recover").dataset.key,blob=await get("audio","recovery/"+id);if(blob)download("prise-"+id+"."+extension(blob,blob.type),blob);});

$("captureMode").onchange=()=>{
 if(C.isAudioTrack(track()))lastAudioTrack=trackId;captureMode=$("captureMode").value;
 if(captureMode==="audio")facePreviewOpen=false;
 if(captureMode!=="face"&&!C.isAudioTrack(track())){const audio=project()?.tracks.filter(C.isAudioTrack)||[];trackId=(audio.find(t=>t.id===lastAudioTrack)||audio[0])?.id||trackId;}
 render();
};
$("facePreviewToggle").onclick=()=>setFacePreview(!facePreviewOpen);$("facePreviewClose").onclick=()=>setFacePreview(false);
$("recoverFace").onclick=()=>task(async()=>{const id=$("recoverFace").dataset.key,blob=await get("audio","recovery-face/"+id);if(blob)download("capture-"+id+".face",blob);});
$("record").onclick=recordToggle;$("import").onclick=()=>{try{needTrack(false);$("audioFile").click();}catch(e){msg(e.message);}};$("audioFile").onchange=()=>{const f=$("audioFile").files[0];$("audioFile").value="";if(f)task(()=>addAudio(f,clipInfo(needTrack(false))));};
$("play").onclick=play;$("stop").onclick=stop;$("export").onclick=()=>task(async()=>{const r=records[selected];download(r.local.id+".json",JSON.stringify(r.conflict?{local:r.local,base:r.base,remote:r.remote?.p,conflict:r.conflict}:r.local,null,2));});
window.addEventListener("online",()=>{faceFailures.clear();queueFacePaint();waveFailed.clear();queueWavePaint();sync(true);});window.addEventListener("offline",()=>setStatus("Hors connexion"));document.addEventListener("visibilitychange",()=>{if(document.hidden&&recording?.faceSession)stopCapture(recording,"Capture faciale arrêtée : application en arrière-plan.");else if(!document.hidden){queueWavePaint();queueFacePaint();sync(true);}});setInterval(()=>{if(!document.hidden){queueWavePaint();sync();}},10000);bindNavigation();bindEditing();bindMic();bindTopFold();render();setStatus(config.token?"Connexion…":"Local · token absent");if(!config.name)$("settings").click();else if(config.token)sync(true);
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(e=>msg("Cache PWA indisponible : "+e.message));
}
init().catch(e=>{setStatus("Erreur");msg(e.message);});
})();
