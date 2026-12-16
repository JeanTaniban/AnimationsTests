"""Independent acoustic CTC analysis of Marc and Brigette. Never feed mix or narration."""
import argparse, json, hashlib, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfilt
sys.path.insert(0,str(Path.cwd()/"audio"))
from acoustic_phones import extract_runs, MODEL
import torch
from transformers import AutoModelForCTC,AutoProcessor
P=Path("Sync-Data/projects/82d81ca2-05b9-4d84-926c-91f86ef959d4")
def main():
 ap=argparse.ArgumentParser();ap.add_argument("role",choices=["Marc","Brigette"]);args=ap.parse_args()
 p=json.loads((P/"project.json").read_text());tr=next(t for t in p["tracks"] if t["name"]==args.role and t["type"]=="dialogue")
 clips=sorted([c for c in p["clips"] if c["trackId"]==tr["id"] and "audioPath" in c],key=lambda c:c["start"])
 assert clips
 torch.set_num_threads(2);torch.set_num_interop_threads(1)
 processor=AutoProcessor.from_pretrained(MODEL);model=AutoModelForCTC.from_pretrained(MODEL,use_safetensors=True).eval()
 tok=processor.tokenizer;skip=set(tok.all_special_ids);skip.add(model.config.pad_token_id)
 if getattr(tok,"word_delimiter_token_id",None)!=None:skip.add(tok.word_delimiter_token_id)
 vocab={int(i):t for t,i in tok.get_vocab().items()};sr=16000;hop=model.config.inputs_to_logits_ratio/sr
 rows=[];sources=[]
 for c in clips:
  f=P/c["audioPath"];audio=np.frombuffer(subprocess.check_output(["ffmpeg","-v","error","-i",str(f),"-ac","1","-ar",str(sr),"-f","f32le","-"]),dtype="<f4")
  a=round(c["offset"]*sr);n=round(c["duration"]*sr);x=audio[a:a+n].copy()
  assert len(x)>=n-320
  x=np.pad(x,(0,max(0,n-len(x))))[:n]
  x=sosfilt(butter(2,75,fs=sr,btype="highpass",output="sos"),x).astype(np.float32)
  active=np.abs(x)>max(.0003,np.max(np.abs(x))*.04)
  rms=np.sqrt(np.mean(x[active]**2)) if np.any(active) else 0
  gain=min(25,.14/max(rms,.0001));x=np.tanh(x*gain).astype(np.float32)
  with torch.inference_mode():
   logits=model(**processor(x,sampling_rate=sr,return_tensors="pt")).logits[0];probs,ids=torch.softmax(logits,dim=-1).max(dim=-1)
  data=extract_runs(ids.tolist(),probs.tolist(),vocab,skip,c["start"],hop,c["start"]+c["duration"])
  for row in data:row.update(track=args.role,clip_id=c["id"])
  rows+=data;sources.append(dict(id=c["id"],start=c["start"],end=c["start"]+c["duration"],sha256=hashlib.sha256(f.read_bytes()).hexdigest(),gain=float(gain)))
  print("CTC_CLIP "+json.dumps(dict(role=args.role,clip=c["id"],phones=data),ensure_ascii=False,separators=(",",":")),flush=True)
 assert rows and all(r["track"]==args.role and 0<=r["start"]<r["end"] for r in rows)
 result=dict(role=args.role,source_commit="e1e7689954147625babf8ad24a58c0ad6387c5df",model=MODEL,hop=hop,method="independent normalized clip CTC activations, not full phone boundaries",sources=sources,phones=rows)
 out=Path("ctc_v03");out.mkdir(exist_ok=True)
 (out/(args.role.lower()+".json")).write_text(json.dumps(result,ensure_ascii=False,indent=2))
 print("CTC_REPORT "+json.dumps({k:v for k,v in result.items() if k!="phones"},ensure_ascii=False),flush=True)
 print(args.role,len(rows),"activations",flush=True)
if __name__=="__main__":main()
