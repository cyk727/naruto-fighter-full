import { InputBit } from './types';

export function isHeld(bits: number, bit: InputBit): boolean {
  return (bits & bit) !== 0;
}

export function isJustPressed(bits: number, prevBits: number, bit: InputBit): boolean {
  return (bits & bit) !== 0 && (prevBits & bit) === 0;
}

export function getHorizontalAxis(bits: number): -1 | 0 | 1 {
  const left = isHeld(bits, InputBit.LEFT);
  const right = isHeld(bits, InputBit.RIGHT);
  if (left && !right) return -1;
  if (right && !left) return 1;
  return 0;
}

export function getDepthAxis(bits: number): -1 | 0 | 1 {
  const up = isHeld(bits, InputBit.UP);
  const down = isHeld(bits, InputBit.DOWN);
  if (up && !down) return -1;
  if (down && !up) return 1;
  return 0;
}
