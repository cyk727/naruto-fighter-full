import { scythePose, mirrorPose } from './duoTiming';
import { stridePhase } from '../stride';
import { WAKEUP_FRAMES } from '../../core/constants';
import { EXECUTION_TIME } from '../../core/jingen';
import type { FighterEntity, MoveDef } from '../../core/types';

type Ctx = CanvasRenderingContext2D;
const ink='#0c1429';
const paths=new Map<string,Path2D>();
function paint(c:Ctx,d:string,fill:string,edge=ink,width=1.7){
  let p=paths.get(d);
  if(!p){p=new Path2D(d);paths.set(d,p);}
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}
}
type Sheet=HTMLImageElement|HTMLCanvasElement;
// Each origin follows the hips and sole, not the centre of the scythe's bounds.
// x, y, width, height, horizontal root in source coordinates, scale
const frames=[
  [50,4,194,316,173,.404],[304,28,268,292,454,.433],
  [600,77,266,232,749,.45],[908,108,267,202,1050,.45],
  [11,344,249,275,142,.432],[315,350,234,272,443,.434],
  [605,351,249,267,733,.438],[915,352,289,258,1056,.437],
  [18,629,242,306,143,.446],[299,662,300,272,410,.454],
  [575,682,347,245,693,.46],[869,725,344,201,1000,.46],
  [21,940,268,341,133,.442],[317,939,236,257,450,.45],
  [578,983,275,293,725,.437],[875,1139,341,144,1042,.436]
];
function sprite(c:Ctx,sheet:Sheet,id:number,x:number,lift:number,tilt:number,height=1){
  if(!sheet.width)return;
  const [sx,sy,w,h,root,scale]=frames[id];
  c.save();c.translate(x,-lift);c.rotate(tilt);c.scale(scale,scale*height);
  c.translate(-root,-sy-h+6);
  // Three adjacent swing cells interlock where a boot sits under the next blade.
  if(id>=9 && id<=11){
    c.beginPath();
    if(id===9)c.rect(290,650,310,215);
    else if(id===10){c.rect(601,660,322,164);c.rect(600,824,245,110);}
    else c.rect(924,700,292,240);
    if(id===9)c.rect(290,864,285,78);
    if(id===10)c.rect(570,874,74,59);
    if(id===11)c.rect(860,826,92,104);
    c.clip();
  }
  c.imageSmoothingEnabled=true;
  c.drawImage(sheet,sx,sy,w,h,sx,sy,w,h);
  c.restore();
}

const sequences=[
  [1,8,10,11,9,1], [1,2,10,12,8,1], [1,2,11,10,12,13,3,2,1]
];
export function swingDrawing(stage:number,age:number){
  const ticks=stage===2?[-6,-4,-2,0,2,5,9,12,15]:[-6,-4,0,2.5,5.5,9];
  let i=0;
  while(i+1<ticks.length && age>=ticks[i+1])i++;
  return sequences[stage][i];
}
function actor(c:Ctx,sheet:Sheet,f:FighterEntity,m:MoveDef|undefined,t:number,clock:number,echo:boolean,interp=1){
  if(f.state==='KO'||f.state==='KNOCKDOWN')return sprite(c,sheet,15,0,0,0);
  if(f.state==='WAKEUP'){
    const u=Math.min(1,t/WAKEUP_FRAMES);
    return sprite(c,sheet,u<.2?15:u<.53?3:u<.78?2:1,0,3*Math.sin(Math.PI*u),-.06*Math.sin(Math.PI*u));
  }
  if(f.state==='AIRBORNE'||f.state==='HITSTUN'){
    const drop=f.state==='AIRBORNE'?Math.min(1,Math.max(0,(550-f.vy)/1500)):0;
    return sprite(c,sheet,14,-5*Math.exp(-t/6),0,-.09*Math.exp(-t/6)-drop*.65);
  }
  if(m?.id==='SKILL2'){
    const swap=!f.jingen?.life, p=mirrorPose(t,swap);
    return sprite(c,sheet,t<3?3:t<7?2:1,(swap?-1:1)*p.brace*5,Math.max(0,p.lift),p.lean*.24,1+p.lift*.007);
  }
  if(m?.hitboxes.length){
    const hits=m.hitboxes.filter(h=>!!h.echoOnly===echo);
    if(hits.length){
      let i=0;
      while(i+1<hits.length && t>=(hits[i].startFrame+hits[i+1].startFrame)/2)i++;
      const age=t-hits[i].startFrame;
      const ult=m.id==='ULTIMATE';
      const stage=m.id==='SKILL1_C'||m.id==='A4'||(ult && i===hits.length-1)?2:
        m.id==='SKILL1_B'||m.id==='A2'||i%2?1:0;
      const p=scythePose(stage,age);
      const id=swingDrawing(stage,age);
      sprite(c,sheet,id,p.extend*7,Math.max(0,p.lift)+(stage===2?Math.max(0,7-Math.abs(age-6)*2):0),p.lean*.27,1+Math.min(0,p.lift)*.006);
      if(age< -2||age>=5)return;
      c.save();c.translate(23,-69-p.lift);c.rotate(p.angle+.22);
      c.scale(stage===2?1.12:1,stage===0?1:-1);
      c.globalAlpha*=Math.min(1,(age+2)/2)*(1-Math.max(0,age)/5)**2;
      c.globalCompositeOperation='lighter';
      paint(c,'M42 -71 Q112 -21 68 58 Q99 -12 42 -71Z',echo?'#407cc4':stage===2?'#ffcc73':'#44bdff','#ddffff',1.4);
      c.restore();return;
    }
  }
  if(f.state==='MOVE'){
    const phase=stridePhase(f,interp),bounce=Math.sin(phase*2*Math.PI);
    return sprite(c,sheet,[4,5,7,6][Math.floor(phase*4)],0,4*bounce*bounce,.018*bounce);
  }
  const ready=!!f.jingen?.window || echo || (clock>t+2 && t<14);
  sprite(c,sheet,ready?1:0,0,0,0,1+.012*Math.sin(clock*.079));
}

export function drawJingen(c:Ctx,f:FighterEntity,m:MoveDef|undefined,time:number,interp:number,sheet:Sheet){
  const t=Math.max(0,f.stateFrame-1+interp);
  c.save();
  // Match the standing height of the other human fighters.
  c.scale(1,.93);
  if(m?.id==='ULTIMATE'){
    const last=m.hitboxes.at(-1)!.startFrame;
    const lift=Math.min(1,Math.max(0,(t-10)/8),Math.max(0,(last-t)/7));
    c.translate(0,-39*lift);
  }
  if(m?.id==='SKILL2' && t<15){
    c.save();
    c.globalCompositeOperation='lighter';
    c.globalAlpha*=.6*(1-t/15)**2;
    const swap=!f.jingen?.life;
    c.strokeStyle=swap?'#ffe4a3':'#76dbff';c.lineWidth=2;
    const radius=swap?48-2.6*t:18+2.4*t;
    c.beginPath();c.ellipse(0,-3,radius,4+radius*.12,0,0,Math.PI*2);c.stroke();
    for(const side of [-1,1]){
      c.beginPath();c.ellipse(0,-54,radius*.7,61,side*.22,0,Math.PI*2);c.stroke();
    }
    c.restore();
  }
  actor(c,sheet,f,m,t,time+interp,false,interp);
  c.restore();
}

export function drawMirror(c:Ctx,f:FighterEntity,m:MoveDef|undefined,time:number,interp:number,sheet:Sheet){
  const j=f.jingen;
  if(!j||f.state==='KO'||(!j.life && !(m && j.echo)))return;
  const strike=m && j.echo;
  const t=Math.max(0,f.stateFrame-1+interp);
  c.save();
  c.scale(j.facing,.93);
  const fade=strike && !j.life?Math.max(0,Math.min(1,(m.totalFrames-t)/10)):1;
  const emerge=m?.id==='SKILL2'?Math.min(1,.15+t/7):1;
  c.globalAlpha*=strike ? .57*fade : .38*emerge*Math.min(1,j.life/20);
  c.globalCompositeOperation='lighter';
  c.strokeStyle='#72dfff'; c.lineWidth=2;
  c.beginPath();c.ellipse(0,0,32,7,0,0,Math.PI*2);c.stroke();
  const body={...f,state:'IDLE' as const,currentMove:null};
  actor(c,sheet,body,strike?m:undefined,t,time-4+interp,true);
  c.restore();
}

// Render-only overlay. Match outcome and damage have already been settled.
export function drawExecution(c:Ctx,t:number,sheet:Sheet){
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
    sprite(c,sheet,t<9?2:t<16?8:t<22?10:t<29?11:1,0,0,0);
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
