import { InputBit } from '../core/types';
import type { TouchControls } from './touchControls';

const P1_KEY_MAP: Record<string, InputBit> = {
  KeyA: InputBit.LEFT,
  KeyD: InputBit.RIGHT,
  KeyW: InputBit.UP,
  KeyS: InputBit.DOWN,
  KeyJ: InputBit.ATTACK,
  KeyK: InputBit.SKILL1,
  KeyL: InputBit.SKILL2,
  KeyI: InputBit.ULTIMATE,
  KeyO: InputBit.SCROLL,
  KeyU: InputBit.SUBSTITUTE,
  Space: InputBit.SUBSTITUTE,
};

const P2_KEY_MAP: Record<string, InputBit> = {
  ArrowLeft: InputBit.LEFT,
  ArrowRight: InputBit.RIGHT,
  ArrowUp: InputBit.UP,
  ArrowDown: InputBit.DOWN,
  Numpad1: InputBit.ATTACK,
  Numpad2: InputBit.SKILL1,
  Numpad3: InputBit.SKILL2,
  Numpad5: InputBit.ULTIMATE,
  Numpad4: InputBit.SUBSTITUTE,
  Numpad6: InputBit.SCROLL,
};

/**
 * 统一输入采集器：合并键盘位掩码与手机端多点触控位掩码，带短按锁存防丢帧
 */
export class InputManager {
  private readonly pressed = new Set<string>();
  private latchedP1 = InputBit.NONE;
  private latchedP2 = InputBit.NONE;
  private touchControls: TouchControls | null = null;

  constructor(touchControls?: TouchControls) {
    this.touchControls = touchControls ?? null;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return;
    }
    const p1Bit = P1_KEY_MAP[e.code];
    const p2Bit = P2_KEY_MAP[e.code];
    if (p1Bit !== undefined || p2Bit !== undefined) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (p1Bit !== undefined) this.latchedP1 |= p1Bit;
      if (p2Bit !== undefined) this.latchedP2 |= p2Bit;
    }
    this.pressed.add(e.code);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.pressed.delete(e.code);
  };

  private readonly handleBlur = (): void => {
    this.pressed.clear();
    this.latchedP1 = InputBit.NONE;
    this.latchedP2 = InputBit.NONE;
  };

  public peekP1KeyboardBits(): number {
    let bits = InputBit.NONE;
    for (const [code, bit] of Object.entries(P1_KEY_MAP)) {
      if (this.pressed.has(code)) bits |= bit;
    }
    return bits;
  }

  public sampleP1Bits(): number {
    let bits = this.latchedP1;
    this.latchedP1 = InputBit.NONE;
    for (const [code, bit] of Object.entries(P1_KEY_MAP)) {
      if (this.pressed.has(code)) bits |= bit;
    }
    if (this.touchControls) {
      bits |= this.touchControls.sampleBits();
    }
    return bits;
  }

  public sampleP2Bits(): number {
    let bits = this.latchedP2;
    this.latchedP2 = InputBit.NONE;
    for (const [code, bit] of Object.entries(P2_KEY_MAP)) {
      if (this.pressed.has(code)) bits |= bit;
    }
    return bits;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
