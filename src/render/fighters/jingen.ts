import { curve, scythePose, mirrorPose } from './duoTiming';
import { fx } from '../arenaArt';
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

function drawCrescentArc(
  c:Ctx,x:number,y:number,rx:number,ry:number,rot:number,
  outer:string,inner:string,alpha:number,flipY=1
){
  if(alpha<=0.02)return;
  c.save();
  c.translate(x,y);
  c.rotate(rot);
  c.scale(1,flipY);
  c.globalCompositeOperation='lighter';
  c.globalAlpha*=alpha;
  // 外层冷月辉光弯月弧
  c.beginPath();
  c.moveTo(-rx*.32,-ry*.88);
  c.quadraticCurveTo(rx*1.12,-ry*.22,rx*.22,ry*.92);
  c.quadraticCurveTo(rx*.68,-ry*.05,-rx*.32,-ry*.88);
  c.closePath();
  c.fillStyle=outer;
  c.fill();
  // 中层高能刃弧
  c.beginPath();
  c.moveTo(-rx*.18,-ry*.78);
  c.quadraticCurveTo(rx*.98,-ry*.18,rx*.18,ry*.8);
  c.quadraticCurveTo(rx*.66,-ry*.04,-rx*.18,-ry*.78);
  c.closePath();
  c.fillStyle=inner;
  c.fill();
  // 核心白炽刀锋线
  c.strokeStyle='#ffffff';
  c.lineWidth=2.6;
  c.beginPath();
  c.moveTo(-rx*.1,-ry*.7);
  c.quadraticCurveTo(rx*.92,-ry*.14,rx*.14,ry*.72);
  c.stroke();
  c.restore();
}

function drawJingenSprite(
  c:Ctx,sheet:Sheet,flow:Sheet,basic:Sheet,id:number,
  x:number,lift:number,tilt:number,height=1
){
  if(id>=32){
    if(basic.width)sprite(c,basic,id,x,lift,tilt,height);
    else sprite(c,sheet,1,x,lift,tilt,height);
    return;
  }
  const extra=id>=16;
  const ready=extra && flow.width>0;
  sprite(c,ready?flow:sheet,extra&&!ready?fallback[id-16]:id,x,lift,tilt,height);
}

// 金根奥义·断月连斩专属演出：镜影双镰交错舞斩 + 空中残月连弧 + 终结金青十字断月！
function drawJingenUltimate(
  c:Ctx,sheet:Sheet,flow:Sheet,basic:Sheet,
  m:MoveDef,t:number,clock:number
){
  const hits=m.hitboxes.filter(h=>!h.echoOnly);
  if(!hits.length)return;
  const first=hits[0].startFrame;
  const last=hits[hits.length-1].startFrame;
  const total=m.totalFrames;
  const cx=58; // 目标中心相对位置（角色本地坐标系）
  const clamp=(v:number)=>Math.min(1,Math.max(0,v));
  const smooth=(v:number)=>{const u=clamp(v);return u*u*(3-2*u);};

  // 1. 地面冷月法阵（全程随斩击脉动，终结时转为金青断月冲击环）
  const fieldIn=smooth(t/Math.max(6,first*.55));
  const fieldOut=smooth((total-t)/Math.max(12,(total-last)*.55));
  const fieldAlpha=fieldIn*fieldOut;
  if(fieldAlpha>0.02){
    c.save();
    c.globalCompositeOperation='lighter';
    const isFinPhase=t>=last-4;
    const pulse=1+0.07*Math.sin(t*.28);
    c.globalAlpha*=fieldAlpha*(isFinPhase?0.78:0.52);
    c.strokeStyle=isFinPhase?'#fde047':'#38bdf8';
    c.lineWidth=isFinPhase?2.8:2.0;
    c.beginPath();
    c.ellipse(cx,-2,82*pulse,22*pulse,0,0,Math.PI*2);
    c.stroke();
    c.strokeStyle='#e0f2fe';
    c.lineWidth=1.2;
    c.setLineDash([12,10]);
    c.beginPath();
    c.ellipse(cx,-2,62,16,0,0,Math.PI*2);
    c.stroke();
    c.setLineDash([]);
    // 蓄力与起跳时的银青气旋
    if(t<first){
      const prep=smooth(t/first);
      fx(c,14,0,-4,62+prep*56,22+prep*18,(1-prep*.4)*0.75,0);
      fx(c,17,12,-58,34+prep*38,34+prep*38,Math.sin(prep*Math.PI)*0.95,t*.18);
    }
    c.restore();
  }

  // 2. 计算当前所处斩击段落与动态穿梭位姿（本体 + 镜影分身镜像夹击）
  let i=0;
  while(i+1<hits.length && t>=(hits[i].startFrame+hits[i+1].startFrame)/2)i++;
  const hitStart=hits[i].startFrame;
  const age=t-hitStart;
  const isFinal=i===hits.length-1;

  // 各段本体穿梭落点：[x偏移, 滞空高度, 朝向, 镰刀斩击阶段, 斩击倾角]
  const waypoints:[number,number,number,number,number][]=[
    [10, 22,  1, 0, -0.35],
    [96, 44, -1, 1,  0.42],
    [14, 54,  1, 0, -0.52],
    [98, 34, -1, 1,  0.28],
    [28, 62,  1, 2, -0.68],
    [18, 56,  1, 2,  0.58],
  ];

  let bodyX=0, bodyLift=0, bodyFace=1;
  if(t<first){
    // 蓄力跃起阶段：压低重心后纵身腾空
    const u=smooth(t/Math.max(1,first));
    bodyX=waypoints[0][0]*u;
    bodyLift=waypoints[0][1]*Math.sin(u*Math.PI*0.65);
    bodyFace=1;
  }else if(isFinal){
    // 终结段前先悬停高空蓄力（金青月环聚能），命中瞬间斜向下俯冲贯穿！
    const prevHit=hits[i-1].startFrame;
    const chargeU=smooth((t-(prevHit+10))/Math.max(8,last-prevHit-12));
    const dashU=smooth((t-(last-3))/12);
    const recoverU=smooth((t-(last+16))/Math.max(12,total-last-18));
    if(age<0){
      bodyX=28*(1-chargeU)+12*chargeU;
      bodyLift=62*(1-chargeU)+74*chargeU;
      bodyFace=1;
    }else if(recoverU<=0){
      bodyX=12+84*dashU;
      bodyLift=74*(1-dashU)+8*dashU;
      bodyFace=1;
    }else{
      bodyX=96*(1-recoverU)+0*recoverU;
      bodyLift=8*(1-recoverU);
      bodyFace=1;
    }
  }else{
    // 1~5 段：在目标左右空中高速瞬步交错穿插
    const [wx,wy,wf]=waypoints[i];
    const [px,py]=i===0?[0,10]:[waypoints[i-1][0],waypoints[i-1][1]];
    const moveU=smooth((age+9)/8);
    bodyX=px+(wx-px)*moveU;
    bodyLift=py+(wy-py)*moveU+Math.sin(clamp((age+4)/14)*Math.PI)*7;
    bodyFace=wf;
  }

  const stage=waypoints[Math.min(i,waypoints.length-1)][3];
  // 贴合自然 2.3x 断月节奏舒展挥镰，节奏连贯不僵硬
  const animAge=age*0.72;
  const p=scythePose(stage,animAge);
  const drawId=t<first-6 ? 24 : (isFinal && age<-3 ? 25 : (isFinal && age>14 ? 1 : swingDrawing(stage,animAge)));

  // 终结段蓄力光环（第 5 刀与第 6 刀之间高空聚月）
  if(isFinal && age<2 && age>-14){
    const cu=smooth((age+14)/14);
    c.save();
    c.globalCompositeOperation='lighter';
    c.translate(bodyX,-bodyLift-58);
    c.strokeStyle='#fde047';
    c.lineWidth=2.5;
    c.globalAlpha*=Math.sin(cu*Math.PI)*0.9;
    c.beginPath();
    c.arc(0,0,78*(1-cu*0.72),0,Math.PI*2);
    c.stroke();
    c.strokeStyle='#7dd3fc';
    c.lineWidth=2;
    c.beginPath();
    c.arc(0,0,52*(1-cu*0.55),0,Math.PI*2);
    c.stroke();
    fx(c,17,0,0,38+cu*54,38+cu*54,cu*0.95,clock*0.2);
    c.restore();
  }

  // 3. 镜影分身同步夹击（在目标对侧以冰青半透明残影协同挥镰！）
  if(t>=first-4 && t<=last+18){
    const ghostX=2*cx-bodyX;
    const ghostLift=bodyLift+(isFinal?0:((i%2?-8:8)));
    const ghostFace=-bodyFace;
    const ghostFade=t>last+6 ? smooth((last+18-t)/12) : 1;
    c.save();
    c.translate(ghostX,-ghostLift);
    c.scale(ghostFace,1);
    c.globalCompositeOperation='lighter';
    c.globalAlpha*=0.54*ghostFade;
    drawJingenSprite(c,sheet,flow,basic,drawId,p.extend*6,Math.max(0,p.lift)*.65,p.lean*.18,1);
    c.restore();
  }

  // 4. 本体动作绘制（带高空冷月光晕）
  c.save();
  c.translate(bodyX,-bodyLift);
  c.scale(bodyFace,1);
  if(t>=first-4 && t<=last+16){
    c.save();
    c.globalCompositeOperation='lighter';
    const aura=c.createRadialGradient(0,-48,6,0,-48,54);
    aura.addColorStop(0,isFinal?'rgba(253,224,71,0.34)':'rgba(125,211,252,0.32)');
    aura.addColorStop(1,'rgba(56,189,248,0)');
    c.fillStyle=aura;
    c.beginPath();c.arc(0,-48,54,0,Math.PI*2);c.fill();
    c.restore();
  }
  const rise=stage===2?Math.max(0,5-Math.abs(animAge-6)*1.25):0;
  drawJingenSprite(c,sheet,flow,basic,drawId,p.extend*6,Math.max(0,p.lift)*.7+rise,p.lean*.19,1+Math.min(0,p.lift)*.005);
  c.restore();

  // 5. 多层残月刀芒与断月终结大十字斩（每段持续 12~20 帧，流畅自然不闪断）
  for(let k=0;k<hits.length;k++){
    const ka=t-hits[k].startFrame;
    const fin=k===hits.length-1;
    const span=fin?20:12;
    if(ka<-3 || ka>span)continue;
    const u=clamp((ka+3)/(span+3));
    const fade=Math.sin(Math.pow(u,0.65)*Math.PI);
    const [,wy,wf,,rot]=waypoints[k];
    if(!fin){
      // 本体残月弧 + 对侧镜影回月弧双刀交错
      const scale=0.92+k*0.07;
      drawCrescentArc(c,cx-wf*10,-wy-42,68*scale,74*scale,rot+u*0.28,'#0284c7','#7dd3fc',fade*0.92,wf);
      drawCrescentArc(c,cx+wf*12,-wy-36,56*scale,62*scale,-rot-u*0.24,'#1d4ed8','#bae6fd',fade*0.64,-wf);
      if(ka>=0 && ka<=9){
        const sf=1-ka/9;
        fx(c,17,cx,-wy-42,58*sf+28,58*sf+28,sf*0.95,k*0.9+ka*0.14);
        fx(c,14,cx,-4,92+ka*7,28+ka*2.2,sf*0.52,0);
      }
    }else{
      // 终结第 6 刀：双镰十字断月绝斩（金白主裂 + 冰青镜影副裂 + 满屏月爆！）
      const burst=Math.max(0,1-Math.max(0,ka)/span);
      const grow=smooth((ka+3)/6);
      c.save();
      c.globalCompositeOperation='lighter';
      // 主副双巨型弯月十字弧
      drawCrescentArc(c,cx,-48,118*grow,112*grow,-0.48,'#f59e0b','#fef08a',fade*0.98,1);
      drawCrescentArc(c,cx,-48,108*grow,104*grow,0.52,'#0284c7','#7dd3fc',fade*0.86,-1);
      // 贯通夜空的金白 X 形断月剑痕
      for(const [ang,col,thick] of [[-0.52,'#fde047',12],[0.52,'#38bdf8',9]] as const){
        c.save();
        c.translate(cx,-52);
        c.rotate(ang);
        c.globalAlpha*=burst*0.95;
        const len=175*grow+Math.max(0,ka)*2.4;
        c.fillStyle=col;
        c.beginPath();
        c.moveTo(-len,0);c.lineTo(0,-thick*burst-2);c.lineTo(len,0);c.lineTo(0,thick*burst+2);
        c.closePath();c.fill();
        c.fillStyle='#ffffff';
        c.beginPath();
        c.moveTo(-len*.88,0);c.lineTo(0,-thick*0.4*burst-1);c.lineTo(len*.88,0);c.lineTo(0,thick*0.4*burst+1);
        c.closePath();c.fill();
        c.restore();
      }
      // 中心爆裂与地面月震环
      if(ka>=0){
        const shock=clamp(ka/18);
        fx(c,0,cx,-52,135+shock*75,135+shock*75,(1-shock)*0.92,shock*0.6);
        fx(c,14,cx,-4,135+shock*120,42+shock*34,(1-shock)*0.88,0);
        fx(c,17,cx,-52,108*(1-shock*0.5),108*(1-shock*0.5),(1-shock)*0.95,ka*0.18);
      }
      c.restore();
    }
  }
}

// Idle alpha bounds at 2x: Shiqi 296px, Jingen 229px. Keep the foot origin and sheet aspect.
const bodyScale = 296 / 229;
export function drawJingen(c:Ctx,f:FighterEntity,m:MoveDef|undefined,time:number,interp:number,sheet:Sheet,flow:Sheet,basic:Sheet){
  const t=Math.max(0,f.stateFrame-1+interp);
  c.save();
  // Match the standing height of the other human fighters.
  c.scale(bodyScale,bodyScale*.93);
  if(m?.id==='ULTIMATE'){
    drawJingenUltimate(c,sheet,flow,basic,m,t,time+interp);
    c.restore();
    return;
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
export function drawExecution(c:Ctx,rawT:number,sheet:Sheet){
  const t=rawT*(54/EXECUTION_TIME);
  const clamp=(v:number)=>Math.min(1,Math.max(0,v));
  const ease=(v:number)=>1-(1-clamp(v))**3;
  c.save();
  c.globalAlpha=Math.min(1,(EXECUTION_TIME-rawT)/12);
  // 深夜冷月天幕
  const bg=c.createRadialGradient(480,260,30,480,260,540);
  bg.addColorStop(0,'rgba(12,32,68,0.92)');
  bg.addColorStop(1,'rgba(2,6,18,0.96)');
  c.fillStyle=bg;c.fillRect(0,0,960,540);
  c.translate(480,272);

  // 中央巨型冷月：双镰交错瞬间沿斜线断为两半缓缓错开！
  const mr=126*ease(t/6);
  const split=ease((t-14)/14);
  const cleaveAng=-0.42;
  const halo=c.createRadialGradient(0,0,mr*0.4,0,0,mr*2.1);
  halo.addColorStop(0,'rgba(125,211,252,0.42)');
  halo.addColorStop(0.55,'rgba(56,189,248,0.14)');
  halo.addColorStop(1,'rgba(14,165,233,0)');
  c.fillStyle=halo;c.beginPath();c.arc(0,0,mr*2.1,0,Math.PI*2);c.fill();

  for(const side of [-1,1]){
    c.save();
    const drift=split*32;
    c.translate(side*Math.cos(cleaveAng+Math.PI/2)*drift+side*split*10,side*Math.sin(cleaveAng+Math.PI/2)*drift-side*split*6);
    c.rotate(cleaveAng);
    c.beginPath();
    if(side<0)c.rect(-mr*1.5,-mr*1.5,mr*3,mr*1.5);
    else c.rect(-mr*1.5,0,mr*3,mr*1.5);
    c.clip();
    const mg=c.createRadialGradient(-24,-24,8,0,0,mr);
    mg.addColorStop(0,'#ffffff');
    mg.addColorStop(0.6,'#e0f2fe');
    mg.addColorStop(1,'#38bdf8');
    c.fillStyle=mg;
    c.beginPath();c.arc(0,0,mr,0,Math.PI*2);c.fill();
    c.restore();
  }

  // 本体与青光镜影对向疾驰交错斩月
  const travel=ease((t-7)/14);
  for(const side of [-1,1]){
    c.save();
    if(side>0)c.globalCompositeOperation='lighter';
    c.translate(side*(240-470*travel),78);
    c.scale(-side*1.42,1.42);
    if(t>=32)c.scale(-1,1);
    sprite(c,sheet,t<8?2:t<15?8:t<22?10:t<29?11:1,0,0,0);
    c.restore();
  }

  // 金青断月巨裂十字光刃
  if(t>=9){
    c.save();
    const grow=ease((t-9)/7);
    const fade=1-clamp((t-28)/22)*0.75;
    c.globalCompositeOperation='lighter';
    c.globalAlpha*=fade;
    c.scale(grow,1);
    for(const [sy,fill,edge] of [[1,'#fde047','#ffffff'],[-1,'#38bdf8','#e0f2fe']] as const){
      c.save();c.scale(1,sy);
      paint(c,'M-360 124 Q-48 -28 364 -152 Q16 -14 -360 124',fill,edge,3.2);
      c.restore();
    }
    fx(c,17,0,0,150*fade,150*fade,fade*0.95,t*0.14);
    c.restore();
  }

  // 朱红鎏金「斩」印重压定格
  if(t>=19){
    c.save();
    const slam=1+Math.max(0,26-t)*0.075;
    c.scale(slam,slam);
    const sealGrad=c.createRadialGradient(-16,-16,8,0,0,72);
    sealGrad.addColorStop(0,'#dc2626');
    sealGrad.addColorStop(0.7,'#991b1b');
    sealGrad.addColorStop(1,'#450a0a');
    c.fillStyle=sealGrad;
    c.beginPath();c.arc(0,0,70,0,Math.PI*2);c.fill();
    c.strokeStyle='#fde047';c.lineWidth=3.5;
    c.beginPath();c.arc(0,0,70,0,Math.PI*2);c.stroke();
    c.strokeStyle='rgba(254,240,138,0.55)';c.lineWidth=1.5;
    c.beginPath();c.arc(0,0,62,0,Math.PI*2);c.stroke();
    c.font='900 108px KaiTi, STKaiti, serif';
    c.textAlign='center';c.textBaseline='middle';
    c.lineWidth=5;c.strokeStyle='#2a060d';c.strokeText('斩',0,5);
    c.fillStyle='#fff6db';c.fillText('斩',0,5);
    c.restore();
  }
  c.restore();
}
