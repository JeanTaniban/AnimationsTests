from pathlib import Path
import json, subprocess, hashlib, wave
import numpy as np
from faster_whisper import WhisperModel

root=Path("Sync-Data/projects/63b5c7e9-0703-4fd1-bff7-2c47980d4d24")
p=json.loads((root/"project.json").read_text())
out=Path("solitaire_audio");out.mkdir(exist_ok=True)
sr=16000
tracks={t["id"]:t for t in p["tracks"]}
clips=[c for c in p["clips"] if "audioPath" in c and tracks[c["trackId"]]["type"] in ("dialogue","voiceover") and not tracks[c["trackId"]]["muted"]]
duration=max(c["start"]+c["duration"] for c in clips)
audio=np.zeros(round(duration*sr),dtype=np.float32)
model=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=2,num_workers=1)
result={"duration":duration,"sample_rate":sr,"clips":[],"segments":[]}
for c in sorted(clips,key=lambda c:c["start"]):
    f=root/c["audioPath"]
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(f),"-ac","1","-ar",str(sr),"-f","f32le","-"])
    data=np.frombuffer(raw,dtype="<f4")
    a=round(c["offset"]*sr);n=round(c["duration"]*sr);b=round(c["start"]*sr)
    chunk=data[a:a+n]
    assert len(chunk)>=n-320,(f,len(chunk),n)
    chunk=np.pad(chunk,(0,max(0,n-len(chunk))))[:n]
    audio[b:b+n]+=chunk*tracks[c["trackId"]]["volume"]
    info={"start":c["start"],"offset":c["offset"],"duration":c["duration"],"audioPath":c["audioPath"],"sha256":hashlib.sha256(f.read_bytes()).hexdigest()}
    result["clips"].append(info)
    segs,_=model.transcribe(chunk,language="fr",beam_size=3,word_timestamps=True,vad_filter=False)
    for s in segs:
        words=[]
        for w in s.words or []:
            if w.start is None or w.end is None:continue
            word=w.word.strip()
            phones=subprocess.check_output(["espeak-ng","-q","-v","fr","--ipa","--sep=_","--stdin"],input=word,text=True).strip().split("_")
            words.append({"start":round(c["start"]+w.start,3),"end":round(c["start"]+w.end,3),"text":w.word,"phones":phones,"confidence":round(w.probability,3)})
        result["segments"].append({"start":round(c["start"]+s.start,3),"end":round(c["start"]+s.end,3),"text":s.text.strip(),"words":words})
    print("CLIP "+json.dumps(info,ensure_ascii=False),flush=True)
audio=np.clip(audio,-1,1)
with wave.open(str(out/"dialogue.wav"),"wb") as w:
    w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((audio*32767).astype("<i2").tobytes())
result["rms_30fps"]=[round(float(np.sqrt(np.mean(audio[i:i+max(1,sr//30)]**2))),4) for i in range(0,len(audio),sr//30)]
(out/"analysis.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
for s in result["segments"]:print("SEGMENT "+json.dumps(s,ensure_ascii=False),flush=True)
print("REPORT "+json.dumps({k:v for k,v in result.items() if k not in ("segments","rms_30fps")},ensure_ascii=False))
