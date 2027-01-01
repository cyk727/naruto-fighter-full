import { describe, expect, it } from 'vitest';
import { drawingFrame } from '../src/content/attackTempo';
import { TAIDI_PANDA_CONFIG as panda } from '../src/content/fighters/taidiPanda';
import { listNinjas } from '../src/content/registry';
import { createInitialWorld, stepWorld } from '../src/core/simulation';
import { InputBit } from '../src/core/types';
import { sampleTaidiMotion } from '../src/render/fighters/taidi';

describe('泰迪动作衔接', () => {
  it('长按普攻时，第三、四段能在对手倒地前追上', () => {
    for (const target of listNinjas().filter(c => c.id !== 'prototype')) {
      for (const gap of [40, 50, 60, 70, 80, 90, 100, 105, 110]) {
        const pair: [typeof panda, typeof target] = [panda, target];
        const world = createInitialWorld(...pair);
        const [hero, foe] = world.fighters;
        foe.x = hero.x + gap * 100;
        const hits = [];
        for (let tick = 0; tick < 240; tick++) {
          stepWorld(world, { p1: InputBit.HOLD_ATTACK, p2: 0 }, pair);
          if (world.events.some(event => event.type === 'HIT')) hits.push(hero.currentMove);
        }
        expect(hits, target.id + ' at ' + gap).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
      }
    }
  });

  it('五刀间隔逐步拉开，终结斩单独触发重击反馈', () => {
    for (const target of listNinjas().filter(c => c.id !== 'prototype')) {
      const pair: [typeof panda, typeof target] = [panda, target];
      const world = createInitialWorld(...pair);
      const [hero, foe] = world.fighters;
      hero.chakra = 4;
      foe.x = hero.x + 10000;
      const hits = [];
      for (let tick = 0; tick < 250; tick++) {
        stepWorld(world, { p1: tick === 0 ? InputBit.ULTIMATE : 0, p2: 0 }, pair);
        for (const event of world.events) {
          if (event.type === 'HIT') hits.push([tick, event.heavyContact]);
        }
      }
      expect(hits, target.id).toEqual([[32,false],[68,false],[104,false],[143,false],[188,true]]);
      expect(hero.currentMove).toBeNull();
    }
  });

  it('120Hz 半帧过渡连续，整帧与 60Hz 对齐', () => {
    const poses = new Set<number>();
    for (const id of ['A1','A2','A3','A4','A5','ULTIMATE'] as const) {
      for (let t = 0; t < panda.moves[id]!.totalFrames; t++) {
        const a = sampleTaidiMotion(id, t);
        const mid = sampleTaidiMotion(id, t + .5);
        const b = sampleTaidiMotion(id, t + 1);
        poses.add(mid.pose);
        for (const k of ['x','tilt','lift','height'] as const) {
          expect(mid[k]).toBeGreaterThanOrEqual(Math.min(a[k], b[k]) - 1e-6);
          expect(mid[k]).toBeLessThanOrEqual(Math.max(a[k], b[k]) + 1e-6);
        }
      }
    }
    expect([...poses].filter(p => p >= 32)).toHaveLength(16);
  });

  it('竹林连斩每次命中都有独立姿势，投掷后空手收招，且技能冷却为 7.2s / 9.8s', () => {
    const poses = panda.moves.ULTIMATE.hitboxes.map(hit =>
      sampleTaidiMotion('ULTIMATE', drawingFrame(panda.moves.ULTIMATE, hit.startFrame)).pose);
    expect(poses).toEqual([25, 27, 29, 12, 31]);
    expect(sampleTaidiMotion('SKILL1', 7).pose).toBe(22);
    expect(sampleTaidiMotion('SKILL1', 8).pose).toBe(23);
    expect(panda.moves.SKILL1.cooldownFrames).toBe(Math.round(7.2 * 60));
    expect(panda.moves.SKILL2.cooldownFrames).toBe(Math.round(9.8 * 60));
  });
});
