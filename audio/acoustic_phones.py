"""Experimental acoustic phone timing, separate from the ASR word timeline.

CTC labels are model detections, not exact articulatory boundaries. Keep blank
frames and confidence information rather than redistributing phone durations.
"""
import argparse
import hashlib
import json
import subprocess
import time
import unicodedata
from pathlib import Path

from analyze import viseme

MODEL = "bofenghuang/phonemizer-wav2vec2-ctc-french"
SR = 16000

def extract_runs(ids, scores, tokens, skip_ids, offset, hop, limit):
    assert len(ids)==len(scores)
    runs=[]
    i=0
    while i<len(ids):
        j=i+1
        while j<len(ids) and ids[j]==ids[i]:
            j+=1
        if ids[i] not in skip_ids:
            token=tokens[int(ids[i])]
            a=max(0.0,offset+i*hop)
            b=min(limit,offset+j*hop)
            if b>a:
                runs.append(dict(start=round(a,6),end=round(b,6),ipa=token,
                                 confidence=round(sum(float(s) for s in scores[i:j])/(j-i),5)))
        i=j
    # Some tokenizers separate the nasalization/length diacritics from the base phone.
    merged=[]
    for r in runs:
        p=r["ipa"]
        if p and all(unicodedata.combining(c) or c in "ːˑ" for c in p):
            if merged and r["start"]-merged[-1]["end"]<.14:
                merged[-1]["ipa"]+=p
                merged[-1]["end"]=r["end"]
                merged[-1]["confidence"]=min(merged[-1]["confidence"],r["confidence"])
                continue
        if p.strip() and p not in ("|","ˈ","ˌ"):
            r["viseme"]=viseme(p)
            merged.append(r)
    return merged

def selftest():
    rows=extract_runs([0,1,1,0,2,2,3,0],[1,.8,.9,1,.6,.7,.8,1],
                     {0:"<pad>",1:"m",2:"a",3:"̃"},{0},1.0,.02,2.0)
    assert len(rows)==2,rows
    assert rows[0]["viseme"]=="CLOSED" and rows[0]["start"]==1.02 and rows[0]["end"]==1.06
    assert rows[1]["ipa"]=="ã" and rows[1]["end"]==1.14
    assert rows[1]["viseme"]=="OPEN"
    print("CTC run extraction tests passed")

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--input",type=Path)
    parser.add_argument("--asr",type=Path,default=Path("results/test01/asr.json"))
    parser.add_argument("--out",type=Path,default=Path("results/phoneme"))
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    selftest()
    if args.self_test:
        return
    if not args.input:
        parser.error("--input required")
    import numpy as np
    import torch
    from transformers import AutoModelForCTC, AutoProcessor
    torch.set_num_threads(2)
    torch.set_num_interop_threads(1)
    tic=time.monotonic()
    pcm=subprocess.check_output(["ffmpeg","-v","error","-i",str(args.input),"-ac","1","-ar",str(SR),"-f","f32le","-"])
    audio=np.frombuffer(pcm,dtype="<f4").copy()
    duration=len(audio)/SR
    source=json.loads(args.asr.read_text(encoding="utf-8"))
    assert source["source"]==args.input.name,"ASR source differs"
    assert abs(source["duration"]-duration)<.2,"ASR duration differs"
    processor=AutoProcessor.from_pretrained(MODEL)
    model=AutoModelForCTC.from_pretrained(MODEL,use_safetensors=True).eval()
    tokenizer=processor.tokenizer
    skip=set(tokenizer.all_special_ids)
    skip.add(model.config.pad_token_id)
    delimiter=getattr(tokenizer,"word_delimiter_token_id",None)
    if delimiter is not None:
        skip.add(delimiter)
    vocab={int(i):t for t,i in tokenizer.get_vocab().items()}
    assert model.config.inputs_to_logits_ratio>0
    hop=model.config.inputs_to_logits_ratio/SR
    # Use the known speech intervals, expanded slightly for acoustic context.
    # Split the overlap at the midpoint so each detected phone is counted once.
    regions=source["segments"]
    rows=[]
    for i,seg in enumerate(regions):
        start=max(0,seg["start"]-.18)
        end=min(duration,seg["end"]+.18)
        if i:
            start=max(start,(regions[i-1]["end"]+seg["start"])/2)
        if i+1<len(regions):
            end=min(end,(seg["end"]+regions[i+1]["start"])/2)
        a,b=round(start*SR),round(end*SR)
        if b-a<400:
            continue
        inputs=processor(audio[a:b],sampling_rate=SR,return_tensors="pt")
        with torch.inference_mode():
            logits=model(**inputs).logits[0]
            probs,ids=torch.softmax(logits,dim=-1).max(dim=-1)
        detected=extract_runs(ids.tolist(),probs.tolist(),vocab,skip,a/SR,hop,b/SR)
        for r in detected:
            r["segment"]=i
            r["proposed_speaker"]=seg.get("proposed_speaker")
        rows.extend(detected)
        print("PHONE_SEGMENT "+json.dumps(dict(segment=i,phones=detected),ensure_ascii=False,separators=(",",":")),flush=True)
    assert rows,"No acoustic labels detected"
    assert all(0<=r["start"]<r["end"]<=duration+.001 for r in rows)
    assert all(x["end"]<=y["start"]+.001 for x,y in zip(rows,rows[1:]))
    result=dict(schema=1,source=args.input.name,sha256=hashlib.sha256(args.input.read_bytes()).hexdigest(),
                duration=duration,model=MODEL,method="acoustic_ctc_greedy_frames_not_forced_alignment",
                frame_hop=hop,phones=rows,elapsed_seconds=round(time.monotonic()-tic,2),
                limitations=["CTC frame activations are not full phoneme intervals",
                             "Speech outside ASR windows is not analyzed",
                             "Speaker labels are dialogue hypotheses only"])
    args.out.mkdir(parents=True,exist_ok=True)
    (args.out/"phonemes.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    print("PHONE_REPORT "+json.dumps({k:v for k,v in result.items() if k!="phones"},ensure_ascii=False))
    print("Phone detections:",len(rows),"Viseme classes:",sorted(set(r["viseme"] for r in rows)))

if __name__=="__main__":
    main()
