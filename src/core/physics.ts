import {
  AIR_COMBO_EXTRA_GRAVITY_FP,
  ARENA_MAX_X,
  ARENA_MAX_Z,
  ARENA_MIN_X,
  ARENA_MIN_Z,
  GRAVITY_FP,
  GROUND_FRICTION_PCT,
  KNOCKDOWN_BASE_FRAMES,
  PROTECTION_FALL_GRAVITY_FP,
  YELLOW_PROTECTION_DAMAGE_THRESHOLD,
  YELLOW_PROTECTION_EXTRA_GRAVITY_FP,
} from './constants';
import type { Box3D, FighterEntity } from './types';

export function clampInt(val: number, min: number, max: number): number {
  if (val < min) return min;
  if (val > max) return max;
  return val;
}

export function boxesOverlap3D(a: Box3D, b: Box3D): boolean {
  return (
    a.minX < b.maxX &&
    a.maxX > b.minX &&
    a.minY < b.maxY &&
    a.maxY > b.minY &&
    a.minZ < b.maxZ &&
    a.maxZ > b.minZ
  );
}

/**
 * 2.5D 定点数物理步进：处理 X/Z 移动、Y 轴重力、落地进入倒地、以及边缘约束。
 */
export function stepFighterPhysics(fighter: FighterEntity): void {
  fighter.x = clampInt(fighter.x + fighter.vx, ARENA_MIN_X, ARENA_MAX_X);
  fighter.z = clampInt(fighter.z + fighter.vz, ARENA_MIN_Z, ARENA_MAX_Z);

  // 水平速度衰减（自由移动或可转向滚球招式下保留完整操控速度）
  if (fighter.state !== 'MOVE' && fighter.state !== 'ATTACK') {
    fighter.vx = Math.trunc((fighter.vx * GROUND_FRICTION_PCT) / 100);
    if (Math.abs(fighter.vx) < 12) fighter.vx = 0;
    fighter.vz = 0;
  } else if (fighter.state === 'ATTACK') {
    fighter.vx = Math.trunc((fighter.vx * GROUND_FRICTION_PCT) / 100);
    if (Math.abs(fighter.vx) < 12) fighter.vx = 0;
    fighter.vz = Math.trunc((fighter.vz * GROUND_FRICTION_PCT) / 100);
    if (Math.abs(fighter.vz) < 12) fighter.vz = 0;
  }

  // 垂直浮空物理
  if (fighter.y > 0 || fighter.vy !== 0) {
    const yellowProtected =
      !fighter.protectionActive && fighter.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD;
    let gravity = GRAVITY_FP;
    if (fighter.state === 'AIRBORNE') {
      gravity = fighter.protectionActive
        ? PROTECTION_FALL_GRAVITY_FP
        : GRAVITY_FP +
          fighter.airHitsTaken * AIR_COMBO_EXTRA_GRAVITY_FP +
          (yellowProtected ? YELLOW_PROTECTION_EXTRA_GRAVITY_FP : 0);
    }

    fighter.y += fighter.vy;
    fighter.vy -= gravity;

    // 落地判定
    if (fighter.y <= 0) {
      fighter.y = 0;
      if (fighter.state === 'AIRBORNE') {
        // 首次高速砸地可产生微小弹地效果（未进入黄保/红保时）
        if (!fighter.protectionActive && !yellowProtected && fighter.vy < -900) {
          fighter.vy = Math.trunc(-fighter.vy / 4);
        } else {
          fighter.vy = 0;
          fighter.state = 'KNOCKDOWN';
          fighter.stateFrame = 0;
          fighter.knockdownFrames = KNOCKDOWN_BASE_FRAMES;
        }
      } else {
        fighter.vy = 0;
      }
    }
  }
}
