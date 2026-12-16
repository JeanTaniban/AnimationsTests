"""Independent acoustic decoding for each dialogue track, on pinned Sync input."""
from pathlib import Path
import json, hashlib, subprocess, math
import numpy as np
import torch
from transformers import AutoProcessor,AutoModelForCTC
from faster_whisper import WhisperModel
from scipy.signal import butter,sosfilt
SR=16000
ROOT=Path("Sync-Data/projects/82d81ca2-05b9-4d84-926c-91f86ef959d4")
P=json.loads((ROOT/"project.json").read_text())
OUT=Path("solitaires_v03_audio");OUT.mkdir(exist_ok=True)
MODEL="bofenghuang/phonemizer-wav2vec2-ctc-french"
torch.set_num_threads(2);torch.set_num_interop_threads(1)
processor=AutoProcessor.from_pretrained(MODEL)
model=AutoModelForCTC.from_pretrained(MODEL,use_safetensors=True).eval()
asr=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=2,num_workers=1)
tok=processor.tokenizer;skip=set(tok.all_special_ids)|{model.config.pad_token_id,getattr(tok,"word_delimiter_token_id",None)}
vocab={i:t for t,i in tok.get_vocab().items()};hop=model.config.inputs_to_logits_ratio/SR
assert abs(hop-.02)<1e-8
tracks={t["name"]:t for t in P["tracks"]}
result={"schema":1,"model":MODEL,"method":"independent levelled clip CTC activations, not exact phone boundaries","frame_hop":hop,"source_commit":"e1e7689954147625babf8ad24a58c0ad6387c5df","tracks":{}}
for role in ("Marc","Brigette"):
    track=tracks[role];items=[];segments=[];detections=[]
    for c in sorted(P["clips"],key=lambda x:x["start"]):
        if c["trackId"]!=track["id"]:continue
        f=ROOT/c["audioPath"];raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(f),"-ac","1","-ar",str(SR),"-f","f32le","-"])
        y=np.frombuffer(raw,"<f4");a=round(c["offset"]*SR);n=round(c["duration"]*SR)
        x=y[a:a+n].copy();assert len(x)>=n-320
        x=np.pad(x,(0,max(0,n-len(x))))[:n]
        x=sosfilt(butter(2,75,fs=SR,btype="highpass",output="sos"),x).astype(np.float32)
        rms=np.sqrt(np.mean(x[:len(x)//640*640].reshape(-1,640)**2,axis=1));active=rms[rms>max(.0008,float(np.max(rms))*.065)]
        gain=float(np.clip(.115/max(float(np.median(active)) if len(active) else .0001,.0001),1,24));x=(.92*np.tanh(x*gain/.92)).astype(np.float32)
        info=dict(id=c["id"],start=c["start"],end=c["start"]+c["duration"],offset=c["offset"],source_sha256=hashlib.sha256(f.read_bytes()).hexdigest(),gain_db=20*math.log10(gain))
        items.append(info)
        sgs,_=asr.transcribe(x,language="fr",beam_size=3,word_timestamps=True,vad_filter=False,condition_on_previous_text=False)
        for s in sgs:
            words=[dict(start=round(c["start"]+max(0,min(c["duration"],w.start)),4),end=round(c["start"]+max(0,min(c["duration"],w.end)),4),text=w.word,confidence=w.probability) for w in s.words or [] if w.start is not None and w.end is not None]
            segments.append(dict(clip_id=c["id"],start=round(c["start"]+max(0,min(c["duration"],s.start)),4),end=round(c["start"]+max(0,min(c["duration"],s.end)),4),text=s.text.strip(),words=words,track=role))
        inputs=processor(x,sampling_rate=SR,return_tensors="pt")
        with torch.inference_mode():
            logits=model(**inputs).logits[0];probs,ids=torch.softmax(logits,dim=-1).max(dim=-1)
        ids=ids.tolist();scores=probs.tolist();i=0
        while i<len(ids):
            j=i+1
            while j<len(ids) and ids[j]==ids[i]:j+=1
            label=vocab[ids[i]]
            if ids[i] not in skip and label.strip() and label not in ("|","ˈ","ˌ"):
                a=c["start"]+i*hop;b=min(info["end"],c["start"]+j*hop)
                if b>a:
                    detections.append(dict(start=round(a,5),end=round(b,5),ipa=label,confidence=round(sum(scores[i:j])/(j-i),5),clip_id=c["id"]))
            i=j
        print("CLIP",role,info["id"],len(ids),flush=True)
    assert items and detections and segments,role
    for d in detections:
        assert any(c["id"]==d["clip_id"] and c["start"]-.00002<=d["start"]<d["end"]<=c["end"]+.00002 for c in items)
    result["tracks"][role]=dict(clips=items,segments=segments,phones=detections)
    print("TRACK "+json.dumps(dict(role=role,clips=items,segments=segments,phone_count=len(detections)),ensure_ascii=False),flush=True)
(OUT/"dialogue_acoustic.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
