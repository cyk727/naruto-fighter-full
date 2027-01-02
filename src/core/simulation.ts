import { advanceBall } from './basketball';
import { createCkState, tickCkSword } from './ckSword';
import { createPrinceState } from './goudiePrince';
import {
  ARENA_MAX_X,
  ARENA_MAX_Z,
  ARENA_MIN_X,
  ARENA_MIN_Z,
  EMPOWERED_BASIC_DURATION_FRAMES,
  GRAVITY_FP,
  GROUND_WEAPON_LIFETIME_FRAMES,
  GROUND_WEAPON_PICKUP_X_FP,
  GROUND_WEAPON_PICKUP_Z_FP,
  JINGEN_EXECUTE_BONUS_HEAL_PCT,
  OPENING_FRAMES,
  ROUND_TIME_FRAMES,
  ROUND_WIN_HEAL_PCT,
  toFp,
} from './constants';
import {
  flushRoundElimination,
  handleRoundElimination,
  isFighterInvulnerable,
  resolveCombatCollisions,
  resolvePendingScrollHits,
  type PendingScrollHit,
} from './combat';
import { DEFAULT_P1_SCROLL, DEFAULT_P2_SCROLL } from './scrolls';
import type { ScrollId } from './scrolls';
import { InputBit } from './types';
import { getHorizontalAxis } from './input';
import { stepFighterFSM } from './fighterFsm';
import { clampInt, stepFighterPhysics } from './physics';
import type {
  FighterEntity,
  FrameInputs,
  MatchRule,
  NinjaConfig,
  PlayerSlot,
  WorldState,
} from './types';

function createFighter(
  slot: PlayerSlot,
  config: NinjaConfig,
  startXPx: number,
  startZPx: number,
  facing: 1 | -1,
  scrollId: ScrollId
): FighterEntity {
  return {
    slot,
    ninjaId: config.id,
    x: toFp(startXPx),
    z: toFp(startZPx),
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    facing,
    hp: config.maxHp,
    maxHp: config.maxHp,
    chakra: 2, // 开局自带 2 颗奥义豆，便于快速体验奥义节奏
    state: 'IDLE',
    stateFrame: 0,
    currentMove: null,
    moveHitIds: [],
    moveGrantedChakra: false,
    moveGrantedGuardChakra: false,
    linkedSkill: false,
    ...(config.id==='xiaoheizi_kun' ? {kun:{caught:-1000,idle:0,fire:-1000,good:-1000,feathers:-1000,low:-1000,victory:-1000,dunk:-1000,rimX:0,rimZ:0}} : {}),
    ...(config.id==='jingen' ? {jingen:{x:0,z:0,facing,life:0,echo:false,stage:0,window:0,executionAt:-1,executeBonusHeal:false,
      bodyHit:false,hooked:false,slashPaid:false,mirrorPaid:false,swapFrames:0,gainAt:-1000,gainSource:''}} : {}),
    ...(config.id==='ck_sword' ? {ck:createCkState()} : {}),
    ...(config.id==='goudie_adult' ? {goudieAdult:{ultCenterX:toFp(startXPx),ultCenterZ:toFp(startZPx)}} : {}),
    ...(config.id==='goudie_prince' ? {prince:createPrinceState()} : {}),
    bufferedMove: null,
    bufferedFacing: 0,
    stopFacing: 0,
    hitstunFrames: 0,
    knockdownFrames: 0,
    invulnFrames: 0,
    protectionActive: false,
    subCooldownFrames: 0,
    skill1CooldownFrames: 0,
    skill2CooldownFrames: 0,
    ultimateCooldownFrames: 0,
    scrollId,
    scrollWindupFrames: 0,
    scrollCooldownFrames: 0,
    scrollArmorFrames: 0,
    skill2Stage2Frames: 0,
    weaponDropped: false,
    empoweredBasicFrames: 0,
    ultEmpoweredBasicFrames: 0,
    stackedEmpoweredActive: false,
    berserkFrames: 0,
    grabbedByTailFrames: 0,
    bambooTrapFrames: 0,
    speedBoostFrames: 0,
    slowFrames: 0,
    comboCount: 0,
    comboDamage: 0,
    protectionDamage: 0,
    protectionHits: 0,
    protectionHoldFrames: 0,
    airHitsTaken: 0,
    prevInputBits: 0,
    stopPresses: 0,
    autoRepeatDelay: 0,
  };
}

export function createInitialWorld(
  p1Input: NinjaConfig | NinjaConfig[],
  p2Input: NinjaConfig | NinjaConfig[],
  scrolls: [ScrollId, ScrollId] = [DEFAULT_P1_SCROLL, DEFAULT_P2_SCROLL],
  matchRule: MatchRule = 'STANDARD',
  countdown = false
): WorldState {
  const p1Team = Array.isArray(p1Input) ? p1Input : [p1Input];
  const p2Team = Array.isArray(p2Input) ? p2Input : [p2Input];
  if(!p1Team.length || !p2Team.length)throw new Error('出战队列不能为空');
  const p1First = p1Team[0];
  const p2First = p2Team[0];

  return {
    frame: 0,
    openingFrames: countdown ? OPENING_FRAMES : 0,
    roundNumber: 1,
    roundTimerFrames: ROUND_TIME_FRAMES,
    matchRule,
    roundTransitionFrames: 0,
    pendingRoundWinner: null,
    hitstopFrames: 0,
    nextEntityId: 1,
    rngState: 0x5f5bdded,
    winnerSlot: null,
    teams: [
      {
        rosterIds: p1Team.map((c) => c.id),
        activeIndex: 0,
        defeatedCount: 0,
        scrollId: scrolls[0],
      },
      {
        rosterIds: p2Team.map((c) => c.id),
        activeIndex: 0,
        defeatedCount: 0,
        scrollId: scrolls[1],
      },
    ],
    fighters: [
      createFighter(0, p1First, 470, 125, 1, scrolls[0]),
      createFighter(1, p2First, 930, 125, -1, scrolls[1]),
    ],
    projectiles: [],
    decoys: [],
    groundItems: [],
    hazardZones: [],
    minions: [],
    events: [],
  };
}

/**
 * 3v3 决斗场车轮战小局切换：
 * - 胜方存活角色继续留场：保留剩余血量 + 回复 15% 最大血量 + 保留奥义豆，重置技能/替身 CD 与站位
 * - 败方换上下一位满血角色上阵
 */
function advanceNextTeamRound(
  world: WorldState,
  configs: [NinjaConfig, NinjaConfig],
  resolveConfig?: (id: string) => NinjaConfig
): void {
  const winner = world.pendingRoundWinner;
  world.pendingRoundWinner = null;
  world.roundNumber += 1;
  world.roundTimerFrames = ROUND_TIME_FRAMES;
  world.hitstopFrames = 0;
  if (world.openingFrames > 0) {
    world.openingFrames = world.frame + OPENING_FRAMES;
  }

  // 清空上一小局残留物（飞行道具、木桩、掉落刀、地面裂痕、驻场小狗）
  world.projectiles = [];
  world.decoys = [];
  world.groundItems = [];
  world.hazardZones = [];
  world.minions = [];

  for (const slot of [0, 1] as const) {
    const team = world.teams[slot];
    const startX = slot === 0 ? 470 : 930;
    const facing: 1 | -1 = slot === 0 ? 1 : -1;
    const survived = winner === slot;

    if (survived) {
      const current = world.fighters[slot];
      const currentCfg = resolveConfig ? resolveConfig(current.ninjaId) : configs[slot];
      const bonusHealPct = current.jingen?.executeBonusHeal ? JINGEN_EXECUTE_BONUS_HEAL_PCT : 0;
      const healAmount = Math.trunc((current.maxHp * (ROUND_WIN_HEAL_PCT + bonusHealPct)) / 100);
      const nextHp = Math.min(current.maxHp, Math.max(1, current.hp) + healAmount);
      const savedChakra = current.chakra;
      const fresh = createFighter(slot, currentCfg, startX, 125, facing, team.scrollId);
      fresh.hp = nextHp;
      fresh.chakra = savedChakra;
      // Fresh fighters on both sides start each bout with all cooldowns cleared.
      world.fighters[slot] = fresh;
    } else {
      team.activeIndex = Math.min(team.defeatedCount, team.rosterIds.length - 1);
      const nextId = team.rosterIds[team.activeIndex];
      const nextCfg = resolveConfig ? resolveConfig(nextId) : configs[slot];
      world.fighters[slot] = createFighter(slot, nextCfg, startX, 125, facing, team.scrollId);
    }
  }
}

function cloneFighterState(fighter: FighterEntity): FighterEntity {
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
 * 确定性单帧步进函数（核心入口，60Hz）
 * 保证相同初始 WorldState + 相同 FrameInputs 序列在任何端上产生完全一致的下一帧状态。
 */
export function stepWorld(
  world: WorldState,
  inputs: FrameInputs,
  configs: [NinjaConfig, NinjaConfig],
  resolveConfig?: (id: string) => NinjaConfig
): void {
  world.events = [];
  world.frame += 1;
  // Advance lockstep and rollback snapshots, but no combat, timers or input buffers.
  if (world.frame <= world.openingFrames) return;

  if (world.winnerSlot !== null) {
    // 决出胜负后仍允许慢速落地物理结算，但不响应新输入
    stepFighterPhysics(world.fighters[0]);
    stepFighterPhysics(world.fighters[1]);
    return;
  }

  // 3v3 决斗场换人过渡期：冻结新输入，待倒计时结束自动切换下位角色开打！
  if (world.roundTransitionFrames > 0) {
    stepFighterPhysics(world.fighters[0]);
    stepFighterPhysics(world.fighters[1]);
    world.roundTransitionFrames -= 1;
    if (world.roundTransitionFrames === 0) {
      advanceNextTeamRound(world, configs, resolveConfig);
    }
    return;
  }

  // 命中顿帧（Hitstop）：冻结逻辑步进以强化打击感
  if (world.hitstopFrames > 0) {
    // Preserve button edges during hitstop without buffering movement or auto-repeating held buttons.
    for (const f of world.fighters) {
      const bits = f.slot === 0 ? inputs.p1 : inputs.p2;
      const buttons = InputBit.ATTACK | InputBit.SKILL1 | InputBit.SKILL2 |
        InputBit.ULTIMATE | InputBit.SUBSTITUTE | InputBit.SCROLL;
      const presses = bits & ~f.prevInputBits & buttons;
      if (presses) f.stopFacing = getHorizontalAxis(bits);
      f.stopPresses |= presses;
      f.prevInputBits = bits;
    }
    world.hitstopFrames -= 1;
    return;
  }

  // 回合倒计时
  if (world.roundTimerFrames > 0) {
    world.roundTimerFrames -= 1;
    if (world.roundTimerFrames === 0) {
      const [f0, f1] = world.fighters;
      const ratio0 = Math.trunc((f0.hp * 10000) / f0.maxHp);
      const ratio1 = Math.trunc((f1.hp * 10000) / f1.maxHp);
      handleRoundElimination(world, ratio0 > ratio1 ? 0 : ratio1 > ratio0 ? 1 : -1);
      return;
    }
  }

  const [f0, f1] = world.fighters;

  if(resolveConfig && (configs[0].id!==f0.ninjaId || configs[1].id!==f1.ninjaId)){
    configs = [resolveConfig(f0.ninjaId),resolveConfig(f1.ninjaId)];
  }
  // 1. 状态机推进（双方基于同一帧步进前的对手只读快照对称更新，秘卷伤害延后两阶段统一结算）
  const preFsmFighters: [FighterEntity, FighterEntity] = [
    cloneFighterState(f0),
    cloneFighterState(f1),
  ];
  const pendingScrollHits: PendingScrollHit[] = [];
  for (const f of [f0, f1]) {
    const bits = f.slot === 0 ? inputs.p1 : inputs.p2;
    const oppSlot = f.slot === 0 ? 1 : 0;
    f.prevInputBits &= ~f.stopPresses;
    stepFighterFSM(
      world,
      f,
      preFsmFighters[oppSlot],
      configs[f.slot],
      bits | f.stopPresses,
      configs[oppSlot],
      pendingScrollHits
    );
    f.stopPresses = 0;
    f.stopFacing = 0;
    f.prevInputBits = bits;
  }
  resolvePendingScrollHits(world, configs, pendingScrollHits);

  // 2. 2.5D 定点物理推进
  stepFighterPhysics(f0);
  stepFighterPhysics(f1);

  // 3. 飞行道具推进与生命周期清理（投掷主武器未命中则插在地上等待拾取）
  for (const proj of world.projectiles) {
    if(proj.kind==='BASKETBALL') advanceBall(world,proj);
    else {proj.x+=proj.vx;proj.remainingFrames--;}
    if (proj.hitCooldownFrames > 0) proj.hitCooldownFrames -= 1;
  }

  // 4. 替身木桩生命周期
  for (const decoy of world.decoys) {
    decoy.remainingFrames -= 1;
  }
  world.decoys = world.decoys.filter((d) => d.remainingFrames > 0);

  // 4.5 驻场 AI 助战小狗步进（确定性自主追击、包抄 Z 轴、前摇蓄力、飞扑撕咬与冷却调整）
  for (const m of world.minions) {
    m.remainingFrames -= 1;
    m.stateFrame += 1;
    if (m.hurtCooldownFrames > 0) m.hurtCooldownFrames -= 1;

    const enemy = world.fighters[m.ownerSlot === 0 ? 1 : 0];
    const targetZ = clampInt(enemy.z + m.flankOffsetZ, ARENA_MIN_Z, ARENA_MAX_Z);
    const dx = enemy.x - m.x;
    const dz = targetZ - m.z;

    switch (m.aiState) {
      case 'CHASE': {
        m.facing = dx === 0 ? m.facing : dx > 0 ? 1 : -1;
        const absDx = Math.abs(dx);
        const absDz = Math.abs(enemy.z - m.z);

        // 进入扑咬射程（X 距 <= 82px，Z 距 <= 28px）且对手存活 -> 进入前摇蓄力
        if (absDx <= toFp(82) && absDz <= toFp(28) && enemy.state !== 'KO') {
          m.aiState = 'WINDUP';
          m.stateFrame = 0;
          m.vx = 0;
          m.vz = 0;
        } else {
          const moveX = absDx > toFp(50) ? (dx > 0 ? m.moveSpeedX : -m.moveSpeedX) : 0;
          const moveZ =
            Math.abs(dz) > toFp(12)
              ? dz > 0
                ? m.moveSpeedZ
                : -m.moveSpeedZ
              : Math.abs(enemy.z - m.z) > toFp(18)
                ? enemy.z > m.z
                  ? m.moveSpeedZ
                  : -m.moveSpeedZ
                : 0;
          m.vx = moveX;
          m.vz = moveZ;
        }
        break;
      }

      case 'WINDUP': {
        m.facing = dx === 0 ? m.facing : dx > 0 ? 1 : -1;
        m.vx = 0;
        m.vz = 0;
        if (m.stateFrame >= 10) {
          m.aiState = 'POUNCE';
          m.stateFrame = 0;
          m.hasHitCurrentPounce = false;
          m.vx = m.facing * toFp(8.6);
          m.vy = toFp(4.6);
          // 轻微朝敌人当前 Z 靠拢
          m.vz = Math.abs(enemy.z - m.z) > toFp(10) ? (enemy.z > m.z ? toFp(1.8) : -toFp(1.8)) : 0;
        }
        break;
      }

      case 'POUNCE': {
        m.vx = Math.trunc((m.vx * 90) / 100);
        m.vz = Math.trunc((m.vz * 85) / 100);
        if (m.stateFrame >= 14) {
          m.aiState = 'COOLDOWN';
          m.stateFrame = 0;
          m.vx = -m.facing * toFp(2.2);
          m.vz = 0;
        }
        break;
      }

      case 'COOLDOWN': {
        m.vx = Math.trunc((m.vx * 84) / 100);
        m.vz = 0;
        if (m.stateFrame >= 28) {
          m.aiState = 'CHASE';
          m.stateFrame = 0;
        }
        break;
      }
    }

    // 驻场小狗 2.5D 位移与小跳重力
    m.x = clampInt(m.x + m.vx, ARENA_MIN_X, ARENA_MAX_X);
    m.z = clampInt(m.z + m.vz, ARENA_MIN_Z, ARENA_MAX_Z);
    if (m.y > 0 || m.vy !== 0) {
      m.y += m.vy;
      m.vy -= GRAVITY_FP;
      if (m.y <= 0) {
        m.y = 0;
        m.vy = 0;
      }
    }
  }

  // 5. 3D-AABB 战斗判定（先结算碰撞，确保最后 1 帧命中也算命中）
  resolveCombatCollisions(world, configs);

  // 5.5 御剑双形态环身剑气与四剑剑阵持续判定（双端公平推进，淘汰统一由 flushRoundElimination 结算）
  tickCkSword(world, f0, f1, configs[1]);
  tickCkSword(world, f1, f0, configs[0]);

  world.minions = world.minions.filter(m=>m.remainingFrames>0 && m.hp>0);

  // 6. 清理已结束的飞行道具，并将未命中的投掷短刀落地插在地面
  const survivingProjectiles = [];
  for (const p of world.projectiles) {
    const outOfBounds = p.x < ARENA_MIN_X || p.x > ARENA_MAX_X;
    const expired = p.remainingFrames <= 0 || p.hitsRemaining <= 0 || outOfBounds;
    if (!expired) {
      survivingProjectiles.push(p);
    } else if (p.isWeaponThrow && !p.hasHitAnyTarget) {
      const dropX = clampInt(p.x, ARENA_MIN_X, ARENA_MAX_X);
      const dropZ = clampInt(p.z, ARENA_MIN_Z, ARENA_MAX_Z);
      world.groundItems.push({
        id: world.nextEntityId++,
        ownerSlot: p.ownerSlot,
        kind: 'DAGGER',
        x: dropX,
        z: dropZ,
        y: 0,
        remainingFrames: GROUND_WEAPON_LIFETIME_FRAMES,
        ageFrames: 0,
      });
      world.events.push({
        type: 'WEAPON_DROP',
        slot: p.ownerSlot,
        x: dropX,
        z: dropZ,
      });
    }
  }
  world.projectiles = survivingProjectiles;

  // 7. 地面掉落武器拾取判定（捡起恢复平A并触发强化平A；超时自动归手防死锁）
  const remainingGroundItems = [];
  for (const item of world.groundItems) {
    item.ageFrames += 1;
    item.remainingFrames -= 1;

    const owner = world.fighters[item.ownerSlot];
    const inPickupRange =
      item.ageFrames >= 4 &&
      owner.state !== 'KO' &&
      owner.y <= toFp(56) &&
      Math.abs(owner.x - item.x) <= GROUND_WEAPON_PICKUP_X_FP &&
      Math.abs(owner.z - item.z) <= GROUND_WEAPON_PICKUP_Z_FP;

    if (inPickupRange) {
      owner.weaponDropped = false;
      owner.empoweredBasicFrames = EMPOWERED_BASIC_DURATION_FRAMES;
      world.events.push({
        type: 'WEAPON_PICKUP',
        slot: item.ownerSlot,
        x: item.x,
        z: item.z,
        empowered: true,
      });
    } else if (item.remainingFrames <= 0) {
      owner.weaponDropped = false;
      world.events.push({
        type: 'WEAPON_PICKUP',
        slot: item.ownerSlot,
        x: owner.x,
        z: owner.z,
        empowered: false,
      });
    } else {
      remainingGroundItems.push(item);
    }
  }
  world.groundItems = remainingGroundItems;

  // 8. 地面持续伤害区域（如狗爷 3 技能结束后留下的小裂痕，敌人碰到持续扣血）
  const remainingHazards = [];
  for (const hz of world.hazardZones) {
    hz.remainingFrames -= 1;
    if (hz.tickCooldownFrames > 0) hz.tickCooldownFrames -= 1;

    if (hz.remainingFrames > 0 && world.winnerSlot === null && !world.roundTransitionFrames) {
      const enemySlot = hz.ownerSlot === 0 ? 1 : 0;
      const enemy = world.fighters[enemySlot];
      const enemyCfg = configs[enemySlot];
      const halfW = Math.trunc(hz.width / 2);

      // 风杀阵持续吸附效果：把附近敌人拉向风眼中心
      if (
        hz.pullStrength &&
        hz.pullStrength > 0 &&
        enemy.y <= toFp(85) &&
        !isFighterInvulnerable(enemy, enemyCfg) &&
        Math.abs(enemy.x - hz.x) <= halfW + toFp(55) &&
        Math.abs(enemy.z - hz.z) <= hz.zHalfWidth + toFp(38)
      ) {
        const pullDx = hz.x - enemy.x;
        const pullDz = hz.z - enemy.z;
        if (Math.abs(pullDx) > toFp(8)) {
          enemy.x = clampInt(enemy.x + (pullDx > 0 ? hz.pullStrength : -hz.pullStrength), ARENA_MIN_X, ARENA_MAX_X);
        }
        if (Math.abs(pullDz) > toFp(8)) {
          const zPull = Math.trunc(hz.pullStrength * 65 / 100);
          enemy.z = clampInt(enemy.z + (pullDz > 0 ? zPull : -zPull), ARENA_MIN_Z, ARENA_MAX_Z);
        }
      }

      if (
        hz.tickCooldownFrames === 0 &&
        enemy.y <= (hz.kind === 'WIND_VORTEX' ? toFp(80) : toFp(26)) &&
        !isFighterInvulnerable(enemy, enemyCfg) &&
        Math.abs(enemy.x - hz.x) <= halfW &&
        Math.abs(enemy.z - hz.z) <= hz.zHalfWidth
      ) {
        hz.tickCooldownFrames = hz.tickIntervalFrames;
        enemy.hp = Math.max(0, enemy.hp - hz.damagePerTick);
        world.events.push({
          type: 'HIT',
          attackerSlot: hz.ownerSlot,
          defenderSlot: enemySlot,
          x: enemy.x,
          z: enemy.z,
          y: enemy.y + toFp(24),
          damage: hz.damagePerTick,
          comboCount: 0,
          isAir: false,
          isUltimate: false,
          blockedByArmor: false,
        });
        if (enemy.hp <= 0) {
          enemy.state = 'KO';
          enemy.stateFrame = 0;
          enemy.currentMove = null;
        }
      }

      remainingHazards.push(hz);
    }
  }
  world.hazardZones = remainingHazards;
  flushRoundElimination(world);
}

/**
 * 深拷贝世界快照（供回滚网络代码与录像系统使用）
 */
export function cloneWorldState(world: WorldState): WorldState {
  return {
    frame: world.frame,
    openingFrames: world.openingFrames,
    roundNumber: world.roundNumber,
    roundTimerFrames: world.roundTimerFrames,
    matchRule: world.matchRule,
    roundTransitionFrames: world.roundTransitionFrames,
    pendingRoundWinner: world.pendingRoundWinner,
    hitstopFrames: world.hitstopFrames,
    nextEntityId: world.nextEntityId,
    rngState: world.rngState,
    winnerSlot: world.winnerSlot,
    teams: [
      { ...world.teams[0], rosterIds: [...world.teams[0].rosterIds] },
      { ...world.teams[1], rosterIds: [...world.teams[1].rosterIds] },
    ],
    fighters: [
      cloneFighterState(world.fighters[0]),
      cloneFighterState(world.fighters[1]),
    ],
    projectiles: world.projectiles.map((p) => ({ ...p })),
    decoys: world.decoys.map((d) => ({ ...d })),
    groundItems: world.groundItems.map((g) => ({ ...g })),
    minions: world.minions.map(m=>({...m})),
    hazardZones: world.hazardZones.map((h) => ({ ...h })),
    events: [],
  };
}

/**
 * 确定性 32-bit FNV-1a 状态校验和（用于联机帧同步一致性校验，第一时间发现不同步）
 */
export function computeWorldHash(world: WorldState): number {
  let hash = 0x811c9dc5;
  const mix = (n: number): void => {
    hash ^= n & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (n >>> 8) & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (n >>> 16) & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (n >>> 24) & 0xff;
    hash = Math.imul(hash, 0x01000193);
  };

  mix(world.frame);
  mix(world.openingFrames);
  mix(world.roundNumber);
  mix(world.roundTimerFrames);
  mix(world.matchRule === 'URF' ? 1 : 0);
  mix(world.roundTransitionFrames);
  mix(world.pendingRoundWinner ?? 99);
  mix(world.hitstopFrames);
  mix(world.rngState);
  mix(world.winnerSlot ?? 99);
  for (const t of world.teams) {
    mix(t.activeIndex);
    mix(t.defeatedCount);
    mix(t.rosterIds.length);
    for(const id of t.rosterIds){
      mix(id.length);
      for(const char of id)mix(char.charCodeAt(0));
    }
  }

  for (const f of world.fighters) {
    mix(f.x);
    mix(f.z);
    mix(f.y);
    mix(f.vx);
    mix(f.vz);
    mix(f.vy);
    mix(f.facing);
    mix(f.hp);
    mix(f.chakra);
    mix(f.stateFrame);
    mix(f.moveGrantedGuardChakra ? 1 : 0);
    mix(f.linkedSkill ? 1 : 0);
    if(f.jingen){
      const j=f.jingen;
      mix(j.x);mix(j.z);mix(j.life);mix(j.facing);mix(j.echo?1:0);
      mix(j.stage);mix(j.window);mix(j.executionAt);mix(+j.executeBonusHeal);
      mix(+j.bodyHit);mix(+j.hooked);mix(+j.slashPaid);mix(+j.mirrorPaid);mix(j.swapFrames);
      for(const id of f.moveHitIds)for(const ch of id)mix(ch.charCodeAt(0));
    }
    if(f.ck){
      const c=f.ck;
      mix(c.swordFormFrames);mix(c.swordFormPaid?1:0);mix(c.orbitTickFrames);mix(c.arrayFrames);
      mix(c.arrayX);mix(c.arrayZ);mix(c.arrayTickFrames);mix(c.arraySwordIdx);
    }
    if(f.goudieAdult){
      mix(f.goudieAdult.ultCenterX);mix(f.goudieAdult.ultCenterZ);
    }
    if(f.prince){
      const p=f.prince;
      mix(p.charge);mix(p.swords);mix(p.swordTimer);mix(p.swordFireCd);mix(p.defenseFrames);mix(p.empoweredCast?1:0);
    }
    mix(f.prevInputBits);
    mix(f.stopPresses);
    mix(f.autoRepeatDelay);
    mix(f.stopFacing);
    mix(f.bufferedFacing);
    mix(f.comboCount);
    mix(f.comboDamage);
    mix(f.protectionDamage);
    mix(f.protectionHits);
    mix(f.protectionHoldFrames);
    mix(f.airHitsTaken);
    mix(f.invulnFrames);
    mix(f.subCooldownFrames);
    mix(f.skill1CooldownFrames);
    mix(f.skill2CooldownFrames);
    mix(f.ultimateCooldownFrames);
    mix(f.scrollWindupFrames);
    mix(f.scrollCooldownFrames);
    mix(f.scrollArmorFrames);
    mix(f.skill2Stage2Frames);
    mix(f.weaponDropped ? 1 : 0);
    mix(f.empoweredBasicFrames);
    mix(f.ultEmpoweredBasicFrames);
    mix(f.stackedEmpoweredActive ? 1 : 0);
    mix(f.berserkFrames);
    mix(f.grabbedByTailFrames);
    mix(f.bambooTrapFrames);
    mix(f.speedBoostFrames);
    mix(f.slowFrames);
    mix(f.protectionActive ? 1 : 0);
  }

  mix(world.projectiles.length);
  for (const p of world.projectiles) {
    mix(p.id);
    mix(p.x);
    mix(p.z);
    mix(p.y);
    mix(p.hitsRemaining);
    mix(p.hitCooldownFrames);
    mix(p.vx);
    if(p.kind==='BASKETBALL'){
      mix(p.ballMode==='fire'?2:p.ballMode==='return'?1:0);
      mix(p.remainingFrames);mix(Number(p.grantedChakra));mix(p.ownerSlot);
    }
  }

  mix(world.groundItems.length);
  for (const g of world.groundItems) {
    mix(g.id);
    mix(g.x);
    mix(g.z);
    mix(g.remainingFrames);
  }

  mix(world.hazardZones.length);
  for (const h of world.hazardZones) {
    mix(h.id);
    mix(h.x);
    mix(h.z);
    mix(h.remainingFrames);
    mix(h.tickCooldownFrames);
  }

  mix(world.minions.length);
  for (const m of world.minions) {
    mix(m.id);
    mix(m.ownerSlot);
    mix(m.vx); mix(m.vy); mix(m.vz); mix(m.facing);
    mix(m.hurtCooldownFrames);
    mix(m.hasHitCurrentPounce ? 1 : 0);
    mix(['CHASE','WINDUP','POUNCE','COOLDOWN'].indexOf(m.aiState));
    mix(m.x);
    mix(m.z);
    mix(m.y);
    mix(m.hp);
    mix(m.remainingFrames);
    mix(m.stateFrame);
  }

  return hash >>> 0;
}