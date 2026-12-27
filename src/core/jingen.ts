import { ARENA_MIN_X, ARENA_MAX_X, ARENA_MIN_Z, ARENA_MAX_Z, FIXED_FPS, toFp } from './constants';
import { getDepthAxis, getHorizontalAxis } from './input';
import { clampInt } from './physics';
import type { FighterEntity, NinjaConfig, MoveSlot } from './types';

export const FOLLOW_UP = 72;
export const MIRROR_TIME = 5 * FIXED_FPS;
export const EXECUTION_TIME = 54;
export const isSlash = (s: MoveSlot|null) => s==='SKILL1'||s==='SKILL1_B'||s==='SKILL1_C';

export function beginMirrorAction(f:FighterEntity, foe:FighterEntity, slot:MoveSlot, bits:number) {
  const j=f.jingen!;
  j.echo=false;
  if(slot==='SKILL2'){
    const dx=getHorizontalAxis(bits), dz=getDepthAxis(bits);
    if(j.life>0){
      f.x=j.x; f.z=j.z;
      j.life=0;
      f.invulnFrames=Math.max(4,f.invulnFrames);
    } else {
      j.x=f.x; j.z=f.z; j.life=MIRROR_TIME;
      j.facing=foe.x>=j.x?1:-1;
      const distance=toFp(dx && dz ? 74 : 105);
      f.x=clampInt(f.x+(dx || (dz ? 0 : f.facing))*distance,ARENA_MIN_X,ARENA_MAX_X);
      f.z=clampInt(f.z+dz*distance,ARENA_MIN_Z,ARENA_MAX_Z);
      f.invulnFrames=Math.max(7,f.invulnFrames);
    }
    f.facing=foe.x>=f.x?1:-1;
    return;
  }
  // Snapshot the shadow's direction once per swing. A dodge can evade it.
  j.echo=j.life>0 && (isSlash(slot) || slot.startsWith('A'));
  j.facing=foe.x>=j.x?1:-1;
  if(isSlash(slot)){
    j.stage=slot==='SKILL1'?1:slot==='SKILL1_B'?2:3;
    j.window=0;
    if(j.stage===3)j.life=0;
  }
}

export function finishSlashes(f:FighterEntity,cfg:NinjaConfig){
  const j=f.jingen!;
  j.stage=0;
  j.window=0;
  f.skill1CooldownFrames=cfg.moves.SKILL1.cooldownFrames;
}

export function tickMirror(f:FighterEntity,cfg:NinjaConfig){
  const j=f.jingen!;
  if(j.life>0 && --j.life===0 && j.stage!==3) j.echo=false;
  if(f.state!=='ATTACK')j.echo=false;
  if(!j.stage)return;
  if(j.window>0){
    if(--j.window===0)finishSlashes(f,cfg);
  }else if(f.state!=='ATTACK'||!isSlash(f.currentMove)){
    // Interrupted during startup, before receiving the next cast window.
    finishSlashes(f,cfg);
  }
}

export function executionAge(f:FighterEntity,frame:number){
  const start=f.jingen?.executionAt ?? -1;
  return start<0 ? -1 : frame-start;
}
export function isExecuting(f:FighterEntity,frame:number){
  const age=executionAge(f,frame);
  return age>=0 && age<EXECUTION_TIME;
}
