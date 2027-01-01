import { describe, expect, it } from 'vitest';
import { getNinjaConfig } from '../src/content/registry';
import { createInitialWorld, stepWorld, InputBit, toFp } from '../src/core';
import { sampleMotion } from '../src/render/fighters/mintKunMotion';
import { sampleSikongMotion } from '../src/render/fighters/sikong';

describe('薄荷与小黑子的动作衔接', () => {
  it.each(['bohe_cat','xiaoheizi_kun'])('%s 每帧有有效姿势，收招回到待机', id => {
    const mint = id === 'bohe_cat';
    const extra = new Set<number>();
    for (const move of Object.values(getNinjaConfig(id).moves)) {
      if (!move) continue;
      for (let t=0;t<move.totalFrames;t++) {
        const sample = sampleMotion(mint,move.id,t);
        expect(Object.values(sample).every(Number.isFinite)).toBe(true);
        const frame = Math.abs(sample.pose);
        if (frame >= 16) extra.add(frame);
        if (t === move.totalFrames-1) expect(frame).toBe(4);
      }
    }
    expect([...extra].sort((a,b)=>a-b)).toEqual(Array.from({length:8},(_,i)=>(mint?16:24)+i));
  });

  it.each([
    ['bohe_cat', InputBit.SKILL2, 105, 3],
    ['bohe_cat', InputBit.ULTIMATE, 160, 4],
    ['xiaoheizi_kun', InputBit.ULTIMATE, 100, 4],
    ['xiaoheizi_kun', InputBit.SKILL1, 90, 1],
  ] as const)('%s 招式 %i 仅最后一次命中触发重击', (id,bit,distance,hits) => {
    const pair: [ReturnType<typeof getNinjaConfig>, ReturnType<typeof getNinjaConfig>] =
      [getNinjaConfig(id),getNinjaConfig('shiqi_young')];
    const world = createInitialWorld(...pair);
    world.fighters[0].chakra=4;
    world.fighters[1].x=world.fighters[0].x+toFp(distance);
    const accents:boolean[]=[];
    for(let i=0;i<220;i++){
      stepWorld(world,{p1:i?InputBit.NONE:bit,p2:InputBit.NONE},pair);
      for(const event of world.events) if(event.type==='HIT') accents.push(!!event.heavyContact);
    }
    expect(accents).toEqual([...Array(hits-1).fill(false),true]);
  });

  it('牢大（雷霆之王）每帧关键帧曲线有效且收招平滑回到待机', () => {
    for (const move of Object.values(getNinjaConfig('sikong_thunder').moves)) {
      if (!move) continue;
      for (let t = 0; t < move.totalFrames; t++) {
        const sample = sampleSikongMotion(move.id, t);
        expect(Object.values(sample).every(Number.isFinite)).toBe(true);
        if (t === move.totalFrames - 1) expect(sample.pose).toBe(4);
      }
    }
  });
});
