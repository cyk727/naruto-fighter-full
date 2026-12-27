import {
  cloneWorldState,
  computeWorldHash,
  createInitialWorld,
  stepWorld,
} from '../core/simulation';
import type { ScrollId } from '../core/scrolls';
import type { FrameInputs, GameEvent, MatchRule, NinjaConfig, WorldState } from '../core/types';
import { InputBit } from '../core/types';

export interface LockstepStepResult {
  stepped: boolean;
  events: GameEvent[];
  checksum?: { frame: number; hash: number };
}

/**
 * 确定性帧同步驱动器（支持 1v1 与 3v3 决斗场车轮战，内置快照环形缓冲支持 GGPO Rollback）
 */
export class LockstepDriver {
  public world: WorldState;
  public readonly teams: [NinjaConfig[], NinjaConfig[]];
  public readonly inputDelay: number;
  public lastHash = 0;

  private readonly configMap = new Map<string, NinjaConfig>();
  private readonly confirmedBundles = new Map<number, FrameInputs>();
  private readonly snapshots = new Map<number, WorldState>();
  private readonly maxSnapshots = 120;
  private nextLocalInputFrame = 1;

  constructor(
    configs: [NinjaConfig | NinjaConfig[], NinjaConfig | NinjaConfig[]],
    inputDelay = 2,
    scrolls?: [ScrollId, ScrollId],
    matchRule: MatchRule = 'STANDARD',
    countdown = false
  ) {
    const t0 = Array.isArray(configs[0]) ? configs[0] : [configs[0]];
    const t1 = Array.isArray(configs[1]) ? configs[1] : [configs[1]];
    this.teams = [t0, t1];
    for (const c of [...t0, ...t1]) {
      this.configMap.set(c.id, c);
    }

    this.inputDelay = Math.max(0, inputDelay);
    this.world = createInitialWorld(t0, t1, scrolls, matchRule, countdown);
    this.snapshots.set(0, cloneWorldState(this.world));
    this.lastHash = computeWorldHash(this.world);

    // 预填充前 inputDelay 帧的空输入，保证开局第 1 帧无需等待即可平滑推进
    for (let f = 1; f <= this.inputDelay; f++) {
      this.confirmedBundles.set(f, { p1: InputBit.NONE, p2: InputBit.NONE });
    }
    this.nextLocalInputFrame = this.inputDelay + 1;
  }

  public get configs(): [NinjaConfig, NinjaConfig] {
    return [
      this.resolveConfig(this.world.fighters[0].ninjaId, this.teams[0][0]),
      this.resolveConfig(this.world.fighters[1].ninjaId, this.teams[1][0]),
    ];
  }

  private resolveConfig = (id: string, fallback?: NinjaConfig): NinjaConfig => {
    return this.configMap.get(id) ?? fallback ?? this.teams[0][0];
  };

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

  public receiveBundle(frame: number, inputs: FrameInputs): void {
    this.confirmedBundles.set(frame, inputs);
  }

  public stepIfReady(): LockstepStepResult {
    const nextFrame = this.world.frame + 1;
    const bundle = this.confirmedBundles.get(nextFrame);
    if (!bundle) {
      return { stepped: false, events: [] };
    }

    stepWorld(this.world, bundle, this.configs, this.resolveConfig);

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

  public rollbackAndResimulate(targetFrame: number, replayUntilFrame: number): boolean {
    const snap = this.snapshots.get(targetFrame);
    if (!snap) return false;

    this.world = cloneWorldState(snap);
    for (let f = targetFrame + 1; f <= replayUntilFrame; f++) {
      const inputs = this.confirmedBundles.get(f);
      if (!inputs) break;
      stepWorld(this.world, inputs, this.configs, this.resolveConfig);
      this.snapshots.set(this.world.frame, cloneWorldState(this.world));
    }
    this.lastHash = computeWorldHash(this.world);
    return true;
  }
}
