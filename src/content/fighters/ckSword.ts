import { pacedAttack, pacedSkill } from '../attackTempo';
import { FIXED_FPS } from '../../core/constants';
import type { NinjaConfig } from '../../core/types';

/**
 * 第十五位正式角色：ck设计稿（御剑双形态剑修）
 * 严格还原手绘与设定稿：
 * - 平A（4段）：① 起剑横斩 → ② 回身撩剑 → ③ 流云连刺 → ④ 剑诀挑飞（支持多套丝滑衔接）
 * - 1技能·御剑环身：结剑诀唤出 4 柄飞剑环绕周身，震击近敌并进入 8 秒「御剑状态」（贴身飞剑持续刮伤 + 解锁御剑二技能与无后摇四剑阵）
 * - 2技能·双形态：
 *   - 常态握剑（SKILL2·裂空剑气）：挥剑向前劈出一道高速青金剑气
 *   - 御剑状态（SKILL2_B·御剑冲霄）：带起手霸体，远程高速冲向对手并携带巨大剑气 2 段贯穿爆发
 * - 3技能（奥义）·双形态（4豆）：
 *   - 常态握剑（太虚巨剑）：召唤巨剑从天劈落爆发一击——伤害极高（6600破霸体），但前摇与后摇都较长、易被躲避
 *   - 御剑状态（四剑诛仙阵）：零后摇瞬发！分出四把灵剑组成剑阵持续追击斩击 5.5 秒，本体可自由继续战斗
 */
export const CK_SWORD_CONFIG: NinjaConfig = {
  id: 'ck_sword',
  name: 'ck设计稿',
  title: '御剑双形态',
  appearance: 'CK_SWORD',
  portraitUrl: '/assets/fighters/ck-sword-bust.png',
  portraitCrop: { x: 0.34, y: 0.14, size: 0.30 },
  primaryColor: '#2c4276',
  accentColor: '#38bdf8',
  headbandColor: '#d4af37',
  maxHp: 21200,
  moveSpeedX: 6.05,
  moveSpeedZ: 4.12,
  hurtbox: {
    width: 46,
    height: 86,
    zHalfWidth: 22,
  },
  moves: {
    // 平A ①：起剑横斩
    A1: pacedAttack({
      id: 'A1',
      name: '平A一段·起剑横斩',
      totalFrames: 17,
      cooldownFrames: 0,
      chakraCost: 0,
      visualStyle: 'CK_SLASH',
      cancelWindow: {
        startFrame: 7,
        endFrame: 15,
        nextMoves: ['A2', 'SKILL1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [{ frame: 3, vx: 4.2 }],
      hitboxes: [
        {
          id: 'ck_a1',
          startFrame: 4,
          endFrame: 8,
          offsetX: 54,
          offsetY: 14,
          width: 82,
          height: 58,
          zHalfWidth: 30,
          damage: 360,
          hitstunFrames: 19,
          hitstopFrames: 3,
          knockbackX: 2.2,
          launchY: 0,
          hitsGrounded: true,
          chakraGain: 0,
        },
      ],
    }),

    // 平A ②：回身撩剑
    A2: pacedAttack({
      id: 'A2',
      name: '平A二段·回身撩剑',
      totalFrames: 20,
      cooldownFrames: 0,
      chakraCost: 0,
      visualStyle: 'CK_SLASH',
      cancelWindow: {
        startFrame: 9,
        endFrame: 18,
        nextMoves: ['A3', 'SKILL1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [{ frame: 3, vx: 4.6 }],
      hitboxes: [
        {
          id: 'ck_a2',
          startFrame: 5,
          endFrame: 10,
          offsetX: 56,
          offsetY: 16,
          width: 86,
          height: 64,
          zHalfWidth: 32,
          damage: 430,
          hitstunFrames: 21,
          hitstopFrames: 4,
          knockbackX: 2.6,
          launchY: 0,
          hitsGrounded: true,
          chakraGain: 0,
        },
      ],
    }),

    // 平A ③：流云连刺
    A3: pacedAttack({
      id: 'A3',
      name: '平A三段·流云连刺',
      totalFrames: 22,
      cooldownFrames: 0,
      chakraCost: 0,
      visualStyle: 'CK_SLASH',
      cancelWindow: {
        startFrame: 11,
        endFrame: 20,
        nextMoves: ['A4', 'SKILL1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [{ frame: 4, vx: 4.4 }],
      hitboxes: [
        {
          id: 'ck_a3',
          startFrame: 6,
          endFrame: 11,
          offsetX: 58,
          offsetY: 18,
          width: 92,
          height: 66,
          zHalfWidth: 32,
          damage: 500,
          hitstunFrames: 23,
          hitstopFrames: 4,
          knockbackX: 2.8,
          launchY: 7.8,
          hitsGrounded: true,
          chakraGain: 0,
        },
      ],
    }),

    // 平A ④：剑诀挑飞（扫地 + 留身前浮空可衔接下一套普攻）
    A4: pacedAttack({
      id: 'A4',
      name: '平A四段·剑诀挑飞',
      totalFrames: 26,
      cooldownFrames: 0,
      chakraCost: 0,
      visualStyle: 'CK_SLASH',
      cancelWindow: {
        startFrame: 14,
        endFrame: 24,
        nextMoves: ['SKILL1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [{ frame: 4, vx: 4.8 }],
      hitboxes: [
        {
          id: 'ck_a4',
          startFrame: 7,
          endFrame: 13,
          offsetX: 56,
          offsetY: 8,
          width: 98,
          height: 84,
          zHalfWidth: 34,
          damage: 660,
          hitstunFrames: 28,
          hitstopFrames: 5,
          knockbackX: 5.2,
          launchY: 13.0,
          hitsGrounded: true,
          chakraGain: 0,
        },
      ],
    }),

    // 1技能：御剑环身（将剑环绕四周，进入 7.0 秒御剑态，护身剑环震击近敌并回 1 豆）
    SKILL1: pacedSkill({
      id: 'SKILL1',
      name: '一技能·御剑环身',
      totalFrames: 22,
      cooldownFrames: Math.round(7.2 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'CK_SWORD_SEAL',
      superArmorWindow: { startFrame: 2, endFrame: 7 },
      cancelWindow: {
        startFrame: 6,
        endFrame: 20,
        nextMoves: ['A1', 'SKILL1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [],
      hitboxes: [
        {
          id: 'ck_sword_ring',
          startFrame: 5,
          endFrame: 11,
          offsetX: 12,
          offsetY: 0,
          width: 156,
          height: 96,
          zHalfWidth: 54,
          damage: 1050,
          hitstunFrames: 25,
          hitstopFrames: 5,
          knockbackX: 5.4,
          launchY: 6.2,
          hitsGrounded: true,
          chakraGain: 1,
        },
      ],
    }),

    // 2技能（常态握剑）：裂空剑气 — 劈出一道高速青金剑气
    SKILL2: pacedSkill({
      id: 'SKILL2',
      name: '二技能·裂空剑气',
      totalFrames: 26,
      cooldownFrames: Math.round(5.8 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'CK_SWORD_QI',
      cancelWindow: {
        startFrame: 16,
        endFrame: 24,
        nextMoves: ['A1', 'SKILL1', 'ULTIMATE'],
      },
      motions: [{ frame: 4, vx: 2.2 }],
      hitboxes: [],
      projectiles: [
        {
          frame: 11,
          kind: 'SWORD_QI',
          offsetX: 52,
          offsetY: 14,
          speedX: 13.8,
          width: 84,
          height: 84,
          zHalfWidth: 37,
          lifetimeFrames: 43,
          maxHits: 1,
          hitIntervalFrames: 8,
          damage: 1600,
          hitstunFrames: 26,
          hitstopFrames: 5,
          knockbackX: 5.2,
          launchY: 0,
          hitsGrounded: true,
          chakraGain: 1,
        },
      ],
    }),

    // 2技能（御剑态自动替换）：御剑冲霄 — 远程向对方高速冲去并携带巨大剑气 2 段贯穿！
    SKILL2_B: pacedSkill({
      id: 'SKILL2_B',
      name: '御剑二技·御剑冲霄',
      totalFrames: 30,
      cooldownFrames: Math.round(6.6 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'CK_SWORD_RUSH',
      superArmorWindow: { startFrame: 2, endFrame: 13 },
      cancelWindow: {
        startFrame: 19,
        endFrame: 28,
        nextMoves: ['A1', 'SKILL1', 'ULTIMATE'],
      },
      motions: [
        { frame: 3, vx: 15.2 },
        { frame: 8, vx: 14.2 },
        { frame: 13, vx: 9.2 },
      ],
      hitboxes: [
        {
          id: 'ck_rush_1',
          startFrame: 6,
          endFrame: 12,
          offsetX: 76,
          offsetY: 0,
          width: 168,
          height: 110,
          zHalfWidth: 50,
          damage: 1000,
          hitstunFrames: 24,
          hitstopFrames: 4,
          knockbackX: 4.4,
          launchY: 5.0,
          hitsGrounded: true,
          chakraGain: 1,
        },
        {
          id: 'ck_rush_2',
          startFrame: 13,
          endFrame: 19,
          offsetX: 96,
          offsetY: 0,
          width: 196,
          height: 122,
          zHalfWidth: 56,
          damage: 1220,
          hitstunFrames: 29,
          hitstopFrames: 6,
          knockbackX: 7.4,
          launchY: 9.0,
          hitsGrounded: true,
          chakraGain: 1,
        },
      ],
    }),

    // 3技能（常态握剑奥义）：太虚巨剑 — 召唤巨剑爆发一击（超高单发伤害 6600，前摇与后摇都较长、易躲避）
    // 注：处于「御剑态」施放奥义时自动瞬发无后摇「四剑诛仙阵」，不进入此动作！
    ULTIMATE: pacedAttack({
      id: 'ULTIMATE',
      name: '奥义·太虚巨剑',
      totalFrames: 68,
      cooldownFrames: 0,
      chakraCost: 4,
      visualStyle: 'CK_GIANT_SWORD',
      invulnWindow: { startFrame: 0, endFrame: 33 },
      motions: [],
      hitboxes: [
        {
          id: 'ck_giant_sword',
          startFrame: 26,
          endFrame: 32,
          offsetX: 116,
          offsetY: 0,
          width: 168,
          height: 220,
          zHalfWidth: 68,
          damage: 6000,
          hitstunFrames: 44,
          hitstopFrames: 10,
          knockbackX: 11.5,
          launchY: 13.5,
          hitsGrounded: true,
          forceKnockdown: true,
          breaksArmor: true,
          chakraGain: 0,
        },
      ],
    }, 2.8),
  },
};
