"""Mix the pinned Sync montage, independently transcribe every active clip."""
import json, hashlib, subprocess, wave, re, math
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel

root=Path("Sync-Data/projects/82d81ca2-05b9-4d84-926c-91f86ef959d4")
p=json.loads((root/"project.json").read_text())
out=Path("les_solitaires_audio");out.mkdir(exist_ok=True)
sr=24000; fps=30
tracks={t["id"]:t for t in p["tracks"]}
clips=[c for c in p["clips"] if "audioPath" in c and tracks[c["trackId"]]["type"] in ("dialogue","voiceover") and not tracks[c["trackId"]]["muted"]]
duration=max(c["start"]+c["duration"] for c in clips)
audio=np.zeros(math.ceil(duration*sr),dtype=np.float32)
stems={t["name"]:np.zeros_like(audio) for t in tracks.values() if t["type"] in ("dialogue","voiceover")}
model=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=2,num_workers=1)
result={"duration":duration,"fps":fps,"sample_rate":sr,"source_commit":"e1e7689954147625babf8ad24a58c0ad6387c5df","clips":[],"segments":[],"notes":[{"start":c["start"],"text":c["text"]} for c in p["clips"] if "text" in c]}
def wav(path,x):
    with wave.open(str(path),"wb") as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr)
        w.writeframes((np.clip(x,-1,1)*32767).astype("<i2").tobytes())
for c in sorted(clips,key=lambda c:c["start"]):
    f=root/c["audioPath"];track=tracks[c["trackId"]]
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(f),"-ac","1","-ar",str(sr),"-f","f32le","-"])
    data=np.frombuffer(raw,dtype="<f4")
    a=round(c["offset"]*sr);n=round(c["duration"]*sr);b=round(c["start"]*sr)
    chunk=data[a:a+n]
    assert len(chunk)>=n-480,(f,len(chunk),n)
    chunk=np.pad(chunk,(0,max(0,n-len(chunk))))[:n]
    n=min(n,len(audio)-b);chunk=chunk[:n]
    stems[track["name"]][b:b+n]+=chunk*track["volume"]
    info={"start":c["start"],"offset":c["offset"],"duration":c["duration"],"audioPath":c["audioPath"],"sha256":hashlib.sha256(f.read_bytes()).hexdigest(),"track":track["name"],"type":track["type"]}
    result["clips"].append(info)
    # ASR explicitly receives 16 kHz, preserve higher rate for final mix.
    tmp=out/"clip.wav";wav(tmp,chunk)
    segs,_=model.transcribe(str(tmp),language="fr",beam_size=3,word_timestamps=True,vad_filter=False,condition_on_previous_text=False)
    for s in segs:
        words=[]
        for w in s.words or []:
            if w.start is None or w.end is None:continue
            word=w.word.strip()
            phones=subprocess.check_output(["espeak-ng","-q","-v","fr","--ipa","--sep=_","--stdin"],input=word,text=True).strip().split("_")
            words.append({"start":round(c["start"]+min(c["duration"],max(0,w.start)),3),"end":round(c["start"]+min(c["duration"],max(0,w.end)),3),"text":w.word,"phones":phones,"confidence":round(w.probability,3)})
        seg={"start":round(c["start"]+min(c["duration"],max(0,s.start)),3),"end":round(c["start"]+min(c["duration"],max(0,s.end)),3),"text":s.text.strip(),"words":words,"track":track["name"],"type":track["type"]}
        if seg["end"]>seg["start"]:
            result["segments"].append(seg);print("SEGMENT "+json.dumps(seg,ensure_ascii=False),flush=True)
    print("CLIP "+json.dumps(info,ensure_ascii=False),flush=True)
tmp.unlink(missing_ok=True)
# Keep voiceover and dialogue independently; cavern reverb will be added locally.
for name,x in stems.items():
    wav(out/({"Marc":"marc","Brigette":"brigette","Voix off":"narration"}[name]+".wav"),x)
    audio+=x
wav(out/"dialogue.wav",audio/max(1,float(np.max(np.abs(audio)))))
result["rms_30fps"]={name:[round(float(np.sqrt(np.mean(x[i:i+sr//fps]**2))),4) for i in range(0,len(x),sr//fps)] for name,x in stems.items()}
(out/"analysis.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
print("REPORT "+json.dumps({k:v for k,v in result.items() if k not in ("segments","rms_30fps")},ensure_ascii=False))
