import { describe, expect, it } from 'vitest';
import { listNinjas, getNinjaConfig } from '../src/content/registry';
import { createInitialWorld, stepWorld, InputBit as B, toFp, type NinjaConfig } from '../src/core';
import { sampleMotion } from '../src/render/fighters/mintKunMotion';

function duel(cfg: NinjaConfig) {
  const pair: [NinjaConfig,NinjaConfig] = [cfg,getNinjaConfig('shiqi_young')];
  const world = createInitialWorld(...pair);
  const [f, foe] = world.fighters;
  f.x = toFp(140);
  foe.x = toFp(1300);
  return {f, tick: (p1: number) => stepWorld(world, {p1, p2: 0}, pair)};
}

describe.each(listNinjas().filter(c => c.id !== 'prototype'))('$id automatic attack cadence', cfg => {
  const first = cfg.moves.A1.cancelWindow!.startFrame;
  it('delays the held follow-up but never queues it on release', () => {
    for (const release of [false,true]) {
      const {f,tick} = duel(cfg);
      for (let t=0;t<first+(cfg.moves.A1.autoLinkDelay ?? 3);t++) {
        tick(B.HOLD_ATTACK);
        expect(f.currentMove).toBe('A1');
      }
      tick(release ? 0 : B.HOLD_ATTACK);
      expect(f.currentMove).toBe(release ? 'A1' : 'A2');
      if (release) {
        for (let i=0;i<20;i++) tick(0);
        expect(f.state).toBe('IDLE');
      }
    }
  });
  it('respects manual taps (with normal link pacing) and both skill cancels at the original window', () => {
    for (const [key, move] of [[B.ATTACK,'A2'],[B.SKILL1,'SKILL1'],[B.SKILL2,'SKILL2']] as const) {
      const {f,tick}=duel(cfg);
      const wait = first + (key === B.ATTACK ? (cfg.moves.A1.normalLinkDelay ?? 0) : 0);
      for (let t=0;t<wait;t++) tick(B.HOLD_ATTACK);
      tick(B.HOLD_ATTACK | key);
      expect(f.currentMove).toBe(move);
    }
  });
  it('leaves four ticks between rounds of held attacks without blocking movement', () => {
    const {f,tick}=duel(cfg);
    for (let i=0;i<240 && !f.autoRepeatDelay;i++) tick(B.HOLD_ATTACK);
    expect(f.autoRepeatDelay).toBe(4);
    const start=f.z;
    for (let i=0;i<3;i++) {
      tick(B.HOLD_ATTACK | B.DOWN);
      expect(f.state).toBe('MOVE');
    }
    expect(f.z).toBeGreaterThan(start);
    tick(B.HOLD_ATTACK);
    expect(f.currentMove).toBe('A1');
  });
});

it('uses the same spin silhouettes at 60 and 120 Hz', () => {
  for(const [move, start, end, count] of [['SKILL2',6,29,6],['ULTIMATE',10,54,16]] as const){
    for (const step of [1,0.5]){
      const poses:number[]=[];
      for(let t=start;t<end;t+=step){
        const pose=sampleMotion(true,move,t).pose;
        if(poses.at(-1)!==pose)poses.push(pose);
      }
      expect(poses.length).toBe(count);
    }
  }
});
