import { describe, expect, it } from 'vitest';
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
        for (let tick = 0; tick < 92; tick++) {
          stepWorld(world, { p1: InputBit.HOLD_ATTACK, p2: 0 }, pair);
          if (world.events.some(event => event.type === 'HIT')) hits.push(hero.currentMove);
        }
        expect(hits, target.id + ' at ' + gap).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
      }
    }
  });

  it('竹林连斩每次命中都有独立姿势，投掷后空手收招', () => {
    const poses = panda.moves.ULTIMATE.hitboxes.map(hit =>
      sampleTaidiMotion('ULTIMATE', hit.startFrame).pose);
    expect(poses).toEqual([25, 27, 29, 12, 31]);
    expect(sampleTaidiMotion('SKILL1', 7).pose).toBe(22);
    expect(sampleTaidiMotion('SKILL1', 8).pose).toBe(23);
  });
});
