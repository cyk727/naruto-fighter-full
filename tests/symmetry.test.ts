import { describe, expect, it } from 'vitest';
import { getNinjaConfig } from '../src/content/registry';
import {
  ARENA_WIDTH_PX,
  createInitialWorld,
  InputBit,
  stepWorld,
  toFp,
} from '../src/core';
import type { NinjaConfig, ScrollId, WorldState } from '../src/core';

const ARENA_WIDTH_FP = toFp(ARENA_WIDTH_PX);

function mirrorBits(bits: number): number {
  const left = (bits & InputBit.LEFT) !== 0;
  const right = (bits & InputBit.RIGHT) !== 0;
  let out = bits & ~(InputBit.LEFT | InputBit.RIGHT);
  if (left) out |= InputBit.RIGHT;
  if (right) out |= InputBit.LEFT;
  return out;
}

function expectMirroredWorlds(a: WorldState, b: WorldState): void {
  expect(a.frame).toBe(b.frame);
  expect(a.roundNumber).toBe(b.roundNumber);
  expect(a.roundTimerFrames).toBe(b.roundTimerFrames);
  expect(a.hitstopFrames).toBe(b.hitstopFrames);
  expect(a.roundTransitionFrames).toBe(b.roundTransitionFrames);
  expect(a.winnerSlot).toBe(
    b.winnerSlot === null ? null : b.winnerSlot === -1 ? -1 : 1 - b.winnerSlot
  );

  for (const slot of [0, 1] as const) {
    const fa = a.fighters[slot];
    const fb = b.fighters[1 - slot];
    expect(fa.ninjaId).toBe(fb.ninjaId);
    expect(fa.x).toBe(ARENA_WIDTH_FP - fb.x);
    expect(fa.z).toBe(fb.z);
    expect(fa.y).toBe(fb.y);
    expect(fa.vx).toBe(fb.vx === 0 ? 0 : -fb.vx);
    expect(fa.vz).toBe(fb.vz);
    expect(fa.vy).toBe(fb.vy);
    expect(fa.facing).toBe(-fb.facing);
    expect(fa.hp).toBe(fb.hp);
    expect(fa.chakra).toBe(fb.chakra);
    expect(fa.state).toBe(fb.state);
    expect(fa.currentMove).toBe(fb.currentMove);
    expect(fa.stateFrame).toBe(fb.stateFrame);
    expect(fa.hitstunFrames).toBe(fb.hitstunFrames);
    expect(fa.invulnFrames).toBe(fb.invulnFrames);
    expect(fa.comboCount).toBe(fb.comboCount);
    expect(fa.comboDamage).toBe(fb.comboDamage);
    expect(fa.scrollArmorFrames).toBe(fb.scrollArmorFrames);
    expect(fa.berserkFrames).toBe(fb.berserkFrames);
    expect(fa.moveGrantedGuardChakra).toBe(fb.moveGrantedGuardChakra);
    expect(fa.linkedSkill).toBe(fb.linkedSkill);
  }
}

describe('P1/P2 引擎对称性与同帧两阶段结算', () => {
  it('同帧近战对拼触发严格对称相杀（双方同等掉血与硬直，不再吞掉 2P 判定）', () => {
    const cfg = getNinjaConfig('maodie');
    const pair: [NinjaConfig, NinjaConfig] = [cfg, cfg];
    const world = createInitialWorld(cfg, cfg, ['SUPER_ARMOR', 'SUPER_ARMOR']);
    world.fighters[0].x = toFp(675);
    world.fighters[1].x = toFp(725);

    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.ATTACK }, pair);
    for (let i = 0; i < 12; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }

    expect(world.fighters[0].hp).toBeLessThan(cfg.maxHp);
    expect(world.fighters[1].hp).toBe(world.fighters[0].hp);
    expect(world.fighters[0].state).toBe('HITSTUN');
    expect(world.fighters[1].state).toBe('HITSTUN');
    expect(world.fighters[0].x).toBe(ARENA_WIDTH_FP - world.fighters[1].x);
  });

  it('同帧近战致命对拼公平判定双杀（Double KO，winnerSlot === -1）', () => {
    const cfg = getNinjaConfig('goudie_puppy');
    const pair: [NinjaConfig, NinjaConfig] = [cfg, cfg];
    const world = createInitialWorld(cfg, cfg, ['CHAKRA_SURGE', 'CHAKRA_SURGE']);
    world.fighters[0].x = toFp(675);
    world.fighters[1].x = toFp(725);
    world.fighters[0].hp = 100;
    world.fighters[1].hp = 100;

    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.ATTACK }, pair);
    for (let i = 0; i < 12 && world.winnerSlot === null; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }

    expect(world.fighters[0].hp).toBe(0);
    expect(world.fighters[1].hp).toBe(0);
    expect(world.winnerSlot).toBe(-1);
  });

  it('同帧近身秘卷对拼（查克拉 / 霸体 / 雷击 / 气旋）双向生效且完全对称', () => {
    const scrolls: ScrollId[] = ['CHAKRA_SURGE', 'CYCLONE', 'LIGHTNING_STRIKE', 'FROST_SNOW'];
    const cfg = getNinjaConfig('sikong_thunder');
    const pair: [NinjaConfig, NinjaConfig] = [cfg, cfg];

    for (const scroll of scrolls) {
      const world = createInitialWorld(cfg, cfg, [scroll, scroll]);
      world.fighters[0].x = toFp(660);
      world.fighters[1].x = toFp(740);

      stepWorld(world, { p1: InputBit.SCROLL, p2: InputBit.SCROLL }, pair);
      for (let i = 0; i < 15; i++) {
        stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      }

      expect(world.fighters[0].hp).toBeLessThan(cfg.maxHp);
      expect(world.fighters[1].hp).toBe(world.fighters[0].hp);
      expect(world.fighters[0].chakra).toBe(world.fighters[1].chakra);
      expect(world.fighters[0].scrollCooldownFrames).toBe(world.fighters[1].scrollCooldownFrames);
      expect(world.fighters[0].x).toBe(ARENA_WIDTH_FP - world.fighters[1].x);
    }
  });

  it('非镜像对阵（耄耋 vs 狗爹）互换 1P/2P 与镜像输入后，全流程逐帧严格镜像对称', () => {
    const maodie = getNinjaConfig('maodie');
    const goudie = getNinjaConfig('goudie_puppy');
    const pairA: [NinjaConfig, NinjaConfig] = [maodie, goudie];
    const pairB: [NinjaConfig, NinjaConfig] = [goudie, maodie];

    const worldA = createInitialWorld(maodie, goudie, ['SUPER_ARMOR', 'CHAKRA_SURGE']);
    const worldB = createInitialWorld(goudie, maodie, ['CHAKRA_SURGE', 'SUPER_ARMOR']);

    for (let f = 0; f < 360 && worldA.winnerSlot === null && worldB.winnerSlot === null; f++) {
      let a1 = InputBit.NONE;
      let a2 = InputBit.NONE;

      // 覆盖移动、秘卷、护碗格挡、狗爹双狗/抓取、替身、奥义等全套交互
      if (f === 2) {
        a1 = InputBit.SCROLL | InputBit.RIGHT;
        a2 = InputBit.SCROLL | InputBit.LEFT;
      } else if (f < 36) {
        a1 = InputBit.RIGHT | (f % 11 < 5 ? InputBit.UP : 0);
        a2 = InputBit.LEFT | (f % 11 < 5 ? InputBit.UP : 0);
      } else if (f === 36) {
        a1 = InputBit.SKILL2; // 耄耋护碗
        a2 = InputBit.SKILL1; // 狗爹双狗
      } else if (f === 58) {
        a1 = InputBit.ATTACK | InputBit.RIGHT;
        a2 = InputBit.SKILL2 | InputBit.LEFT;
      } else if (f === 70) {
        a1 = InputBit.SUBSTITUTE;
        a2 = InputBit.ATTACK;
      } else if (f >= 78 && f < 130) {
        a1 = f % 9 === 0 ? InputBit.ATTACK : InputBit.RIGHT;
        a2 = f % 10 === 0 ? InputBit.ATTACK : InputBit.LEFT;
      } else if (f === 140) {
        a1 = InputBit.SKILL1;
        a2 = InputBit.ULTIMATE;
      } else if (f === 180) {
        a1 = InputBit.ULTIMATE;
        a2 = InputBit.SUBSTITUTE;
      } else if (f > 200) {
        a1 = f % 13 === 0 ? InputBit.SKILL1 : InputBit.RIGHT;
        a2 = f % 15 === 0 ? InputBit.SKILL2 : InputBit.LEFT;
      }

      stepWorld(worldA, { p1: a1, p2: a2 }, pairA);
      stepWorld(worldB, { p1: mirrorBits(a2), p2: mirrorBits(a1) }, pairB);

      expectMirroredWorlds(worldA, worldB);
    }
  });

  it('同帧飞行道具互杀公平判定双杀（Double KO）', () => {
    const cfg = getNinjaConfig('goudie_puppy');
    const pair: [NinjaConfig, NinjaConfig] = [cfg, cfg];
    const world = createInitialWorld(cfg, cfg, ['CHAKRA_SURGE', 'CHAKRA_SURGE']);
    world.fighters[0].x = toFp(560);
    world.fighters[1].x = toFp(840);
    world.fighters[0].hp = 400;
    world.fighters[1].hp = 400;

    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.SKILL1 }, pair);
    for (let i = 0; i < 60 && world.winnerSlot === null; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }

    expect(world.fighters[0].hp).toBe(0);
    expect(world.fighters[1].hp).toBe(0);
    expect(world.winnerSlot).toBe(-1);
  });
});
