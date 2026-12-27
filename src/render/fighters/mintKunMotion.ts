import { curve, catchPose } from './duoTiming';
import { skillTransition } from '../skillTransition';
import { drawingFrame } from '../../content/attackTempo';
import { duoLinks, poseAt, skillLinks } from '../links';
import { paintGait } from '../gait';
import { stridePhase, joinStride, weightShift } from '../stride';
import type { FighterEntity, MoveDef } from '../../core/types';
import { isMobileDevice, type Atlas } from '../actors';

type Rect = readonly [number, number, number, number];
// 16..23 are the cat's turnaround and landing, 24..31 are the basketball poses.
const extra: Rect[] = [
  [52,59,206,210],[369,54,194,215],[683,55,198,214],[1007,57,192,206],
  [63,354,193,222],[355,402,215,173],[694,349,198,231],[981,394,221,181],
  [45,686,221,229],[361,661,228,243],[683,660,196,243],[973,676,243,229],
  [53,961,190,269],[351,990,227,240],[645,970,238,265],[976,1024,240,212],
];
type Key = [frame:number, pose:number, forward:number, lift:number, tilt:number, height:number];
type Tracks = Partial<Record<MoveDef['id'], Key[]>>;
const rest: Key = [0,4,0,0,0,1];
const cat: Tracks = {
  A1:[rest,[2,5,-4,0,-5,.91],[3,16,1,2,0,1],[4,6,8,3,7,1],[7,16,6,0,3,.97],[10,5,1,0,0,.96],[14,4,0,0,0,1]],
  A2:[rest,[2,21,-3,0,-7,.99],[4,16,3,3,2,1],[5,6,9,5,6,1],[8,0,6,1,3,.95],[10,16,8,4,5,1],[13,5,2,0,0,.92],[18,4,0,0,0,1]],
  A3:[rest,[3,21,-5,0,-6,.96],[5,16,2,2,5,1],[6,22,7,5,-5,1],[9,7,9,10,-9,1.02],[12,20,5,6,0,1],[15,23,2,0,4,.95],[18,5,0,0,0,.94],[22,4,0,0,0,1]],
  A4:[rest,[2,21,-4,0,-4,.95],[4,20,1,4,-8,1],[6,12,5,8,3,1],[7,8,11,7,7,1],[12,8,9,1,10,.97],[15,23,4,0,0,.9],[19,21,1,0,0,1],[22,5,0,0,0,.96],[26,4,0,0,0,1]],
  SKILL1:[rest,[2,21,-6,0,-5,.9],[4,3,2,3,4,.96],[6,8,14,5,4,1],[10,12,9,8,-3,1],[12,8,15,5,7,.97],[17,3,10,1,4,.95],[20,23,5,0,0,.9],[23,21,2,0,0,1],[25,5,0,0,0,.94],[29,4,0,0,0,1]],
  SKILL2:[rest,[2,5,-3,0,-6,.94],[3,21,-5,0,-10,.95],[5,21,2,4,3,1],[6,9,6,9,7,1],[14,10,6,12,-6,1],[22,22,8,16,-8,1],[29,20,4,9,4,1],[32,23,2,0,0,.88],[34,5,1,0,0,.96],[37,4,0,0,0,1]],
  ULTIMATE:[rest,[3,5,-3,0,-4,.94],[5,21,-5,0,-9,.91],[7,16,0,3,0,1],[9,20,2,11,3,1.03],[10,9,4,13,6,1],[21,10,4,20,-6,1],[32,11,5,26,8,1],[44,22,6,33,-9,1.04],[54,20,2,23,4,1],[57,12,4,12,7,1],[60,23,2,0,0,.88],[62,21,1,0,0,1],[64,15,0,1,-2,1],[67,4,0,0,0,1]],
};
const kun: Tracks = {
  A1:[rest,[2,5,-4,0,-4,.96],[3,24,0,0,4,.97],[4,6,8,1,6,1],[7,25,5,0,2,1],[10,5,1,0,1,.96],[14,4,0,0,0,1]],
  A2:[rest,[2,24,-4,0,3,.98],[4,26,-2,2,-6,1],[5,25,2,3,1,1],[6,6,9,3,7,1],[10,3,7,0,3,.99],[12,24,3,0,1,.97],[15,5,0,0,0,.97],[19,4,0,0,0,1]],
  A3:[rest,[2,24,-4,0,-4,.92],[4,25,1,1,3,1],[5,10,3,2,-5,1],[6,7,7,5,-7,1.04],[10,7,5,9,4,1],[13,10,4,4,-2,1],[16,25,2,0,2,.94],[20,5,0,0,0,.96],[23,4,0,0,0,1]],
  // The fighter's world Y already carries the jump. Add only the gather and landing.
  A4:[rest,[2,24,-3,0,-3,.94],[4,25,-2,1,-6,.97],[6,28,1,5,-8,1],
    [7.5,9,5,6,-5,1.02],[9,30,10,3,3,1],[11,30,11,0,8,.96],
    [13,31,9,0,5,.9],[16,31,5,0,2,.94],[19,24,2,0,0,.98],[23,5,0,0,0,.99],[27,4,0,0,0,1]],
  SKILL1:[rest,[2,5,-4,0,-5,.94],[4,26,-2,1,-4,1],[5,26,3,3,0,.98],[6,8,9,4,5,1],[10,8,11,2,4,.96],[12,27,10,3,3,1],[16,8,9,0,2,.98],[19,25,5,1,-3,1],[22,24,2,0,0,.96],[25,5,0,0,0,.97],[29,4,0,0,0,1]],
  SKILL2:[rest,[2,5,-3,0,-4,.94],[4,10,-6,1,-7,1],[6,28,-2,6,-6,1],[8,29,7,7,5,1.03],[11,11,9,2,7,1],[14,11,6,0,4,.96],[18,11,2,0,0,1],[22,5,0,0,-2,.96],[25,4,0,0,0,1]],
  ULTIMATE:[rest,[3,24,-4,0,-5,.94],[6,12,0,4,-8,1],[9,12,3,0,5,.95],[10,12,6,5,8,1],[14,12,-2,1,-7,.98],[17,10,-3,4,-5,1],[19,7,0,8,3,1],[22,28,2,11,-6,1],[23,30,9,4,7,1],[26,31,4,0,0,.93],[29,24,2,0,2,1],[32,6,4,3,5,1],[35,26,-6,1,-10,.95],[36,26,2,2,2,1],[37,8,15,5,8,1],[39,27,12,2,4,.95],
    [41,28,11,12,-3,.98],[43,28,14,33,-7,1.02],[44.5,9,18,42,-8,1.02],
    [46,9,21,42,-3,1.01],[47,30,24,39,4,1],[49,30,22,18,9,.98],
    [51,31,17,1,6,.93],[53,31,11,0,2,.89],[55,24,6,0,0,.95],
    [57,5,3,0,-2,.98],[60,15,0,1,-3,1.01],[63,4,0,0,0,1]],
};
const spin = [9,17,19,-17,10,22];
const tornado = [9,17,18,19,-18,-17,10,22];
export function sampleMotion(mint:boolean, move:MoveDef['id'], t:number) {
  const keys = (mint ? cat : kun)[move] ?? [rest];
  let i = 0;
  while (i+1 < keys.length && keys[i+1][0] <= t) i++;
  const a = keys[i], b = keys[i+1] ?? a;
  const u = (t-a[0])/Math.max(1,b[0]-a[0]);
  const q = u*u*(3-2*u);
  const dunk=!mint && (move==='A4'||move==='ULTIMATE');
  const mix = (n:number) => dunk?curve(keys,t,n):a[n]+(b[n]-a[n])*q;
  let pose = a[1], x = mix(2), lift = mix(3), tilt = mix(4), height = mix(5);
  const ult = move === 'ULTIMATE';
  const first = ult ? 10 : 6, last = ult ? 54 : 29;
  if (mint && (ult || move==='SKILL2') && t>=first && t<last) {
    const cycle=ult?tornado:spin;
    const turn=(t-first)/(last-first)*(ult?2:1);
    pose=cycle[Math.floor((turn%1)*cycle.length)];
    const sway=Math.sin(turn*2*Math.PI);
    x+=2*sway;
    lift+=3*sway;
    tilt+=4*sway;
  } else if (/^A[1-4]$/.test(move)) {
    const contact=(mint?[0,4,5,6,7]:[0,4,6,6,9])[Number(move[1])];
    if(!dunk && t<contact)pose=t<2?4:keys[1][1];
  }
  return {pose,x,lift,tilt,height};
}

const mintSteps: TracksByMove = {
  SKILL1:[0,0, 2,7, 4,2, 5,-1, 8,3, 11,-1, 15,3, 18,7, 21,-1, 24,0, 27,-1],
  SKILL2:[0,0, 2,7, 4,2, 6,-1, 29,6, 31,7, 34,0, 36,-1],
  A1:[0,0, 2,1, 4,-1, 8,4, 11,0, 14,-1],
  A2:[0,0, 3,2, 5,-1, 8,1, 11,-1, 14,7, 17,-1],
  A3:[0,7, 3,2, 6,-1, 10,6, 13,3, 16,7, 19,0, 21,-1],
  A4:[0,7, 3,2, 5,3, 7,-1, 13,3, 16,-1, 20,7, 23,0, 25,-1],
  ULTIMATE:[1,0, 4,7, 7,6, 10,-1, 15.5,5, 18.25,-1, 29.25,6, 32,-1,
    37.5,5, 40.25,-1, 51.25,6, 54,3, 57,-1, 61,7, 64,-1],
};
type TracksByMove = Partial<Record<MoveDef['id'],number[]>>;
const kunSteps: TracksByMove = {
  SKILL1:[0,8, 2,11, 4,10, 6,-1, 10,9, 12,-1, 17,10, 20,9, 23,8, 27,-1],
  SKILL2:[0,8, 2,-1, 6,14, 8,-1, 21,8, 24,-1],
  A1:[1,8, 3,9, 4,-1, 8,9, 11,8, 14,-1],
  A2:[0,8, 3,10, 5,-1, 9,9, 12,-1, 15,8, 18,-1],
  A3:[0,8, 2,11, 4,13, 6,-1, 11,10, 14,9, 17,8, 21,-1],
  A4:[1,11, 4,13, 6,14, 8,-1, 17,15, 20,8, 24,-1],
  ULTIMATE:[1,8, 4,12, 7,-1, 13,12, 16,13, 19,14, 22,-1, 26,15, 29,-1,
    32,10, 35,-1, 40,13, 42,14, 44.5,-1, 54,15, 56,8, 59,-1],
};
const smoothState = new WeakMap<FighterEntity,{
  frame:number,prevX:number,prevLift:number,prevTilt:number,prevHeight:number,
  x:number,lift:number,tilt:number,height:number,face:number
}>();

export function paintMotion(c:CanvasRenderingContext2D, base:Atlas, plus:Atlas, frames:readonly Rect[],
  f:FighterEntity, m:MoveDef|undefined, time:number, mint:boolean, interp=1, links?:Atlas, skill?:Atlas, ballAway=false) {
  if (!base.image.width) return;
  const t=f.stateFrame;
  const release = m?.projectiles?.[0]?.frame;
  const tFrac=drawingFrame(m, t===release ? t : Math.max(0,t-1+interp));
  const tPose=Math.floor(tFrac+.5);
  const timeFrac=time>0?Math.max(0,time-1+interp):time;
  let pose=4, x=0, lift=0, tilt=0, height=1;
  if (m && f.state==='ATTACK') {
    ({pose,x,lift,tilt,height}=sampleMotion(mint,m.id,tFrac));
  } else if (f.state==='MOVE') {
    const phase=stridePhase(f,interp);
    const step=Math.floor(phase*4);
    pose=mint?[0,1,2,3][step]:[0,25,3,25][step];
    x=mint?weightShift(phase,0,0,-2,-5)-(step===3?7:0)
      :weightShift(phase,0,-3,-5,-3)-(step===2?6:0);
    tilt=1.2+1.1*Math.sin(phase*2*Math.PI);
    height=1-.012*Math.cos(phase*4*Math.PI);
    lift=(mint?[0,1,3,3][step]:[0,2,5,2][step])+1.2*(1-Math.cos(phase*4*Math.PI));
  } else if(f.kun && f.state==='AIRBORNE'){
    const fall=Math.min(1,Math.max(0,(500-f.vy)/1450));
    pose=13;tilt=-15-54*fall;x=-5-15*fall; lift=-18*fall;
  } else if(f.kun && f.state==='WAKEUP'){
    pose=tFrac<4?14:tFrac<9?31:tFrac<13?5:4;
    const push=Math.sin(Math.PI*Math.max(0,Math.min(1,(tFrac-4)/12)));
    tilt=9*push;lift=3*push;height=.92+.08*Math.min(1,tFrac/12);
  } else if (f.state==='KO'||f.state==='KNOCKDOWN') pose=14;
  else if (f.state==='WAKEUP') { pose=tPose<5?14:tPose<8?(mint?23:31):tPose<11?5:4; height=tPose<5?.92:1.04; }
  else if (f.state==='HITSTUN'||f.state==='AIRBORNE') {
    pose=13; x=-7*Math.exp(-tFrac/5); tilt=-13*Math.exp(-tFrac/6); height=1+.06*Math.exp(-tFrac/4);
  } else height=1+.018*Math.sin(timeFrac*.095);

  // 严格每逻辑帧推进一次阻尼器，并在 120Hz 亚帧间做单调线性插值（消除 60Hz 来回回弹与重影）
  const prev=smoothState.get(f);
  if (f.state==='MOVE' || m) smoothState.delete(f);
  else if (!prev || prev.frame!==time) {
    let px=x,pl=lift,pt=tilt,ph=height;
    let cx=x,cl=lift,ct=tilt,ch=height;
    if (prev && prev.face===f.facing && time>prev.frame && time-prev.frame<5 && f.state!=='KO' && f.state!=='KNOCKDOWN') {
      const dt=time-prev.frame;
      const w=1-Math.pow(.42,dt);
      px=prev.x;pl=prev.lift;pt=prev.tilt;ph=prev.height;
      cx=px+(x-px)*w;
      cl=pl+(lift-pl)*w;
      ct=pt+(tilt-pt)*w;
      ch=ph+(height-ph)*w;
    }
    smoothState.set(f,{frame:time,prevX:px,prevLift:pl,prevTilt:pt,prevHeight:ph,x:cx,lift:cl,tilt:ct,height:ch,face:f.facing});
    x=px+(cx-px)*interp;
    lift=pl+(cl-pl)*interp;
    tilt=pt+(ct-pt)*interp;
    height=ph+(ch-ph)*interp;
  } else {
    x=prev.prevX+(prev.x-prev.prevX)*interp;
    lift=prev.prevLift+(prev.lift-prev.prevLift)*interp;
    tilt=prev.prevTilt+(prev.tilt-prev.prevTilt)*interp;
    height=prev.prevHeight+(prev.height-prev.prevHeight)*interp;
  }

  const step=links?.image.width && m ? poseAt((mint?mintSteps:kunSteps)[m.id],tFrac) : undefined;
  const special=skill?.image.width && m?.id==='SKILL2'
    ? poseAt([2,8, 4,9, 6,-1, 8,10, 12,-1, 15,11, 20,-1],tFrac) : undefined;
  const body=skillTransition(f,m,time,tFrac,{id:pose,link:step,x,lift,tilt,height});
  const joined=joinStride(f,time,interp,{...body,special},m?.hitboxes[0]?.startFrame);
  let {link,special:shot}=joined;
  ({id:pose,x,lift,tilt,height}=joined);
  if(f.kun && time-f.kun.victory>=12 && time-f.kun.victory<72){
    pose=7;tilt=4*Math.sin(time*.19);lift=2;x=0;link=undefined;shot=undefined;
  }else if(f.kun && ballAway && (f.state==='IDLE'||m?.id==='SKILL2')){
    // Wait with empty hands while the ball is in flight.
    pose=11;link=undefined;shot=undefined;tilt=6;x=8;lift=0;height=1;
  }else if(f.kun && time>=f.kun.caught && time-f.kun.caught<=18 &&
      (f.state==='IDLE'||f.state==='MOVE'||f.state==='ATTACK')){
    const age=Math.max(0,timeFrac-f.kun.caught);
    const p=catchPose(age);
    if(f.state==='IDLE'||(m?.id==='SKILL2' && f.stateFrame>age+1)){
      ({pose,x,lift,tilt,height}=p);
      link=undefined;shot=undefined;joined.art=undefined;
    }else{
      // Carry only the weight shift through a run or instant follow-up.
      const carry=f.state==='MOVE'?.55:Math.max(0,1-tFrac/4);
      x+=p.x*carry;tilt+=p.tilt*carry;height+=(p.height-1)*carry;
      joined.x=x;joined.tilt=tilt;joined.height=height;
    }
  }else if(f.kun && f.kun.idle>210 && f.state==='IDLE'){
    pose=f.kun.idle%96>72?4:12;
    tilt=9*Math.sin(time*.22);lift=4*Math.abs(Math.sin(time*.22));
  }
  const drawPose=(pVal:number,px:number,plift:number,ptilt:number,pheight:number)=>{
    const pflip=link===undefined && pVal<0;
    let pid=Math.abs(pVal);
    if (pid>=16 && !plus.image.width) pid=mint?9:5;
    const {image,ratio}=shot!==undefined?skill!:link!==undefined?links!:pid>=16?plus:base;
    const [sx,sy,w,h]=shot!==undefined?skillLinks[shot]:link!==undefined?duoLinks[link]:pid>=16?extra[pid-16]:frames[pid];
    const scale=shot!==undefined ? .36 : link!==undefined ? (mint ? .38 : .406) : pid>=16 ? .4 : .5;
    const dw=(w+6)*scale, dh=(h+6)*scale;
    c.save();
    c.imageSmoothingEnabled=true;
    c.imageSmoothingQuality=isMobileDevice ? "low" : "high";
    c.translate(px,-plift);
    c.scale((pflip?-1:1)/Math.sqrt(pheight),pheight);
    c.translate(0,-dh*.5);
    c.rotate(ptilt*Math.PI/180);
    c.drawImage(image,(sx-3)*ratio,(sy-3)*ratio,(w+6)*ratio,(h+6)*ratio,-dw/2,-dh/2+3*scale,dw,dh);
    c.restore();
  };

  c.save();
  if (f.slot===1) {
    c.strokeStyle=mint?'#f472b699':'#38bdf899';c.lineWidth=2;
    c.beginPath();c.ellipse(0,-2,26,8,0,0,Math.PI*2);c.stroke();
  }
  if((f.kun && time-f.kun.victory>=12 && time-f.kun.victory<72)||!paintGait(c,joined)) drawPose(pose,x,lift,tilt,height);
  c.restore();
}
