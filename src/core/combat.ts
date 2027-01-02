import { confirmJingenHit } from './jingen';
import { PRINCE_DEFENSE_TAKEN_PCT } from './goudiePrince';
import { impactPush } from './spacing';
import {
  ARENA_MAX_X,
  ARENA_MIN_X,
  BERSERK_DAMAGE_PCT,
  EMPOWERED_STACK_BONUS_PCT,
  GROUND_GRAB_PROTECTION_WEIGHT_PCT,
  JINGEN_EXECUTE_EXTRA_CHAKRA_GAIN,
  KNOCKDOWN_BASE_FRAMES,
  MAX_CHAKRA,
  PROTECTION_DAMAGE_THRESHOLD,
  PROTECTION_DECAY_DELAY_FRAMES,
  PROTECTION_HIT_THRESHOLD,
  PROTECTION_INVULN_FRAMES,
  PROTECTION_OVERFLOW_DAMAGE_PCT,
  ROUND_TRANSITION_FRAMES,
  toFp,
  ULTIMATE_KO_CHAKRA_GAIN,
  ULTIMATE_PROTECTION_DAMAGE_THRESHOLD,
  YELLOW_PROTECTION_DAMAGE_PCT,
  YELLOW_PROTECTION_DAMAGE_THRESHOLD,
} from './constants';
import { boxesOverlap3D, clampInt } from './physics';
import type {
  Box3D,
  FighterEntity,
  HitboxDef,
  MinionEntity,
  MoveDef,
  NinjaConfig,
  PlayerSlot,
  ProjectileEntity,
  WorldState,
} from './types';

export interface ScrollHitOptions {
  damage: number;
  hitstunFrames: number;
  hitstopFrames: number;
  knockbackX: number;
  launchY: number;
  hitsGrounded: boolean;
  applySlowFrames?: number;
  attackerFacing?: 1 | -1;
}

export interface PendingScrollHit {
  attackerSlot: PlayerSlot;
  defenderSlot: PlayerSlot;
  opts: ScrollHitOptions;
}

interface HitResolutionOptions {
  preGuarded?: boolean;
  preArmored?: boolean;
  preDefenderHp?: number;
  preAttackerHp?: number;
  deferElimination?: boolean;
}

function snapshotFighterForCombat(fighter: FighterEntity): FighterEntity {
  return {
    ...fighter,
    ...(fighter.kun ? { kun: { ...fighter.kun } } : {}),
    ...(fighter.jingen ? { jingen: { ...fighter.jingen } } : {}),
    ...(fighter.ck ? { ck: { ...fighter.ck } } : {}),
    ...(fighter.goudieAdult ? { goudieAdult: { ...fighter.goudieAdult } } : {}),
    ...(fighter.prince ? { prince: { ...fighter.prince } } : {}),
    moveHitIds: [...fighter.moveHitIds],
  };
}

/**
 * 统一结算本阶段延迟的 KO / 双杀淘汰，保证同帧双杀严格对称而非偏向 1P。
 */
export function flushRoundElimination(world: WorldState): void {
  if (world.winnerSlot !== null || world.roundTransitionFrames > 0) return;
  const f0Dead = world.fighters[0].hp <= 0;
  const f1Dead = world.fighters[1].hp <= 0;
  if (!f0Dead && !f1Dead) return;
  const winner: 0 | 1 | -1 = f0Dead && f1Dead ? -1 : f1Dead ? 0 : 1;
  handleRoundElimination(world, winner);
}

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
  const origin =
    hb.centeredOnUltTarget && fighter.goudieAdult
      ? { x: fighter.goudieAdult.ultCenterX, z: fighter.goudieAdult.ultCenterZ, facing: fighter.facing }
      : hb.echoOnly && fighter.jingen
        ? fighter.jingen
        : fighter;
  const centerX = origin.x + origin.facing * toFp(hb.offsetX);
  const halfW = toFp(hb.width / 2);
  const minY = (hb.echoOnly || hb.centeredOnUltTarget ? 0 : fighter.y) + toFp(hb.offsetY);
  const zHalf = toFp(hb.zHalfWidth);
  return {
    minX: centerX - halfW,
    maxX: centerX + halfW,
    minY,
    maxY: minY + toFp(hb.height),
    minZ: origin.z - zHalf,
    maxZ: origin.z + zHalf,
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

export function getMinionHurtbox3D(m: MinionEntity): Box3D {
  const halfW = toFp(26);
  const zHalf = toFp(22);
  return {
    minX: m.x - halfW,
    maxX: m.x + halfW,
    minY: m.y,
    maxY: m.y + toFp(52),
    minZ: m.z - zHalf,
    maxZ: m.z + zHalf,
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
  if (fighter.scrollArmorFrames > 0) return true;
  if (fighter.state === 'ATTACK' && fighter.currentMove) {
    // 红眼狂暴期间攻击附带霸体
    if (fighter.berserkFrames > 0) return true;
    // 耄耋二技能「这碗我的」仅在格挡触发反击挥爪阶段附带霸体，未触发低头干饭阶段可被打断
    if (fighter.ninjaId === 'maodie' && fighter.currentMove === 'SKILL2' && !fighter.moveGrantedGuardChakra) {
      return false;
    }
    const move = config.moves[fighter.currentMove];
    return move ? isFighterInWindow(fighter, move, move.superArmorWindow) : false;
  }
  return false;
}

/**
 * 奶蛙 1 技能「弹力大肚皮」格挡反震：
 * 格挡成功时向攻击者反弹被格挡伤害的 50%（最低 700、最高 1400），并附带 16 帧硬直与击退（每次施放只反弹一次）。
 */
export function applyNaiwaBellyReflect(
  world: WorldState,
  defender: FighterEntity,
  attacker: FighterEntity,
  blockedDamage: number,
  deferElimination = false
): boolean {
  if (defender.ninjaId !== 'naiwa_frog' || defender.currentMove !== 'SKILL1') return false;
  if (attacker.state === 'KO' || attacker.invulnFrames > 0) return false;

  const reflectDmg = Math.max(700, Math.min(1400, Math.trunc(blockedDamage / 2)));
  const pushDir =
    attacker.x === defender.x ? defender.facing : attacker.x > defender.x ? 1 : -1;

  attacker.hp = Math.max(0, attacker.hp - reflectDmg);
  attacker.vx = pushDir * toFp(7.5);
  attacker.vz = 0;

  if (attacker.hp <= 0) {
    attacker.state = 'KO';
    attacker.stateFrame = 0;
    attacker.currentMove = null;
    attacker.bufferedMove = null;
  } else {
    attacker.state = 'HITSTUN';
    attacker.stateFrame = 0;
    attacker.hitstunFrames = 16;
    attacker.currentMove = null;
    attacker.bufferedMove = null;
    attacker.bufferedFacing = 0;
    attacker.linkedSkill = false;
  }

  world.events.push({
    type: 'HIT',
    attackerSlot: defender.slot,
    defenderSlot: attacker.slot,
    x: attacker.x,
    z: attacker.z,
    y: attacker.y + toFp(48),
    damage: reflectDmg,
    comboCount: 0,
    isAir: attacker.y > 0,
    isUltimate: false,
    blockedByArmor: false,
  });

  if (attacker.hp <= 0 && !deferElimination) {
    flushRoundElimination(world);
  }
  return true;
}

export function isFighterGuarding(fighter: FighterEntity, config: NinjaConfig): boolean {
  if (fighter.state === 'ATTACK' && fighter.currentMove) {
    const move = config.moves[fighter.currentMove];
    return move ? isFighterInWindow(fighter, move, move.guardWindow) : false;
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
  breaksArmor?: boolean;
  healOnHit?: number;
  applySlowFrames: number;
  applyTrapFrames?: number;
  pullToOffsetX?: number;
  pullToUltCenter?: boolean;
  chakraGain: number;
  attackerFacing: 1 | -1;
  isUltimate: boolean;
  executeBelowPct?: number;
  thrust?: boolean;
  skill?: boolean;
  moveHitId?: string;
  echoOnly?: boolean;
  chargeFacing?: ProjectileEntity['facing'];
}

export function handleRoundElimination(
  world: WorldState,
  roundWinner: 0 | 1 | -1
): void {
  if (world.winnerSlot !== null || world.roundTransitionFrames > 0) return;

  const t0 = world.teams[0];
  const t1 = world.teams[1];

  if (roundWinner === 0) {
    t1.defeatedCount += 1;
  } else if (roundWinner === 1) {
    t0.defeatedCount += 1;
  } else {
    // 极少数时间到血量百分比完全相同平局：双方当前角色同归于尽
    t0.defeatedCount += 1;
    t1.defeatedCount += 1;
  }

  const p0Out = t0.defeatedCount >= t0.rosterIds.length;
  const p1Out = t1.defeatedCount >= t1.rosterIds.length;

  if (p0Out || p1Out) {
    world.winnerSlot = p0Out && p1Out ? -1 : p1Out ? 0 : 1;
    if(world.winnerSlot!==-1){
      const star=world.fighters[world.winnerSlot].kun;
      if(star)star.victory=world.frame;
    }
    world.events.push({ type: 'KO', winnerSlot: world.winnerSlot });
    return;
  }

  // 仍有存活队员：进入 1.5 秒换人过渡期，随后胜者继续留场、败者派出下一位角色！
  world.pendingRoundWinner = roundWinner;
  world.roundTransitionFrames = ROUND_TRANSITION_FRAMES;
  const nextP1Id = t0.rosterIds[Math.min(t0.defeatedCount, t0.rosterIds.length - 1)];
  const nextP2Id = t1.rosterIds[Math.min(t1.defeatedCount, t1.rosterIds.length - 1)];
  world.events.push({
    type: 'ROUND_END',
    winnerSlot: roundWinner,
    roundNumber: world.roundNumber,
    nextP1NinjaId: nextP1Id,
    nextP2NinjaId: nextP2Id,
  });
}

export function applyScrollHit(
  world: WorldState,
  attacker: FighterEntity,
  defender: FighterEntity,
  defenderConfig: NinjaConfig,
  opts: ScrollHitOptions,
  resolution?: HitResolutionOptions
): boolean {
  if (!resolution && isFighterInvulnerable(defender, defenderConfig)) return false;
  if (!resolution && defender.state === 'KNOCKDOWN' && !opts.hitsGrounded) return false;
  applyHitToDefender(
    world,
    attacker,
    defender,
    defenderConfig,
    {
      damage: opts.damage,
      hitstunFrames: opts.hitstunFrames,
      hitstopFrames: opts.hitstopFrames,
      knockbackX: opts.knockbackX,
      launchY: opts.launchY,
      hitsGrounded: opts.hitsGrounded,
      forceKnockdown: false,
      isGrab: false,
      applySlowFrames: opts.applySlowFrames ?? 0,
      chakraGain: 0,
      attackerFacing: opts.attackerFacing ?? attacker.facing,
      isUltimate: false,
    },
    false,
    resolution
  );
  return true;
}

/**
 * 两阶段结算同帧秘卷命中：先基于双方 FSM 推进后的对称快照同时判定无敌/格挡/霸体，再统一提交伤害与击飞，
 * 避免 1P 秘卷先手打断 2P 同帧秘卷或造成单边吞判定。
 */
export function resolvePendingScrollHits(
  world: WorldState,
  configs: [NinjaConfig, NinjaConfig],
  pending: PendingScrollHit[]
): void {
  if (pending.length === 0) return;
  if (world.winnerSlot !== null || world.roundTransitionFrames > 0) return;

  const preFighters: [FighterEntity, FighterEntity] = [
    snapshotFighterForCombat(world.fighters[0]),
    snapshotFighterForCombat(world.fighters[1]),
  ];

  const resolved: Array<{
    hit: PendingScrollHit;
    preGuarded: boolean;
    preArmored: boolean;
    preDefenderHp: number;
    preAttackerHp: number;
  }> = [];

  for (const hit of pending) {
    const defSnap = preFighters[hit.defenderSlot];
    const atkSnap = preFighters[hit.attackerSlot];
    const defCfg = configs[hit.defenderSlot];
    if (isFighterInvulnerable(defSnap, defCfg)) continue;
    if (defSnap.state === 'KNOCKDOWN' && !hit.opts.hitsGrounded) continue;
    resolved.push({
      hit,
      preGuarded: isFighterGuarding(defSnap, defCfg),
      preArmored: hasSuperArmor(defSnap, defCfg),
      preDefenderHp: defSnap.hp,
      preAttackerHp: atkSnap.hp,
    });
  }

  for (const item of resolved) {
    const attacker = world.fighters[item.hit.attackerSlot];
    const defender = world.fighters[item.hit.defenderSlot];
    const defCfg = configs[item.hit.defenderSlot];
    applyScrollHit(world, attacker, defender, defCfg, item.hit.opts, {
      preGuarded: item.preGuarded,
      preArmored: item.preArmored,
      preDefenderHp: item.preDefenderHp,
      preAttackerHp: item.preAttackerHp,
      deferElimination: true,
    });
  }

  flushRoundElimination(world);
}

function applyHitToDefender(
  world: WorldState,
  attacker: FighterEntity,
  defender: FighterEntity,
  defenderConfig: NinjaConfig,
  payload: HitPayload,
  grantChakra: boolean,
  resolution?: HitResolutionOptions
): void {
  // 格挡窗口（如狗狗君 2 技能用帽子格挡）：免疫非抓取伤害、回 1 豆并轻微反震
  const guarded =
    resolution?.preGuarded !== undefined
      ? resolution.preGuarded
      : !payload.isGrab && isFighterGuarding(defender, defenderConfig);
  if (guarded) {
    let reflected = false;
    if (!defender.moveGrantedGuardChakra) {
      world.hitstopFrames = Math.max(world.hitstopFrames, 4);
      defender.chakra = Math.min(MAX_CHAKRA, defender.chakra + 1);
      defender.moveGrantedGuardChakra = true;
      if(defender.ninjaId==='maodie' && defender.currentMove==='SKILL2'){
        // Skip to the last guard frame, then play the three-tick counter startup.
        defender.stateFrame=16;
        if(attacker.x!==defender.x)defender.facing=attacker.x>defender.x?1:-1;
      }
      reflected = applyNaiwaBellyReflect(
        world,
        defender,
        attacker,
        payload.damage,
        Boolean(resolution?.deferElimination)
      );
    }
    // 近身攻击者被格挡弹开一点距离（奶蛙反弹已施加专属击退则不覆盖）
    if (!reflected && Math.abs(attacker.x - defender.x) < toFp(120)) {
      attacker.vx = -payload.attackerFacing * toFp(6);
    }
    world.events.push({
      type: 'GUARD_SUCCESS',
      slot: defender.slot,
      x: defender.x,
      z: defender.z,
      y: defender.y + toFp(48),
    });
    return;
  }
  // 抓取技（如狗爹 2 技能尾巴缠绕）可无视普通霸体
  const armored =
    resolution?.preArmored !== undefined
      ? resolution.preArmored
      : payload.isGrab || payload.breaksArmor
        ? false
        : hasSuperArmor(defender, defenderConfig);

  // 全额伤害结算（无逐 Hit 线性衰减；保留黄保阶段 10% 减伤[奥义无视]、霸体减伤、太子护盾减伤、红眼/觉醒增伤与牢大双强化叠加增伤）
  // 镜影分身追加斩（echoOnly）不计入红保连击计数，避免分身白送对手红保
  const echoNoScale = Boolean(payload.echoOnly);
  const nextCombo = (armored || echoNoScale) ? defender.comboCount : defender.comboCount + 1;
  const armorPct = armored ? 75 : 100;
  const yellowDefPct =
    !armored &&
    !payload.isUltimate &&
    !echoNoScale &&
    defender.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD
      ? YELLOW_PROTECTION_DAMAGE_PCT
      : 100;
  const princeDefPct = defender.prince && defender.prince.defenseFrames > 0 ? PRINCE_DEFENSE_TAKEN_PCT : 100;
  const berserkPct = attacker.berserkFrames > 0 ? BERSERK_DAMAGE_PCT : 100;
  const stackPct =
    attacker.currentMove === 'A_EMPOWERED' && attacker.stackedEmpoweredActive
      ? EMPOWERED_STACK_BONUS_PCT
      : 100;
  // Compare pre-impact HP after guard and invulnerability have been resolved.
  const preDefHp = resolution?.preDefenderHp ?? defender.hp;
  const preAtkHp = resolution?.preAttackerHp ?? attacker.hp;
  const execute = payload.executeBelowPct !== undefined &&
    preDefHp * 100 < defender.maxHp * payload.executeBelowPct;
  const rawDamage = execute
    ? defender.hp
    : Math.max(
        1,
        Math.trunc(
          (payload.damage * armorPct * yellowDefPct * princeDefPct * berserkPct * stackPct) / 10000000000
        )
      );

  // 平地僵直/抓取命中按 70% 计入保护值（实际扣血仍 100%）；浮空/击飞/奥义按 100% 计入
  const isGroundOrGrab =
    !payload.isUltimate &&
    (payload.isGrab ||
      defender.grabbedByTailFrames > 0 ||
      (defender.y === 0 && payload.launchY <= 0 && !payload.forceKnockdown));
  const protWeightPct = isGroundOrGrab ? GROUND_GRAB_PROTECTION_WEIGHT_PCT : 100;
  const protThreshold = payload.isUltimate
    ? ULTIMATE_PROTECTION_DAMAGE_THRESHOLD
    : PROTECTION_DAMAGE_THRESHOLD;
  const prevProt = defender.protectionDamage;
  const rawProtGain = Math.trunc((rawDamage * protWeightPct) / 100);
  const crossesDamageProt = !armored && !echoNoScale && prevProt + rawProtGain >= protThreshold;

  // 触发红保/大招红保那一击，超出阈值的溢出伤害按 50% 折算，消除单段大招与多段大招穿保不公
  let finalDamage = rawDamage;
  if (!execute && crossesDamageProt) {
    const protRoom = Math.max(0, protThreshold - prevProt);
    const roomDamage = Math.min(rawDamage, Math.trunc((protRoom * 100) / protWeightPct));
    const overflowDamage = rawDamage - roomDamage;
    finalDamage = Math.max(
      1,
      roomDamage + Math.trunc((overflowDamage * PROTECTION_OVERFLOW_DAMAGE_PCT) / 100)
    );
  }

  if(execute && attacker.jingen)attacker.jingen.executionAt=world.frame;
  const before=defender.hp;
  defender.hp = Math.max(0, defender.hp - finalDamage);
  if(defender.kun && before*5>=defender.maxHp && defender.hp*5<defender.maxHp)defender.kun.low=world.frame;
  const k=attacker.kun;
  if(k){
    if(payload.moveHitId==='kun_a4')k.good=world.frame;
    if(payload.moveHitId==='kun_iron_shoulder')k.feathers=world.frame;
    if(payload.moveHitId==='kun_dunk'){
      k.dunk=world.frame;k.rimX=defender.x;k.rimZ=defender.z;
    }
  }
  // 分级命中顿帧（快段 2f 保持多段衔接精确 / 实击 4f / 重击与技能 5~6f / 终结与奥义 7~8f）
  const stop = payload.isUltimate || (payload.thrust && !armored)
    ? Math.min(8, payload.hitstopFrames)
    : payload.hitstopFrames <= 3
      ? Math.min(2, payload.hitstopFrames)
      : payload.hitstopFrames === 4
        ? 4
        : Math.min(6, payload.hitstopFrames);
  world.hitstopFrames = Math.max(world.hitstopFrames, stop);

  if(attacker.jingen && payload.moveHitId)confirmJingenHit(attacker,!!payload.echoOnly,world.frame);
  if (grantChakra && payload.chakraGain > 0) {
    if (attacker.ck && attacker.currentMove === 'SKILL1') {
      if (!attacker.ck.swordFormPaid) {
        attacker.ck.swordFormPaid = true;
        attacker.chakra = Math.min(MAX_CHAKRA, attacker.chakra + 1);
      }
    } else {
      attacker.chakra = Math.min(MAX_CHAKRA, attacker.chakra + payload.chakraGain);
    }
  }
  if (payload.healOnHit && payload.healOnHit > 0 && preAtkHp > 0 && attacker.hp > 0) {
    const healed = Math.min(attacker.maxHp - attacker.hp, payload.healOnHit);
    if (healed > 0) {
      attacker.hp += healed;
      world.events.push({
        type: 'HEAL',
        slot: attacker.slot,
        x: attacker.x,
        z: attacker.z,
        y: attacker.y + toFp(72),
        amount: healed,
      });
    }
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
    chargeFacing: payload.chargeFacing,
    skillImpactFacing: (payload.skill || payload.thrust) && !armored ? payload.attackerFacing : undefined,
    blockedByArmor: armored,
    // Use the actual hit payload, including delayed projectiles, for impact accents.
    heavyContact: !armored && payload.hitstopFrames >= 5 &&
      (!payload.isUltimate || payload.hitstopFrames >= 8 ||
        (payload.chargeFacing !== undefined && payload.hitstopFrames === 6) ||
        (attacker.ninjaId === 'shiqi_young' && payload.hitstopFrames === 7)),
  });

  if (defender.hp <= 0) {
    if (before > 0 && payload.isUltimate) {
      const koGain =
        ULTIMATE_KO_CHAKRA_GAIN + (execute ? JINGEN_EXECUTE_EXTRA_CHAKRA_GAIN : 0);
      attacker.chakra = Math.min(MAX_CHAKRA, attacker.chakra + koGain);
      if (execute && attacker.jingen) {
        attacker.jingen.executeBonusHeal = true;
      }
    }
    defender.state = 'KO';
    defender.stateFrame = 0;
    defender.currentMove = null;
    defender.vx = payload.attackerFacing * toFp(6);
    defender.vy = payload.moveHitId==='kun_dunk' ? -toFp(14) : toFp(9);
    if(attacker.kun && !armored)defender.comboCount=nextCombo;
    if (!resolution?.deferElimination) {
      handleRoundElimination(world, attacker.slot);
    }
    return;
  }

  if (armored) {
    return;
  }

  // 更新连击计数与防无限连保护检查（保护值与段数独立于连击显示，断连后延迟衰减防洗保护）
  defender.comboCount = nextCombo;
  defender.comboDamage += finalDamage;
  if (!echoNoScale) {
    defender.protectionDamage += Math.trunc((finalDamage * protWeightPct) / 100);
    defender.protectionHits += 1;
    defender.protectionHoldFrames = PROTECTION_DECAY_DELAY_FRAMES;
  } else if (defender.protectionDamage > 0 || defender.protectionHits > 0) {
    defender.protectionHoldFrames = PROTECTION_DECAY_DELAY_FRAMES;
  }
  defender.currentMove = null;
  defender.bufferedMove = null;
  defender.facing = (payload.attackerFacing * -1) as 1 | -1;

  const hitProtection = payload.isUltimate
    ? crossesDamageProt || defender.protectionDamage >= ULTIMATE_PROTECTION_DAMAGE_THRESHOLD
    : crossesDamageProt ||
      defender.protectionDamage >= PROTECTION_DAMAGE_THRESHOLD ||
      Math.max(defender.comboCount, defender.protectionHits) >= PROTECTION_HIT_THRESHOLD;

  if (hitProtection) {
    defender.protectionActive = true;
    defender.invulnFrames = PROTECTION_INVULN_FRAMES;
    defender.grabbedByTailFrames = 0;
    defender.bambooTrapFrames = 0;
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

  if (
    prevProt < YELLOW_PROTECTION_DAMAGE_THRESHOLD &&
    defender.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD
  ) {
    world.events.push({
      type: 'YELLOW_PROTECTION_TRIGGERED',
      slot: defender.slot,
      x: defender.x,
      z: defender.z,
      y: defender.y + toFp(60),
    });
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

  // 翠竹困敌（如泰迪 1 技能飞竹命中后原地生出翠竹牢笼定身束缚，敌人仍可用替身脱困）
  if (payload.applyTrapFrames && payload.applyTrapFrames > 0) {
    defender.vx = 0;
    defender.vz = 0;
    defender.vy = 0;
    defender.y = 0;
    defender.state = 'HITSTUN';
    defender.stateFrame = 0;
    defender.hitstunFrames = Math.max(payload.hitstunFrames, payload.applyTrapFrames);
    defender.bambooTrapFrames = Math.max(defender.bambooTrapFrames, payload.applyTrapFrames);
    return;
  }

  // 吸附拉扯（如狗狗君 1 技能用帽子吸进，或成年狗爹奥义绕敌画圈将敌人锁在圆心）
  if (payload.pullToUltCenter && attacker.goudieAdult) {
    const cx = attacker.goudieAdult.ultCenterX;
    const cz = attacker.goudieAdult.ultCenterZ;
    defender.x = defender.x + Math.trunc(((cx - defender.x) * 3) / 5);
    defender.z = defender.z + Math.trunc(((cz - defender.z) * 3) / 5);
  } else if (payload.pullToOffsetX !== undefined) {
    const targetX = clampInt(
      attacker.x + payload.attackerFacing * toFp(payload.pullToOffsetX),
      ARENA_MIN_X,
      ARENA_MAX_X
    );
    defender.x = defender.x + Math.trunc(((targetX - defender.x) * 2) / 3);
    defender.z = defender.z + Math.trunc((attacker.z - defender.z) / 2);
  }

  defender.vx = payload.attackerFacing * toFp(payload.knockbackX);
  defender.vz = 0;

  if ((attacker.jingen || attacker.kun) && payload.isUltimate && payload.forceKnockdown && defender.y>0) {
    defender.state='AIRBORNE';
    defender.stateFrame=0;
    defender.vy=-toFp(14);
    return;
  }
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
 * 解析近战攻击框与飞行道具的 3D-AABB 碰撞（两阶段对称结算，彻底消除 1P/2P 同帧偏置）
 */
export function resolveCombatCollisions(
  world: WorldState,
  configs: [NinjaConfig, NinjaConfig]
): void {
  if (world.winnerSlot !== null || world.roundTransitionFrames) return;

  // 1. 近战招式两阶段判定：先基于同一帧碰撞前快照分别检测 P1->P2 与 P2->P1，再统一提交（支持同帧相杀与双杀）
  const preMelee: [FighterEntity, FighterEntity] = [
    snapshotFighterForCombat(world.fighters[0]),
    snapshotFighterForCombat(world.fighters[1]),
  ];

  interface PendingMeleeHit {
    attackerSlot: PlayerSlot;
    defenderSlot: PlayerSlot;
    hb: HitboxDef;
    payload: HitPayload;
    preGuarded: boolean;
    preArmored: boolean;
    preDefenderHp: number;
    preAttackerHp: number;
  }

  const pendingMeleeHits: PendingMeleeHit[] = [];
  const slotPairs: Array<[PlayerSlot, PlayerSlot]> = [
    [0, 1],
    [1, 0],
  ];

  for (const [atkSlot, defSlot] of slotPairs) {
    const attacker = preMelee[atkSlot];
    const defender = preMelee[defSlot];
    const atkCfg = configs[atkSlot];
    const defCfg = configs[defSlot];

    if (attacker.state !== 'ATTACK' || !attacker.currentMove) continue;
    if (attacker.ninjaId === 'maodie' && attacker.currentMove === 'SKILL2' && !attacker.moveGrantedGuardChakra) {
      continue;
    }
    const move = atkCfg.moves[attacker.currentMove];
    if (!move) continue;

    if (!isFighterInvulnerable(defender, defCfg)) {
      const hurtbox = getFighterHurtbox(defender, defCfg);

      for (const hb of move.hitboxes) {
        if (hb.echoOnly && !attacker.jingen?.echo) continue;
        if (hb.princeEmpoweredOnly && !attacker.prince?.empoweredCast) continue;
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
          pendingMeleeHits.push({
            attackerSlot: atkSlot,
            defenderSlot: defSlot,
            hb,
            preGuarded: !hb.isGrab && isFighterGuarding(defender, defCfg),
            preArmored: hb.isGrab || hb.breaksArmor ? false : hasSuperArmor(defender, defCfg),
            preDefenderHp: defender.hp,
            preAttackerHp: attacker.hp,
            payload: {
              moveHitId: hb.id,
              echoOnly: hb.echoOnly,
              executeBelowPct: hb.executeBelowPct,
              damage: hb.damage,
              hitstunFrames: hb.hitstunFrames,
              hitstopFrames: hb.hitstopFrames,
              knockbackX: impactPush(move, hb),
              launchY: hb.launchY,
              hitsGrounded: hb.hitsGrounded,
              forceKnockdown: Boolean(hb.forceKnockdown),
              isGrab: Boolean(hb.isGrab),
              applySlowFrames: hb.applySlowFrames ?? 0,
              breaksArmor: hb.breaksArmor,
              healOnHit: hb.healOnHit,
              pullToOffsetX: hb.pullToOffsetX,
              pullToUltCenter: Boolean(hb.centeredOnUltTarget && !hb.forceKnockdown),
              chakraGain: hb.chakraGain,
              attackerFacing:
                hb.echoOnly && attacker.jingen
                  ? attacker.jingen.facing
                  : move.visualStyle === 'BELLY_BOUNCE' && defender.x !== attacker.x
                    ? defender.x > attacker.x
                      ? 1
                      : -1
                    : attacker.facing,
              thrust: move.visualStyle === 'DAGGER_EMPOWERED',
              skill: move.id.startsWith('SKILL'),
              isUltimate: attacker.currentMove === 'ULTIMATE',
            },
          });
          break;
        }
      }
    }

    // 1.5 允许近战招式击伤并清理敌方驻场助战小狗（基于碰撞前快照，确保同帧相杀时双方清狗对称）
    for (const minion of world.minions) {
      if (minion.ownerSlot === attacker.slot || minion.hp <= 0 || minion.hurtCooldownFrames > 0) {
        continue;
      }
      const mBox = getMinionHurtbox3D(minion);
      for (const hb of move.hitboxes) {
        if (hb.echoOnly && !attacker.jingen?.echo) continue;
        if (hb.princeEmpoweredOnly && !attacker.prince?.empoweredCast) continue;
        if (attacker.stateFrame < hb.startFrame || attacker.stateFrame > hb.endFrame) continue;
        if (boxesOverlap3D(getMoveHitbox3D(attacker, hb), mBox)) {
          minion.hp = Math.max(0, minion.hp - hb.damage);
          minion.hurtCooldownFrames = 10;
          minion.vx = attacker.facing * toFp(6);
          world.events.push({
            type: 'HIT',
            attackerSlot: attacker.slot,
            defenderSlot: minion.ownerSlot,
            x: minion.x,
            z: minion.z,
            y: minion.y + toFp(28),
            damage: hb.damage,
            comboCount: 0,
            isAir: false,
            isUltimate: false,
            blockedByArmor: false,
          });
          break;
        }
      }
    }
  }

  // 提交本帧全部近战命中，随后统一检查胜负 / 同帧双杀
  for (const hit of pendingMeleeHits) {
    const attacker = world.fighters[hit.attackerSlot];
    const defender = world.fighters[hit.defenderSlot];
    const defCfg = configs[hit.defenderSlot];
    attacker.moveHitIds.push(hit.hb.id);
    const shouldGrant = !attacker.moveGrantedChakra && hit.hb.chakraGain > 0;
    if (shouldGrant) attacker.moveGrantedChakra = true;

    applyHitToDefender(world, attacker, defender, defCfg, hit.payload, shouldGrant, {
      preGuarded: hit.preGuarded,
      preArmored: hit.preArmored,
      preDefenderHp: hit.preDefenderHp,
      preAttackerHp: hit.preAttackerHp,
      deferElimination: true,
    });
  }
  flushRoundElimination(world);
  if (world.winnerSlot !== null || world.roundTransitionFrames) return;

  // 2. 飞行道具判定（延迟胜负结算，确保同帧双向飞行道具互杀公平判定双杀而非偏袒 1P）
  for (const proj of world.projectiles) {
    if (proj.remainingFrames <= 0 || proj.hitsRemaining <= 0) continue;
    if (proj.hitCooldownFrames > 0) continue;

    const defenderSlot = proj.ownerSlot === 0 ? 1 : 0;
    const attacker = world.fighters[proj.ownerSlot];
    const defender = world.fighters[defenderSlot];
    const defCfg = configs[defenderSlot];

    const projBox = getProjectileHitbox3D(proj);

    if (
      !isFighterInvulnerable(defender, defCfg) &&
      (defender.state !== 'KNOCKDOWN' || proj.hitsGrounded)
    ) {
      const hurtbox = getFighterHurtbox(defender, defCfg);

      if (boxesOverlap3D(projBox, hurtbox)) {
        proj.hitsRemaining -= 1;
        // A clean bounce loses speed on contact so the remaining hits can catch the launch.
        if(proj.kind==='BASKETBALL' && !proj.ballMode && !isFighterGuarding(defender,defCfg)){
          proj.vx=proj.facing*toFp(4.2);
        }
        proj.hitCooldownFrames = proj.hitIntervalFrames;
        proj.hasHitAnyTarget = true;
        const shouldGrant = !proj.grantedChakra && proj.chakraGain > 0;
        if (shouldGrant) {
          proj.grantedChakra = true;
          if (proj.castId !== undefined) {
            for (const sibling of world.projectiles) {
              if (sibling.ownerSlot === proj.ownerSlot && sibling.castId === proj.castId) {
                sibling.grantedChakra = true;
              }
            }
            if (attacker.moveCastId === proj.castId) {
              attacker.moveGrantedChakra = true;
            }
          }
        }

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
            // A ricochet or multi-hit shot only gets the heavy accent on its last hit.
            hitstopFrames: !proj.isUltimate && proj.hitsRemaining === 0
              ? Math.max(5, proj.hitstopFrames) : proj.hitstopFrames,
            knockbackX: proj.knockbackX,
            launchY: proj.launchY,
            hitsGrounded: proj.hitsGrounded,
            forceKnockdown: proj.forceKnockdown,
            isGrab: false,
            applySlowFrames: proj.applySlowFrames,
            applyTrapFrames: proj.applyTrapFrames,
            chakraGain: proj.chakraGain,
            attackerFacing: proj.facing,
            skill: !proj.isUltimate,
            isUltimate: proj.isUltimate,
            chargeFacing: proj.kind === 'DOG_ARMY_PUPPY' ? proj.facing : undefined,
          },
          shouldGrant,
          { deferElimination: true }
        );
      }
    }

    // 2.5 飞行道具也可以击伤敌方驻场小狗
    for (const minion of world.minions) {
      if (minion.ownerSlot === proj.ownerSlot || minion.hp <= 0 || minion.hurtCooldownFrames > 0) {
        continue;
      }
      if (boxesOverlap3D(projBox, getMinionHurtbox3D(minion))) {
        minion.hp = Math.max(0, minion.hp - proj.damage);
        minion.hurtCooldownFrames = 10;
        minion.vx = proj.facing * toFp(5);
        world.events.push({
          type: 'HIT',
          attackerSlot: proj.ownerSlot,
          defenderSlot: minion.ownerSlot,
          x: minion.x,
          z: minion.z,
          y: minion.y + toFp(26),
          damage: proj.damage,
          comboCount: 0,
          isAir: false,
          isUltimate: false,
          blockedByArmor: false,
        });
      }
    }
  }
  flushRoundElimination(world);
  if (world.winnerSlot !== null || world.roundTransitionFrames) return;

  // 3. 驻场 AI 助战小狗的扑咬攻击判定
  for (const m of world.minions) {
    if (m.hp <= 0 || m.aiState !== 'POUNCE' || m.hasHitCurrentPounce) continue;
    if (m.stateFrame < 3 || m.stateFrame > 11) continue;

    const defenderSlot = m.ownerSlot === 0 ? 1 : 0;
    const attacker = world.fighters[m.ownerSlot];
    const defender = world.fighters[defenderSlot];
    const defCfg = configs[defenderSlot];

    if (isFighterInvulnerable(defender, defCfg)) continue;

    const biteBox: Box3D = {
      minX: m.x + m.facing * toFp(16) - toFp(26),
      maxX: m.x + m.facing * toFp(16) + toFp(26),
      minY: m.y,
      maxY: m.y + toFp(48),
      minZ: m.z - toFp(26),
      maxZ: m.z + toFp(26),
    };

    if (boxesOverlap3D(biteBox, getFighterHurtbox(defender, defCfg))) {
      m.hasHitCurrentPounce = true;
      applyHitToDefender(
        world,
        attacker,
        defender,
        defCfg,
        {
          damage: m.damage,
          hitstunFrames: 14,
          hitstopFrames: 2,
          knockbackX: 2.6,
          launchY: 0,
          hitsGrounded: true,
          forceKnockdown: false,
          isGrab: false,
          applySlowFrames: 0,
          chakraGain: 0,
          attackerFacing: m.facing,
          isUltimate: false,
        },
        false,
        { deferElimination: true }
      );
    }
  }
  flushRoundElimination(world);
}
