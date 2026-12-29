import type {FighterEntity, MoveDef} from '../../core/types';
import {weightShift} from '../stride';

// The passing pose and the stretched stride share a continuous hip trajectory.
// Offset the shorter flight drawing without stretching the legs.
export function huskyStride(phase:number, prince:boolean){
  const wave=Math.cos(phase*4*Math.PI);
  const pose=phase<.22?0:phase<.49?1:phase<.73?2:3;
  return {pose,x:weightShift(phase,-1,1.6,.4,-1.1) + [0,2,-4,-10][pose],
    lift:1.8-1.55*wave+(pose===3?4.8:0),
    tilt:(prince?0.5:1.5)-wave*.85,height:1-wave*.008};
}

type Pose={id:number,x:number,lift:number,tilt:number,height:number};
type Hand={frame:number,face:number,key:string,last:Pose,from?:Pose,start:number};
const history=new WeakMap<FighterEntity,Hand>();
// Preserve momentum across combo cancels and recovery. Sample the same curve
// for each subframe without advancing the simulation or painting a second body.
export function handoff(f:FighterEntity,m:MoveDef|undefined,time:number,alpha:number,p:Pose){
  if(f.state!=='ATTACK'&&f.state!=='IDLE'&&f.state!=='MOVE'){history.delete(f);return p}
  const key=m?.id??f.state;
  let h=history.get(f);
  if(!h||h.key!==key||h.face!==f.facing||time<h.frame||time-h.frame>2){
    const link=h&&time>=h.frame&&time-h.frame<=2&&h.face===f.facing&&h.key!==key&&
      key!=='MOVE'&&h.key!=='MOVE'&&!key.startsWith('SKILL')&&(!m||f.stateFrame<=2);
    h={key,frame:time,start:time,face:f.facing,last:p,from:link?h?.last:undefined};
    history.set(f,h);
  }
  h.frame=time;
  const a=h.from;
  const u=Math.max(0,(time-h.start+alpha)/(m?Math.min(5,m.hitboxes[0]?.startFrame??4):6));
  if(!a||u>=1){h.from=undefined;h.last=p;return p}
  const q=u*u*(3-2*u);
  const mix=(x:number,y:number)=>x+(y-x)*q;
  return h.last={id:q<.22?a.id:p.id,x:mix(a.x,p.x),lift:mix(a.lift,p.lift),tilt:mix(a.tilt,p.tilt),height:mix(a.height,p.height)};
}
