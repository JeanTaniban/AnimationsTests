const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function drawFace(canvas,frame){
 const g=canvas.getContext("2d");if(!g)return;const w=canvas.width,h=canvas.height;g.clearRect(0,0,w,h);
 const c=frame?.coeffs||{},v=n=>c[n]||0,avg=n=>(v(n+"Left")+v(n+"Right"))/2;
 const eyeL=frame?.eyes?.[0],eyeR=frame?.eyes?.[1],nose=frame?.nose;
 let roll=0,yaw=0;if(eyeL&&eyeR&&nose){roll=clamp(Math.atan2(eyeR[1]-eyeL[1],eyeR[0]-eyeL[0]),-.6,.6);const dx=eyeR[0]-eyeL[0];if(Math.abs(dx)>.01)yaw=clamp((nose[0]-(eyeL[0]+eyeR[0])/2)/dx,-.5,.5);}
 const open=v("jawOpen"),smile=avg("mouthSmile"),frown=avg("mouthFrown"),pucker=v("mouthPucker");
 g.save();g.translate(w/2,h*.50);g.scale(w/320,w/320);g.rotate(roll);
 const ellipse=(x,y,rx,ry,fill,stroke=null,line=2)=>{g.beginPath();g.ellipse(x,y,Math.max(.7,rx),Math.max(.7,ry),0,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke();}};
 g.lineCap="round";g.lineJoin="round";
 // Soft simple worm silhouette, no human likeness. Offset the features with head turn.
 g.beginPath();g.moveTo(-44,32);g.bezierCurveTo(-69,50,-109,53,-116,69);g.bezierCurveTo(-110,87,-42,90,7,48);g.closePath();g.fillStyle="#557d4b";g.fill();g.strokeStyle="#34573e";g.lineWidth=3;g.stroke();
 ellipse(-5,58,35,18,"#78aa63","#34573e",2);
 ellipse(0,0,62,69,"#8ac972","#34573e",3);
 g.translate(yaw*28,0);
 for(const [x,side,sign] of [[-25,"Left",-1],[25,"Right",1]]){
  const blink=v("eyeBlink"+side),squint=v("eyeSquint"+side),wide=v("eyeWide"+side);
  const ey=clamp(20*(1-.98*blink-.35*squint+.2*wide),1.2,24);
  ellipse(x,-15,21,ey,"#f7f9ed","#45623d",1.3);
  if(ey>3){const gazeX=sign*(v("eyeLookOut"+side)-v("eyeLookIn"+side))*8,gazeY=(v("eyeLookDown"+side)-v("eyeLookUp"+side))*8;ellipse(x+clamp(gazeX+yaw*5,-9,9),-15+clamp(gazeY,-ey*.4,ey*.4),7,Math.min(9,ey*.75),"#233d33");}
  const up=v("browInnerUp")*.65+v("browOuterUp"+side)*.5,down=v("browDown"+side);
  g.beginPath();g.moveTo(x-17,-39-up*13+down*7);g.quadraticCurveTo(x,-46-up*12+down*10,x+17,-39-up*12+down*7);g.strokeStyle="#34573e";g.lineWidth=5;g.stroke();
 }
 const mw=clamp(26+17*smile-13*pucker,10,43),mh=clamp(2+31*open+6*v("mouthFunnel"),2,38),curve=18*(smile-frown),my=20;
 g.beginPath();g.moveTo(-mw,my-curve);g.quadraticCurveTo(0,my-3+mh*.1,mw,my-curve);g.quadraticCurveTo(0,my+mh+curve,-mw,my-curve);g.closePath();g.fillStyle="#2b483c";g.fill();g.strokeStyle="#34573e";g.lineWidth=2;g.stroke();
 if(open>.24){ellipse(0,my+mh*.65,Math.min(14,mw*.55),Math.max(1,mh*.16),"#d98984");}
 g.restore();
 canvas.dataset.valid=String(!!frame);canvas.dataset.time=frame?String(Math.round(frame.timeMs)):"";canvas.dataset.jaw=frame?String(open):"";
}
