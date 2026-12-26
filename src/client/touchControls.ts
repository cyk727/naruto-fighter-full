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
  private readonly pending = new Map<InputBit,number>();
  private lastPulse = 0;
  private rotated = false;
  private tapDirection = 0;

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
    const layout = () => {
      this.rotated = isCoarsePointer && innerHeight > innerWidth;
      document.body.classList.toggle('landscape-turn',this.rotated);
      const height = this.rotated ? innerWidth : innerHeight;
      document.body.style.setProperty('--pad-scale',String(Math.min(1,Math.max(.68,height/425))));
      this.resetAllInputs();
    };
    layout();
    window.addEventListener('resize',layout);
    window.addEventListener('blur',()=>this.resetAllInputs());
    document.addEventListener('visibilitychange',()=>this.resetAllInputs());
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

  public resetAllInputs(): void {
    this.stickPointerId = null;
    this.stickBits = InputBit.NONE;
    this.activeButtonPointers.clear();
    this.pending.clear();this.lastPulse=0;this.tapDirection=0;
    this.resetJoystickVisual();
    for (const b of this.allButtons) {
      b.el.classList.remove('pressed');
    }
  }

  private attachJoystickEvents(): void {
    const maxRadius = 46;
    const deadzone = 5;
    const point=(e:PointerEvent)=>this.rotated?[e.clientY,-e.clientX]:[e.clientX,e.clientY];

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
        if (dx < -dist * .38) bits |= InputBit.LEFT;
        if (dx > dist * .38) bits |= InputBit.RIGHT;
        if (dy < -dist * .38) bits |= InputBit.UP;
        if (dy > dist * .38) bits |= InputBit.DOWN;
      }
      this.stickBits = bits;
      this.tapDirection = bits;
    };

    this.stickZone.addEventListener('pointerdown', (e) => {
      if (this.stickPointerId !== null) return;
      e.preventDefault();
      this.stickPointerId = e.pointerId;
      this.stickZone.setPointerCapture(e.pointerId);

      const rect = this.stickZone.getBoundingClientRect();
      const base = this.stickBase.getBoundingClientRect();
      const [x,y]=point(e);
      const bx=base.left+base.width/2,by=base.top+base.height/2;
      const fixed=Math.hypot(e.clientX-bx,e.clientY-by)<=68;
      const left=this.rotated?rect.top:rect.left,top=this.rotated?-rect.right:rect.top;
      const width=this.rotated?rect.height:rect.width,height=this.rotated?rect.width:rect.height;
      const localX=fixed?(this.rotated?by:bx)-left:Math.max(50,Math.min(width-50,x-left));
      const localY=fixed?(this.rotated?-bx:by)-top:Math.max(50,Math.min(height-50,y-top));
      this.stickOriginX=left+localX;
      this.stickOriginY=top+localY;
      this.stickBase.style.left = `${localX}px`;
      this.stickBase.style.top = `${localY}px`;
      this.stickBase.classList.add('active');

      const [px,py]=point(e);updateStickFromPoint(px,py);
    });

    this.stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.preventDefault();
      const [px,py]=point(e);updateStickFromPoint(px,py);
    });

    const releaseStick = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickPointerId) return;
      this.stickPointerId = null;
      this.stickBits = InputBit.NONE;
      this.resetJoystickVisual();
    };

    this.stickZone.addEventListener('pointerup', releaseStick);
    this.stickZone.addEventListener('pointercancel', e => {
      if(e.pointerId === this.stickPointerId)this.tapDirection=0;
      releaseStick(e);
    });
    this.stickZone.addEventListener('lostpointercapture', releaseStick);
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
        // Separate successive taps with a released sample for the edge-triggered FSM.
        this.pending.set(bit,Math.min(3,(this.pending.get(bit)??0)+1));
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
      el.addEventListener('lostpointercapture', release);
    }
  }

  /**
   * 采样并消费当前逻辑帧的触控位掩码
   */
  public sampleBits(): number {
    if (!this.enabled) return InputBit.NONE;
    let bits = this.stickBits || this.tapDirection;
    this.tapDirection=0;
    for(const [bit,count] of this.pending){
      if(this.lastPulse & bit)continue;
      bits |= bit;
      if(count===1)this.pending.delete(bit);
      else this.pending.set(bit,count-1);
    }
    this.lastPulse=bits;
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
    if(label && label.textContent!==(second?'扫尾':'2技'))label.textContent=second?'扫尾':'2技';
    this.updateCooldownBadge(this.btnSubstitute, fighter.subCooldownFrames);

    // 普攻键同步：无刀禁平A / 强化平A 就绪
    const atkLabel = this.btnAttack.el.querySelector('.btn-label');
    this.btnAttack.el.classList.toggle('disabled', fighter.weaponDropped);
    this.btnAttack.el.classList.toggle('empowered', !fighter.weaponDropped && fighter.empoweredBasicFrames > 0);
    if (atkLabel) {
      const text = fighter.weaponDropped
        ? '无刀'
        : fighter.empoweredBasicFrames > 0
          ? '强化A'
          : '普攻';
      if(atkLabel.textContent!==text)atkLabel.textContent=text;
    }

    // 4 颗奥义豆满时高亮 3技能·奥义键
    const ultReady = fighter.chakra >= MAX_CHAKRA;
    this.btnUltimate.el.classList.toggle('ready', ultReady);
    this.btnUltimate.el.classList.toggle('disabled', !ultReady);
    if (this.btnUltimate.cdEl) {
      const value = ultReady ? '' : `${fighter.chakra}/${MAX_CHAKRA}`;
      if(this.btnUltimate.cdEl.textContent!==value)this.btnUltimate.cdEl.textContent=value;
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
      const value = onCd ? `${Math.ceil(cdFrames / FIXED_FPS)}` : '';
      if(binding.cdEl.textContent!==value)binding.cdEl.textContent=value;
    }
  }
}
