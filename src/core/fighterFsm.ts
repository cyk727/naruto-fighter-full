import {
  ARENA_MAX_X,
  ARENA_MIN_X,
  SUB_COOLDOWN_FRAMES,
  SUB_INVULN_FRAMES,
  SUB_LOG_LIFETIME_FRAMES,
  SUB_STATE_FRAMES,
  SUB_TELEPORT_OFFSET_PX,
  WAKEUP_FRAMES,
  WAKEUP_INVULN_FRAMES,
  toFp,
} from './constants';
import { getDepthAxis, getHorizontalAxis, isJustPressed } from './input';
import { clampInt } from './physics';
import type {
  FighterEntity,
  MoveSlot,
  NinjaConfig,
  WorldState,
} from './types';
import { InputBit } from './types';

function canUseMove(fighter: FighterEntity, config: NinjaConfig, slot: MoveSlot): boolean {
  const move = config.moves[slot];
  if (fighter.chakra < move.chakraCost) return false;
  if (slot === 'SKILL1' && fighter.skill1CooldownFrames > 0) return false;
  if (slot === 'SKILL2' && fighter.skill2CooldownFrames > 0) return false;
  return true;
}

function startMove(
  world: WorldState,
  fighter: FighterEntity,
  config: NinjaConfig,
  slot: MoveSlot
): void {
  const move = config.moves[slot];
  fighter.state = 'ATTACK';
  fighter.stateFrame = 0;
  fighter.currentMove = slot;
  fighter.moveHitIds = [];
  fighter.moveGrantedChakra = false;
  fighter.bufferedMove = null;
  fighter.vx = 0;
  fighter.vz = 0;

  if (move.chakraCost > 0) {
    fighter.chakra = Math.max(0, fighter.chakra - move.chakraCost);
  }
  if (slot === 'SKILL1') {
    fighter.skill1CooldownFrames = move.cooldownFrames;
  } else if (slot === 'SKILL2') {
    fighter.skill2CooldownFrames = move.cooldownFrames;
  }

  if (slot === 'ULTIMATE') {
    world.events.push({
      type: 'ULTIMATE_CAST',
      slot: fighter.slot,
      moveName: move.name,
    });
  }
}

function tryTriggerSubstitution(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  bits: number
): boolean {
  if (!isJustPressed(bits, fighter.prevInputBits, InputBit.SUBSTITUTE)) {
    return false;
  }
  if (fighter.subCooldownFrames > 0) {
    return false;
  }
  const canSub =
    fighter.state === 'HITSTUN' ||
    fighter.state === 'AIRBORNE' ||
    fighter.state === 'KNOCKDOWN';
  if (!canSub) {
    return false;
  }

  const fromX = fighter.x;
  const fromZ = fighter.z;

  // 原地留下替身木桩
  world.decoys.push({
    id: world.nextEntityId++,
    ownerSlot: fighter.slot,
    x: fromX,
    z: fromZ,
    y: fighter.y,
    remainingFrames: SUB_LOG_LIFETIME_FRAMES,
  });

  // 瞬移至对手背后安全位
  const desiredX = opponent.x - opponent.facing * toFp(SUB_TELEPORT_OFFSET_PX);
  fighter.x = clampInt(desiredX, ARENA_MIN_X, ARENA_MAX_X);
  fighter.z = opponent.z;
  fighter.y = 0;
  fighter.vx = 0;
  fighter.vz = 0;
  fighter.vy = 0;
  fighter.facing = fighter.x <= opponent.x ? 1 : -1;

  fighter.state = 'SUBSTITUTION';
  fighter.stateFrame = 0;
  fighter.currentMove = null;
  fighter.bufferedMove = null;
  fighter.invulnFrames = SUB_INVULN_FRAMES;
  fighter.subCooldownFrames = SUB_COOLDOWN_FRAMES;
  fighter.protectionActive = false;
  fighter.comboCount = 0;
  fighter.comboDamage = 0;
  fighter.airHitsTaken = 0;

  world.events.push({
    type: 'SUBSTITUTION',
    slot: fighter.slot,
    fromX,
    fromZ,
    toX: fighter.x,
    toZ: fighter.z,
  });

  return true;
}

function pickRequestedAttack(
  fighter: FighterEntity,
  config: NinjaConfig,
  bits: number,
  allowed?: MoveSlot[]
): MoveSlot | null {
  const candidates: Array<[InputBit, MoveSlot]> = [
    [InputBit.ULTIMATE, 'ULTIMATE'],
    [InputBit.SKILL2, 'SKILL2'],
    [InputBit.SKILL1, 'SKILL1'],
  ];

  for (const [bit, slot] of candidates) {
    if (isJustPressed(bits, fighter.prevInputBits, bit)) {
      if ((!allowed || allowed.includes(slot)) && canUseMove(fighter, config, slot)) {
        return slot;
      }
    }
  }

  if (isJustPressed(bits, fighter.prevInputBits, InputBit.ATTACK)) {
    if (!allowed) {
      return 'A1';
    }
    const nextNormal = allowed.find((m) => m === 'A2' || m === 'A3' || m === 'A4');
    if (nextNormal && canUseMove(fighter, config, nextNormal)) {
      return nextNormal;
    }
  }

  return null;
}

function resetComboTracking(fighter: FighterEntity): void {
  fighter.comboCount = 0;
  fighter.comboDamage = 0;
  fighter.airHitsTaken = 0;
  fighter.protectionActive = false;
}

/**
 * 忍者有限状态机单帧更新
 */
export function stepFighterFSM(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  config: NinjaConfig,
  bits: number
): void {
  // 倒计时递减
  if (fighter.invulnFrames > 0) fighter.invulnFrames -= 1;
  if (fighter.subCooldownFrames > 0) fighter.subCooldownFrames -= 1;
  if (fighter.skill1CooldownFrames > 0) fighter.skill1CooldownFrames -= 1;
  if (fighter.skill2CooldownFrames > 0) fighter.skill2CooldownFrames -= 1;

  if (fighter.state === 'KO') {
    fighter.stateFrame += 1;
    fighter.prevInputBits = bits;
    return;
  }

  // 优先检查替身术（受击/浮空/倒地均可瞬间触发）
  if (tryTriggerSubstitution(world, fighter, opponent, bits)) {
    fighter.prevInputBits = bits;
    return;
  }

  fighter.stateFrame += 1;

  switch (fighter.state) {
    case 'IDLE':
    case 'MOVE': {
      resetComboTracking(fighter);

      // 允许在自由态发起普攻/技能/奥义
      const requested = pickRequestedAttack(fighter, config, bits);
      if (requested) {
        const dx = getHorizontalAxis(bits);
        if (dx !== 0) fighter.facing = dx;
        startMove(world, fighter, config, requested);
        break;
      }

      const dx = getHorizontalAxis(bits);
      const dz = getDepthAxis(bits);
      if (dx !== 0 || dz !== 0) {
        fighter.state = 'MOVE';
        if (dx !== 0) fighter.facing = dx;
        // 对角线移动速度归一（整数近似 71/100）
        const diagPct = dx !== 0 && dz !== 0 ? 71 : 100;
        fighter.vx = Math.trunc((dx * toFp(config.moveSpeedX) * diagPct) / 100);
        fighter.vz = Math.trunc((dz * toFp(config.moveSpeedZ) * diagPct) / 100);
      } else {
        fighter.state = 'IDLE';
        fighter.vx = 0;
        fighter.vz = 0;
      }
      break;
    }

    case 'ATTACK': {
      const moveSlot = fighter.currentMove;
      if (!moveSlot) {
        fighter.state = 'IDLE';
        break;
      }
      const move = config.moves[moveSlot];

      // 1. 施放招式自带的位移脉冲
      for (const m of move.motions) {
        if (m.frame === fighter.stateFrame) {
          fighter.vx = fighter.facing * toFp(m.vx);
          if (m.vy !== undefined) {
            fighter.vy = toFp(m.vy);
          }
        }
      }

      // 2. 生成飞行道具
      if (move.projectiles) {
        for (const p of move.projectiles) {
          if (p.frame === fighter.stateFrame) {
            const spawnX = fighter.x + fighter.facing * toFp(p.offsetX);
            const spawnY = fighter.y + toFp(p.offsetY);
            world.projectiles.push({
              id: world.nextEntityId++,
              ownerSlot: fighter.slot,
              kind: p.kind,
              x: spawnX,
              z: fighter.z,
              y: spawnY,
              vx: fighter.facing * toFp(p.speedX),
              facing: fighter.facing,
              width: toFp(p.width),
              height: toFp(p.height),
              zHalfWidth: toFp(p.zHalfWidth),
              remainingFrames: p.lifetimeFrames,
              hitsRemaining: p.maxHits,
              hitCooldownFrames: 0,
              hitIntervalFrames: p.hitIntervalFrames,
              grantedChakra: false,
              damage: p.damage,
              hitstunFrames: p.hitstunFrames,
              hitstopFrames: p.hitstopFrames,
              knockbackX: p.knockbackX,
              launchY: p.launchY,
              hitsGrounded: p.hitsGrounded,
              forceKnockdown: Boolean(p.forceKnockdown),
              chakraGain: p.chakraGain,
            });
            world.events.push({
              type: 'PROJECTILE_SPAWN',
              kind: p.kind,
              x: spawnX,
              z: fighter.z,
              y: spawnY,
            });
          }
        }
      }

      // 3. 输入缓冲与取消派生（如 1A->2A->3A->4A 或普攻取消接螺旋丸/千鸟）
      if (move.cancelWindow) {
        const queued = pickRequestedAttack(
          fighter,
          config,
          bits,
          move.cancelWindow.nextMoves
        );
        if (queued) {
          fighter.bufferedMove = queued;
        }

        if (
          fighter.bufferedMove &&
          fighter.stateFrame >= move.cancelWindow.startFrame &&
          fighter.stateFrame <= move.cancelWindow.endFrame &&
          canUseMove(fighter, config, fighter.bufferedMove)
        ) {
          const dx = getHorizontalAxis(bits);
          if (dx !== 0) fighter.facing = dx;
          startMove(world, fighter, config, fighter.bufferedMove);
          break;
        }
      }

      // 4. 招式结束回到待机
      if (fighter.stateFrame >= move.totalFrames) {
        fighter.state = 'IDLE';
        fighter.stateFrame = 0;
        fighter.currentMove = null;
        fighter.bufferedMove = null;
      }
      break;
    }

    case 'HITSTUN': {
      if (fighter.stateFrame >= fighter.hitstunFrames) {
        fighter.state = 'IDLE';
        fighter.stateFrame = 0;
        resetComboTracking(fighter);
      }
      break;
    }

    case 'AIRBORNE': {
      // 浮空状态的落地转换由 stepFighterPhysics 负责
      break;
    }

    case 'KNOCKDOWN': {
      if (fighter.stateFrame >= fighter.knockdownFrames) {
        fighter.state = 'WAKEUP';
        fighter.stateFrame = 0;
        fighter.invulnFrames = Math.max(fighter.invulnFrames, WAKEUP_INVULN_FRAMES);
        resetComboTracking(fighter);
      }
      break;
    }

    case 'WAKEUP': {
      if (fighter.stateFrame >= WAKEUP_FRAMES) {
        fighter.state = 'IDLE';
        fighter.stateFrame = 0;
      }
      break;
    }

    case 'SUBSTITUTION': {
      // 替身术落地极短硬直后即可取消反打
      if (fighter.stateFrame >= 3) {
        const requested = pickRequestedAttack(fighter, config, bits);
        if (requested) {
          startMove(world, fighter, config, requested);
          break;
        }
      }
      if (fighter.stateFrame >= SUB_STATE_FRAMES) {
        fighter.state = 'IDLE';
        fighter.stateFrame = 0;
      }
      break;
    }
  }

  fighter.prevInputBits = bits;
}
