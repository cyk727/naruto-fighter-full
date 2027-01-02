import {
  ARENA_MAX_X,
  ARENA_MAX_Z,
  ARENA_MIN_X,
  ARENA_MIN_Z,
  FIXED_FPS,
  KNOCKDOWN_BASE_FRAMES,
  MAX_CHAKRA,
  PROTECTION_DAMAGE_THRESHOLD,
  PROTECTION_DECAY_DELAY_FRAMES,
  PROTECTION_INVULN_FRAMES,
  PROTECTION_OVERFLOW_DAMAGE_PCT,
  toFp,
  ULTIMATE_KO_CHAKRA_GAIN,
  YELLOW_PROTECTION_DAMAGE_THRESHOLD,
} from './constants';
import {
  applyNaiwaBellyReflect,
  hasSuperArmor,
  isFighterGuarding,
  isFighterInvulnerable,
} from './combat';
import { clampInt } from './physics';
import type { CkSwordState, FighterEntity, NinjaConfig, WorldState } from './types';

/** 一技能·御剑环身持续 7.0 秒（420 帧），期间 4 柄灵剑环绕四周并解锁御剑二技能与无后摇四剑阵 */
export const CK_SWORD_FORM_FRAMES = 7 * FIXED_FPS;
/** 环绕飞剑贴身剑气刮伤周期（帧） */
export const CK_ORBIT_TICK_INTERVAL = 26;
/** 御剑奥义·四剑诛仙阵持续 5.0 秒（300 帧） */
export const CK_ARRAY_DURATION_FRAMES = 5 * FIXED_FPS;
/** 四剑剑阵每把灵剑飞斩间隔（帧） */
export const CK_ARRAY_TICK_INTERVAL = 22;
/** 四剑剑阵每剑基础伤害 */
export const CK_ARRAY_SWORD_DMG = 420;

export function createCkState(): CkSwordState {
  return {
    swordFormFrames: 0,
    swordFormPaid: false,
    orbitTickFrames: 0,
    arrayFrames: 0,
    arrayX: 0,
    arrayZ: 0,
    arrayTickFrames: 0,
    arraySwordIdx: 0,
  };
}

export function activateSwordForm(world: WorldState, fighter: FighterEntity): void {
  const ck = fighter.ck;
  if (!ck) return;
  ck.swordFormFrames = CK_SWORD_FORM_FRAMES;
  ck.swordFormPaid = false;
  ck.orbitTickFrames = 14;
  world.events.push({
    type: 'CK_STANCE',
    slot: fighter.slot,
    mode: 'SWORD_FORM',
    x: fighter.x,
    z: fighter.z,
  });
}

/** 手动随时取消一技能「御剑环身」：立刻收剑归鞘回到常态握剑，零后摇且不重置技能冷却 */
export function cancelSwordForm(world: WorldState, fighter: FighterEntity): void {
  const ck = fighter.ck;
  if (!ck || ck.swordFormFrames <= 0) return;
  ck.swordFormFrames = 0;
  ck.orbitTickFrames = 0;
  fighter.state = 'IDLE';
  fighter.stateFrame = 0;
  fighter.currentMove = null;
  fighter.moveHitIds = [];
  fighter.bufferedMove = null;
  fighter.bufferedFacing = 0;
  fighter.linkedSkill = false;
  world.events.push({
    type: 'CK_STANCE',
    slot: fighter.slot,
    mode: 'SHEATHE',
    x: fighter.x,
    z: fighter.z,
  });
}

/**
 * 御剑态奥义·四剑诛仙阵（无后摇瞬发！分出四把灵剑组成剑阵持续追击打击，本体可立刻继续行动）
 */
export function castSwordArrayUltimate(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  chakraCost: number
): void {
  const ck = fighter.ck;
  if (!ck) return;
  fighter.chakra = Math.max(0, fighter.chakra - chakraCost);
  // 零后摇：无论从待机、移动还是普攻/技能取消窗触发，立刻恢复自由可操作状态！
  fighter.state = 'IDLE';
  fighter.stateFrame = 0;
  fighter.currentMove = null;
  fighter.moveHitIds = [];
  fighter.bufferedMove = null;
  fighter.bufferedFacing = 0;
  fighter.linkedSkill = false;
  fighter.invulnFrames = Math.max(fighter.invulnFrames, 14);

  // 剑阵锁定在对手身周（距施法者最多 340px 内），并续满御剑光环
  const dx = clampInt(opponent.x - fighter.x, -toFp(340), toFp(340));
  ck.arrayX = clampInt(fighter.x + dx, ARENA_MIN_X, ARENA_MAX_X);
  ck.arrayZ = clampInt(opponent.z, ARENA_MIN_Z, ARENA_MAX_Z);
  ck.arrayFrames = CK_ARRAY_DURATION_FRAMES;
  ck.arrayTickFrames = 7;
  ck.arraySwordIdx = 0;
  ck.swordFormFrames = Math.max(ck.swordFormFrames, 5 * FIXED_FPS);

  world.events.push({
    type: 'ULTIMATE_CAST',
    slot: fighter.slot,
    moveName: '奥义·四剑诛仙阵',
  });
  world.events.push({
    type: 'CK_STANCE',
    slot: fighter.slot,
    mode: 'SWORD_ARRAY',
    x: ck.arrayX,
    z: ck.arrayZ,
  });
}

/**
 * 每帧推进 CK 御剑环绕伤害与四剑剑阵持续打击（完全确定性，参与回滚与哈希）
 */
export function tickCkSword(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  opponentCfg: NinjaConfig
): void {
  const ck = fighter.ck;
  if (!ck) return;

  if (fighter.state === 'KO') {
    ck.swordFormFrames = 0;
    ck.arrayFrames = 0;
    return;
  }

  // 1. 御剑环身持续计时 + 贴身护体飞剑刮伤
  if (ck.swordFormFrames > 0) {
    ck.swordFormFrames -= 1;
    if (ck.orbitTickFrames > 0) ck.orbitTickFrames -= 1;

    if (
      ck.orbitTickFrames === 0 &&
      world.winnerSlot === null &&
      !world.roundTransitionFrames &&
      opponent.state !== 'KO' &&
      !isFighterInvulnerable(opponent, opponentCfg) &&
      !isFighterGuarding(opponent, opponentCfg) &&
      opponent.y <= toFp(88) &&
      Math.abs(opponent.x - fighter.x) <= toFp(84) &&
      Math.abs(opponent.z - fighter.z) <= toFp(40)
    ) {
      ck.orbitTickFrames = CK_ORBIT_TICK_INTERVAL;
      const armored = hasSuperArmor(opponent, opponentCfg);
      const dmg = armored ? 95 : 126;
      opponent.hp = Math.max(0, opponent.hp - dmg);
      // 一技能（剑环起手 + 环绕飞剑）共享单次最多获得 1 颗奥义豆上限
      if (!ck.swordFormPaid) {
        ck.swordFormPaid = true;
        fighter.chakra = Math.min(MAX_CHAKRA, fighter.chakra + 1);
      }
      world.events.push({
        type: 'HIT',
        attackerSlot: fighter.slot,
        defenderSlot: opponent.slot,
        x: opponent.x,
        z: opponent.z,
        y: opponent.y + toFp(48),
        damage: dmg,
        comboCount: 0,
        isAir: opponent.y > 0,
        isUltimate: false,
        blockedByArmor: armored,
      });
      if (opponent.hp <= 0) {
        opponent.state = 'KO';
        opponent.stateFrame = 0;
        opponent.currentMove = null;
        return;
      }
    }
  }

  // 2. 御剑奥义·四剑诛仙阵：4 把灵剑缓慢追踪对手并轮流持续飞斩
  if (ck.arrayFrames > 0) {
    ck.arrayFrames -= 1;
    if (ck.arrayTickFrames > 0) ck.arrayTickFrames -= 1;

    if (world.winnerSlot === null && !world.roundTransitionFrames && opponent.state !== 'KO') {
      // 剑阵缓慢追随对手（可被高速冲刺或替身拉开躲避，但在阵内会持续挨斩）
      const trackDx = opponent.x - ck.arrayX;
      const trackDz = opponent.z - ck.arrayZ;
      ck.arrayX = clampInt(
        ck.arrayX + clampInt(trackDx, -toFp(2.8), toFp(2.8)),
        ARENA_MIN_X,
        ARENA_MAX_X
      );
      ck.arrayZ = clampInt(
        ck.arrayZ + clampInt(trackDz, -toFp(2.0), toFp(2.0)),
        ARENA_MIN_Z,
        ARENA_MAX_Z
      );

      if (ck.arrayTickFrames === 0) {
        ck.arrayTickFrames = CK_ARRAY_TICK_INTERVAL;
        ck.arraySwordIdx = (ck.arraySwordIdx + 1) % 4;

        const inZone =
          opponent.y <= toFp(148) &&
          Math.abs(opponent.x - ck.arrayX) <= toFp(154) &&
          Math.abs(opponent.z - ck.arrayZ) <= toFp(68);

        if (inZone && !isFighterInvulnerable(opponent, opponentCfg)) {
          if (isFighterGuarding(opponent, opponentCfg)) {
            if (!opponent.moveGrantedGuardChakra) {
              opponent.chakra = Math.min(MAX_CHAKRA, opponent.chakra + 1);
              opponent.moveGrantedGuardChakra = true;
              if (opponent.ninjaId === 'maodie' && opponent.currentMove === 'SKILL2') {
                opponent.stateFrame = 16;
                if (fighter.x !== opponent.x) opponent.facing = fighter.x > opponent.x ? 1 : -1;
              }
              applyNaiwaBellyReflect(world, opponent, fighter, CK_ARRAY_SWORD_DMG, true);
            }
            world.events.push({
              type: 'GUARD_SUCCESS',
              slot: opponent.slot,
              x: opponent.x,
              z: opponent.z,
              y: opponent.y + toFp(48),
            });
          } else {
            const armored = hasSuperArmor(opponent, opponentCfg);
            const rawDmg = armored ? Math.trunc((CK_ARRAY_SWORD_DMG * 75) / 100) : CK_ARRAY_SWORD_DMG;
            const prevProt = opponent.protectionDamage;
            const crossesProt = !armored && prevProt + rawDmg >= PROTECTION_DAMAGE_THRESHOLD;
            let dmg = rawDmg;
            if (crossesProt) {
              const room = Math.max(0, PROTECTION_DAMAGE_THRESHOLD - prevProt);
              const overflow = Math.max(0, rawDmg - room);
              dmg = Math.max(1, room + Math.trunc((overflow * PROTECTION_OVERFLOW_DAMAGE_PCT) / 100));
            }
            const prevHp = opponent.hp;
            opponent.hp = Math.max(0, opponent.hp - dmg);
            world.events.push({
              type: 'HIT',
              attackerSlot: fighter.slot,
              defenderSlot: opponent.slot,
              x: opponent.x,
              z: opponent.z,
              y: opponent.y + toFp(54),
              damage: dmg,
              comboCount: armored ? 0 : Math.max(1, opponent.comboCount),
              isAir: opponent.y > 0,
              isUltimate: true,
              blockedByArmor: armored,
            });

            if (opponent.hp <= 0) {
              if (prevHp > 0) {
                fighter.chakra = Math.min(MAX_CHAKRA, fighter.chakra + ULTIMATE_KO_CHAKRA_GAIN);
              }
              opponent.state = 'KO';
              opponent.stateFrame = 0;
              opponent.currentMove = null;
              opponent.vx = fighter.facing * toFp(5);
              opponent.vy = toFp(8);
              return;
            }

            if (!armored) {
              opponent.comboDamage += dmg;
              opponent.protectionDamage += dmg;
              opponent.protectionHits += 1;
              opponent.protectionHoldFrames = PROTECTION_DECAY_DELAY_FRAMES;
              if (crossesProt || opponent.protectionDamage >= PROTECTION_DAMAGE_THRESHOLD) {
                opponent.protectionActive = true;
                opponent.invulnFrames = PROTECTION_INVULN_FRAMES;
                opponent.grabbedByTailFrames = 0;
                opponent.bambooTrapFrames = 0;
                opponent.chakra = Math.min(MAX_CHAKRA, opponent.chakra + 1);
                opponent.currentMove = null;
                opponent.bufferedMove = null;
                opponent.vx = (opponent.x >= ck.arrayX ? 1 : -1) * toFp(6);
                if (opponent.y > 0) {
                  opponent.state = 'AIRBORNE';
                  opponent.stateFrame = 0;
                  opponent.vy = toFp(6);
                } else {
                  opponent.state = 'KNOCKDOWN';
                  opponent.stateFrame = 0;
                  opponent.knockdownFrames = KNOCKDOWN_BASE_FRAMES;
                  opponent.vy = 0;
                }
                world.events.push({
                  type: 'PROTECTION_TRIGGERED',
                  slot: opponent.slot,
                  x: opponent.x,
                  z: opponent.z,
                  y: opponent.y + toFp(60),
                });
              } else {
                if (
                  prevProt < YELLOW_PROTECTION_DAMAGE_THRESHOLD &&
                  opponent.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD
                ) {
                  world.events.push({
                    type: 'YELLOW_PROTECTION_TRIGGERED',
                    slot: opponent.slot,
                    x: opponent.x,
                    z: opponent.z,
                    y: opponent.y + toFp(60),
                  });
                }
                if (opponent.state === 'IDLE' || opponent.state === 'MOVE' || (opponent.state === 'ATTACK' && opponent.currentMove !== 'ULTIMATE')) {
                  opponent.state = 'HITSTUN';
                  opponent.stateFrame = 0;
                  opponent.hitstunFrames = 12;
                  opponent.currentMove = null;
                  opponent.bufferedMove = null;
                  opponent.vx = (opponent.x >= ck.arrayX ? -1 : 1) * toFp(2.0);
                  opponent.vz = 0;
                }
              }
            }
          }
        }
      }
    }
  }
}
