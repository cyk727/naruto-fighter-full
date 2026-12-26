import {
  computeWorldHash,
  createInitialWorld,
  stepWorld,
} from '../core/simulation';
import type { NinjaConfig, WorldState } from '../core/types';
import { InputBit } from '../core/types';
import type { ISession, SessionStatusInfo, SessionTickResult } from './types';

/**
 * 本地对战会话：支持「本地双人同屏 2P」与「单人练习 / 简易对抗 AI」，原生支持 1v1 与 3v3 决斗场车轮战
 */
export class LocalSession implements ISession {
  public readonly mode: 'training' | 'local2p';
  private readonly teams: [NinjaConfig[], NinjaConfig[]];
  private readonly roster = new Map<string,NinjaConfig>();
  private resolve = (id:string) => this.roster.get(id)!;
  private world: WorldState;
  private lastHash = 0;

  constructor(
    mode: 'training' | 'local2p',
    configs: [NinjaConfig | NinjaConfig[], NinjaConfig | NinjaConfig[]]
  ) {
    this.mode = mode;
    const t0 = Array.isArray(configs[0]) ? configs[0] : [configs[0]];
    const t1 = Array.isArray(configs[1]) ? configs[1] : [configs[1]];
    this.teams = [t0, t1];
    for(const c of [...t0,...t1])this.roster.set(c.id,c);
    this.world = createInitialWorld(t0, t1);
    this.lastHash = computeWorldHash(this.world);
  }

  public get configs(): [NinjaConfig, NinjaConfig] {
    return [
      this.resolve(this.world.fighters[0].ninjaId),
      this.resolve(this.world.fighters[1].ninjaId),
    ];
  }

  public getWorld(): WorldState {
    return this.world;
  }

  public getStatus(): SessionStatusInfo {
    return {
      mode: this.mode,
      connected: true,
      waitingForFrame: false,
      pingMs: 0,
      roomCode: null,
      localSlot: 0,
      desyncCount: 0,
      lastHash: this.lastHash,
    };
  }

  public tick(localP1Bits: number, localP2Bits: number): SessionTickResult {
    const p2Bits = this.mode === 'training' ? this.computeTrainingAiBits() : localP2Bits;
    stepWorld(this.world, { p1: localP1Bits, p2: p2Bits }, this.configs, this.resolve);
    if (this.world.frame % 30 === 0) {
      this.lastHash = computeWorldHash(this.world);
    }
    return {
      stepped: true,
      events: this.world.events,
    };
  }

  public requestRematch(): void {
    this.world = createInitialWorld(this.teams[0], this.teams[1]);
    this.lastHash = computeWorldHash(this.world);
  }

  public dispose(): void {
    // 本地会话无外部连接
  }

  /**
   * 确定性陪练 AI（仅依据 WorldState 与 frame，不使用 Math.random）
   * 若自身丢刀（如拾柒 1 技能未命中），会主动走向/冲刺去捡刀，否则对准 Z 轴进攻。
   */
  private computeTrainingAiBits(): number {
    const p1 = this.world.fighters[0];
    const ai = this.world.fighters[1];
    const f = this.world.frame;

    // 被连击满 3 下且替身就绪时，果断交替身
    if (
      (ai.state === 'HITSTUN' || ai.state === 'AIRBORNE') &&
      ai.comboCount >= 3 &&
      ai.subCooldownFrames === 0
    ) {
      return InputBit.SUBSTITUTE;
    }

    let bits = InputBit.NONE;

    // 优先寻找自己掉在地上的短刀去捡起
    const myDagger = this.world.groundItems.find((g) => g.ownerSlot === 1);
    if (myDagger) {
      const ddx = myDagger.x - ai.x;
      const ddz = myDagger.z - ai.z;
      if (Math.abs(ddz) > 1400) bits |= ddz > 0 ? InputBit.DOWN : InputBit.UP;
      if (Math.abs(ddx) > 1800) bits |= ddx > 0 ? InputBit.RIGHT : InputBit.LEFT;
      if (Math.abs(ddz) <= 2600 && Math.abs(ddx) > 12000 && ai.skill2CooldownFrames === 0 && f % 20 === 0) {
        bits |= InputBit.SKILL2;
      }
      return bits;
    }

    const dx = p1.x - ai.x;
    const dz = p1.z - ai.z;

    if (Math.abs(dz) > 2000) {
      bits |= dz > 0 ? InputBit.DOWN : InputBit.UP;
    }

    const absDx = Math.abs(dx);
    if (absDx > 16500) {
      bits |= dx > 0 ? InputBit.RIGHT : InputBit.LEFT;
    } else if (absDx < 6500 && f % 90 < 15) {
      bits |= dx > 0 ? InputBit.LEFT : InputBit.RIGHT;
    }

    // 处于同纵深且合适距离时周期性出招
    if (Math.abs(dz) <= 2800) {
      if (absDx <= 11000 && f % 26 === 0) {
        bits |= InputBit.ATTACK;
      } else if (absDx > 15000 && absDx < 36000 && f % 140 === 0 && ai.skill1CooldownFrames === 0) {
        bits |= InputBit.SKILL1;
      } else if (absDx < 22000 && f % 190 === 0 && ai.skill2CooldownFrames === 0) {
        bits |= InputBit.SKILL2;
      }
    }

    return bits;
  }
}
