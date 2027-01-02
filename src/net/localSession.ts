import { DEFAULT_AI_DIFFICULTY } from '../core/aiController';
import type { AiDifficulty } from '../core/aiController';
import { computeTierAiInput } from '../core/tierAi';
import { MAX_CHAKRA, SUB_CHAKRA_COST, toFp } from '../core/constants';
import { DEFAULT_P1_SCROLL, DEFAULT_P2_SCROLL } from '../core/scrolls';
import type { ScrollId } from '../core/scrolls';
import {
  computeWorldHash,
  createInitialWorld,
  stepWorld,
} from '../core/simulation';
import type { MatchRule, NinjaConfig, WorldState } from '../core/types';
import { InputBit } from '../core/types';
import type {
  ComboStats,
  ISession,
  PracticeOptions,
  SessionStatusInfo,
  SessionTickResult,
} from './types';

export const DEFAULT_PRACTICE_OPTIONS: PracticeOptions = {
  infiniteHp: true,
  infiniteChakra: true,
  noCooldown: true,
  dummyMode: 'STAND',
};

/**
 * 本地对战会话：支持「单人 6 档 AI」「本地双人 2P」「练功房/训练场」，原生支持 1v1 与 3v3 决斗场车轮战及秘卷系统
 */
export class LocalSession implements ISession {
  public readonly mode: 'training' | 'local2p' | 'practice';
  private readonly teams: [NinjaConfig[], NinjaConfig[]];
  private readonly scrolls: [ScrollId, ScrollId];
  private readonly matchRule: MatchRule;
  private readonly roster = new Map<string, NinjaConfig>();
  private resolve = (id: string) => this.roster.get(id)!;
  private aiDifficulty: AiDifficulty;
  private practiceOpts: PracticeOptions;
  private idleHealTimer: [number, number] = [0, 0];
  private comboStats: ComboStats = {
    currentHits: 0,
    currentDamage: 0,
    maxHits: 0,
    maxComboDamage: 0,
    lastComboHits: 0,
    lastComboDamage: 0,
  };
  private world: WorldState;
  private lastHash = 0;

  constructor(
    mode: 'training' | 'local2p' | 'practice',
    configs: [NinjaConfig | NinjaConfig[], NinjaConfig | NinjaConfig[]],
    aiDifficulty: AiDifficulty = DEFAULT_AI_DIFFICULTY,
    scrolls: [ScrollId, ScrollId] = [DEFAULT_P1_SCROLL, DEFAULT_P2_SCROLL],
    practiceOpts?: Partial<PracticeOptions>,
    matchRule: MatchRule = 'STANDARD'
  ) {
    this.mode = mode;
    const t0 = Array.isArray(configs[0]) ? configs[0] : [configs[0]];
    const t1 = Array.isArray(configs[1]) ? configs[1] : [configs[1]];
    this.teams = [t0, t1];
    this.scrolls = [scrolls[0], scrolls[1]];
    this.matchRule = matchRule;
    this.aiDifficulty = aiDifficulty;
    this.practiceOpts = { ...DEFAULT_PRACTICE_OPTIONS, ...practiceOpts };
    for (const c of [...t0, ...t1]) this.roster.set(c.id, c);
    this.world = createInitialWorld(t0, t1, this.scrolls, this.matchRule, this.mode !== 'practice');
    if (mode === 'practice') {
      this.world.fighters[1].x = toFp(680);
    }
    this.lastHash = computeWorldHash(this.world);
  }

  public getAiDifficulty(): AiDifficulty {
    return this.aiDifficulty;
  }

  public setAiDifficulty(difficulty: AiDifficulty): void {
    this.aiDifficulty = difficulty;
  }

  public getPracticeOptions(): PracticeOptions {
    return { ...this.practiceOpts };
  }

  public setPracticeOptions(patch: Partial<PracticeOptions>): void {
    this.practiceOpts = { ...this.practiceOpts, ...patch };
  }

  public getComboStats(): ComboStats {
    return { ...this.comboStats };
  }

  public resetComboStats(): void {
    this.comboStats = {
      currentHits: 0,
      currentDamage: 0,
      maxHits: 0,
      maxComboDamage: 0,
      lastComboHits: 0,
      lastComboDamage: 0,
    };
  }

  /** 练功房一键复位双方站位与血量（保留历史最高连击/伤害纪录） */
  public resetPositions(): void {
    const preservedMaxHits = this.comboStats.maxHits;
    const preservedMaxDmg = this.comboStats.maxComboDamage;
    this.world = createInitialWorld(this.teams[0], this.teams[1], this.scrolls, this.matchRule, this.mode !== 'practice');
    if (this.mode === 'practice') {
      this.world.fighters[1].x = toFp(680);
    }
    this.idleHealTimer = [0, 0];
    this.comboStats = {
      currentHits: 0,
      currentDamage: 0,
      maxHits: preservedMaxHits,
      maxComboDamage: preservedMaxDmg,
      lastComboHits: 0,
      lastComboDamage: 0,
    };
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
      comboStats: this.mode === 'practice' ? this.getComboStats() : undefined,
    };
  }

  private computePracticeDummyBits(): number {
    const dummy = this.world.fighters[1];
    const p1 = this.world.fighters[0];
    const cfg = this.configs[1];

    switch (this.practiceOpts.dummyMode) {
      case 'STAND':
        return InputBit.NONE;
      case 'AUTO_SUB':
        if (
          (dummy.state === 'HITSTUN' || dummy.state === 'AIRBORNE') &&
          dummy.comboCount >= 3 &&
          dummy.subCooldownFrames === 0 &&
          (dummy.prevInputBits & InputBit.SUBSTITUTE) === 0
        ) {
          if (dummy.chakra < SUB_CHAKRA_COST) dummy.chakra = SUB_CHAKRA_COST;
          return InputBit.SUBSTITUTE;
        }
        return InputBit.NONE;
      case 'GUARD_TEST':
        if (
          p1.state === 'ATTACK' &&
          Math.abs(p1.x - dummy.x) < toFp(150) &&
          Math.abs(p1.z - dummy.z) < toFp(48)
        ) {
          if (cfg.moves.SKILL2.guardWindow && dummy.skill2CooldownFrames === 0) {
            return (dummy.prevInputBits & InputBit.SKILL2) === 0 ? InputBit.SKILL2 : InputBit.NONE;
          }
          if (cfg.moves.SKILL1.guardWindow && dummy.skill1CooldownFrames === 0) {
            return (dummy.prevInputBits & InputBit.SKILL1) === 0 ? InputBit.SKILL1 : InputBit.NONE;
          }
        }
        return InputBit.NONE;
      case 'AI_LIVE':
        return computeTierAiInput(this.world, 1, this.configs, this.aiDifficulty, this.resolve);
    }
  }

  public tick(localP1Bits: number, localP2Bits: number): SessionTickResult {
    const p2Bits = this.world.frame < this.world.openingFrames ? InputBit.NONE :
      this.mode === 'training'
        ? computeTierAiInput(this.world, 1, this.configs, this.aiDifficulty, this.resolve)
        : this.mode === 'practice'
          ? this.computePracticeDummyBits()
          : localP2Bits;

    stepWorld(this.world, { p1: localP1Bits, p2: p2Bits }, this.configs, this.resolve);

    // 更新实时连招伤害统计（追踪 P1 对 P2 的连段）
    const dummy = this.world.fighters[1];
    if (dummy.comboCount > 0) {
      this.comboStats.currentHits = dummy.comboCount;
      this.comboStats.currentDamage = dummy.comboDamage;
      if (dummy.comboCount > this.comboStats.maxHits) {
        this.comboStats.maxHits = dummy.comboCount;
      }
      if (dummy.comboDamage > this.comboStats.maxComboDamage) {
        this.comboStats.maxComboDamage = dummy.comboDamage;
      }
    } else if (this.comboStats.currentHits > 0) {
      this.comboStats.lastComboHits = this.comboStats.currentHits;
      this.comboStats.lastComboDamage = this.comboStats.currentDamage;
      this.comboStats.currentHits = 0;
      this.comboStats.currentDamage = 0;
    }

    // 练功房实时辅助开关
    if (this.mode === 'practice') {
      this.world.roundTimerFrames = 99 * 60;
      const [p1, p2] = this.world.fighters;

      if (this.practiceOpts.infiniteChakra) {
        p1.chakra = MAX_CHAKRA;
      }
      if (this.practiceOpts.noCooldown) {
        p1.skill1CooldownFrames = 0;
        p1.skill2CooldownFrames = 0;
        p1.ultimateCooldownFrames = 0;
        p1.scrollCooldownFrames = 0;
        p1.subCooldownFrames = 0;
      }
      if (this.practiceOpts.infiniteHp) {
        this.world.winnerSlot = null;
        this.world.roundTransitionFrames = 0;
        for (const f of [p1, p2]) {
          if (f.hp <= 0 || f.state === 'KO') {
            f.hp = f.maxHp;
            f.state = 'IDLE';
            f.stateFrame = 0;
          }
          const recovering =
            f.state === 'HITSTUN' || f.state === 'AIRBORNE' || f.state === 'KNOCKDOWN';
          if (recovering) {
            this.idleHealTimer[f.slot] = 0;
          } else if (f.hp < f.maxHp) {
            this.idleHealTimer[f.slot] += 1;
            if (this.idleHealTimer[f.slot] >= 75) {
              f.hp = f.maxHp;
              this.idleHealTimer[f.slot] = 0;
            }
          }
        }
      }
    }

    if (this.world.frame % 30 === 0) {
      this.lastHash = computeWorldHash(this.world);
    }
    return {
      stepped: true,
      events: this.world.events,
    };
  }

  public requestRematch(): void {
    this.world = createInitialWorld(this.teams[0], this.teams[1], this.scrolls, this.matchRule, this.mode !== 'practice');
    if (this.mode === 'practice') {
      this.world.fighters[1].x = toFp(680);
    }
    this.idleHealTimer = [0, 0];
    this.resetComboStats();
    this.lastHash = computeWorldHash(this.world);
  }

  public dispose(): void {
    // 本地会话无外部连接
  }
}
