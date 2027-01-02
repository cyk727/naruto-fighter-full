/**
 * 六档推演 AI：用引擎自身向后推演几种打法，挑结果最好的执行。只读世界状态、只输出按键位。
 *
 * - 不读对手按键缓冲，也不读未来随机数；推演里的对手行为是假设出来的。
 * - 分帧计算：每帧最多推演固定步数，算完才换打法，所以档位越低反应越慢。
 * - 确定性：不用 Math.random、不看系统时间，同样的对局输入得到同样的输出。
 *
 * 参数与 computeAiInput 相同；PUPPY(萌新木桩) 仍走原逻辑。
 * 依赖 aiController：推演时拿它当“对手可能怎么打”的模型，请不要删除原文件。
 */
import { computeAiInput, type AiDifficulty } from './aiController';
import { SUB_CHAKRA_COST } from './constants';
import { cloneWorldState, stepWorld } from './simulation';
import { InputBit as B, type FighterEntity, type NinjaConfig, type PlayerSlot, type WorldState } from './types';
import { getNinjaConfig } from '../content/registry';

export type AiTier = 1 | 2 | 3 | 4 | 5 | 6;

export interface TierParams {
  react: number;    // 想好之后再过几帧才换打法
  think: number;    // 两次决策至少隔几帧
  budget: number;   // 每帧最多推演步数（性能开销上限）
  horizon: number;  // 向后推演帧数
  models: number;   // 设想几种对手行为 (1~2)
  kit: number;      // 会用的打法丰富度 0~3
  combo: number;    // 普攻最多打到第几段
  slip: number;     // 随手选一个打法的概率
  noise: number;    // 判断误差（评分抖动）
  rest: number;     // 停手喘息的概率
  sub: number;      // 挨打时想得起替身的概率
  ult: number;      // 想得起开大的概率
}

export const TIER_PARAMS: Record<AiTier, TierParams> = {
  1: { react: 25, think: 28, budget: 60,  horizon: 30, models: 1, kit: 0, combo: 2, slip: 0.34, noise: 8,   rest: 0.38, sub: 0.05, ult: 0.25 },
  2: { react: 20, think: 22, budget: 80,  horizon: 34, models: 1, kit: 1, combo: 3, slip: 0.28, noise: 6,   rest: 0.30, sub: 0.20, ult: 0.45 },
  3: { react: 14, think: 16, budget: 110, horizon: 38, models: 1, kit: 1, combo: 4, slip: 0.17, noise: 4,   rest: 0.18, sub: 0.40, ult: 0.65 },
  4: { react: 11, think: 12, budget: 140, horizon: 42, models: 1, kit: 2, combo: 5, slip: 0.12, noise: 3.5, rest: 0.11, sub: 0.55, ult: 0.75 },
  5: { react: 8,  think: 9,  budget: 300, horizon: 45, models: 2, kit: 2, combo: 5, slip: 0.04, noise: 1.5, rest: 0.02, sub: 0.75, ult: 0.90 },
  6: { react: 7,  think: 8,  budget: 360, horizon: 46, models: 2, kit: 3, combo: 5, slip: 0.03, noise: 1.2, rest: 0,   sub: 0.88, ult: 1 },
};

const ID_TO_TIER: Partial<Record<AiDifficulty, AiTier>> = {
  ROOKIE: 1, VETERAN: 2, MASTER: 3, OVERLORD: 4, DEMON_KING: 5, MYTHIC: 6,
};

type Resolve = (id: string) => NinjaConfig;
type Pair = [NinjaConfig, NinjaConfig];
type Policy = (w: WorldState, slot: PlayerSlot, cfg: Pair, t: number) => number;
type Link = 'ULT' | 'S1' | 'S2';

const tap = (f: FighterEntity, bit: number) => (f.prevInputBits & bit ? 0 : bit);

function axis(w: WorldState, slot: PlayerSlot) {
  const me = w.fighters[slot], op = w.fighters[1 - slot];
  const dx = op.x - me.x, dz = op.z - me.z;
  return {
    me, op, dx, dz,
    toward: dx >= 0 ? B.RIGHT : B.LEFT,
    away: dx >= 0 ? B.LEFT : B.RIGHT,
    zToward: Math.abs(dz) < 1400 ? 0 : dz > 0 ? B.DOWN : B.UP,
    zAway: (dz > 0 ? me.z > 2000 : me.z > 23000) ? B.UP : B.DOWN,
  };
}

/** 贴近压制：按住普攻打到第 maxStep 段，命中后按 order 的优先级接技能/奥义 */
function combo(order: Link[], maxStep: number): Policy {
  return (w, slot, cfg) => {
    const a = axis(w, slot);
    const { me, op } = a;
    const near = Math.abs(a.dx) < 11000 && Math.abs(a.dz) < 3600;
    const m = me.state === 'ATTACK' ? String(me.currentMove) : '';
    const step = /^A[1-5]/.test(m) ? Number(m[1]) : 0;
    let bits: number = a.zToward | (Math.abs(a.dx) > 6500 ? a.toward : 0);
    if (near && step < maxStep) bits |= B.HOLD_ATTACK | a.toward;
    if (m && (me.moveHitIds.length || op.state === 'HITSTUN' || op.state === 'AIRBORNE')) {
      if (me.jingen?.window && order.includes('S1')) return bits | tap(me, B.SKILL1);
      if (me.skill2Stage2Frames > 0 && order.includes('S2')) return bits | tap(me, B.SKILL2);
      for (const link of order) {
        if (link === 'ULT' && me.ultimateCooldownFrames === 0 && me.chakra >= cfg[slot].moves.ULTIMATE.chakraCost) return bits | tap(me, B.ULTIMATE);
        if (link === 'S1' && me.skill1CooldownFrames === 0) return bits | tap(me, B.SKILL1);
        if (link === 'S2' && me.skill2CooldownFrames === 0) return bits | tap(me, B.SKILL2);
      }
    }
    return bits;
  };
}

interface Macro { name: string; run: Policy }

/** 这一档会想到哪些打法 */
function candidates(w: WorldState, slot: PlayerSlot, cfg: Pair, p: TierParams, useSub: boolean, useUlt: boolean): Macro[] {
  const me = w.fighters[slot];
  const out: Macro[] = [];
  const add = (name: string, run: Policy) => out.push({ name, run });
  const links: Link[] = p.kit >= 2 ? (useUlt ? ['ULT', 'S1', 'S2'] : ['S1', 'S2']) : [];
  const follow = combo(links, p.combo);

  if (me.state === 'HITSTUN' || me.state === 'AIRBORNE' || me.state === 'KNOCKDOWN') {
    add('hold', () => 0);
    if (useSub && me.subCooldownFrames === 0 && me.chakra >= SUB_CHAKRA_COST) {
      for (const d of p.kit >= 3 ? [0, 8, 16] : [0]) {
        add('sub' + d, (s, sl, c, t) => (t < d ? 0 : t === d ? tap(s.fighters[sl], B.SUBSTITUTE) : follow(s, sl, c, t)));
      }
    }
    return out;
  }

  /** 先(可选)靠近 delay 帧，再按出招键，之后转入压制 */
  const cast = (bit: number, delay = 0, dir: 'toward' | 'away' | 'up' | 'down' = 'toward'): Policy => (s, sl, c, t) => {
    const a = axis(s, sl);
    if (t < delay) return a.toward | a.zToward;
    if (t < delay + 10) {
      const d = dir === 'toward' ? a.toward : dir === 'away' ? a.away : dir === 'up' ? B.UP : B.DOWN;
      return d | tap(a.me, bit) | (delay ? a.zToward : 0);
    }
    return follow(s, sl, c, t);
  };
  const walk = (pick: (a: ReturnType<typeof axis>) => number, frames: number): Policy =>
    (s, sl, c, t) => (t < frames ? pick(axis(s, sl)) : follow(s, sl, c, t));

  add('pressure', follow);
  add('wait', walk(() => 0, 14));
  add('approach', walk((a) => a.toward | a.zToward, 16));
  add('retreat', walk((a) => a.away, 22));
  add('atk', cast(B.ATTACK));

  const s1 = me.skill1CooldownFrames === 0;
  const s2 = me.skill2CooldownFrames === 0 || me.skill2Stage2Frames > 0 || !!me.jingen?.life || !!me.kun;
  const ult = useUlt && me.ultimateCooldownFrames === 0 && me.chakra >= cfg[slot].moves.ULTIMATE.chakraCost;
  if (s1) add('s1', cast(B.SKILL1));
  if (s2) add('s2', cast(B.SKILL2));
  if (ult) add('ult', cast(B.ULTIMATE));

  if (p.kit >= 1) {
    add('up', walk(() => B.UP, 14));
    add('down', walk(() => B.DOWN, 14));
  }
  if (p.kit >= 2) {
    add('normals', combo([], p.combo));
    add('retreatZ', walk((a) => a.away | a.zAway, 22));
    add('atkLate', cast(B.ATTACK, 10));
    if (s1) add('s1late', cast(B.SKILL1, 10));
    if (s2) add('s2late', cast(B.SKILL2, 10));
    if (s2 && me.jingen) { add('s2up', cast(B.SKILL2, 0, 'up')); add('s2down', cast(B.SKILL2, 0, 'down')); }
    if (me.ck && me.ck.swordFormFrames > 0) add('sheathe', cast(B.SKILL1));
  }
  if (p.kit >= 3) {
    if (s1) add('s1away', cast(B.SKILL1, 0, 'away'));
    if (s2) add('s2away', cast(B.SKILL2, 0, 'away'));
    add('atkAway', cast(B.ATTACK, 0, 'away'));
    if (ult) add('ultLate', cast(B.ULTIMATE, 10));
    if (me.scrollCooldownFrames === 0 && me.scrollWindupFrames === 0) add('scroll', cast(B.SCROLL));
  }
  return out;
}

/** 推演结束时的局面打分（正数对自己有利） */
function evaluate(w: WorldState, start: WorldState, slot: PlayerSlot, cfg: Pair): number {
  const opSlot = (1 - slot) as PlayerSlot;
  const me = w.fighters[slot], op = w.fighters[opSlot];
  const me0 = start.fighters[slot], op0 = start.fighters[opSlot];
  let s = ((op0.hp - op.hp) / op.maxHp) * 100 - ((me0.hp - me.hp) / me.maxHp) * 130;

  const won = w.teams[opSlot].defeatedCount - start.teams[opSlot].defeatedCount;
  const lost = w.teams[slot].defeatedCount - start.teams[slot].defeatedCount;
  s += won * 45 - lost * 45;
  if (w.winnerSlot === slot) s += 500;
  else if (w.winnerSlot === opSlot) s -= 500;
  if (won || lost) return s;

  s += (me.chakra - me0.chakra) * 2 - (op.chakra - op0.chakra) * 1.5;
  s += (me.subCooldownFrames === 0 ? 2.5 : 0) - (op.subCooldownFrames === 0 ? 2 : 0);
  const cd = (v: number, total: number) => (total ? Math.min(1, v / total) : 0);
  const m = cfg[slot].moves;
  s -= (cd(me.skill1CooldownFrames, m.SKILL1.cooldownFrames) + cd(me.skill2CooldownFrames, m.SKILL2.cooldownFrames)) * 1.6;
  if (me.weaponDropped) s -= 2;
  if (op.state === 'HITSTUN' || op.state === 'AIRBORNE') s += 2.5;
  if (me.state === 'HITSTUN' || me.state === 'AIRBORNE') s -= 2.5;
  s += w.minions.filter((x) => x.ownerSlot === slot).length * 1.2;
  const lasting = (f: FighterEntity) => (f.ck ? (f.ck.arrayFrames / 300) * 14 + (f.ck.swordFormFrames / 420) * 4 : 0);
  s += lasting(me) - lasting(op);

  // 超时按血量百分比判胜负：领先且时间不多就拉开，否则主动接近
  const lead = me.hp / me.maxHp - op.hp / op.maxHp;
  const urgency = 1 - w.roundTimerFrames / 3600;
  const dist = Math.abs(op.x - me.x) / 100 + Math.abs(op.z - me.z) / 60;
  if (lead > 0.03 && urgency > 0.7) s += Math.min(dist, 500) * 0.02 + lead * urgency * 30;
  else if (op.invulnFrames <= 30) s -= Math.max(0, dist - 90) * (0.008 + (lead < 0 ? urgency * 0.02 : 0));
  if (me.x < 14000 || me.x > 126000) s -= 1;
  return s;
}

interface Job {
  start: WorldState;
  cfg: Pair;
  list: Macro[];
  scores: number[];
  lead: number;          // 推演开头先沿用旧打法的帧数（高档位会把自己的反应延迟算进去）
  old: Policy;
  oldAge: number;
  i: number; k: number; t: number; sum: number;
  sim: WorldState | null;
}

interface Memory {
  tier: AiTier;
  frame: number;
  plan: Policy;
  planName: string;
  planAt: number;        // 当前打法开始执行的帧
  next: { plan: Policy; name: string; at: number } | null;
  job: Job | null;
  thinkAt: number;
  hurt: boolean;
  hp: number;
  subIdea: boolean;
}

const memories = new WeakMap<WorldState, [Memory | null, Memory | null]>();

function fresh(tier: AiTier, frame: number): Memory {
  return {
    tier, frame, plan: () => 0, planName: '', planAt: frame, next: null, job: null,
    thinkAt: frame, hurt: false, hp: -1, subIdea: false,
  };
}

/** 确定性伪随机 [0,1) */
function rand(w: WorldState, slot: PlayerSlot, salt: number): number {
  let x = Math.imul((w.frame + 1) ^ Math.imul(w.rngState | 0, 2246822519), 2654435761)
    ^ Math.imul(slot + 1, 3266489917) ^ Math.imul(salt + 1, 668265263);
  x = Math.imul(x ^ (x >>> 15), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function startJob(w: WorldState, slot: PlayerSlot, cfg: Pair, p: TierParams, m: Memory): Job {
  const me = w.fighters[slot];
  const useUlt = rand(w, slot, 11) < p.ult;
  const list = candidates(w, slot, cfg, p, m.subIdea, useUlt);
  if (m.planName && me.state !== 'HITSTUN' && me.state !== 'AIRBORNE') {
    const prev = m.plan, age = w.frame - m.planAt;
    list.push({ name: m.planName, run: (s, sl, c, t) => prev(s, sl, c, t + age) });
  }
  const start = cloneWorldState(w);
  start.fighters[1 - slot].bufferedMove = null;   // 对手还没打出来的指令看不到
  return {
    start, cfg, list, scores: [], old: m.plan, oldAge: w.frame - m.planAt,
    lead: p.kit >= 2 ? p.react : 0,
    i: 0, k: 0, t: 0, sum: 0, sim: null,
  };
}

/** 推进推演，最多走 budget 步；全部算完返回 true */
function runJob(job: Job, slot: PlayerSlot, p: TierParams, resolve: Resolve): boolean {
  const opSlot = (1 - slot) as PlayerSlot;
  let budget = p.budget;
  while (job.i < job.list.length) {
    if (!job.sim) {
      job.sim = cloneWorldState(job.start);
      // 换成与真实种子无关的值，避免偷看随机结果
      job.sim.rngState = (Math.imul(job.start.frame + 1 + job.k * 7919, 2654435761) >>> 0) || 1;
      job.t = 0;
    }
    const sim = job.sim;
    const total = job.lead + p.horizon;
    while (job.t < total && sim.winnerSlot === null && sim.roundTransitionFrames === 0) {
      if (budget-- <= 0) return false;
      const mine = job.t < job.lead
        ? job.old(sim, slot, job.cfg, job.oldAge + job.t)
        : job.list[job.i].run(sim, slot, job.cfg, job.t - job.lead);
      const theirs = job.k === 0
        ? computeAiInput(sim, opSlot, job.cfg, 'MYTHIC')
        : combo(['ULT', 'S1', 'S2'], 5)(sim, opSlot, job.cfg, job.t);
      stepWorld(sim, slot === 0 ? { p1: mine, p2: theirs } : { p1: theirs, p2: mine }, job.cfg, resolve);
      job.t++;
    }
    job.sum += evaluate(sim, job.start, slot, job.cfg);
    job.sim = null;
    if (++job.k >= p.models) {
      job.scores.push(job.sum / p.models);
      job.k = 0; job.sum = 0; job.i++;
    }
  }
  return true;
}

function choose(w: WorldState, slot: PlayerSlot, p: TierParams, job: Job): Macro {
  if (rand(w, slot, 21) < p.slip) return job.list[Math.floor(rand(w, slot, 22) * job.list.length)];
  let best = 0, bestScore = -Infinity;
  for (let i = 0; i < job.list.length; i++) {
    const s = job.scores[i] + (rand(w, slot, 30 + i) - 0.5) * p.noise;
    if (s > bestScore) { bestScore = s; best = i; }
  }
  return job.list[best];
}

export function computeTierAiInput(
  world: WorldState,
  slot: PlayerSlot,
  configs: Pair,
  difficulty: AiDifficulty | AiTier = 'VETERAN',
  resolve: Resolve = getNinjaConfig
): number {
  const tier = typeof difficulty === 'number' ? difficulty : ID_TO_TIER[difficulty];
  if (!tier) return computeAiInput(world, slot, configs, difficulty as AiDifficulty);

  let pair = memories.get(world);
  if (!pair) memories.set(world, (pair = [null, null]));
  let m = pair[slot];
  if (!m || m.tier !== tier || world.frame < m.frame || world.frame > m.frame + 1) m = pair[slot] = fresh(tier, world.frame);
  m.frame = world.frame;

  const me = world.fighters[slot];
  if (world.winnerSlot !== null || world.roundTransitionFrames > 0 || world.frame < world.openingFrames || me.state === 'KO') {
    pair[slot] = fresh(tier, world.frame);
    return B.NONE;
  }
  const p = TIER_PARAMS[tier];
  const cfg: Pair = [resolve(world.fighters[0].ninjaId), resolve(world.fighters[1].ninjaId)];

  // 刚开始挨打 / 刚脱身 / 又掉血：放弃手头的推演，按新局面重想
  const hurt = me.state === 'HITSTUN' || me.state === 'AIRBORNE' || me.state === 'KNOCKDOWN';
  if (hurt !== m.hurt || (hurt && me.hp < m.hp)) {
    if (hurt && !m.hurt) m.subIdea = rand(world, slot, 12) < p.sub;
    m.job = null; m.next = null; m.thinkAt = world.frame;
    if (!hurt) { m.planName = ''; m.plan = combo([], p.combo); m.planAt = world.frame; }
  }
  m.hurt = hurt;
  m.hp = me.hp;

  if (m.next && world.frame >= m.next.at) {
    m.plan = m.next.plan; m.planName = m.next.name; m.planAt = world.frame; m.next = null;
  }

  if (!m.job && !m.next && world.frame >= m.thinkAt) {
    // 挨打时想不到替身就没什么可算的
    if (!hurt || m.subIdea) {
      m.job = startJob(world, slot, cfg, p, m);
      m.thinkAt = world.frame + p.think;
    }
  }
  if (m.job && runJob(m.job, slot, p, resolve)) {
    const pick = choose(world, slot, p, m.job);
    const resting = !hurt && rand(world, slot, 23) < p.rest;
    m.next = resting
      ? { plan: () => 0, name: '', at: world.frame + p.react }
      : { plan: pick.run, name: pick.name, at: world.frame + p.react };
    // 沿用旧打法时保留时间轴
    if (!resting && pick.name === m.planName && pick === m.job.list[m.job.list.length - 1]) {
      m.next = null;
    }
    m.job = null;
  }

  return m.plan(world, slot, cfg, world.frame - m.planAt);
}
