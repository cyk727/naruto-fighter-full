import type { FighterEntity } from '../core/types';

import { gaitPose, strideLength, type Body as Pose } from './gait';

type Snapshot = Pick<FighterEntity,'x'|'z'|'ninjaId'>;
type Step = { from:number, to:number, frame:number, paused:number, blocked:number };
const steps=new WeakMap<FighterEntity,Step>();
// Only measure resolved ground travel. Idling, hitstop and pushing into
// the wall should not advance the foot cycle. Never write simulation data.
export function advanceStride(f:FighterEntity, prev:Snapshot|null, frame:number, frozen=false){
  if(!prev || prev.ninjaId!==f.ninjaId){
    steps.delete(f);
    handoffs.delete(f);
    return;
  }
  const last=steps.get(f);
  if(last?.frame===frame)return;
  const from=last && last.frame===frame-1 ? last.to%1 : 0;
  if(f.state!=='MOVE'){
    // Keep the planted foot through a combo or a very short thumb reversal.
    const paused=(last?.paused??0)+1;
    if(last && (f.state==='ATTACK' || (f.state==='IDLE' && paused<=4)))
      steps.set(f,{from,to:from,frame,paused,blocked:0});
    else steps.delete(f);
    return;
  }
  const travel=Math.hypot(f.x-prev.x,(f.z-prev.z)*1.5)/100;
  const blocked=frozen?(last?.blocked??0):travel===0?(last?.blocked??0)+1:0;
  // Limit cadence under speed buffs without throttling actual movement.
  const delta=!frozen && travel<18?Math.min(.065,travel/strideLength(f.ninjaId)):0;
  steps.set(f,{from,to:from+delta,frame,paused:0,blocked});
}
export function stridePhase(f:FighterEntity,alpha:number){
  const s=steps.get(f);
  return s && !s.paused?(s.from+(s.to-s.from)*alpha)%1:0;
}

// Ease the pelvis through contact, passing, push-off and flight. Sprite crop
// compensation stays attached to its drawing, never interpolated as travel.
export function weightShift(phase:number,a:number,b:number,c:number,d:number){
  const p=phase*4, i=Math.floor(p), u=p-i;
  const start=i===0?a:i===1?b:i===2?c:d;
  const end=i===0?b:i===1?c:i===2?d:a;
  return start+(end-start)*u*u*(3-2*u);
}

type Handoff={key:string; frame:number; start:number; last:Pose; from?:Pose};
const handoffs=new WeakMap<FighterEntity,Handoff>();

// Blend only local body motion. World position, facing and attack events
// follow the current input immediately. Never cross-fade two silhouettes.
export function joinStride(f:FighterEntity,frame:number,alpha:number,target:Pose,contact=4):Pose{
  const braced=f.state==='MOVE' && (steps.get(f)?.blocked??0)>=3;
  const moving=f.state==='MOVE' && !braced;
  if(moving)target=gaitPose(f,stridePhase(f,alpha),target);
  if(braced){
    const low=f.ninjaId==='goujun_bear'||f.ninjaId==='naiwa_frog';
    target={id:low?0:f.weaponDropped?12:4,x:0,lift:0,tilt:0,height:1};
  }
  if(!moving && !braced && f.state!=='IDLE' && f.state!=='ATTACK'){
    handoffs.delete(f);
    return target;
  }
  const key=braced?'IDLE':f.currentMove??f.state;
  let h=handoffs.get(f);
  if(!h || h.key!==key || frame<h.frame || frame-h.frame>2){
    const linked=h && frame>=h.frame && frame-h.frame<=2 && h.key!==key &&
      (moving || h.key==='MOVE') && key!=='ULTIMATE' && h.key!=='ULTIMATE';
    h={key,frame,start:frame,last:target,from:linked?h?.last:undefined};
    handoffs.set(f,h);
  }
  h.frame=frame;
  const age=frame-h.start+alpha;
  const duration=moving?5:Math.min(4,contact);
  const from=h.from;
  if(!from || age>=duration){
    h.from=undefined;
    return h.last=target;
  }
  const u=age/duration, q=u*u*(3-2*u);
  const mix=(a:number,b:number)=>a+(b-a)*q;
  // A crouched running drawing can be much shorter than a standing one.
  // Plant the feet, absorb part of the height change in the knees and carry
  // the remainder at the crown. Avoid sinking the feet below the floor.
  const pose=age<Math.min(duration*.45,2) ? from : target;
  let height=mix(from.height,target.height)-.012*Math.sin(Math.PI*u);
  let lift=mix(from.lift,target.lift);
  if(from.span && target.span && pose.span){
    const top=mix(from.span*from.height+from.lift,target.span*target.height+target.lift);
    const delta=top-pose.span*height-lift;
    height+=Math.max(-.095,Math.min(.065,delta/pose.span));
    lift=Math.max(0,Math.min(lift+18,top-pose.span*height));
  }
  return h.last={
    id:pose.id,art:pose.art,link:pose.link,special:pose.special,span:pose.span,
    x:mix(from.x,target.x),lift,tilt:mix(from.tilt,target.tilt),height
  };
}
