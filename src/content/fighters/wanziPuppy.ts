import { pacedAttack, rangedSkill } from '../attackTempo';
import { FIXED_FPS } from '../../core/constants';
import type { NinjaConfig } from '../../core/types';
import { GOUDIE_PUPPY_CONFIG } from './goudiePuppy';

/**
 * 第四位正式角色：丸子（小时候）
 * 严格还原手绘技能设计图：
 * - 平A（5段）：套狗爹 5 段小狗连招（①前扑 → ②甩尾 → ③狂挠 → ④扑倒 → ⑤击飞）
 * - 1技能·推雪球：向前推出一颗越滚越大的旋转大雪球，多段碾压推走并附带轻微减速
 * - 2技能·尾巴缠绕：套狗爹 2 技能破霸体大尾巴抓取强控
 * - 3技能（奥义）·召唤狗爹歪瓜（打成一团）：消耗 4 豆，召唤狗爹与歪瓜合扑进目标区卷起经典漫画大乱斗烟尘团，4 段高频狂揍并终结击飞
 */
export const WANZI_PUPPY_CONFIG: NinjaConfig = {
  id: 'wanzi_puppy',
  name: '丸子',
  title: '小时候',
  appearance: 'WANZI_PUPPY',
  portraitUrl: '/assets/fighters/wanzi.jpg',
  portraitCrop: { x: 0.23, y: 0.19, size: 0.44 },
  primaryColor: '#76829e',
  accentColor: '#e0f2fe',
  headbandColor: '#f8fafc',
  maxHp: 21000, // 重推雪球混战战士
  moveSpeedX: 6.0,
  moveSpeedZ: 4.05,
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

    // 1技能：推雪球（大雪球向前滚动多段碾压推动敌人，推球前摇中段自带霸体）
    SKILL1: rangedSkill({
      id: 'SKILL1',
      name: '一技能·推雪球',
      totalFrames: 26,
      cooldownFrames: Math.round(4.0 * FIXED_FPS),
      chakraCost: 0,
      visualStyle: 'PUSH_SNOWBALL',
      superArmorWindow: { startFrame: 2, endFrame: 8 },
      cancelWindow: {
        startFrame: 16,
        endFrame: 24,
        nextMoves: ['A1', 'SKILL2', 'ULTIMATE'],
      },
      motions: [{ frame: 5, vx: 3.8 }],
      hitboxes: [],
      projectiles: [
        {
          frame: 8,
          kind: 'SNOWBALL',
          offsetX: 46,
          offsetY: 0,
          speedX: 12.6,
          width: 102,
          height: 80,
          zHalfWidth: 54,
          lifetimeFrames: 58,
          maxHits: 4,
          hitIntervalFrames: 7,
          damage: 1450,
          hitstunFrames: 24,
          hitstopFrames: 3,
          knockbackX: 2.6,
          launchY: 4.8,
          hitsGrounded: true,
          applySlowFrames: 3 * FIXED_FPS,
          chakraGain: 1,
        },
      ],
    }),

    // 2技能：直接套狗爹 2 技能尾巴抓取缠绕
    SKILL2: GOUDIE_PUPPY_CONFIG.moves.SKILL2,

    // 3技能（奥义）：召唤狗爹、歪瓜打成一团！
    ULTIMATE: pacedAttack({
      id: 'ULTIMATE',
      name: '三技能·打成一团',
      totalFrames: 64,
      cooldownFrames: 0,
      chakraCost: 4,
      visualStyle: 'BROTHERS_BRAWL',
      invulnWindow: { startFrame: 0, endFrame: 54 },
      motions: [{ frame: 8, vx: 4.5 }],
      hitboxes: [
        {
          id: 'wanzi_brawl_1',
          startFrame: 14,
          endFrame: 21,
          offsetX: 76,
          offsetY: 0,
          width: 204,
          height: 135,
          zHalfWidth: 92,
          damage: 1040,
          hitstunFrames: 28,
          hitstopFrames: 4,
          knockbackX: 0.8,
          launchY: 0,
          hitsGrounded: true,
          chakraGain: 0,
        },
        {
          id: 'wanzi_brawl_2',
          startFrame: 23,
          endFrame: 30,
          offsetX: 78,
          offsetY: 0,
          width: 210,
          height: 140,
          zHalfWidth: 95,
          damage: 1160,
          hitstunFrames: 28,
          hitstopFrames: 4,
          knockbackX: 0.6,
          launchY: 0,
          hitsGrounded: true,
          chakraGain: 0,
        },
        {
          id: 'wanzi_brawl_3',
          startFrame: 32,
          endFrame: 39,
          offsetX: 80,
          offsetY: 0,
          width: 216,
          height: 145,
          zHalfWidth: 98,
          damage: 1320,
          hitstunFrames: 30,
          hitstopFrames: 5,
          knockbackX: 0.8,
          launchY: 6.5,
          hitsGrounded: true,
          chakraGain: 0,
        },
        {
          id: 'wanzi_brawl_finisher',
          startFrame: 41,
          endFrame: 50,
          offsetX: 84,
          offsetY: 0,
          width: 240,
          height: 168,
          zHalfWidth: 108,
          damage: 2080,
          hitstunFrames: 40,
          hitstopFrames: 10,
          knockbackX: 11.2,
          launchY: 14.5,
          hitsGrounded: true,
          chakraGain: 0,
        },
      ],
    }, 2.1),
  },
};