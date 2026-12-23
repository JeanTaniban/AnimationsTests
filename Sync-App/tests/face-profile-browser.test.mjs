import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {fakeVision} from './face-fixture.mjs';
import {profileDoc,PROFILE_ROOT,tombstone} from '../face-profile-sync.mjs';
const dir=resolve('Sync-App'),types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p==='/vendor/face/vision_bundle.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(fakeVision);return;}const f=resolve(dir,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(dir+'/'))throw Error('path');res.writeHead(200,{'Content-Type':types[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const files=new Map(),offline=new Set();let sequence=0,gate=null,profileWrites=0;
const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',project='33333333-3333-4333-8333-333333333333',track='44444444-4444-4444-8444-444444444444';
const projectPath='Sync-Data/projects/'+project+'/project.json',path=id=>PROFILE_ROOT+'/'+id+'.json';
const put=(path,doc)=>files.set(path,{content:Buffer.from(JSON.stringify(doc)).toString('base64'),sha:String(++sequence)});
const get=path=>files.has(path)?JSON.parse(Buffer.from(files.get(path).content,'base64').toString()):null;
put(projectPath,{schemaVersion:1,id:project,name:'Projet test',archived:false,tracks:[{id:track,type:'dialogue',name:'Dialogue',order:0,volume:1,muted:false,solo:false}],clips:[]});const beforeProject=get(projectPath);
const calibration={v:5,base:Array(52).fill(100),high:Array(52).fill(850),geom:[0,250,300,800],vis:Array.from({length:11},()=>[60,550,0,100]),smile:[100,240,370,550,780,950],emotion:{anger:[[0,1,300,450,700]],sadness:[]},sadnessPose:{rows:[[0,100,200,100,500]],controls:[]}};
const neutral={coeffs:Array(52).fill(.1),mouth:[.008,.55,0,.048],smile:.1,emotion:Array(11).fill(.1),sadness:Array.from({length:11},()=>[100,0]),headOrigin:[0,0,-50000,0,0,0]};
const sad={...neutral,mouth:[.008,.55,.06,.048],sadness:neutral.sadness.map((a,i)=>i===0?[200,0]:a)};
const actor={id,name:'Acteur A',calibration,poseIds:['neutral','sad'],samples:{neutral,sad}},legacy={id:other,name:'Acteur ancien',calibration:{...calibration,v:3}};delete legacy.calibration.sadnessPose;
async function mock(route,name){
 const req=route.request(),u=new URL(req.url()),p=decodeURIComponent(u.pathname.slice('/repos/JeanTaniban/AnimationsTests'.length));
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,PUT,OPTIONS','access-control-expose-headers':'ETag',etag:'"'+sequence+'"'};
 const send=(status,value)=>route.fulfill({status,headers,contentType:'application/json',body:value===undefined?undefined:JSON.stringify(value)});
 if(req.method()==='OPTIONS')return send(204);if(offline.has(name))return route.abort('internetdisconnected');
 if(gate&&gate.name===name&&req.method()==='PUT'&&p.includes(gate.path)){const g=gate;gate=null;g.enter();await g.release;}
 if(p==='/git/ref/heads/main')return req.headers()['if-none-match']===headers.etag?send(304):send(200,{object:{sha:String(sequence)}});
 if(!p.startsWith('/contents/'))return send(404,{});const k=p.slice(10);
 if(req.method()==='PUT'){const old=files.get(k),b=req.postDataJSON();if((old&&b.sha!==old.sha)||(!old&&b.sha))return send(409,{});const data={content:b.content,sha:String(++sequence)};files.set(k,data);if(k.startsWith(PROFILE_ROOT+'/'))profileWrites++;return send(200,{content:{sha:data.sha}});}
 if(k==='Sync-Data/projects')return send(200,[{name:project,type:'dir',sha:files.get(projectPath).sha}]);
 if(k===PROFILE_ROOT){const list=[...files].filter(([p])=>p.startsWith(k+'/')).map(([p,f])=>({name:p.slice(k.length+1),type:'file',sha:f.sha}));return list.length?send(200,list):send(404,{});}
 return files.has(k)?send(200,files.get(k)):send(404,{});
}
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox']});
const errors=[];
async function device(name,mobile=false){
 const ctx=await browser.newContext({serviceWorkers:'block',permissions:['camera','microphone'],viewport:mobile?{width:412,height:830}:{width:1200,height:800},isMobile:mobile,hasTouch:mobile});await ctx.route('https://api.github.com/**',r=>mock(r,name));
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));const d={name,ctx,page,consent:true,prompts:0,deletions:0};page.on('dialog',async dialog=>{if(dialog.message().startsWith('Synchroniser les profils faciaux')){d.prompts++;return d.consent?dialog.accept():dialog.dismiss();}if(dialog.message().startsWith('Supprimer ce profil')){d.deletions++;return dialog.accept();}errors.push('Unexpected dialog '+dialog.message());await dialog.dismiss();});
 await page.goto(origin);await page.locator('#config').waitFor({state:'visible'});await page.locator('#name').fill(name);await page.locator('#token').fill('fake-test-token');await page.locator('#remember').check();await page.locator('#configForm button[type=submit]').click();await settled(d);return d;
}
const click=(d,id)=>d.page.locator('#'+id).click();
const settled=d=>d.page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Synchronisé'));
async function until(fn,label,timeout=14000){const t=Date.now();while(!await fn()){if(Date.now()-t>timeout)throw Error('Timeout: '+label);await new Promise(r=>setTimeout(r,100));}}
async function stored(d){return d.page.evaluate(async()=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('sync-animations-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});try{return await new Promise((ok,no)=>{const r=db.transaction('meta').objectStore('meta').get('face-profiles');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}finally{db.close();}});}
async function seed(d,value){await d.page.evaluate(async value=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('sync-animations-v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});await new Promise((ok,no)=>{const t=db.transaction('meta','readwrite');t.objectStore('meta').put(value,'face-profiles');t.oncomplete=ok;t.onerror=()=>no(t.error);});db.close();},value);await d.page.reload();await settled(d);}
const lookup=async(d,pid)=> (await stored(d))?.profiles.find(p=>p.id===pid);
async function open(d){await d.page.locator('#projects').selectOption(project);await d.page.locator('#captureMode').selectOption('face');await click(d,'faceSetup');await d.page.locator('#faceProfileManager').waitFor({state:'visible'});}
async function select(d,pid){await d.page.locator('#faceProfileSelect').selectOption(pid);await d.page.waitForFunction(pid=>document.querySelector('#faceProfileSelect').value===pid,pid);}
async function rename(d,pid,name){await open(d);await select(d,pid);await d.page.locator('#faceProfileName').fill(name);await click(d,'faceProfileRename');await until(async()=> (await lookup(d,pid))?.name===name,'local rename');await click(d,'faceSetupClose');}
async function syncTo(d,condition,label){await click(d,'sync');await until(condition,label);await settled(d);}
try{
 const a=await device('Alice',true);a.consent=false;await seed(a,{profiles:[actor,legacy],active:other});assert.equal(a.prompts,1);assert.equal(profileWrites,0);assert.deepEqual((await stored(a)).profiles,[actor,legacy]);
 await open(a);assert.match(await a.page.locator('#faceProfileSyncStatus').textContent(),/autorisation/);await click(a,'faceSetupClose');a.consent=true;
 await syncTo(a,()=>get(path(id))&&get(path(other)),'legacy upload');assert.equal(a.prompts,2);assert.deepEqual(get(path(id)),profileDoc(actor));assert.deepEqual(get(path(other)),profileDoc(legacy));assert.equal((await stored(a)).active,other);assert.equal(profileWrites,2);
 const b=await device('Bob');await until(async()=>!!await lookup(b,id),'remote download');assert.deepEqual(await lookup(b,id),actor);assert.deepEqual(await lookup(b,other),legacy);assert.equal((await stored(b)).active,'');assert.equal(b.prompts,0);
 await open(b);await select(b,id);await click(b,'faceSetupClose');assert.equal((await stored(b)).active,id);assert.equal((await stored(a)).active,other);assert.equal(profileWrites,2);
 console.log('PASS legacy local migration, declined consent, explicit approval, exact profiles and independent active selection on second device');
 // Real capture path with deterministic camera/model; only one reference changes.
 await open(b);await b.page.evaluate(()=>{window.Worker=undefined;});await click(b,'faceProfileEdit');await b.page.locator('#faceSetupCapture:enabled').waitFor({timeout:20000});assert.equal(await b.page.locator('#faceSetupStep option').filter({hasText:/^✓/}).count(),2);
 const option=await b.page.locator('#faceSetupStep option').evaluateAll(opts=>opts.find(o=>o.textContent.endsWith(' · Tristesse')).value);await b.page.locator('#faceSetupStep').selectOption(option);await click(b,'faceSetupCapture');await b.page.locator('#faceSetupSave:enabled').waitFor({timeout:10000});await click(b,'faceSetupSave');await b.page.locator('#faceProfileManager').waitFor({state:'visible'});const edited=await lookup(b,id);assert.deepEqual(edited.samples.neutral,actor.samples.neutral);assert.notDeepEqual(edited.samples.sad,actor.samples.sad);await click(b,'faceSetupClose');await until(()=>JSON.stringify(get(path(id)))===JSON.stringify(profileDoc(edited)),'captured pose upload');await settled(b);assert.equal(b.prompts,1);
 await syncTo(a,async()=>JSON.stringify(await lookup(a,id))===JSON.stringify(edited),'captured pose sync');assert.deepEqual(await lookup(a,other),legacy);assert.equal((await stored(a)).active,other);
 console.log('PASS editing a received pose on a second device publishes only that profile, exact calibration/reference transferred back');
 // Acknowledge upload while another edit is made on same device.
 let enter,release;const entered=new Promise(r=>enter=r),unblock=new Promise(r=>release=r);gate={name:'Bob',path:path(id),enter,release:unblock};
 await rename(b,id,'Premier changement');await entered;await rename(b,id,'Dernier changement');release();await until(()=>get(path(id))?.name==='Dernier changement','in-flight rebase');await settled(b);await syncTo(a,async()=> (await lookup(a,id))?.name==='Dernier changement','rename back');
 console.log('PASS rename and edits during an in-flight write survive acknowledgement');
 offline.add('Alice');offline.add('Bob');await rename(a,id,'Alice hors ligne');await rename(b,id,'Bob hors ligne');await b.page.reload();await until(async()=> (await lookup(b,id))?.name==='Bob hors ligne','offline reload');assert.equal(get(path(id)).name,'Dernier changement');
 offline.delete('Alice');await syncTo(a,()=>get(path(id))?.name==='Alice hors ligne','Alice upload');offline.delete('Bob');await click(b,'sync');await b.page.locator('#resolve:enabled').waitFor({timeout:15000});assert.equal((await lookup(b,id)).name,'Bob hors ligne');assert.equal(get(path(id)).name,'Alice hors ligne');
 await click(b,'resolve');assert.match(await b.page.locator('#conflictProject').textContent(),/Profil facial/);await click(b,'takeRemote');await until(async()=> (await lookup(b,id))?.name==='Alice hors ligne','conflict resolution');await settled(b);
 const backups=await b.page.evaluate(async()=>{const db=await new Promise(ok=>{const r=indexedDB.open('sync-animations-v1',1);r.onsuccess=()=>ok(r.result);});const keys=await new Promise(ok=>{const r=db.transaction('meta').objectStore('meta').getAllKeys();r.onsuccess=()=>ok(r.result);});db.close();return keys;});assert.ok(backups.some(k=>k.startsWith('backup-profile-'+id)));
 console.log('PASS offline edit persists across reload, conflicting same-profile edits preserve both, explicit remote resolution and backup');
 // Different actors can be edited offline independently; then explicitly keep
 // the local version in a subsequent conflict on the same actor.
 offline.add('Alice');offline.add('Bob');await rename(a,other,'Ancien renommé');await rename(b,id,'Bob indépendant');
 offline.delete('Alice');await syncTo(a,()=>get(path(other))?.name==='Ancien renommé','independent A upload');offline.delete('Bob');await syncTo(b,()=>get(path(id))?.name==='Bob indépendant','independent B upload');
 await syncTo(a,async()=> (await lookup(a,id))?.name==='Bob indépendant','independent B download');assert.equal((await lookup(b,other)).name,'Ancien renommé');
 const renamedLegacy={...legacy,name:'Ancien renommé'};assert.deepEqual(get(path(other)),profileDoc(renamedLegacy));
 offline.add('Bob');await rename(b,id,'Bob gardé');await rename(a,id,'Alice concurrent');await until(()=>get(path(id))?.name==='Alice concurrent','new conflicting upload');await settled(a);offline.delete('Bob');await click(b,'sync');await b.page.locator('#resolve:enabled').waitFor({timeout:15000});await click(b,'resolve');await click(b,'takeLocal');await until(()=>get(path(id))?.name==='Bob gardé','local conflict resolution');await settled(b);await syncTo(a,async()=> (await lookup(a,id))?.name==='Bob gardé','local resolution download');
 console.log('PASS independent actor edits merge, explicit local conflict resolution only replaces selected actor');
 // Delete propagates as a tombstone; a corrupt remote must not overwrite local.
 await open(a);await select(a,other);await click(a,'faceSetupClose');
 await open(b);await select(b,id);await click(b,'faceProfileDelete');await until(async()=>!await lookup(b,id),'local delete');await click(b,'faceSetupClose');await until(()=>get(path(id))?.deleted,'tombstone upload');await settled(b);assert.deepEqual(get(path(id)),tombstone(id));assert.equal(b.deletions,1);assert.equal((await stored(b)).active,'');
 await syncTo(a,async()=>!await lookup(a,id),'remote delete');assert.equal((await stored(a)).active,other);assert.deepEqual(await lookup(a,other),renamedLegacy);
 put(path(other),{...profileDoc(renamedLegacy),photo:'forbidden'});await click(a,'sync');await a.page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Erreur'));assert.deepEqual(await lookup(a,other),renamedLegacy);assert.equal(get(path(other)).photo,'forbidden');
 assert.deepEqual(get(projectPath),beforeProject);assert.deepEqual(errors,[]);
 console.log('PASS deletion across devices, active profile preserved, malformed remote rejected, projects untouched');
}finally{await browser.close();await new Promise(r=>server.close(r));}
console.log('All facial profile synchronization browser tests passed');
