import { outbound } from '../core/basketball';
import { FIXED_FPS, MAX_CHAKRA, SUB_CHAKRA_COST } from '../core/constants';
import { getScrollDef } from '../core/scrolls';
import { reachableDagger } from '../core/dagger';
import { readyLink } from '../core/skillChains';
import type { FighterEntity, WorldState } from '../core/types';
import { InputBit } from '../core/types';

interface ActionButtonBinding {
  el: HTMLButtonElement;
  bit: InputBit;
  cdEl: HTMLElement | null;
  labelEl: HTMLElement | null;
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
  private readonly btnScroll: ActionButtonBinding | null;
  private readonly allButtons: ActionButtonBinding[];

  private stickPointerId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickBits = InputBit.NONE;

  /** pointerId -> InputBit（允许右手同时按住多个键或快速切换） */
  private readonly activeButtonPointers = new Map<number, InputBit>();
  /** 至少保留 1 逻辑帧的瞬间点击锁存 */
  private readonly pending: {bit: InputBit; direction: number; pointer: number}[] = [];
  private readonly visited = new Map<number,Set<InputBit>>();
  private lastPulse = 0;
  private lastKbdBits = -1;
  private lastScrollBorder = '';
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
    const scrollEl = rootEl.querySelector('#touch-btn-scroll') as HTMLButtonElement | null;
    this.btnScroll = scrollEl
      ? {
          el: scrollEl,
          bit: InputBit.SCROLL,
          cdEl: scrollEl.querySelector('.btn-cd') as HTMLElement | null,
          labelEl: scrollEl.querySelector('.btn-label') as HTMLElement | null,
        }
      : null;

    this.allButtons = [
      this.btnAttack,
      this.btnSkill1,
      this.btnSkill2,
      this.btnUltimate,
      this.btnSubstitute,
      ...(this.btnScroll ? [this.btnScroll] : []),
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
      document.body.style.setProperty('--pad-scale',String(Math.min(1.18,Math.max(.84,height/360))));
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
    const labelEl = el.querySelector('.btn-label') as HTMLElement | null;
    return { el, bit, cdEl, labelEl };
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
    this.pending.length=0;this.visited.clear();this.lastPulse=0;this.tapDirection=0;
    this.resetJoystickVisual();
    for (const b of this.allButtons) {
      b.el.classList.remove('pressed');
    }
  }

  private attachJoystickEvents(): void {
    const maxRadius = 46;
    const deadzone = 4;
    const point=(e:PointerEvent)=>this.rotated?[e.clientY,-e.clientX]:[e.clientX,e.clientY];

    const updateStickFromPoint = (clientX: number, clientY: number): void => {
      const dx = clientX - this.stickOriginX;
      const dy = clientY - this.stickOriginY;
      const dist = Math.hypot(dx, dy);

      const clampedDist = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      const knobX = dist > 0 ? Math.cos(angle) * clampedDist : 0;
      const knobY = dist > 0 ? Math.sin(angle) * clampedDist : 0;

      this.stickKnob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;

      // A smaller exit threshold keeps a near-horizontal thumb from flickering into a diagonal.
      let bits = InputBit.NONE;
      if (dist >= (this.stickBits ? 3 : deadzone)) {
        const horizontal = this.stickBits & (InputBit.LEFT | InputBit.RIGHT);
        const vertical = this.stickBits & (InputBit.UP | InputBit.DOWN);
        if (Math.abs(dx) >= dist * (horizontal ? .31 : .43)) bits |= dx < 0 ? InputBit.LEFT : InputBit.RIGHT;
        if (Math.abs(dy) >= dist * (vertical ? .31 : .43)) bits |= dy < 0 ? InputBit.UP : InputBit.DOWN;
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

    const trackStick = (e:PointerEvent) => {
      if (e.pointerId !== this.stickPointerId) return;
      const [px,py]=point(e);updateStickFromPoint(px,py);
    };
    // Receive direction changes before the next paint where raw events are available.
    if ('onpointerrawupdate' in window) {
      this.stickZone.addEventListener('pointerrawupdate',trackStick as EventListener,{passive:true});
    }
    // Some mobile browsers expose raw events but deliver only pointermove.
    this.stickZone.addEventListener('pointermove',trackStick,{passive:true});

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
    this.stickKnob.style.transform = 'translate3d(0px, 0px, 0)';
  }

  private press(pointer: number, binding: ActionButtonBinding): void {
    const {bit,el}=binding;
    const seen=this.visited.get(pointer)!;
    if(seen.has(bit)) return;
    seen.add(bit);
    this.activeButtonPointers.set(pointer,bit);
    for(const button of this.allButtons){
      button.el.classList.toggle('pressed',Array.from(this.activeButtonPointers.values()).includes(button.bit));
    }
    const command={bit,direction:this.stickBits || this.tapDirection,pointer};
    // Keep one attack before a skill, but drop redundant taps. Substitution is urgent.
    if(bit===InputBit.SUBSTITUTE){
      this.pending.length=0;
    }else if(bit!==InputBit.ATTACK){
      while(this.pending.length>1 && this.pending.at(-1)?.bit===InputBit.ATTACK)this.pending.pop();
    }
    if(this.pending.length<3)this.pending.push(command);
    else if(bit!==InputBit.ATTACK)this.pending[2]=command;
    el.classList.add('pressed');
  }

  private attachButtonEvents(): void {
    for(const binding of this.allButtons){
      const el=binding.el;
      el.addEventListener('pointerdown',e=>{
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        this.visited.set(e.pointerId,new Set());
        this.press(e.pointerId,binding);
      });
      // Allow a right-thumb slide from attack to skill without releasing the joystick.
      const slide=(e:PointerEvent)=>{
        if(binding===this.btnUltimate||binding===this.btnSubstitute)return;
        if(!this.activeButtonPointers.has(e.pointerId))return;
        for(const target of [this.btnAttack,this.btnSkill1,this.btnSkill2]){
          if(this.visited.get(e.pointerId)?.has(target.bit))continue;
          const r=target.el.getBoundingClientRect();
          const d=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
          if(d<Math.min(r.width,r.height)*.39){
            this.press(e.pointerId,target);
            break;
          }
        }
      };
      el.addEventListener('pointermove',slide);
      el.addEventListener('pointerup',slide);
      const release=(e:PointerEvent)=>{
        const bit=this.activeButtonPointers.get(e.pointerId);
        if(!bit)return;
        this.activeButtonPointers.delete(e.pointerId);
        this.visited.delete(e.pointerId);
        if(e.type==='pointercancel'){
          for(let i=this.pending.length-1;i>=0;i--){
            if(this.pending[i].pointer===e.pointerId)this.pending.splice(i,1);
          }
        }
        if(!Array.from(this.activeButtonPointers.values()).includes(bit)){
          this.allButtons.find(b=>b.bit===bit)?.el.classList.remove('pressed');
        }
      };
      el.addEventListener('pointerup',release);
      el.addEventListener('pointercancel',release);
      el.addEventListener('lostpointercapture',release);
    }
  }

  private holdSlash=false;
  public sampleBits(): number {
    let bits = this.enabled ? (this.stickBits || this.tapDirection) : InputBit.NONE;
    this.tapDirection=0;
    const next=this.pending[0];
    // Serialize distinct taps; the FSM needs a release between consecutive equal buttons.
    if(next && !(this.lastPulse & next.bit)){
      this.pending.shift();
      bits=(bits || (this.enabled ? next.direction : InputBit.NONE)) | next.bit;
    }
    for(const bit of this.activeButtonPointers.values()){
      if(bit===InputBit.ATTACK){
        bits|=InputBit.HOLD_ATTACK;
        // A held press is evaluated by the FSM. A tap released between samples
        // still has its regular edge in pending.
        if(next?.bit===InputBit.ATTACK && this.activeButtonPointers.has(next.pointer))
          bits&=~InputBit.ATTACK;
        break;
      }
    }
    if(this.holdSlash && Array.from(this.activeButtonPointers.values()).includes(InputBit.SKILL1))
      bits|=InputBit.SKILL1;
    this.lastPulse=bits;
    return bits;
  }

  /**
   * 电脑端键盘按下同步：按 J/K/L/I/U/O 时右下角同款弧形按钮同步按下高亮（仅状态变化时操作 DOM，手机端直接跳过）
   */
  public syncKeyboardVisual(kbdBits: number): void {
    if (this.enabled) return;
    if (kbdBits === this.lastKbdBits) return;
    this.lastKbdBits = kbdBits;
    for (const b of this.allButtons) {
      b.el.classList.toggle('kbd-pressed', (kbdBits & b.bit) !== 0);
    }
  }

  /**
   * 同步战斗状态到手机/电脑统一技能轮盘（CD 倒计时、奥义满豆发光、技能连携、秘卷结印、缺豆与受击替身提示）
   */
  public syncFighterUi(fighter: FighterEntity, world: WorldState): void {

    this.updateCooldownBadge(this.btnSkill1, fighter.skill1CooldownFrames);
    const j=fighter.jingen;
    this.holdSlash=!!j;
    const recall=!!outbound(world,fighter);
    const second = recall || fighter.skill2Stage2Frames > 0 || !!j?.life;
    this.updateCooldownBadge(this.btnSkill2, second ? 0 : fighter.skill2CooldownFrames);
    this.btnSkill2.el.classList.toggle('empowered',second);
    const link=readyLink(world,fighter);
    const showRoute=(btn:ActionButtonBinding,slot:string,normal:string)=>{
      const label=btn.labelEl;
      const active=link?.to===slot;
      const text=active ? link.label : normal;
      btn.el.classList.toggle('chain-ready',active);
      if(label && label.textContent!==text)label.textContent=text;
    };
    showRoute(this.btnSkill1,'SKILL1','1技');
    showRoute(this.btnSkill2,'SKILL2',recall?'召回':j?.life?'换影':second?'扫尾':'2技');
    const blade=this.btnSkill1.el;
    blade.classList.toggle('slash-window',!!j?.window);
    if(j){
      const stage=j.window?j.stage+1:Math.max(1,j.stage);
      const label=this.btnSkill1.labelEl;
      const text=['','一段','二段','三段'][stage];
      if(label && label.textContent!==text)label.textContent=text;
      if(j.window)blade.style.setProperty('--window-deg',j.window*5+'deg');
    }
    const enemy=world.fighters[1-fighter.slot];
    this.btnUltimate.el.classList.toggle('execution-ready',!!j && !fighter.ultimateCooldownFrames && enemy.hp>0 &&
      enemy.hp*5<enemy.maxHp && fighter.chakra>=MAX_CHAKRA);
    this.updateCooldownBadge(this.btnSubstitute, fighter.subCooldownFrames);
    const subNoChakra = fighter.subCooldownFrames === 0 && fighter.chakra < SUB_CHAKRA_COST;
    this.btnSubstitute.el.classList.toggle('disabled', subNoChakra);
    if (subNoChakra && this.btnSubstitute.cdEl && this.btnSubstitute.cdEl.textContent !== '缺豆') {
      this.btnSubstitute.cdEl.textContent = '缺豆';
    }
    if (this.btnScroll) {
      this.updateCooldownBadge(this.btnScroll, fighter.scrollCooldownFrames);
      const def = getScrollDef(fighter.scrollId);
      const scrollLabel = this.btnScroll.labelEl;
      const windup = fighter.scrollWindupFrames > 0;
      const desiredText = windup ? '结印' : def.shortName;
      if (scrollLabel && scrollLabel.textContent !== desiredText) {
        scrollLabel.textContent = desiredText;
      }
      this.btnScroll.el.classList.toggle('chain-ready', windup);
      const nextBorder = windup ? '#fde047' : fighter.scrollCooldownFrames === 0 ? def.color : '';
      if (nextBorder !== this.lastScrollBorder) {
        this.lastScrollBorder = nextBorder;
        this.btnScroll.el.style.borderColor = nextBorder;
      }
    }

    // 普攻键同步：无刀禁平A / 双雷叠加强化A / 强化平A 就绪
    const atkLabel = this.btnAttack.labelEl;
    const thrust = !!reachableDagger(fighter, world.groundItems);
    const hasAnyEmpowered = fighter.empoweredBasicFrames > 0 || fighter.ultEmpoweredBasicFrames > 0;
    const hasStacked = fighter.empoweredBasicFrames > 0 && fighter.ultEmpoweredBasicFrames > 0;
    this.btnAttack.el.classList.toggle('disabled', fighter.weaponDropped && !thrust);
    const hookReady=!!j?.swapFrames;
    const launchReady=!!j?.bodyHit && fighter.currentMove==='A3' && fighter.state==='ATTACK';
    this.btnAttack.el.classList.toggle('empowered', hookReady || launchReady || thrust || (!fighter.weaponDropped && hasAnyEmpowered));
    if (atkLabel) {
      const text = hookReady ? '勾月' : launchReady ? '挑月' : thrust ? '瞬刺' : fighter.weaponDropped
        ? '无刀'
        : hasStacked
          ? '双雷A'
          : hasAnyEmpowered
            ? '强化A'
            : (this.btnAttack.el.classList.contains('pressed') || this.btnAttack.el.classList.contains('kbd-pressed')) ? '连招' : '普攻';
      if(atkLabel.textContent!==text)atkLabel.textContent=text;
    }

    // 4 颗奥义豆满时高亮 3技能·奥义键
    const ultCd = fighter.ultimateCooldownFrames;
    const ultReady = !ultCd && fighter.chakra >= MAX_CHAKRA;
    this.btnUltimate.el.classList.toggle('on-cd', ultCd > 0);
    this.btnUltimate.el.classList.toggle('ready', ultReady);
    this.btnUltimate.el.classList.toggle('disabled', !ultReady);
    if (this.btnUltimate.cdEl) {
      const value = ultCd > 0 ? String(Math.ceil(ultCd / FIXED_FPS)) : ultReady ? '' : `${fighter.chakra}/${MAX_CHAKRA}`;
      if(this.btnUltimate.cdEl.textContent!==value)this.btnUltimate.cdEl.textContent=value;
    }

    // 处于受击/浮空/倒地且替身就绪（冷却完毕且至少 1 颗豆）时，替身按钮闪烁提示
    const canSubNow =
      fighter.subCooldownFrames === 0 &&
      fighter.chakra >= SUB_CHAKRA_COST &&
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
