import type { MoveDef } from '../core/types';

// Authored drawings and effects use the same clock. Round event times once,
// then interpolate between those exact ticks for both 60 and 120 Hz displays.
const tracks = new WeakMap<MoveDef, { source: MoveDef; ticks: number[]; poses: number[] }>();
export function drawingMove(move: MoveDef) {
  return tracks.get(move)?.source ?? move;
}

export function drawingFrame(move: MoveDef | undefined, frame: number) {
  const track = move && tracks.get(move);
  if (!track) return move ? Math.min(frame, move.totalFrames) : frame;
  // Extended recovery holds the final pose without extrapolating past the clip.
  frame = Math.min(frame, track.ticks[track.ticks.length - 1]);
  const ticks = track.ticks;
  let lo = 0, hi = ticks.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ticks[mid] <= frame) lo = mid;
    else hi = mid;
  }
  const u = (frame - ticks[lo]) / (ticks[hi] - ticks[lo]);
  return track.poses[lo] + u * (track.poses[hi] - track.poses[lo]);
}

const scale90 = (damage: number) => Math.max(1, Math.round((damage * 90) / 100));

// Opt-in for single-shot skills. Stretch the anticipation, preserving recovery
// and the original art frame at projectile release.
export function rangedSkill(source: MoveDef): MoveDef {
  const move = pacedSkill(source);
  const track = tracks.get(move)!;
  const delay = 6;
  const release = source.projectiles![0].frame;
  move.projectiles = move.projectiles!.map(p => ({...p, frame: p.frame + delay}));
  move.motions = source.motions.map(m => ({...m, frame: Math.round(m.frame * (release + delay) / release)}));
  move.totalFrames += delay;
  move.footworkEndFrame = source.totalFrames + delay;
  if (move.cancelWindow) {
    move.cancelWindow.startFrame += delay;
    move.cancelWindow.endFrame += delay;
  }
  if (move.superArmorWindow) {
    move.superArmorWindow = {
      startFrame: move.superArmorWindow.startFrame + delay,
      endFrame: move.superArmorWindow.endFrame + delay,
    };
  }
  track.ticks = track.ticks.map(t => t === 0 ? 0 : t + delay);
  return move;
}

// Keep every input, impact, projectile and guard on its original tick.
// Extend follow-through without delaying movement or a manual cancel.
export function pacedSkill(source: MoveDef): MoveDef {
  const last = source.totalFrames - 1;
  const anchor = Math.max(source.hitboxes.at(-1)?.startFrame ?? 0,
    source.projectiles?.at(-1)?.frame ?? 0, source.motions.at(-1)?.frame ?? 0,
    source.steerable?.endFrame ?? 0, source.guardWindow?.endFrame ?? 0,
    source.superArmorWindow?.endFrame ?? 0, 4);
  const extra = Math.min(source.unlockStage2OnMissFrames ? 3 : 5,
    Math.max(2, Math.round((last-anchor)*.26)));
  const move: MoveDef = {
    ...source,
    totalFrames: source.totalFrames + extra,
    footworkEndFrame: source.totalFrames,
    hitboxes: source.hitboxes.map((h,i) => ({
      ...h,
      damage: scale90(h.damage),
      hitstopFrames: i === source.hitboxes.length-1 ? Math.max(5,h.hitstopFrames) : h.hitstopFrames,
    })),
    projectiles: source.projectiles?.map(p => ({ ...p, damage: scale90(p.damage) })),
    spawnMinions: source.spawnMinions?.map(m => ({ ...m, damage: scale90(m.damage) })),
    spawnHazard: source.spawnHazard && {
      ...source.spawnHazard,
      damagePerTick: scale90(source.spawnHazard.damagePerTick),
    },
    cancelWindow: source.cancelWindow && {
      ...source.cancelWindow, endFrame: source.cancelWindow.endFrame + extra,
    },
    mealCancelWindow: source.mealCancelWindow && {
      ...source.mealCancelWindow, endFrame: source.mealCancelWindow.endFrame + extra,
    },
  };
  tracks.set(move, {source, poses:[0,anchor,last,last+1], ticks:[0,anchor,last+extra,last+1+extra]});
  return move;
}

export function pacedAttack(source: MoveDef, customUltScale?: number): MoveDef {
  const ult = source.id === 'ULTIMATE';
  const empowered = source.id === 'A_EMPOWERED';
  const normalChain = !ult && !empowered;
  const contact = source.hitboxes[0]?.startFrame ?? 0;
  // Preserve crisp first press and skill cancels; stretch full normal combo rhythm smoothly at 60/120 Hz.
  // Extend ULTIMATE duration naturally per fighter skill form (default 2.0x) so every phase is clear without feeling artificially stretched.
  const scale = ult ? (customUltScale ?? 2.0) : normalChain ? 2.24 : 1.19;
  // Preserve normal-chain spawn cadence; allow ULTIMATE projectile/summon volleys to stretch uniformly from frame 0.
  const lastSpawn = ult
    ? undefined
    : (source.spawnMinions?.at(-1)?.frame ?? source.projectiles?.at(-1)?.frame);
  const anchor = lastSpawn ?? (ult ? 0 : contact);
  // Stretch the exit only. Never move a contact, delayed echo or jump impulse.
  const lastAction = Math.max(anchor, ...source.hitboxes.map(h=>h.endFrame),
    ...source.motions.map(m=>m.frame),source.steerable?.endFrame??0,
    ...(source.projectiles?.map(p=>p.frame)??[]), ...(source.spawnMinions?.map(m=>m.frame)??[]));
  const tail = source.totalFrames - lastAction;
  const extra = normalChain && tail>0 ? (source.cancelWindow?.nextMoves.some(id=>/^A[1-5]$/.test(id))?6:9) : 0;
  const at = (t:number) => t + Math.round(Math.max(0,t-anchor)*(scale-1))
    + (t>lastAction && extra ? Math.round(extra*(t-lastAction)/tail) : 0);
  const timed = <T extends {frame:number}>(v: T) => ({...v, frame:at(v.frame)});
  const window = <T extends {startFrame:number;endFrame:number}>(v:T) =>
    ({...v,startFrame:at(v.startFrame),endFrame:at(v.endFrame)});
  const ultHitstunMult = Math.max(1, scale / 1.26);
  const move: MoveDef = {
    ...source,
    totalFrames: at(source.totalFrames),
    motions: source.motions.map(timed),
    hitboxes: source.hitboxes.map((hit,i) => {
      // 在 78% 普攻基准上统一再降至 90%（强化普攻同样降至 90%），奥义保持 100% 不变
      const baseDamage = normalChain ? Math.max(1, Math.round((hit.damage * 78) / 100)) : hit.damage;
      return {
        ...window(hit),
        damage: !ult ? scale90(baseDamage) : hit.damage,
        hitstunFrames: normalChain
          ? hit.hitstunFrames + 26
          : ult
            ? Math.round(hit.hitstunFrames * ultHitstunMult)
            : hit.hitstunFrames,
        hitstopFrames: Math.max(hit.hitstopFrames, ult
          ? (i === source.hitboxes.length-1 ? 10 : 5)
          : (source.hitboxes.length > 1 ? 3 : 4)),
      };
    }),
  };
  if (!ult && source.cancelWindow) {
    // Launchers and knockdown hits have a fixed catch window before the opponent recovers.
    const launch=source.hitboxes.some(h=>h.launchY>0 || h.forceKnockdown);
    move.autoLinkDelay = normalChain ? (launch?17:22) : 5;
    if (normalChain) move.normalLinkDelay = 12;
    move.cancelWindow = {...source.cancelWindow,endFrame:at(source.cancelWindow.endFrame)};
  }
  if (source.invulnWindow) move.invulnWindow = window(source.invulnWindow);
  if (source.steerable) {
    const steering = window(source.steerable);
    // Preserve the original travel distance as the whirlwind lasts longer.
    const ratio = (source.steerable.endFrame - source.steerable.startFrame + 1) /
      (steering.endFrame - steering.startFrame + 1);
    move.steerable = {...steering, speedX: steering.speedX * ratio, speedZ: steering.speedZ * ratio};
  }
  if (source.projectiles) {
    move.projectiles = source.projectiles.map(p => ({
      ...timed(p),
      damage: !ult ? scale90(p.damage) : p.damage,
    }));
  }
  if (source.spawnMinions) move.spawnMinions = source.spawnMinions.map(timed);
  if (source.spawnHazard) move.spawnHazard = timed(source.spawnHazard);
  // Only anchor contact boundaries. Interpolating every rounded tick causes alternating speeds.
  const poses = [...new Set([0, anchor, ...(extra?[lastAction]:[]), ...source.hitboxes.map(h=>h.startFrame),
    ...source.motions.map(m=>m.frame), ...(source.projectiles?.map(p=>p.frame)??[]),
    ...(source.spawnMinions?.map(m=>m.frame)??[]), source.spawnHazard?.frame ?? 0,
    source.totalFrames-1, source.totalFrames])].sort((a,b)=>a-b);
  tracks.set(move,{source,ticks:poses.map(at),poses});
  return move;
}