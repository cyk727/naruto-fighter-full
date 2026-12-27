import type { MoveDef } from '../core/types';

// Authored drawings and effects use the same clock. Round event times once,
// then interpolate between those exact ticks for both 60 and 120 Hz displays.
const tracks = new WeakMap<MoveDef, { source: MoveDef; ticks: number[]; poses: number[] }>();
export function drawingMove(move: MoveDef) {
  return tracks.get(move)?.source ?? move;
}

export function drawingFrame(move: MoveDef | undefined, frame: number) {
  const track = move && tracks.get(move);
  if (!track) return frame;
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

export function pacedAttack(source: MoveDef): MoveDef {
  const ult = source.id === 'ULTIMATE';
  const contact = source.hitboxes[0]?.startFrame ?? 0;
  // Preserve the first press and manual cancel. Stretch the follow-through.
  const scale = ult ? 1.26 : 1.19;
  // Preserve the cadence of dagger volleys and dog summons (including ally AI).
  const lastSpawn = source.spawnMinions?.at(-1)?.frame ?? source.projectiles?.at(-1)?.frame;
  const anchor = lastSpawn ?? (ult ? 0 : contact);
  const at = (t: number) => t + Math.round(Math.max(0,t-anchor) * (scale-1));
  const timed = <T extends {frame:number}>(v: T) => ({...v, frame:at(v.frame)});
  const window = <T extends {startFrame:number;endFrame:number}>(v:T) =>
    ({...v,startFrame:at(v.startFrame),endFrame:at(v.endFrame)});
  const move: MoveDef = {
    ...source,
    totalFrames: at(source.totalFrames),
    motions: source.motions.map(timed),
    hitboxes: source.hitboxes.map((hit,i) => ({
      ...window(hit),
      hitstopFrames: Math.max(hit.hitstopFrames, ult
        ? (i === source.hitboxes.length-1 ? 8 : 4)
        : (source.hitboxes.length > 1 ? 3 : 4)),
    })),
  };
  if (!ult && source.cancelWindow) {
    move.autoLinkDelay = 5;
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
  if (source.projectiles) move.projectiles = source.projectiles.map(timed);
  if (source.spawnMinions) move.spawnMinions = source.spawnMinions.map(timed);
  if (source.spawnHazard) move.spawnHazard = timed(source.spawnHazard);
  // Only anchor contact boundaries. Interpolating every rounded tick causes alternating speeds.
  const poses = [...new Set([0, anchor, ...source.hitboxes.map(h=>h.startFrame),
    ...source.motions.map(m=>m.frame), source.spawnHazard?.frame ?? 0,
    source.totalFrames-1, source.totalFrames])].sort((a,b)=>a-b);
  tracks.set(move,{source,ticks:poses.map(at),poses});
  return move;
}
