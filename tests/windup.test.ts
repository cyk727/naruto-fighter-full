import { describe, it, expect } from 'vitest';
import { createInitialWorld, stepWorld, computeWorldHash, InputBit, SCROLL_LIST, type NinjaConfig } from '../src/core';
import { getNinjaConfig } from '../src/content/registry';
import { drawingFrame } from '../src/content/attackTempo';

const pair: [NinjaConfig,NinjaConfig] = [getNinjaConfig('shiqi_young'),getNinjaConfig('goudie_puppy')];
describe('Scroll startup', () => {
  for (const def of SCROLL_LIST) it(def.id + ' releases once after nine ticks', () => {
    const w = createInitialWorld(...pair, [def.id,'SUPER_ARMOR']);
    const f = w.fighters[0];
    for (let t=0; t<=14; t++) {
      stepWorld(w, {p1:InputBit.SCROLL,p2:0},pair);
      expect(w.events.filter(e=>e.type==='SCROLL_CAST')).toHaveLength(t===9 ? 1 : 0);
      if(t<9) {
        expect(f.scrollCooldownFrames).toBe(0);
        expect(f.scrollWindupFrames).toBe(9-t);
        expect(f.scrollArmorFrames).toBe(0);
        expect(w.fighters[1].hp).toBe(pair[1].maxHp);
      }
      if(t===9) expect(f.scrollCooldownFrames).toBe(def.cooldownFrames);
    }
  });
  it('includes startup in state hash and cancels on stun without spending cooldown',()=>{
    const w=createInitialWorld(...pair);
    const f=w.fighters[0];
    stepWorld(w,{p1:InputBit.SCROLL,p2:0},pair);
    const h=computeWorldHash(w);
    f.scrollWindupFrames--;
    expect(computeWorldHash(w)).not.toBe(h);
    f.state='HITSTUN';
    f.hitstunFrames=15;
    for(let i=0;i<20;i++) stepWorld(w,{p1:0,p2:0},pair);
    expect(f.scrollWindupFrames).toBe(0);
    expect(f.scrollCooldownFrames).toBe(0);
    expect(f.scrollArmorFrames).toBe(0);
  });
});
for(const [id,slot] of [['haha_puppy','SKILL1'],['wanzi_puppy','SKILL1'],['waigua_puppy','SKILL2'],['xiaoheizi_kun','SKILL2'],['sikong_thunder','SKILL2']] as const) {
  it(id+' releases at frame 14 in sync with the drawing',()=>{
    const fighters:[NinjaConfig,NinjaConfig]=[getNinjaConfig(id),pair[0]];
    const w=createInitialWorld(...fighters);
    const move=fighters[0].moves[slot];
    expect(drawingFrame(move,14)).toBe(8);
    for(let t=0;t<=14;t++){
      stepWorld(w,{p1:t===0 ? (slot==='SKILL1' ? InputBit.SKILL1 : InputBit.SKILL2) : 0,p2:0},fighters);
      expect(w.projectiles).toHaveLength(t===14?1:0);
    }
  });
}
it('goudie_puppy twin puppies release at frames 14 and 16 in sync with the drawing',()=>{
  const fighters:[NinjaConfig,NinjaConfig]=[getNinjaConfig('goudie_puppy'),pair[0]];
  const w=createInitialWorld(...fighters);
  const move=fighters[0].moves.SKILL1;
  expect(drawingFrame(move,16)).toBe(10);
  for(let t=0;t<=16;t++){
    stepWorld(w,{p1:t===0 ? InputBit.SKILL1 : 0,p2:0},fighters);
    expect(w.projectiles).toHaveLength(t<14?0:t<16?1:2);
  }
});
