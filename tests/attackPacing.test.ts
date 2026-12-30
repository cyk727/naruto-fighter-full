import { impactPush } from '../src/core/spacing';
import { drawingMove, drawingFrame } from '../src/content/attackTempo';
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
      for (let t=0;t<first+6+(cfg.moves.A1.autoLinkDelay ?? 3);t++) {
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
  it('delays whiffed manual chains by six ticks but preserves skill cancels', () => {
    for (const [key, move] of [[B.ATTACK,'A2'],[B.SKILL1,'SKILL1'],[B.SKILL2,'SKILL2']] as const) {
      const {f,tick}=duel(cfg);
      const wait = first + (key === B.ATTACK ? 6 + (cfg.moves.A1.normalLinkDelay ?? 0) : 0);
      for (let t=0;t<wait;t++) tick(B.HOLD_ATTACK);
      tick(B.HOLD_ATTACK | key);
      expect(f.currentMove).toBe(move);
    }
  });
  it('keeps the original A1 hit-confirm timing at close range', () => {
    const pair: [NinjaConfig,NinjaConfig] = [cfg,getNinjaConfig('shiqi_young')];
    const w=createInitialWorld(...pair);
    const [a,b]=w.fighters;
    b.x=a.x+toFp(60);
    const due=first+(cfg.moves.A1.autoLinkDelay ?? 3);
    for(let i=0;i<90;i++){
      const prior=a.stateFrame;
      const connected=a.moveHitIds.length>0;
      stepWorld(w,{p1:B.HOLD_ATTACK,p2:0},pair);
      if(a.currentMove==='A2'){
        expect(connected).toBe(true);
        expect(prior+1).toBe(due);
        return;
      }
    }
    throw Error('No A2 on hit');
  });
  it('holds a missed opener six extra ticks and restores full movement', () => {
    const {f,tick}=duel(cfg);
    tick(B.ATTACK);
    for(let i=1;i<cfg.moves.A1.totalFrames+6;i++) tick(0);
    expect(f.currentMove).toBe('A1');
    tick(B.LEFT);
    expect(f.state).toBe('MOVE');
    expect(f.vx).toBe(-Math.trunc(toFp(cfg.moveSpeedX)*115/100));
    tick(B.DOWN);
    expect(f.vz).toBe(Math.trunc(toFp(cfg.moveSpeedZ)*115/100));
  });
  it('adds eight ticks to the last normal without doubling on a miss', () => {
    const {f,tick}=duel(cfg);
    const end = cfg.moves.A5 ?? cfg.moves.A4 ?? cfg.moves.A3!;
    for(let i=0;i<320 && f.currentMove!==end.id;i++) tick(B.HOLD_ATTACK);
    expect(f.currentMove).toBe(end.id);
    expect(drawingFrame(end,end.totalFrames+7)).toBe(drawingMove(end).totalFrames);
    expect(impactPush(end,end.hitboxes.at(-1)!)).toBeCloseTo(drawingMove(end).hitboxes.at(-1)!.knockbackX*1.15);
    expect(impactPush(cfg.moves.A1,cfg.moves.A1.hitboxes[0])).toBe(drawingMove(cfg.moves.A1).hitboxes[0].knockbackX);
    for(let i=1;i<end.totalFrames+8;i++) tick(0);
    expect(f.currentMove).toBe(end.id);
    tick(0);
    expect(f.state).toBe('IDLE');
  });
  it('leaves four ticks between rounds of held attacks without blocking movement', () => {
    const {f,tick}=duel(cfg);
    for (let i=0;i<320 && !f.autoRepeatDelay;i++) tick(B.HOLD_ATTACK);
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
