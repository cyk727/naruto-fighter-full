import { FIXED_FPS, MAX_CHAKRA } from '../core/constants';
import type { FighterEntity } from '../core/types';
import { InputBit } from '../core/types';

interface ActionButtonBinding {
  el: HTMLButtonElement;
  bit: InputBit;
  cdEl: HTMLElement | null;
}

/**
 * 手机端多点触控输入层：
 * - 左侧浮动虚拟摇杆（独立 pointerId，支持 2.5D 八方向走位）
 * - 右侧火影手游风格弧形按键组（普攻 / 1技 / 2技 / 奥义 / 替身术）
 * - 内置短按锁存（latch），确保快速连点不会在 60Hz 帧间隔内丢帧
 */
export class TouchControls {
  private readonly rootEl: HTMLElement;
  private readonly stickZone: HTMLElement;
  private readonly stickBase: HTMLElement;
  private readonly stickKnob: HTMLElement;

  private readonly btnAttack: ActionButtonBinding;
  private readonly btnSkill1: ActionButtonBinding;
  private readonly btnSkill2: ActionButtonBinding;
  private readonly btnUltimate: ActionButtonBinding;
  private readonly btnSubstitute: ActionButtonBinding;
  private readonly allButtons: ActionButtonBinding[];

  private stickPointerId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickBits = InputBit.NONE;

  /** pointerId -> InputBit（允许右手同时按住多个键或快速切换） */
  private readonly activeButtonPointers = new Map<number, InputBit>();
  /** 至少保留 1 逻辑帧的瞬间点击锁存 */
  private latchedBits = InputBit.NONE;

  private enabled = false;

  constructor(rootEl: HTMLElement) {
    this.rootEl = rootEl;
    this.stickZone = rootEl.querySelector('#touch-stick-zone') as HTMLElement;
    this.stickBase = rootEl.querySelector('#touch-stick-base') as HTMLElement;
    this.stickKnob = rootEl.querySelector('#touch-stick-knob') as HTMLElement;

    this.btnAttack = this.bindButton('#touch-btn-attack', InputBit.ATTACK);
    this.btnSkill1 = this.bindButton('#touch-btn-skill1', InputBit.SKILL1);
    this.btnSkill2 = this.bindButton('#touch-btn-skill2', InputBit.SKILL2);
    this.btnUltimate = this.bindButton('#touch-btn-ultimate', InputBit.ULTIMATE);
    this.btnSubstitute = this.bindButton('#touch-btn-sub', InputBit.SUBSTITUTE);

    this.allButtons = [
      this.btnAttack,
      this.btnSkill1,
      this.btnSkill2,
      this.btnUltimate,
      this.btnSubstitute,
    ];

    this.attachJoystickEvents();
    this.attachButtonEvents();

    // 自动检测触屏设备，并在首次触摸时自动激活
    const isCoarsePointer =
      window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this.setEnabled(isCoarsePointer);

    window.addEventListener(
      'touchstart',
      () => {
        if (!this.enabled) {
          this.setEnabled(true);
        }
      },
      { passive: true, once: true }
    );
  }

  private bindButton(selector: string, bit: InputBit): ActionButtonBinding {
    const el = this.rootEl.querySelector(selector) as HTMLButtonElement;
    const cdEl = el.querySelector('.btn-cd') as HTMLElement | null;
    return { el, bit, cdEl };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.rootEl.classList.toggle('touch-enabled', enabled);
    document.body.classList.toggle('touch-mode', enabled);
    if (!enabled) {
      this.resetAllInputs();
    }
  }

  private resetAllInputs(): void {
    this.stickPointerId = null;
    this.stickBits = InputBit.NONE;
    this.activeButtonPointers.clear();
    this.latchedBits = InputBit.NONE;
    this.resetJoystickVisual();
    for (const b of this.allButtons) {
      b.el.classList.remove('pressed');
    }
  }

  private attachJoystickEvents(): void {
    const maxRadius = 46;
    const deadzone = 12;

    const updateStickFromPoint = (clientX: number, clientY: number): void => {
      const dx = clientX - this.stickOriginX;
      const dy = clientY - this.stickOriginY;
      const dist = Math.hypot(dx, dy);

      const clampedDist = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      const knobX = dist > 0 ? Math.cos(angle) * clampedDist : 0;
      const knobY = dist > 0 ? Math.sin(angle) * clampedDist : 0;

      this.stickKnob.style.transform = `translate(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px)`;

      let bits = InputBit.NONE;
      if (dist >= deadzone) {
        if (dx < -deadzone * 0.75) bits |= InputBit.LEFT;
        if (dx > deadzone * 0.75) bits |= InputBit.RIGHT;
        if (dy < -deadzone * 0.75) bits |= InputBit.UP;
        if (dy > deadzone * 0.75) bits |= InputBit.DOWN;
      }
      this.stickBits = bits;
    };

    this.stickZone.addEventListener('pointerdown', (e) => {
      if (this.stickPointerId !== null) return;
      e.preventDefault();
      this.stickPointerId = e.pointerId;
      this.stickZone.setPointerCapture(e.pointerId);

      const rect = this.stickZone.getBoundingClientRect();
      // 允许摇杆中心在左触控区内动态落点（并留出边距防止贴边裁切）
      const pad = 54;
      const localX = Math.max(pad, Math.min(rect.width - pad, e.clientX - rect.left));
      const localY = Math.max(pad, Math.min(rect.height - pad, e.clientY - rect.top));

      this.stickOriginX = rect.left + localX;
      this.stickOriginY = rect.top + localY;
      this.stickBase.style.left = `${localX}px`;
      this.stickBase.style.top = `${localY}px`;
      this.stickBase.classList.add('active');

      updateStickFromPoint(e.clientX, e.clientY);
    });

    this.stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.preventDefault();
      updateStickFromPoint(e.clientX, e.clientY);
    });

    const releaseStick = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickPointerId) return;
      this.stickPointerId = null;
      this.stickBits = InputBit.NONE;
      this.resetJoystickVisual();
    };

    this.stickZone.addEventListener('pointerup', releaseStick);
    this.stickZone.addEventListener('pointercancel', releaseStick);
  }

  private resetJoystickVisual(): void {
    this.stickBase.classList.remove('active');
    this.stickBase.style.left = '';
    this.stickBase.style.top = '';
    this.stickKnob.style.transform = 'translate(0px, 0px)';
  }

  private attachButtonEvents(): void {
    for (const binding of this.allButtons) {
      const { el, bit } = binding;

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        this.activeButtonPointers.set(e.pointerId, bit);
        this.latchedBits |= bit;
        el.classList.add('pressed');
      });

      const release = (e: PointerEvent): void => {
        if (this.activeButtonPointers.get(e.pointerId) === bit) {
          this.activeButtonPointers.delete(e.pointerId);
        }
        const stillHeld = Array.from(this.activeButtonPointers.values()).includes(bit);
        if (!stillHeld) {
          el.classList.remove('pressed');
        }
      };

      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    }
  }

  /**
   * 采样并消费当前逻辑帧的触控位掩码
   */
  public sampleBits(): number {
    if (!this.enabled) return InputBit.NONE;
    let bits = this.stickBits | this.latchedBits;
    for (const bit of this.activeButtonPointers.values()) {
      bits |= bit;
    }
    this.latchedBits = InputBit.NONE;
    return bits;
  }

  /**
   * 同步战斗状态到手机端按钮视觉（CD 倒计时、奥义满豆发光、受击替身提示、丢刀禁平A/拾刀强化A反馈）
   */
  public syncFighterUi(fighter: FighterEntity): void {
    if (!this.enabled) return;

    this.updateCooldownBadge(this.btnSkill1, fighter.skill1CooldownFrames);
    const second = fighter.skill2Stage2Frames > 0;
    this.updateCooldownBadge(this.btnSkill2, second ? 0 : fighter.skill2CooldownFrames);
    this.btnSkill2.el.classList.toggle('empowered',second);
    const label = this.btnSkill2.el.querySelector('.btn-label');
    if(label)label.textContent=second?'扫尾':'2技';
    this.updateCooldownBadge(this.btnSubstitute, fighter.subCooldownFrames);

    // 普攻键同步：无刀禁平A / 强化平A 就绪
    const atkLabel = this.btnAttack.el.querySelector('.btn-label');
    this.btnAttack.el.classList.toggle('disabled', fighter.weaponDropped);
    this.btnAttack.el.classList.toggle('empowered', !fighter.weaponDropped && fighter.empoweredBasicFrames > 0);
    if (atkLabel) {
      atkLabel.textContent = fighter.weaponDropped
        ? '无刀'
        : fighter.empoweredBasicFrames > 0
          ? '强化A'
          : '普攻';
    }

    // 4 颗奥义豆满时高亮 3技能·奥义键
    const ultReady = fighter.chakra >= MAX_CHAKRA;
    this.btnUltimate.el.classList.toggle('ready', ultReady);
    this.btnUltimate.el.classList.toggle('disabled', !ultReady);
    if (this.btnUltimate.cdEl) {
      this.btnUltimate.cdEl.textContent = ultReady ? '' : `${fighter.chakra}/${MAX_CHAKRA}`;
    }

    // 处于受击/浮空/倒地且替身就绪时，替身按钮闪烁提示
    const canSubNow =
      fighter.subCooldownFrames === 0 &&
      (fighter.state === 'HITSTUN' ||
        fighter.state === 'AIRBORNE' ||
        fighter.state === 'KNOCKDOWN');
    this.btnSubstitute.el.classList.toggle('urgent', canSubNow);
  }

  private updateCooldownBadge(binding: ActionButtonBinding, cdFrames: number): void {
    const onCd = cdFrames > 0;
    binding.el.classList.toggle('on-cd', onCd);
    if (binding.cdEl) {
      binding.cdEl.textContent = onCd ? `${Math.ceil(cdFrames / FIXED_FPS)}` : '';
    }
  }
}
