import {
  DEFAULT_AI_DIFFICULTY,
  computeAiInput,
} from '../core/aiController';
import type { AiDifficulty } from '../core/aiController';
import {
  computeWorldHash,
  createInitialWorld,
  stepWorld,
} from '../core/simulation';
import type { NinjaConfig, WorldState } from '../core/types';
import type { ISession, SessionStatusInfo, SessionTickResult } from './types';

/**
 * 本地对战会话：支持「本地双人同屏 2P」与「单人 6 档原创段位 AI 对战」，原生支持 1v1 与 3v3 决斗场车轮战
 */
export class LocalSession implements ISession {
  public readonly mode: 'training' | 'local2p';
  private readonly teams: [NinjaConfig[], NinjaConfig[]];
  private readonly roster = new Map<string, NinjaConfig>();
  private resolve = (id: string) => this.roster.get(id)!;
  private aiDifficulty: AiDifficulty;
  private world: WorldState;
  private lastHash = 0;

  constructor(
    mode: 'training' | 'local2p',
    configs: [NinjaConfig | NinjaConfig[], NinjaConfig | NinjaConfig[]],
    aiDifficulty: AiDifficulty = DEFAULT_AI_DIFFICULTY
  ) {
    this.mode = mode;
    const t0 = Array.isArray(configs[0]) ? configs[0] : [configs[0]];
    const t1 = Array.isArray(configs[1]) ? configs[1] : [configs[1]];
    this.teams = [t0, t1];
    this.aiDifficulty = aiDifficulty;
    for (const c of [...t0, ...t1]) this.roster.set(c.id, c);
    this.world = createInitialWorld(t0, t1);
    this.lastHash = computeWorldHash(this.world);
  }

  public getAiDifficulty(): AiDifficulty {
    return this.aiDifficulty;
  }

  public setAiDifficulty(difficulty: AiDifficulty): void {
    this.aiDifficulty = difficulty;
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
    const p2Bits =
      this.mode === 'training'
        ? computeAiInput(this.world, 1, this.configs, this.aiDifficulty)
        : localP2Bits;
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
}
