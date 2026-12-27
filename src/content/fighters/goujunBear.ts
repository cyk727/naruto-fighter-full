import { pacedAttack, pacedSkill } from '../attackTempo';
import { FIXED_FPS } from '../../core/constants';
import type { NinjaConfig, ProjectileSpawnDef } from '../../core/types';
import { GOUDIE_PUPPY_CONFIG } from './goudiePuppy';

function createDogArmyWave(): ProjectileSpawnDef[] {
  // 8 只「狗家军」小狗分 3 波铺满整个 2.5D Z 轴纵深向前冲锋！
  const specs: Array<{ frame: number; offsetX: number; offsetZ: number; speedX: number; dmg: number }> = [
    { frame: 10, offsetX: -120, offsetZ: -78, speedX: 11.2, dmg: 1180 },
    { frame: 12, offsetX: -140, offsetZ: -26, speedX: 11.8, dmg: 1240 },
    { frame: 14, offsetX: -120, offsetZ: 26, speedX: 11.5, dmg: 1240 },
    { frame: 16, offsetX: -140, offsetZ: 78, speedX: 11.2, dmg: 1180 },
    { frame: 20, offsetX: -150, offsetZ: -52, speedX: 12.2, dmg: 1300 },
    { frame: 22, offsetX: -160, offsetZ: 0, speedX: 12.6, dmg: 1420 },
    { frame: 24, offsetX: -150, offsetZ: 52, speedX: 12.2, dmg: 1300 },
    { frame: 28, offsetX: -170, offsetZ: 12, speedX: 13.0, dmg: 1650 },
  ];

  return specs.map((s) => ({
    frame: s.frame,
    kind: 'DOG_ARMY_PUPPY',
    offsetX: s.offsetX,
    offsetY: 0,
    offsetZ: s.offsetZ,
    speedX: s.speedX,
    width: 58,
    height: 48,
    zHalfWidth: 32,
    lifetimeFrames: 72,
    maxHits: 1,
    hitIntervalFrames: 7,
    damage: s.dmg,
    hitstunFrames: 26,
    hitstopFrames: s.frame === 28 ? 6 : s.frame >= 20 ? 4 : 3,
    knockbackX: 6.2,
    launchY: 9.2,
    hitsGrounded: true,
    chakraGain: 0,
    isUltimate: true,
  }));
}

/**
 * 第七位正式角色：狗狗君
 * 严格还原手绘技能设计图：
 * - 平A（5段）：前 3A 套狗爹 → ④ 遁地（最多 2s，无敌且地下可自由移动，随时按平A破土） → ⑤ 破土而出击飞
 * - 1技能·帽子吸入：用放大版蓝色棒球帽将前方敌人一路吸进去，多段绞杀后吐飞浮空
 * - 2技能·帽子格挡：用蓝色棒球帽格挡敌人攻击，免疫非抓取伤害并回 1 颗奥义豆反震对手
 * - 3技能（奥义）·召唤狗家军：消耗 4 豆，召唤 8 只小狗组成的「狗家军」铺天盖地冲锋横扫全场
 */
export const GOUJUN_BEAR_CONFIG: NinjaConfig = {
  id: 'goujun_bear',
  name: '狗狗君',
  title: '熊帽领军',
  appearance: 'GOUJUN_BEAR',
  portraitUrl: '/assets/fighters/goujun_bear.jpg',
  portraitCrop: { x: 0.16, y: 0.24, size: 0.44 },
  primaryColor: '#2563eb',
  accentColor: '#f97316',
  headbandColor: '#1d4ed8',
  maxHp: 20000, // 熊帽防反领军定位（平衡遁地无敌+格挡回豆生存力）
  moveSpeedX: 5.7,
  moveSpeedZ: 3.8,
  hurtbox: {
    width: 48,
    height: 64,
    zHalfWidth: 22,
  },
  moves: {
    // 前 3A 套狗爹
    A1: GOUDIE_PUPPY_CONFIG.moves.A1,
    A2: GOUDIE_PUPPY_CONFIG.moves.A2,
    A3: GOUDIE_PUPPY_CONFIG.moves.A3,

    // 平A ④：遁地（最多 2 秒 = 120 帧，8f 起无敌潜行，随时按平A立刻破土出 5A！）
    A4: {
      id: 'A4',
      name: '平A四段·遁地(2s)',
      totalFrames: 120,
      cooldownFrames: 0,
      chakraCost: 0,
      visualStyle: 'BURROW_HIDE',
      invulnWindow: { startFrame: 8, endFrame: 118 },
      steerable: {
        startFrame: 6,
        endFrame: 118,
        speedX: 6.8,
        speedZ: 4.8,
        defaultForward: false,
      },
      cancelWindow: {
        startFrame: 12,
        endFrame: 119,
        nextMoves: ['A5', 'SKILL1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [],
      hitboxes: [],
    },

    // 平A ⑤：破土钻出（冲天顶飞！）
    A5: {
      id: 'A5',
      name: '平A五段·破土而出',
      totalFrames: 34,
      cooldownFrames: 0,
      chakraCost: 0,
      visualStyle: 'BURROW_ERUPT',
      motions: [{ frame: 3, vx: 3.2, vy: 8.2 }],
      cancelWindow: {
        startFrame: 14,
        endFrame: 24,
        nextMoves: ['SKILL1', 'SKILL2', 'ULTIMATE'],
      },
      hitboxes: [
        {
          id: 'goujun_a5_erupt',
          startFrame: 4,
          endFrame: 13,
          offsetX: 16,
          offsetY: 0,
          width: 96,
          height: 92,
          zHalfWidth: 36,
          damage: 640,
          hitstunFrames: 28,
          hitstopFrames: 6,
          knockbackX: 4.8,
          launchY: 12.2,
          hitsGrounded: true,
          chakraGain: 0,
        },
      ],
    },

    // 1技能：用帽子将敌人吸进去（远距吸附拉进帽子口 → 多段吸入 → 吐飞浮空）
    SKILL1: pacedSkill({
      id: 'SKILL1',
      name: '一技能·帽子吸入',
      totalFrames: 40,
      cooldownFrames: Math.round(7.5 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'CAP_SUCTION',
      cancelWindow: {
        startFrame: 30,
        endFrame: 38,
        nextMoves: ['A1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [],
      hitboxes: [
        {
          id: 'goujun_cap_pull_1',
          startFrame: 6,
          endFrame: 13,
          offsetX: 110,
          offsetY: 0,
          width: 180,
          height: 88,
          zHalfWidth: 46,
          damage: 520,
          hitstunFrames: 24,
          hitstopFrames: 2,
          knockbackX: 0,
          launchY: 0,
          hitsGrounded: true,
          pullToOffsetX: 52,
          chakraGain: 1,
        },
        {
          id: 'goujun_cap_pull_2',
          startFrame: 15,
          endFrame: 22,
          offsetX: 92,
          offsetY: 0,
          width: 150,
          height: 86,
          zHalfWidth: 44,
          damage: 640,
          hitstunFrames: 24,
          hitstopFrames: 3,
          knockbackX: 0,
          launchY: 0,
          hitsGrounded: true,
          pullToOffsetX: 46,
          chakraGain: 1,
        },
        {
          id: 'goujun_cap_spit',
          startFrame: 24,
          endFrame: 31,
          offsetX: 58,
          offsetY: 0,
          width: 100,
          height: 84,
          zHalfWidth: 40,
          damage: 1060,
          hitstunFrames: 28,
          hitstopFrames: 6,
          knockbackX: 6.4,
          launchY: 11.4,
          hitsGrounded: true,
          chakraGain: 1,
        },
      ],
    }),

    // 2技能：用帽子格挡（免疫非抓取伤害 + 单次施放最多回 1 豆反震，随时可取消反打）
    SKILL2: pacedSkill({
      id: 'SKILL2',
      name: '二技能·帽子格挡',
      totalFrames: 38,
      cooldownFrames: Math.round(8.5 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'CAP_GUARD',
      guardWindow: { startFrame: 2, endFrame: 34 },
      cancelWindow: {
        startFrame: 16,
        endFrame: 36,
        nextMoves: ['A1', 'SKILL1', 'ULTIMATE'],
      },
      motions: [],
      hitboxes: [],
    }),

    // 3技能（奥义）：召唤狗家军 — 8 只小狗全纵深波次冲锋 + 3 只 AI 精锐小狗留场持续作战 9 秒！
    ULTIMATE: pacedAttack({
      id: 'ULTIMATE',
      name: '三技能·召唤狗家军',
      totalFrames: 52,
      cooldownFrames: 0,
      chakraCost: 4,
      visualStyle: 'DOG_ARMY_CALL',
      invulnWindow: { startFrame: 0, endFrame: 44 },
      motions: [],
      hitboxes: [],
      projectiles: createDogArmyWave(),
      spawnMinions: [
        {
          frame: 26,
          kind: 'DOG_ARMY_ALLY',
          offsetX: 48,
          offsetZ: -38,
          hp: 680,
          lifetimeFrames: Math.round(7.5 * FIXED_FPS),
          moveSpeedX: 4.4,
          moveSpeedZ: 3.0,
          damage: 240,
          flankOffsetZ: -20,
        },
        {
          frame: 30,
          kind: 'DOG_ARMY_ALLY',
          offsetX: 64,
          offsetZ: 0,
          hp: 680,
          lifetimeFrames: Math.round(7.5 * FIXED_FPS),
          moveSpeedX: 4.6,
          moveSpeedZ: 3.1,
          damage: 260,
          flankOffsetZ: 0,
        },
        {
          frame: 34,
          kind: 'DOG_ARMY_ALLY',
          offsetX: 48,
          offsetZ: 38,
          hp: 680,
          lifetimeFrames: Math.round(7.5 * FIXED_FPS),
          moveSpeedX: 4.2,
          moveSpeedZ: 2.9,
          damage: 240,
          flankOffsetZ: 20,
        },
      ],
    }),
  },
};
