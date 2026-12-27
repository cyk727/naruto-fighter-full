import { hasSuperArmor, isFighterGuarding, isFighterInvulnerable } from './combat';
import {
  ARENA_MAX_X,
  ARENA_MAX_Z,
  ARENA_MIN_X,
  ARENA_MIN_Z,
  toFp,
} from './constants';
import type {
  FighterEntity,
  MoveDef,
  MoveSlot,
  NinjaConfig,
  PlayerSlot,
  WorldState,
} from './types';
import { InputBit } from './types';

/**
 * 6 档原创格斗段位 AI 难度：
 * - PUPPY（萌新）：呆萌木桩，慢节奏、少放技能、绝不开大
 * - ROOKIE（新秀）：初入江湖，会基础对轴连招与偶尔放技能
 * - VETERAN（高手）：决斗老油条，会完整连招取消、躲弹幕裂痕与找机会开大
 * - MASTER（宗师）：抓后摇大师，全 10 角色专属套路 + 主动 Z 轴拉扯确反 + 追踪可控技
 * - OVERLORD（霸主）：心理博弈王，识破格挡不送豆、识破红保/无敌、替身瞬间反打、精准斩杀
 * - DEMON_KING（魔王）：满级终极 Boss，1 帧极限反应、读招精准防反/霸体顶招、清小狗与无缝斩杀链
 */
export type AiDifficulty =
  | 'PUPPY'
  | 'ROOKIE'
  | 'VETERAN'
  | 'MASTER'
  | 'OVERLORD'
  | 'DEMON_KING';

export interface AiDifficultyMeta {
  id: AiDifficulty;
  rank: number;
  name: string;
  shortName: string;
  tagline: string;
  color: string;
  /** 思考/动作间隔帧数（越小反应越快） */
  thinkInterval: number;
  /** 允许打到的最高普攻段数 */
  maxNormalCombo: number;
  /** 普攻取消接技能的意愿（0~100） */
  cancelToSkillChance: number;
  /** 主动施放 1/2 技能积极度（0~100） */
  skillAggression: number;
  /** 满 4 豆时释放奥义的意愿（0~100，0 表示绝不开大） */
  ultimateChance: number;
  /** 被连击满多少下触发替身 */
  subTriggerHits: number;
  /** 是否主动躲避飞行道具与地面裂痕 */
  dodgeHazards: boolean;
  /** 是否启用角色专属高阶策略（格挡防反、破霸体抓取、精准捡刀、滚球/龙卷风追踪等） */
  characterMastery: boolean;
  /** 是否识破格挡/无敌并执行抓后摇确反 */
  smartCounterplay: boolean;
  /** 是否执行极限读招顶招与替身反打 */
  bossReflex: boolean;
}

export const AI_DIFFICULTY_LIST: readonly AiDifficultyMeta[] = [
  {
    id: 'PUPPY',
    rank: 1,
    name: 'Lv.1 萌新',
    shortName: '萌新',
    tagline: '呆萌木桩：反应慢、只打1~2A、绝不开大，适合熟悉按键',
    color: '#94a3b8',
    thinkInterval: 22,
    maxNormalCombo: 2,
    cancelToSkillChance: 0,
    skillAggression: 16,
    ultimateChance: 0,
    subTriggerHits: 5,
    dodgeHazards: false,
    characterMastery: false,
    smartCounterplay: false,
    bossReflex: false,
  },
  {
    id: 'ROOKIE',
    rank: 2,
    name: 'Lv.2 新秀',
    shortName: '新秀',
    tagline: '初入江湖：主动对轴打2~3A、偶尔放技能与开大',
    color: '#22c55e',
    thinkInterval: 12,
    maxNormalCombo: 3,
    cancelToSkillChance: 22,
    skillAggression: 38,
    ultimateChance: 35,
    subTriggerHits: 4,
    dodgeHazards: false,
    characterMastery: false,
    smartCounterplay: false,
    bossReflex: false,
  },
  {
    id: 'VETERAN',
    rank: 3,
    name: 'Lv.3 高手',
    shortName: '高手',
    tagline: '决斗老油条：完整连招取消、Z轴躲弹幕与裂痕、懂二段技',
    color: '#38bdf8',
    thinkInterval: 6,
    maxNormalCombo: 5,
    cancelToSkillChance: 55,
    skillAggression: 62,
    ultimateChance: 70,
    subTriggerHits: 3,
    dodgeHazards: true,
    characterMastery: false,
    smartCounterplay: false,
    bossReflex: false,
  },
  {
    id: 'MASTER',
    rank: 4,
    name: 'Lv.4 宗师',
    shortName: '宗师',
    tagline: '抓后摇大师：全10角色专属套路、Z轴拉扯骗招、可控技锁敌追踪',
    color: '#a855f7',
    thinkInterval: 3,
    maxNormalCombo: 5,
    cancelToSkillChance: 78,
    skillAggression: 80,
    ultimateChance: 86,
    subTriggerHits: 3,
    dodgeHazards: true,
    characterMastery: true,
    smartCounterplay: false,
    bossReflex: false,
  },
  {
    id: 'OVERLORD',
    rank: 5,
    name: 'Lv.5 霸主',
    shortName: '霸主',
    tagline: '心理博弈王：识破格挡不送豆、识破红保、替身瞬间反起手',
    color: '#f59e0b',
    thinkInterval: 2,
    maxNormalCombo: 5,
    cancelToSkillChance: 90,
    skillAggression: 90,
    ultimateChance: 94,
    subTriggerHits: 2,
    dodgeHazards: true,
    characterMastery: true,
    smartCounterplay: true,
    bossReflex: false,
  },
  {
    id: 'DEMON_KING',
    rank: 6,
    name: 'Lv.6 魔王',
    shortName: '魔王',
    tagline: '满级终极Boss：1帧极限读招防反/霸体顶招、清小狗、无缝斩杀链',
    color: '#ef4444',
    thinkInterval: 1,
    maxNormalCombo: 5,
    cancelToSkillChance: 100,
    skillAggression: 100,
    ultimateChance: 100,
    subTriggerHits: 2,
    dodgeHazards: true,
    characterMastery: true,
    smartCounterplay: true,
    bossReflex: true,
  },
];

export const DEFAULT_AI_DIFFICULTY: AiDifficulty = 'VETERAN';

const PROFILE_MAP = new Map<AiDifficulty, AiDifficultyMeta>(
  AI_DIFFICULTY_LIST.map((m) => [m.id, m])
);

export function getAiDifficultyMeta(id: AiDifficulty): AiDifficultyMeta {
  return PROFILE_MAP.get(id) ?? PROFILE_MAP.get(DEFAULT_AI_DIFFICULTY)!;
}

export function getNextAiDifficulty(id: AiDifficulty): AiDifficulty {
  const idx = AI_DIFFICULTY_LIST.findIndex((m) => m.id === id);
  return AI_DIFFICULTY_LIST[(idx + 1) % AI_DIFFICULTY_LIST.length].id;
}

export function isAiDifficulty(val: string | null): val is AiDifficulty {
  return val !== null && PROFILE_MAP.has(val as AiDifficulty);
}

/** 100% 确定性伪随机 0..99（不调用 Math.random，确保帧同步/回放/单测完全一致） */
function detRoll(world: WorldState, slot: PlayerSlot, salt: number): number {
  let x =
    (world.frame * 2654435761) ^
    (world.rngState * 2246822519) ^
    ((slot + 1) * 3266489917) ^
    (salt * 668265263);
  x = Math.imul(x ^ (x >>> 15), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  return ((x ^ (x >>> 16)) >>> 0) % 100;
}

/** 安全触发上升沿按键（若上一帧已按住同一动作键，本帧释放以保证下一帧能触发 isJustPressed） */
function tapAction(ai: FighterEntity, bit: InputBit): number {
  return (ai.prevInputBits & bit) === 0 ? bit : InputBit.NONE;
}

function getMoveReachFp(move: MoveDef | undefined): number {
  if (!move) return toFp(90);
  let maxReach = 0;
  for (const hb of move.hitboxes) {
    const r = hb.offsetX + hb.width / 2;
    if (r > maxReach) maxReach = r;
  }
  if (move.projectiles && move.projectiles.length > 0) {
    const p = move.projectiles[0];
    const projReach = Math.min(440, Math.abs(p.speedX) * Math.min(34, p.lifetimeFrames));
    if (projReach > maxReach) maxReach = projReach;
  }
  if (move.steerable) {
    const steerReach = move.steerable.speedX * 16 + 70;
    if (steerReach > maxReach) maxReach = steerReach;
  }
  if (move.motions.length > 0) {
    let impulseDist = 0;
    for (const m of move.motions) {
      if (m.vx > 0) impulseDist += m.vx * 6;
    }
    if (impulseDist + 70 > maxReach) maxReach = Math.min(340, impulseDist + 70);
  }
  return toFp(Math.max(85, maxReach));
}

function moveHasGrab(move: MoveDef | undefined): boolean {
  return Boolean(move?.hitboxes.some((h) => h.isGrab));
}

function moveHasGuard(move: MoveDef | undefined): boolean {
  return Boolean(move?.guardWindow);
}

function moveHasSuperArmor(move: MoveDef | undefined): boolean {
  return Boolean(move?.superArmorWindow);
}

function getCurrentMove(f: FighterEntity, cfg: NinjaConfig): MoveDef | undefined {
  return f.state === 'ATTACK' && f.currentMove ? cfg.moves[f.currentMove] : undefined;
}

/** 判断对手是否正处于可被抓住的收招后摇（已过全部判定帧且尚未收招） */
function isOpponentInRecovery(opp: FighterEntity, oppCfg: NinjaConfig): boolean {
  const m = getCurrentMove(opp, oppCfg);
  if (!m) return false;
  const lastHitEnd = m.hitboxes.reduce((acc, h) => Math.max(acc, h.endFrame), 0);
  const lastProjFrame = (m.projectiles ?? []).reduce((acc, p) => Math.max(acc, p.frame), 0);
  const lastActive = Math.max(lastHitEnd, lastProjFrame);
  return lastActive > 0 && opp.stateFrame > lastActive && opp.stateFrame < m.totalFrames - 2;
}

/** 判断对手是否即将打出近身威胁判定（用于高端 AI 预判格挡防反或霸体顶招） */
function isOpponentThreateningAttack(
  ai: FighterEntity,
  opp: FighterEntity,
  oppCfg: NinjaConfig
): { threatening: boolean; isGrab: boolean; isUltimate: boolean } {
  const m = getCurrentMove(opp, oppCfg);
  if (!m) return { threatening: false, isGrab: false, isUltimate: false };
  const facingAi = (ai.x - opp.x) * opp.facing >= -toFp(25);
  if (!facingAi) return { threatening: false, isGrab: false, isUltimate: false };

  const absDx = Math.abs(ai.x - opp.x);
  const absDz = Math.abs(ai.z - opp.z);
  const reach = getMoveReachFp(m) + toFp(26);
  const inRange = absDx <= reach && absDz <= toFp(54);
  if (!inRange) return { threatening: false, isGrab: false, isUltimate: false };

  const activeSoon = m.hitboxes.some(
    (h) => opp.stateFrame >= Math.max(0, h.startFrame - 6) && opp.stateFrame <= h.endFrame
  );
  return {
    threatening: activeSoon,
    isGrab: moveHasGrab(m),
    isUltimate: opp.currentMove === 'ULTIMATE',
  };
}

/** 选择远离场地上下边界的 Z 轴躲避方向 */
function pickSafeDodgeZ(aiZ: number, threatZ: number): InputBit {
  const spaceUp = aiZ - ARENA_MIN_Z;
  const spaceDown = ARENA_MAX_Z - aiZ;
  if (Math.abs(aiZ - threatZ) < toFp(12)) {
    return spaceDown >= spaceUp ? InputBit.DOWN : InputBit.UP;
  }
  if (aiZ > threatZ) {
    return spaceDown > toFp(38) ? InputBit.DOWN : InputBit.UP;
  }
  return spaceUp > toFp(38) ? InputBit.UP : InputBit.DOWN;
}

/** 面向对手的水平方向键 */
function steerTowardX(aiX: number, targetX: number, deadzoneFp = toFp(14)): InputBit {
  const dx = targetX - aiX;
  if (dx > deadzoneFp) return InputBit.RIGHT;
  if (dx < -deadzoneFp) return InputBit.LEFT;
  return InputBit.NONE;
}

function steerTowardZ(aiZ: number, targetZ: number, deadzoneFp = toFp(14)): InputBit {
  const dz = targetZ - aiZ;
  if (dz > deadzoneFp) return InputBit.DOWN;
  if (dz < -deadzoneFp) return InputBit.UP;
  return InputBit.NONE;
}

function normalStepNumber(slot: MoveSlot | null): number {
  if (slot === 'A1') return 1;
  if (slot === 'A2') return 2;
  if (slot === 'A3') return 3;
  if (slot === 'A4') return 4;
  if (slot === 'A5') return 5;
  return 0;
}

/**
 * 计算单帧 100% 确定性 AI 按键掩码（支持任意槽位 0 或 1，可用于人机对战或 AI 互殴压测）
 */
export function computeAiInput(
  world: WorldState,
  slot: PlayerSlot,
  configs: [NinjaConfig, NinjaConfig],
  difficulty: AiDifficulty = DEFAULT_AI_DIFFICULTY
): number {
  if (world.winnerSlot !== null || world.roundTransitionFrames > 0) {
    return InputBit.NONE;
  }

  const profile = getAiDifficultyMeta(difficulty);
  const ai = world.fighters[slot];
  const opp = world.fighters[slot === 0 ? 1 : 0];
  const aiCfg = configs[slot];
  const oppCfg = configs[slot === 0 ? 1 : 0];
  const f = world.frame;

  if (ai.state === 'KO') {
    return InputBit.NONE;
  }

  const dx = opp.x - ai.x;
  const dz = opp.z - ai.z;
  const absDx = Math.abs(dx);
  const absDz = Math.abs(dz);
  const aiMove = getCurrentMove(ai, aiCfg);
  const oppInvuln = isFighterInvulnerable(opp, oppCfg) || opp.state === 'SUBSTITUTION';
  const oppGuarding = isFighterGuarding(opp, oppCfg);
  const oppArmored = hasSuperArmor(opp, oppCfg);

  // ================= 1. 受击替身决策（分档智能交替身） =================
  if ((ai.state === 'HITSTUN' || ai.state === 'AIRBORNE') && ai.subCooldownFrames === 0) {
    const oppDoingUlt = opp.state === 'ATTACK' && opp.currentMove === 'ULTIMATE';
    const highDanger = oppDoingUlt || ai.comboDamage >= 1900 || ai.hp <= 3600;

    if (profile.bossReflex && (highDanger || ai.comboCount >= profile.subTriggerHits)) {
      return tapAction(ai, InputBit.SUBSTITUTE);
    }
    if (profile.smartCounterplay && (oppDoingUlt || ai.comboCount >= profile.subTriggerHits)) {
      // 影级不乱交：如果对手正在放不可躲的大招或者连到第 2~3 下立刻交
      return tapAction(ai, InputBit.SUBSTITUTE);
    }
    if (ai.comboCount >= profile.subTriggerHits) {
      // 低档位稍微带一点点延迟，让玩家能打出爽快连段
      if (profile.rank <= 2 && f % 6 !== 0) return InputBit.NONE;
      return tapAction(ai, InputBit.SUBSTITUTE);
    }
    return InputBit.NONE;
  }

  // 倒地/起身/替身动画中无需多余动作，准备朝向即可
  if (ai.state === 'KNOCKDOWN' || ai.state === 'WAKEUP' || ai.state === 'SUBSTITUTION') {
    return steerTowardX(ai.x, opp.x);
  }

  // ================= 2. 正在释放可控移动招式（狗爷滚球 / 薄荷回旋斩 / 薄荷龙卷风） =================
  if (
    ai.state === 'ATTACK' &&
    aiMove?.steerable &&
    ai.stateFrame >= aiMove.steerable.startFrame &&
    ai.stateFrame <= aiMove.steerable.endFrame
  ) {
    let steer = InputBit.NONE;
    if (profile.characterMastery || profile.rank >= 3) {
      // 锁敌追踪对手 2.5D 坐标，把人死死粘在旋风/滚球中心！
      steer |= steerTowardX(ai.x, opp.x, toFp(12));
      steer |= steerTowardZ(ai.z, opp.z, toFp(10));
    } else if (absDz > toFp(28)) {
      steer |= steerTowardZ(ai.z, opp.z, toFp(22));
    }
    return steer;
  }

  // ================= 3. 狗狗君 4A 遁地潜行专属大脑 =================
  if (ai.state === 'ATTACK' && aiMove?.visualStyle === 'BURROW_HIDE') {
    let bits = steerTowardX(ai.x, opp.x, toFp(16)) | steerTowardZ(ai.z, opp.z, toFp(12));
    if (
      absDx <= toFp(72) &&
      absDz <= toFp(28) &&
      !oppInvuln &&
      ai.stateFrame >= 12
    ) {
      bits |= tapAction(ai, InputBit.ATTACK);
    }
    return bits;
  }

  // ================= 4. 攻击取消窗内连招派生（保证 3A/4A/5A 与技能取消丝滑不断） =================
  if (ai.state === 'ATTACK' && aiMove?.cancelWindow) {
    const cw = aiMove.cancelWindow;
    if (ai.stateFrame >= cw.startFrame && ai.stateFrame <= cw.endFrame) {
      const oppHurtOrNear =
        !oppInvuln &&
        !oppGuarding &&
        absDx <= toFp(135) &&
        absDz <= toFp(36);

      if (oppHurtOrNear) {
        const curStep = normalStepNumber(ai.currentMove);
        // 4.1 满 4 豆且对手无替身或血量进斩杀线 -> 取消直连 3 技能奥义！
        const canCancelUlt =
          cw.nextMoves.includes('ULTIMATE') &&
          ai.chakra >= aiCfg.moves.ULTIMATE.chakraCost &&
          profile.ultimateChance > 0;
        const goodUltWindow =
          opp.subCooldownFrames > 60 ||
          opp.hp <= 4200 ||
          opp.state === 'HITSTUN' ||
          opp.state === 'AIRBORNE';

        if (
          canCancelUlt &&
          goodUltWindow &&
          absDx <= getMoveReachFp(aiCfg.moves.ULTIMATE) &&
          detRoll(world, slot, 71) < profile.ultimateChance
        ) {
          return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.ULTIMATE);
        }

        // 4.2 强化平A 取消派生（拾柒捡刀后）
        if (ai.empoweredBasicFrames > 0 && cw.nextMoves.includes('A_EMPOWERED')) {
          return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.ATTACK);
        }

        // 4.3 高阶段位在平A末段无缝取消接 1/2 技能续连！
        const nearEndOfNormals =
          curStep >= 3 ||
          (curStep >= 2 && profile.bossReflex && opp.state === 'AIRBORNE');
        if (
          nearEndOfNormals &&
          detRoll(world, slot, 37) < profile.cancelToSkillChance
        ) {
          const s1Ready =
            ai.skill1CooldownFrames === 0 && cw.nextMoves.includes('SKILL1');
          const s2Ready =
            ai.skill2CooldownFrames === 0 && cw.nextMoves.includes('SKILL2');
          // 优先用非格挡型进攻技能续连
          if (s1Ready && !moveHasGuard(aiCfg.moves.SKILL1) && absDx <= getMoveReachFp(aiCfg.moves.SKILL1)) {
            return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.SKILL1);
          }
          if (s2Ready && !moveHasGuard(aiCfg.moves.SKILL2) && absDx <= getMoveReachFp(aiCfg.moves.SKILL2)) {
            return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.SKILL2);
          }
        }

        // 4.4 常规平A 下一段派生（受 maxNormalCombo 档位限制）
        const nextNormalSlot = cw.nextMoves.find(
          (m) => m === 'A2' || m === 'A3' || m === 'A4' || m === 'A5'
        );
        if (nextNormalSlot && normalStepNumber(nextNormalSlot) <= profile.maxNormalCombo) {
          // 六道/影级：若对手保护条快满了，留一点空间或直接技能收尾
          if (!(profile.smartCounterplay && opp.protectionActive)) {
            return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.ATTACK);
          }
        }
      }
    }
    return InputBit.NONE;
  }

  // 正在攻击硬直且不在取消窗时等待收招
  if (ai.state === 'ATTACK') {
    return InputBit.NONE;
  }

  // ================= 5. 优先处理特殊目标：拾柒捡地上的短刀 =================
  const myDagger = world.groundItems.find((g) => g.ownerSlot === slot);
  if (myDagger) {
    let bits = InputBit.NONE;
    bits |= steerTowardX(ai.x, myDagger.x, toFp(14));
    bits |= steerTowardZ(ai.z, myDagger.z, toFp(12));
    const daggerDx = Math.abs(myDagger.x - ai.x);
    const daggerDz = Math.abs(myDagger.z - ai.z);
    if (
      daggerDz <= toFp(26) &&
      daggerDx > toFp(95) &&
      ai.skill2CooldownFrames === 0 &&
      (profile.characterMastery || f % 20 === 0)
    ) {
      bits |= tapAction(ai, InputBit.SKILL2);
    }
    return bits;
  }

  // ================= 6. 高阶防反与极限读招（暗部+ 专属角色防御 / 六道 1 帧顶招） =================
  const threat = isOpponentThreateningAttack(ai, opp, oppCfg);
  if (threat.threatening && !oppInvuln) {
    // 6.1 拥有格挡技的角色（狗狗君 2 技能帽子 / 奶蛙 1 技能大肚皮）：对手打非抓取攻击时精准开格挡反震回豆！
    if (profile.characterMastery && !threat.isGrab) {
      if (moveHasGuard(aiCfg.moves.SKILL2) && ai.skill2CooldownFrames === 0) {
        if (profile.bossReflex || detRoll(world, slot, 11) < 68) {
          return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
        }
      }
      if (moveHasGuard(aiCfg.moves.SKILL1) && ai.skill1CooldownFrames === 0) {
        if (profile.bossReflex || detRoll(world, slot, 13) < 68) {
          return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
        }
      }
    }

    // 6.2 六道 Boss：非抓取近身拼招时，精准顶出霸体技能（小黑子铁山靠 / 薄荷飞弹冲锋 / 狗爷滚球）硬吃反杀！
    if (profile.bossReflex && !threat.isGrab && !threat.isUltimate) {
      if (moveHasSuperArmor(aiCfg.moves.SKILL1) && ai.skill1CooldownFrames === 0) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
      }
      if (ai.empoweredBasicFrames > 0 && aiCfg.moves.A_EMPOWERED) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.ATTACK);
      }
    }

    // 6.3 影级/六道：对手开大招贴脸，立刻上下 Z 轴拉扯撤离危险区
    if (profile.smartCounterplay && threat.isUltimate) {
      const dodgeZ = pickSafeDodgeZ(ai.z, opp.z);
      const retreatX = dx >= 0 ? InputBit.LEFT : InputBit.RIGHT;
      return dodgeZ | retreatX;
    }
  }

  // ================= 7. 躲避危险弹幕、地面裂痕与敌方驻场 AI 小狗（上忍+） =================
  if (profile.dodgeHazards) {
    // 7.1 地面持续伤害裂痕（狗爷 3 技能）
    for (const hz of world.hazardZones) {
      if (hz.ownerSlot === slot) continue;
      if (
        Math.abs(ai.x - hz.x) <= hz.width / 2 + toFp(26) &&
        Math.abs(ai.z - hz.z) <= hz.zHalfWidth + toFp(20)
      ) {
        const outZ = pickSafeDodgeZ(ai.z, hz.z);
        const outX = ai.x >= hz.x ? InputBit.RIGHT : InputBit.LEFT;
        return outZ | outX;
      }
    }

    // 7.2 敌方高速飞行道具（飞刀/篮球/雪球/口水/小狗冲锋）
    for (const p of world.projectiles) {
      if (p.ownerSlot === slot) continue;
      const headingToAi = (ai.x - p.x) * p.facing >= -toFp(18);
      const distX = Math.abs(ai.x - p.x);
      const distZ = Math.abs(ai.z - p.z);
      if (headingToAi && distX < toFp(310) && distZ < p.zHalfWidth + toFp(30)) {
        // 如果有格挡技且在近距离，暗部+ 可以直接格挡白嫖 1 颗豆！
        if (profile.characterMastery && distX < toFp(130)) {
          if (moveHasGuard(aiCfg.moves.SKILL2) && ai.skill2CooldownFrames === 0) {
            return steerTowardX(ai.x, p.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
          }
          if (moveHasGuard(aiCfg.moves.SKILL1) && ai.skill1CooldownFrames === 0) {
            return steerTowardX(ai.x, p.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
          }
        }
        const dodgeZ = pickSafeDodgeZ(ai.z, p.z);
        // 边上下错位边稍微拉近/绕背
        const moveX = distX > toFp(150) ? steerTowardX(ai.x, opp.x, toFp(20)) : InputBit.NONE;
        return dodgeZ | moveX;
      }
    }

    // 7.3 影级/六道：面对敌方狗狗君驻场 AI 小狗逼近，主动扫掉或绕开
    if (profile.smartCounterplay) {
      const closeMinion = world.minions.find(
        (m) =>
          m.ownerSlot !== slot &&
          Math.abs(m.x - ai.x) < toFp(92) &&
          Math.abs(m.z - ai.z) < toFp(30)
      );
      if (closeMinion && absDx > toFp(150)) {
        if (!ai.weaponDropped) {
          return steerTowardX(ai.x, closeMinion.x, toFp(6)) | tapAction(ai, InputBit.ATTACK);
        }
        return pickSafeDodgeZ(ai.z, closeMinion.z);
      }
    }
  }

  // ================= 8. 识破无敌/红保/格挡：绝不乱交技能送豆（影级+） =================
  if (profile.smartCounterplay) {
    // 8.1 对手处于无敌/倒地红保：保持 150px 黄金立回间距并微调 Z 轴准备起身压制
    if (oppInvuln || opp.protectionActive) {
      let bits = InputBit.NONE;
      const idealGap = toFp(150);
      if (absDx < idealGap - toFp(22)) {
        bits |= dx >= 0 ? InputBit.LEFT : InputBit.RIGHT;
      } else if (absDx > idealGap + toFp(45)) {
        bits |= dx >= 0 ? InputBit.RIGHT : InputBit.LEFT;
      }
      bits |= steerTowardZ(ai.z, opp.z, toFp(18));
      return bits;
    }

    // 8.2 对手正在格挡窗：有抓取技立刻破防抓！没抓取技绝不打普攻送豆，先绕背等后摇
    if (oppGuarding) {
      if (
        moveHasGrab(aiCfg.moves.SKILL2) &&
        ai.skill2CooldownFrames === 0 &&
        absDx <= getMoveReachFp(aiCfg.moves.SKILL2) &&
        absDz <= toFp(34)
      ) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
      }
      if (
        moveHasGrab(aiCfg.moves.SKILL1) &&
        ai.skill1CooldownFrames === 0 &&
        absDx <= getMoveReachFp(aiCfg.moves.SKILL1) &&
        absDz <= toFp(34)
      ) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
      }
      return pickSafeDodgeZ(ai.z, opp.z) | (absDx < toFp(130) ? (dx >= 0 ? InputBit.LEFT : InputBit.RIGHT) : InputBit.NONE);
    }
  }

  // ================= 9. 思考节奏门控 + 全角色高阶进攻/确反决策 =================
  const oppRecovering = isOpponentInRecovery(opp, oppCfg);
  const justSubbedPunish = ai.invulnFrames > 0 && absDx < toFp(150);
  // 抓后摇、刚替身反打、或者六道 1 帧反应时直接跳过思考延迟！
  const allowActionThisFrame =
    profile.thinkInterval <= 1 ||
    (profile.smartCounterplay && (oppRecovering || justSubbedPunish)) ||
    f % profile.thinkInterval === 0;

  // 特殊条件二段（哈哈 / 狗爷 SKILL2_B）：一旦解锁且对手进入横扫范围，上忍+ 直接挥出反杀！
  if (
    ai.skill2Stage2Frames > 0 &&
    aiCfg.moves.SKILL2_B &&
    profile.rank >= 3 &&
    absDx <= getMoveReachFp(aiCfg.moves.SKILL2_B) &&
    absDz <= toFp(38) &&
    !oppInvuln
  ) {
    return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
  }

  // 角色专属远距增益技（歪瓜 1 技能外挂）：暗部+ 安全距离直接抽外挂！
  if (
    profile.characterMastery &&
    aiCfg.moves.SKILL1.randomCheatEffect &&
    ai.skill1CooldownFrames === 0 &&
    allowActionThisFrame &&
    absDx > toFp(135)
  ) {
    return tapAction(ai, InputBit.SKILL1);
  }

  if (allowActionThisFrame && !oppInvuln) {
    const faceBits = steerTowardX(ai.x, opp.x, toFp(4));
    const alignedZ = absDz <= toFp(34);
    const wideAlignedZ = absDz <= toFp(60);

    // 9.1 奥义（3 技能）释放决策
    const ultMove = aiCfg.moves.ULTIMATE;
    if (
      ai.chakra >= ultMove.chakraCost &&
      profile.ultimateChance > 0 &&
      (wideAlignedZ || Boolean(ultMove.grantBerserkFrames))
    ) {
      const ultReach = ultMove.grantBerserkFrames
        ? toFp(420)
        : Math.max(toFp(185), getMoveReachFp(ultMove));
      const goodTime =
        Boolean(ultMove.grantBerserkFrames) ||
        oppRecovering ||
        opp.subCooldownFrames > 45 ||
        opp.hp <= 4600 ||
        ai.hp <= 4800 ||
        profile.rank <= 2;

      if (
        absDx <= ultReach &&
        goodTime &&
        detRoll(world, slot, 83) < profile.ultimateChance
      ) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
    }

    // 9.2 对手开霸体 -> 优先使用抓取技破霸体（暗部+）
    if (profile.characterMastery && oppArmored && alignedZ) {
      if (
        moveHasGrab(aiCfg.moves.SKILL2) &&
        ai.skill2CooldownFrames === 0 &&
        absDx <= getMoveReachFp(aiCfg.moves.SKILL2)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        moveHasGrab(aiCfg.moves.SKILL1) &&
        ai.skill1CooldownFrames === 0 &&
        absDx <= getMoveReachFp(aiCfg.moves.SKILL1)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }

    // 9.3 奶蛙残血优先找机会长舌吸奶回血
    if (
      profile.characterMastery &&
      aiCfg.appearance === 'NAIWA_FROG' &&
      ai.hp < ai.maxHp * 0.82 &&
      ai.skill2CooldownFrames === 0 &&
      alignedZ &&
      absDx <= getMoveReachFp(aiCfg.moves.SKILL2)
    ) {
      return faceBits | tapAction(ai, InputBit.SKILL2);
    }

    // 9.35 泰迪专属博弈：中距飞竹困敌 + 近身贴脸/对手出招时主动炸气开霸体反打！
    if (profile.characterMastery && aiCfg.appearance === 'TAIDI_PANDA') {
      if (
        ai.skill2CooldownFrames === 0 &&
        ai.scrollArmorFrames <= 12 &&
        absDx <= toFp(138) &&
        absDz <= toFp(52) &&
        (opp.state === 'ATTACK' || detRoll(world, slot, 71) < 55)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        ai.skill1CooldownFrames === 0 &&
        opp.bambooTrapFrames === 0 &&
        alignedZ &&
        absDx >= toFp(115) &&
        absDx <= toFp(370) &&
        detRoll(world, slot, 73) < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }

    // 9.4 强化平A（拾柒捡刀后）近中距离直接霸体瞬刺起手！
    if (
      ai.empoweredBasicFrames > 0 &&
      aiCfg.moves.A_EMPOWERED &&
      alignedZ &&
      absDx <= getMoveReachFp(aiCfg.moves.A_EMPOWERED)
    ) {
      return faceBits | tapAction(ai, InputBit.ATTACK);
    }

    // 9.45 通用秘卷智能释放（高手 Lv.3+ 按秘卷类型在最佳时机施放）
    if (ai.scrollCooldownFrames === 0 && profile.rank >= 3) {
      const sRoll = detRoll(world, slot, 67);
      if (ai.scrollId === 'CHAKRA_SURGE' && ai.chakra <= 2 && sRoll < profile.skillAggression) {
        return tapAction(ai, InputBit.SCROLL);
      }
      if (
        ai.scrollId === 'SUPER_ARMOR' &&
        absDx <= toFp(190) &&
        absDz <= toFp(48) &&
        sRoll < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SCROLL);
      }
      if (
        ai.scrollId === 'CYCLONE' &&
        absDx <= toFp(125) &&
        absDz <= toFp(50) &&
        sRoll < profile.skillAggression
      ) {
        return tapAction(ai, InputBit.SCROLL);
      }
      if (
        ai.scrollId === 'LIGHTNING_STRIKE' &&
        absDx >= toFp(75) &&
        absDx <= toFp(320) &&
        absDz <= toFp(52) &&
        sRoll < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SCROLL);
      }
      if (
        (ai.scrollId === 'FROST_SNOW' || ai.scrollId === 'WIND_VORTEX') &&
        absDx >= toFp(70) &&
        absDx <= toFp(235) &&
        absDz <= toFp(48) &&
        sRoll < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SCROLL);
      }
    }

    // 9.5 主动 1/2 技能起手与中距离摸奖（按角色技能射程自动适配！）
    const s1 = aiCfg.moves.SKILL1;
    const s2 = aiCfg.moves.SKILL2;
    const s1Ready = ai.skill1CooldownFrames === 0 && !moveHasGuard(s1) && !s1.randomCheatEffect;
    const s2Ready = ai.skill2CooldownFrames === 0 && !moveHasGuard(s2);
    const s1Reach = getMoveReachFp(s1);
    const s2Reach = getMoveReachFp(s2);
    const aggRoll = detRoll(world, slot, 47);

    if (alignedZ && (oppRecovering || justSubbedPunish || aggRoll < profile.skillAggression)) {
      // 优先选择当前距离最契合的技能（远程先丢远程技，中近程用突进/抓取技）
      const s1Matches = s1Ready && absDx <= s1Reach && (absDx >= toFp(75) || oppRecovering || justSubbedPunish || s1.projectiles === undefined);
      const s2Matches = s2Ready && absDx <= s2Reach && (absDx >= toFp(60) || oppRecovering || justSubbedPunish || s2.projectiles === undefined);

      if (s1Matches && s2Matches) {
        // 如果两者都够得着，远距离优先飞行道具，近距离交替使用避免套路单一
        const preferS2 = Boolean(s2.projectiles && !s1.projectiles && absDx > toFp(165)) || detRoll(world, slot, 59) >= 52;
        return faceBits | tapAction(ai, preferS2 ? InputBit.SKILL2 : InputBit.SKILL1);
      }
      if (s1Matches) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
      if (s2Matches) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
    }

    // 9.6 近身平A 起手（若未处于丢刀禁平A状态）
    const a1Reach = getMoveReachFp(aiCfg.moves.A1);
    if (
      alignedZ &&
      absDx <= a1Reach + toFp(12) &&
      !(aiCfg.disableNormalWithoutWeapon && ai.weaponDropped)
    ) {
      return faceBits | tapAction(ai, InputBit.ATTACK);
    }
  }

  // ================= 10. 2.5D 立回走位（暗部+ 具备主动错位拉扯骗技能！） =================
  let moveBits = InputBit.NONE;

  // 处于版边劣势时，高阶 AI 尝试斜向绕出角落
  const nearLeftWall = ai.x < ARENA_MIN_X + toFp(90);
  const nearRightWall = ai.x > ARENA_MAX_X - toFp(90);
  if (profile.smartCounterplay && (nearLeftWall || nearRightWall) && absDx < toFp(130)) {
    moveBits |= pickSafeDodgeZ(ai.z, opp.z);
    moveBits |= nearLeftWall ? InputBit.RIGHT : InputBit.LEFT;
    return moveBits;
  }

  // 暗部+ 立回骗招：当两个技能都在 CD 且距离危险时，做短周期斜向错位拉扯，等 CD 或抓破绽再贴脸
  const bothSkillsOnCd = ai.skill1CooldownFrames > 0 && ai.skill2CooldownFrames > 0;
  const footsieWeave =
    profile.characterMastery &&
    bothSkillsOnCd &&
    absDx > toFp(95) &&
    absDx < toFp(210) &&
    opp.state !== 'HITSTUN' &&
    opp.state !== 'AIRBORNE' &&
    (f + slot * 29) % 48 < 18;

  if (footsieWeave) {
    moveBits |= pickSafeDodgeZ(ai.z, opp.z);
    moveBits |= absDx < toFp(145) ? (dx >= 0 ? InputBit.LEFT : InputBit.RIGHT) : steerTowardX(ai.x, opp.x);
    return moveBits;
  }

  // 默认积极对轴靠近（根据自身最佳起手距离动态调节）
  const desiredCloseRange = profile.rank <= 1 ? toFp(110) : toFp(78);
  if (absDz > toFp(18)) {
    moveBits |= steerTowardZ(ai.z, opp.z, toFp(14));
  }
  if (absDx > desiredCloseRange) {
    moveBits |= steerTowardX(ai.x, opp.x, toFp(14));
  } else if (absDx < toFp(48) && profile.rank <= 2 && f % 70 < 14) {
    moveBits |= dx >= 0 ? InputBit.LEFT : InputBit.RIGHT;
  }

  return moveBits;
}
