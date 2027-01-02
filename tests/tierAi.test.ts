import { describe, expect, it } from 'vitest';
import { computeAiInput, type AiDifficulty } from '../src/core/aiController';
import { toFp } from '../src/core/constants';
import { computeWorldHash, createInitialWorld, stepWorld } from '../src/core/simulation';
import { computeTierAiInput } from '../src/core/tierAi';
import { InputBit, type NinjaConfig } from '../src/core/types';
import { LocalSession } from '../src/net/localSession';
import { CK_SWORD_CONFIG } from '../src/content/fighters/ckSword';
import { GOUDIE_PUPPY_CONFIG } from '../src/content/fighters/goudiePuppy';
import { SHIQI_YOUNG_CONFIG } from '../src/content/fighters/shiqiYoung';

describe('六档推演 AI（tierAi）接入与行为验证', () => {
  it('双端独立推演保持 100% 确定性哈希一致', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];
    const w1 = createInitialWorld(pair[0], pair[1]);
    const w2 = createInitialWorld(pair[0], pair[1]);

    for (let i = 0; i < 180; i++) {
      const i1 = {
        p1: computeTierAiInput(w1, 0, pair, 'MYTHIC'),
        p2: computeTierAiInput(w1, 1, pair, 'MASTER'),
      };
      const i2 = {
        p1: computeTierAiInput(w2, 0, pair, 'MYTHIC'),
        p2: computeTierAiInput(w2, 1, pair, 'MASTER'),
      };
      stepWorld(w1, i1, pair);
      stepWorld(w2, i2, pair);
    }

    expect(computeWorldHash(w1)).toBe(computeWorldHash(w2));
  });

  it('PUPPY（萌新）保持原 computeAiInput 逻辑完全一致', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];
    const w1 = createInitialWorld(pair[0], pair[1]);
    const w2 = createInitialWorld(pair[0], pair[1]);

    for (let i = 0; i < 90; i++) {
      const b1 = computeTierAiInput(w1, 1, pair, 'PUPPY');
      const b2 = computeAiInput(w2, 1, pair, 'PUPPY');
      expect(b1).toBe(b2);
      stepWorld(w1, { p1: InputBit.RIGHT, p2: b1 }, pair);
      stepWorld(w2, { p1: InputBit.RIGHT, p2: b2 }, pair);
    }

    expect(computeWorldHash(w1)).toBe(computeWorldHash(w2));
  });

  it('六个推演档位（ROOKIE..MYTHIC）均能稳定产出有效作战按键', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, CK_SWORD_CONFIG];
    const tiers: AiDifficulty[] = ['ROOKIE', 'VETERAN', 'MASTER', 'OVERLORD', 'DEMON_KING', 'MYTHIC'];

    for (const diff of tiers) {
      const world = createInitialWorld(pair[0], pair[1]);
      let nonZeroFrames = 0;
      for (let i = 0; i < 120; i++) {
        const bits = computeTierAiInput(world, 1, pair, diff);
        if (bits !== InputBit.NONE) nonZeroFrames++;
        stepWorld(world, { p1: InputBit.NONE, p2: bits }, pair);
      }
      expect(nonZeroFrames).toBeGreaterThan(0);
    }
  });

  it('奥义处于全局冷却期间，满 4 豆时不会空按奥义键', () => {
    const pair: [NinjaConfig, NinjaConfig] = [GOUDIE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(550);
    world.fighters[0].chakra = 4;
    world.fighters[0].ultimateCooldownFrames = 600;

    for (let i = 0; i < 90; i++) {
      world.fighters[0].chakra = 4;
      world.fighters[0].ultimateCooldownFrames = 600;
      const bits = computeTierAiInput(world, 0, pair, 'MYTHIC');
      expect((bits & InputBit.ULTIMATE) !== 0).toBe(false);
      stepWorld(world, { p1: bits, p2: InputBit.NONE }, pair);
    }
  });

  it('LocalSession 单人模式与练功房 AI_LIVE 均使用新的推演 AI', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];

    // 1. 单人实战模式：与直接调用 computeTierAiInput 推演结果完全一致
    const session = new LocalSession('training', pair, 'OVERLORD');
    const expectedWorld = createInitialWorld([pair[0]], [pair[1]], undefined, 'STANDARD', true);
    for (let i = 0; i < 180; i++) {
      session.tick(InputBit.RIGHT, InputBit.NONE);
      const p2Bits =
        expectedWorld.frame < expectedWorld.openingFrames
          ? InputBit.NONE
          : computeTierAiInput(expectedWorld, 1, pair, 'OVERLORD');
      stepWorld(expectedWorld, { p1: InputBit.RIGHT, p2: p2Bits }, pair);
    }
    expect(computeWorldHash(session.getWorld())).toBe(computeWorldHash(expectedWorld));

    // 2. 练功房 AI_LIVE 切换木桩模式与难度不出错且保持运行
    const practice = new LocalSession('practice', pair, 'VETERAN', undefined, { dummyMode: 'AI_LIVE' });
    for (let i = 0; i < 60; i++) practice.tick(InputBit.NONE, InputBit.NONE);
    practice.setPracticeOptions({ dummyMode: 'STAND' });
    for (let i = 0; i < 20; i++) practice.tick(InputBit.NONE, InputBit.NONE);
    practice.setAiDifficulty('DEMON_KING');
    practice.setPracticeOptions({ dummyMode: 'AI_LIVE' });
    for (let i = 0; i < 60; i++) practice.tick(InputBit.NONE, InputBit.NONE);
    expect(practice.getWorld().frame).toBe(140);
  });
});
