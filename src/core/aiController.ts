import { extraRecovery } from './spacing';
import { hasSuperArmor, isFighterGuarding, isFighterInvulnerable } from './combat';
import {
  ARENA_MAX_X,
  ARENA_MAX_Z,
  ARENA_MIN_X,
  ARENA_MIN_Z,
  PROTECTION_DAMAGE_THRESHOLD,
  PROTECTION_HIT_THRESHOLD,
  SUB_CHAKRA_COST,
  toFp,
  ULTIMATE_PROTECTION_DAMAGE_THRESHOLD,
  YELLOW_PROTECTION_DAMAGE_THRESHOLD,
} from './constants';
import { chains, readyLink } from './skillChains';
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
 * 7 档原创格斗段位 AI 难度：
 * - PUPPY（萌新）：呆萌木桩，慢节奏、少放技能、绝不开大
 * - ROOKIE（新秀）：初入江湖，会基础对轴连招与偶尔放技能
 * - VETERAN（高手）：决斗老油条，会完整连招取消、躲弹幕裂痕与找机会开大
 * - MASTER（宗师）：抓后摇大师，全阵容专属套路 + 主动 Z 轴拉扯确反 + 追踪可控技
 * - OVERLORD（霸主）：心理博弈王，识破格挡不送豆、识破红保/无敌、替身瞬间反打、精准斩杀
 * - DEMON_KING（魔王）：满级终极 Boss，1 帧极限反应、读招精准防反/霸体顶招、清小狗与无缝斩杀链
 * - MYTHIC（武神）：职业赛场级 AI——全阵容技能连携(SKILL_LINK)、替身经济学(卡红保省替身)、骗替身+无解卡保护奥义斩杀、压起身与 Z 轴微走位立回！
 */
export type AiDifficulty =
  | 'PUPPY'
  | 'ROOKIE'
  | 'VETERAN'
  | 'MASTER'
  | 'OVERLORD'
  | 'DEMON_KING'
  | 'MYTHIC';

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
  /** 是否启用职业赛场级战术（技能连携、替身经济学、卡红保奥义、压起身与骗招立回） */
  proTactics?: boolean;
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
    tagline: '抓后摇大师：全阵容专属套路、Z轴拉扯骗招、可控技锁敌追踪',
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
    tagline: '高阶守关Boss：精准读招防反/霸体顶招、清小狗、无缝斩杀链',
    color: '#ef4444',
    thinkInterval: 2,
    maxNormalCombo: 5,
    cancelToSkillChance: 94,
    skillAggression: 95,
    ultimateChance: 96,
    subTriggerHits: 2,
    dodgeHazards: true,
    characterMastery: true,
    smartCounterplay: true,
    bossReflex: true,
    proTactics: false,
  },
  {
    id: 'MYTHIC',
    rank: 7,
    name: 'Lv.7 绝世武神',
    shortName: '武神',
    tagline: '职业电竞级：全阵容技能连携、卡红保省替身、骗替身满伤奥义斩杀、压起身与Z轴微立回',
    color: '#f43f5e',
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
    proTactics: true,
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
    const steerTicks = move.steerable.endFrame - move.steerable.startFrame + 1;
    const steerReach = Math.min(260, move.steerable.speedX * Math.max(16, steerTicks * 0.27) + 70);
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

function getMoveFirstHitFrame(move: MoveDef | undefined): number {
  if (!move) return 99;
  let best = 99;
  for (const hb of move.hitboxes) {
    if (hb.startFrame < best) best = hb.startFrame;
  }
  if (move.projectiles) {
    for (const p of move.projectiles) {
      if (p.frame + 4 < best) best = p.frame + 4;
    }
  }
  return best;
}

function getCurrentMove(f: FighterEntity, cfg: NinjaConfig): MoveDef | undefined {
  return f.state === 'ATTACK' && f.currentMove ? cfg.moves[f.currentMove] : undefined;
}

/** 同步 fighterFsm 的实际生效取消窗（支持耄耋干饭分支 mealCancelWindow） */
function getActiveCancelWindow(f: FighterEntity, move: MoveDef | undefined) {
  if (!move) return undefined;
  return move.mealCancelWindow && !f.moveGrantedGuardChakra
    ? move.mealCancelWindow
    : move.cancelWindow;
}

/** 判断对手是否正处于耄耋「这碗我的」未触发格挡的低头干饭脆弱窗口（17~68帧无霸体无格挡） */
function isMaodieVulnerableMeal(f: FighterEntity): boolean {
  return (
    f.state === 'ATTACK' &&
    f.ninjaId === 'maodie' &&
    f.currentMove === 'SKILL2' &&
    !f.moveGrantedGuardChakra &&
    f.stateFrame > 16
  );
}

/** 判断对手是否正处于可被抓住的收招后摇（已过全部判定帧且尚未收招，含耄耋低头干饭破绽） */
function isOpponentInRecovery(opp: FighterEntity, oppCfg: NinjaConfig): boolean {
  if (isMaodieVulnerableMeal(opp)) return true;
  const m = getCurrentMove(opp, oppCfg);
  if (!m) return false;
  const lastHitEnd = m.hitboxes.reduce((acc, h) => Math.max(acc, h.endFrame), 0);
  const lastProjFrame = (m.projectiles ?? []).reduce((acc, p) => Math.max(acc, p.frame), 0);
  const lastActive = Math.max(lastHitEnd, lastProjFrame);
  return lastActive > 0 && opp.stateFrame > lastActive && opp.stateFrame < m.totalFrames + extraRecovery(m, opp) - 2;
}

/** 判断对手是否即将打出近身威胁判定（用于高端 AI 预判格挡防反或霸体顶招） */
function isOpponentThreateningAttack(
  ai: FighterEntity,
  opp: FighterEntity,
  oppCfg: NinjaConfig
): { threatening: boolean; isGrab: boolean; isUltimate: boolean } {
  const m = getCurrentMove(opp, oppCfg);
  if (!m) return { threatening: false, isGrab: false, isUltimate: false };

  // 耄耋「这碗我的」未触发格挡时只低头干饭，绝不打出反击挥爪判定！
  if (opp.ninjaId === 'maodie' && opp.currentMove === 'SKILL2' && !opp.moveGrantedGuardChakra) {
    return { threatening: false, isGrab: false, isUltimate: false };
  }

  // 狗爹（成年）奥义「绕敌绝影阵」判定以锁定点为中心画圈
  if (opp.ninjaId === 'goudie_adult' && opp.currentMove === 'ULTIMATE' && opp.goudieAdult) {
    const cDx = Math.abs(ai.x - opp.goudieAdult.ultCenterX);
    const cDz = Math.abs(ai.z - opp.goudieAdult.ultCenterZ);
    const activeSoon = m.hitboxes.some(
      (h) => opp.stateFrame >= Math.max(0, h.startFrame - 12) && opp.stateFrame <= h.endFrame
    );
    return {
      threatening: activeSoon && cDx <= toFp(175) && cDz <= toFp(88),
      isGrab: false,
      isUltimate: true,
    };
  }

  // 奶蛙 1 技「弹力大肚皮」为周身 360° 弹飞判定，背面近身也算威胁
  const is360Pop = opp.ninjaId === 'naiwa_frog' && opp.currentMove === 'SKILL1';
  const facingAi = is360Pop || (ai.x - opp.x) * opp.facing >= -toFp(25);
  if (!facingAi) return { threatening: false, isGrab: false, isUltimate: false };

  const absDx = Math.abs(ai.x - opp.x);
  const absDz = Math.abs(ai.z - opp.z);
  const reach = getMoveReachFp(m) + toFp(26);
  const maxZ = opp.currentMove === 'ULTIMATE' ? toFp(84) : toFp(56);
  const inRange = absDx <= reach && absDz <= maxZ;
  if (!inRange) return { threatening: false, isGrab: false, isUltimate: false };

  const leadFrames = opp.currentMove === 'ULTIMATE' ? 16 : 6;
  const activeSoon = m.hitboxes.some(
    (h) => opp.stateFrame >= Math.max(0, h.startFrame - leadFrames) && opp.stateFrame <= h.endFrame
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
  // 拆离“基础角色专属出招”与“Lv.4+ 全局高阶通用反应”，避免 Lv.3 奶蛙/耄耋全局反应偏高半档
  const basicKitMastery =
    profile.characterMastery ||
    (profile.rank >= 3 && (ai.ninjaId === 'naiwa_frog' || ai.ninjaId === 'maodie'));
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
  const aiUltReady =
    ai.ultimateCooldownFrames === 0 && ai.chakra >= aiCfg.moves.ULTIMATE.chakraCost;
  const oppUltReady =
    opp.ultimateCooldownFrames === 0 && opp.chakra >= oppCfg.moves.ULTIMATE.chakraCost;
  const oppPrinceShield = (opp.prince?.defenseFrames ?? 0) > 0;

  // ================= 1. 受击替身决策（分档智能交替身 + 扣 1 豆替身经济学） =================
  if (
    (ai.state === 'HITSTUN' || ai.state === 'AIRBORNE') &&
    !ai.protectionActive &&
    ai.subCooldownFrames === 0 &&
    ai.chakra >= SUB_CHAKRA_COST
  ) {
    const oppDoingUlt = opp.state === 'ATTACK' && opp.currentMove === 'ULTIMATE';
    const trapped = ai.bambooTrapFrames > 0 || ai.grabbedByTailFrames > 0;
    const nearRedProtection =
      ai.protectionDamage >= PROTECTION_DAMAGE_THRESHOLD - 750 ||
      ai.comboCount >= PROTECTION_HIT_THRESHOLD - 1;

    if (profile.proTactics) {
      // 绝世武神替身经济学：
      // 1) 奥义/极残血/强控贴脸必秒交！
      // 2) 仅剩 1 下就触发免费红保且血量安全(>6800)时，刻意忍住吃红保省下 15 秒替身！
      // 3) 正常连段满 2 击或单次重击 >= 1800 时果断秒交替身，绝不对单段轻蹭乱交 15 秒替身！
      if (oppDoingUlt || ai.hp <= 3600) {
        return tapAction(ai, InputBit.SUBSTITUTE);
      }
      if (nearRedProtection && !oppDoingUlt && !oppUltReady && ai.hp > 6800) {
        return InputBit.NONE;
      }
      if (trapped && (absDx < toFp(260) || oppUltReady)) {
        return tapAction(ai, InputBit.SUBSTITUTE);
      }
      if (ai.comboCount >= 2 || ai.comboDamage >= 1800) {
        return tapAction(ai, InputBit.SUBSTITUTE);
      }
      return InputBit.NONE;
    }

    const highDanger = oppDoingUlt || ai.comboDamage >= 1900 || ai.hp <= 3600;
    if (profile.bossReflex && (highDanger || ai.comboCount >= profile.subTriggerHits)) {
      return tapAction(ai, InputBit.SUBSTITUTE);
    }
    if (profile.smartCounterplay && (oppDoingUlt || ai.comboCount >= profile.subTriggerHits)) {
      return tapAction(ai, InputBit.SUBSTITUTE);
    }
    if (ai.comboCount >= profile.subTriggerHits) {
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

  // ================= 3.5 武神专属：全阵容「技能连携 (SKILL_LINK)」确认命中后精准派生 =================
  if (profile.proTactics) {
    if(ai.kun && (ai.state==='IDLE'||ai.state==='MOVE') && world.projectiles.some(p=>
      p.kind==='BASKETBALL' && p.ownerSlot===slot && !p.ballMode && (p.x-opp.x)*p.facing>toFp(32)
      && (opp.x-ai.x)*p.facing>0))return tapAction(ai,InputBit.SKILL2);
    const link = readyLink(world, ai);
    if (link && !oppInvuln && !oppGuarding && ai.bufferedMove !== link.to) {
      const linkBit = link.to === 'SKILL1' ? InputBit.SKILL1 : InputBit.SKILL2;
      if (ai.ninjaId === 'shiqi_young') {
        // 拾柒仅在短刀已落地（确认未命中）后才瞬发「追刀」飞扑捡刀，绝不在刀未飞到时提前打断！
        const daggerLanded = world.groundItems.some((g) => g.ownerSlot === slot);
        if (daggerLanded) {
          return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, linkBit);
        }
      } else if (ai.state === 'ATTACK') {
        const hitConfirmed =
          opp.state === 'HITSTUN' ||
          opp.state === 'AIRBORNE' ||
          opp.bambooTrapFrames > 0 ||
          opp.grabbedByTailFrames > 0 ||
          opp.slowFrames > 0 ||
          ai.moveHitIds.length > 0;
        const needsHitConfirm =
          ai.ninjaId === 'xiaoheizi_kun' ||
          ai.ninjaId === 'haha_puppy' ||
          ai.ninjaId === 'waigua_puppy';
        // 精准卡在首技能主伤害段打完、取消窗结束前的黄金帧派生连携！
        const minLinkFrame =
          ai.ninjaId === 'gouye_puppy'
            ? 28
            : ai.ninjaId === 'bohe_cat'
              ? 18
              : ai.ninjaId === 'sikong_thunder'
                ? 13
                : ai.ninjaId === 'goudie_adult'
                  ? 16
                  : ai.ninjaId === 'goudie_prince'
                    ? 13
                    : ai.ninjaId === 'ck_sword'
                      ? 12
                      : Math.max(link.earliest, 8);
        if (
          ai.stateFrame >= minLinkFrame &&
          (ai.ninjaId !== 'jingen' || ai.currentMove === 'SKILL2' || ai.currentMove === 'A4') &&
          (!needsHitConfirm || hitConfirmed || (ai.ninjaId === 'xiaoheizi_kun' && absDx <= toFp(275) && ai.stateFrame >= 16)) &&
          (absDx <= toFp(ai.ninjaId === 'jingen' ? 168 : 275) || ai.ninjaId === 'waigua_puppy' || ai.ninjaId === 'ck_sword' || ai.ninjaId === 'goudie_prince') &&
          (ai.ninjaId !== 'jingen' || absDz <= toFp(50))
        ) {
          return steerTowardX(ai.x, opp.x, toFp(6)) | tapAction(ai, linkBit);
        }
      }
    }
  }

  // ================= 4. 攻击取消窗内连招派生（保证 3A/4A/5A 与技能取消丝滑不断，兼容耄耋干饭取消窗） =================
  const activeCw = ai.state === 'ATTACK' ? getActiveCancelWindow(ai, aiMove) : undefined;
  if (ai.state === 'ATTACK' && activeCw) {
    const cw = activeCw;
    if (ai.stateFrame >= cw.startFrame && ai.stateFrame <= cw.endFrame) {
      // 4.0 武神专属：对手刚交替身瞬移到身后时，立刻停手绝不空挥送背（绝不对着无敌态浪费霸体秘卷！）
      if (profile.proTactics && opp.state === 'SUBSTITUTION') {
        if (cw.nextMoves.includes('SKILL2') && ai.skill2CooldownFrames === 0 && moveHasGuard(aiCfg.moves.SKILL2)) {
          return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
        }
        if (cw.nextMoves.includes('SKILL1') && ai.skill1CooldownFrames === 0 && moveHasGuard(aiCfg.moves.SKILL1)) {
          return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
        }
        return InputBit.NONE;
      }

      // 4.05 耄耋干饭取消窗（42~53帧，第36帧吃完饭已回血+减3秒1技/奥义CD）：立刻无缝取消起手，不傻等后摇！
      if (
        profile.characterMastery &&
        ai.ninjaId === 'maodie' &&
        ai.currentMove === 'SKILL2' &&
        !ai.moveGrantedGuardChakra &&
        !oppInvuln &&
        !oppGuarding
      ) {
        const oppNoSubNow = opp.subCooldownFrames > 35 || opp.chakra < SUB_CHAKRA_COST;
        if (
          cw.nextMoves.includes('ULTIMATE') &&
          aiUltReady &&
          profile.ultimateChance > 0 &&
          (oppNoSubNow || opp.hp <= 4600 || ai.hp <= 5600) &&
          absDx <= toFp(215) &&
          absDz <= toFp(68)
        ) {
          return steerTowardX(ai.x, opp.x, toFp(6)) | tapAction(ai, InputBit.ULTIMATE);
        }
        if (
          cw.nextMoves.includes('SKILL1') &&
          ai.skill1CooldownFrames === 0 &&
          absDx <= toFp(215) &&
          absDz <= toFp(54)
        ) {
          return steerTowardX(ai.x, opp.x, toFp(6)) | tapAction(ai, InputBit.SKILL1);
        }
        if (cw.nextMoves.includes('A1') && absDx <= toFp(118) && absDz <= toFp(36)) {
          return steerTowardX(ai.x, opp.x, toFp(6)) | tapAction(ai, InputBit.ATTACK);
        }
      }

      const oppHurtOrNear =
        !oppInvuln &&
        !oppGuarding &&
        absDx <= toFp(145) &&
        absDz <= toFp(38);

      if (oppHurtOrNear) {
        const curStep = normalStepNumber(ai.currentMove);
        // 4.1 满 4 豆且奥义不在 18 秒 CD、对手无替身或卡保护斩杀线 -> 取消直连 3 技能奥义！
        const ckNormalLongWindup =
          ai.ninjaId === 'ck_sword' && !(ai.ck && ai.ck.swordFormFrames > 0);
        const canCancelUlt =
          cw.nextMoves.includes('ULTIMATE') &&
          aiUltReady &&
          profile.ultimateChance > 0 &&
          (!ckNormalLongWindup || opp.state === 'HITSTUN' || opp.state === 'AIRBORNE' || opp.bambooTrapFrames > 0);
        const oppNoSub = opp.subCooldownFrames > 35 || opp.chakra < SUB_CHAKRA_COST;
        const oppNearProtection =
          opp.protectionDamage >= PROTECTION_DAMAGE_THRESHOLD - 1800 ||
          opp.comboCount >= PROTECTION_HIT_THRESHOLD - 2;
        const ultHitboxes = aiCfg.moves.ULTIMATE.hitboxes;
        const ultMultiHit = ultHitboxes.length >= 3;
        const ultTotalDmg = ultHitboxes.reduce((sum, hb) => sum + hb.damage, 0);
        // 多段大招在 10080 大招红保体系下：优先在甜点窗早接吃满全部段数，仅当剩余大招红保空间极小(<2800)且斩不掉时才省豆
        const ultWouldTruncateWastefully =
          profile.proTactics &&
          ultMultiHit &&
          opp.hp > 4600 &&
          ULTIMATE_PROTECTION_DAMAGE_THRESHOLD - opp.protectionDamage < 2800;
        const ultSweetSpot =
          oppNoSub &&
          ultMultiHit &&
          opp.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD - 1400 &&
          opp.protectionDamage + ultTotalDmg <= ULTIMATE_PROTECTION_DAMAGE_THRESHOLD + 800;
        const isPureBuffUlt =
          Boolean(aiCfg.moves.ULTIMATE.grantBerserkFrames) &&
          (Boolean(aiCfg.moves.ULTIMATE.grantSuperArmorFrames) ||
            (ultHitboxes.length === 0 &&
              !(aiCfg.moves.ULTIMATE.projectiles && aiCfg.moves.ULTIMATE.projectiles.length > 0)));
        // 对手无替身且刚进黄保(4600+)：普攻/小技能吃 10% 减伤且下坠变沉，立刻切无视黄保减伤的奥义兑现满额爆发
        const oppInYellowCashout =
          oppNoSub && opp.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD;
        // 卡红保满伤奥义：对手无替身且处于黄保前后的大招甜点窗口（或斩杀线）立刻秒接满伤奥义；避免白砸太子33%减伤护盾与高保护吞尾段！
        const avoidPrinceShield =
          profile.proTactics && oppPrinceShield && !isPureBuffUlt && opp.hp > 4200 && ai.hp > 5200;
        const goodUltWindow = !avoidPrinceShield && !ultWouldTruncateWastefully && (profile.proTactics
          ? isPureBuffUlt ||
            ultSweetSpot ||
            oppInYellowCashout ||
            (oppNoSub && (opp.comboDamage >= 2000 || oppNearProtection || opp.hp <= 8500 || curStep >= 2 || opp.state === 'AIRBORNE' || opp.state === 'HITSTUN')) ||
            (opp.comboDamage >= 2200 && (opp.state === 'HITSTUN' || opp.state === 'AIRBORNE')) ||
            opp.hp <= 4600 ||
            ai.hp <= 6200
          : opp.subCooldownFrames > 60 ||
            opp.hp <= 4200 ||
            opp.state === 'HITSTUN' ||
            opp.state === 'AIRBORNE');

        if (
          canCancelUlt &&
          goodUltWindow &&
          absDx <= getMoveReachFp(aiCfg.moves.ULTIMATE) &&
          detRoll(world, slot, 71) < profile.ultimateChance
        ) {
          return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.ULTIMATE);
        }

        // 4.15 武神专属：奥义冷却就绪、对手无替身且我方 2~3 豆带查克拉秘卷 -> 瞬发查克拉秒凑 4 豆接无解奥义！
        if (
          profile.proTactics &&
          ai.ultimateCooldownFrames === 0 &&
          ai.scrollId === 'CHAKRA_SURGE' &&
          ai.scrollCooldownFrames === 0 &&
          ai.chakra >= 2 &&
          ai.chakra < 4 &&
          oppNoSub
        ) {
          return tapAction(ai, InputBit.SCROLL);
        }

        // 4.2 强化平A 取消派生（拾柒 / 牢大：优先消耗免费强化 A 或双雷叠加强化 A 打满伤害！）
        if ((ai.empoweredBasicFrames > 0 || ai.ultEmpoweredBasicFrames > 0) && cw.nextMoves.includes('A_EMPOWERED')) {
          return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.ATTACK);
        }

        // 4.22 奶蛙宗师+专属连招：2技能长舌拉回命中后，秒接 1 技能大肚皮震飞（1940爆发+霸体）！
        if (
          profile.characterMastery &&
          ai.ninjaId === 'naiwa_frog' &&
          ai.currentMove === 'SKILL2' &&
          ai.moveHitIds.length > 0 &&
          ai.skill1CooldownFrames === 0 &&
          cw.nextMoves.includes('SKILL1') &&
          absDx <= toFp(118)
        ) {
          return steerTowardX(ai.x, opp.x, toFp(6)) | tapAction(ai, InputBit.SKILL1);
        }

        // 4.25 金根三段斩无缝续刀（一刀→二刀回月→三刀破空，确保高段位稳定打满三段斩！）
        if (
          profile.characterMastery &&
          ai.ninjaId === 'jingen' &&
          (ai.currentMove === 'SKILL1' || ai.currentMove === 'SKILL1_B') &&
          cw.nextMoves.includes('SKILL1') &&
          absDx <= toFp(172) &&
          absDz <= toFp(48)
        ) {
          return steerTowardX(ai.x, opp.x, toFp(6)) | tapAction(ai, InputBit.SKILL1);
        }

        // 4.3 高阶段位在平A末段（3A/4A后）无缝取消接 1/2 技能续连！绝不在 2A 就提前浪费高伤普攻段！
        const nearEndOfNormals =
          curStep >= 3 ||
          (curStep >= 2 && profile.bossReflex && opp.state === 'AIRBORNE');
        if (
          nearEndOfNormals &&
          detRoll(world, slot, 37) < profile.cancelToSkillChance
        ) {
          const s1Ready =
            ai.skill1CooldownFrames === 0 && cw.nextMoves.includes('SKILL1') && !(ai.ck && ai.ck.swordFormFrames > 0);
          const s2Ready =
            ai.skill2CooldownFrames === 0 && cw.nextMoves.includes('SKILL2');
          // 优先选能触发 SKILL_LINK 的起手技（武神拾柒在对手有替身时贴脸优先霸体 2 技，避免丢刀被替身变空手）
          const chain = chains[ai.ninjaId];
          const shiqiKeepKnife = profile.proTactics && ai.ninjaId === 'shiqi_young' && !oppNoSub && s2Ready;
          const preferS2First = Boolean(
            shiqiKeepKnife || (profile.proTactics && chain && chain.to === 'SKILL1')
          );
          if (preferS2First && s2Ready && !moveHasGuard(aiCfg.moves.SKILL2) && absDx <= getMoveReachFp(aiCfg.moves.SKILL2)) {
            return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.SKILL2);
          }
          if (s1Ready && !moveHasGuard(aiCfg.moves.SKILL1) && absDx <= getMoveReachFp(aiCfg.moves.SKILL1)) {
            return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.SKILL1);
          }
          if (s2Ready && !moveHasGuard(aiCfg.moves.SKILL2) && absDx <= getMoveReachFp(aiCfg.moves.SKILL2)) {
            return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.SKILL2);
          }
          // 4.35 武神连段秘卷续连：双技能 CD 时用进攻秘卷延续连击！
          if (
            profile.proTactics &&
            !oppNearProtection &&
            ai.scrollCooldownFrames === 0 &&
            (ai.scrollId === 'LIGHTNING_STRIKE' ||
              ai.scrollId === 'FROST_SNOW' ||
              ai.scrollId === 'WIND_VORTEX' ||
              ai.scrollId === 'CYCLONE')
          ) {
            return steerTowardX(ai.x, opp.x, toFp(8)) | tapAction(ai, InputBit.SCROLL);
          }
        }

        // 4.4 常规平A 下一段派生（受 maxNormalCombo 档位限制）
        const nextNormalSlot = cw.nextMoves.find(
          (m) => m === 'A2' || m === 'A3' || m === 'A4' || m === 'A5'
        );
        if (nextNormalSlot && normalStepNumber(nextNormalSlot) <= profile.maxNormalCombo) {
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

  const aiInvulnActive = ai.invulnFrames > 4;
  const aiArmorActive = hasSuperArmor(ai, aiCfg);

  // ================= 6. 高阶防反与极限读招（宗师+ 专属角色防御 / 魔王&武神 1 帧顶招） =================
  // 武神若自身正处于替身/起身无敌帧，直接跳过闪避，顶着对手攻击强行反打！
  const threat = isOpponentThreateningAttack(ai, opp, oppCfg);
  // 奶蛙 1 技大肚皮新版可反弹进攻型秘卷（700~1400 伤害 + 16 帧硬直 + 回豆）
  const oppOffensiveScrollSoon =
    opp.scrollWindupFrames > 0 &&
    opp.scrollWindupFrames <= 4 &&
    (opp.scrollId === 'LIGHTNING_STRIKE' ||
      opp.scrollId === 'FROST_SNOW' ||
      opp.scrollId === 'CYCLONE' ||
      opp.scrollId === 'WIND_VORTEX') &&
    absDx <= toFp(opp.scrollId === 'CYCLONE' ? 145 : 320) &&
    absDz <= toFp(64);
  if (
    profile.characterMastery &&
    ai.ninjaId === 'naiwa_frog' &&
    ai.skill1CooldownFrames === 0 &&
    oppOffensiveScrollSoon &&
    !aiInvulnActive
  ) {
    return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
  }

  if (threat.threatening && !oppInvuln && !(profile.proTactics && aiInvulnActive)) {
    // 6.1 拥有格挡技的角色（狗狗君 2 技能帽子 / 奶蛙 1 技能大肚皮反震 / 耄耋 2 技能护碗）：对手打非抓取攻击时精准开格挡反制！
    if (profile.characterMastery && !threat.isGrab) {
      if (moveHasGuard(aiCfg.moves.SKILL2) && ai.skill2CooldownFrames === 0) {
        if (profile.bossReflex || detRoll(world, slot, 11) < 68) {
          return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
        }
      }
      if (moveHasGuard(aiCfg.moves.SKILL1) && ai.skill1CooldownFrames === 0) {
        const guardChance = ai.ninjaId === 'naiwa_frog' ? 86 : 68;
        if (profile.bossReflex || detRoll(world, slot, 13) < guardChance) {
          return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
        }
      }
    }

    // 6.2 魔王/武神：非抓取近身拼招时，若已有主动霸体则绝不后撤直接硬顶反打；否则无敌奥义/霸体秘卷/霸体技反顶！
    if (profile.bossReflex && !threat.isGrab && !threat.isUltimate) {
      const ultMove = aiCfg.moves.ULTIMATE;
      const ultHasInvulnOrArmor = Boolean(ultMove.invulnWindow || ultMove.superArmorWindow);
      const ckNormalSlowUlt = ai.ninjaId === 'ck_sword' && !(ai.ck && ai.ck.swordFormFrames > 0);
      if (
        profile.proTactics &&
        ultHasInvulnOrArmor &&
        aiUltReady &&
        !ckNormalSlowUlt &&
        (opp.subCooldownFrames > 30 || opp.chakra < SUB_CHAKRA_COST || opp.hp <= 4200 || ai.hp <= 5600) &&
        absDx <= Math.max(toFp(185), getMoveReachFp(ultMove)) &&
        absDz <= toFp(56)
      ) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.ULTIMATE);
      }
      if (!aiArmorActive && moveHasSuperArmor(aiCfg.moves.SKILL2) && ai.skill2CooldownFrames === 0 && (aiCfg.moves.SKILL2.grantSuperArmorFrames || ai.ninjaId === 'bohe_cat')) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
      }
      if (!aiArmorActive && moveHasSuperArmor(aiCfg.moves.SKILL1) && ai.skill1CooldownFrames === 0) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
      }
      if ((ai.empoweredBasicFrames > 0 || ai.ultEmpoweredBasicFrames > 0) && aiCfg.moves.A_EMPOWERED) {
        return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.ATTACK);
      }
      // 6.25 武神无霸体/无格挡应对时：比拼出招前摇帧，我方平A起手更快就直接「抢招打断」（秘卷有9帧蓄力，贴脸受威胁时不硬拍秘卷）！
      if (profile.proTactics && !aiArmorActive) {
        const oppMoveNow = getCurrentMove(opp, oppCfg);
        if (oppMoveNow && !oppArmored && absDz <= toFp(34)) {
          const nextOppHit = oppMoveNow.hitboxes.find((h) => h.startFrame > opp.stateFrame);
          if (nextOppHit) {
            const oppRem = nextOppHit.startFrame - opp.stateFrame;
            const a1Start = getMoveFirstHitFrame(aiCfg.moves.A1);
            if (
              !(aiCfg.disableNormalWithoutWeapon && ai.weaponDropped) &&
              absDx <= getMoveReachFp(aiCfg.moves.A1) &&
              a1Start <= oppRem
            ) {
              return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.ATTACK);
            }
          }
        }
      }
    }

    // 6.3 霸主+：对手开大招贴脸（或成年狗爹绕敌画圈/CK太虚巨剑蓄力），立刻上下 Z 轴拉扯撤离危险区
    if (profile.smartCounterplay && threat.isUltimate) {
      const dangerX =
        opp.ninjaId === 'goudie_adult' && opp.goudieAdult ? opp.goudieAdult.ultCenterX : opp.x;
      const dangerZ =
        opp.ninjaId === 'goudie_adult' && opp.goudieAdult ? opp.goudieAdult.ultCenterZ : opp.z;
      const dodgeZ = pickSafeDodgeZ(ai.z, dangerZ);
      const retreatX = dangerX >= ai.x ? InputBit.LEFT : InputBit.RIGHT;
      return dodgeZ | retreatX;
    }
  }

  // ================= 6.5 武神反霸体大师（Anti-Armor）：对手开霸体而我方无霸体/无敌时，有抓取立刻破霸体，没抓取绝不傻贴脸硬拼！ =================
  if (profile.proTactics && oppArmored && !aiArmorActive && !aiInvulnActive && !oppInvuln) {
    const faceBits = steerTowardX(ai.x, opp.x, toFp(4));
    if (absDz <= toFp(36)) {
      if (moveHasGrab(aiCfg.moves.SKILL2) && ai.skill2CooldownFrames === 0 && absDx <= getMoveReachFp(aiCfg.moves.SKILL2)) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (moveHasGrab(aiCfg.moves.SKILL1) && ai.skill1CooldownFrames === 0 && absDx <= getMoveReachFp(aiCfg.moves.SKILL1)) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }
    // 自己也有霸体秘卷/主动霸体技？直接开霸体对顶！
    if (ai.scrollId === 'SUPER_ARMOR' && ai.scrollCooldownFrames === 0 && absDx <= toFp(185)) {
      return faceBits | tapAction(ai, InputBit.SCROLL);
    }
    if ((aiCfg.moves.SKILL2.grantSuperArmorFrames || (moveHasSuperArmor(aiCfg.moves.SKILL2) && absDz <= toFp(36))) && ai.skill2CooldownFrames === 0 && absDx <= toFp(150)) {
      return faceBits | tapAction(ai, InputBit.SKILL2);
    }
    // 无破霸体抓取且无自保霸体：仅在对手处于长时主动霸体且我方双技能都在 CD 时短暂 Z 轴错位，绝不无脑后退丢版边！
    if (opp.scrollArmorFrames > 25 && ai.skill1CooldownFrames > 0 && ai.skill2CooldownFrames > 0 && absDx < toFp(120)) {
      return pickSafeDodgeZ(ai.z, opp.z);
    }
  }

  // ================= 7. 躲避危险弹幕、地面裂痕与敌方驻场 AI 小狗（上忍+） =================
  // 武神在无敌帧或自带霸体时直接顶着普通飞行道具强冲贴脸，不白丢推进节奏！
  if (profile.dodgeHazards && !(profile.proTactics && aiInvulnActive)) {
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

    // 7.15 CK 御剑奥义「四剑诛仙阵」规避与格挡反震（仅在飞剑即将斩击或靠近阵边时闪避/格挡，避免 5 秒全程傻跑白挨打！）
    if (opp.ck && opp.ck.arrayFrames > 0) {
      const arrayDx = Math.abs(ai.x - opp.ck.arrayX);
      const arrayDz = Math.abs(ai.z - opp.ck.arrayZ);
      const inArray = arrayDx <= toFp(160) && arrayDz <= toFp(72);
      if (inArray) {
        const slashImminent = opp.ck.arrayTickFrames <= 6;
        // 格挡角色（尤其奶蛙大肚皮可反震 700 伤 + 16 帧硬直给 CK！）卡飞剑斩击前瞬开格挡白嫖反打！
        if (profile.characterMastery && slashImminent) {
          if (moveHasGuard(aiCfg.moves.SKILL1) && ai.skill1CooldownFrames === 0) {
            return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
          }
          if (moveHasGuard(aiCfg.moves.SKILL2) && ai.skill2CooldownFrames === 0) {
            return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
          }
        }
        // 仅在飞剑即将落斩或已贴近剑阵边缘且对手不在贴身斩杀距离时快速脱阵，其余帧正常进攻压制 CK！
        const nearArrayEdge = arrayDx >= toFp(106) || arrayDz >= toFp(44);
        if ((slashImminent || (nearArrayEdge && absDx > toFp(130))) && !(absDx <= toFp(96) && opp.hp <= 2600)) {
          const outZ = pickSafeDodgeZ(ai.z, opp.ck.arrayZ);
          const outX = ai.x >= opp.ck.arrayX ? InputBit.RIGHT : InputBit.LEFT;
          return outZ | outX;
        }
      }
    }

    // 7.2 敌方高速飞行道具（飞刀/篮球/雪球/口水/小狗冲锋/裂空剑气/太子飞剑）
    for (const p of world.projectiles) {
      if (p.ownerSlot === slot) continue;
      // 武神身披霸体且血量健康时，直接顶着非奥义普通飞行道具前冲抢攻，绝不被小飞刀/雪球吓跑！
      if (profile.proTactics && aiArmorActive && !p.isUltimate && ai.hp > 5000 && absDx < toFp(220)) {
        continue;
      }
      const headingToAi = (ai.x - p.x) * p.facing >= -toFp(18);
      const distX = Math.abs(ai.x - p.x);
      const distZ = Math.abs(ai.z - p.z);
      if (headingToAi && distX < toFp(310) && distZ < p.zHalfWidth + toFp(30)) {
        // 如果有格挡技且在近中距离，宗师+ 可直接格挡白嫖 1 颗豆（奶蛙大肚皮还能反震 700~1400 伤 + 16 帧硬直！）
        const guardDist = ai.ninjaId === 'naiwa_frog' ? toFp(165) : toFp(130);
        if (profile.characterMastery && distX < guardDist) {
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

    // 7.3 霸主+：面对敌方狗狗君驻场 AI 小狗逼近，奶蛙可直接弹肚皮反震召唤者，其余角色主动扫掉或绕开
    if (profile.smartCounterplay || (basicKitMastery && ai.ninjaId === 'naiwa_frog')) {
      const closeMinion = world.minions.find(
        (m) =>
          m.ownerSlot !== slot &&
          Math.abs(m.x - ai.x) < toFp(92) &&
          Math.abs(m.z - ai.z) < toFp(30)
      );
      if (closeMinion) {
        if (
          basicKitMastery &&
          ai.ninjaId === 'naiwa_frog' &&
          ai.skill1CooldownFrames === 0
        ) {
          return steerTowardX(ai.x, closeMinion.x, toFp(4)) | tapAction(ai, InputBit.SKILL1);
        }
        if (profile.smartCounterplay && absDx > toFp(150)) {
          if (!ai.weaponDropped) {
            return steerTowardX(ai.x, closeMinion.x, toFp(6)) | tapAction(ai, InputBit.ATTACK);
          }
          return pickSafeDodgeZ(ai.z, closeMinion.z);
        }
      }
    }
  }

  // ================= 8. 识破无敌/红保/格挡：绝不乱交技能送豆（影级+） =================
  if (profile.smartCounterplay) {
    // 8.1 对手处于真正无敌/红保：
    // 关键博弈：对手替身/起身无敌期间「可以出招但不能被打」，武神绝不贴脸 66px 吃白嫖反击！
    // 无敌剩余 >6 帧时错开 Z 轴并拉开至 170px 诱骗对手无敌起手挥空，无敌剩余 <=6 帧瞬间回正抢先手！
    if (oppInvuln || opp.protectionActive) {
      if (profile.proTactics) {
        const oppMove = opp.currentMove ? oppCfg.moves[opp.currentMove] : undefined;
        const oppBurrowing = opp.state === 'ATTACK' && oppMove?.visualStyle === 'BURROW_HIDE';
        const oppStillLongInvuln =
          opp.state === 'SUBSTITUTION' ||
          opp.invulnFrames > 5 ||
          oppBurrowing ||
          opp.protectionActive;
        if (oppStillLongInvuln) {
          let bits = InputBit.NONE;
          const baitGap =
            oppBurrowing
              ? toFp(165)
              : opp.state === 'KNOCKDOWN'
                ? toFp(118)
                : toFp(142);
          if (absDx < baitGap - toFp(18)) {
            bits |= dx >= 0 ? InputBit.LEFT : InputBit.RIGHT;
          } else if (absDx > baitGap + toFp(26)) {
            bits |= dx >= 0 ? InputBit.RIGHT : InputBit.LEFT;
          }
          // 若对手已起身/替身/无敌招能出招且正对着我，略微错开 Z 轴防吃无敌抢招；倒地则直接对轴压起身！
          if (opp.state !== 'KNOCKDOWN' && absDz < toFp(28)) {
            bits |= pickSafeDodgeZ(ai.z, opp.z);
          } else if (opp.state === 'KNOCKDOWN') {
            bits |= steerTowardZ(ai.z, opp.z, toFp(10));
          }
          return bits;
        }
        // 对手无敌只剩最后 1~14 帧：立刻对轴压近，抢下无敌消失第 1 帧！
        return steerTowardX(ai.x, opp.x, toFp(10)) | steerTowardZ(ai.z, opp.z, toFp(8));
      }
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
  // 武神把对手 9 帧秘卷蓄力（scrollWindupFrames > 0）也视为绝佳抓破绽打断窗口！
  const oppRecovering =
    isOpponentInRecovery(opp, oppCfg) ||
    Boolean(profile.proTactics && opp.scrollWindupFrames > 0);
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
    absDz <= toFp(40) &&
    !oppInvuln &&
    !oppGuarding
  ) {
    return steerTowardX(ai.x, opp.x, toFp(4)) | tapAction(ai, InputBit.SKILL2);
  }

  // 角色专属远距增益技（歪瓜 1 技能外挂）：宗师+ 安全距离直接抽外挂！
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
    const oppNoSub = opp.subCooldownFrames > 30 || opp.chakra < SUB_CHAKRA_COST;

    // 9.1 奥义（3 技能）释放决策（严格遵守 18 秒全局奥义 CD！）
    const ultMove = aiCfg.moves.ULTIMATE;
    const ckNormalUlt = ai.ninjaId === 'ck_sword' && !(ai.ck && ai.ck.swordFormFrames > 0);
    if (
      aiUltReady &&
      !oppGuarding &&
      profile.ultimateChance > 0 &&
      (wideAlignedZ || Boolean(ultMove.grantBerserkFrames))
    ) {
      const ultReach = ultMove.grantBerserkFrames
        ? profile.proTactics && ultMove.hitboxes.length > 0
          ? Math.max(toFp(135), getMoveReachFp(ultMove))
          : toFp(420)
        : aiCfg.id === 'jingen' && profile.proTactics
          ? toFp(182)
          : ckNormalUlt
            ? toFp(182)
            : Math.max(toFp(185), getMoveReachFp(ultMove));
      // 武神绝不在对手手握替身时裸丢伤害奥义（仅纯变身/红眼霸体如狗爹、持久召唤大军如狗狗君、对手无替身、或斩杀线硬灌）！
      const isPureBuffUlt =
        Boolean(ultMove.grantBerserkFrames) &&
        (Boolean(ultMove.grantSuperArmorFrames) ||
          (ultMove.hitboxes.length === 0 &&
            !(ultMove.projectiles && ultMove.projectiles.length > 0)));
      const hasPersistentSummons = Boolean(ultMove.spawnMinions && ultMove.spawnMinions.length > 0);
      const ckSafeNormalWindow =
        !ckNormalUlt ||
        oppRecovering ||
        opp.state === 'HITSTUN' ||
        opp.state === 'AIRBORNE' ||
        opp.bambooTrapFrames > 0 ||
        opp.grabbedByTailFrames > 0;
      const avoidPrinceShield =
        profile.proTactics && oppPrinceShield && !isPureBuffUlt && opp.hp > 4200 && ai.hp > 5200;
      const goodTime =
        ckSafeNormalWindow &&
        !avoidPrinceShield &&
        (profile.proTactics
          ? isPureBuffUlt ||
            (hasPersistentSummons && absDx <= toFp(265)) ||
            (oppNoSub && (oppRecovering || opp.bambooTrapFrames > 0 || opp.grabbedByTailFrames > 0 || absDx <= toFp(250))) ||
            (oppRecovering && absDx <= toFp(195)) ||
            opp.hp <= 4600 ||
            (ai.hp <= 6000 && absDx <= toFp(235))
          : Boolean(ultMove.grantBerserkFrames) ||
            oppRecovering ||
            opp.subCooldownFrames > 45 ||
            opp.chakra < SUB_CHAKRA_COST ||
            opp.hp <= 4000 ||
            ai.hp <= 4400 ||
            profile.rank <= 2);

      if (
        absDx <= ultReach &&
        goodTime &&
        detRoll(world, slot, 83) < profile.ultimateChance
      ) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
    }

    // 9.2 对手开霸体 -> 优先使用抓取技破霸体（宗师+）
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

    // 9.3 奶蛙新版专属博弈：273px 超远长舌吸奶(720回血+破霸体) + 三段魔性大笑回1920血 + 近身大肚皮爆发
    if (basicKitMastery && aiCfg.appearance === 'NAIWA_FROG' && !oppGuarding) {
      if (
        aiUltReady &&
        profile.ultimateChance > 0 &&
        ai.hp <= ai.maxHp * 0.76 &&
        absDx <= toFp(215) &&
        wideAlignedZ &&
        (oppNoSub || oppRecovering || ai.hp <= ai.maxHp * 0.52)
      ) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
      if (
        ai.skill2CooldownFrames === 0 &&
        alignedZ &&
        absDx <= toFp(266) &&
        (ai.hp < ai.maxHp * 0.9 || absDx >= toFp(85) || oppArmored || oppRecovering)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        ai.skill1CooldownFrames === 0 &&
        absDx <= toFp(92) &&
        absDz <= toFp(46) &&
        (opp.state === 'HITSTUN' || oppRecovering || opp.bambooTrapFrames > 0)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }

    // 9.31 耄耋新版专属博弈：仅在真正安全的远距/远端击倒时低头干饭回 1400 血并减 3 秒 1 技/奥义 CD（吃完第42帧立即取消）
    if (basicKitMastery && aiCfg.id === 'maodie') {
      const needsMeal =
        ai.hp <= ai.maxHp - 2600 ||
        (ai.ultimateCooldownFrames >= 180 && ai.chakra >= 3 && ai.hp <= ai.maxHp - 1200);
      const safeToEat =
        !threat.threatening &&
        (absDx >= toFp(320) || (opp.state === 'KNOCKDOWN' && absDx >= toFp(195)));
      if (ai.skill2CooldownFrames === 0 && needsMeal && safeToEat && detRoll(world, slot, 77) < profile.skillAggression) {
        return tapAction(ai, InputBit.SKILL2);
      }
    }

    if (profile.characterMastery && aiCfg.id === 'jingen') {
      const j = ai.jingen;
      const awayBits = dx >= 0 ? InputBit.LEFT : InputBit.RIGHT;
      // 1) 严格 <20% 血量奥义斩杀优先（须校验奥义不在 18 秒冷却中！）
      if (opp.hp * 5 < opp.maxHp && aiUltReady && !oppInvuln && !oppGuarding && absDx <= toFp(172) && absDz <= toFp(56)) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
      // 2) 武神/霸主专属：遭遇近身强攻或迎面飞行道具时，用 2 技 10f 无敌瞬步留影或 8f 无敌换影躲招反打
      if (profile.proTactics) {
        const projNear = world.projectiles.some(
          (p) =>
            p.ownerSlot !== slot &&
            Math.abs(p.z - ai.z) <= toFp(48) &&
            Math.abs(p.x - ai.x) <= toFp(145) &&
            (ai.x - p.x) * p.facing >= -toFp(24)
        );
        if ((threat.threatening && absDx <= toFp(165)) || projNear) {
          if ((j?.life ?? 0) > 0 && (j?.life ?? 0) < 280) {
            return tapAction(ai, InputBit.SKILL2);
          }
          if ((j?.life ?? 0) === 0 && ai.skill2CooldownFrames === 0) {
            return (projNear ? faceBits : awayBits) | tapAction(ai, InputBit.SKILL2);
          }
        }
      }
      // 3) 换影后 1.5s 内立刻近身直出「勾月 → 挑月」快速回豆
      if ((j?.swapFrames ?? 0) > 0 && !oppInvuln && !oppGuarding && absDx <= toFp(150) && absDz <= toFp(42)) {
        return faceBits | tapAction(ai, InputBit.ATTACK);
      }
      // 4) 武神/霸主专属：镜影贴着落单对手且本体较远时主动换影突袭
      if (profile.proTactics && j && j.life > 0 && j.life < 260 && !oppInvuln && !oppGuarding && opp.state !== 'ATTACK') {
        const mirDx = Math.abs(opp.x - j.x);
        const mirDz = Math.abs(opp.z - j.z);
        if (mirDx <= toFp(120) && mirDz <= toFp(48) && absDx >= toFp(140)) {
          return tapAction(ai, InputBit.SKILL2);
        }
      }
      // 5) 三段斩窗口内优先追刀打满；近身有 2 技先留影再双镰夹击，2 技在 CD 时直接霸体三段斩压制！
      if (!oppInvuln && !oppGuarding && absDz <= toFp(52) && absDx <= toFp(170)) {
        if (j?.window && ai.skill1CooldownFrames === 0) {
          return faceBits | tapAction(ai, InputBit.SKILL1);
        }
        if (ai.skill1CooldownFrames === 0 && alignedZ && absDx <= toFp(156)) {
          if ((j?.life ?? 0) > 0) return faceBits | tapAction(ai, InputBit.SKILL1);
          if (ai.skill2CooldownFrames === 0) return faceBits | tapAction(ai, InputBit.SKILL2);
          return faceBits | tapAction(ai, InputBit.SKILL1);
        }
      }
    }

    // 9.33 狗爹（幼年）专属博弈：贴身优先 2 技尾巴抓取起手接 1 技合围；红眼觉醒优先开启；中远距或红眼霸体期放 1 技双狗（避免贴脸 14 帧前摇被打断）
    if (profile.characterMastery && aiCfg.appearance === 'GOUDIE_PUPPY' && !oppGuarding) {
      if (
        aiUltReady &&
        ai.berserkFrames === 0 &&
        profile.ultimateChance > 0 &&
        absDx <= toFp(148) &&
        wideAlignedZ &&
        (oppNoSub || oppRecovering || ai.hp <= 15500) &&
        detRoll(world, slot, 79) < profile.ultimateChance
      ) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
      if (ai.skill2CooldownFrames === 0 && alignedZ && absDx <= toFp(150)) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        ai.skill1CooldownFrames === 0 &&
        absDz <= toFp(68) &&
        absDx <= toFp(370) &&
        (absDx >= toFp(138) || ai.berserkFrames > 0 || oppRecovering || opp.grabbedByTailFrames > 0)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }

    // 9.34 哈哈（幼年）专属博弈：近身优先 2 技破霸体前扑抓（扑空解锁大尾横扫），中远距吐口水减速接追扑
    if (profile.characterMastery && aiCfg.appearance === 'HAHA_PUPPY' && !oppGuarding) {
      if (
        ai.skill2CooldownFrames === 0 &&
        ai.skill2Stage2Frames === 0 &&
        alignedZ &&
        absDx <= toFp(155)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        ai.skill1CooldownFrames === 0 &&
        alignedZ &&
        absDx >= toFp(120) &&
        absDx <= toFp(365)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }

    // 9.35 泰迪专属博弈：适配新版 7.2s/9.8s CD，中距飞竹困敌 + 贴脸遇袭或竹牢困中时精打细算开炸气霸体！
    if (profile.characterMastery && aiCfg.appearance === 'TAIDI_PANDA' && !oppGuarding) {
      if (
        ai.skill1CooldownFrames === 0 &&
        opp.bambooTrapFrames === 0 &&
        alignedZ &&
        absDx >= (profile.proTactics ? toFp(85) : toFp(115)) &&
        absDx <= (profile.proTactics ? toFp(280) : toFp(370)) &&
        detRoll(world, slot, 73) < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
      if (
        ai.skill2CooldownFrames === 0 &&
        ai.scrollArmorFrames <= 12 &&
        absDx <= toFp(138) &&
        absDz <= toFp(52) &&
        (opp.state === 'ATTACK' || opp.bambooTrapFrames > 0 || (ai.skill1CooldownFrames > 0 && absDx <= toFp(116)))
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
    }

    // 9.36 狗爹（成年）专属苍狼刀影博弈：1技约250px折返突袭 → 2技狂岚乱舞贴身爆发 → 满4豆且奥义就绪绕敌画圈锁杀
    if (profile.characterMastery && aiCfg.appearance === 'GOUDIE_ADULT' && !oppGuarding) {
      if (
        aiUltReady &&
        profile.ultimateChance > 0 &&
        absDx <= toFp(305) &&
        absDz <= toFp(78) &&
        (!profile.proTactics || oppNoSub || oppRecovering || opp.state === 'HITSTUN' || opp.state === 'AIRBORNE' || opp.hp <= 4600 || ai.hp <= 6000) &&
        detRoll(world, slot, 89) < profile.ultimateChance
      ) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
      if (
        ai.skill2CooldownFrames === 0 &&
        absDz <= toFp(48) &&
        absDx >= toFp(22) &&
        absDx <= toFp(208) &&
        (oppRecovering || detRoll(world, slot, 91) < profile.skillAggression)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        ai.skill1CooldownFrames === 0 &&
        absDz <= toFp(44) &&
        absDx >= toFp(68) &&
        absDx <= toFp(265) &&
        (oppRecovering || detRoll(world, slot, 93) < profile.skillAggression)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }

    // 9.37 狗爹（太子）专属龙纹3层被动博弈：3层蓄满智能选强化大招/五剑御守(33%减伤)/三道剑痕；环绕飞剑平A中距连射！
    if (profile.characterMastery && aiCfg.appearance === 'GOUDIE_PRINCE' && !oppGuarding) {
      const p = ai.prince;
      const empowered = (p?.charge ?? 0) >= 3;
      const swords = p?.swords ?? 0;
      const ultSafe = !profile.proTactics || oppNoSub || oppRecovering || opp.hp <= (empowered ? 5800 : 4400) || ai.hp <= 5600;
      if (
        aiUltReady &&
        profile.ultimateChance > 0 &&
        ultSafe &&
        absDx <= toFp(empowered ? 245 : 195) &&
        absDz <= toFp(empowered ? 86 : 48) &&
        detRoll(world, slot, 95) < profile.ultimateChance
      ) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
      if (
        empowered &&
        ai.skill1CooldownFrames === 0 &&
        (ai.hp < ai.maxHp * 0.65 || absDx <= toFp(150) || oppArmored)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
      if (
        empowered &&
        ai.skill2CooldownFrames === 0 &&
        absDx >= toFp(65) &&
        absDx <= toFp(370) &&
        absDz <= toFp(88)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        swords > 0 &&
        (p?.swordFireCd ?? 0) === 0 &&
        absDx >= toFp(96) &&
        absDx <= toFp(315) &&
        absDz <= toFp(40)
      ) {
        return faceBits | tapAction(ai, InputBit.ATTACK);
      }
      if (
        ai.skill2CooldownFrames === 0 &&
        absDx >= toFp(72) &&
        absDx <= toFp(335) &&
        absDz <= toFp(44) &&
        (oppRecovering || detRoll(world, slot, 97) < profile.skillAggression)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      if (
        ai.skill1CooldownFrames === 0 &&
        swords === 0 &&
        ((absDx <= toFp(235) && absDz <= toFp(64)) || absDx <= toFp(115)) &&
        (oppRecovering || detRoll(world, slot, 99) < profile.skillAggression)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
    }

    // 9.38 ck设计稿专属双形态博弈：御剑环身 → 远程御剑冲霄 → 零后摇四剑阵 / 手动收剑归鞘切换远程裂空剑气！
    if (profile.characterMastery && aiCfg.appearance === 'CK_SWORD' && !oppGuarding) {
      const ck = ai.ck;
      const inSword = (ck?.swordFormFrames ?? 0) > 0;
      const inArray = (ck?.arrayFrames ?? 0) > 0;
      // 满4豆且奥义就绪、处于御剑态（尚未开四剑阵）：零后摇瞬发四剑诛仙阵！
      if (
        inSword &&
        !inArray &&
        aiUltReady &&
        profile.ultimateChance > 0 &&
        absDx <= toFp(325) &&
        absDz <= toFp(85) &&
        (!profile.proTactics || oppNoSub || oppRecovering || opp.state === 'HITSTUN' || opp.state === 'AIRBORNE' || opp.hp <= 5000 || ai.hp <= 6000) &&
        detRoll(world, slot, 101) < profile.ultimateChance
      ) {
        return faceBits | tapAction(ai, InputBit.ULTIMATE);
      }
      // 御剑态下 2 技能已就绪：中远距离直接高速「御剑冲霄」携巨大剑气突进！
      if (
        inSword &&
        ai.skill2CooldownFrames === 0 &&
        absDz <= toFp(54) &&
        absDx >= toFp(85) &&
        absDx <= toFp(290) &&
        (oppRecovering || detRoll(world, slot, 103) < profile.skillAggression)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
      // 手动随时取消一技能「收剑归鞘」：对手拉远超出御剑冲霄距离且无四剑阵需求时，零后摇收剑准备放远程裂空剑气！
      if (
        inSword &&
        !inArray &&
        !aiUltReady &&
        ai.skill2CooldownFrames === 0 &&
        absDx >= toFp(312) &&
        absDx <= toFp(470) &&
        absDz <= toFp(38)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
      // 常态握剑下优先在合适距离开启 1 技御剑环身（或对手近身突袭时直接 1 技霸体剑环反打）
      if (
        !inSword &&
        ai.skill1CooldownFrames === 0 &&
        (absDx <= toFp(150) || (absDx <= toFp(260) && (aiUltReady || ai.skill2CooldownFrames === 0))) &&
        (oppRecovering || detRoll(world, slot, 105) < profile.skillAggression)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL1);
      }
      // 常态握剑 2 技中远距劈出裂空剑气消耗
      if (
        !inSword &&
        ai.skill2CooldownFrames === 0 &&
        alignedZ &&
        absDx >= toFp(115) &&
        absDx <= toFp(430) &&
        (oppRecovering || detRoll(world, slot, 107) < profile.skillAggression)
      ) {
        return faceBits | tapAction(ai, InputBit.SKILL2);
      }
    }

    // 9.4 强化平A（拾柒捡刀后 / 牢大技能或大招叠加双雷）近中距离直接霸体瞬刺/雷掌起手！
    if (
      (ai.empoweredBasicFrames > 0 || ai.ultEmpoweredBasicFrames > 0) &&
      aiCfg.moves.A_EMPOWERED &&
      absDz <= toFp(ai.ninjaId === 'sikong_thunder' ? 42 : 34) &&
      !oppGuarding &&
      absDx <= getMoveReachFp(aiCfg.moves.A_EMPOWERED) + toFp(ai.ninjaId === 'sikong_thunder' ? 18 : 0)
    ) {
      return faceBits | tapAction(ai, InputBit.ATTACK);
    }

    // 9.45 通用秘卷智能释放（高手 Lv.3+ 按秘卷类型在最佳时机施放；适配 18s 奥义 CD 与防奶蛙格挡反震）
    if (ai.scrollCooldownFrames === 0 && ai.scrollWindupFrames === 0 && profile.rank >= 3) {
      const sRoll = detRoll(world, slot, 67);
      if (
        ai.scrollId === 'CHAKRA_SURGE' &&
        (profile.proTactics
          ? ai.chakra <= 1 ||
            (ai.chakra === 2 && ai.ultimateCooldownFrames <= 180) ||
            (ai.chakra === 3 && ai.ultimateCooldownFrames <= 45 && oppNoSub && absDx <= toFp(240))
          : ai.chakra <= 1 || (ai.chakra === 2 && ai.ultimateCooldownFrames <= 240)) &&
        sRoll < profile.skillAggression
      ) {
        return tapAction(ai, InputBit.SCROLL);
      }
      if (
        ai.scrollId === 'SUPER_ARMOR' &&
        ai.scrollArmorFrames <= 10 &&
        !(oppRecovering && absDx <= toFp(145)) &&
        absDx <= toFp(190) &&
        absDz <= toFp(48) &&
        sRoll < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SCROLL);
      }
      if (
        !oppGuarding &&
        ai.scrollId === 'CYCLONE' &&
        absDx <= toFp(125) &&
        absDz <= toFp(50) &&
        sRoll < profile.skillAggression
      ) {
        return tapAction(ai, InputBit.SCROLL);
      }
      if (
        !oppGuarding &&
        ai.scrollId === 'LIGHTNING_STRIKE' &&
        absDx >= toFp(75) &&
        absDx <= toFp(320) &&
        absDz <= toFp(52) &&
        sRoll < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SCROLL);
      }
      if (
        !oppGuarding &&
        (ai.scrollId === 'FROST_SNOW' || ai.scrollId === 'WIND_VORTEX') &&
        absDx >= toFp(70) &&
        absDx <= toFp(235) &&
        absDz <= toFp(48) &&
        sRoll < profile.skillAggression
      ) {
        return faceBits | tapAction(ai, InputBit.SCROLL);
      }
    }

    // 9.5 主动 1/2 技能起手与中距离摸奖（按角色技能射程与 SKILL_LINK 链路自动适配！）
    const s1 = aiCfg.moves.SKILL1;
    const s2 = aiCfg.moves.SKILL2;
    const goudieRawPointBlankS1 =
      profile.characterMastery &&
      aiCfg.appearance === 'GOUDIE_PUPPY' &&
      absDx < toFp(125) &&
      !oppRecovering &&
      ai.berserkFrames === 0 &&
      opp.grabbedByTailFrames === 0;
    const s1Ready =
      ai.skill1CooldownFrames === 0 &&
      !moveHasGuard(s1) &&
      !s1.randomCheatEffect &&
      !(ai.ck && ai.ck.swordFormFrames > 0) &&
      !goudieRawPointBlankS1;
    const s2Ready =
      ai.skill2CooldownFrames === 0 &&
      !moveHasGuard(s2) &&
      !(profile.characterMastery && aiCfg.id === 'jingen' && (ai.jingen?.life ?? 0) > 0);
    const s1Reach = getMoveReachFp(s1);
    const s2Reach = getMoveReachFp(s2);
    const aggRoll = detRoll(world, slot, 47);

    if (alignedZ && !oppGuarding && (oppRecovering || justSubbedPunish || aggRoll < profile.skillAggression)) {
      // 优先选择当前距离最契合的技能（远程先丢远程技，中近程用突进/抓取技）
      const s1Matches = s1Ready && absDx <= s1Reach && (absDx >= toFp(75) || oppRecovering || justSubbedPunish || s1.projectiles === undefined);
      const s2Matches = s2Ready && absDx <= s2Reach && (absDx >= toFp(60) || oppRecovering || justSubbedPunish || s2.projectiles === undefined);

      if (s1Matches && s2Matches) {
        // 武神按帧数优势与距离选最优起手技：近身优先霸体/快起手，中远距优先弹幕或连携起手！
        if (profile.proTactics) {
          const s1Armor = moveHasSuperArmor(s1);
          const s2Armor = moveHasSuperArmor(s2);
          if (absDx <= toFp(155) && s2Armor && !s1Armor) {
            return faceBits | tapAction(ai, InputBit.SKILL2);
          }
          if (absDx <= toFp(155) && s1Armor && !s2Armor) {
            return faceBits | tapAction(ai, InputBit.SKILL1);
          }
          const s1Fast = getMoveFirstHitFrame(s1);
          const s2Fast = getMoveFirstHitFrame(s2);
          if (absDx <= toFp(122) && Math.abs(s1Fast - s2Fast) >= 3) {
            return faceBits | tapAction(ai, s2Fast < s1Fast ? InputBit.SKILL2 : InputBit.SKILL1);
          }
          const chain = chains[ai.ninjaId];
          if (chain) {
            const preferS2ForChain = chain.to === 'SKILL1';
            return faceBits | tapAction(ai, preferS2ForChain ? InputBit.SKILL2 : InputBit.SKILL1);
          }
        }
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

  // ================= 10. 2.5D 立回走位（暗部+ 具备主动错位拉扯骗技能；武神拥有职业级 Z 轴骗招立回！） =================
  let moveBits = InputBit.NONE;

  // 处于版边劣势时，高阶 AI 尝试斜向绕出角落
  const nearLeftWall = ai.x < ARENA_MIN_X + toFp(90);
  const nearRightWall = ai.x > ARENA_MAX_X - toFp(90);
  if (profile.smartCounterplay && (nearLeftWall || nearRightWall) && absDx < toFp(130)) {
    moveBits |= pickSafeDodgeZ(ai.z, opp.z);
    moveBits |= nearLeftWall ? InputBit.RIGHT : InputBit.LEFT;
    return moveBits;
  }

  // 武神主动立回与抓空招确反（Footsies）：
  // 1) 若对手正在挥空或收招，直接直线强冲贴脸抓后摇！
  // 2) 双技能都进入 CD 且无强化平A时，仅做极短周期的斜向骗招错位（10/44 帧），其余时间保持高压贴脸平A压制与回豆！
  const bothSkillsOnCd = ai.skill1CooldownFrames > 0 && ai.skill2CooldownFrames > 0;
  const oppHasSkillThreat = opp.skill1CooldownFrames === 0 || opp.skill2CooldownFrames === 0;
  if (
    profile.proTactics &&
    !oppRecovering &&
    !justSubbedPunish &&
    ai.empoweredBasicFrames === 0 &&
    ai.scrollArmorFrames === 0 &&
    bothSkillsOnCd &&
    oppHasSkillThreat &&
    opp.state !== 'HITSTUN' &&
    opp.state !== 'AIRBORNE' &&
    absDx > toFp(120) &&
    absDx < toFp(215) &&
    (f + slot * 31) % 44 < 10
  ) {
    if (absDz < toFp(36)) {
      moveBits |= pickSafeDodgeZ(ai.z, opp.z);
    }
    moveBits |= steerTowardX(ai.x, opp.x, toFp(16));
    return moveBits;
  }

  // 宗师~魔王立回骗招：当两个技能都在 CD 且距离危险时，做短周期斜向错位拉扯（武神跳过该被动后撤，改用贴脸平A压制回豆！）
  const footsieWeave =
    profile.characterMastery &&
    !profile.proTactics &&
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

  // 默认积极对轴靠近（武神更紧的 Z 轴锁定与贴身压制距，先手率拉满！）
  const desiredCloseRange = profile.rank <= 1 ? toFp(110) : profile.proTactics ? toFp(54) : toFp(78);
  const zTol = profile.proTactics ? toFp(8) : toFp(14);
  if (absDz > zTol) {
    moveBits |= steerTowardZ(ai.z, opp.z, zTol);
  }
  if (absDx > desiredCloseRange) {
    moveBits |= steerTowardX(ai.x, opp.x, toFp(12));
  } else if (absDx < toFp(48) && profile.rank <= 2 && f % 70 < 14) {
    moveBits |= dx >= 0 ? InputBit.LEFT : InputBit.RIGHT;
  }

  return moveBits;
}
