import type { FighterEntity, MoveDef } from '../core/types';

type Pose = {
  id: number;
  link?: number;
  x: number;
  lift: number;
  tilt: number;
  height: number;
};
type History = {
  move: MoveDef['id'];
  facing: number;
  time: number;
  last: Pose;
  from?: Pose;
  thrustLink?: boolean;
};
const history = new WeakMap<FighterEntity, History>();

// Carry the last visible attack into the wind-up. Only one drawing is ever
// painted. The origin is fixed for the whole transition, even on 120 Hz redraws.
export function skillTransition(f: FighterEntity, move: MoveDef | undefined,
  time: number, t: number, target: Pose): Pose {
  if (!move) {
    history.delete(f);
    return target;
  }
  let state = history.get(f);
  if (!state || state.move !== move.id || state.facing !== f.facing ||
      time < state.time || time - state.time > 2) {
    const thrustLink = state?.move === 'A_EMPOWERED' && f.ninjaId === 'shiqi_young' &&
      (move.id === 'A2' || move.id === 'SKILL1' || move.id === 'SKILL2');
    const connected = state && state.facing === f.facing && state.move !== move.id &&
      time >= state.time && time - state.time <= 2 && t < 2 &&
      (thrustLink || move.id.startsWith('SKILL')) && state.move !== 'ULTIMATE';
    state = { move:move.id, facing:f.facing, time, last:target, thrustLink,
      from:connected ? state?.last : undefined };
    history.set(f,state);
  }
  state.time = time;
  const from = state.from;
  const duration = state.thrustLink
    ? Math.min(5, move.hitboxes[0]?.startFrame ?? move.projectiles?.[0]?.frame ?? 5)
    : Math.min(4, move.hitboxes[0]?.startFrame ?? 4);
  if (!from || t >= duration) {
    state.from = undefined;
    state.last = target;
    return target;
  }
  const u = Math.max(0,t/duration);
  const q = u*u*(3-2*u);
  const mix = (a:number,b:number) => a+(b-a)*q;
  // Connect the extended arm to the next move before its first contact.
  // Late cancels from a standing recovery no longer need the low blade pose.
  let drawing = t < 1 ? from : target;
  if(state.thrustLink && t>=1 && t<2.5 && [19,6,35,34].includes(from.id)){
    const bridge=move.id==='A2'?35:move.id==='SKILL1'?34:18;
    drawing={...target,id:bridge};
  }
  state.last = {
    id:drawing.id, link:drawing.link,
    x:mix(from.x,target.x), lift:mix(from.lift,target.lift),
    tilt:mix(from.tilt,target.tilt), height:mix(from.height,target.height),
  };
  return state.last;
}
