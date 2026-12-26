import {
  cloneWorldState,
  computeWorldHash,
  createInitialWorld,
  stepWorld,
} from '../core/simulation';
import type { FrameInputs, GameEvent, NinjaConfig, WorldState } from '../core/types';
import { InputBit } from '../core/types';

export interface LockstepStepResult {
  stepped: boolean;
  events: GameEvent[];
  checksum?: { frame: number; hash: number };
}

/**
 * 确定性帧同步驱动器（内置快照环形缓冲，支持未来平滑切换至 GGPO Rollback）
 */
export class LockstepDriver {
  public world: WorldState;
  public readonly configs: [NinjaConfig, NinjaConfig];
  public readonly inputDelay: number;
  public lastHash = 0;

  private readonly confirmedBundles = new Map<number, FrameInputs>();
  private readonly snapshots = new Map<number, WorldState>();
  private readonly maxSnapshots = 120;
  private nextLocalInputFrame = 1;

  constructor(configs: [NinjaConfig, NinjaConfig], inputDelay = 2) {
    this.configs = configs;
    this.inputDelay = Math.max(0, inputDelay);
    this.world = createInitialWorld(configs[0], configs[1]);
    this.snapshots.set(0, cloneWorldState(this.world));
    this.lastHash = computeWorldHash(this.world);

    // 预填充前 inputDelay 帧的空输入，保证开局第 1 帧无需等待即可平滑推进
    for (let f = 1; f <= this.inputDelay; f++) {
      this.confirmedBundles.set(f, { p1: InputBit.NONE, p2: InputBit.NONE });
    }
    this.nextLocalInputFrame = this.inputDelay + 1;
  }

  /**
   * 为本地输入分配目标逻辑帧号（当前帧 + inputDelay）
   */
  public get inputLead(): number {
    return this.nextLocalInputFrame - 1 - this.world.frame;
  }

  public get canCatchUp(): boolean {
    return this.inputLead > this.inputDelay + 1 &&
      this.confirmedBundles.has(this.world.frame + 1) &&
      this.confirmedBundles.has(this.world.frame + 2);
  }

  public allocateLocalInputFrame(): number {
    const target = this.nextLocalInputFrame;
    this.nextLocalInputFrame += 1;
    return target;
  }

  /**
   * 写入服务端确认的双端帧输入包
   */
  public receiveBundle(frame: number, inputs: FrameInputs): void {
    this.confirmedBundles.set(frame, inputs);
  }

  /**
   * 当下一帧的双端输入都已到达时，执行确定性步进
   */
  public stepIfReady(): LockstepStepResult {
    const nextFrame = this.world.frame + 1;
    const bundle = this.confirmedBundles.get(nextFrame);
    if (!bundle) {
      return { stepped: false, events: [] };
    }

    stepWorld(this.world, bundle, this.configs);

    // 保存状态快照（用于回滚与录像回放）
    this.snapshots.set(this.world.frame, cloneWorldState(this.world));
    const oldestAllowed = this.world.frame - this.maxSnapshots;
    if (oldestAllowed > 0) {
      this.snapshots.delete(oldestAllowed);
      this.confirmedBundles.delete(oldestAllowed);
    }

    let checksum: { frame: number; hash: number } | undefined;
    if (this.world.frame % 30 === 0) {
      this.lastHash = computeWorldHash(this.world);
      checksum = { frame: this.world.frame, hash: this.lastHash };
    }

    return {
      stepped: true,
      events: this.world.events,
      checksum,
    };
  }

  /**
   * 回滚至历史快照帧并重演至目标帧（GGPO Rollback 核心原语）
   */
  public rollbackAndResimulate(targetFrame: number, replayUntilFrame: number): boolean {
    const snap = this.snapshots.get(targetFrame);
    if (!snap) return false;

    this.world = cloneWorldState(snap);
    for (let f = targetFrame + 1; f <= replayUntilFrame; f++) {
      const inputs = this.confirmedBundles.get(f);
      if (!inputs) break;
      stepWorld(this.world, inputs, this.configs);
      this.snapshots.set(f, cloneWorldState(this.world));
    }
    this.lastHash = computeWorldHash(this.world);
    return true;
  }
}
