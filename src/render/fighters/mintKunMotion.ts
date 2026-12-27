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
  SKILL2:[rest,[2,5,-3,0,-6,.94],[3,21,-5,0,-10,.95],[5,16,2,4,3,1],[6,9,6,9,7,1],[14,10,6,12,-6,1],[22,22,8,16,-8,1],[29,20,4,9,4,1],[32,23,2,0,0,.88],[34,5,1,0,0,.96],[37,4,0,0,0,1]],
  ULTIMATE:[rest,[3,5,-3,0,-4,.94],[5,21,-5,0,-9,.91],[7,16,0,3,0,1],[9,20,2,11,3,1.03],[10,9,4,13,6,1],[21,10,4,20,-6,1],[32,11,5,26,8,1],[44,22,6,33,-9,1.04],[54,20,2,23,4,1],[57,12,4,12,7,1],[60,23,2,0,0,.88],[62,21,1,0,0,1],[64,15,0,1,-2,1],[67,4,0,0,0,1]],
};
const kun: Tracks = {
  A1:[rest,[2,5,-4,0,-4,.96],[3,24,0,0,4,.97],[4,6,8,1,6,1],[7,25,5,0,2,1],[10,5,1,0,1,.96],[14,4,0,0,0,1]],
  A2:[rest,[2,24,-4,0,3,.98],[4,26,-2,2,-6,1],[5,25,2,3,1,1],[6,6,9,3,7,1],[10,3,7,0,3,.99],[12,24,3,0,1,.97],[15,5,0,0,0,.97],[19,4,0,0,0,1]],
  A3:[rest,[2,24,-4,0,-4,.92],[4,25,1,1,3,1],[5,10,3,2,-5,1],[6,7,7,5,-7,1.04],[10,7,5,9,4,1],[13,10,4,4,-2,1],[16,25,2,0,2,.94],[20,5,0,0,0,.96],[23,4,0,0,0,1]],
  A4:[rest,[2,24,-4,0,0,.95],[3,25,-1,0,4,.98],[5,9,3,5,-5,1],[7,28,5,10,-9,1],[9,30,12,5,5,1.04],[12,30,11,1,11,.98],[15,31,7,0,0,.91],[19,24,3,0,0,1],[22,5,0,0,0,.97],[27,4,0,0,0,1]],
  SKILL1:[rest,[2,5,-4,0,-5,.94],[4,26,-7,1,-9,1],[5,27,2,3,0,.98],[6,8,13,4,7,1],[10,8,11,2,4,.96],[12,27,10,3,3,1],[16,8,9,0,2,.98],[19,25,5,1,-3,1],[22,24,2,0,0,.96],[25,5,0,0,0,.97],[29,4,0,0,0,1]],
  SKILL2:[rest,[2,5,-3,0,-4,.94],[4,10,-6,1,-7,1],[6,28,-2,6,-6,1],[8,29,7,7,5,1.03],[11,11,9,2,7,1],[14,29,6,0,4,.96],[18,11,2,0,0,1],[22,5,0,0,-2,.96],[25,4,0,0,0,1]],
  ULTIMATE:[rest,[3,24,-4,0,-5,.94],[6,12,0,4,-8,1],[9,25,3,0,5,.95],[10,12,6,5,8,1],[14,12,-2,1,-7,.98],[17,10,-3,4,-5,1],[19,7,0,8,3,1],[22,28,2,11,-6,1],[23,30,9,4,7,1],[26,31,4,0,0,.93],[29,24,2,0,2,1],[32,6,4,3,5,1],[35,26,-6,1,-10,.95],[36,27,2,2,2,1],[37,8,15,5,8,1],[43,27,12,2,4,1],[48,8,7,0,1,.98],[51,25,3,1,-3,1],[54,15,0,4,-6,1.03],[60,15,0,0,0,1],[63,4,0,0,0,1]],
};
const turns = [9,16,17,18,19,-18,-17,-16,10,11,20];
export function sampleMotion(mint:boolean, move:MoveDef['id'], t:number) {
  const keys = (mint ? cat : kun)[move] ?? [rest];
  let i = 0;
  while (i+1 < keys.length && keys[i+1][0] <= t) i++;
  const a = keys[i], b = keys[i+1] ?? a;
  const u = (t-a[0])/Math.max(1,b[0]-a[0]);
  const q = u*u*(3-2*u);
  const mix = (n:number) => a[n]+(b[n]-a[n])*q;
  let pose = a[1], x = mix(2), lift = mix(3), tilt = mix(4), height = mix(5);
  const ult = move === 'ULTIMATE';
  // Lock one complete turn to each hit window. During hitstop t stays fixed.
  if (mint && (ult || move==='SKILL2') && i>=(ult?5:4) && i<= (ult?8:6) && b!==a) {
    const phase = u*2*Math.PI;
    pose = u===0 ? a[1] : turns[Math.floor(u*turns.length)];
    x += 5*Math.sin(phase);
    lift += 5*Math.sin(phase);
    tilt += 10*Math.sin(phase);
    height *= 1-.07*Math.cos(phase);
  }
  return {pose,x,lift,tilt,height};
}

const smoothState = new WeakMap<FighterEntity,{
  frame:number,x:number,lift:number,tilt:number,height:number,face:number,pose:number,
  ghost?:{pose:number,x:number,lift:number,tilt:number,height:number,ttl:number}
}>();

export function paintMotion(c:CanvasRenderingContext2D, base:Atlas, plus:Atlas, frames:readonly Rect[],
  f:FighterEntity, m:MoveDef|undefined, time:number, mint:boolean, interp=1) {
  if (!base.image.width) return;
  const t=f.stateFrame;
  const tFrac=t>0?Math.max(0,t-1+interp):0;
  const tPose=Math.floor(tFrac+.5);
  const timeFrac=time>0?Math.max(0,time-1+interp):time;
  let pose=4, x=0, lift=0, tilt=0, height=1;
  let afterimage=false;
  if (m && f.state==='ATTACK') {
    ({pose,x,lift,tilt,height}=sampleMotion(mint,m.id,tFrac));
    const start=m.hitboxes[0]?.startFrame??m.projectiles?.[0]?.frame??5;
    const end=m.hitboxes.at(-1)?.endFrame??start+6;
    afterimage=(m.id==='SKILL1'||m.id==='SKILL2'||m.id==='A4'||m.id==='ULTIMATE') && tPose>=start-1 && tPose<=end+1;
  } else if (f.state==='MOVE') {
    const period=mint?16:20;
    const phase=(tFrac%period)/period;
    pose=mint ? Math.floor((tPose%period)/period*4) : [0,25,1,2,2,1,25,3][Math.floor((tPose%period)/period*8)];
    lift=2.8*(1-Math.cos(phase*4*Math.PI));
    tilt=3.8*Math.sin(phase*2*Math.PI);
    height=1+.034*Math.sin(phase*4*Math.PI);
  } else if (f.state==='KO'||f.state==='KNOCKDOWN') pose=14;
  else if (f.state==='WAKEUP') { pose=tPose<5?14:tPose<8?(mint?23:31):tPose<11?5:4; height=tPose<5?.92:1.04; }
  else if (f.state==='HITSTUN'||f.state==='AIRBORNE') {
    pose=13; x=-7*Math.exp(-tFrac/5); tilt=-13*Math.exp(-tFrac/6); height=1+.06*Math.exp(-tFrac/4);
  } else height=1+.018*Math.sin(timeFrac*.095);

  // 仅在逻辑帧推进时更新平滑器，120Hz 亚帧绘制不覆写状态（消除抖动与双重重绘）
  const prev=smoothState.get(f);
  const sameFrame=prev && prev.frame===time;
  let ghost:NonNullable<ReturnType<typeof smoothState.get>>['ghost'];
  if (prev && prev.face===f.facing && time>=prev.frame && time-prev.frame<5 && f.state!=='KO' && f.state!=='KNOCKDOWN') {
    const dt=Math.max(0,time-prev.frame);
    if (!sameFrame) {
      const w=1-Math.pow(.42,dt);
      x=prev.x+(x-prev.x)*w;
      lift=prev.lift+(lift-prev.lift)*w;
      tilt=prev.tilt+(tilt-prev.tilt)*w;
      height=prev.height+(height-prev.height)*w;
    }
    ghost=prev.ghost;
    if (dt>0 && ghost) ghost=ghost.ttl>dt?{...ghost,ttl:ghost.ttl-dt}:undefined;
    if (!isMobileDevice && dt>0 && dt<=2 && prev.pose!==pose && (f.state==='ATTACK'||f.state==='MOVE')) {
      ghost={pose:prev.pose,x:prev.x,lift:prev.lift,tilt:prev.tilt,height:prev.height,ttl:2};
    }
  }
  if (!sameFrame) {
    smoothState.set(f,{frame:time,x,lift,tilt,height,face:f.facing,pose,ghost});
  }

  const drawPose=(pVal:number,px:number,plift:number,ptilt:number,pheight:number)=>{
    const pflip=pVal<0;
    let pid=Math.abs(pVal);
    if (pid>=16 && !plus.image.width) pid=mint?9:5;
    const {image,ratio}=pid>=16?plus:base;
    const [sx,sy,w,h]=pid>=16?extra[pid-16]:frames[pid];
    const scale=pid>=16 ? .4 : .5;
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
  if (ghost) {
    c.save();
    c.globalAlpha*=ghost.ttl===2?.24:.11;
    drawPose(ghost.pose,ghost.x,ghost.lift,ghost.tilt,ghost.height);
    c.restore();
  }
  if (afterimage) {
    c.save();
    c.globalAlpha*=.16;
    drawPose(pose,x-32,lift,tilt,height);
    c.globalAlpha*=1.85;
    drawPose(pose,x-15,lift,tilt,height);
    c.restore();
  }
  drawPose(pose,x,lift,tilt,height);
  c.restore();
}
