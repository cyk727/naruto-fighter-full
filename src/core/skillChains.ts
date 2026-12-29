import { ARENA_MAX_X, ARENA_MIN_X, toFp } from './constants';
import { clampInt } from './physics';
import type { FighterEntity, MoveSlot, WorldState } from './types';

type Route = {
  to: 'SKILL1' | 'SKILL2';
  label: string;
  tip: string;
  earliest: number;
};

// The next button is always pressed by the player. Only the second cast gets
// the follow-through, with its ordinary damage, cost and cooldown.
export const chains: Record<string,Route> = {
  shiqi_young: {to:'SKILL2',label:'追刀',earliest:15,tip:'1技掷刃 → 2技追刀。拾刀后点普攻瞬刺，也可留招 5 秒。命中回手时不追人。'},
  goudie_puppy: {to:'SKILL1',label:'合围',earliest:12,tip:'2技缠住对手 → 1技合围，两只小狗收窄冲锋路线，夹击被缠住的目标。'},
  waigua_puppy: {to:'SKILL2',label:'疾冰',earliest:6,tip:'1技开外挂 → 2技疾冰，冰雾飞得更快、更远。'},
  wanzi_puppy: {to:'SKILL1',label:'滚压',earliest:12,tip:'2技缠住对手 → 1技滚压，雪球贴近出手，减速碾压。'},
  haha_puppy: {to:'SKILL2',label:'追扑',earliest:16,tip:'1技吐口水 → 2技追扑，借前冲多扑一段。扑空仍可接扫尾。'},
  gouye_puppy: {to:'SKILL2',label:'滚扑',earliest:11,tip:'1技滚撞命中 → 提前按 2 技，收球后顺势前扑抓取。'},
  goujun_bear: {to:'SKILL1',label:'反吸',earliest:4,tip:'2技格挡成功 → 立即接 1 技，转向对手用帽子反吸。'},
  naiwa_frog: {to:'SKILL1',label:'反弹',earliest:11,tip:'2技长舌拉中 → 提前接 1 技，用肚皮把拉回的对手弹飞。'},
  xiaoheizi_kun: {to:'SKILL1',label:'跟球',earliest:16,tip:'2技出球后接1技，撞球打出火焰重击。再按2技可召回普通球。'},
  bohe_cat: {to:'SKILL2',label:'回旋',earliest:14,tip:'1技冲锋命中 → 2技回旋，转向对手起旋，之后仍可用摇杆控制。'},
  sikong_thunder: {to:'SKILL2',label:'回雷',earliest:11,tip:'1技突进命中 → 2技回雷，穿过对手后转身发射雷球。'},
  jingen: {to:'SKILL1', label:'双镰', earliest:9, tip:'近身留影 → 三段斩夹击，最多回2豆。也可换影 → 勾月 → 挑月。'},
  maodie:{to:'SKILL1',label:'追哈',earliest:22,tip:'护碗成功后接1技，挥爪后立即哈气。'},
  taidi_panda: {to:'SKILL2',label:'踏竹',earliest:14,tip:'1技竹牢困住对手 → 2技踏竹，向竹牢迈进再炸气。距离太远时仍需先走近。'},
  ck_sword: {to:'SKILL1',label:'剑起御空',earliest:12,tip:'常态2技劈出剑气 → 接1技御剑环身，瞬开御剑态（御剑下2技变远程大剑气冲锋，奥义变无后摇四剑阵！）。'},
  goudie_adult: {to:'SKILL2',label:'折返乱舞',earliest:16,tip:'1技折返突袭命中 → 提前按2技，收招瞬接狂岚乱舞紧咬追击。'},
  goudie_prince: {to:'SKILL1',label:'剑痕御剑',earliest:13,tip:'2技镇地剑痕出手 → 提前接1技三剑护驾，极速积攒3层龙纹强化并平A连射飞剑！'},
};

export function bladeDestination(w:WorldState, f:FighterEntity){
  if(!f.weaponDropped || f.ninjaId!=='shiqi_young')return;
  const knife=w.projectiles.find(p=>p.isWeaponThrow && p.ownerSlot===f.slot && !p.hasHitAnyTarget);
  const target=knife ? {
    x:clampInt(knife.x+knife.vx*knife.remainingFrames,ARENA_MIN_X,ARENA_MAX_X),z:knife.z,
  }:w.groundItems.find(d=>d.ownerSlot===f.slot && d.remainingFrames>0);
  if(target && Math.abs(target.x-f.x)<=toFp(440) && Math.abs(target.z-f.z)<=toFp(110))return target;
}

export function readyLink(w:WorldState,f:FighterEntity,enemy:FighterEntity=w.fighters[1-f.slot]):Route|undefined{
  const route=chains[f.ninjaId];
  if(!route || (route.to==='SKILL1' ? f.skill1CooldownFrames : f.skill2CooldownFrames || f.skill2Stage2Frames))return;
  if(f.ninjaId==='jingen'){
    const free=f.state==='IDLE'||f.state==='MOVE';
    const chain=f.state==='ATTACK' && (f.currentMove==='SKILL2'||f.currentMove?.startsWith('A'));
    return f.jingen && f.jingen.life>0 && (free||chain) ? route : undefined;
  }
  if(f.ninjaId==='shiqi_young'){
    if((f.state==='MOVE'||f.state==='IDLE'||(f.state==='ATTACK' && f.currentMove==='SKILL1')) &&
        bladeDestination(w,f))return route;
    return;
  }
  if(f.state!=='ATTACK'||(f.currentMove!==(route.to==='SKILL1'?'SKILL2':'SKILL1') && !(f.ninjaId==='goudie_prince' && f.currentMove==='SKILL2_B')))return;
  switch(f.ninjaId){
    case 'goudie_puppy': case 'wanzi_puppy':
      return enemy.grabbedByTailFrames>0 && f.moveHitIds.length ? route : undefined;
    case 'maodie': case 'goujun_bear':return f.moveGrantedGuardChakra ? route : undefined;
    case 'taidi_panda':return enemy.bambooTrapFrames>0 ? route : undefined;
    case 'haha_puppy': case 'xiaoheizi_kun':return f.stateFrame>=15 ? route : undefined;
    case 'waigua_puppy':return route;
    case 'ck_sword':return f.stateFrame>=11 ? route : undefined;
    case 'goudie_prince':return f.stateFrame>=10 ? route : undefined;
    default:return f.moveHitIds.length && (enemy.state==='HITSTUN'||enemy.state==='AIRBORNE') ? route : undefined;
  }
}

export function beginLink(w:WorldState,f:FighterEntity,enemy:FighterEntity,next:MoveSlot){
  const link=next==='SKILL1'||next==='SKILL2' ? readyLink(w,f,enemy) : undefined;
  f.linkedSkill=!!link && next===link.to;
  if(!link || !f.linkedSkill)return;
  const target=f.ninjaId==='shiqi_young'?bladeDestination(w,f):enemy;
  if(target && target.x!==f.x &&
     ['shiqi_young','gouye_puppy','goujun_bear','bohe_cat','sikong_thunder','taidi_panda','goudie_adult'].includes(f.ninjaId)){
    f.facing=target.x>f.x?1:-1;
  }
  w.events.push({type:'SKILL_LINK',slot:f.slot,x:f.x,z:f.z,label:link.label});
}

// Run after normal footwork. Never move the enemy or teleport the caster.
export function stepLink(w:WorldState,f:FighterEntity,enemy:FighterEntity){
  const t=f.stateFrame;
  if(!f.linkedSkill || f.state!=='ATTACK')return;
  switch(f.ninjaId){
    case 'shiqi_young':{
      if(t<2 || t>24)return;
      const blade=bladeDestination(w,f);
      if(!blade){
        // A hit returned the knife, or the normal pickup ran last tick.
        // Cancel later dash pulses, but release the stick during recovery.
        if(t<22)f.vx=f.vz=0;
        return;
      }
      const dx=blade.x-f.x, dz=blade.z-f.z;
      const speed=toFp(t===2?8:t===3?14:19);
      f.vx=clampInt(dx,-speed,speed);
      f.vz=clampInt(dz,-toFp(5),toFp(5));
      break;
    }
    case 'taidi_panda':
      if(t>=1 && t<=5 && enemy.bambooTrapFrames>0){
        const gap=(enemy.x-f.x)*f.facing;
        f.vx=f.facing*clampInt(gap-toFp(70),0,toFp(15));
      }else if(t===6)f.vx=0;
      break;
    case 'haha_puppy': case 'xiaoheizi_kun':
      if(t>=1 && t<=3 && (enemy.x-f.x)*f.facing>toFp(115))f.vx=f.facing*toFp(11);
      break;
  }
}
