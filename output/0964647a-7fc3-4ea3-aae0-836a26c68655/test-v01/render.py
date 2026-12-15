"""Test V01: deterministic Python 2.5D animation, optional original audio and ASR.
Dependencies: Pillow, numpy, cairosvg, ffmpeg. Never modifies source files.
"""
import argparse, io, json, math, subprocess
from pathlib import Path
import cairosvg
import numpy as np
from PIL import Image, ImageDraw, ImageFont
W,H,FPS,DURATION=1920,1080,30,7.86
N=math.ceil(DURATION*FPS)
BASE=Path(__file__).resolve().parent
PID='0964647a-7fc3-4ea3-aae0-836a26c68655'
CLIP='6d38d7c3-4d81-481f-948a-38567cc05ff1.webm'

def svg(body,w,h):
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>'.encode()))).convert('RGBA')
def smooth(x):
    x=max(0,min(1,x));return x*x*(3-2*x)
def pulse(t,c,w):return math.exp(-((t-c)/w)**2)
def el(x,y,rx,ry,fill,extra=''):return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" {extra}/>'
def path(d,fill='none',stroke='none',width=1):return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'
def rect(x,y,w,h,fill,r=0):return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"/>'
BG='''<defs>
<linearGradient id="wall" x2="0" y2="1"><stop stop-color="#e8d9bb"/><stop offset="1" stop-color="#b5a789"/></linearGradient>
<linearGradient id="floor" x2="0" y2="1"><stop stop-color="#b58a6a"/><stop offset="1" stop-color="#765745"/></linearGradient>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#a9c6c6"/><stop offset="1" stop-color="#f2e6bc"/></linearGradient>
<radialGradient id="light"><stop stop-color="#fff5ce" stop-opacity=".8"/><stop offset="1" stop-color="#fff5ce" stop-opacity="0"/></radialGradient>
<radialGradient id="rug"><stop stop-color="#d7b484"/><stop offset="1" stop-color="#9f7657"/></radialGradient>
<linearGradient id="wood" x2="0" y2="1"><stop stop-color="#bd9874"/><stop offset="1" stop-color="#705340"/></linearGradient>
</defs>'''
def background():
    s=BG+rect(0,0,W,H,'url(#wall)')+el(790,300,850,680,'url(#light)')
    # Window inset, muted distant roofs, window frame.
    s+=rect(125,115,540,505,'#8e806b',38)+rect(139,106,526,497,'#f1e4c9',28)+rect(160,129,484,453,'url(#sky)',18)
    s+=path('M160 465 Q225 389 290 443 T420 430 T644 412 V582 H160Z','#a0b6a2')+path('M160 512 Q257 442 330 500 T480 474 T644 500 V582 H160Z','#829e90')
    for x,y,w in [(183,447,95),(296,473,89),(494,454,108)]:
        s+=rect(x,y,w,580-y,'#c7bd9e')+path(f'M{x-9} {y} l{w/2+9} -49 l{w/2+9} 49 Z','#a99886')
        s+=rect(x+14,y+20,17,27,'#f5d6a1',3)
    s+=rect(395,129,13,453,'#e5d5ba',3)+rect(160,349,484,13,'#e5d5ba',3)+rect(120,579,565,25,'url(#wood)',8)
    # Acoustic wall panels and framed abstract print.
    s+=rect(1250,144,460,410,'#9b8a73',16)+rect(1260,133,440,403,'#f1dfbf',10)+rect(1280,153,400,363,'#c3c0a1',8)
    s+=el(1490,335,116,132,'#d7c69f')+path('M1350 455 Q1430 214 1550 224 Q1520 354 1650 394 L1650 470Z','#8a9d8c')+path('M1365 435 Q1490 330 1595 457Z','#b2866b')
    s+=rect(0,721,W,16,'#a18c71')+rect(0,737,W,H-737,'url(#floor)')
    for x in range(-1700,3600,240):s+=path(f'M960 737 L{x} 1080','none','#8f6e58',2)
    for y in [790,870,978]:s+=path(f'M0 {y} H1920','none','#9a785c',2)
    s+=el(980,920,650,110,'#765c4d')+el(980,908,630,99,'url(#rug)')+el(980,907,582,80,'none','stroke="#e5c89c" stroke-width="3" opacity=".55"')
    # Shelf / pot to frame the actor, no obstruction.
    s+=rect(1515,688,260,32,'url(#wood)',10)+rect(1540,719,21,159,'#6e594b',5)+rect(1731,719,21,159,'#6e594b',5)
    s+=path('M1620 600 L1706 600 L1692 682 Q1663 699 1633 682 Z','#ad775e')+el(1663,600,43,9,'#80624f')
    for a,b,c in [(1602,506,1654),(1718,480,1667),(1645,450,1664),(1738,553,1670)]:s+=path(f'M1665 600 Q{c} 543 {a} {b}','none','#657a65',6)+path(f'M{a} {b} q-42 -19 -45 15 q36 28 45 -15','#8c9f79')
    return svg(s,W,H)
BG_IMG=background()
# Character sprite in native-size local coordinates. Tail segments move in sequence.
DEFS='''<defs><radialGradient id="skin" cx=".30" cy=".24" r=".82"><stop stop-color="#dce7a4"/><stop offset=".65" stop-color="#a9bc70"/><stop offset="1" stop-color="#71884f"/></radialGradient><radialGradient id="belly" cx=".38" cy=".15" r=".9"><stop stop-color="#e9e9b5"/><stop offset="1" stop-color="#a9b775"/></radialGradient><linearGradient id="coat" x2="1" y2="1"><stop stop-color="#758f89"/><stop offset="1" stop-color="#3f6461"/></linearGradient><linearGradient id="scarf" x2="1" y2="1"><stop stop-color="#d69778"/><stop offset="1" stop-color="#a25a4a"/></linearGradient><radialGradient id="shadow"><stop stop-color="#42392c" stop-opacity=".40"/><stop offset="1" stop-color="#42392c" stop-opacity="0"/></radialGradient><radialGradient id="cheek"><stop stop-color="#d9a178" stop-opacity=".7"/><stop offset="1" stop-color="#d9a178" stop-opacity="0"/></radialGradient></defs>'''
VIS={'NEUTRAL':(27,4),'CLOSED':(24,2),'OPEN':(25,27),'WIDE':(36,13),'ROUND':(15,22),'TEETH':(32,9),'HISS':(29,8),'TONGUE':(28,15),'BACK':(24,20)}
def actor(t,energy=0,vis='NEUTRAL',shape=None):
    # Slow breath, lean, and hand poses. One character; speaker is a hypothesis.
    nod=3*math.sin(2.4*t)+8*pulse(t,2.1,.38)-5*pulse(t,5.6,.6)
    lean=7*math.sin(1.7*t)+11*pulse(t,4.1,.7); gesture=smooth((t-.8)/.8)*(1-smooth((t-5.8)/.8)); g=gesture*(.55+.45*math.sin(t*2.7)**2)
    blink=max(pulse(t,1.05,.075),pulse(t,3.8,.07),pulse(t,6.6,.08)); lift=5*pulse(t,2.6,.6)+5*pulse(t,5.2,.7)+energy*3
    s=DEFS+el(315,615,255,42,'url(#shadow)')
    for i in range(5):
        x=91+i*52; y=590-i*7+4*math.sin(t*2.1-i*.62); r=38+i*5
        s+=el(x,y,r,36+i*4,'url(#skin)','stroke="#6e8455" stroke-width="2"')+path(f'M{x-14} {y-24} Q{x+3} {y-32} {x+17} {y-25}','none','#d8e2a1',3)
    # Upright abdomen, jacket silhouette, rounded belly.
    s+=el(350+lean*.2,554,103,71,'url(#skin)','stroke="#728353" stroke-width="2"')
    s+=path(f'M266 540 Q247 476 277 415 Q298 380 {365+lean} 385 Q430 398 437 473 Q449 533 408 567 Q337 590 266 540Z','url(#coat)','#486a62',3)
    s+=path('M336 432 Q370 421 391 449 Q409 497 380 560 Q352 569 331 554 Q351 491 336 432Z','url(#belly)')
    s+=path('M290 449 Q309 470 330 477 M290 485 Q305 501 323 505','none','#a9b6a1',3)
    for y in [470,504,538]:s+=el(320,y,4.2,4.2,'#d6c39a')
    # Far arm and near hand with round fingertips, no rigid elbows.
    hx=478+55*g;hy=518-110*g-14*energy
    s+=path(f'M415 440 Q455 466 {hx-14} {hy+10}','none','#456d65',36)+path(f'M415 436 Q455 462 {hx-14} {hy+5}','none','#78958a',28)
    s+=el(hx,hy,24,21,'url(#skin)','stroke="#718754" stroke-width="2"')
    for i in range(3):s+=el(hx+12+i*7,hy-8-i*6,7,10,'url(#skin)')
    hx2=277-28*g;hy2=525-20*math.sin(t*1.7)*gesture
    s+=path(f'M284 445 Q246 480 {hx2} {hy2}','none','#456d65',35)+path(f'M282 442 Q248 479 {hx2} {hy2}','none','#769187',27)+el(hx2,hy2,22,22,'url(#skin)')
    s+=path(f'M{hx2-8} {hy2+5} q9 10 18 2','none','#82975f',2)
    # Scarf below head; moves gently with the body.
    s+=path('M281 390 Q350 420 423 385 L428 425 Q354 453 279 423 Z','url(#scarf)','#a25d50',2)+path(f'M289 411 Q264 448 {231-10*g} 455 L245 430 Q266 418 273 405Z','url(#scarf)')
    # Face moves as a single rig, preserving eye and mouth alignment.
    s+=f'<g transform="translate({lean:.2f} {nod:.2f}) rotate({-2*math.sin(t*1.4):.2f} 350 330)">'
    s+=el(350,308,111,118,'url(#skin)','stroke="#728653" stroke-width="3"')+path('M262 278 Q272 225 321 210','none','#e5ebbc',6)
    s+=el(292,343,37,22,'url(#cheek)')+el(409,344,37,22,'url(#cheek)')
    for x,y in [(304,286),(397,284)]:
        ey=26*(1-.92*blink);s+=el(x,y,29,max(2,ey),'#fff9e7','stroke="#778757" stroke-width="2"')
        if blink<.85:
            px=x+6+5*math.sin(t*1.1);s+=el(px,y+1,12,max(2,16*(1-.85*blink)),'#516548')+el(px-2,y-5,4,4,'#fffdf2')
        else:s+=path(f'M{x-25} {y} Q{x} {y+5} {x+25} {y}','none','#506247',3)
        s+=path(f'M{x-24} {y-37-lift} Q{x} {y-52-lift} {x+23} {y-39-lift}','none','#64784d',7)
    s+=el(351,320,19,12,'url(#belly)')
    rx,ry=shape if shape is not None else VIS.get(vis,VIS['NEUTRAL']);ry=ry*(.28+.72*energy) if vis!='CLOSED' else 2
    if energy>.09 and vis=='NEUTRAL':ry=5+23*energy;rx=27-9*energy
    if ry<5:s+=path(f'M{350-rx} 365 Q350 {373+2*math.sin(t)} {350+rx} 365','none','#5d5145',4)
    else:
        s+=el(350,366,rx,ry,'#583f3b')+el(350,366+ry*.55,rx*.57,ry*.30,'#d38d82')
        if vis in ('WIDE','TEETH','HISS'):s+=rect(350-rx*.72,366-ry*.68,rx*1.44,max(3,ry*.4),'#fff4df',3)
    s+='</g>'
    return svg(s,640,660)

def mic(t):
    s=path('M70 364 Q88 353 95 306 L105 85','none','#514e45',11)+el(75,371,64,15,'#60594d')+el(75,369,57,9,'#827765')
    s+=f'<g transform="rotate(12 105 85)">'+rect(82,25,46,87,'#514f45',21)+rect(86,27,38,57,'#b9b6a0',18)
    for y in range(34,80,7):s+=path(f'M92 {y} H118','none','#77776c',2)
    s+=rect(95,85,21,25,'#6a665b',5)+ '</g>'
    return svg(s,170,400)
MIC=mic(0)
def read_audio(p):
    pcm=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-t',str(DURATION),'-ac','1','-ar','16000','-f','f32le','-'])
    a=np.frombuffer(pcm,dtype='<f4'); assert len(a)>0
    rms=np.array([np.sqrt(np.mean(a[max(0,i-240):min(len(a),i+640)]**2)) if i<len(a) else 0 for i in (np.arange(N)*16000/FPS).astype(int)])
    top=max(.01,float(np.percentile(rms,95)));e=np.clip((rms/top-.055)/.75,0,1);return np.convolve(e,[.2,.6,.2],mode='same')
def frame(t,energy=0,vis='NEUTRAL',sub='',shape=None):
    img=BG_IMG.copy();x=652+int(35*smooth(t/2)-25*smooth((t-5)/2));y=281
    img.alpha_composite(actor(t,energy,vis,shape),(x,y));img.alpha_composite(MIC,(1190,535))
    # Motivated continuous push-in, then slight release; no abrupt cut.
    z=1.16+.30*smooth((t-.4)/3.2)-.15*smooth((t-5.7)/2.1)
    cw,ch=W/z,H/z;cx=980+30*smooth(t/3);cy=625+15*smooth(t/3)
    left=max(0,min(W-cw,cx-cw/2));top=max(0,min(H-ch,cy-ch/2))
    img=img.crop((round(left),round(top),round(left+cw),round(top+ch))).resize((W,H),Image.Resampling.LANCZOS).convert('RGB')
    if sub:
        d=ImageDraw.Draw(img);font=ImageFont.truetype('DejaVuSans.ttf',44);b=d.textbbox((0,0),sub,font=font);tw=b[2]-b[0];d.rounded_rectangle((W/2-tw/2-24,H-102,W/2+tw/2+24,H-28),18,fill='#293a34');d.text((W/2,H-65),sub,font=font,fill='#fff5df',anchor='mm')
    return img

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--audio',type=Path);ap.add_argument('--analysis',type=Path);ap.add_argument('--preview',action='store_true');ap.add_argument('--out',type=Path,default=BASE);ap.add_argument('--samples-only',action='store_true');args=ap.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    if not args.audio and not args.preview:ap.error('Provide original --audio or explicitly select --preview')
    energy=read_audio(args.audio) if args.audio else np.zeros(N);data=json.loads(args.analysis.read_text()) if args.analysis else {};visemes=data.get('visemes',[]);segs=data.get('segments',[])
    if args.analysis and not args.audio:ap.error('Analysis requires the source audio')
    if args.analysis:
        import hashlib
        assert data['sha256']==hashlib.sha256(args.audio.read_bytes()).hexdigest(),'ASR source mismatch'
    # Time-weighted interpolation around phone boundaries. Closed consonants retain priority.
    def at(t):return next((x['viseme'] for x in visemes if x['start']<=t<x['end']),'NEUTRAL')
    groups=[];group=[]
    for word in data.get('words',[]):
        if group and (len(''.join(x['text'] for x in group+[word]).strip())>37 or word['start']-group[-1]['end']>.45):
            groups.append(group);group=[]
        group.append(word)
    if group:groups.append(group)
    words=data.get('words',[])
    if len(words)==16 and words[0]['text'].strip()=='Ceci':groups=[words[:5],words[5:11],words[11:]]
    def make(i):
        t=i/FPS;v=at(t+.025);values=[VIS.get(at(t+dt),VIS['NEUTRAL']) for dt in (-.02,.025,.065)];shape=tuple(sum(w*x[j] for w,x in zip((.20,.60,.20),values)) for j in (0,1));
        if v=='CLOSED':shape=VIS['CLOSED']
        sub=next((''.join(x['text'] for x in g).strip() for g in groups if g[0]['start']<=t<g[-1]['end']),'')
        return frame(t,float(energy[i]),v,sub,shape)
    sheet=Image.new('RGB',(960,540));
    for k,i in enumerate([0,47,94,141]):sheet.paste(make(i).resize((480,270)),((k%2)*480,(k//2)*270))
    sheet.save(args.out/'contact.png');make(94).save(args.out/'frame.png')
    if args.samples_only:return
    out=args.out/('Test.mp4' if args.audio else 'Test_previsualisation_muette.mp4');tmp=args.out/'video_only.mp4'
    p=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',str(tmp)],stdin=subprocess.PIPE)
    for i in range(N):p.stdin.write(make(i).tobytes())
    p.stdin.close();assert p.wait()==0
    if args.audio:subprocess.run(['ffmpeg','-y','-v','error','-i',str(tmp),'-i',str(args.audio),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-af','apad','-t',str(N/FPS),'-movflags','+faststart',str(out)],check=True);tmp.unlink()
    else:tmp.replace(out)
    subprocess.run(['ffmpeg','-v','error','-i',str(out),'-f','null','-'],check=True)
    print(out)
if __name__=='__main__':main()
