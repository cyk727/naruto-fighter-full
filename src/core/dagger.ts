import { toFp } from './constants';
import type { FighterEntity, GroundItemEntity } from './types';

export const DASH_THRUST_FRAME = 14;

// The ordinary 56 x 42 pickup still works without a press. This wider
// approach is shared by the attack button, ground marker and simulation.
export function reachableDagger(f: FighterEntity, items: GroundItemEntity[], nextTick = true) {
  if (f.ninjaId !== 'shiqi_young' || !f.weaponDropped || f.y !== 0 ||
      !(f.state === 'MOVE' || f.state === 'IDLE' ||
        (f.currentMove === 'SKILL2' && f.state === 'ATTACK' && f.stateFrame + Number(nextTick) >= DASH_THRUST_FRAME))) return;
  return items.find(d => d.ownerSlot === f.slot && d.ageFrames >= 4 && d.remainingFrames > 0 &&
    Math.abs(d.x - f.x) <= toFp(144) && Math.abs(d.z - f.z) <= toFp(48));
}
