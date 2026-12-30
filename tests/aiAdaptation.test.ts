import { describe, expect, it } from 'vitest';
import { computeAiInput } from '../src/core/aiController';
import { createInitialWorld, stepWorld } from '../src/core/simulation';
import { toFp } from '../src/core/constants';
import { InputBit, type NinjaConfig } from '../src/core/types';
import { CK_SWORD_CONFIG } from '../src/content/fighters/ckSword';
import { GOUDIE_ADULT_CONFIG } from '../src/content/fighters/goudieAdult';
import { GOUDIE_PRINCE_CONFIG } from '../src/content/fighters/goudiePrince';
import { GOUDIE_PUPPY_CONFIG } from '../src/content/fighters/goudiePuppy';
import { MAODIE_CONFIG } from '../src/content/fighters/maodie';
import { NAIWA_FROG_CONFIG } from '../src/content/fighters/naiwaFrog';
import { SHIQI_YOUNG_CONFIG } from '../src/content/fighters/shiqiYoung';

describe('新版本内置 AI 机制适配测试', () => {
  it('全局 18 秒奥义冷却期间，满 4 豆 AI 绝不空按奥义发呆，而是正常出招/推进', () => {
    const cases: NinjaConfig[] = [
      GOUDIE_PUPPY_CONFIG,
      GOUDIE_ADULT_CONFIG,
      GOUDIE_PRINCE_CONFIG,
      CK_SWORD_CONFIG,
    ];
    for (const cfg of cases) {
      const pair: [NinjaConfig, NinjaConfig] = [cfg, SHIQI_YOUNG_CONFIG];
      const world = createInitialWorld(pair[0], pair[1]);
      world.fighters[0].x = toFp(480);
      world.fighters[1].x = toFp(575);
      world.fighters[0].chakra = 4;
      world.fighters[0].ultimateCooldownFrames = 600;
      if (world.fighters[0].ck) world.fighters[0].ck.swordFormFrames = 300;
      if (world.fighters[0].prince) world.fighters[0].prince.charge = 3;

      const bits = computeAiInput(world, 0, pair, 'MYTHIC');
      expect((bits & InputBit.ULTIMATE) !== 0).toBe(false);
      expect(bits).not.toBe(InputBit.NONE);
    }
  });

  it('奶蛙 AI（Lv.4+）面对迎面飞行道具与远距目标主动用 1 技大肚皮反震和 273px 加长舌头', () => {
    // 1. 面对迎面飞刀：奶蛙开 1 技弹力大肚皮准备格挡反震
    const pairProj: [NinjaConfig, NinjaConfig] = [NAIWA_FROG_CONFIG, SHIQI_YOUNG_CONFIG];
    const wProj = createInitialWorld(pairProj[0], pairProj[1]);
    wProj.fighters[0].x = toFp(420);
    wProj.fighters[1].x = toFp(610);
    stepWorld(wProj, { p1: InputBit.NONE, p2: InputBit.SKILL1 }, pairProj);
    for (let i = 0; i < 12; i++) {
      stepWorld(wProj, { p1: InputBit.NONE, p2: InputBit.NONE }, pairProj);
    }
    const guardBits = computeAiInput(wProj, 0, pairProj, 'MASTER');
    expect((guardBits & InputBit.SKILL1) !== 0).toBe(true);

    // 2. 240px 中远距（新版 273px 长舌覆盖范围）：奶蛙主动出 2 技长舌吸奶
    const wTongue = createInitialWorld(pairProj[0], pairProj[1]);
    wTongue.fighters[0].x = toFp(400);
    wTongue.fighters[1].x = toFp(640);
    const tongueBits = computeAiInput(wTongue, 0, pairProj, 'MYTHIC');
    expect((tongueBits & InputBit.SKILL2) !== 0).toBe(true);
  });

  it('霸主+ AI 面对奶蛙 1 技大肚皮反震窗绝不平A送反伤，有抓取则主动破防', () => {
    const pair: [NinjaConfig, NinjaConfig] = [GOUDIE_PUPPY_CONFIG, NAIWA_FROG_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(555);
    stepWorld(world, { p1: InputBit.NONE, p2: InputBit.SKILL1 }, pair);
    for (let i = 0; i < 4; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }
    const bits = computeAiInput(world, 0, pair, 'OVERLORD');
    expect((bits & InputBit.ATTACK) !== 0).toBe(false);
    expect((bits & InputBit.SKILL2) !== 0).toBe(true);
  });

  it('耄耋干饭取消窗（42~53 帧）AI 主动取消接 1 技；对手 AI 识别 17~41 帧干饭破绽直接贴脸打断', () => {
    // 1. 耄耋吃到饭后进入 mealCancelWindow（42~53 帧）立刻取消接 1 技
    const pair: [NinjaConfig, NinjaConfig] = [MAODIE_CONFIG, SHIQI_YOUNG_CONFIG];
    const wMeal = createInitialWorld(pair[0], pair[1]);
    wMeal.fighters[0].x = toFp(460);
    wMeal.fighters[1].x = toFp(610);
    stepWorld(wMeal, { p1: InputBit.SKILL2, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 43; i++) {
      stepWorld(wMeal, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }
    const cancelBits = computeAiInput(wMeal, 0, pair, 'MASTER');
    expect((cancelBits & InputBit.SKILL1) !== 0).toBe(true);

    // 2. 对手看到耄耋处于第 20 帧未触发格挡的低头干饭期，不怂不躲，直接抓破绽进攻！
    const wPunish = createInitialWorld(pair[0], pair[1]);
    wPunish.fighters[0].x = toFp(480);
    wPunish.fighters[1].x = toFp(575);
    wPunish.fighters[1].scrollCooldownFrames = 300;
    stepWorld(wPunish, { p1: InputBit.SKILL2, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 20; i++) {
      stepWorld(wPunish, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }
    const punishBits = computeAiInput(wPunish, 1, pair, 'MYTHIC');
    const offensive = (punishBits & (InputBit.ATTACK | InputBit.SKILL1 | InputBit.SKILL2)) !== 0;
    expect(offensive).toBe(true);
  });

  it('ck设计稿 AI 在御剑态下对手拉远超出冲霄距离且无大招时，主动按 1 技收剑归鞘切回远程裂空剑气', () => {
    const pair: [NinjaConfig, NinjaConfig] = [CK_SWORD_CONFIG, SHIQI_YOUNG_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(300);
    world.fighters[1].x = toFp(680);
    world.fighters[0].chakra = 2;
    if (world.fighters[0].ck) {
      world.fighters[0].ck.swordFormFrames = 240;
    }

    const bits = computeAiInput(world, 0, pair, 'MYTHIC');
    expect((bits & InputBit.SKILL1) !== 0).toBe(true);
  });

  it('奶蛙 AI 面对 CK 四剑诛仙阵即将落斩时，主动开 1 技大肚皮卡帧格挡反震', () => {
    const pair: [NinjaConfig, NinjaConfig] = [NAIWA_FROG_CONFIG, CK_SWORD_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(720);
    if (world.fighters[1].ck) {
      world.fighters[1].ck.arrayFrames = 200;
      world.fighters[1].ck.arrayX = toFp(500);
      world.fighters[1].ck.arrayZ = world.fighters[0].z;
      world.fighters[1].ck.arrayTickFrames = 3;
    }

    const bits = computeAiInput(world, 0, pair, 'MASTER');
    expect((bits & InputBit.SKILL1) !== 0).toBe(true);
  });

  it('狗爹（太子）AI 蓄满 3 层且有 4 豆无 CD 时优先释放强化奥义，有环绕飞剑时中距点平A发射飞剑', () => {
    const pair: [NinjaConfig, NinjaConfig] = [GOUDIE_PRINCE_CONFIG, SHIQI_YOUNG_CONFIG];
    // 1. 3 层充能 + 4 豆 + 对手无替身 -> 释放强化 3 技
    const wUlt = createInitialWorld(pair[0], pair[1]);
    wUlt.fighters[0].x = toFp(460);
    wUlt.fighters[1].x = toFp(640);
    wUlt.fighters[0].chakra = 4;
    wUlt.fighters[1].subCooldownFrames = 300;
    if (wUlt.fighters[0].prince) wUlt.fighters[0].prince.charge = 3;
    const ultBits = computeAiInput(wUlt, 0, pair, 'MYTHIC');
    expect((ultBits & InputBit.ULTIMATE) !== 0).toBe(true);

    // 2. 持有环绕飞剑 + 中距 200px -> 点平A发射飞剑
    const wSword = createInitialWorld(pair[0], pair[1]);
    wSword.fighters[0].x = toFp(420);
    wSword.fighters[1].x = toFp(620);
    if (wSword.fighters[0].prince) {
      wSword.fighters[0].prince.swords = 3;
      wSword.fighters[0].prince.swordTimer = 300;
    }
    const swordBits = computeAiInput(wSword, 0, pair, 'MYTHIC');
    expect((swordBits & InputBit.ATTACK) !== 0).toBe(true);
  });
});
