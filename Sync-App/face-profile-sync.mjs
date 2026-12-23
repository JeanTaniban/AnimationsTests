// Versioned, numeric-only actor profiles. Independent of project manifests and
// captured media. A tombstone prevents an offline device resurrecting a deletion.
import {C} from './core.mjs';
import {ALL_POSES,validCalibration} from './face-calibration.mjs';
import {validHeadOrigin} from './face-head.mjs';
export const PROFILE_ROOT='Sync-Data/face-profiles';
export const profileId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
const poseIds=new Set(ALL_POSES.map(p=>p.id)),eq=C.eq,copy=structuredClone;
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
const keys=(o,expected)=>plain(o)&&Object.keys(o).sort().join(',')===expected;
const numeric=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const vector=(v,n,test)=>Array.isArray(v)&&v.length===n&&v.every(test);
const sampleValid=s=>keys(s,'coeffs,emotion,headOrigin,mouth,sadness,smile')&&
 vector(s.coeffs,52,n=>numeric(n,0,1))&&vector(s.mouth,4,n=>numeric(n,-100,100))&&numeric(s.smile,0,1)&&
 vector(s.emotion,11,n=>n===null||numeric(n,-100,100))&&
 vector(s.sadness,11,n=>n===null||vector(n,2,v=>Number.isInteger(v)&&numeric(v,-100000,100000)))&&
 (s.headOrigin===null||validHeadOrigin(s.headOrigin));
export const tombstone=id=>({schemaVersion:1,id,deleted:true});
export function validateProfileDoc(doc,id=doc?.id){
 if(!profileId(id)||doc?.id!==id||doc.schemaVersion!==1)throw Error('Profil facial distant : identifiant ou version invalide');
 if(keys(doc,'deleted,id,schemaVersion')&&doc.deleted===true)return doc;
 const hasReferences=Object.hasOwn(doc,'samples')||Object.hasOwn(doc,'poseIds');
 if(!keys(doc,hasReferences?'calibration,id,name,poseIds,samples,schemaVersion':'calibration,id,name,schemaVersion')||typeof doc.name!=='string'||!doc.name.trim()||doc.name.length>60||!validCalibration(doc.calibration))throw Error('Profil facial : format numérique invalide');
 if(hasReferences&&(!Array.isArray(doc.poseIds)||doc.poseIds.some(id=>!poseIds.has(id))||new Set(doc.poseIds).size!==doc.poseIds.length||!plain(doc.samples)||Object.entries(doc.samples).some(([id,s])=>!poseIds.has(id)||!sampleValid(s))))throw Error('Profil facial : références de poses invalides');
 return doc;
}
export function profileDoc(p){
 // Build an explicit allowlist. Reject malformed numeric structures rather
 // than silently dropping a pose (which might make a calibrated actor unusable).
 const doc={schemaVersion:1,id:p.id,name:p.name,calibration:copy(p.calibration)};
 if(p.samples!==undefined||p.poseIds!==undefined){doc.poseIds=copy(p.poseIds||[]);doc.samples=copy(p.samples||{});}
 return validateProfileDoc(doc);
}
export function profilesFrom(records){return Object.values(records).map(r=>r.local).filter(d=>d&&!d.deleted).map(({schemaVersion,...p})=>copy(p));}
export function loadProfileRecords(saved){
 if(saved?.sync?.version===1&&plain(saved.sync.records)){
  const records=copy(saved.sync.records);
  for(const [id,r] of Object.entries(records)){
   if(!plain(r)||!r.local)throw Error('Synchronisation des profils locaux invalide');
   validateProfileDoc(r.local,id);if(r.base)validateProfileDoc(r.base,id);if(r.remote?.doc)validateProfileDoc(r.remote.doc,id);
  }
  return records;
 }
 const records={};for(const p of saved?.profiles||[]){const doc=profileDoc(p);records[doc.id]={local:doc,base:null,sha:null};}
 return records;
}
export function withLocalProfiles(records,profiles){
 const next=copy(records),incoming=new Map(profiles.map(p=>[p.id,profileDoc(p)]));
 for(const [id,r] of Object.entries(next))if(!incoming.has(id)&&!r.local.deleted)r.local=tombstone(id);
 for(const [id,doc] of incoming){if(next[id])next[id].local=doc;else next[id]={local:doc,base:null,sha:null};}
 return next;
}
export const pendingProfile=r=>!r.conflict&&!eq(r.local,r.base);
// Atomic profile-level merge: derived calibration and its references must
// always come from the same edit. Separate actor IDs merge independently.
export function mergeProfile(base,local,remote){
 if(eq(local,remote))return local;
 if(eq(base,local))return remote;
 if(eq(base,remote))return local;
 throw Error('Profil modifié sur deux appareils');
}
// Plan writes against the *current* remote SHA; missing previously-known
// remote data is not permission to recreate it silently.
export function plannedProfile(record,remote){
 const local=record?.local||null,base=record?.base||null;
 if(!remote){
  if(base)throw Error('Profil distant disparu');
  return local?.deleted?null:local;
 }
 return mergeProfile(base,local,remote.doc);
}
// Rebase an acknowledgement on the live record. If the user edited while
// the network request was running, the sent snapshot is the new ancestor.
export function integrateProfile(record,remote,ack=null){
 const local=record?.local||null,base=ack?.local??record?.base??null;
 if(!remote){
  if(record?.base)return {...record,conflict:'Profil distant disparu',remote:null};
  return local&&!local.deleted?record:null;
 }
 try{
  const merged=mergeProfile(base,local,remote.doc);
  return {local:copy(merged),base:copy(remote.doc),sha:remote.sha};
 }catch(e){return {...record,conflict:e.message,remote:copy(remote),...(ack?{base:copy(ack.local)}:{})};}
}
export function resolveProfile(record,choice){
 if(!record?.conflict||!['local','remote'].includes(choice))throw Error('Conflit de profil absent');
 const remote=record.remote;
 if(choice==='remote'&&!remote)return null;
 return {local:copy(choice==='remote'?remote.doc:record.local),base:remote?copy(remote.doc):null,sha:remote?.sha||null};
}
