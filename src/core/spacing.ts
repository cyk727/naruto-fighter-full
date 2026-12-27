import type { FighterEntity, MoveDef, MoveSlot } from './types';

export const WALK_PERCENT = 115;
const FINISHER_PUSH = 1.15;
const WHIFF_FRAMES = 6;
const FINISHER_FRAMES = 8;

function basic(slot: MoveSlot) {
  return slot === 'A1' || slot === 'A2' || slot === 'A3' || slot === 'A4' || slot === 'A5';
}

function isFinisher(move: MoveDef) {
  return basic(move.id) && !move.cancelWindow?.nextMoves.some(basic);
}

// Derive from the current move's contact list so rollback needs no new state.
// A missed finisher gets one penalty, never both. Exclude dagger pickups.
export function extraRecovery(move: MoveDef, fighter: FighterEntity): number {
  if (!basic(move.id)) return 0;
  if (isFinisher(move)) return FINISHER_FRAMES;
  return fighter.moveHitIds.length === 0 ? WHIFF_FRAMES : 0;
}

// Apply at hit resolution, including fighters with unscaled animation timelines.
export function impactPush(move: MoveDef, hit: MoveDef['hitboxes'][number]) {
  return isFinisher(move) && hit === move.hitboxes.at(-1)
    ? hit.knockbackX * FINISHER_PUSH : hit.knockbackX;
}
