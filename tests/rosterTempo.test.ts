import { describe, expect, it } from 'vitest';
import { drawingMove, drawingFrame } from '../src/content/attackTempo';
import { listNinjas } from '../src/content/registry';
import { createInitialWorld, stepWorld, InputBit, toFp, type NinjaConfig } from '../src/core';

const fighters = listNinjas().filter(c => c.id !== 'prototype');
const expected: Record<string,string> = {
  goudie_prince:'12345',
  goudie_adult:'123445',
  ck_sword:'1234',
  jingen:'1234',
  maodie:'1234',
  shiqi_young:'123', goudie_puppy:'123345', waigua_puppy:'123345', wanzi_puppy:'123345',
  haha_puppy:'1233445', gouye_puppy:'123345', goujun_bear:'12335', naiwa_frog:'1234',
  xiaoheizi_kun:'1234', bohe_cat:'1234', sikong_thunder:'1234',
};

describe.each(fighters.filter(c => expected[c.id]))('$id pacing', cfg => {
  it('keeps contact and effect clocks aligned at 120 Hz', () => {
    for (const move of Object.values(cfg.moves)) {
      const source = drawingMove(move);
      if (move.id === 'ULTIMATE') expect(move.totalFrames).toBeGreaterThan(source.totalFrames);
      const delay = (['SPIT_DROOL','PUSH_SNOWBALL','ICE_BREATH','BASKETBALL_THROW','THUNDER_ORB_CAST'].includes(move.visualStyle ?? '') || (cfg.id === 'goudie_puppy' && move.id === 'SKILL1')) ? 6 : 0;
      expect(move.cancelWindow?.startFrame).toBe(source.cancelWindow && source.cancelWindow.startFrame + delay);
      for (let i=0; i<move.hitboxes.length; ++i) {
        expect(drawingFrame(move,move.hitboxes[i].startFrame)).toBe(source.hitboxes[i].startFrame);
      }
      let last = 0;
      for (let t=.5; t<=move.totalFrames; t+=.5) {
        const current = drawingFrame(move,t);
        if (!(current > last && current-last <= .500001)) throw Error(move.id+' at '+t);
        last = current;
      }
      expect(last).toBe(source.totalFrames);
    }
  });

  it('connects the entire first held chain against each stationary fighter', () => {
    for (const foe of fighters) for (const gap of [45,60,80,100]) {
      const pair: [NinjaConfig,NinjaConfig] = [cfg,foe];
      const world = createInitialWorld(...pair);
      const [a,b] = world.fighters;
      b.x = a.x + toFp(gap);
      let hits = '';
      for (let t=0; t<290; t++) {
        stepWorld(world,{p1:InputBit.HOLD_ATTACK,p2:0},pair);
        if (t>4 && a.currentMove==='A1' && a.stateFrame===0) break;
        for (const event of world.events) {
          if (event.type==='HIT' && event.attackerSlot===0) hits+=a.currentMove?.[1];
        }
      }
      expect(hits,foe.id+' gap '+gap).toBe(expected[cfg.id]);
    }
  });
});