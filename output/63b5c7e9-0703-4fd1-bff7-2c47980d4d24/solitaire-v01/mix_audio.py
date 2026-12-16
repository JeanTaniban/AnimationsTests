"""Mix immutable Sync clips at exact sample positions; produce ASR/CTC on this mix."""
import argparse, json, hashlib, subprocess, sys, wave
from pathlib import Path
import numpy as np
from faster_whisper.audio import decode_audio
SR=16000
def mix(project, output):
    p=json.loads(project.read_text(encoding="utf-8"))
    assert p["name"]=="Solitaire"
    tracks={x["id"]:x for x in p["tracks"]}
    clips=[c for c in p["clips"] if "audioPath" in c and tracks[c["trackId"]]["type"]=="dialogue" and not tracks[c["trackId"]]["muted"]]
    assert len(clips)==2
    n=round(max(c["start"]+c["duration"] for c in clips)*SR)
    sound=np.zeros(n,dtype=np.float32)
    for c in clips:
        path=project.parent/c["audioPath"]
        x=decode_audio(str(path),sampling_rate=SR)
        a=round(c["offset"]*SR); k=round(c["start"]*SR); end=round((c["start"]+c["duration"])*SR)
        length=end-k
        assert len(x)>=a+length-320,(path,len(x),a,length)
        chunk=x[a:a+length]
        sound[k:k+len(chunk)]+=chunk*tracks[c["trackId"]]["volume"]
        print("SOURCE",path.name,hashlib.sha256(path.read_bytes()).hexdigest(),k,a,length,flush=True)
    output.parent.mkdir(parents=True,exist_ok=True)
    with wave.open(str(output),"wb") as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR)
        w.writeframes((np.clip(sound,-1,1)*32767).astype("<i2").tobytes())
    assert len(sound)==n
    print("MIX",n,n/SR,hashlib.sha256(output.read_bytes()).hexdigest(),flush=True)
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("project",type=Path);parser.add_argument("output",type=Path)
    a=parser.parse_args();mix(a.project,a.output)
