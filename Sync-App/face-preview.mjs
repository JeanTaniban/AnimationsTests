import {calibrateFrame,VISEME_STYLES,VISEMES} from "./face-calibration.mjs";
import {HEAD_RANGES,headMotion} from "./face-head.mjs";
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const keys=Object.keys(VISEME_STYLES.a);

// Canonical, synthetic pose demonstrations. No human samples or camera involved.
// Same continuous rig and painter as capture/playback; no special image assets.
const sym=(key,n)=>({[key+"Left"]:n,[key+"Right"]:n});
const refs={
 neutral:{},center:{},normal:{},
 a:{c:{jawOpen:.95},lip:[1,.62]},e:{c:{jawOpen:.28,...sym("mouthStretch",.55)},lip:[.40,.83]},
 i:{c:{jawOpen:.10,...sym("mouthStretch",.9)},lip:[.14,1]},
 o:{c:{jawOpen:.54,mouthFunnel:.95},lip:[.62,.26]},
 u:{c:{jawOpen:.14,mouthPucker:.85},lip:[.20,.20]},
 ou:{c:{jawOpen:.15,mouthPucker:1,mouthFunnel:.25},lip:[.28,0]},
 m:{c:{mouthClose:1,...sym("mouthPress",.8)},lip:[0,.54]},
 l:{c:{jawOpen:.38},lip:[.38,.55]},
 f:{c:{mouthRollLower:.8,...sym("mouthUpperUp",.55)},lip:[.13,.53]},
 s:{c:{...sym("mouthStretch",.65),jawOpen:.07},lip:[.10,.79]},
 ch:{c:{mouthFunnel:.61,mouthPucker:.42,jawOpen:.18},lip:[.20,.35]},
 happy:{...sym("mouthSmile",.78),...sym("cheekSquint",.52),...sym("eyeSquint",.20),jawOpen:.42},
 smileSmall:{...sym("mouthSmile",.24),...sym("cheekSquint",.06)},
 smileShy:{mouthSmileLeft:.45,mouthSmileRight:.29,...sym("eyeLookDown",.40),...sym("cheekSquint",.12),...sym("mouthPress",.12)},
 smileClosed:{...sym("mouthSmile",.55),...sym("cheekSquint",.25),...sym("mouthPress",.12)},
 smileHuge:{...sym("mouthSmile",1),...sym("cheekSquint",.88),...sym("eyeSquint",.48),...sym("mouthStretch",.28),...sym("mouthUpperUp",.35),jawOpen:.66},
 headPitchUp:{head:{pitch:-.85}},headPitchDown:{head:{pitch:.85}},
 headYawLeft:{head:{yaw:.85}},headYawRight:{head:{yaw:-.85}},
 headRollLeft:{head:{roll:.85}},headRollRight:{head:{roll:-.85}},
 headMoveLeft:{head:{x:.9}},headMoveRight:{head:{x:-.9}},
 headMoveUp:{head:{y:-.9}},headMoveDown:{head:{y:.9}},
 headNear:{head:{z:.9}},headFar:{head:{z:-.9}},
 sad:{...sym("mouthFrown",.92),browInnerUp:1,...sym("eyeSquint",.12),jawOpen:.04},
 angry:{...sym("browDown",1),...sym("eyeSquint",.65),...sym("mouthPress",.7),...sym("noseSneer",.38),jawOpen:.04},
 surprise:{...sym("eyeWide",1),browInnerUp:.85,...sym("browOuterUp",1),mouthFunnel:.92,jawOpen:1},
 disgust:{noseSneerLeft:1,noseSneerRight:.68,mouthUpperUpLeft:1,mouthUpperUpRight:.4,browDownLeft:.6,eyeSquintLeft:.48,mouthFrownRight:.5,jawOpen:.12},
 fear:{...sym("eyeWide",.95),browInnerUp:1,...sym("browOuterUp",.35),...sym("mouthStretch",.95),...sym("mouthFrown",.32),jawOpen:.37},
 up:{...sym("eyeLookUp",1)},down:{...sym("eyeLookDown",1)},
 left:{eyeLookOutLeft:1,eyeLookInRight:1},right:{eyeLookOutRight:1,eyeLookInLeft:1},
 closed:{...sym("eyeBlink",1)},wide:{...sym("eyeWide",1)},
 winkL:{eyeBlinkLeft:1,mouthSmileLeft:.2},winkR:{eyeBlinkRight:1,mouthSmileRight:.2},
 cheeks:{cheekPuff:1,...sym("mouthPress",.45),mouthPucker:.28},
 kiss:{mouthPucker:1,mouthFunnel:.35,mouthClose:.4},
 smirkL:{mouthSmileLeft:1,mouthDimpleLeft:.62},smirkR:{mouthSmileRight:1,mouthDimpleRight:.62},
 squint:{...sym("eyeSquint",1)},jawL:{jawLeft:1,jawOpen:.17},jawR:{jawRight:1,jawOpen:.17},
 brows:{browInnerUp:.92,...sym("browOuterUp",1)},nose:{...sym("noseSneer",1),...sym("mouthUpperUp",.52)},stretch:{...sym("mouthStretch",1),jawOpen:.18}
};
export function referencePose(id,strength=1){
 const entry=refs[id];if(!entry)throw Error("Pose de référence inconnue : "+id);
 const t=clamp(strength);if(entry.head)return {coeffs:{},headControls:Object.fromEntries(Object.entries(entry.head).map(([k,v])=>[k,v*t])),timeMs:0};
 const coeffs=Object.fromEntries(Object.entries(entry.c||entry).map(([k,v])=>[k,v*t]));
 if(entry.lip){
  const style=Object.fromEntries(keys.map(k=>[k,VISEME_STYLES[id][k]*t]));
  return {coeffs,timeMs:0,lips:{open:mix(0,entry.lip[0],t),width:mix(.52,entry.lip[1],t),round:style.round,style:{...style,confidence:1,weights:VISEMES.map(p=>p.id===id?t:0)}}};
 }
 return {coeffs,timeMs:0};
}

// Observable expression and articulation channels. They drive a cartoon rig,
// not a phoneme/mental-state classifier. MediaPipe left/right denote the subject.
export function faceRig(frame,profile){
 frame=calibrateFrame(frame,profile);let lips=frame?.lips;
 const c=frame?.coeffs||{},v=n=>clamp(Number(c[n])||0),avg=n=>(v(n+"Left")+v(n+"Right"))/2;
 // For old uncalibrated recordings use scaled lip geometry when valid; the
 // actor-specific calibration is still preferable for anatomical differences.
 if(!lips&&frame?.mouth){const [gap,width,curve]=frame.mouth;lips={open:clamp((gap-.007)/.28),width:clamp((width-.30)/.54),round:clamp(v("mouthPucker")*.86+v("mouthFunnel")*.74),curve};}
 const eyeL=frame?.eyes?.[0],eyeR=frame?.eyes?.[1],nose=frame?.nose;let roll=0,yaw=0;
 if(eyeL&&eyeR&&nose){roll=clamp(Math.atan2(eyeR[1]-eyeL[1],eyeR[0]-eyeL[0]),-.6,.6);const dx=eyeR[0]-eyeL[0];if(Math.abs(dx)>.01)yaw=clamp((nose[0]-(eyeL[0]+eyeR[0])/2)/dx,-.5,.5);}
 const head=headMotion(frame);
 // FACS-inspired fallback for old/no profiles: a blink/squint or pressed
 // lips during speech alone is not anger; lifted brows alone are not sadness.
 const smile=avg("mouthSmile"),frown=avg("mouthFrown"),press=avg("mouthPress"),stretch=avg("mouthStretch");
 const down=avg("browDown"),inner=v("browInnerUp"),outer=avg("browOuterUp"),wide=avg("eyeWide");
 const worried=clamp(inner-.72*outer-.55*wide);
 const fallbackSad=clamp(Math.max(.86*frown,.72*worried)+.24*Math.min(frown,worried))*(1-.65*smile);
 const furrow=clamp(down-.65*inner);
 const fallbackAnger=clamp(furrow*(.88+.20*avg("eyeSquint")+.12*press))*(1-.60*smile);
 const sadness=frame?.personalizedExpressions?.sadness??fallbackSad,anger=frame?.personalizedExpressions?.anger??fallbackAnger;
 const eyes=[[-1,"Right"],[1,"Left"]].map(([sign,side])=>{
  const blink=v("eyeBlink"+side),squint=v("eyeSquint"+side),wide=v("eyeWide"+side),smile=v("mouthSmile"+side),cheek=v("cheekSquint"+side),rawDown=v("browDown"+side),rawInner=v("browInnerUp"),outerUp=v("browOuterUp"+side);
  // Stylize the observed expression without changing blinks, gaze or lipsync.
  const down=clamp(Math.max(rawDown*(1-.75*sadness),anger*.92)),innerUp=clamp(Math.max(rawInner*(1-.78*anger),sadness*.92));
  const browTilt=6*sadness;
  return {side,sign,x:sign*29,blink,wide,squint,cheek,smile,down,innerUp,outerUp,
   aperture:clamp((20+11*wide)*(1-blink)-12*squint-5*cheek-4*smile-4*anger,0,31),
   gazeX:clamp(sign*(v("eyeLookOut"+side)-v("eyeLookIn"+side))*16,-17,17),
   gazeY:clamp((v("eyeLookDown"+side)-v("eyeLookUp"+side))*16,-16,16),
   inner:-43-19*innerUp+22*down,outer:-42-17*outerUp+2*down+4*frown+browTilt};
 });
 const jaw=lips?lips.open:v("jawOpen"),pucker=lips?lips.round:v("mouthPucker"),funnel=v("mouthFunnel"),close=v("mouthClose");
 const center=25+5*jaw,shift=15*(v("jawLeft")-v("jawRight"))+11*(v("mouthLeft")-v("mouthRight"));
 const width=lips?clamp(12+35*lips.width,9,47):clamp(28+13*smile+10*stretch-17*pucker-13*funnel-5*press,9,47);
 const opening=lips?1.3+43*lips.open:clamp(1.7+37*jaw+14*funnel+4*pucker-27*close-10*press,1.3,46);
 const fallbackRound=clamp(pucker*.9+funnel*.52),fallback={round:fallbackRound,protrude:clamp(pucker*.9+funnel*.22+v("jawForward")*.14),upperTeeth:clamp((.36+.45*smile+.48*stretch+.55*avg("mouthUpperUp"))*(1-fallbackRound)),lowerTeeth:clamp((.10+.56*stretch+.43*avg("mouthLowerDown"))*(1-fallbackRound)),tongue:clamp(jaw*1.35*(1-fallbackRound*.75)),tongueUp:0,bite:clamp(v("mouthRollLower")*(.5+avg("mouthUpperUp"))),seal:clamp(close+press*.7)};
 const confidence=lips?.style?.confidence??0,art=Object.fromEntries(keys.map(k=>[k,clamp(mix(fallback[k],lips?.style?.[k]??fallback[k],confidence))]));
 if(opening<2.6){art.upperTeeth=art.lowerTeeth=art.tongue=art.tongueUp=art.bite=0;art.seal=Math.max(art.seal,.65);}
 // Emotion coefficients add asymmetric corners without replacing the measured gap.
 const sides=["Right","Left"].map(side=>({side,corner:center-22*v("mouthSmile"+side)+18*Math.max(v("mouthFrown"+side),sadness*.80)+3*anger-6*v("mouthDimple"+side)-7*v("mouthUpperUp"+side),sneer:v("noseSneer"+side),upper:v("mouthUpperUp"+side),lower:v("mouthLowerDown"+side),press:v("mouthPress"+side),smile:v("mouthSmile"+side)}));
 const expression={joy:clamp(.78*smile+.22*avg("cheekSquint")),sadness,anger,surprise:clamp((.38*avg("eyeWide")+.28*avg("browOuterUp")+.34*jaw)*(1-.55*stretch)),disgust:clamp(.65*avg("noseSneer")+.27*avg("mouthUpperUp")+.08*frown),fear:clamp(.38*avg("eyeWide")+.26*v("browInnerUp")+.36*stretch)*(1-.6*art.round)};
 return {roll,yaw,head,eyes,jaw,smile,frown,pucker:art.round,funnel,press,stretch,close,center,shift,width,opening,sides,cheekPuff:v("cheekPuff"),art,expression,coeffs:c,visemeConfidence:confidence,visemes:lips?.style?.weights?.map(w=>w*confidence)||VISEMES.map(()=>0)};
}

export function drawFace(canvas,frame,profile,{closeUp=false}={}){
 const g=canvas.getContext("2d");if(!g)return;const w=canvas.width,h=canvas.height;g.clearRect(0,0,w,h);const r=faceRig(frame,profile),a=r.art;
 const hMotion=r.head,hx=44*hMotion.x,hy=22*hMotion.y,hScale=1+.20*hMotion.z,hRoll=HEAD_RANGES.roll*hMotion.roll;
 g.save();g.translate(w/2,h*.49);const scale=Math.min(w/320,h/200)*.81;g.scale(scale,scale);g.lineCap="round";g.lineJoin="round";
 const ellipse=(x,y,rx,ry,fill,stroke=null,line=2)=>{g.beginPath();g.ellipse(x,y,Math.max(.5,rx),Math.max(.5,ry),0,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke();}};
 const stroke=(color,line)=>{g.strokeStyle=color;g.lineWidth=line;g.stroke();};
 const ink="#29483b",shade="#4b794a";
 if(!closeUp){
  g.beginPath();g.moveTo(-44,32);g.bezierCurveTo(-68,49,-111,48,-126,67);g.bezierCurveTo(-131,86,-66,88,-18,68);g.bezierCurveTo(-4,61,1,44,-2,31);g.closePath();g.fillStyle="#609b58";g.fill();stroke(ink,3.5);
  g.beginPath();g.moveTo(-115,69);g.quadraticCurveTo(-78,77,-49,55);stroke("#7fba69",5);
  ellipse(-4,61,42,18,"#76b462",ink,3);
  // Flexible connection follows the rigid head while the rear body is anchored.
  const nx=hx-Math.sin(hRoll)*48*hScale,ny=hy+Math.cos(hRoll)*48*hScale;
  g.beginPath();g.moveTo(-28,50);g.quadraticCurveTo(nx-34,ny+20,nx-26,ny-10);g.quadraticCurveTo(nx,ny-35,nx+26,ny-10);g.quadraticCurveTo(nx+33,ny+24,25,70);g.quadraticCurveTo(-3,80,-28,50);g.closePath();g.fillStyle="#76b462";g.fill();stroke(ink,3);
 }
 g.translate(hx,hy);g.rotate(hRoll);g.scale(hScale*(1-.09*Math.abs(hMotion.yaw)),hScale*(1-.08*Math.abs(hMotion.pitch)));
 const head=g.createLinearGradient(-55,-60,54,76);head.addColorStop(0,"#a9de7b");head.addColorStop(.55,"#83c66a");head.addColorStop(1,"#66a85a");
 const hw=71+11*r.cheekPuff,jx=r.shift*.38;
 // The lower contour follows the jaw rather than just translating a mouth sticker.
 g.beginPath();g.moveTo(0,-75);g.bezierCurveTo(-hw*.82,-75,-hw,-33,-hw,8);g.bezierCurveTo(-hw,48,jx-42,77+4*r.jaw,jx,78+4*r.jaw);g.bezierCurveTo(jx+42,77+4*r.jaw,hw,48,hw,8);g.bezierCurveTo(hw,-33,hw*.82,-75,0,-75);g.closePath();g.fillStyle=head;g.fill();stroke(ink,3.5);
 ellipse(-22,-47,22,10,"#b9ec93");g.save();g.translate(hMotion.yaw*22,hMotion.pitch*19);g.scale(1-Math.abs(hMotion.yaw)*.18,1-Math.abs(hMotion.pitch)*.10);
 for(const e of r.eyes){
  const {sign,x,aperture,blink,smile,cheek}=e,y=-14+2*cheek;
  ellipse(x+sign*(17+3*r.cheekPuff),19-5*smile,12+12*r.cheekPuff,7+9*r.cheekPuff,smile>.35?"#a1cf75":"#80b965");
  if(r.cheekPuff>.20)ellipse(x+sign*22,16,6+4*r.cheekPuff,4+4*r.cheekPuff,"#a6d77f");
  if(aperture<2.8||blink>.94){g.beginPath();g.moveTo(x-23,y);g.quadraticCurveTo(x,y-(smile>.3?10:4),x+23,y);stroke(ink,4.5);}
  else{
   const ey=aperture,ex=24;
   g.save();g.beginPath();g.ellipse(x,y,ex,ey,0,0,Math.PI*2);g.clip();ellipse(x,y,ex,ey,"#fffbee");
   const gx=x+clamp(e.gazeX,-17,17),gy=y+clamp(e.gazeY,-ey*.78,ey*.78),iris=Math.min(11,Math.max(7,ey*.7))*(1-.22*e.wide);
   ellipse(gx,gy,iris,iris+1,"#597d3c",ink,1.4);ellipse(gx,gy,Math.max(3,iris*.60),Math.max(4,iris*.74),"#172b27");ellipse(gx-3,gy-4,2.4,2.4,"#fff");ellipse(gx+3,gy+4,1.2,1.2,"#dcebd8");g.restore();
   g.beginPath();g.ellipse(x,y,ex,ey,0,0,Math.PI*2);stroke(ink,2.5);
   g.beginPath();g.ellipse(x,y,ex,ey,0,Math.PI,2*Math.PI);stroke(ink,2.8+2*e.squint+1.6*e.down);
  }
  const outerX=x+sign*21,innerX=x-sign*21;
  g.beginPath();g.moveTo(outerX,e.outer);g.quadraticCurveTo(x,(e.outer+e.inner)/2-5-e.wide*4,innerX,e.inner);stroke(ink,5.5+1.5*e.down);
  if(e.down>.35||e.innerUp>.55){const xx=innerX+sign*3;g.beginPath();g.moveTo(xx,e.inner-11);g.lineTo(xx-sign*3,e.inner-5);stroke(shade,1.5+e.down);}
 }
 g.beginPath();g.moveTo(-5,5);g.quadraticCurveTo(-1,-1,5,4);g.quadraticCurveTo(8,9,1,11);stroke(shade,2.5);
 for(let k=0;k<2;k++){const sign=k?1:-1,side=r.sides[k];if(side.sneer>.08){g.beginPath();g.moveTo(sign*8,6);g.quadraticCurveTo(sign*15,2-6*side.sneer,sign*19,9);stroke(shade,1.8+1.8*side.sneer);if(side.sneer>.5){g.beginPath();g.moveTo(sign*7,1);g.quadraticCurveTo(sign*14,-4,sign*18,1);stroke(shade,1.6);}}}
 const x=r.shift,cy=r.center,mw=r.width,left=r.sides[0],right=r.sides[1],lx=x-mw,rx=x+mw,round=a.round,open=r.opening;
 const ly=mix(left.corner,cy+open*.18,round*.78),ry=mix(right.corner,cy+open*.18,round*.78);
 const top=cy-open*.29-3-7*(left.upper+right.upper)/2-3*(left.sneer+right.sneer)/2,bottom=cy+open*.71+2;
 const control=mix(.55,1.05,round);
 const mouth= (pad=0)=>{g.beginPath();g.moveTo(lx-pad,ly);g.bezierCurveTo(x-(mw+pad)*control,top-pad-5*left.upper,x+(mw+pad)*control,top-pad-5*right.upper,rx+pad,ry);g.bezierCurveTo(x+(mw+pad)*control,bottom+pad+5*right.lower,x-(mw+pad)*control,bottom+pad+5*left.lower,lx-pad,ly);g.closePath();};
 // Projected lip ring and lower lip are distinct from the opening. M/B/P is
 // completely sealed regardless of teeth/tongue suggestions.
 if(a.protrude>.12||a.bite>.25){mouth(2+5*a.protrude);g.fillStyle="#91bb68";g.fill();stroke(shade,2.3+2*a.protrude);}
 if(open<2.6){
  g.beginPath();g.moveTo(lx,ly);g.quadraticCurveTo(x,cy+(left.corner+right.corner-2*cy)*-.18,rx,ry);stroke(ink,2.5+2*a.seal);
  g.beginPath();g.moveTo(x-mw*.55,cy+5);g.quadraticCurveTo(x,cy+7+3*a.protrude,x+mw*.55,cy+5);stroke(shade,1.6+1.5*a.protrude);
 }else{
  mouth();g.fillStyle="#27352c";g.fill();stroke(ink,2.4);
  g.save();mouth();g.clip();
  const gap=Math.max(2,bottom-top);
  // Tongue: floor for A/open vowels, tip high behind upper teeth for L. These
  // are artistic approximations from the viseme references, never claimed observed.
  if(a.tongue>.06){const raised=a.tongueUp,ty=mix(bottom-2,top+gap*.40,raised),tr=Math.min(mw*.63,26)*(1-.36*raised);ellipse(x,ty,tr,Math.max(2,gap*(.14+.24*a.tongue)), "#d98d8a");if(raised>.25){g.beginPath();g.moveTo(x,ty-3);g.lineTo(x,ty+3);stroke("#b96570",1.3);}}
  const teeth=(upper,amount)=>{if(amount<.065)return;const half=mw*(.74+.25*amount),height=Math.max(1.4,Math.min(gap*(upper?.53:.38),2+7*amount));const yy=upper?top-1:bottom+1,edge=upper?yy+height:yy-height;
   g.beginPath();g.moveTo(x-half,yy);g.lineTo(x+half,yy);g.lineTo(x+half,edge);g.quadraticCurveTo(x,edge+(upper?2:-2),x-half,edge);g.closePath();g.fillStyle="#fff6de";g.fill();stroke("#c9d4b8",.8);
   if(amount>.66&&mw>21){g.beginPath();g.moveTo(x,yy);g.lineTo(x,edge);stroke("#d5d9c2",.9);}
  };
  teeth(false,a.lowerTeeth);teeth(true,a.upperTeeth);
  // F/V: draw the lower lip in front, with upper incisors touching it.
  if(a.bite>.10){const by=top+gap*(.75-.25*a.bite);g.beginPath();g.moveTo(lx,by);g.quadraticCurveTo(x,by-2-3*a.bite,rx,by);g.lineTo(rx,bottom+6);g.lineTo(lx,bottom+6);g.closePath();g.fillStyle="#9ec775";g.fill();g.beginPath();g.moveTo(x-mw*.7,by);g.quadraticCurveTo(x,by-2-3*a.bite,x+mw*.7,by);stroke(shade,1.8);}
  g.restore();mouth();stroke(ink,2.2);
 }
 if(a.protrude>.34){g.beginPath();g.moveTo(x-mw*.55,cy-7-open*.29);g.quadraticCurveTo(x,cy-12-open*.29,x+mw*.55,cy-7-open*.29);stroke("#b2dc8a",2);}
 for(const [sign,side] of [[-1,left],[1,right]])if(side.smile>.15){const xx=x+sign*(mw+3),yy=side.corner;g.beginPath();g.moveTo(xx-sign*2,yy-3);g.quadraticCurveTo(xx+sign*5,yy,xx+sign*3,yy+7);stroke(shade,2+side.smile);}
 g.restore();g.restore();
 canvas.dataset.valid=String(!!frame);canvas.dataset.time=frame?String(Math.round(frame.timeMs)):"";canvas.dataset.jaw=frame?String(r.jaw):"";canvas.dataset.headX=String(hMotion.x);canvas.dataset.headY=String(hMotion.y);canvas.dataset.headZ=String(hMotion.z);canvas.dataset.headPitch=String(hMotion.pitch);canvas.dataset.headYaw=String(hMotion.yaw);canvas.dataset.headRoll=String(hMotion.roll);canvas.dataset.smile=String(r.smile);canvas.dataset.sadness=String(r.expression.sadness);canvas.dataset.anger=String(r.expression.anger);canvas.dataset.calibration=frame&&profile?String(profile.v):"0";
 return r;
}
