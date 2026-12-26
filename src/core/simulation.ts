import {
  ARENA_MAX_X,
  ARENA_MIN_X,
  ROUND_TIME_FRAMES,
  toFp,
} from './constants';
import { resolveCombatCollisions } from './combat';
import { stepFighterFSM } from './fighterFsm';
import { stepFighterPhysics } from './physics';
import type {
  FighterEntity,
  FrameInputs,
  NinjaConfig,
  PlayerSlot,
  WorldState,
} from './types';

function createFighter(
  slot: PlayerSlot,
  config: NinjaConfig,
  startXPx: number,
  startZPx: number,
  facing: 1 | -1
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
    bufferedMove: null,
    hitstunFrames: 0,
    knockdownFrames: 0,
    invulnFrames: 0,
    protectionActive: false,
    subCooldownFrames: 0,
    skill1CooldownFrames: 0,
    skill2CooldownFrames: 0,
    comboCount: 0,
    comboDamage: 0,
    airHitsTaken: 0,
    prevInputBits: 0,
  };
}

export function createInitialWorld(
  p1Config: NinjaConfig,
  p2Config: NinjaConfig
): WorldState {
  return {
    frame: 0,
    roundTimerFrames: ROUND_TIME_FRAMES,
    hitstopFrames: 0,
    nextEntityId: 1,
    winnerSlot: null,
    fighters: [
      createFighter(0, p1Config, 470, 125, 1),
      createFighter(1, p2Config, 930, 125, -1),
    ],
    projectiles: [],
    decoys: [],
    events: [],
  };
}

/**
 * 确定性单帧步进函数（核心入口，60Hz）
 * 保证相同初始 WorldState + 相同 FrameInputs 序列在任何端上产生完全一致的下一帧状态。
 */
export function stepWorld(
  world: WorldState,
  inputs: FrameInputs,
  configs: [NinjaConfig, NinjaConfig]
): void {
  world.events = [];
  world.frame += 1;

  if (world.winnerSlot !== null) {
    // 决出胜负后仍允许慢速落地物理结算，但不响应新输入
    stepFighterPhysics(world.fighters[0]);
    stepFighterPhysics(world.fighters[1]);
    return;
  }

  // 命中顿帧（Hitstop）：冻结逻辑步进以强化打击感
  if (world.hitstopFrames > 0) {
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
      world.winnerSlot = ratio0 > ratio1 ? 0 : ratio1 > ratio0 ? 1 : -1;
      world.events.push({ type: 'KO', winnerSlot: world.winnerSlot });
      return;
    }
  }

  const [f0, f1] = world.fighters;

  // 1. 状态机推进
  stepFighterFSM(world, f0, f1, configs[0], inputs.p1);
  stepFighterFSM(world, f1, f0, configs[1], inputs.p2);

  // 2. 2.5D 定点物理推进
  stepFighterPhysics(f0);
  stepFighterPhysics(f1);

  // 3. 飞行道具推进与生命周期清理
  for (const proj of world.projectiles) {
    proj.x += proj.vx;
    proj.remainingFrames -= 1;
    if (proj.hitCooldownFrames > 0) proj.hitCooldownFrames -= 1;
  }
  world.projectiles = world.projectiles.filter(
    (p) =>
      p.remainingFrames > 0 &&
      p.hitsRemaining > 0 &&
      p.x >= ARENA_MIN_X - toFp(120) &&
      p.x <= ARENA_MAX_X + toFp(120)
  );

  // 4. 替身木桩生命周期
  for (const decoy of world.decoys) {
    decoy.remainingFrames -= 1;
  }
  world.decoys = world.decoys.filter((d) => d.remainingFrames > 0);

  // 5. 3D-AABB 战斗判定
  resolveCombatCollisions(world, configs);
}

/**
 * 深拷贝世界快照（供回滚网络代码与录像系统使用）
 */
export function cloneWorldState(world: WorldState): WorldState {
  return {
    frame: world.frame,
    roundTimerFrames: world.roundTimerFrames,
    hitstopFrames: world.hitstopFrames,
    nextEntityId: world.nextEntityId,
    winnerSlot: world.winnerSlot,
    fighters: [
      { ...world.fighters[0], moveHitIds: [...world.fighters[0].moveHitIds] },
      { ...world.fighters[1], moveHitIds: [...world.fighters[1].moveHitIds] },
    ],
    projectiles: world.projectiles.map((p) => ({ ...p })),
    decoys: world.decoys.map((d) => ({ ...d })),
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
  mix(world.roundTimerFrames);
  mix(world.hitstopFrames);
  mix(world.winnerSlot ?? 99);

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
    mix(f.comboCount);
    mix(f.comboDamage);
    mix(f.invulnFrames);
    mix(f.subCooldownFrames);
    mix(f.skill1CooldownFrames);
    mix(f.skill2CooldownFrames);
    mix(f.protectionActive ? 1 : 0);
  }

  mix(world.projectiles.length);
  for (const p of world.projectiles) {
    mix(p.id);
    mix(p.x);
    mix(p.z);
    mix(p.y);
    mix(p.hitsRemaining);
  }

  return hash >>> 0;
}
