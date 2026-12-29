import { curve, scythePose, mirrorPose } from './duoTiming';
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
  [578,983,275,293,725,.437],[875,1139,341,144,1042,.436],
  // 16–23 heel strike, passing and push-off. Origins stay under the belt.
  [49,7,216,296,168,.43],[366,10,197,294,490,.432],
  [682,11,199,292,805,.434],[989,17,249,283,1120,.442],
  [40,325,245,284,166,.442],[376,321,187,289,493,.437],
  [703,318,180,289,801,.437],[1026,317,188,289,1117,.437],
  // 24–31 gather, raise, cut, follow through and recover.
  [42,646,220,271,164,.45],[324,655,260,265,481,.45],
  [641,660,263,260,788,.452],[983,610,257,310,1115,.453],
  [38,938,258,291,145,.45],[335,971,302,258,449,.457],
  [661,964,273,267,768,.454],[1001,943,212,286,1082,.441],
  // 32–47 dedicated normals: thrust, pivot, hook, ascending cut.
  [34,13,188,293,153,.434],[297,31,225,267,432,.45],
  [597,52,372,248,730,.456],[967,27,230,276,1056,.449],
  [14,328,239,288,161,.438],[293,329,270,285,457,.44],
  [626,347,333,268,726,.454],[967,335,260,282,1049,.44],
  [13,647,216,249,130,.454],[295,687,335,207,418,.46],
  [642,668,277,229,741,.457],[960,631,262,267,1065,.447],
  [30,1050,231,202,137,.455],[313,935,279,313,423,.451],
  [605,909,253,304,753,.45],[931,1053,298,196,1035,.456]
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

// Keys relative to the active hitbox, also used by the delayed mirror.
// Hold the contact silhouette through hitstop. No alpha blending of drawings.
const cuts=[
  [[-6,24],[-4.5,25],[-3,26],[-1.5,28],[0,29],[3,30],[6,31],[10,24],[14,1]],
  [[-6,31],[-4,30],[-2,11],[0,29],[3,28],[6,27],[9,26],[12,25],[15,24],[18,1]],
  [[-6,25],[-4,2],[-2,11],[0,10],[2.5,28],[5,12],[8,27],[11,26],[14,25],[17,24],[21,1]]
];
export function swingDrawing(stage:number,age:number){
  const keys=cuts[stage];
  let i=0;
  while(i+1<keys.length && age>=keys[i+1][0])i++;
  return keys[i][1];
}

// Hit-relative keys. Negative times are anticipation; the echo samples
// the same path six ticks later. Keep the held pose stable through hitstop.
const basics=[
  // time, drawing, reach, lift, tilt, height
  [[-5,32,0,0,0,1],[-3,33,-2,0,-.028,.97],[-1,25,1,0,.013,.99],
   [0,34,6,0,.035,1],[3,34,9,1,.045,1],[7,29,6,0,.02,.99],
   [11,35,2,0,0,.975],[16,31,0,0,-.014,1],[22,32,0,0,0,1],[28,1,0,0,0,1]],
  [[-5,36,0,0,0,1],[-3,37,-3,0,-.045,.98],[0,38,5,0,.04,1],
   [4,38,8,1,.06,.98],[8,39,4,0,.024,.97],[12,30,2,0,.01,.96],
   [17,31,0,0,-.01,1],[24,32,0,0,0,1],[29,1,0,0,0,1]],
  [[-5,35,0,0,0,1],[-3,40,-2,0,-.03,.98],[0,41,7,0,.018,1],
   [3,41,9,0,.026,1],[7,42,3,0,0,.99],[11,43,-3,0,-.045,.98],
   [15,35,-2,0,-.02,.99],[20,31,0,0,0,1],[27,1,0,0,0,1]],
  [[-5,40,0,0,0,.96],[-3,44,-3,0,-.05,.96],[-1,42,1,0,0,1],
   [0,45,5,3,-.02,1],[4,46,9,15,-.08,1],[7,46,11,22,-.05,1],
   [11,13,10,15,.03,1],[15,47,7,0,.03,.95],[19,47,5,0,.01,1],
   [23,40,3,0,-.016,.98],[28,33,1,0,0,1],[33,32,0,0,0,1],[40,1,0,0,0,1]]
];
export function basicPose(index:number,t:number){
  const keys=basics[index];
  let i=0;
  while(i+1<keys.length && t>=keys[i+1][0])i++;
  return {id:keys[i][1],x:curve(keys,t,2),lift:curve(keys,t,3),
    tilt:curve(keys,t,4),height:curve(keys,t,5)};
}

function normalFx(c:Ctx,index:number,t:number,echo:boolean){
  if(t<=-1.5 || t>=5)return;
  c.save();
  c.translate(24,[-69,-55,-14,-48][index]);
  c.globalAlpha*=(echo ? .28 : .74)*Math.min(1,(t+1.5)/1.5)*(1-Math.max(0,t)/5)**2;
  c.globalCompositeOperation='lighter';
  c.rotate([0,.05,-.06,-.83][index]+t*[0,.055,-.024,-.085][index]);
  const path=['M12 -3 L92 0 L12 3 L47 0Z','M-14 -27 Q118 -20 63 21 Q94 -12 -14 -27Z',
    'M-14 7 Q87 18 74 -17 Q89 12 -14 7Z','M-12 0 Q57 46 110 -11 Q67 32 -12 0Z'][index];
  paint(c,path,index===3?'#ffe1a1':'#85d8ff','#edffff',1);
  c.restore();
}

export function walkPose(phase:number){
  const cycle=phase-Math.floor(phase);
  const lift=1-Math.cos(cycle*4*Math.PI);
  return {id:16+Math.floor(cycle*8),x:1.4*Math.sin(cycle*2*Math.PI),
    lift:lift*.66,tilt:.012*Math.sin(cycle*2*Math.PI),height:1+.005*lift};
}
type Pose=ReturnType<typeof walkPose>;
type Handoff={key:string;clock:number;start:number;last:Pose;from?:Pose};
const history=new WeakMap<FighterEntity,Handoff>();

// Only local balance carries over. Travel, facing and hit frames are immediate.
export function bridge(f:FighterEntity,clock:number,target:Pose,contact=5){
  const key=f.currentMove??f.state;
  let h=history.get(f);
  if(!h || h.key!==key || clock<h.clock || clock-h.clock>2){
    const linked=h && clock>=h.clock && clock-h.clock<=2 && key!==h.key;
    h={key,clock,start:clock,last:target,from:linked?h?.last:undefined};
    history.set(f,h);
  }
  h.clock=clock;
  const age=clock-h.start;
  const duration=Math.min(5,contact);
  if(!h.from || age>=duration || (f.state==='ATTACK' && f.stateFrame>=contact)){
    h.from=undefined;
    return h.last=target;
  }
  const prev=h.from;
  const u=age/duration, q=u*u*(3-2*u);
  const mix=(a:number,b:number)=>a+(b-a)*q;
  const id=age<1?prev.id:age<2.5 && f.state!=='ATTACK'?24:target.id;
  const span=(i:number)=>frames[i][3]*frames[i][5];
  const top=mix(span(prev.id)*prev.height,span(target.id)*target.height);
  return h.last={id,x:mix(prev.x,target.x),lift:mix(prev.lift,target.lift),
    tilt:mix(prev.tilt,target.tilt),height:Math.min(1.065,Math.max(.935,top/span(id)))};
}

const fallback=[4,5,5,7,7,6,6,4,1,2,2,8,8,10,11,1];
function actor(c:Ctx,sheet:Sheet,flow:Sheet,basic:Sheet,f:FighterEntity,m:MoveDef|undefined,t:number,clock:number,echo:boolean,interp=1){
  const contact=m?.hitboxes[0]?.startFrame??5;
  const draw=(target:Pose)=>{
    const p=echo?target:bridge(f,clock,target,contact);
    if(p.id>=32){
      if(basic.width)sprite(c,basic,p.id,p.x,p.lift,p.tilt,p.height);
      else sprite(c,sheet,1,p.x,p.lift,p.tilt,p.height);
      return;
    }
    const extra=p.id>=16;
    const ready=extra && flow.width>0;
    sprite(c,ready?flow:sheet,extra&&!ready?fallback[p.id-16]:p.id,p.x,p.lift,p.tilt,p.height);
  };
  if(!echo && (f.state!=='IDLE' && f.state!=='MOVE' && f.state!=='ATTACK' || m?.id==='SKILL2'))
    history.delete(f);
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
      if(/^A[1-4]$/.test(m.id) && basic.width){
        const index=Number(m.id[1])-1;
        draw(basicPose(index,age));
        normalFx(c,index,age,echo);
        return;
      }
      const ult=m.id==='ULTIMATE';
      const stage=m.id==='SKILL1_C'||m.id==='A4'||(ult && i===hits.length-1)?2:
        m.id==='SKILL1_B'||m.id==='A2'||i%2?1:0;
      const p=scythePose(stage,age);
      // Stretch recovery on normals only. The first active frame stays exact.
      const actionAge=m.id.startsWith('A') && age>2 ? 2+(age-2)*.76 : age;
      const id=swingDrawing(stage,actionAge);
      const rise=stage===2?Math.max(0,5-Math.abs(age-6)*1.25):0;
      draw({id,x:p.extend*6,lift:Math.max(0,p.lift)*.7+rise,
        tilt:p.lean*.19,height:1+Math.min(0,p.lift)*.005});
      if(age< -2||age>=4)return;
      c.save();c.translate(23,-69-p.lift);c.rotate(p.angle+.22);
      c.scale(stage===2?1.12:1,stage===0?1:-1);
      c.globalAlpha*=(echo ? .34 : .76)*Math.min(1,(age+2)/2)*(1-Math.max(0,age)/4)**2;
      c.globalCompositeOperation='lighter';
      paint(c,'M42 -71 Q112 -21 68 58 Q99 -12 42 -71Z',echo?'#407cc4':stage===2?'#ffcc73':'#44bdff','#ddffff',1.4);
      c.restore();return;
    }
  }
  if(f.state==='MOVE'){
    return draw(walkPose(stridePhase(f,interp)));
  }
  const ready=!!f.jingen?.window || echo || (clock>t+2 && t<14);
  draw({id:ready?1:0,x:0,lift:0,tilt:0,height:1+.012*Math.sin(clock*.079)});
}

// Idle alpha bounds at 2x: Shiqi 296px, Jingen 229px. Keep the foot origin and sheet aspect.
const bodyScale = 296 / 229;
export function drawJingen(c:Ctx,f:FighterEntity,m:MoveDef|undefined,time:number,interp:number,sheet:Sheet,flow:Sheet,basic:Sheet){
  const t=Math.max(0,f.stateFrame-1+interp);
  c.save();
  // Match the standing height of the other human fighters.
  c.scale(bodyScale,bodyScale*.93);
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
  actor(c,sheet,flow,basic,f,m,t,time+interp,false,interp);
  c.restore();
}

export function drawMirror(c:Ctx,f:FighterEntity,m:MoveDef|undefined,time:number,interp:number,sheet:Sheet,flow:Sheet,basic:Sheet){
  const j=f.jingen;
  if(!j||f.state==='KO'||(!j.life && !(m && j.echo)))return;
  const strike=m && j.echo;
  const t=Math.max(0,f.stateFrame-1+interp);
  c.save();
  c.scale(j.facing*bodyScale,bodyScale*.93);
  const fade=strike && !j.life?Math.max(0,Math.min(1,(m.totalFrames-t)/10)):1;
  const emerge=m?.id==='SKILL2'?Math.min(1,.15+t/7):1;
  c.globalAlpha*=strike ? .57*fade : .38*emerge*Math.min(1,j.life/20);
  c.globalCompositeOperation='lighter';
  c.strokeStyle='#72dfff'; c.lineWidth=2;
  c.beginPath();c.ellipse(0,0,32,7,0,0,Math.PI*2);c.stroke();
  const body={...f,state:'IDLE' as const,currentMove:null};
  actor(c,sheet,flow,basic,body,strike?m:undefined,t,time-4+interp,true);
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
