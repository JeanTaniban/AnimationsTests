"""CPU speech analysis. Word timings are ASR estimates; phoneme timings are heuristic."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import time
import unicodedata
from pathlib import Path

GROUPS = {
    "CLOSED": "p b m",
    "TEETH": "f v",
    "WIDE": "i e ɛ j",
    "ROUND": "u y o ɔ ø œ w ɥ",
    "OPEN": "a ɑ æ ə",
    "TONGUE": "t d n l ɲ",
    "HISS": "s z ʃ ʒ",
    "BACK": "k ɡ g ʁ r x ŋ",
}
def viseme(phone):
    p = ''.join(c for c in unicodedata.normalize("NFD", phone)
                if not unicodedata.combining(c) and c not in "ˈˌːˑ")
    for group, members in GROUPS.items():
        if p in members.split():
            return group
    return "NEUTRAL"

def phonemes(text):
    engine = shutil.which("espeak-ng") or shutil.which("espeak")
    if not engine:
        raise RuntimeError("eSpeak NG missing")
    text = re.sub(r"[^\w’'\- ]", "", text.strip())
    if not text:
        return []
    raw = subprocess.check_output(
        [engine, "-q", "-v", "fr", "--ipa", "--sep=_", "--stdin"],
        input=text, text=True, timeout=5)
    return [p.strip("ˈˌ") for p in re.split(r"[_\s]+", raw.strip())
            if p.strip("ˈˌ")]

def expand_word(word, phones):
    a,b = word["start"],word["end"]
    if not phones or b<=a:
        return []
    weights = [1.6 if viseme(p) in ("OPEN","WIDE","ROUND") else
               .75 if viseme(p)=="CLOSED" else 1.0 for p in phones]
    result=[]; pos=a
    for i,(p,w) in enumerate(zip(phones,weights)):
        end=b if i==len(phones)-1 else pos+(b-a)*w/sum(weights)
        result.append(dict(start=round(pos,6),end=round(end,6),ipa=p,
                           viseme=viseme(p), timing="heuristic_within_word"))
        pos=end
    return result

def srt_time(t):
    ms=max(0,round(t*1000))
    h,ms=divmod(ms,3600000);m,ms=divmod(ms,60000);s,ms=divmod(ms,1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"

def save(out, data):
    out.mkdir(parents=True,exist_ok=True)
    (out/"analysis.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    (out/"transcription.txt").write_text("\n".join(s["text"] for s in data["segments"]),encoding="utf-8")
    (out/"subtitles.srt").write_text("\n".join(
        f'{i}\n{srt_time(s["start"])} --> {srt_time(s["end"])}\n{s["text"]}\n'
        for i,s in enumerate(data["segments"],1)),encoding="utf-8")

def selftest():
    assert viseme("m")=="CLOSED" and viseme("ɔ̃")=="ROUND"
    assert viseme("f")=="TEETH" and viseme("a")=="OPEN"
    assert srt_time(59.9998)=="00:01:00,000"
    p=phonemes("bonjour")
    assert len(p)>=3,p
    v=expand_word({"start":1.0,"end":2.0},p)
    assert v[0]["start"]==1.0 and v[-1]["end"]==2.0
    assert all(x["end"]>=x["start"] for x in v)
    assert all(x["end"]==y["start"] for x,y in zip(v,v[1:]))
    print("Unit checks passed:",p,flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--input",type=Path)
    parser.add_argument("--out",type=Path,default=Path("results"))
    parser.add_argument("--model",choices=["tiny","base","small"],default="small")
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    selftest()
    if args.self_test:
        return
    if not args.input or not args.input.is_file():
        parser.error("Provide --input")
    from faster_whisper import WhisperModel
    tic=time.monotonic()
    model=WhisperModel(args.model,device="cpu",compute_type="int8",cpu_threads=2,num_workers=1)
    load=time.monotonic()-tic
    segments,info=model.transcribe(str(args.input),language="fr",beam_size=3,
                                    word_timestamps=True,vad_filter=True)
    data=dict(schema=1,source=args.input.name,sha256=hashlib.sha256(args.input.read_bytes()).hexdigest(),
              duration=info.duration,language="fr",model=args.model,device="cpu",
              speaker_status="not_diarized",phoneme_timing="heuristic",segments=[],words=[],visemes=[])
    for seg in segments:
        words=[]
        for w in seg.words or []:
            if w.start is None or w.end is None or w.end<w.start:
                continue
            word=dict(start=round(w.start,6),end=round(w.end,6),text=w.word,
                      confidence=float(w.probability),speaker=None)
            word["phones"]=phonemes(w.word)
            words.append(word)
            data["words"].append(word)
            data["visemes"].extend(expand_word(word,word["phones"]))
        data["segments"].append(dict(start=seg.start,end=seg.end,text=seg.text.strip(),
                                    avg_logprob=seg.avg_logprob,words=words,speaker=None))
    data["performance"]={"model_load_seconds":round(load,2),"elapsed_seconds":round(time.monotonic()-tic,2)}
    save(args.out,data)
    assert data["words"],"No timed words recognized"
    assert all(0<=w["start"]<=w["end"]<=info.duration+.1 for w in data["words"])
    assert data["visemes"],"No visemes"
    print(json.dumps({k:data[k] for k in ("duration","source","performance","speaker_status","phoneme_timing")},ensure_ascii=False))
    print("Words:",len(data["words"]),"Visemes:",len(data["visemes"]))
    for s in data["segments"]:
        print(f'{s["start"]:.2f}-{s["end"]:.2f} {s["text"]}')
        print("TIMED_SEGMENT "+json.dumps({k:s[k] for k in ("start","end","text","words")}, ensure_ascii=False,separators=(",",":")))


if __name__=="__main__":
    main()
