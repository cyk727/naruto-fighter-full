import { EMOTE_LIST, isEmoteId } from '../src/content/emotes';
import { BOHE_CAT_CONFIG } from '../src/content/fighters/boheCat';
import { getIntroBanter, getVictoryBanter } from '../src/content/fighterBanter';
import { MatchStatsTracker } from '../src/net/matchStats';
import { getHomeStageForFighter, resolveStageId, STAGE_LIST } from '../src/render/stages';
import { SIKONG_THUNDER_CONFIG } from '../src/content/fighters/sikongThunder';
import { TAIDI_PANDA_CONFIG } from '../src/content/fighters/taidiPanda';
import { XIAOHEIZI_KUN_CONFIG } from '../src/content/fighters/xiaoheiziKun';
import { getFighterSkillCard } from '../src/content/fighterSkillCards';
import { getNinjaConfig, listNinjas } from '../src/content/registry';
import { NAIWA_FROG_CONFIG } from '../src/content/fighters/naiwaFrog';
import { GOUJUN_BEAR_CONFIG } from '../src/content/fighters/goujunBear';
import { GOUYE_PUPPY_CONFIG } from '../src/content/fighters/gouyePuppy';
import { HAHA_PUPPY_CONFIG } from '../src/content/fighters/hahaPuppy';
import { describe, expect, it } from 'vitest';
import { PROTOTYPE_FIGHTER } from '../src/content/fighterTemplate';
import { GOUDIE_PUPPY_CONFIG } from '../src/content/fighters/goudiePuppy';
import { SHIQI_YOUNG_CONFIG } from '../src/content/fighters/shiqiYoung';
import { WAIGUA_PUPPY_CONFIG } from '../src/content/fighters/waiguaPuppy';
import { WANZI_PUPPY_CONFIG } from '../src/content/fighters/wanziPuppy';
import {
  AI_DIFFICULTY_LIST,
  GRAVITY_FP,
  GROUND_GRAB_PROTECTION_WEIGHT_PCT,
  PROTECTION_DAMAGE_THRESHOLD,
  PROTECTION_DECAY_DELAY_FRAMES,
  PROTECTION_DECAY_PER_FRAME,
  PROTECTION_HIT_THRESHOLD,
  PROTECTION_OVERFLOW_DAMAGE_PCT,
  SCROLL_LIST,
  SUB_COOLDOWN_FRAMES,
  ULTIMATE_PROTECTION_DAMAGE_THRESHOLD,
  YELLOW_PROTECTION_DAMAGE_PCT,
  YELLOW_PROTECTION_DAMAGE_THRESHOLD,
  YELLOW_PROTECTION_EXTRA_GRAVITY_FP,
  computeAiInput,
  computeWorldHash,
  createInitialWorld,
  stepFighterPhysics,
  stepWorld,
  toFp,
  InputBit,
} from '../src/core';
import type { FrameInputs, NinjaConfig } from '../src/core';
import { LocalSession } from '../src/net/localSession';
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

  it('triggers Substitution Jutsu (替身术) during hitstun, costs 1 chakra, spawns a log decoy, and starts 15s cooldown', () => {
    const world = createInitialWorld(CONFIGS[0], CONFIGS[1]);
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(545);
    const startChakra = world.fighters[1].chakra;

    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, CONFIGS);
    for (let i = 0; i < 8; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, CONFIGS);
    }
    expect(world.fighters[1].state).toBe('HITSTUN');

    stepWorld(world, { p1: InputBit.NONE, p2: InputBit.SUBSTITUTE }, CONFIGS);

    expect(world.fighters[1].state).toBe('SUBSTITUTION');
    expect(world.fighters[1].chakra).toBe(startChakra - 1);
    expect(world.fighters[1].subCooldownFrames).toBe(SUB_COOLDOWN_FRAMES);
    expect(world.fighters[1].invulnFrames).toBeGreaterThan(0);
    expect(world.decoys.length).toBe(1);
    expect(world.fighters[1].x).toBeLessThan(world.fighters[0].x);
    expect(world.events.some((e) => e.type === 'SUBSTITUTION')).toBe(true);

    // 无豆（0 查克拉）时即使替身不在冷却中也无法触发替身
    const wNoChakra = createInitialWorld(CONFIGS[0], CONFIGS[1]);
    wNoChakra.fighters[0].x = toFp(500);
    wNoChakra.fighters[1].x = toFp(545);
    wNoChakra.fighters[1].chakra = 0;
    stepWorld(wNoChakra, { p1: InputBit.ATTACK, p2: InputBit.NONE }, CONFIGS);
    for (let i = 0; i < 8; i++) {
      stepWorld(wNoChakra, { p1: InputBit.NONE, p2: InputBit.NONE }, CONFIGS);
    }
    expect(wNoChakra.fighters[1].state).toBe('HITSTUN');
    stepWorld(wNoChakra, { p1: InputBit.NONE, p2: InputBit.SUBSTITUTE }, CONFIGS);
    expect(wNoChakra.fighters[1].state).toBe('HITSTUN');
    expect(wNoChakra.fighters[1].subCooldownFrames).toBe(0);
    expect(wNoChakra.decoys.length).toBe(0);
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
    world.fighters[1].comboDamage = PROTECTION_DAMAGE_THRESHOLD - 200;
    world.fighters[1].protectionDamage = PROTECTION_DAMAGE_THRESHOLD - 200;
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

  it('triggers red protection during ultimate once total combo damage reaches 140% of threshold (10080)', () => {
    expect(PROTECTION_DAMAGE_THRESHOLD).toBe(7200);
    expect(PROTECTION_HIT_THRESHOLD).toBe(17);
    expect(YELLOW_PROTECTION_DAMAGE_THRESHOLD).toBe(4600);
    expect(ULTIMATE_PROTECTION_DAMAGE_THRESHOLD).toBe(10080);

    const maodie = getNinjaConfig('maodie');
    const pair: [NinjaConfig, NinjaConfig] = [maodie, GOUDIE_PUPPY_CONFIG];

    // 裸大（总伤 5500 < 10080）应打满 4 段且不触发红保
    const solo = createInitialWorld(pair[0], pair[1]);
    solo.fighters[0].x = toFp(420);
    solo.fighters[1].x = toFp(500);
    solo.fighters[0].chakra = 4;
    let soloHits = 0;
    let soloProtected = false;
    stepWorld(solo, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 200; i++) {
      stepWorld(solo, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      for (const e of solo.events) {
        if (e.type === 'HIT' && e.defenderSlot === 1) soloHits += 1;
        if (e.type === 'PROTECTION_TRIGGERED' && e.slot === 1) soloProtected = true;
      }
    }
    expect(soloHits).toBe(4);
    expect(soloProtected).toBe(false);

    // 卡红保接大（开大前已有 7000 保护值）：第 3 段累计跨过 10080（7000+920+1040+1180=10140）立刻触发红保，第 4 段（2360）被无敌挡掉
    const comboUlt = createInitialWorld(pair[0], pair[1]);
    comboUlt.fighters[0].x = toFp(420);
    comboUlt.fighters[1].x = toFp(500);
    comboUlt.fighters[0].chakra = 4;
    comboUlt.fighters[1].comboCount = 6;
    comboUlt.fighters[1].comboDamage = 7000;
    comboUlt.fighters[1].protectionDamage = 7000;
    comboUlt.fighters[1].state = 'HITSTUN';
    comboUlt.fighters[1].hitstunFrames = 45;
    let comboHits = 0;
    let comboProtected = false;
    let peakProtectionDamage = comboUlt.fighters[1].protectionDamage;
    let peakComboDamage = comboUlt.fighters[1].comboDamage;
    stepWorld(comboUlt, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 180; i++) {
      stepWorld(comboUlt, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      if (comboUlt.fighters[1].protectionDamage > peakProtectionDamage) {
        peakProtectionDamage = comboUlt.fighters[1].protectionDamage;
      }
      if (comboUlt.fighters[1].comboDamage > peakComboDamage) {
        peakComboDamage = comboUlt.fighters[1].comboDamage;
      }
      for (const e of comboUlt.events) {
        if (e.type === 'HIT' && e.defenderSlot === 1) comboHits += 1;
        if (e.type === 'PROTECTION_TRIGGERED' && e.slot === 1) comboProtected = true;
      }
    }
    expect(comboProtected).toBe(true);
    expect(comboHits).toBe(3);
    expect(peakProtectionDamage).toBeGreaterThanOrEqual(ULTIMATE_PROTECTION_DAMAGE_THRESHOLD);
    expect(peakComboDamage).toBeLessThan(7000 + 5500);
  });

  it('applies yellow protection (4600): 10% non-ult mitigation, ult ignores it, extra gravity & no ground bounce', () => {
    const maodie = getNinjaConfig('maodie');
    const pair: [NinjaConfig, NinjaConfig] = [maodie, GOUDIE_PUPPY_CONFIG];

    // 1) 黄保期间非奥义受击减伤 10%（2277 * 90% = 2049）
    const skillWorld = createInitialWorld(pair[0], pair[1]);
    skillWorld.fighters[0].x = toFp(420);
    skillWorld.fighters[1].x = toFp(500);
    skillWorld.fighters[1].comboCount = 4;
    skillWorld.fighters[1].comboDamage = YELLOW_PROTECTION_DAMAGE_THRESHOLD;
    skillWorld.fighters[1].protectionDamage = YELLOW_PROTECTION_DAMAGE_THRESHOLD;
    skillWorld.fighters[1].state = 'HITSTUN';
    skillWorld.fighters[1].hitstunFrames = 30;
    const hpBeforeSkill = skillWorld.fighters[1].hp;
    stepWorld(skillWorld, { p1: InputBit.SKILL1, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 20; i++) {
      stepWorld(skillWorld, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }
    const s1Dmg = maodie.moves.SKILL1.hitboxes[0].damage;
    expect(hpBeforeSkill - skillWorld.fighters[1].hp).toBe(
      Math.trunc((s1Dmg * YELLOW_PROTECTION_DAMAGE_PCT) / 100)
    );

    // 2) 奥义无视黄保减伤（首段保持满伤 920）
    const ultWorld = createInitialWorld(pair[0], pair[1]);
    ultWorld.fighters[0].x = toFp(420);
    ultWorld.fighters[1].x = toFp(500);
    ultWorld.fighters[0].chakra = 4;
    ultWorld.fighters[1].comboCount = 4;
    ultWorld.fighters[1].comboDamage = YELLOW_PROTECTION_DAMAGE_THRESHOLD;
    ultWorld.fighters[1].protectionDamage = YELLOW_PROTECTION_DAMAGE_THRESHOLD;
    ultWorld.fighters[1].state = 'HITSTUN';
    ultWorld.fighters[1].hitstunFrames = 50;
    let firstUltHitDamage = 0;
    stepWorld(ultWorld, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 45 && firstUltHitDamage === 0; i++) {
      stepWorld(ultWorld, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      for (const e of ultWorld.events) {
        if (e.type === 'HIT' && e.defenderSlot === 1) {
          firstUltHitDamage = e.damage;
          break;
        }
      }
    }
    expect(firstUltHitDamage).toBe(920);

    // 3) 黄保加重浮空重力 & 落地取消弹地直接倒地
    const normalFall = createInitialWorld(pair[0], pair[1]);
    const yellowFall = createInitialWorld(pair[0], pair[1]);
    for (const w of [normalFall, yellowFall]) {
      w.fighters[1].state = 'AIRBORNE';
      w.fighters[1].y = toFp(200);
      w.fighters[1].vy = 0;
      w.fighters[1].airHitsTaken = 0;
    }
    yellowFall.fighters[1].comboDamage = YELLOW_PROTECTION_DAMAGE_THRESHOLD;
    yellowFall.fighters[1].protectionDamage = YELLOW_PROTECTION_DAMAGE_THRESHOLD;
    stepFighterPhysics(normalFall.fighters[1]);
    stepFighterPhysics(yellowFall.fighters[1]);
    expect(normalFall.fighters[1].vy).toBe(-GRAVITY_FP);
    expect(yellowFall.fighters[1].vy).toBe(-(GRAVITY_FP + YELLOW_PROTECTION_EXTRA_GRAVITY_FP));

    // 高速砸地：普通状态弹地维持 AIRBORNE，黄保状态直接 KNOCKDOWN 不弹地
    normalFall.fighters[1].y = 100;
    normalFall.fighters[1].vy = -1200;
    yellowFall.fighters[1].y = 100;
    yellowFall.fighters[1].vy = -1200;
    stepFighterPhysics(normalFall.fighters[1]);
    stepFighterPhysics(yellowFall.fighters[1]);
    expect(normalFall.fighters[1].state).toBe('AIRBORNE');
    expect(normalFall.fighters[1].vy).toBeGreaterThan(0);
    expect(yellowFall.fighters[1].state).toBe('KNOCKDOWN');
    expect(yellowFall.fighters[1].vy).toBe(0);
  });

  it('applies 75% ground protection weight, emits YELLOW_PROTECTION_TRIGGERED, and halves red/ult overflow damage', () => {
    const maodie = getNinjaConfig('maodie');
    const ck = getNinjaConfig('ck_sword');

    // 1) 平地非浮空普攻：实际扣血与 comboDamage 为 100%，保护值仅按 75% 计入
    const groundPair: [NinjaConfig, NinjaConfig] = [maodie, GOUDIE_PUPPY_CONFIG];
    const groundWorld = createInitialWorld(groundPair[0], groundPair[1]);
    groundWorld.fighters[0].x = toFp(420);
    groundWorld.fighters[1].x = toFp(470);
    const startHp = groundWorld.fighters[1].hp;
    const expectedA1 = maodie.moves.A1.hitboxes[0].damage;
    stepWorld(groundWorld, { p1: InputBit.ATTACK, p2: InputBit.NONE }, groundPair);
    for (let i = 0; i < 12; i++) {
      stepWorld(groundWorld, { p1: InputBit.NONE, p2: InputBit.NONE }, groundPair);
    }
    expect(startHp - groundWorld.fighters[1].hp).toBe(expectedA1);
    expect(groundWorld.fighters[1].comboDamage).toBe(expectedA1);
    expect(groundWorld.fighters[1].protectionDamage).toBe(
      Math.trunc((expectedA1 * GROUND_GRAB_PROTECTION_WEIGHT_PCT) / 100)
    );

    // 2) 跨过 4600 黄保阈值时触发 YELLOW_PROTECTION_TRIGGERED 事件（供场上飘字使用）
    const yellowEventWorld = createInitialWorld(groundPair[0], groundPair[1]);
    yellowEventWorld.fighters[0].x = toFp(420);
    yellowEventWorld.fighters[1].x = toFp(500);
    yellowEventWorld.fighters[1].comboCount = 3;
    yellowEventWorld.fighters[1].comboDamage = 4200;
    yellowEventWorld.fighters[1].protectionDamage = 4200;
    yellowEventWorld.fighters[1].state = 'HITSTUN';
    yellowEventWorld.fighters[1].hitstunFrames = 30;
    let yellowEvents = 0;
    stepWorld(yellowEventWorld, { p1: InputBit.SKILL1, p2: InputBit.NONE }, groundPair);
    for (let i = 0; i < 20; i++) {
      stepWorld(yellowEventWorld, { p1: InputBit.NONE, p2: InputBit.NONE }, groundPair);
      yellowEvents += yellowEventWorld.events.filter((e) => e.type === 'YELLOW_PROTECTION_TRIGGERED').length;
    }
    expect(yellowEvents).toBe(1);
    expect(yellowEventWorld.fighters[1].protectionDamage).toBe(4200 + maodie.moves.SKILL1.hitboxes[0].damage);

    // 3) 单段高伤大招（CK 剑太虚巨剑 6000）在 6800 保护值接大时，超出 10080 的 2720 溢出伤害折半（3280 + 1360 = 4640）
    const ckPair: [NinjaConfig, NinjaConfig] = [ck, GOUDIE_PUPPY_CONFIG];
    const ckWorld = createInitialWorld(ckPair[0], ckPair[1]);
    ckWorld.fighters[0].x = toFp(420);
    ckWorld.fighters[1].x = toFp(520);
    ckWorld.fighters[0].chakra = 4;
    ckWorld.fighters[1].comboCount = 6;
    ckWorld.fighters[1].comboDamage = 6800;
    ckWorld.fighters[1].protectionDamage = 6800;
    ckWorld.fighters[1].state = 'HITSTUN';
    ckWorld.fighters[1].hitstunFrames = 90;
    const hpBeforeCkUlt = ckWorld.fighters[1].hp;
    let ckTriggeredRed = false;
    stepWorld(ckWorld, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, ckPair);
    for (let i = 0; i < 105; i++) {
      stepWorld(ckWorld, { p1: InputBit.NONE, p2: InputBit.NONE }, ckPair);
      if (ckWorld.events.some((e) => e.type === 'PROTECTION_TRIGGERED' && e.slot === 1)) {
        ckTriggeredRed = true;
      }
    }
    const expectedRoom = ULTIMATE_PROTECTION_DAMAGE_THRESHOLD - 6800; // 3280
    const expectedOverflow = 6000 - expectedRoom; // 2720
    const expectedDmg = expectedRoom + Math.trunc((expectedOverflow * PROTECTION_OVERFLOW_DAMAGE_PCT) / 100);
    expect(ckTriggeredRed).toBe(true);
    expect(hpBeforeCkUlt - ckWorld.fighters[1].hp).toBe(expectedDmg);
  });

  it('prevents combo-drop & float-drop protection resets (防断连/放落地洗保护) and decays only after safe neutral', () => {
    const maodie = getNinjaConfig('maodie');
    const pair: [NinjaConfig, NinjaConfig] = [maodie, GOUDIE_PUPPY_CONFIG];

    // 1) 平地打几下 -> 停手断连回 IDLE 等待 1 秒 -> 再回来打，保护值保留并顺畅触发黄保与红保
    {
      const w = createInitialWorld(pair[0], pair[1]);
      const [a, b] = w.fighters;
      a.x = toFp(420);
      b.x = toFp(500);
      // 每轮打 1 技能（2049），再故意完全停手等对手硬直/倒地起身无敌结束并在 IDLE 断连停顿 30 帧，再回来继续打
      let yellowCount = 0;
      let redCount = 0;
      for (let round = 0; round < 5; round++) {
        a.skill1CooldownFrames = 0;
        a.x = b.x - toFp(75);
        stepWorld(w, { p1: InputBit.SKILL1, p2: InputBit.NONE }, pair);
        for (let i = 0; i < 35; i++) {
          stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
          yellowCount += w.events.filter((e) => e.type === 'YELLOW_PROTECTION_TRIGGERED').length;
          redCount += w.events.filter((e) => e.type === 'PROTECTION_TRIGGERED').length;
        }
        if (redCount > 0) break;
        // 故意停手等对手完全恢复 IDLE 且无敌结束，再多空等 30 帧（0.5 秒 < 2.5 秒锁定期）
        for (let i = 0; i < 180 && (w.fighters[1].state !== 'IDLE' || b.invulnFrames > 0); i++) {
          stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
        }
        for (let i = 0; i < 30; i++) {
          stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
        }
        expect(w.fighters[1].state).toBe('IDLE');
        expect(b.comboCount).toBe(0);
        expect(b.protectionDamage).toBeGreaterThan(0);
      }
      expect(yellowCount).toBeGreaterThanOrEqual(1);
      expect(redCount).toBe(1);
      expect(b.protectionActive).toBe(true);
    }

    // 2) 浮空打几下 -> 空着让对手在空中落下倒地再起身 -> 无敌结束后立刻压起身，保护值与浮空次数仍完整保留
    {
      const w = createInitialWorld(pair[0], pair[1]);
      const [a, b] = w.fighters;
      a.x = toFp(420);
      b.x = toFp(500);
      b.state = 'AIRBORNE';
      b.y = toFp(90);
      b.vy = toFp(6);
      b.protectionDamage = 4000;
      b.protectionHits = 5;
      b.protectionHoldFrames = PROTECTION_DECAY_DELAY_FRAMES;
      b.airHitsTaken = 2;

      // 完全停手，让对手浮空落地 -> 倒地 -> 起身 -> 无敌结束
      for (let i = 0; i < 200 && (w.fighters[1].state !== 'IDLE' || b.invulnFrames > 0); i++) {
        stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      }
      expect(w.fighters[1].state).toBe('IDLE');
      expect(b.invulnFrames).toBe(0);
      expect(b.comboCount).toBe(0);
      // 起身无敌刚结束时，先前的 4000 保护值与浮空计数未被洗掉
      expect(b.protectionDamage).toBe(4000);
      expect(b.protectionHits).toBe(5);
      expect(b.airHitsTaken).toBe(2);

      // 对手立刻回来打 1 技能 -> 直接跨过 4600 触发黄保
      a.x = b.x - toFp(75);
      let hitYellow = false;
      stepWorld(w, { p1: InputBit.SKILL1, p2: InputBit.NONE }, pair);
      for (let i = 0; i < 20; i++) {
        stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
        if (w.events.some((e) => e.type === 'YELLOW_PROTECTION_TRIGGERED')) hitYellow = true;
      }
      expect(hitYellow).toBe(true);
      expect(b.protectionDamage).toBeGreaterThanOrEqual(YELLOW_PROTECTION_DAMAGE_THRESHOLD);
    }

    // 3) 真正脱战满 2.5 秒（150 帧）后开始按每帧 40 平稳衰减归零；交替身立即清空
    {
      const w = createInitialWorld(pair[0], pair[1]);
      const [, b] = w.fighters;
      b.protectionDamage = 1200;
      b.protectionHits = 4;
      b.protectionHoldFrames = PROTECTION_DECAY_DELAY_FRAMES;
      b.airHitsTaken = 2;

      // 锁定期内（150 帧）保持不变
      for (let i = 0; i < PROTECTION_DECAY_DELAY_FRAMES; i++) {
        stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      }
      expect(b.protectionDamage).toBe(1200);
      expect(b.protectionHoldFrames).toBe(0);

      // 锁定期满后开始衰减（每帧 -40）
      stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      expect(b.protectionDamage).toBe(1200 - PROTECTION_DECAY_PER_FRAME);

      // 继续安全拉扯直到归零
      for (let i = 0; i < 40; i++) {
        stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      }
      expect(b.protectionDamage).toBe(0);
      expect(b.protectionHits).toBe(0);
      expect(b.airHitsTaken).toBe(0);

      // 替身脱困立即清零所有保护累计
      b.state = 'HITSTUN';
      b.hitstunFrames = 30;
      b.protectionDamage = 5000;
      b.protectionHits = 8;
      b.protectionHoldFrames = PROTECTION_DECAY_DELAY_FRAMES;
      b.chakra = 2;
      stepWorld(w, { p1: InputBit.NONE, p2: InputBit.SUBSTITUTE }, pair);
      expect(b.state).toBe('SUBSTITUTION');
      expect(b.protectionDamage).toBe(0);
      expect(b.protectionHits).toBe(0);
      expect(b.protectionHoldFrames).toBe(0);
    }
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

describe('拾柒（小时候）专属战斗机制', () => {
  const SHIQI_PAIR: [NinjaConfig, NinjaConfig] = [
    SHIQI_YOUNG_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能掷刃未命中时短刀插地并禁用平A，用2技能突进捡起后解锁并释放强化平A', () => {
    const world = createInitialWorld(SHIQI_YOUNG_CONFIG, SHIQI_YOUNG_CONFIG);
    // 拉开足够远的距离确保 1 技能飞刀打空落地
    world.fighters[0].x = toFp(260);
    world.fighters[1].x = toFp(1200);

    // 释放 1 技能掷刃
    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, SHIQI_PAIR);
    for (let i = 0; i < 45; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, SHIQI_PAIR);
    }

    // 刀已落在地上，角色处于无刀状态
    expect(world.fighters[0].weaponDropped).toBe(true);
    expect(world.groundItems.length).toBe(1);

    // 丢刀期间按平A必须被禁用
    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, SHIQI_PAIR);
    expect(world.fighters[0].state).not.toBe('ATTACK');

    // 使用 2 技能疾步突进 + 前进冲向地上的短刀将其捡起
    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, SHIQI_PAIR);
    expect(world.fighters[0].state).toBe('ATTACK');
    expect(world.fighters[0].currentMove).toBe('SKILL2');

    let pickedUp = false;
    for (let i = 0; i < 60; i++) {
      stepWorld(world, { p1: InputBit.RIGHT, p2: InputBit.NONE }, SHIQI_PAIR);
      if (!world.fighters[0].weaponDropped && world.fighters[0].empoweredBasicFrames > 0) {
        pickedUp = true;
        break;
      }
    }

    expect(pickedUp).toBe(true);
    expect(world.groundItems.length).toBe(0);

    // 等 2 技能收招或直接按平A触发【强化平A】
    for (let i = 0; i < 20; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, SHIQI_PAIR);
    }
    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, SHIQI_PAIR);
    expect(world.fighters[0].currentMove).toBe('A_EMPOWERED');
    expect(world.fighters[0].empoweredBasicFrames).toBe(0);
  });

  it('1技能掷刃命中敌人时短刀直接收回，不禁用平A', () => {
    const world = createInitialWorld(SHIQI_YOUNG_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(610);

    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, SHIQI_PAIR);
    for (let i = 0; i < 30; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, SHIQI_PAIR);
    }

    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp);
    expect(world.fighters[0].weaponDropped).toBe(false);
    expect(world.groundItems.length).toBe(0);
  });

  it('3技能·刀分裂在4颗奥义豆时消耗查克拉并分裂发射5把灵光短刀', () => {
    const world = createInitialWorld(SHIQI_YOUNG_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].chakra = 4;
    world.fighters[0].x = toFp(300);
    world.fighters[1].x = toFp(1200);

    let spawnedDaggers = 0;
    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, SHIQI_PAIR);
    expect(world.fighters[0].chakra).toBe(0);

    for (let i = 0; i < 60; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, SHIQI_PAIR);
      for (const ev of world.events) {
        if (ev.type === 'PROJECTILE_SPAWN' && ev.kind === 'SPIRIT_DAGGER') {
          spawnedDaggers += 1;
        }
      }
    }

    expect(spawnedDaggers).toBe(5);
  });

  it('普攻支持丝滑连满三套（A1→A2→A3 × 3，共 9 连击不断连）', () => {
    const world = createInitialWorld(SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG);
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(480);

    let seq = '';
    let maxCombo = 0;
    for (let t = 0; t < 460; t++) {
      stepWorld(world, { p1: InputBit.HOLD_ATTACK, p2: InputBit.NONE }, pair);
      for (const ev of world.events) {
        if (ev.type === 'HIT' && ev.attackerSlot === 0) {
          seq += world.fighters[0].currentMove?.[1] ?? '';
          if (ev.comboCount > maxCombo) maxCombo = ev.comboCount;
        }
      }
    }
    expect(maxCombo).toBe(9);
    expect(seq).toBe('123123123');
  });
});

describe('狗爹（小时候）专属战斗机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    GOUDIE_PUPPY_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能同时召唤歪瓜与丸子双线冲锋并命中敌人，且单次释放最多只获取1颗奥义豆', () => {
    const world = createInitialWorld(GOUDIE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(560);
    world.fighters[0].chakra = 0;

    const spawned: string[] = [];
    let hits = 0;
    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 45; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      for (const ev of world.events) {
        if (ev.type === 'PROJECTILE_SPAWN') {
          spawned.push(ev.kind);
        } else if (ev.type === 'HIT' && ev.attackerSlot === 0) {
          hits += 1;
        }
      }
    }

    expect(spawned).toContain('PUPPY_WAIGUA');
    expect(spawned).toContain('PUPPY_WANZI');
    expect(hits).toBeGreaterThanOrEqual(2);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp);
    expect(world.fighters[0].chakra).toBe(1);
  });

  it('2技能尾巴抓取命中时触发尾巴缠绕强控，未命中则无后续控制', () => {
    // 命中分支
    const wHit = createInitialWorld(GOUDIE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    wHit.fighters[0].x = toFp(500);
    wHit.fighters[1].x = toFp(575);

    let grabbed = false;
    stepWorld(wHit, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 18; i++) {
      stepWorld(wHit, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      if (wHit.events.some((e) => e.type === 'TAIL_GRAB_HIT')) {
        grabbed = true;
        break;
      }
    }
    expect(grabbed).toBe(true);
    expect(wHit.fighters[1].grabbedByTailFrames).toBeGreaterThan(20);

    // 未命中分支
    const wMiss = createInitialWorld(GOUDIE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    wMiss.fighters[0].x = toFp(300);
    wMiss.fighters[1].x = toFp(900);
    stepWorld(wMiss, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 35; i++) {
      stepWorld(wMiss, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(wMiss.fighters[1].grabbedByTailFrames).toBe(0);
    expect(wMiss.fighters[0].state).toBe('IDLE');
  });

  it('3技能触发红眼狂暴：赋予588帧（9.8秒）狂暴与开启霸体、移速与伤害提升且技能CD翻倍冷却', () => {
    const world = createInitialWorld(GOUDIE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].chakra = 4;
    world.fighters[0].skill1CooldownFrames = 200;

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].berserkFrames).toBe(588);
    expect(world.fighters[0].scrollArmorFrames).toBeGreaterThanOrEqual(80);
    expect(world.events.some((e) => e.type === 'BERSERK_START')).toBe(true);

    // 推进 10 帧，狂暴期间技能 CD 应减少 20 帧（2x 冷却加速）
    const cdBefore = world.fighters[0].skill1CooldownFrames;
    for (let i = 0; i < 10; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(cdBefore - world.fighters[0].skill1CooldownFrames).toBe(20);
  });

  it('支持狗爹完整 5 段平A连招派生（A1→A2→A3→A4扑倒→A5击飞）', () => {
    const world = createInitialWorld(GOUDIE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(980); // 空挥验证 5 段取消链

    const seenMoves = new Set<string>();
    for (let f = 0; f < 160; f++) {
      const pressAttack = f % 10 === 0 ? InputBit.ATTACK : InputBit.NONE;
      stepWorld(world, { p1: pressAttack, p2: InputBit.NONE }, PAIR);
      if (world.fighters[0].currentMove) {
        seenMoves.add(world.fighters[0].currentMove);
      }
    }

    expect(seenMoves.has('A1')).toBe(true);
    expect(seenMoves.has('A2')).toBe(true);
    expect(seenMoves.has('A3')).toBe(true);
    expect(seenMoves.has('A4')).toBe(true);
    expect(seenMoves.has('A5')).toBe(true);
  });
});

describe('歪瓜（小时候）专属战斗机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    WAIGUA_PUPPY_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能·外挂确定性随机触发三选一，且双端仿真结果与哈希完全一致', () => {
    const w1 = createInitialWorld(WAIGUA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    const w2 = createInitialWorld(WAIGUA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);

    stepWorld(w1, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    stepWorld(w2, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);

    const ev1 = w1.events.find((e) => e.type === 'CHEAT_TRIGGERED');
    const ev2 = w2.events.find((e) => e.type === 'CHEAT_TRIGGERED');
    expect(ev1).toBeDefined();
    expect(ev1).toEqual(ev2);
    expect(computeWorldHash(w1)).toBe(computeWorldHash(w2));

    // 验证不同种子能覆盖全部 3 种外挂效果（无敌3s / 瞬身背后 / 加速5s）
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const w = createInitialWorld(WAIGUA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
      w.rngState = seed * 9973;
      stepWorld(w, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
      const ev = w.events.find((e) => e.type === 'CHEAT_TRIGGERED');
      if (ev && ev.type === 'CHEAT_TRIGGERED') {
        seen.add(ev.effect);
      }
    }
    expect(seen.has('INVULN_3S')).toBe(true);
    expect(seen.has('TELEPORT_BEHIND')).toBe(true);
    expect(seen.has('SPEED_5S')).toBe(true);
  });

  it('2技能·寒冰哈气命中敌人造成伤害并施加减速，显著降低移动速度', () => {
    const world = createInitialWorld(WAIGUA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(610);

    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 30; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp);
    expect(world.fighters[1].slowFrames).toBeGreaterThan(100);
  });

  it('3技能·召唤冰柱消耗4颗奥义豆，大范围砸落造成高伤并附带减速', () => {
    const world = createInitialWorld(WAIGUA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].chakra = 4;
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(595);

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].chakra).toBe(0);

    for (let i = 0; i < 45; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 2000);
    expect(world.fighters[1].slowFrames).toBeGreaterThan(100);
  });
});

describe('丸子（小时候）专属战斗机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    WANZI_PUPPY_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能·推雪球生成滚动雪球飞行道具，多段碾压敌人并附加减速', () => {
    const world = createInitialWorld(WANZI_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(460);
    world.fighters[1].x = toFp(600);

    let spawnedSnowball = false;
    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 42; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      if (world.events.some((e) => e.type === 'PROJECTILE_SPAWN' && e.kind === 'SNOWBALL')) {
        spawnedSnowball = true;
      }
    }

    expect(spawnedSnowball).toBe(true);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp);
    expect(world.fighters[1].slowFrames).toBeGreaterThan(0);
  });

  it('2技能复用狗爹尾巴缠绕，命中时强控敌人', () => {
    const world = createInitialWorld(WANZI_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(575);

    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 16; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(world.fighters[1].grabbedByTailFrames).toBeGreaterThan(20);
  });

  it('3技能·召唤狗爹歪瓜打成一团消耗4豆并造成多段爆发击飞', () => {
    const world = createInitialWorld(WANZI_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].chakra = 4;
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(580);

    let hits = 0;
    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].chakra).toBe(0);

    for (let i = 0; i < 170; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      hits += world.events.filter((e) => e.type === 'HIT').length;
    }

    expect(hits).toBeGreaterThanOrEqual(3);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 2000);
  });
});

describe('hitstop button buffering', () => {
  const pair: [NinjaConfig,NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];
  for (const tap of [true,false]) it(tap?'queues a short attack press during freeze':'does not repeat held attack',()=>{
    const w=createInitialWorld(...pair);
    w.fighters[1].x=w.fighters[0].x+toFp(48);
    const tick=(p1:number)=>stepWorld(w,{p1,p2:0},pair);
    tick(InputBit.ATTACK);
    for(let i=0;i<10&&!w.hitstopFrames;i++)tick(tap?0:InputBit.ATTACK);
    expect(w.hitstopFrames).toBeGreaterThan(1);
    const freeze=w.fighters[0].stateFrame;
    tick(InputBit.ATTACK);
    expect(w.fighters[0].stateFrame).toBe(freeze);
    let chained=false;
    for(let i=0;i<22;i++){
      tick(tap?0:InputBit.ATTACK);
      chained ||= w.fighters[0].currentMove==='A2';
    }
    expect(chained).toBe(tap);
  });
});

describe('哈哈（HAHA）专属战斗机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    HAHA_PUPPY_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能·吐水（口水）发射口水弹命中敌人造成伤害并减速', () => {
    const world = createInitialWorld(HAHA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(620);

    let spawned = false;
    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 32; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      if (world.events.some((e) => e.type === 'PROJECTILE_SPAWN' && e.kind === 'DROOL_SHOT')) {
        spawned = true;
      }
    }

    expect(spawned).toBe(true);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp);
    expect(world.fighters[1].slowFrames).toBeGreaterThan(0);
  });

  it('2技能·向前扑：扑空解锁二段甩尾横扫（SKILL2_B），扑中则直接抓取且不解锁二段', () => {
    // 扑空分支 -> 解锁 SKILL2_B
    const wMiss = createInitialWorld(HAHA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    wMiss.fighters[0].x = toFp(300);
    wMiss.fighters[1].x = toFp(1050);

    stepWorld(wMiss, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 30; i++) {
      stepWorld(wMiss, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(wMiss.fighters[0].skill2Stage2Frames).toBeGreaterThan(100);

    // 再次按下 2 技能触发二段大尾巴横扫
    stepWorld(wMiss, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    expect(wMiss.fighters[0].currentMove).toBe('SKILL2_B');
    expect(wMiss.fighters[0].skill2Stage2Frames).toBe(0);

    // 扑中分支 -> 抓取强控，不解锁二段
    const wHit = createInitialWorld(HAHA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    wHit.fighters[0].x = toFp(500);
    wHit.fighters[1].x = toFp(575);
    stepWorld(wHit, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 34; i++) {
      stepWorld(wHit, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(wHit.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp);
    expect(wHit.fighters[0].skill2Stage2Frames).toBe(0);
  });

  it('平A五段（晕了）期间自带霸体，受击不会被打断硬直', () => {
    const world = createInitialWorld(HAHA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(545);
    // 直接切入 5A 晕了状态测试霸体窗口
    world.fighters[0].state = 'ATTACK';
    world.fighters[0].currentMove = 'A5';
    world.fighters[0].stateFrame = 2;

    // P2 发起普攻命中处于 5A 的哈哈
    stepWorld(world, { p1: InputBit.NONE, p2: InputBit.ATTACK }, PAIR);
    for (let i = 0; i < 10; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(world.fighters[0].hp).toBeLessThan(HAHA_PUPPY_CONFIG.maxHp);
    expect(world.fighters[0].state).toBe('ATTACK');
    expect(world.fighters[0].currentMove).toBe('A5');
  });

  it('3技能·口水蓄力炮消耗4豆并造成多段爆发高伤与减速', () => {
    const world = createInitialWorld(HAHA_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].chakra = 4;
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(610);

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].chakra).toBe(0);

    for (let i = 0; i < 170; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 2200);
    expect(world.fighters[1].slowFrames).toBeGreaterThan(60);
  });
});

describe('狗爷（GOU YE）专属战斗机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    GOUYE_PUPPY_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能·团成一个球滚动期间可自由控制2.5D方向并撞击敌人', () => {
    const world = createInitialWorld(GOUYE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(400);
    world.fighters[0].z = toFp(100);
    world.fighters[1].x = toFp(560);
    world.fighters[1].z = toFp(150);

    const startZ = world.fighters[0].z;
    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);

    // 滚动期间按住右下方向，验证 Z 轴确实向下转向并撞到敌人
    for (let i = 0; i < 35; i++) {
      stepWorld(world, { p1: InputBit.RIGHT | InputBit.DOWN, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[0].z).toBeGreaterThan(startZ + toFp(25));
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp);
  });

  it('3技能·裂地轰击结束后地面留下小裂痕，敌人碰到会持续扣血', () => {
    const world = createInitialWorld(GOUYE_PUPPY_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].chakra = 4;
    world.fighters[0].x = toFp(350);
    world.fighters[0].z = toFp(120);
    // 先把对手放远，确保对手不受奥义本体伤害，专门测试踩到地面裂痕的扣血
    world.fighters[1].x = toFp(1100);
    world.fighters[1].z = toFp(120);

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 145; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.hazardZones.length).toBe(1);
    const crack = world.hazardZones[0];
    expect(crack.kind).toBe('GROUND_CRACK');

    // 把对手移到地面裂痕上，验证会持续触发扣血
    world.fighters[1].x = crack.x;
    world.fighters[1].z = crack.z;
    const hpBefore = world.fighters[1].hp;

    for (let i = 0; i < 40; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(world.fighters[1].hp).toBeLessThan(hpBefore - 200);
  });
});

describe('response timing',()=>{
  it('uses a late normal press after the full recovery of an ultimate',()=>{
    const pair:[NinjaConfig,NinjaConfig]=[SHIQI_YOUNG_CONFIG,GOUDIE_PUPPY_CONFIG];
    const w=createInitialWorld(...pair);
    const f=w.fighters[0];
    f.state='ATTACK';
    f.currentMove='ULTIMATE';
    f.stateFrame=pair[0].moves.ULTIMATE.totalFrames-4;
    stepWorld(w,{p1:InputBit.ATTACK,p2:0},pair);
    expect(f.currentMove).toBe('ULTIMATE');
    for(let t=0;t<3;t++)stepWorld(w,{p1:0,p2:0},pair);
    expect(f.currentMove).toBe('A1');
    expect(f.stateFrame).toBe(0);
  });

  it('drains confirmed backlog in order without inventing inputs',()=>{
    const driver=new LockstepDriver(CONFIGS,2);
    const expected=createInitialWorld(...CONFIGS);
    for(let i=0;i<8;i++)driver.allocateLocalInputFrame();
    for(let i=1;i<=10;i++){
      const input={p1:i===6?InputBit.RIGHT:0,p2:0};
      if(i>2)driver.receiveBundle(i,input);
      stepWorld(expected,input,CONFIGS);
    }
    expect(driver.canCatchUp).toBe(true);
    while(driver.canCatchUp)expect(driver.stepIfReady().stepped).toBe(true);
    expect(driver.inputLead).toBe(3);
    for(let i=0;i<3;i++)driver.stepIfReady();
    expect(computeWorldHash(driver.world)).toBe(computeWorldHash(expected));
    expect(driver.stepIfReady().stepped).toBe(false);
  });
});

describe('movement and attack handoff', () => {
  const roster = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG, WAIGUA_PUPPY_CONFIG,
    WANZI_PUPPY_CONFIG, HAHA_PUPPY_CONFIG, GOUYE_PUPPY_CONFIG];
  function scenario(cfg:NinjaConfig) {
    const pair:[NinjaConfig,NinjaConfig] = [cfg, SHIQI_YOUNG_CONFIG];
    const w=createInitialWorld(...pair);
    const f=w.fighters[0];
    const tick=(p1:number)=>stepWorld(w,{p1,p2:0},pair);
    return {w,f,tick};
  }
  for(const cfg of roster) {
    it(cfg.id+' carries diagonal movement into A1 without losing the commanded skill',()=>{
      const {f,tick}=scenario(cfg);
      const dir=InputBit.RIGHT|InputBit.DOWN;
      tick(dir);
      const {x,z}=f;
      tick(dir|InputBit.ATTACK);
      expect(f.x).toBeGreaterThan(x);
      expect(f.z).toBeGreaterThan(z);
      tick(dir|InputBit.SKILL1);
      tick(dir|InputBit.ATTACK);
      expect(f.bufferedMove).toBe('SKILL1');
      const cancel=cfg.moves.A1.cancelWindow!.startFrame;
      for(let i=2;i<cancel;i++)tick(InputBit.LEFT);
      expect(f.currentMove).toBe('SKILL1');
      expect(f.facing).toBe(-1);
    });
  }
  it('remembers a flick during hitstop when the stick is released before cancel',()=>{
    const {w,f,tick}=scenario(SHIQI_YOUNG_CONFIG);
    tick(InputBit.ATTACK);
    w.hitstopFrames=2;
    tick(InputBit.LEFT|InputBit.SKILL2);
    tick(0);
    for(let i=0;i<7;i++)tick(0);
    expect(f.currentMove).toBe('SKILL2');
    expect(f.facing).toBe(-1);
  });
  it('keeps dash impulse and restores held movement on the first free frame',()=>{
    const {f,tick}=scenario(SHIQI_YOUNG_CONFIG);
    tick(InputBit.SKILL2);
    for(let i=0;i<3;i++)tick(InputBit.LEFT);
    expect(f.vx).toBeGreaterThan(0);
    for(let i=3;i<SHIQI_YOUNG_CONFIG.moves.SKILL2.totalFrames;i++)tick(InputBit.LEFT);
    expect(f.state).toBe('MOVE');
    expect(f.vx).toBe(-Math.trunc(toFp(SHIQI_YOUNG_CONFIG.moveSpeedX)*115/100));
    tick(0);
    expect(f.vx).toBe(0);
  });
});

describe('mobile held attack',()=>{
  const held=InputBit.HOLD_ATTACK;
  const roster=[SHIQI_YOUNG_CONFIG,GOUDIE_PUPPY_CONFIG,WAIGUA_PUPPY_CONFIG,
    WANZI_PUPPY_CONFIG,HAHA_PUPPY_CONFIG,GOUYE_PUPPY_CONFIG,GOUJUN_BEAR_CONFIG,NAIWA_FROG_CONFIG,XIAOHEIZI_KUN_CONFIG,BOHE_CAT_CONFIG];
  function fight(cfg:NinjaConfig){
    const pair:[NinjaConfig,NinjaConfig]=[cfg,SHIQI_YOUNG_CONFIG];
    const w=createInitialWorld(...pair);
    w.fighters[0].x=toFp(140);
    w.fighters[1].x=toFp(1300);
    const f=w.fighters[0];
    const step=(p1:number)=>stepWorld(w,{p1,p2:0},pair);
    return {w,f,step};
  }
  for(const cfg of roster){
    it(cfg.id+' repeats the entire chain without a queued follow-up after release',()=>{
      const {f,step}=fight(cfg);
      const chain:string[]=[];
      const expected=(cfg===BOHE_CAT_CONFIG||cfg===XIAOHEIZI_KUN_CONFIG||cfg===NAIWA_FROG_CONFIG)?['A1','A2','A3','A4']:cfg===SHIQI_YOUNG_CONFIG?['A1','A2','A3']:['A1','A2','A3','A4','A5'];
      for(let t=0;t<330 && chain.length<=expected.length;t++){
        step(held);
        if(f.currentMove && !f.stateFrame)chain.push(f.currentMove);
      }
      expect(chain).toEqual([...expected,'A1']);
      for(let i=0;i<cfg.moves.A1.totalFrames+8;i++){
        step(InputBit.DOWN);
        expect([null,'A1']).toContain(f.currentMove);
      }
      expect(f.state).toBe('MOVE');
    });
    it(cfg.id+' keeps steering and gives a skill priority over an automatic normal',()=>{
      const {f,step}=fight(cfg);
      const steer=held|InputBit.DOWN;
      step(steer);
      const initial=f.z;
      step(steer|InputBit.SKILL2);
      for(let i=1;i<cfg.moves.A1.cancelWindow!.startFrame;i++)step(steer);
      expect(f.currentMove).toBe('SKILL2');
      expect(f.z).toBeGreaterThan(initial);
      for(let i=0;i<60;i++)step(held);
      expect(f.currentMove).toMatch(/^A/);
    });
  }
  it('release during hitstop suppresses auto-repeat, but keeps an explicit skill',()=>{
    for(const skill of [0,InputBit.SKILL1]){
      const {f,step,w}=fight(GOUDIE_PUPPY_CONFIG);
      step(held);
      w.hitstopFrames=3;
      step(held|skill);step(0);step(0);
      for(let i=0;i<7;i++)step(0);
      expect(f.currentMove).toBe(skill?'SKILL1':'A1');
    }
  });
  it('respects weapon restrictions and keeps manual keyboard taps edge-triggered',()=>{
    const {f,step}=fight(SHIQI_YOUNG_CONFIG);
    f.weaponDropped=true;step(held);
    expect(f.currentMove).toBeNull();
    f.weaponDropped=false;
    for(let i=0;i<SHIQI_YOUNG_CONFIG.moves.A1.totalFrames+8;i++)step(InputBit.ATTACK);
    expect(f.currentMove).toBeNull();
  });
  it('finishes skills before resuming automatic attacks and preserves miss follow-ups',()=>{
    for(const [cfg,key,slot] of [
      [HAHA_PUPPY_CONFIG,InputBit.SKILL2,'SKILL2'],
      [GOUYE_PUPPY_CONFIG,InputBit.SKILL1,'SKILL1']
    ] as const){
      const {f,step}=fight(cfg);
      step(held|key);
      for(let i=1;i<cfg.moves[slot].totalFrames;i++){
        step(held);
        expect(f.currentMove).toBe(slot);
      }
      step(held);
      expect(f.currentMove).toBe('A1');
      if(slot==='SKILL2')expect(f.skill2Stage2Frames).toBeGreaterThan(0);
    }
  });
});

describe('10 角色实战平衡调优与速查卡完整性', () => {
  it('单次格挡招式抵挡多段攻击时最多只回复1颗奥义豆', () => {
    const PAIR: [NinjaConfig, NinjaConfig] = [GOUJUN_BEAR_CONFIG, WAIGUA_PUPPY_CONFIG];
    const world = createInitialWorld(GOUJUN_BEAR_CONFIG, WAIGUA_PUPPY_CONFIG);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(570);
    world.fighters[0].chakra = 0;

    // 歪瓜释放 3 段寒冰哈气，狗狗君持续用帽子格挡
    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.SKILL2 }, PAIR);
    for (let i = 0; i < 34; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[0].hp).toBe(GOUJUN_BEAR_CONFIG.maxHp);
    expect(world.fighters[0].chakra).toBeLessThanOrEqual(1);
  });

  it('全部已注册角色均拥有完整的选角技能速查卡', () => {
    const fighters = listNinjas();
    expect(fighters.length).toBeGreaterThanOrEqual(10);
    for (const cfg of fighters) {
      const card = getFighterSkillCard(cfg.id);
      expect(card.id).toBe(cfg.id);
      expect(card.roleTag.length).toBeGreaterThan(0);
      expect(card.skill1.length).toBeGreaterThan(4);
      expect(card.skill2.length).toBeGreaterThan(4);
      expect(card.skill3.length).toBeGreaterThan(4);
    }
  });
});

describe('20000 基准血量档位、大招≥22%核验与火影决斗场 3v3 车轮生存战', () => {
  it('全部正式角色均处于 19200~22000（基准 20000）特色血量档位', () => {
    const fighters = listNinjas().filter((c) => c.id !== 'prototype');
    expect(fighters.length).toBe(17);
    for (const cfg of fighters) {
      expect(cfg.maxHp).toBeGreaterThanOrEqual(19200);
      expect(cfg.maxHp).toBeLessThanOrEqual(22000);
    }
  });

  it('伤害性大招以27%(5400)为基准按范围与效果分档（4600~6000），加成性大招（狗爹/牢大）直伤克制并补强觉醒增益，牢大支持双强化普攻叠加增伤', () => {
    const target = GOUDIE_PUPPY_CONFIG; // 20000 基准木桩
    const damageUlts: Array<[NinjaConfig, number, number]> = [
      [SHIQI_YOUNG_CONFIG, 150, 165],
      [WAIGUA_PUPPY_CONFIG, 115, 190],
      [WANZI_PUPPY_CONFIG, 100, 230],
      [HAHA_PUPPY_CONFIG, 160, 200],
      [GOUYE_PUPPY_CONFIG, 115, 180],
      [GOUJUN_BEAR_CONFIG, 140, 140],
      [NAIWA_FROG_CONFIG, 75, 210],
      [XIAOHEIZI_KUN_CONFIG, 100, 235],
      [BOHE_CAT_CONFIG, 160, 245],
      [TAIDI_PANDA_CONFIG, 100, 245],
    ];
    for (const [cfg, dist, frames] of damageUlts) {
      const pair: [NinjaConfig, NinjaConfig] = [cfg, target];
      const w = createInitialWorld(cfg, target);
      w.fighters[0].x = toFp(420);
      w.fighters[1].x = toFp(420 + dist);
      w.fighters[0].chakra = 4;
      stepWorld(w, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, pair);
      for (let i = 0; i < frames; i++) {
        stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      }
      const dealt = target.maxHp - w.fighters[1].hp;
      expect(dealt, `${cfg.name} 伤害性大招实际伤害=${dealt}`).toBeGreaterThanOrEqual(4600);
      expect(dealt, `${cfg.name} 伤害性大招实际伤害=${dealt}`).toBeLessThanOrEqual(6000);
    }

    // 加成性大招：狗爹（红眼狂暴 11s + 初始霸体 3.5s）与牢大（雷霆觉醒 8.5s + 大招强化普攻 8.5s）
    const buffUlts: Array<[NinjaConfig, number, number]> = [
      [GOUDIE_PUPPY_CONFIG, 65, 115],
      [SIKONG_THUNDER_CONFIG, 100, 220],
    ];
    for (const [cfg, dist, frames] of buffUlts) {
      const pair: [NinjaConfig, NinjaConfig] = [cfg, target];
      const w = createInitialWorld(cfg, target);
      w.fighters[0].x = toFp(420);
      w.fighters[1].x = toFp(420 + dist);
      w.fighters[0].chakra = 4;
      stepWorld(w, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, pair);
      expect(w.fighters[0].berserkFrames, `${cfg.name} 觉醒时长`).toBeGreaterThanOrEqual(500);
      for (let i = 0; i < frames; i++) {
        stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      }
      const dealt = target.maxHp - w.fighters[1].hp;
      // 加成性大招直伤克制（低于 4600），战力重心放在高额觉醒加成
      expect(dealt, `${cfg.name} 加成性大招直伤=${dealt}`).toBeGreaterThanOrEqual(2500);
      expect(dealt, `${cfg.name} 加成性大招直伤=${dealt}`).toBeLessThan(4600);
    }

    // 牢大专属：大招赋予的持续强化普攻 + 技能赋予的强化普攻可叠加触发「双雷强化A」(+45% 额外伤害)
    const laodaPair: [NinjaConfig, NinjaConfig] = [SIKONG_THUNDER_CONFIG, target];
    // 1) 单层（仅技能强化普攻 + 同样处于狂暴态，排除狂暴干扰对比纯叠加倍率）
    const wSingle = createInitialWorld(SIKONG_THUNDER_CONFIG, target);
    wSingle.fighters[0].x = toFp(420);
    wSingle.fighters[1].x = toFp(500);
    wSingle.fighters[0].berserkFrames = 300;
    wSingle.fighters[0].empoweredBasicFrames = 240;
    stepWorld(wSingle, { p1: InputBit.ATTACK, p2: InputBit.NONE }, laodaPair);
    for (let i = 0; i < 16; i++) stepWorld(wSingle, { p1: InputBit.NONE, p2: InputBit.NONE }, laodaPair);
    const singleDmg = target.maxHp - wSingle.fighters[1].hp;

    // 2) 双层叠加（大招强化普攻 + 技能强化普攻同时激活）
    const wStacked = createInitialWorld(SIKONG_THUNDER_CONFIG, target);
    wStacked.fighters[0].x = toFp(420);
    wStacked.fighters[1].x = toFp(500);
    wStacked.fighters[0].berserkFrames = 300;
    wStacked.fighters[0].ultEmpoweredBasicFrames = 510;
    wStacked.fighters[0].empoweredBasicFrames = 240;
    stepWorld(wStacked, { p1: InputBit.ATTACK, p2: InputBit.NONE }, laodaPair);
    expect(wStacked.fighters[0].stackedEmpoweredActive).toBe(true);
    for (let i = 0; i < 16; i++) stepWorld(wStacked, { p1: InputBit.NONE, p2: InputBit.NONE }, laodaPair);
    const stackedDmg = target.maxHp - wStacked.fighters[1].hp;

    expect(stackedDmg).toBeGreaterThan(Math.round(singleDmg * 1.4));
    // 消耗技能层后，大招持续强化普攻依然保留，等待下一次技能再叠加
    expect(wStacked.fighters[0].empoweredBasicFrames).toBe(0);
    expect(wStacked.fighters[0].ultEmpoweredBasicFrames).toBeGreaterThan(450);
  });

  it('3v3 车轮战：击倒对手前2名角色时胜者留场回15%血并换下位，击倒全部3人后才决出整场胜负', () => {
    const p1Team = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG, NAIWA_FROG_CONFIG];
    const p2Team = [GOUYE_PUPPY_CONFIG, WAIGUA_PUPPY_CONFIG, GOUJUN_BEAR_CONFIG];
    const world = createInitialWorld(p1Team, p2Team);

    // 第 1 局：让 P1 处于残血 8000、3 豆，一刀补掉残血 P2 第 1 人
    world.fighters[0].hp = 8000;
    world.fighters[0].chakra = 3;
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(545);
    world.fighters[1].hp = 100;

    let sawRoundEnd = false;
    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, [p1Team[0], p2Team[0]], getNinjaConfig);
    for (let i = 0; i < 12; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, [p1Team[0], p2Team[0]], getNinjaConfig);
      if (world.events.some((e) => e.type === 'ROUND_END')) {
        sawRoundEnd = true;
      }
    }

    // 第 1 人倒下后未结束整场，进入 90 帧换人过渡
    expect(sawRoundEnd).toBe(true);
    expect(world.winnerSlot).toBeNull();
    expect(world.teams[1].defeatedCount).toBe(1);
    expect(world.roundTransitionFrames).toBeGreaterThan(0);

    // 跑完换人过渡期：进入第 2 局，P1 拾柒留场且回复 15% 最大血量 + 保留 3 豆，P2 换上满血歪瓜！
    for (let i = 0; i < 95; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, [p1Team[0], p2Team[0]], getNinjaConfig);
    }
    expect(world.roundNumber).toBe(2);
    expect(world.fighters[0].ninjaId).toBe(SHIQI_YOUNG_CONFIG.id);
    expect(world.fighters[0].hp).toBe(8000 + Math.trunc((SHIQI_YOUNG_CONFIG.maxHp * 15) / 100));
    expect(world.fighters[0].chakra).toBe(3);
    expect(world.fighters[1].ninjaId).toBe(WAIGUA_PUPPY_CONFIG.id);
    expect(world.fighters[1].hp).toBe(WAIGUA_PUPPY_CONFIG.maxHp);

    // 继续击倒 P2 第 2 人（歪瓜）→ 换上第 3 人（狗狗君）
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(545);
    world.fighters[1].hp = 100;
    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, [p1Team[0], p2Team[1]], getNinjaConfig);
    for (let i = 0; i < 110; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, [p1Team[0], p2Team[1]], getNinjaConfig);
    }
    expect(world.roundNumber).toBe(3);
    expect(world.winnerSlot).toBeNull();
    expect(world.fighters[1].ninjaId).toBe(GOUJUN_BEAR_CONFIG.id);

    // 击倒 P2 最后第 3 人（狗狗君）→ P1 达成一穿三，整场胜利！
    world.fighters[0].x = toFp(500);
    world.fighters[1].x = toFp(545);
    world.fighters[1].hp = 100;
    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, [p1Team[0], p2Team[2]], getNinjaConfig);
    for (let i = 0; i < 12; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, [p1Team[0], p2Team[2]], getNinjaConfig);
    }
    expect(world.teams[1].defeatedCount).toBe(3);
    expect(world.winnerSlot).toBe(0);
  });
});

describe('小黑子（练习两年半）专属战斗机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    XIAOHEIZI_KUN_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能·铁山靠自带起手霸体，高速撞飞对手并回复1豆', () => {
    const world = createInitialWorld(XIAOHEIZI_KUN_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(570);
    world.fighters[0].chakra = 0;

    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 25; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[0].chakra).toBe(1);
    expect(world.fighters[1].hp).toBe(
      SHIQI_YOUNG_CONFIG.maxHp - XIAOHEIZI_KUN_CONFIG.moves.SKILL1.hitboxes[0].damage
    );
    expect(world.fighters[1].x).toBeGreaterThan(toFp(620));
  });

  it('2技能·只因篮球抛出高速弹跳篮球飞行道具，命中对手多段弹跳并回1豆', () => {
    const world = createInitialWorld(XIAOHEIZI_KUN_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(620);
    world.fighters[0].chakra = 0;

    let hits = 0;
    let spawnedBasketball = false;
    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 46; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      hits += world.events.filter((event) => event.type === 'HIT').length;
      if (world.projectiles.some((p) => p.kind === 'BASKETBALL')) {
        spawnedBasketball = true;
      }
    }

    expect(hits).toBe(3);
    expect(spawnedBasketball).toBe(true);
    expect(world.fighters[0].chakra).toBe(1);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 300);
  });

  it('3技能·鸡你太美消耗4豆，聚光灯舞台4段连击造成高额爆发伤害', () => {
    const world = createInitialWorld(XIAOHEIZI_KUN_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(460);
    world.fighters[1].x = toFp(560);
    world.fighters[0].chakra = 4;

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].chakra).toBe(0);
    for (let i = 0; i < 200; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 2200);
  });
});

describe('薄荷（疾风薄荷猫）前冲与龙卷风专属机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    BOHE_CAT_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it.each([
    [InputBit.SKILL1, 130, 2],
    [InputBit.SKILL2, 105, 3],
    [InputBit.ULTIMATE, 160, 4],
  ])('薄荷招式 %i 在距离 %i 命中 %i 段', (input, distance, count) => {
    const world = createInitialWorld(...PAIR);
    world.fighters[0].chakra = 4;
    world.fighters[1].x = world.fighters[0].x + toFp(distance);
    let hits = 0;
    for (let i = 0; i < 225; i++) {
      stepWorld(world, { p1: i ? InputBit.NONE : input, p2: InputBit.NONE }, PAIR);
      hits += world.events.filter(event => event.type === 'HIT').length;
    }
    expect(hits).toBe(count);
  });

  it('1技能·薄荷飞弹冲锋高速前冲贯穿命中2段撞飞并回1豆', () => {
    const world = createInitialWorld(BOHE_CAT_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(550);
    world.fighters[0].chakra = 0;

    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 28; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[0].x).toBeGreaterThan(toFp(560));
    expect(world.fighters[0].chakra).toBe(1);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 500);
  });

  it('2技能·猫耳回旋斩自动向前冲且支持冲刺期间调整Z轴方向', () => {
    const world = createInitialWorld(BOHE_CAT_CONFIG, SHIQI_YOUNG_CONFIG);
    const startZ = world.fighters[0].z;
    world.fighters[0].x = toFp(440);
    world.fighters[1].x = toFp(545);
    world.fighters[1].z = startZ + toFp(42);
    world.fighters[0].chakra = 0;

    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 34; i++) {
      // 冲刺期间按 DOWN 主动向下拐弯追击 Z 轴错位对手
      stepWorld(world, { p1: InputBit.DOWN, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[0].x).toBeGreaterThan(toFp(540));
    expect(world.fighters[0].z).toBeGreaterThan(startZ + toFp(25));
    expect(world.fighters[0].chakra).toBe(1);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 600);
  });

  it('3技能·薄荷龙卷风消耗4豆化身可控龙卷风一路往前狂卷4段高伤', () => {
    const world = createInitialWorld(BOHE_CAT_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(400);
    world.fighters[1].x = toFp(560);
    world.fighters[0].chakra = 4;

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].chakra).toBe(0);
    for (let i = 0; i < 200; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[0].x).toBeGreaterThan(toFp(650));
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 2200);
  });
});

describe('7 档原创段位确定性 AI 强度与战术校验', () => {
  it('7 档 AI 配置齐全且双端独立推演保持 100% 确定性哈希一致', () => {
    expect(AI_DIFFICULTY_LIST.length).toBe(7);

    const pair: [NinjaConfig, NinjaConfig] = [BOHE_CAT_CONFIG, XIAOHEIZI_KUN_CONFIG];
    const w1 = createInitialWorld(pair[0], pair[1]);
    const w2 = createInitialWorld(pair[0], pair[1]);

    for (let i = 0; i < 360; i++) {
      const i1 = {
        p1: computeAiInput(w1, 0, pair, 'MYTHIC'),
        p2: computeAiInput(w1, 1, pair, 'DEMON_KING'),
      };
      const i2 = {
        p1: computeAiInput(w2, 0, pair, 'MYTHIC'),
        p2: computeAiInput(w2, 1, pair, 'DEMON_KING'),
      };
      stepWorld(w1, i1, pair);
      stepWorld(w2, i2, pair);
    }

    expect(computeWorldHash(w1)).toBe(computeWorldHash(w2));
  });

  it('武神级 AI（Lv.7）主动触发角色技能连携（SKILL_LINK）且不会在对手手握替身时裸丢奥义', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SIKONG_THUNDER_CONFIG, SHIQI_YOUNG_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(535);
    world.fighters[0].chakra = 4;
    world.fighters[1].subCooldownFrames = 0;

    // 对手手握满替身且无硬直：武神绝不裸放伤害奥义
    const neutralBits = computeAiInput(world, 0, pair, 'MYTHIC');
    expect((neutralBits & InputBit.ULTIMATE) !== 0).toBe(false);

    // 牢大 1 技突进命中后，武神无缝触发 2 技「回雷」技能连携
    let linked = false;
    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 35 && !linked; i++) {
      const b0 = computeAiInput(world, 0, pair, 'MYTHIC');
      stepWorld(world, { p1: b0, p2: InputBit.NONE }, pair);
      if (world.events.some((e) => e.type === 'SKILL_LINK' && e.slot === 0)) {
        linked = true;
      }
    }
    expect(linked).toBe(true);
  });

  it('武神级 AI（Lv.7）多角色镜像对抗显著压制魔王级 AI（Lv.6）', () => {
    const fighters = [
      TAIDI_PANDA_CONFIG,
      GOUYE_PUPPY_CONFIG,
      SHIQI_YOUNG_CONFIG,
      GOUDIE_PUPPY_CONFIG,
      WANZI_PUPPY_CONFIG,
      GOUJUN_BEAR_CONFIG,
      XIAOHEIZI_KUN_CONFIG,
      getNinjaConfig('ck_sword'),
    ];
    let mythicWins = 0;
    let demonWins = 0;
    for (const cfg of fighters) {
      const pair: [NinjaConfig, NinjaConfig] = [cfg, cfg];
      for (const mSlot of [0, 1] as const) {
        const w = createInitialWorld(cfg, cfg);
        for (let i = 0; i < 2400 && w.winnerSlot === null; i++) {
          const p1 = computeAiInput(w, 0, pair, mSlot === 0 ? 'MYTHIC' : 'DEMON_KING');
          const p2 = computeAiInput(w, 1, pair, mSlot === 1 ? 'MYTHIC' : 'DEMON_KING');
          stepWorld(w, { p1, p2 }, pair);
        }
        if (w.winnerSlot === mSlot) mythicWins++;
        else if (w.winnerSlot === 1 - mSlot) demonWins++;
      }
    }
    expect(mythicWins).toBeGreaterThan(demonWins);
  });

  it('魔王级 AI（Lv.6）镜像对决显著碾压萌新级 AI（Lv.1）', () => {
    const fighters = [
      BOHE_CAT_CONFIG,
      GOUDIE_PUPPY_CONFIG,
      SHIQI_YOUNG_CONFIG,
      SIKONG_THUNDER_CONFIG,
    ];
    let demonLeads = 0;
    let totalDemonHp = 0;
    let totalPuppyHp = 0;

    for (const cfg of fighters) {
      const pair: [NinjaConfig, NinjaConfig] = [cfg, cfg];
      for (const dkSlot of [0, 1] as const) {
        const world = createInitialWorld(pair[0], pair[1], ['SUPER_ARMOR', 'SUPER_ARMOR']);
        for (let i = 0; i < 1800 && world.winnerSlot === null; i++) {
          const p1 = computeAiInput(world, 0, pair, dkSlot === 0 ? 'DEMON_KING' : 'PUPPY');
          const p2 = computeAiInput(world, 1, pair, dkSlot === 1 ? 'DEMON_KING' : 'PUPPY');
          stepWorld(world, { p1, p2 }, pair);
        }
        const dkHp = world.fighters[dkSlot].hp;
        const pupHp = world.fighters[1 - dkSlot].hp;
        totalDemonHp += dkHp;
        totalPuppyHp += pupHp;
        if (dkHp > pupHp) demonLeads++;
      }
    }

    expect(demonLeads).toBeGreaterThanOrEqual(6);
    expect(totalDemonHp).toBeGreaterThan(totalPuppyHp + 2500 * fighters.length);
  });

  it('霸主级 AI（Lv.5）识破对手格挡窗并主动改用破霸体抓取反制', () => {
    const pair: [NinjaConfig, NinjaConfig] = [GOUDIE_PUPPY_CONFIG, GOUJUN_BEAR_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(555);
    stepWorld(world, { p1: InputBit.NONE, p2: InputBit.SKILL2 }, pair);
    for (let i = 0; i < 4; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }

    const aiBits = computeAiInput(world, 0, pair, 'OVERLORD');
    expect((aiBits & InputBit.ATTACK) !== 0).toBe(false);
    expect((aiBits & InputBit.SKILL2) !== 0).toBe(true);
  });

  it('高手及以上 AI（Lv.3+）面对迎面飞来的飞行道具主动沿 Z 轴错位躲避', () => {
    const pair: [NinjaConfig, NinjaConfig] = [XIAOHEIZI_KUN_CONFIG, SHIQI_YOUNG_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(350);
    world.fighters[1].x = toFp(580);

    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, pair);
    for (let i = 0; i < 16; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }

    const aiBits = computeAiInput(world, 1, pair, 'VETERAN');
    const dodgedZ = (aiBits & (InputBit.UP | InputBit.DOWN)) !== 0;
    expect(dodgedZ).toBe(true);
  });

  it('魔王级 AI（Lv.6）操作狗狗君面对近身突袭瞬间读招开启帽子格挡防反', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUJUN_BEAR_CONFIG];
    const world = createInitialWorld(pair[0], pair[1]);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(540);

    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, pair);
    stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);

    const bossBits = computeAiInput(world, 1, pair, 'DEMON_KING');
    expect((bossBits & InputBit.SKILL2) !== 0).toBe(true);
  });
});

describe('牢大（雷霆之王）天雷引强化A与雷霆万钧机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [
    SIKONG_THUNDER_CONFIG,
    SHIQI_YOUNG_CONFIG,
  ];

  it('1技能·奔雷疾高速突进命中回豆，并自动触发被动解锁4秒天雷强化普攻（1A连招）', () => {
    const world = createInitialWorld(SIKONG_THUNDER_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(440);
    world.fighters[1].x = toFp(555);
    world.fighters[0].chakra = 0;

    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].empoweredBasicFrames).toBeGreaterThan(200);

    for (let i = 0; i < 21; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(world.fighters[0].chakra).toBe(1);

    stepWorld(world, { p1: InputBit.ATTACK, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].currentMove).toBe('A_EMPOWERED');
    for (let i = 0; i < 16; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 1300);
  });

  it('2技能·狂雷击发射球状闪电飞行道具命中击退，并解锁天雷强化普攻', () => {
    const world = createInitialWorld(SIKONG_THUNDER_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(610);
    world.fighters[0].chakra = 0;

    let sawOrb = false;
    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].empoweredBasicFrames).toBeGreaterThan(200);

    for (let i = 0; i < 36; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      if (world.projectiles.some((p) => p.kind === 'THUNDER_ORB')) {
        sawOrb = true;
      }
    }

    expect(sawOrb).toBe(true);
    expect(world.fighters[0].chakra).toBe(1);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 400);
    expect(world.fighters[1].x).toBeGreaterThan(toFp(650));
  });

  it('3技能·雷霆万钧消耗4豆升空3段天雷轰炸，并进入8秒雷霆觉醒态', () => {
    const world = createInitialWorld(SIKONG_THUNDER_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(460);
    world.fighters[1].x = toFp(560);
    world.fighters[0].chakra = 4;

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].chakra).toBe(0);
    expect(world.fighters[0].berserkFrames).toBeGreaterThan(300);

    for (let i = 0; i < 180; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 2200);
    expect(world.fighters[0].berserkFrames).toBeGreaterThan(240);
  });
});

describe('6 大通用秘卷、练功房与角色彩蛋台词系统', () => {
  it('秘卷·霸体赋予3.5秒霸体，秘卷·查克拉立刻回2豆，秘卷·雷电击与冻雪/风杀阵/气旋均确定性生效', () => {
    expect(SCROLL_LIST.length).toBe(6);

    // 1. 霸体 + 查克拉
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];
    const w1 = createInitialWorld(pair[0], pair[1], ['SUPER_ARMOR', 'CHAKRA_SURGE']);
    w1.fighters[1].chakra = 1;
    stepWorld(w1, { p1: InputBit.SCROLL, p2: InputBit.SCROLL }, pair);
    for (let i=0; i<9; i++) stepWorld(w1, { p1: 0, p2: 0 }, pair);
    expect(w1.fighters[0].scrollArmorFrames).toBeGreaterThan(200);
    expect(w1.fighters[1].chakra).toBe(3);

    // 2. 雷电击精准远程劈人 + 冻雪减速
    const w2 = createInitialWorld(pair[0], pair[1], ['LIGHTNING_STRIKE', 'FROST_SNOW']);
    w2.fighters[0].x = toFp(420);
    w2.fighters[1].x = toFp(680);
    stepWorld(w2, { p1: InputBit.SCROLL, p2: InputBit.NONE }, pair);
    for (let i=0; i<9; i++) stepWorld(w2, { p1: 0, p2: 0 }, pair);
    expect(w2.fighters[1].hp).toBeLessThan(GOUDIE_PUPPY_CONFIG.maxHp - 500);

    // 3. 风杀阵生成吸附区域 + 气旋加速击飞
    const w3 = createInitialWorld(pair[0], pair[1], ['WIND_VORTEX', 'CYCLONE']);
    w3.fighters[0].x = toFp(450);
    w3.fighters[1].x = toFp(620);
    stepWorld(w3, { p1: InputBit.SCROLL, p2: InputBit.SCROLL }, pair);
    for (let i=0; i<9; i++) stepWorld(w3, { p1: 0, p2: 0 }, pair);
    expect(w3.hazardZones.some((h) => h.kind === 'WIND_VORTEX')).toBe(true);
    expect(w3.fighters[1].speedBoostFrames).toBeGreaterThan(150);
  });

  it('移除连击伤害衰减：连续多段命中保持 100% 原始伤害，且练功房木桩默认不替身', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];
    const w = createInitialWorld(pair[0], pair[1]);
    w.fighters[0].x = toFp(480);
    w.fighters[1].x = toFp(535);
    const hitDamages: number[] = [];
    for (let i = 0; i < 65; i++) {
      stepWorld(w, { p1: InputBit.HOLD_ATTACK, p2: InputBit.NONE }, pair);
      for (const e of w.events) {
        if (e.type === 'HIT' && e.attackerSlot === 0) hitDamages.push(e.damage);
      }
    }
    expect(hitDamages.slice(0, 2)).toEqual([
      SHIQI_YOUNG_CONFIG.moves.A1.hitboxes[0].damage,
      SHIQI_YOUNG_CONFIG.moves.A2!.hitboxes[0].damage,
    ]);

    const practice = new LocalSession('practice', pair);
    expect(practice.getPracticeOptions().dummyMode).toBe('STAND');
  });

  it('练功房模式支持无限4豆、无CD、自动替身木桩与实时连招伤害统计', () => {
    const session = new LocalSession(
      'practice',
      [SIKONG_THUNDER_CONFIG, GOUDIE_PUPPY_CONFIG],
      'VETERAN',
      ['SUPER_ARMOR', 'LIGHTNING_STRIKE'],
      { infiniteHp: true, infiniteChakra: true, noCooldown: true, dummyMode: 'STAND' }
    );
    const w = session.getWorld();
    w.fighters[0].x = toFp(500);
    w.fighters[1].x = toFp(560);

    session.tick(InputBit.SKILL1, InputBit.NONE);
    for (let i = 0; i < 16; i++) {
      session.tick(InputBit.NONE, InputBit.NONE);
    }

    expect(w.fighters[0].skill1CooldownFrames).toBe(0);
    expect(w.fighters[0].chakra).toBe(4);
    const stats = session.getComboStats();
    expect(stats.maxHits).toBeGreaterThanOrEqual(1);
    expect(stats.maxComboDamage).toBeGreaterThan(500);
  });

  it('全 11 位正式角色均拥有开场与胜利彩蛋台词，且宿敌组合触发专属对话', () => {
    const [goudieLine, waiguaLine] = getIntroBanter('goudie_puppy', 'waigua_puppy');
    expect(goudieLine).toContain('开挂');
    expect(waiguaLine).toContain('科技');

    const [laodaLine, kunLine] = getIntroBanter('sikong_thunder', 'xiaoheizi_kun');
    expect(laodaLine).toContain('罚肘');
    expect(kunLine).toContain('两年半');

    const fighters = listNinjas().filter((c) => c.id !== 'prototype');
    for (const cfg of fighters) {
      const [intro] = getIntroBanter(cfg.id, 'prototype');
      const win = getVictoryBanter(cfg.id, 'prototype');
      expect(intro.length).toBeGreaterThan(3);
      expect(win.length).toBeGreaterThan(3);
    }
  });
});

describe('多地图主场、无限火力 URF、表情轮盘与 3v3 MVP 战绩系统', () => {
  it('4 张主题决斗场与角色专属主场映射准确', () => {
    expect(STAGE_LIST.length).toBe(4);
    expect(getHomeStageForFighter('sikong_thunder')).toBe('THUNDER_PALACE');
    expect(getHomeStageForFighter('xiaoheizi_kun')).toBe('KUN_COURT');
    expect(getHomeStageForFighter('goudie_puppy')).toBe('SNOW_FOREST');
    expect(getHomeStageForFighter('shiqi_young')).toBe('MOON_GARDEN');
    expect(resolveStageId('RANDOM', 'shiqi_young', 5)).toBe('THUNDER_PALACE');
  });

  it('无限火力模式（URF）技能 CD 减半、每 150 帧自动回 1 豆且双端严格确定性同步', () => {
    const pair: [NinjaConfig, NinjaConfig] = [SHIQI_YOUNG_CONFIG, GOUDIE_PUPPY_CONFIG];
    const w1 = createInitialWorld(pair[0], pair[1], undefined, 'URF');
    const w2 = createInitialWorld(pair[0], pair[1], undefined, 'URF');
    w1.fighters[0].chakra = 1;
    w2.fighters[0].chakra = 1;
    w1.fighters[0].skill1CooldownFrames = 200;
    w2.fighters[0].skill1CooldownFrames = 200;

    for (let i = 0; i < 20; i++) {
      stepWorld(w1, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
      stepWorld(w2, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }
    // 20 帧 URF 冷却应减少 40 帧（2x CD 速度）
    expect(w1.fighters[0].skill1CooldownFrames).toBe(160);
    expect(computeWorldHash(w1)).toBe(computeWorldHash(w2));

    // 推进至第 150 帧自动回 1 豆
    for (let i = 0; i < 135; i++) {
      stepWorld(w1, { p1: InputBit.NONE, p2: InputBit.NONE }, pair);
    }
    expect(w1.fighters[0].chakra).toBe(2);
  });

  it('6 款快捷嘲讽表情配置完整，且 MatchStatsTracker 正确统计伤害并颁发一穿三 MVP 称号', () => {
    expect(EMOTE_LIST.length).toBe(6);
    for (const em of EMOTE_LIST) {
      expect(isEmoteId(em.id)).toBe(true);
      expect(em.text.length).toBeGreaterThan(2);
    }

    const p1Team = [SIKONG_THUNDER_CONFIG, GOUDIE_PUPPY_CONFIG, NAIWA_FROG_CONFIG];
    const p2Team = [SHIQI_YOUNG_CONFIG, WANZI_PUPPY_CONFIG, WAIGUA_PUPPY_CONFIG];
    const w = createInitialWorld(p1Team, p2Team, undefined, 'URF');
    const tracker = new MatchStatsTracker();

    w.fighters[0].x = toFp(480);
    w.fighters[1].x = toFp(560);
    w.fighters[0].chakra = 4;
    stepWorld(w, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, [p1Team[0], p2Team[0]], getNinjaConfig);
    tracker.consumeFrame(w);
    for (let i = 0; i < 185; i++) {
      stepWorld(w, { p1: InputBit.NONE, p2: InputBit.NONE }, [p1Team[0], p2Team[0]], getNinjaConfig);
      tracker.consumeFrame(w);
    }
    // 模拟 P1 一穿三零阵亡获胜
    w.winnerSlot = 0;
    w.teams[0].defeatedCount = 0;
    w.teams[1].defeatedCount = 3;

    const summary = tracker.buildSummary(w, [p1Team[0], p2Team[0]], '雷云紫禁之巅');
    expect(summary.players[0].ultimatesCast).toBe(1);
    expect(summary.players[0].totalDamage).toBeGreaterThanOrEqual(3000);
    expect(summary.isUrf).toBe(true);
    expect(summary.mvpSlot).toBe(0);
    expect(summary.mvpTitle).toContain('一穿三战神');
  });
});

describe('泰迪（竹林熊猫）翠竹困敌、炸气霸体与竹林连斩机制', () => {
  const PAIR: [NinjaConfig, NinjaConfig] = [TAIDI_PANDA_CONFIG, SHIQI_YOUNG_CONFIG];

  it('1技能·翠竹困敌投掷飞竹命中后在原地生成竹牢困住敌人，且敌人可用替身脱困', () => {
    const world = createInitialWorld(TAIDI_PANDA_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(420);
    world.fighters[1].x = toFp(610);
    world.fighters[0].chakra = 0;

    let sawSpear = false;
    stepWorld(world, { p1: InputBit.SKILL1, p2: InputBit.NONE }, PAIR);
    for (let i = 0; i < 28; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
      if (world.projectiles.some((p) => p.kind === 'BAMBOO_SPEAR')) sawSpear = true;
    }

    expect(sawSpear).toBe(true);
    expect(world.fighters[0].chakra).toBe(1);
    expect(world.fighters[1].bambooTrapFrames).toBeGreaterThan(20);
    expect(world.fighters[1].state).toBe('HITSTUN');

    // 受控敌人按下替身立即脱困清零竹牢
    stepWorld(world, { p1: InputBit.NONE, p2: InputBit.SUBSTITUTE }, PAIR);
    expect(world.fighters[1].state).toBe('SUBSTITUTION');
    expect(world.fighters[1].bambooTrapFrames).toBe(0);
  });

  it('2技能·炸气霸体震飞近身敌人并赋予持续主动霸体（硬扛非抓取攻击不进受击硬直）', () => {
    const world = createInitialWorld(TAIDI_PANDA_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(480);
    world.fighters[1].x = toFp(545);
    world.fighters[0].chakra = 0;

    stepWorld(world, { p1: InputBit.SKILL2, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].scrollArmorFrames).toBeGreaterThan(200);

    for (let i = 0; i < 20; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }
    expect(world.fighters[0].chakra).toBe(1);
    expect(world.fighters[1].hp).toBeLessThan(SHIQI_YOUNG_CONFIG.maxHp - 1000);
  });

  it('3技能·竹林连斩在大片竹林中完成5段连斩，单套奥义总伤 >= 27% 基准血量（5400）', () => {
    const world = createInitialWorld(TAIDI_PANDA_CONFIG, SHIQI_YOUNG_CONFIG);
    world.fighters[0].x = toFp(460);
    world.fighters[1].x = toFp(560);
    world.fighters[0].chakra = 4;

    stepWorld(world, { p1: InputBit.ULTIMATE, p2: InputBit.NONE }, PAIR);
    expect(world.fighters[0].chakra).toBe(0);

    for (let i = 0; i < 245; i++) {
      stepWorld(world, { p1: InputBit.NONE, p2: InputBit.NONE }, PAIR);
    }

    const dealt = SHIQI_YOUNG_CONFIG.maxHp - world.fighters[1].hp;
    expect(dealt).toBeGreaterThanOrEqual(5400);
    expect(world.fighters[1].x).toBeGreaterThan(toFp(620));
  });
});