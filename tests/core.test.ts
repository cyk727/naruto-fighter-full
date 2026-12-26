import { describe, expect, it } from 'vitest';
import { PROTOTYPE_FIGHTER } from '../src/content/fighterTemplate';
import {
  SUB_COOLDOWN_FRAMES,
  computeWorldHash,
  createInitialWorld,
  stepWorld,
  toFp,
  InputBit,
} from '../src/core';
import type { FrameInputs, NinjaConfig } from '../src/core';
import { LockstepDriver } from '../src/net/lockstepDriver';

const CONFIGS: [NinjaConfig, NinjaConfig] = [
  PROTOTYPE_FIGHTER,
  PROTOTYPE_FIGHTER,
];

describe('2.5D Deterministic Fighting Core', () => {
  it('produces byte-identical world hashes across independent runs with same inputs', () => {
    const w1 = createInitialWorld(CONFIGS[0], CONFIGS[1]);
    const w2 = createInitialWorld(CONFIGS[0], CONFIGS[1]);

    const script: FrameInputs[] = [];
    for (let f = 0; f < 240; f++) {
      let p1 = InputBit.NONE;
      let p2 = InputBit.NONE;
      if (f < 50) p1 |= InputBit.RIGHT;
      if (f === 52) p1 |= InputBit.ATTACK;
      if (f === 61) p1 |= InputBit.ATTACK;
      if (f === 71) p1 |= InputBit.SKILL2;
      if (f === 80) p2 |= InputBit.SUBSTITUTE;
      if (f >= 90 && f < 130) p2 |= InputBit.LEFT;
      if (f === 132) p2 |= InputBit.SKILL1;
      script.push({ p1, p2 });
    }

    for (const input of script) {
      stepWorld(w1, input, CONFIGS);
      stepWorld(w2, input, CONFIGS);
    }

    expect(computeWorldHash(w1)).toBe(computeWorldHash(w2));
    expect(w1.fighters[0].hp).toBe(w2.fighters[0].hp);
    expect(w1.fighters[1].hp).toBe(w2.fighters[1].hp);
  });

  it('triggers Substitution Jutsu (替身术) during hitstun, spawns a log decoy, and starts 15s cooldown', () => {
    const world = createInitialWorld(CONFIGS[0], CONFIGS[1]);
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(545);

    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, CONFIGS);
    for (let i = 0; i < 8; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, CONFIGS);
    }
    expect(world.fighters[1].state).toBe('HITSTUN');

    stepWorld(world, { p1: InputBit.NONE, p2: InputBit.SUBSTITUTE }, CONFIGS);

    expect(world.fighters[1].state).toBe('SUBSTITUTION');
    expect(world.fighters[1].subCooldownFrames).toBe(SUB_COOLDOWN_FRAMES);
    expect(world.fighters[1].invulnFrames).toBeGreaterThan(0);
    expect(world.decoys.length).toBe(1);
    expect(world.fighters[1].x).toBeLessThan(world.fighters[0].x);
    expect(world.events.some((e) => e.type === 'SUBSTITUTION')).toBe(true);
  });

  it('respects 2.5D Z-axis separation (错位走位可躲避攻击)', () => {
    const world = createInitialWorld(CONFIGS[0], CONFIGS[1]);
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(545);
    world.fighters[0].z = toFp(40);
    world.fighters[1].z = toFp(130);

    const startHp = world.fighters[1].hp;
    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, CONFIGS);
    for (let i = 0; i < 15; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, CONFIGS);
    }
    expect(world.fighters[1].hp).toBe(startHp);
  });

  it('triggers anti-infinite red protection (红保) once combo damage crosses threshold', () => {
    const world = createInitialWorld(CONFIGS[0], CONFIGS[1]);
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(540);
    world.fighters[1].comboCount = 6;
    world.fighters[1].comboDamage = 3300;
    world.fighters[1].state = 'HITSTUN';
    world.fighters[1].hitstunFrames = 30;

    let triggered = false;
    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, CONFIGS);
    for (let i = 0; i < 18; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, CONFIGS);
      if (world.events.some((e) => e.type === 'PROTECTION_TRIGGERED')) {
        triggered = true;
        break;
      }
    }
    expect(triggered).toBe(true);
    expect(world.fighters[1].protectionActive).toBe(true);
    expect(world.fighters[1].invulnFrames).toBeGreaterThan(0);
  });

  it('supports LockstepDriver snapshot rollback & deterministic resimulation', () => {
    const driver = new LockstepDriver(CONFIGS, 2);
    for (let f = 3; f <= 40; f++) {
      driver.receiveBundle(f, {
        p1: f % 10 === 0 ? InputBit.ATTACK : InputBit.RIGHT,
        p2: InputBit.LEFT,
      });
    }
    while (driver.world.frame < 40) {
      const res = driver.stepIfReady();
      expect(res.stepped).toBe(true);
    }
    const originalHash = computeWorldHash(driver.world);

    const ok = driver.rollbackAndResimulate(20, 40);
    expect(ok).toBe(true);
    expect(computeWorldHash(driver.world)).toBe(originalHash);
  });
});
