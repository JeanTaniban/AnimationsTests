import {calibrateFrame} from "./face-calibration.mjs";
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Continuous, asymmetric cartoon rig. MediaPipe left/right refer to the subject,
// not the viewer. Coefficients are never classified as an emotion or modified in storage.
export function faceRig(frame,profile){
 frame=calibrateFrame(frame,profile);const lips=frame?.lips;
 const c=frame?.coeffs||{},v=n=>clamp(Number(c[n])||0,0,1),avg=n=>(v(n+"Left")+v(n+"Right"))/2;
 const eyeL=frame?.eyes?.[0],eyeR=frame?.eyes?.[1],nose=frame?.nose;let roll=0,yaw=0;
 if(eyeL&&eyeR&&nose){roll=clamp(Math.atan2(eyeR[1]-eyeL[1],eyeR[0]-eyeL[0]),-.6,.6);const dx=eyeR[0]-eyeL[0];if(Math.abs(dx)>.01)yaw=clamp((nose[0]-(eyeL[0]+eyeR[0])/2)/dx,-.5,.5);}
 const eyes=[[-1,"Right"],[1,"Left"]].map(([sign,side])=>{
  const blink=v("eyeBlink"+side),squint=v("eyeSquint"+side),wide=v("eyeWide"+side),smile=v("mouthSmile"+side),cheek=v("cheekSquint"+side),down=v("browDown"+side),innerUp=v("browInnerUp"),outerUp=v("browOuterUp"+side);
  return {sign,x:sign*29,blink,wide,squint,cheek,smile,down,
   aperture:clamp((20+10*wide)*(1-blink)-7*squint-4*cheek-3*smile,0,29),
   gazeX:clamp(sign*(v("eyeLookOut"+side)-v("eyeLookIn"+side))*12+yaw*5,-13,13),
   gazeY:clamp((v("eyeLookDown"+side)-v("eyeLookUp"+side))*13,-12,12),
   inner:-43-18*innerUp+20*down,outer:-42-16*outerUp+3*down+4*avg("mouthFrown")};
 });
 const jaw=lips?lips.open:v("jawOpen"),smile=avg("mouthSmile"),frown=avg("mouthFrown"),pucker=lips?lips.round:v("mouthPucker"),funnel=v("mouthFunnel"),press=avg("mouthPress"),stretch=avg("mouthStretch"),close=v("mouthClose");
 const center=25+5*jaw,shift=11*(v("jawLeft")-v("jawRight"))+10*(v("mouthLeft")-v("mouthRight"));
 const width=lips?clamp(13+33*lips.width,9,47):clamp(28+13*smile+10*stretch-17*pucker-13*funnel-5*press,9,47);
 const opening=lips?1.3+43*lips.open:clamp(1.7+37*jaw+14*funnel+4*pucker-27*close-10*press,1.3,46);
 const sides=["Right","Left"].map(side=>({corner:center-22*v("mouthSmile"+side)+18*v("mouthFrown"+side)-6*v("mouthDimple"+side)-6*v("mouthUpperUp"+side),sneer:v("noseSneer"+side),upper:v("mouthUpperUp"+side),lower:v("mouthLowerDown"+side),press:v("mouthPress"+side),smile:v("mouthSmile"+side)}));
 return {roll,yaw,eyes,jaw,smile,frown,pucker,funnel,press,stretch,close,center,shift,width,opening,sides,cheekPuff:v("cheekPuff"),tongue:v("tongueOut")};
}
export function drawFace(canvas,frame,profile){
 const g=canvas.getContext("2d");if(!g)return;const w=canvas.width,h=canvas.height;g.clearRect(0,0,w,h);const r=faceRig(frame,profile);
 g.save();g.translate(w/2,h*.49);g.scale(w/320,w/320);g.rotate(r.roll);g.lineCap="round";g.lineJoin="round";
 const ellipse=(x,y,rx,ry,fill,stroke=null,line=2)=>{g.beginPath();g.ellipse(x,y,Math.max(.5,rx),Math.max(.5,ry),0,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke();}};
 const stroke=(color,line)=>{g.strokeStyle=color;g.lineWidth=line;g.stroke();};
 const ink="#29483b",shade="#4b794a";
 // A softly shaded, legless worm silhouette. The rig drives only the features.
 g.beginPath();g.moveTo(-44,32);g.bezierCurveTo(-68,49,-111,48,-126,67);g.bezierCurveTo(-131,86,-66,88,-18,68);g.bezierCurveTo(-4,61,1,44,-2,31);g.closePath();g.fillStyle="#609b58";g.fill();stroke(ink,3.5);
 g.beginPath();g.moveTo(-115,69);g.quadraticCurveTo(-78,77,-49,55);stroke("#7fba69",5);
 ellipse(-4,61,42,18,"#76b462",ink,3);
 const head=g.createLinearGradient(-55,-60,54,76);head.addColorStop(0,"#a9de7b");head.addColorStop(.55,"#83c66a");head.addColorStop(1,"#66a85a");
 ellipse(0,1,71+4*r.cheekPuff,76+3*r.jaw,head,ink,3.5);
 ellipse(-22,-47,22,10,"#b9ec93");g.save();g.translate(r.yaw*28,0);g.scale(1-Math.abs(r.yaw)*.19,1);
 for(const e of r.eyes){
  const {sign,x,aperture,blink,smile,cheek}=e,y=-14+2*cheek;
  // Cheeks visibly rise/puff; squints and happy lids change the whites, not just the pupils.
  ellipse(x+sign*17,20-5*smile,12+6*r.cheekPuff,7+4*r.cheekPuff,smile>.35?"#a1cf75":"#80b965");
  if(aperture<2.8||blink>.94){g.beginPath();g.moveTo(x-23,y);g.quadraticCurveTo(x,y-(smile>.3?10:4),x+23,y);stroke(ink,4.5);}
  else{
   const ey=aperture,ex=24;
   g.save();g.beginPath();g.ellipse(x,y,ex,ey,0,0,Math.PI*2);g.clip();ellipse(x,y,ex,ey,"#fffbee");
   const gx=x+clamp(e.gazeX,-13,13),gy=y+clamp(e.gazeY,-ey*.65,ey*.65),iris=Math.min(11,Math.max(7,ey*.7));
   ellipse(gx,gy,iris,iris+1,"#597d3c",ink,1.4);ellipse(gx,gy,Math.max(4,iris*.65),Math.max(5,iris*.78),"#172b27");ellipse(gx-3,gy-4,2.7,2.7,"#fff");ellipse(gx+3,gy+4,1.2,1.2,"#dcebd8");g.restore();
   g.beginPath();g.ellipse(x,y,ex,ey,0,0,Math.PI*2);stroke(ink,2.5);
   // Upper lid is deliberate and grows thicker for a squint or a downturned brow.
   g.beginPath();g.ellipse(x,y,ex,ey,0,Math.PI,2*Math.PI);stroke(ink,2.8+2*e.squint+1.6*e.down);
  }
  // Independently controlled inner and outer brow ends: angry inner ends down; sad inner ends up.
  const outerX=x+sign*21,innerX=x-sign*21;
  g.beginPath();g.moveTo(outerX,e.outer);g.quadraticCurveTo(x,(e.outer+e.inner)/2-5-e.wide*4,innerX,e.inner);stroke(ink,5.5+1.5*e.down);
 }
 // Small nose and sneer creases, shaded asymmetrically by the corresponding coefficient.
 g.beginPath();g.moveTo(-5,5);g.quadraticCurveTo(-1,-1,5,4);g.quadraticCurveTo(8,9,1,11);stroke(shade,2.5);
 for(let k=0;k<2;k++){const sign=k?1:-1,side=r.sides[k];if(side.sneer>.08){g.beginPath();g.moveTo(sign*8,6);g.quadraticCurveTo(sign*15,2-6*side.sneer,sign*19,9);stroke(shade,1.8+1.5*side.sneer);}}
 const x=r.shift,cy=r.center,mw=r.width,left=r.sides[0],right=r.sides[1],lx=x-mw,rx=x+mw,ly=left.corner,ry=right.corner;
 const top=cy-3-7*(left.upper+right.upper)/2-4*(left.sneer+right.sneer)/2,bottom=cy+r.opening;
 // Curve shape distinguishes smile, frown, round surprise/pucker, lip press and asymmetric sneer.
 const mouth=()=>{g.beginPath();g.moveTo(lx,ly);g.bezierCurveTo(x-mw*.55,top-5*left.upper,x+mw*.55,top-5*right.upper,rx,ry);g.bezierCurveTo(x+mw*.55,bottom+5*right.lower,x-mw*.55,bottom+5*left.lower,lx,ly);g.closePath();};
 mouth();g.fillStyle="#24352d";g.fill();stroke(ink,r.press>.4?3.5:2.4);
 if(r.opening>7){
  g.save();mouth();g.clip();
  // Teeth and tongue stay inside the true opening. Rounded mouth keeps a dark cavity.
  if(r.pucker+r.funnel<.65){g.beginPath();g.moveTo(lx-3,top-5);g.lineTo(rx+3,top-5);g.lineTo(rx+3,top+7);g.quadraticCurveTo(x,top+13,lx-3,top+7);g.closePath();g.fillStyle="#fff7de";g.fill();}
  if(r.opening>13)ellipse(x,bottom-5,Math.min(mw*.63,22),Math.min(11,r.opening*.23),"#dc908b");g.restore();
 }
 if(r.pucker>.25||r.funnel>.35){mouth();stroke("#557f48",3.5);}
 for(const [sign,side] of [[-1,left],[1,right]])if(side.smile>.15){const xx=x+sign*(mw+3),yy=side.corner;g.beginPath();g.moveTo(xx-sign*2,yy-3);g.quadraticCurveTo(xx+sign*5,yy,xx+sign*3,yy+7);stroke(shade,2+side.smile);}
 g.restore();g.restore();
 canvas.dataset.valid=String(!!frame);canvas.dataset.time=frame?String(Math.round(frame.timeMs)):"";canvas.dataset.jaw=frame?String(r.jaw):"";
}
