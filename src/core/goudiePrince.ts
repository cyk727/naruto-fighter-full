import { FIXED_FPS, toFp } from './constants';
import type { FighterEntity, GoudiePrinceState, MoveSlot, WorldState } from './types';

/** 1 技能环绕飞剑最长存续 10 秒 */
export const PRINCE_SWORD_DURATION_FRAMES = 10 * FIXED_FPS;
/** 强化 1 技能额外防御护盾持续 6.0 秒（减伤 33%） */
export const PRINCE_DEFENSE_DURATION_FRAMES = 6 * FIXED_FPS;
/** 强化 1 技能防御减伤后保留百分比（67% = 减伤 33%） */
export const PRINCE_DEFENSE_TAKEN_PCT = 67;

export function createPrinceState(): GoudiePrinceState {
  return {
    charge: 0,
    swords: 0,
    swordTimer: 0,
    swordFireCd: 0,
    defenseFrames: 0,
    empoweredCast: false,
  };
}

/**
 * 狗爹（太子）被动核心：
 * - 每使用 1 次技能（1技 / 2技 / 3技）积累 1 层龙纹充能（0 → 1 → 2 → 3）
 * - 蓄满 3 层后，下一次释放任意技能将消耗全部 3 层，自动转为【强化版】：
 *   - 强化 1 技：3 把剑变成 5 把，并获得 6.5 秒皇室防御护盾（减伤 35%）
 *   - 强化 2 技：1 道剑痕变为 3 道（覆盖上中下三路 Z 轴）
 *   - 强化 3 技：分出 2 个分身一起进行 3 技能抓取与拔剑终结！
 */
export function resolvePrinceSkillSlot(
  world: WorldState,
  fighter: FighterEntity,
  slot: MoveSlot
): MoveSlot {
  const p = fighter.prince;
  if (!p) return slot;
  const isSkill = slot === 'SKILL1' || slot === 'SKILL2' || slot === 'ULTIMATE';
  if (!isSkill) {
    p.empoweredCast = false;
    return slot;
  }

  if (p.charge >= 3) {
    p.charge = 0;
    p.empoweredCast = true;
    const kind = slot === 'SKILL1' ? 'S1' : slot === 'SKILL2' ? 'S2' : 'ULT';
    world.events.push({ type: 'PRINCE_EMPOWER', slot: fighter.slot, kind, x: fighter.x, z: fighter.z });
    if (slot === 'SKILL1') {
      p.swords = 5;
      p.swordTimer = PRINCE_SWORD_DURATION_FRAMES;
      p.defenseFrames = Math.max(p.defenseFrames, PRINCE_DEFENSE_DURATION_FRAMES);
      return 'SKILL1_B';
    }
    if (slot === 'SKILL2') {
      return 'SKILL2_B';
    }
    return 'ULTIMATE';
  }

  p.empoweredCast = false;
  p.charge = Math.min(3, p.charge + 1);
  if (slot === 'SKILL1') {
    p.swords = Math.max(p.swords, 3);
    p.swordTimer = PRINCE_SWORD_DURATION_FRAMES;
  }
  if (p.charge === 3) {
    world.events.push({ type: 'PRINCE_EMPOWER', slot: fighter.slot, kind: 'READY', x: fighter.x, z: fighter.z });
  }
  return slot;
}

/**
 * 1 技能效果：环绕飞剑存在时，每次点按平A发射 1 把御剑直射前方敌人！
 */
export function tryFirePrinceSword(world: WorldState, fighter: FighterEntity): void {
  const p = fighter.prince;
  if (!p || p.swords <= 0 || p.swordFireCd > 0) return;

  p.swords -= 1;
  p.swordFireCd = 9;
  const empowered = p.defenseFrames > 0;
  const offsetZ = p.swords % 2 === 0 ? 0 : p.swords % 4 === 1 ? -14 : 14;
  world.projectiles.push({
    id: world.nextEntityId++,
    ownerSlot: fighter.slot,
    kind: 'PRINCE_SWORD',
    x: fighter.x + fighter.facing * toFp(48),
    z: fighter.z + toFp(offsetZ),
    y: fighter.y + toFp(36),
    vx: fighter.facing * toFp(17.0),
    width: toFp(78),
    height: toFp(50),
    zHalfWidth: toFp(38),
    facing: fighter.facing,
    remainingFrames: 36,
    hitsRemaining: 1,
    hitIntervalFrames: 8,
    hitCooldownFrames: 0,
    damage: empowered ? 660 : 580,
    hitstunFrames: 21,
    hitstopFrames: 3,
    knockbackX: toFp(3.8),
    launchY: toFp(2.5),
    hitsGrounded: true,
    forceKnockdown: false,
    chakraGain: 0,
    grantedChakra: true,
    isWeaponThrow: false,
    isUltimate: false,
    hasHitAnyTarget: false,
    applySlowFrames: 0,
    applyTrapFrames: 0,
  });
}

export function tickPrinceState(fighter: FighterEntity): void {
  const p = fighter.prince;
  if (!p) return;
  if (fighter.state === 'KO') {
    p.swords = 0;
    p.swordTimer = 0;
    p.defenseFrames = 0;
    p.empoweredCast = false;
    return;
  }
  if (p.swordFireCd > 0) p.swordFireCd -= 1;
  if (p.swordTimer > 0) {
    p.swordTimer -= 1;
    if (p.swordTimer === 0) p.swords = 0;
  }
  if (p.defenseFrames > 0) p.defenseFrames -= 1;
  if (fighter.state !== 'ATTACK') p.empoweredCast = false;
}
