import {
  BERSERK_DAMAGE_PCT,
  KNOCKDOWN_BASE_FRAMES,
  MAX_CHAKRA,
  PROTECTION_DAMAGE_THRESHOLD,
  PROTECTION_HIT_THRESHOLD,
  PROTECTION_INVULN_FRAMES,
  toFp,
} from './constants';
import { boxesOverlap3D } from './physics';
import type {
  Box3D,
  FighterEntity,
  HitboxDef,
  MoveDef,
  NinjaConfig,
  ProjectileEntity,
  WorldState,
} from './types';

export function getFighterHurtbox(fighter: FighterEntity, config: NinjaConfig): Box3D {
  const halfW = toFp(config.hurtbox.width / 2);
  const zHalf = toFp(config.hurtbox.zHalfWidth);
  const heightPx = fighter.state === 'KNOCKDOWN' ? 28 : config.hurtbox.height;
  return {
    minX: fighter.x - halfW,
    maxX: fighter.x + halfW,
    minY: fighter.y,
    maxY: fighter.y + toFp(heightPx),
    minZ: fighter.z - zHalf,
    maxZ: fighter.z + zHalf,
  };
}

export function getMoveHitbox3D(fighter: FighterEntity, hb: HitboxDef): Box3D {
  const centerX = fighter.x + fighter.facing * toFp(hb.offsetX);
  const halfW = toFp(hb.width / 2);
  const minY = fighter.y + toFp(hb.offsetY);
  const zHalf = toFp(hb.zHalfWidth);
  return {
    minX: centerX - halfW,
    maxX: centerX + halfW,
    minY,
    maxY: minY + toFp(hb.height),
    minZ: fighter.z - zHalf,
    maxZ: fighter.z + zHalf,
  };
}

export function getProjectileHitbox3D(proj: ProjectileEntity): Box3D {
  const halfW = Math.trunc(proj.width / 2);
  return {
    minX: proj.x - halfW,
    maxX: proj.x + halfW,
    minY: proj.y,
    maxY: proj.y + proj.height,
    minZ: proj.z - proj.zHalfWidth,
    maxZ: proj.z + proj.zHalfWidth,
  };
}

export function isFighterInWindow(
  fighter: FighterEntity,
  move: MoveDef | null,
  window: { startFrame: number; endFrame: number } | undefined
): boolean {
  if (fighter.state !== 'ATTACK' || !move || !window) return false;
  return fighter.stateFrame >= window.startFrame && fighter.stateFrame <= window.endFrame;
}

export function isFighterInvulnerable(fighter: FighterEntity, config: NinjaConfig): boolean {
  if (fighter.invulnFrames > 0 || fighter.protectionActive || fighter.state === 'KO') {
    return true;
  }
  if (fighter.state === 'ATTACK' && fighter.currentMove) {
    const move = config.moves[fighter.currentMove];
    if (move && isFighterInWindow(fighter, move, move.invulnWindow)) {
      return true;
    }
  }
  return false;
}

export function hasSuperArmor(fighter: FighterEntity, config: NinjaConfig): boolean {
  if (fighter.state === 'ATTACK' && fighter.currentMove) {
    // 红眼狂暴期间攻击附带霸体
    if (fighter.berserkFrames > 0) return true;
    const move = config.moves[fighter.currentMove];
    return move ? isFighterInWindow(fighter, move, move.superArmorWindow) : false;
  }
  return false;
}

interface HitPayload {
  damage: number;
  hitstunFrames: number;
  hitstopFrames: number;
  knockbackX: number;
  launchY: number;
  hitsGrounded: boolean;
  forceKnockdown: boolean;
  isGrab: boolean;
  applySlowFrames: number;
  chakraGain: number;
  attackerFacing: 1 | -1;
  isUltimate: boolean;
}

function applyHitToDefender(
  world: WorldState,
  attacker: FighterEntity,
  defender: FighterEntity,
  defenderConfig: NinjaConfig,
  payload: HitPayload,
  grantChakra: boolean
): void {
  // 抓取技（如狗爹 2 技能尾巴缠绕）可无视普通霸体
  const armored = payload.isGrab ? false : hasSuperArmor(defender, defenderConfig);

  // 连击伤害补正（每多 1 Hit 衰减 7%，保底 45%）+ 红眼狂暴增伤
  const nextCombo = armored ? defender.comboCount : defender.comboCount + 1;
  const scalePct = Math.max(45, 100 - Math.max(0, nextCombo - 1) * 7);
  const armorPct = armored ? 75 : 100;
  const berserkPct = attacker.berserkFrames > 0 ? BERSERK_DAMAGE_PCT : 100;
  const finalDamage = Math.max(
    1,
    Math.trunc((payload.damage * scalePct * armorPct * berserkPct) / 1000000)
  );

  defender.hp = Math.max(0, defender.hp - finalDamage);
  // Short beats for jabs, heavier accents for launches and finishers.
  const stop = payload.isUltimate ? Math.min(6,payload.hitstopFrames)
    : payload.hitstopFrames <= 4 ? Math.min(2,payload.hitstopFrames) : Math.min(4,payload.hitstopFrames);
  world.hitstopFrames = Math.max(world.hitstopFrames, stop);

  if (grantChakra && payload.chakraGain > 0) {
    attacker.chakra = Math.min(MAX_CHAKRA, attacker.chakra + payload.chakraGain);
  }
  if (payload.applySlowFrames > 0) {
    defender.slowFrames = Math.max(defender.slowFrames, payload.applySlowFrames);
  }

  // 受击积攒奥义豆（累计受损跨过阈值时可补豆，这里简化为触发红保奖励 1 豆）
  world.events.push({
    type: 'HIT',
    attackerSlot: attacker.slot,
    defenderSlot: defender.slot,
    x: defender.x,
    z: defender.z,
    y: defender.y + toFp(52),
    damage: finalDamage,
    comboCount: armored ? 0 : nextCombo,
    isAir: defender.y > 0 || payload.launchY > 0,
    isUltimate: payload.isUltimate,
    blockedByArmor: armored,
  });

  if (defender.hp <= 0) {
    defender.state = 'KO';
    defender.stateFrame = 0;
    defender.currentMove = null;
    defender.vx = payload.attackerFacing * toFp(6);
    defender.vy = toFp(9);
    world.winnerSlot = attacker.slot;
    world.events.push({ type: 'KO', winnerSlot: attacker.slot });
    return;
  }

  if (armored) {
    return;
  }

  // 更新连击计数与防无限连保护检查
  defender.comboCount = nextCombo;
  defender.comboDamage += finalDamage;
  defender.currentMove = null;
  defender.bufferedMove = null;
  defender.facing = (payload.attackerFacing * -1) as 1 | -1;

  const hitProtection =
    defender.comboDamage >= PROTECTION_DAMAGE_THRESHOLD ||
    defender.comboCount >= PROTECTION_HIT_THRESHOLD;

  if (hitProtection && !payload.isUltimate) {
    defender.protectionActive = true;
    defender.invulnFrames = PROTECTION_INVULN_FRAMES;
    defender.chakra = Math.min(MAX_CHAKRA, defender.chakra + 1);
    defender.vx = payload.attackerFacing * toFp(7);
    if (defender.y > 0 || payload.launchY > 0) {
      defender.state = 'AIRBORNE';
      defender.stateFrame = 0;
      defender.vy = toFp(6);
    } else {
      defender.state = 'KNOCKDOWN';
      defender.stateFrame = 0;
      defender.knockdownFrames = KNOCKDOWN_BASE_FRAMES;
      defender.vy = 0;
    }
    world.events.push({
      type: 'PROTECTION_TRIGGERED',
      slot: defender.slot,
      x: defender.x,
      z: defender.z,
      y: defender.y + toFp(60),
    });
    return;
  }

  // 正常受击：尾巴抓取缠绕 / 击飞浮空 / 倒地 / 平地硬直
  if (payload.isGrab) {
    defender.vx = 0;
    defender.vz = 0;
    defender.vy = 0;
    defender.y = 0;
    defender.state = 'HITSTUN';
    defender.stateFrame = 0;
    defender.hitstunFrames = payload.hitstunFrames;
    defender.grabbedByTailFrames = payload.hitstunFrames;
    world.events.push({
      type: 'TAIL_GRAB_HIT',
      attackerSlot: attacker.slot,
      defenderSlot: defender.slot,
      x: defender.x,
      z: defender.z,
    });
    return;
  }

  defender.vx = payload.attackerFacing * toFp(payload.knockbackX);
  defender.vz = 0;

  if (payload.launchY > 0 || defender.y > 0) {
    defender.state = 'AIRBORNE';
    defender.stateFrame = 0;
    defender.airHitsTaken += 1;
    // 浮空高度随受击次数衰减，防止无限浮空
    const launchScale = Math.max(55, 100 - (defender.airHitsTaken - 1) * 9);
    const baseLaunch = payload.launchY > 0 ? payload.launchY : 7.5;
    defender.vy = Math.trunc((toFp(baseLaunch) * launchScale) / 100);
  } else if (payload.forceKnockdown) {
    defender.state = 'KNOCKDOWN';
    defender.stateFrame = 0;
    defender.knockdownFrames = KNOCKDOWN_BASE_FRAMES;
    defender.vy = 0;
  } else {
    defender.state = 'HITSTUN';
    defender.stateFrame = 0;
    defender.hitstunFrames = payload.hitstunFrames;
  }
}

/**
 * 解析近战攻击框与飞行道具的 3D-AABB 碰撞
 */
export function resolveCombatCollisions(
  world: WorldState,
  configs: [NinjaConfig, NinjaConfig]
): void {
  const [f0, f1] = world.fighters;
  const pairs: Array<[FighterEntity, NinjaConfig, FighterEntity, NinjaConfig]> = [
    [f0, configs[0], f1, configs[1]],
    [f1, configs[1], f0, configs[0]],
  ];

  // 1. 近战招式判定
  for (const [attacker, atkCfg, defender, defCfg] of pairs) {
    if (attacker.state !== 'ATTACK' || !attacker.currentMove) continue;
    if (isFighterInvulnerable(defender, defCfg)) continue;

    const move = atkCfg.moves[attacker.currentMove];
    if (!move) continue;
    const hurtbox = getFighterHurtbox(defender, defCfg);

    for (const hb of move.hitboxes) {
      if (attacker.stateFrame < hb.startFrame || attacker.stateFrame > hb.endFrame) {
        continue;
      }
      if (attacker.moveHitIds.includes(hb.id)) {
        continue;
      }
      if (defender.state === 'KNOCKDOWN' && !hb.hitsGrounded) {
        continue;
      }

      const hitbox3D = getMoveHitbox3D(attacker, hb);
      if (boxesOverlap3D(hitbox3D, hurtbox)) {
        attacker.moveHitIds.push(hb.id);
        const shouldGrant = !attacker.moveGrantedChakra && hb.chakraGain > 0;
        if (shouldGrant) attacker.moveGrantedChakra = true;

        applyHitToDefender(
          world,
          attacker,
          defender,
          defCfg,
          {
            damage: hb.damage,
            hitstunFrames: hb.hitstunFrames,
            hitstopFrames: hb.hitstopFrames,
            knockbackX: hb.knockbackX,
            launchY: hb.launchY,
            hitsGrounded: hb.hitsGrounded,
            forceKnockdown: Boolean(hb.forceKnockdown),
            isGrab: Boolean(hb.isGrab),
            applySlowFrames: hb.applySlowFrames ?? 0,
            chakraGain: hb.chakraGain,
            attackerFacing: attacker.facing,
            isUltimate: attacker.currentMove === 'ULTIMATE',
          },
          shouldGrant
        );
        break;
      }
    }
  }

  // 2. 飞行道具判定（如豪火球、风遁手里剑）
  for (const proj of world.projectiles) {
    if (proj.remainingFrames <= 0 || proj.hitsRemaining <= 0) continue;
    if (proj.hitCooldownFrames > 0) continue;

    const defenderSlot = proj.ownerSlot === 0 ? 1 : 0;
    const attacker = world.fighters[proj.ownerSlot];
    const defender = world.fighters[defenderSlot];
    const defCfg = configs[defenderSlot];

    if (isFighterInvulnerable(defender, defCfg)) continue;
    if (defender.state === 'KNOCKDOWN' && !proj.hitsGrounded) continue;

    const projBox = getProjectileHitbox3D(proj);
    const hurtbox = getFighterHurtbox(defender, defCfg);

    if (boxesOverlap3D(projBox, hurtbox)) {
      proj.hitsRemaining -= 1;
      proj.hitCooldownFrames = proj.hitIntervalFrames;
      proj.hasHitAnyTarget = true;
      const shouldGrant = !proj.grantedChakra && proj.chakraGain > 0;
      if (shouldGrant) proj.grantedChakra = true;

      // 投掷主武器命中敌人时：短刀直接收回手中，不进入无刀状态
      if (proj.isWeaponThrow) {
        attacker.weaponDropped = false;
        world.groundItems = world.groundItems.filter((g) => g.ownerSlot !== attacker.slot);
      }

      applyHitToDefender(
        world,
        attacker,
        defender,
        defCfg,
        {
          damage: proj.damage,
          hitstunFrames: proj.hitstunFrames,
          hitstopFrames: proj.hitstopFrames,
          knockbackX: proj.knockbackX,
          launchY: proj.launchY,
          hitsGrounded: proj.hitsGrounded,
          forceKnockdown: proj.forceKnockdown,
          isGrab: false,
          applySlowFrames: proj.applySlowFrames,
          chakraGain: proj.chakraGain,
          attackerFacing: proj.facing,
          isUltimate: proj.isUltimate,
        },
        shouldGrant
      );
    }
  }
}
