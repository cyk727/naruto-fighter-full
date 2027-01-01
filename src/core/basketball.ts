import { toFp } from './constants';
import type { FighterEntity, ProjectileEntity, WorldState } from './types';

export function outbound(w:WorldState,f:FighterEntity) {
  return f.kun && w.projectiles.find(p=>p.kind==='BASKETBALL' && p.ownerSlot===f.slot && !p.ballMode);
}

export function advanceBall(w:WorldState,p:ProjectileEntity) {
  const f=w.fighters[p.ownerSlot];
  const dx=f.x-p.x, dz=f.z-p.z;
  const reach=-dx*f.facing;
  if(f.kun && p.ballMode!=='fire' && f.currentMove==='SKILL1' && f.state==='ATTACK'
      && f.stateFrame>=6 && f.stateFrame<=16 && reach>=toFp(-30) && reach<=toFp(102)
      && Math.abs(dz)<=toFp(70)) {
    f.kun.fire=w.frame;
    p.ballMode='fire';
    p.facing=f.facing;
    p.vx=f.facing*toFp(24);
    p.hitsRemaining=1;
    p.remainingFrames=60;
    p.hitCooldownFrames=0;
    p.damage=1485;
    p.knockbackX=14;
    p.launchY=12;
    p.forceKnockdown=true;
  }
  if(p.ballMode==='return'){
    const span=Math.max(Math.abs(dx),Math.abs(dz)), speed=toFp(18);
    if(span<=speed){
      if(f.kun && (f.state==='IDLE'||f.state==='MOVE'||f.currentMove==='SKILL2'))
        f.kun.caught=w.frame;
      p.remainingFrames=0;
      return;
    }
    p.vx=Math.trunc(dx*speed/span);
    p.z+=Math.trunc(dz*speed/span);
    if(dx)p.facing=dx>0?1:-1;
  }
  p.x+=p.vx;
  p.remainingFrames--;
  if(p.ballMode==='fire'){p.y=toFp(22);return;}
  const phase=(150-p.remainingFrames)%12;
  p.y=Math.trunc(toFp(28)*phase*(12-phase)/36);
  if(!phase)w.events.push({type:'BALL_BOUNCE',pitch:[1,.86,1.14,.95][((150-p.remainingFrames)/12)&3]});
}
