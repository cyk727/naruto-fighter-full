import { expect,it } from 'vitest';
import { listNinjas, getNinjaConfig } from '../src/content/registry';
import { createInitialWorld, stepWorld, InputBit as B, toFp } from '../src/core';
import { chains, readyLink } from '../src/core/skillChains';

const boy=getNinjaConfig('shiqi_young');
function match(id=boy.id,dx=650){
  const cfg=getNinjaConfig(id);
  const w=createInitialWorld(cfg,boy);
  const [a,b]=w.fighters;
  a.x=toFp(300);b.x=a.x+toFp(dx);
  const step=(p1=0,p2=0)=>stepWorld(w,{p1,p2},[cfg,boy]);
  return {a,b,w,step};
}

it.each(listNinjas().filter(c=>c.id!=='prototype'))('$id can buffer its linked skill once',cfg=>{
  const {a,w,step}=match(cfg.id,cfg.id===boy.id?650:75);
  const route=chains[cfg.id];
  const first=route.to==='SKILL2'?B.SKILL1:B.SKILL2;
  const second=first===B.SKILL1?B.SKILL2:B.SKILL1;
  const events=[];
  for(let t=0;t<80;t++){
    step(t===0?first:t===5?second:0,t===0 && ['maodie','goujun_bear'].includes(cfg.id)?B.ATTACK:0);
    for(const e of w.events)if(e.type==='SKILL_LINK'){
      events.push(e.label);
      expect(a.currentMove).toBe(route.to);
      expect(a.linkedSkill).toBe(true);
      if(a.jingen){expect(a.jingen.stage).toBe(1);expect(a.skill1CooldownFrames).toBe(0);}
      else expect(a.skill1CooldownFrames).toBeGreaterThan(0);
      expect(a.skill2CooldownFrames).toBeGreaterThan(0);
    }
  }
  expect(events).toEqual([route.label]);
});

it.each([5,23,43])('chases a missed throw from either side on tick %i, then waits for A',when=>{
  for(const dir of [-1,1] as const){
    const {a,b,w,step}=match();
    a.x=toFp(700);b.x=toFp(700-500*dir);a.facing=dir;
    let pickups=0;
    for(let t=0;t<when+40;t++){
      const prev=a.x;
      step(t===0?B.SKILL1:t===when?B.SKILL2:0);
      expect(Math.abs(a.x-prev)).toBeLessThanOrEqual(toFp(19));
      pickups+=w.events.filter(e=>e.type==='WEAPON_PICKUP').length;
      expect(a.currentMove).not.toBe('A_EMPOWERED');
    }
    expect(pickups).toBe(1);
    expect(a.empoweredBasicFrames).toBeGreaterThan(0);
    expect(w.groundItems).toHaveLength(0);
    step(B.ATTACK);
    expect(a.currentMove).toBe('A_EMPOWERED');
    expect(a.empoweredBasicFrames).toBe(0);
  }
});

it('does not chase a hit, give a free buff or bypass cooldown',()=>{
  const {a,w,step}=match(boy.id,85);
  step(B.SKILL1);
  for(let i=0;i<36;i++)step();
  expect(a.weaponDropped).toBe(false);
  expect(readyLink(w,a)).toBeUndefined();
  step(B.SKILL2);
  expect(a.linkedSkill).toBe(false);
  expect(a.empoweredBasicFrames).toBe(0);
  const other=match();
  other.a.skill2CooldownFrames=140;
  other.step(B.SKILL1);
  for(let i=0;i<50;i++){
    other.step(i===11?B.SKILL2:0);
    expect(readyLink(other.w,other.a)).toBeUndefined();
  }
  expect(other.w.groundItems.length).toBe(1);
});
it('requires a successful guard, grab or hit for conditional routes',()=>{
  for(const id of ['goujun_bear','wanzi_puppy','goudie_puppy','naiwa_frog','taidi_panda','bohe_cat','sikong_thunder','gouye_puppy']){
    const {step,w}=match(id,950);
    const first=chains[id].to==='SKILL2'?B.SKILL1:B.SKILL2;
    for(let t=0;t<60;t++){
      step(t===0?first:t===5?(first===B.SKILL1?B.SKILL2:B.SKILL1):0);
      expect(w.events.some(e=>e.type==='SKILL_LINK'),id).toBe(false);
    }
  }
});

it('spawns projectiles before linking for haha_puppy and xiaoheizi_kun',()=>{
  for(const [id,first,second,kind] of [
    ['haha_puppy',B.SKILL1,B.SKILL2,'DROOL_SHOT'],
    ['xiaoheizi_kun',B.SKILL2,B.SKILL1,'BASKETBALL'],
  ] as const){
    const {step,w}=match(id,220);
    let spawned=false, linked=false;
    for(let t=0;t<45;t++){
      step(t===0?first:t===5?second:0);
      if(w.projectiles.some(p=>p.kind===kind)) spawned=true;
      if(w.events.some(e=>e.type==='SKILL_LINK')) linked=true;
    }
    expect(spawned,`${id} should spawn ${kind} before linking`).toBe(true);
    expect(linked,`${id} should still trigger SKILL_LINK`).toBe(true);
  }
});
