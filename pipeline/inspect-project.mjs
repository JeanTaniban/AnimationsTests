import {C} from "../Sync-App/core.mjs";
import {readFile,stat,realpath} from "node:fs/promises";
import {resolve,sep} from "node:path";
import {createHash} from "node:crypto";
const id=process.argv[2];
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||""))throw Error("Usage: node pipeline/inspect-project.mjs <project UUID>");
const dir=await realpath(resolve("Sync-Data/projects",id));
const projectPath=resolve(dir,"project.json");
const raw=await readFile(projectPath);
const project=C.validate(JSON.parse(raw.toString("utf8")));
if(project.id!==id)throw Error("Project ID mismatch");
const hash=b=>createHash("sha256").update(b).digest("hex");
const audio=[];
for(const clip of project.clips.filter(c=>c.audioPath)){
 const file=await realpath(resolve(dir,clip.audioPath));
 if(!file.startsWith(dir+sep))throw Error("Audio outside project");
 const info=await stat(file);
 if(!info.isFile()||info.size===0)throw Error("Invalid audio: "+clip.audioPath);
 audio.push({path:clip.audioPath,bytes:info.size,sha256:hash(await readFile(file))});
}
console.log(JSON.stringify({projectId:id,projectName:project.name,manifestSha256:hash(raw),trackCount:project.tracks.length,clipCount:project.clips.length,audio},null,2));
