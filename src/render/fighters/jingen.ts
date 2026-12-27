import { stridePhase } from '../stride';
import { WAKEUP_FRAMES } from '../../core/constants';
import { EXECUTION_TIME } from '../../core/jingen';
import type { FighterEntity, MoveDef } from '../../core/types';

type Ctx = CanvasRenderingContext2D;
const ink='#0c1429', trim='#c4e4ff', gold='#ddb776';
const paths=new Map<string,Path2D>();
function paint(c:Ctx,d:string,fill:string,edge=ink,width=1.7){
  let p=paths.get(d);
  if(!p){p=new Path2D(d);paths.set(d,p);}
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}
}
function limb(c:Ctx,x:number,y:number,u:number,v:number,color:string,w:number){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  c.lineWidth=w+3;c.strokeStyle=ink;c.stroke();
  c.lineWidth=w;c.strokeStyle=color;c.stroke();
}
function blade(c:Ctx){
  limb(c,-42,0,68,0,'#644535',4);
  for(const x of [-40,46,56,61]){
    c.fillStyle=gold;c.fillRect(x,-3,3,6);
  }
  paint(c,'M58 -5 L72 -13 Q67 0 81 4 Q75 40 26 54 Q63 31 58 6Z','#647c99');
  paint(c,'M77 6 Q68 38 26 54 Q63 31 58 6 Q69 17 77 6','#deefff','#f4ffff',1);
  paint(c,'M61 0 L67 -4 L73 2 L67 8Z','#296aa5',gold,1.5);
  paint(c,'M-35 2 Q-39 15 -54 19 L-49 13 L-56 14 Q-43 9 -35 2','#70cbe5');
}
function head(c:Ctx){
  paint(c,'M-16 -1 Q-12 -25 10 -17 Q22 -15 19 3 L21 7 L18 9 Q17 18 11 19 Q-7 18 -12 9Z','#f1c299');
  paint(c,'M-6 8 Q-16 -3 -17 5 Q-16 11 -8 12','#d89773');
  paint(c,'M-9 7 Q-4 4 0 -8 Q6 -3 8 -1 L7 -11 Q14 -3 20 -5 L24 -1 Q22 -10 18 -14 L23 -13 Q19 -21 9 -21 Q11 -26 4 -28 Q7 -23 -3 -22 Q-12 -21 -17 -27 L-14 -19 Q-21 -18 -25 -11 L-19 -12 Q-20 -5 -27 -4 L-20 -1 L-23 6 L-17 4 L-18 13 L-10 9Z','#151c2b');
  paint(c,'M-20 -9 Q-13 -18 4 -18 Q-9 -15 -13 -8 L-9 -9 L-17 -3 M6 -18 Q15 -18 18 -10 Q12 -15 6 -15','#45516a','');
  paint(c,'M3 3 Q10 1 14 4 Q9 10 4 7Z','#fff8e2',ink,1);
  c.fillStyle='#563420';c.beginPath();c.arc(10,5,2.8,0,7);c.fill();
  c.fillStyle='white';c.fillRect(10,3.5,1.6,1.6);
  paint(c,'M2 -1 L14 1 M16 1 L19 0 M11 13 L15 13','',ink,1.4);
}
function actor(c:Ctx,f:FighterEntity,m:MoveDef|undefined,t:number,clock:number,echo:boolean,interp=1){
  const stride=f.state==='MOVE'?Math.sin(stridePhase(f,interp)*Math.PI*2):0;
  const smooth=(n:number)=>{const u=Math.min(1,Math.max(0,n));return u*u*(3-2*u);};
  const rising=f.state==='WAKEUP';
  const stand=rising?smooth((t-2)/(WAKEUP_FRAMES-4)):1;
  const crouch=rising?Math.sin(Math.PI*stand):0;
  const recoil=f.state==='HITSTUN'?Math.exp(-t/6):0;
  const airborne=f.state==='AIRBORNE';
  const drop=airborne?smooth((550-f.vy)/1500):0;
  const blink=m?.id==='SKILL2'?1-smooth(t/10):0;
  const down=f.state==='KO'||f.state==='KNOCKDOWN';
  const lean=down?1:1-stand;
  const ult=m?.id==='ULTIMATE';
  const hits=m?.hitboxes.filter(h=>!!h.echoOnly===echo)??[];
  const index=hits.findIndex(h=>t>=h.startFrame-4 && t<h.startFrame+6);
  const age=index<0?0:t-hits[index].startFrame;
  const reverse=m?.id==='A2'||m?.id==='SKILL1_B';
  const upper=m?.id==='A4'||m?.id==='SKILL1_C';
  const flip=(index+(reverse?1:0))%2===1?1:-1;
  const arc=index<0?0:Math.sin((age+4)*Math.PI/10);
  const ready=f.jingen?.window && !m && f.state==='IDLE'?Math.min(1,f.jingen.window/10):0;
  const rest=-.86+stride*.1-.21*ready-.32*recoil+.32*blink;
  const sweep=flip*(age*.34+.16);
  const angle=rest+(sweep-rest)*Math.min(1,arc*1.75);
  c.save();c.lineCap='round';c.lineJoin='round';
  if(lean){c.translate(-41*lean,-17*lean);c.rotate(1.48*lean);}
  if(airborne){
    c.translate(-12-20*drop,-9*drop);
    c.rotate(.25+.93*drop);
  }
  const lift=f.state==='MOVE'?Math.abs(stride)*4:
    (f.state==='IDLE'?Math.sin(clock*.079)*1.4:0)-11*crouch-6*blink-4*ready;
  const brace=arc*(upper?8:4)+blink*7;
  for(const side of [-1,1]){
    const step=side*stride,foot=side*(17+brace)+step*20,y=-6-Math.max(0,step)*10-(airborne&&side===1?12:0);
    const knee=foot*.62+6;
    limb(c,side*6,-48,knee,-26-lift,'#202c46',15);
    limb(c,knee,-26-lift,foot,y,'#302e37',11);
    limb(c,foot,y,foot+9,y+1,'#342f37',8);
    limb(c,knee-3,-24-lift,knee+4,-24-lift,'#b6b8c0',2);
  }
  c.translate(0,-48-lift);
  c.rotate(.08+Math.abs(stride)*.18+arc*(upper?.13:.26)+.32*crouch+.25*blink-.4*recoil);
  c.save();c.rotate(stride*.16+arc*.32);
  paint(c,'M-13 -8 Q-26 15 -42 27 L-27 25 L-31 34 Q-5 31 4 0Z','#253f78');
  paint(c,'M-31 27 Q-11 21 -6 3','',trim,1.6);c.restore();
  limb(c,9,-30,24,-18,'#24365b',12);
  limb(c,24,-18,19,-6,'#563e39',8);
  paint(c,'M-19 -32 L-5 -42 L12 -38 L19 -25 L12 -3 L23 25 L8 30 L2 11 L-10 29 L-23 22 L-13 -4Z','#30538c');
  paint(c,'M-14 -36 L3 -13 L14 -35 L9 -40 L3 -29 L-5 -41Z','#e4eff6','#9fb9d9');
  paint(c,'M-5 0 L-17 21 M10 0 L18 24 M-15 -33 L0 -10 L14 -33','',trim,2);
  paint(c,'M-16 -7 L14 -10 L15 -2 L-15 2Z','#4c3b38');
  paint(c,'M-4 -4 L2 -10 L9 -5 L2 1Z','#2b6499',trim);
  c.save();c.translate(0,-52);c.rotate(-.08-arc*.17);head(c);c.restore();
  const x=9+arc*24,y=-11-arc*(ult?35:upper?31:17);
  limb(c,-13,-30,-15+arc*25,-14,'#37578d',14);
  limb(c,-15+arc*25,-14,x,y,'#543f39',9);
  c.save();c.translate(x,y);c.rotate(angle);blade(c);
  limb(c,-2,0,3,0,'#edba90',8);c.restore();
  c.restore();
  if(index<0||age< -2)return;
  c.save();c.translate(21,ult?-86:-57);c.scale(ult?1.36:upper?1.19:1,flip*(ult?1.36:upper?1.16:.85));
  c.rotate(age*.2);c.globalAlpha*=Math.min(1,(6-age)/5);
  c.globalCompositeOperation='lighter';
  paint(c,'M10 -72 Q154 -31 55 76 Q124 -21 10 -72Z',echo?'#508bf7':ult?'#efad53':'#49bdff','#dcffff',2);
  paint(c,'M67 -58 Q114 -19 90 27','',trim,1.6);c.restore();
}

export function drawJingen(c:Ctx,f:FighterEntity,m:MoveDef|undefined,time:number,interp:number){
  const t=Math.max(0,f.stateFrame-1+interp);
  c.save();
  // Compact proportions, with the scythe keeping its full reach.
  c.scale(1,.93);
  if(m?.id==='ULTIMATE'){
    const last=m.hitboxes.at(-1)!.startFrame;
    const lift=Math.min(1,Math.max(0,(t-10)/8),Math.max(0,(last-t)/7));
    c.translate(0,-39*lift);
  }
  if(m?.id==='SKILL2' && t<11){
    c.save();
    c.globalCompositeOperation='lighter';
    c.globalAlpha*=.45*(1-t/11);
    c.strokeStyle='#76dbff';c.lineWidth=2;
    for(const side of [-1,1]){
      c.beginPath();c.ellipse(0,-54,17+t*2,61,side*.22,0,Math.PI*2);c.stroke();
    }
    c.restore();
  }
  actor(c,f,m,t,time+interp,false,interp);
  c.restore();
}

export function drawMirror(c:Ctx,f:FighterEntity,m:MoveDef|undefined,time:number,interp:number){
  const j=f.jingen;
  if(!j||f.state==='KO'||(!j.life && !(m && j.echo)))return;
  const strike=m && j.echo;
  const t=Math.max(0,f.stateFrame-1+interp);
  c.save();
  c.scale(j.facing,.93);
  c.globalAlpha*=strike ? .72 : .48*Math.min(1,j.life/20);
  c.globalCompositeOperation='lighter';
  c.strokeStyle='#72dfff'; c.lineWidth=2;
  c.beginPath();c.ellipse(0,0,32,7,0,0,Math.PI*2);c.stroke();
  const body={...f,state:'IDLE' as const,currentMove:null};
  actor(c,body,strike?m:undefined,t,time-4,true);
  c.restore();
}

// Render-only overlay. Match outcome and damage have already been settled.
export function drawExecution(c:Ctx,f:FighterEntity,t:number){
  c.save();
  c.globalAlpha=Math.min(1,(EXECUTION_TIME-t)/9);
  c.fillStyle='rgba(3,9,25,.88)';c.fillRect(0,0,960,540);
  c.translate(480,280);
  const travel=Math.min(1,Math.max(0,(t-9)/13));
  for(const side of [-1,1]){
    c.save();
    if(side>0)c.globalCompositeOperation='lighter';
    c.translate(side*(195-380*travel),68);
    c.scale(-side*1.35,1.35);
    if(t>=34)c.scale(-1,1);
    actor(c,{...f,state:'IDLE',currentMove:null},undefined,0,t,false);
    c.restore();
  }
  if(t>=10){
    c.save();
    c.scale(Math.min(1,(t-9)/8),1);
    c.globalCompositeOperation='lighter';
    for(const side of [-1,1]){
      c.save();c.scale(1,side);
      paint(c,'M-302 98 Q-45 -26 306 -128 Q13 -12 -302 98','#50c5ff','#d9ffff',3);
      c.restore();
    }
    c.restore();
  }
  if(t>=20){
    c.save();const scale=1+Math.max(0,27-t)*.065;c.scale(scale,scale);
    c.fillStyle='#9c2336';c.beginPath();c.arc(0,0,66,0,Math.PI*2);c.fill();
    c.font='900 106px KaiTi, STKaiti, serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#fff2d1';c.fillText('斩',0,4);c.restore();
  }
  c.restore();
}
