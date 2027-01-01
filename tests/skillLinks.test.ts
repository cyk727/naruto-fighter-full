import { describe, expect, it } from 'vitest';
import { listNinjas } from '../src/content/registry';
import { drawingMove, drawingFrame } from '../src/content/attackTempo';
import { createInitialWorld, stepWorld, InputBit, type NinjaConfig } from '../src/core';
import { skillTransition } from '../src/render/skillTransition';

const fighters = listNinjas().filter(c => c.id !== 'prototype');
describe.each(fighters)('$id skill links', cfg => {
  it('accepts both skills on the first legal tick after each normal, even through hitstop', () => {
    const pair: [NinjaConfig,NinjaConfig] = [cfg, fighters[0]];
    for (const normal of Object.values(cfg.moves).filter(m=>m.id.startsWith('A'))) {
      for (const [key,slot] of [[InputBit.SKILL1,'SKILL1'],[InputBit.SKILL2,'SKILL2']] as const) {
        const world = createInitialWorld(...pair);
        const a = world.fighters[0];
        a.state = 'ATTACK';
        a.currentMove = normal.id;
        a.stateFrame = normal.cancelWindow!.startFrame - 2;
        world.hitstopFrames = 2;
        for (let t=0; t<4; t++) {
          stepWorld(world,{p1:InputBit.HOLD_ATTACK | (t===0 ? key : 0),p2:0},pair);
          expect(a.currentMove,normal.id+' → '+slot).toBe(t<3 ? normal.id : slot);
        }
        expect(a.stateFrame).toBe(0);
      }
    }
  });

  it('keeps skill release, hit windows, timing of manual cancels and damage intact', () => {
    for (const m of Object.values(cfg.moves).filter(m=>m.id.startsWith('SKILL'))) {
      const source = drawingMove(m);
      expect(m.totalFrames).toBeGreaterThan(source.totalFrames);
      const delay = (['SPIT_DROOL','PUSH_SNOWBALL','ICE_BREATH','BASKETBALL_THROW','THUNDER_ORB_CAST'].includes(m.visualStyle ?? '') || (cfg.id === 'goudie_puppy' && m.id === 'SKILL1')) ? 6 : 0;
      const s90 = (d: number) => Math.max(1, Math.round((d * 90) / 100));
      expect(m.cancelWindow?.startFrame).toBe(source.cancelWindow && source.cancelWindow.startFrame + delay);
      expect(m.projectiles).toEqual(source.projectiles?.map(p => ({...p, frame:p.frame+delay, damage: s90(p.damage)})));
      expect(m.footworkEndFrame).toBe(source.totalFrames + delay);
      for (const [i,hit] of m.hitboxes.entries()) {
        expect({...hit,hitstopFrames:source.hitboxes[i].hitstopFrames}).toEqual({...source.hitboxes[i], damage: s90(source.hitboxes[i].damage)});
        expect(drawingFrame(m,hit.startFrame)).toBe(hit.startFrame);
      }
      expect(drawingFrame(m,m.totalFrames-1)).toBe(source.totalFrames-1);
    }
  });
});

it('uses a single outgoing pose and a stable half-tick interpolation, then reaches the skill pose', () => {
  const cfg=fighters[0], f=createInitialWorld(cfg,cfg).fighters[0];
  const out={id:19,x:9,lift:3,tilt:4,height:1};
  const into={id:32,x:-3,lift:0,tilt:-2,height:.96};
  skillTransition(f,cfg.moves.A1,8,7,out);
  const sample = (t:number) => skillTransition(f,cfg.moves.SKILL1,9+Math.ceil(t),t,into);
  expect(sample(0)).toMatchObject(out);
  for(let t=.5;t<4;t+=.5){
    const mid=sample(t);
    expect(sample(t)).toEqual(mid);
    expect(mid.x).toBeGreaterThan(into.x);
    expect(mid.x).toBeLessThan(out.x);
  }
  expect(sample(4)).toEqual(into);
});