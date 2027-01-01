import { pacedAttack, pacedSkill, rangedSkill } from '../attackTempo';
import { FIXED_FPS } from '../../core/constants';
import type { NinjaConfig } from '../../core/types';
import { GOUDIE_PUPPY_CONFIG } from './goudiePuppy';

/**
 * 第三位正式角色：歪瓜（小时候）
 * 严格还原手绘技能设计图：
 * - 平A（5段）：直接套用狗爹的 5 段小狗连招（①前扑 → ②甩尾 → ③狂挠 → ④扑倒 → ⑤击飞）
 * - 1技能·外挂：确定性随机触发 3 种效果之一（无敌 2.2s / 直接瞬身至敌人身后 / 加速 5s）
 * - 2技能·寒冰哈气：向前方哈出寒冰冷气，造成多段伤害并使敌人减速 4 秒
 * - 3技能（奥义）·召唤冰柱：消耗 4 豆，从天而降召唤巨型冰柱轰然砸落并冰爆减速击飞
 */
export const WAIGUA_PUPPY_CONFIG: NinjaConfig = {
  id: 'waigua_puppy',
  name: '歪瓜',
  title: '小时候',
  appearance: 'WAIGUA_PUPPY',
  portraitUrl: '/assets/fighters/waigua.jpg',
  portraitCrop: { x: 0.22, y: 0.22, size: 0.44 },
  primaryColor: '#7c8194',
  accentColor: '#38bdf8',
  headbandColor: '#e0f2fe',
  maxHp: 20400, // 外挂冰控远程定位，均衡身板避免“高血+高频无敌”双重超标
  moveSpeedX: 5.95,
  moveSpeedZ: 4.0,
  hurtbox: {
    width: 46,
    height: 60,
    zHalfWidth: 22,
  },
  moves: {
    // 平A：直接套狗爹 5 段普攻
    A1: GOUDIE_PUPPY_CONFIG.moves.A1,
    A2: GOUDIE_PUPPY_CONFIG.moves.A2,
    A3: GOUDIE_PUPPY_CONFIG.moves.A3,
    A4: GOUDIE_PUPPY_CONFIG.moves.A4,
    A5: GOUDIE_PUPPY_CONFIG.moves.A5,

    // 1技能：外挂（无敌2.2s / 直接瞬身至敌人身后 / 加速5s 三选一）
    SKILL1: pacedSkill({
      id: 'SKILL1',
      name: '一技能·外挂',
      totalFrames: 16,
      cooldownFrames: Math.round(5.8 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'WAIGUA_CHEAT',
      randomCheatEffect: true,
      cancelWindow: {
        startFrame: 6,
        endFrame: 15,
        nextMoves: ['A1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [],
      hitboxes: [],
    }),

    // 2技能：向前方哈气，造成伤害与 3 秒冰霜减速（纯远程技能，无起手霸体，近身可打断）
    SKILL2: rangedSkill({
      id: 'SKILL2',
      name: '二技能·寒冰哈气',
      totalFrames: 30,
      cooldownFrames: Math.round(5.3 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'ICE_BREATH',
      cancelWindow: {
        startFrame: 19,
        endFrame: 28,
        nextMoves: ['A1', 'SKILL1', 'ULTIMATE'],
      },
      motions: [{ frame: 6, vx: -0.8 }],
      hitboxes: [],
      projectiles: [
        {
          frame: 8,
          kind: 'ICE_BREATH',
          offsetX: 46,
          offsetY: 8,
          speedX: 10.3,
          width: 104,
          height: 68,
          zHalfWidth: 46,
          lifetimeFrames: 37,
          maxHits: 3,
          hitIntervalFrames: 7,
          damage: 1250,
          hitstunFrames: 20,
          hitstopFrames: 3,
          knockbackX: 3.2,
          launchY: 0,
          hitsGrounded: true,
          applySlowFrames: Math.round(3.0 * FIXED_FPS),
          chakraGain: 1,
        },
      ],
    }),

    // 3技能（奥义）：从天而降召唤巨型冰柱砸落冰爆
    ULTIMATE: pacedAttack({
      id: 'ULTIMATE',
      name: '三技能·召唤冰柱',
      totalFrames: 62,
      cooldownFrames: 0,
      chakraCost: 4,
      visualStyle: 'ICE_PILLAR',
      invulnWindow: { startFrame: 0, endFrame: 50 },
      motions: [],
      hitboxes: [
        {
          id: 'waigua_ice_pillar_drop',
          startFrame: 14,
          endFrame: 24,
          offsetX: 88,
          offsetY: 0,
          width: 185,
          height: 220,
          zHalfWidth: 94,
          damage: 2060,
          hitstunFrames: 34,
          hitstopFrames: 6,
          knockbackX: 1.8,
          launchY: 8.0,
          hitsGrounded: true,
          applySlowFrames: 4 * FIXED_FPS,
          chakraGain: 0,
        },
        {
          id: 'waigua_ice_pillar_shatter',
          startFrame: 32,
          endFrame: 44,
          offsetX: 88,
          offsetY: 0,
          width: 242,
          height: 175,
          zHalfWidth: 110,
          damage: 3140,
          hitstunFrames: 42,
          hitstopFrames: 10,
          knockbackX: 10.5,
          launchY: 14.0,
          hitsGrounded: true,
          applySlowFrames: 4 * FIXED_FPS,
          chakraGain: 0,
        },
      ],
    }, 2.6),
  },
};