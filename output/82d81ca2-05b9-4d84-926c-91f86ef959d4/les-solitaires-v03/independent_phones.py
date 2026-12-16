"""Independent per-character acoustic inference from pinned Sync clips."""
import argparse, json, hashlib, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfilt
sys.path.insert(0,str(Path("audio").resolve()))
from acoustic_phones import extract_runs, MODEL
p=argparse.ArgumentParser()
p.add_argument("role",choices=["Marc","Brigette"])
args=p.parse_args()
root=Path("Sync-Data/projects/82d81ca2-05b9-4d84-926c-91f86ef959d4")
project=json.loads((root/"project.json").read_text())
track=next(t for t in project["tracks"] if t["name"]==args.role and t["type"]=="dialogue")
clips=sorted([c for c in project["clips"] if c["trackId"]==track["id"] and "audioPath" in c],key=lambda x:x["start"])
from transformers import AutoModelForCTC,AutoProcessor
import torch
torch.set_num_threads(2);torch.set_num_interop_threads(1)
processor=AutoProcessor.from_pretrained(MODEL)
model=AutoModelForCTC.from_pretrained(MODEL,use_safetensors=True).eval()
tokenizer=processor.tokenizer
skip=set(tokenizer.all_special_ids);skip.add(model.config.pad_token_id)
if getattr(tokenizer,"word_delimiter_token_id",None) is not None:skip.add(tokenizer.word_delimiter_token_id)
vocab={i:t for t,i in tokenizer.get_vocab().items()}
sr=16000;hop=model.config.inputs_to_logits_ratio/sr
out={"role":args.role,"track_id":track["id"],"model":MODEL,"frame_hop":hop,"method":"independent CTC acoustic activations; not forced alignment","clips":[],"phones":[]}
for c in clips:
    f=root/c["audioPath"]
    x=np.frombuffer(subprocess.check_output(["ffmpeg","-v","error","-i",str(f),"-ac","1","-ar",str(sr),"-f","f32le","-"]),dtype="<f4").copy()
    a=round(c["offset"]*sr);n=round(c["duration"]*sr)
    x=x[a:a+n];assert len(x)>=n-320
    x=np.pad(x,(0,max(0,n-len(x))))
    x=sosfilt(butter(2,75,fs=sr,btype="highpass",output="sos"),x)
    ref=max(.0001,float(np.quantile(np.abs(x),.90)));gain=min(35,.23/ref)
    x=np.tanh(x*gain).astype(np.float32)
    inputs=processor(x,sampling_rate=sr,return_tensors="pt")
    with torch.inference_mode():scores,ids=torch.softmax(model(**inputs).logits[0],dim=-1).max(dim=-1)
    rows=extract_runs(ids.tolist(),scores.tolist(),vocab,skip,c["start"],hop,c["start"]+c["duration"])
    rows=[r for r in rows if r["confidence"]>=.35]
    for r in rows:r["clip_id"]=c["id"]
    out["phones"].extend(rows)
    out["clips"].append({"id":c["id"],"start":c["start"],"duration":c["duration"],"offset":c["offset"],"sha256":hashlib.sha256(f.read_bytes()).hexdigest(),"gain_db":round(20*np.log10(gain),2)})
assert out["phones"]
assert all(any(p["clip_id"]==c["id"] and c["start"]<=p["start"]+.00001 and p["end"]<=c["start"]+c["duration"]+.00001 for c in clips) for p in out["phones"])
dest=Path("solitaires_v03_audio");dest.mkdir(exist_ok=True)
(dest/(args.role+".json")).write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(args.role,len(out["phones"]),"phonetic activations",flush=True)
