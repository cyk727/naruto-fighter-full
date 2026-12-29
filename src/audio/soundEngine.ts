import type { EmoteDef } from '../content/emotes';
import type { GameEvent, NinjaConfig, ProjectileKind, WorldState } from '../core/types';
import { playNaiwaBellyLaugh, playNaiwaManiacalLaugh } from '../render/fighters/naiwaSound';
import { BgmEngine } from './bgmEngine';

const STORAGE_KEY = 'naruto_fighter_muted';

/**
 * 全游戏零依赖 Web Audio 战斗音效引擎 + 移动端轻震打击反馈
 * - 纯表现层：只读消费 WorldState 与 GameEvent，绝不影响确定性内核
 * - 零外部音频文件：全部采用 Web Audio 程序化合成，首屏加载 0 额外体积
 * - 方便 Codex 无缝接入：在每帧渲染或步进后调用 soundEngine.consumeFrame(world, configs) 即可
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private hapticsEnabled = true;
  private lastPlayedFrame = -1;
  private lastHitSoundTime = -1;
  private lastWorld?: WorldState;
  private readonly bgm: BgmEngine;

  constructor() {
    this.bgm = new BgmEngine(
      () => (this.muted ? null : this.getContext()),
      (ctx) => this.getNoiseBuffer(ctx)
    );
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem(STORAGE_KEY) === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.bgm.stop();
    }
    if(muted && this.ctx){
      void this.ctx.close().catch(()=>undefined);
      this.ctx=null;
      this.noiseBuffer=null;
      this.lastHitSoundTime=-1;
    }
    if (!muted && this.bgm.isEnabled()) {
      this.bgm.ensureStarted();
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
      } catch {
        // 忽略隐私模式存储限制
      }
    }
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playUiClick();
    }
    return this.muted;
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  public isBgmEnabled(): boolean {
    return this.bgm.isEnabled();
  }

  public toggleBgm(): boolean {
    const next = this.bgm.toggle();
    if (next && !this.muted) {
      this.unlock();
      this.bgm.ensureStarted();
    }
    return next;
  }

  /**
   * 在首次用户交互（点击/按键）时解锁浏览器音频上下文并启动和风战斗 BGM
   */
  public unlock(): void {
    const ctx = this.getContext();
    if (ctx && !this.muted && this.bgm.isEnabled()) {
      this.bgm.ensureStarted();
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled || this.muted || typeof navigator === 'undefined') return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // 桌面端或不支持震动的浏览器静默忽略
    }
  }

  /**
   * 每逻辑帧/渲染帧调用一次（内置按 world.frame 去重，多次调用不会重复播放）
   */
  public consumeFrame(world: WorldState, configs: [NinjaConfig, NinjaConfig]): void {
    if (world===this.lastWorld && world.frame === this.lastPlayedFrame) return;
    this.lastWorld=world;
    this.lastPlayedFrame = world.frame;
    if (this.muted) return;

    // 残血自动提速和风电子 BGM（任一方血量低于 35% 切入 148 BPM 狂燃态！）
    const lowHp = world.fighters.some(
      (f) => f.hp > 0 && f.hp * 100 <= f.maxHp * 35
    );
    this.bgm.setUrgent(lowHp);
    if (this.bgm.isEnabled() && this.ctx?.state === 'running') {
      this.bgm.ensureStarted();
    }

    // 1. 消费领域战斗事件
    for (const ev of world.events) {
      this.handleEvent(ev, configs);
    }

    if(world.roundTransitionFrames || world.winnerSlot!==null) return;
    if(world.hitstopFrames && !world.events.length)return;
    // 2. 消费角色招式关键起手帧音效
    for (const f of world.fighters) {
      if (f.state !== 'ATTACK' || !f.currentMove) continue;
      const cfg = configs[f.slot];
      if (cfg.appearance === 'JINGEN') {
        if (f.currentMove === 'SKILL2' && f.stateFrame === 3) this.playWindDash();
        if (cfg.moves[f.currentMove]?.hitboxes.some(h => (!h.echoOnly || f.jingen?.echo) && h.startFrame === f.stateFrame + 2))
          this.playSwingWhoosh('blade');
        continue;
      }
      if (f.stateFrame === 2 && (f.currentMove === 'A1' || f.currentMove === 'A2' || f.currentMove === 'A3' || ((cfg.appearance === 'CK_SWORD' || cfg.appearance === 'GOUDIE_ADULT' || cfg.appearance === 'GOUDIE_PRINCE') && (f.currentMove === 'A4' || f.currentMove === 'A5')))) {
        if(cfg.appearance==='XIAOHEIZI_KUN')this.playBasketballBounce();
        else this.playSwingWhoosh(cfg.appearance === 'SHIQI_YOUNG' || cfg.appearance === 'CK_SWORD' || cfg.appearance === 'GOUDIE_ADULT' || cfg.appearance === 'GOUDIE_PRINCE' ? 'blade' : 'paw');
      } else if (cfg.appearance === 'CK_SWORD' && f.currentMove === 'SKILL1' && f.stateFrame === 4) {
        this.playMetalClink(980, 0.16);
      } else if (cfg.appearance === 'CK_SWORD' && (f.currentMove === 'SKILL2' || f.currentMove === 'SKILL2_B') && f.stateFrame === 4) {
        this.playWindDash();
        this.playSwingWhoosh('blade');
      } else if (cfg.appearance === 'CK_SWORD' && f.currentMove === 'ULTIMATE' && f.stateFrame === 25) {
        this.playBerserkRoar();
        this.playMetalClink(520, 0.22);
      } else if (cfg.appearance === 'GOUDIE_ADULT' && f.currentMove === 'SKILL1' && (f.stateFrame === 3 || f.stateFrame === 15)) {
        this.playWindDash();
        this.playSwingWhoosh('blade');
      } else if (cfg.appearance === 'GOUDIE_ADULT' && f.currentMove === 'SKILL2' && (f.stateFrame === 3 || f.stateFrame === 12 || f.stateFrame === 16 || f.stateFrame === 20 || f.stateFrame === 24)) {
        this.playSwingWhoosh('blade');
        if (f.stateFrame === 3) this.playWindDash();
      } else if (cfg.appearance === 'GOUDIE_ADULT' && f.currentMove === 'ULTIMATE' && (f.stateFrame === 9 || f.stateFrame === 16 || f.stateFrame === 22 || f.stateFrame === 28 || f.stateFrame === 34 || f.stateFrame === 42)) {
        if (f.stateFrame === 9 || f.stateFrame === 42) this.playBerserkRoar();
        this.playWindDash();
        this.playMetalClink(f.stateFrame === 42 ? 620 : 940, 0.16);
      } else if (cfg.appearance === 'GOUDIE_PRINCE' && (f.currentMove === 'SKILL1' || f.currentMove === 'SKILL1_B') && f.stateFrame === 4) {
        this.playMetalClink(f.currentMove === 'SKILL1_B' ? 1120 : 960, 0.18);
      } else if (cfg.appearance === 'GOUDIE_PRINCE' && (f.currentMove === 'SKILL2' || f.currentMove === 'SKILL2_B') && f.stateFrame === 8) {
        this.playMetalClink(580, 0.2);
        this.playWindDash();
      } else if (cfg.appearance === 'GOUDIE_PRINCE' && f.currentMove === 'ULTIMATE' && (f.stateFrame === 4 || f.stateFrame === 22 || f.stateFrame === 33)) {
        if (f.stateFrame === 4) this.playWindDash();
        if (f.stateFrame === 22) this.playMetalClink(1080, 0.2);
        if (f.stateFrame === 33) {
          this.playBerserkRoar();
          this.playMetalClink(540, 0.24);
        }
      } else if (cfg.appearance === 'NAIWA_FROG' && f.currentMove === 'SKILL1' && f.stateFrame === 16) {
        playNaiwaBellyLaugh(this.getContext());
      } else if (cfg.appearance === 'BOHE_CAT' && (f.currentMove === 'SKILL1' || f.currentMove === 'SKILL2') && f.stateFrame === 4) {
        this.playWindDash();
      } else if (
        cfg.appearance === 'SIKONG_THUNDER' &&
        (f.currentMove === 'SKILL1' || f.currentMove === 'A_EMPOWERED') &&
        f.stateFrame === 4
      ) {
        this.playThunderZap();
      } else if (cfg.appearance === 'TAIDI_PANDA' && f.currentMove === 'SKILL2' && f.stateFrame === 5) {
        this.playBerserkRoar();
      } else if (
        cfg.appearance === 'TAIDI_PANDA' &&
        f.currentMove === 'ULTIMATE' &&
        (f.stateFrame === 12 || f.stateFrame === 22 || f.stateFrame === 32 || f.stateFrame === 42 || f.stateFrame === 52)
      ) {
        this.playSwingWhoosh('blade');
      }
    }
  }

  private handleEvent(ev: GameEvent, configs: [NinjaConfig, NinjaConfig]): void {
    switch (ev.type) {
      case 'BALL_BOUNCE': this.playBasketballBounce(ev.pitch);break;
      case 'HIT': {
        const heavy = !!ev.heavyContact;
        this.playHit(ev.isUltimate, ev.blockedByArmor, ev.isAir, !!ev.chargeFacing, heavy, heavy && !!ev.skillImpactFacing);
        this.vibrate(heavy ? 35 : ev.isUltimate ? 28 : 12);
        break;
      }
      case 'SUBSTITUTION':
        this.playSubstitution();
        this.vibrate(18);
        break;
      case 'GUARD_SUCCESS':
        this.playGuardDing();
        this.vibrate(16);
        break;
      case 'PROTECTION_TRIGGERED':
        this.playProtectionAlert();
        break;
      case 'WEAPON_DROP':
        this.playMetalClink(620, 0.14);
        break;
      case 'CK_STANCE':
        this.playMetalClink(ev.mode === 'SWORD_ARRAY' ? 1120 : 880, 0.18);
        break;
      case 'WEAPON_PICKUP':
        if (ev.empowered) {
          this.playChime([660, 880, 1175], 0.06, 0.14);
        } else {
          this.playMetalClink(820, 0.1);
        }
        break;
      case 'TAIL_GRAB_HIT':
        this.playWhipGrab();
        this.vibrate(20);
        break;
      case 'BERSERK_START':
        this.playBerserkRoar();
        this.vibrate([25, 30, 40]);
        break;
      case 'CHEAT_TRIGGERED':
        this.playCheatGlitch();
        break;
      case 'SCROLL_CAST':
        if (ev.scrollId === 'LIGHTNING_STRIKE') {
          this.playThunderZap();
        } else if (ev.scrollId === 'FROST_SNOW') {
          this.playFrostWhoosh();
        } else if (ev.scrollId === 'WIND_VORTEX' || ev.scrollId === 'CYCLONE') {
          this.playWindDash();
        } else if (ev.scrollId === 'CHAKRA_SURGE') {
          this.playChime([523, 659, 784, 1046], 0.04, 0.14);
        } else {
          this.playChime([392, 587, 784], 0.04, 0.15);
        }
        this.vibrate(20);
        break;
      case 'HEAL':
        this.playChime([523, 659, 784, 1046], 0.045, 0.12);
        break;
      case 'PROJECTILE_SPAWN':
        this.playProjectileCue(ev.kind);
        break;
      case 'ULTIMATE_CAST':
        if (configs[ev.slot].appearance === 'NAIWA_FROG') {
          playNaiwaManiacalLaugh(this.getContext());
        } else if(configs[ev.slot].appearance==='XIAOHEIZI_KUN'){
          this.playKunStageBeat();
        } else if(configs[ev.slot].appearance==='BOHE_CAT'){
          this.playTornadoRoar();
        } else if(configs[ev.slot].appearance==='SIKONG_THUNDER'){
          this.playThunderClapUltimate();
        } else {
          this.playUltimateSurge();
        }
        this.vibrate([30, 25, 45]);
        break;
      case 'ROUND_END':
        this.playChime([523, 659, 784, 1046], 0.06, 0.16);
        this.vibrate([25, 30, 35]);
        break;
      case 'KO':
        this.playKoGong();
        if(ev.winnerSlot!==-1 && configs[ev.winnerSlot].id==='xiaoheizi_kun'){
          const ctx=this.getContext();
          if(ctx){
            const src=ctx.createBufferSource(), gain=ctx.createGain(), filter=ctx.createBiquadFilter();
            src.buffer=this.getNoiseBuffer(ctx);src.loop=true;
            filter.type='bandpass';filter.frequency.value=1150;
            const t=ctx.currentTime;
            gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.22,t+.2);
            gain.gain.exponentialRampToValueAtTime(.001,t+1.15);
            src.connect(filter).connect(gain).connect(ctx.destination);src.start(t);src.stop(t+1.2);
          }
        }
        this.vibrate([45, 40, 80]);
        break;
    }
  }

  public playUiClick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  private playSwingWhoosh(kind: 'blade' | 'paw'): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(kind === 'blade' ? 2400 : 1100, now);
    filter.frequency.exponentialRampToValueAtTime(kind === 'blade' ? 750 : 420, now + 0.08);
    filter.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(kind === 'blade' ? 0.08 : 0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.1);
  }

  private playHit(isUltimate: boolean, armored: boolean, isAir: boolean, charge: boolean, heavy: boolean, skill: boolean): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastHitSoundTime < 0.032) return;
    this.lastHitSoundTime = now;

    // 1. 低频拳脚冲击主体
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = armored ? 'square' : 'triangle';
    const baseFreq = skill ? 190 : heavy ? 156 : charge ? 132 : isUltimate ? 196 : isAir ? 245 : 172;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 34 : charge ? 32 : 40, now + (heavy || isUltimate ? 0.19 : 0.095));
    gain.gain.setValueAtTime(heavy ? 0.34 : isUltimate ? 0.27 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy || isUltimate ? 0.21 : 0.105));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);

    // 2. 重拳/浮空/奥义/连段次低频胸口闷响（Sub-Bass Body Thump）
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    const thumpAt = now + (skill ? 0.012 : 0);
    sub.type = 'sine';
    sub.frequency.setValueAtTime(skill ? 118 : heavy || isUltimate ? 96 : 82, thumpAt);
    sub.frequency.exponentialRampToValueAtTime(32, thumpAt + (heavy || isUltimate ? 0.16 : 0.075));
    subGain.gain.setValueAtTime(heavy ? 0.32 : isUltimate ? 0.26 : isAir ? 0.16 : 0.12, thumpAt);
    subGain.gain.exponentialRampToValueAtTime(0.001, thumpAt + (heavy || isUltimate ? 0.18 : 0.085));
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(thumpAt);
    sub.stop(thumpAt + 0.19);

    // 3. 清脆肉感皮鞭打击爆裂瞬态（Crispy Snap Crack）
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = armored ? 'highpass' : 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 2750 : armored ? 1950 : isAir ? 2100 : 1550, now);
    filter.Q.setValueAtTime(heavy ? 1.15 : 1.4, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 520 : 620, now + (heavy ? 0.1 : 0.055));
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(heavy ? 0.26 : isUltimate ? 0.21 : 0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy || isUltimate ? 0.14 : 0.065));
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.16);
  }

  private playSubstitution(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 木桩「咔哒」声
    const wood = ctx.createOscillator();
    const wGain = ctx.createGain();
    wood.type = 'sine';
    wood.frequency.setValueAtTime(520, now);
    wood.frequency.exponentialRampToValueAtTime(210, now + 0.06);
    wGain.gain.setValueAtTime(0.2, now);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    wood.connect(wGain);
    wGain.connect(ctx.destination);
    wood.start(now);
    wood.stop(now + 0.08);

    // 替身烟雾「嘭」
    const smoke = ctx.createBufferSource();
    smoke.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.18);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.16, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    smoke.connect(filter);
    filter.connect(sGain);
    sGain.connect(ctx.destination);
    smoke.start(now);
    smoke.stop(now + 0.22);
  }

  private playGuardDing(): void {
    this.playChime([988, 1480], 0.015, 0.16);
  }

  private playProtectionAlert(): void {
    this.playChime([880, 620], 0.07, 0.14);
  }

  private playMetalClink(freq: number, volume: number): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.09);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private playWhipGrab(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  private playBerserkRoar(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(280, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.45);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  private playCheatGlitch(): void {
    this.playChime([523, 784, 1046, 1568], 0.04, 0.12);
  }

  private playProjectileCue(kind: ProjectileKind): void {
    if (kind === 'DAGGER' || kind === 'SPIRIT_DAGGER') {
      this.playSwingWhoosh('blade');
    } else if (kind === 'PUPPY_WAIGUA' || kind === 'PUPPY_WANZI' || kind === 'DOG_ARMY_PUPPY') {
      this.playPuppyBark();
    } else if (kind === 'ICE_BREATH' || kind === 'SNOWBALL') {
      this.playFrostWhoosh();
    } else if (kind === 'DROOL_SHOT') {
      this.playWaterBloop();
    } else if(kind==='BASKETBALL'){
      this.playBasketballBounce();
    } else if(kind==='THUNDER_ORB'){
      this.playThunderZap();
    }
  }

  private playBasketballBounce(pitch=1): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(215*pitch, now);
    osc.frequency.exponentialRampToValueAtTime(92*pitch, now + 0.085);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  private playKunStageBeat(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 唱·跳·Rap·篮球：4 拍卡点电音合成节拍 + 篮球拍击回响
    const notes = [330, 392, 440, 587, 523, 659];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, start + 0.08);
      gain.gain.setValueAtTime(0.13, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.11);
    });
    // 同步三下篮球拍击底鼓
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.22;
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(195, t);
      kick.frequency.exponentialRampToValueAtTime(68, t + 0.1);
      kGain.gain.setValueAtTime(0.22, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      kick.connect(kGain);
      kGain.connect(ctx.destination);
      kick.start(t);
      kick.stop(t + 0.13);
    }
  }

  private playWindDash(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.14);
    filter.Q.setValueAtTime(2.4, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.26);

    // 可爱薄荷猫轻喵起手音
    const meow = ctx.createOscillator();
    const mGain = ctx.createGain();
    meow.type = 'triangle';
    meow.frequency.setValueAtTime(760, now);
    meow.frequency.exponentialRampToValueAtTime(1080, now + 0.05);
    meow.frequency.exponentialRampToValueAtTime(640, now + 0.12);
    mGain.gain.setValueAtTime(0.08, now);
    mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    meow.connect(mGain);
    mGain.connect(ctx.destination);
    meow.start(now);
    meow.stop(now + 0.14);
  }

  private playTornadoRoar(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 持续呼啸龙卷风滤波扫频噪声
    for (let i = 0; i < 3; i++) {
      const start = now + i * 0.28;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420 + i * 160, start);
      filter.frequency.exponentialRampToValueAtTime(1950, start + 0.16);
      filter.frequency.exponentialRampToValueAtTime(520, start + 0.34);
      filter.Q.setValueAtTime(3.2, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(start);
      src.stop(start + 0.38);
    }
  }

  private playPuppyBark(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.1);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  private playFrostWhoosh(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2200, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.2);
  }

  private playWaterBloop(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  private playUltimateSurge(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.26);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  private playThunderZap(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2600, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.13);
  }

  private playThunderClapUltimate(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.22;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800 - i * 350, t);
      filter.frequency.exponentialRampToValueAtTime(160, t + 0.28);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.32);

      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(140, t);
      sub.frequency.exponentialRampToValueAtTime(42, t + 0.26);
      sGain.gain.setValueAtTime(0.2, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      sub.connect(sGain);
      sGain.connect(ctx.destination);
      sub.start(t);
      sub.stop(t + 0.3);
    }
  }

  public playEmoteSound(kind: EmoteDef['sound']): void {
    if (this.muted) return;
    this.unlock();
    switch (kind) {
      case 'laugh':
        playNaiwaBellyLaugh(this.getContext());
        break;
      case 'thunder':
        this.playThunderZap();
        break;
      case 'kun':
        this.playBasketballBounce();
        this.playChime([523, 659, 784], 0.045, 0.14);
        break;
      case 'taunt':
        this.playChime([440, 554, 494, 659], 0.05, 0.14);
        break;
      case 'gg':
        this.playChime([523, 659, 784, 1046], 0.055, 0.16);
        break;
      case 'sweat':
        this.playChime([620, 480], 0.07, 0.13);
        break;
    }
  }

  private playKoGong(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const freq of [130, 195, 261]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.6);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.68);
    }
  }

  private playChime(freqs: number[], stepSec: number, vol: number): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    freqs.forEach((f, idx) => {
      const start = now + idx * stepSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }
}

export const soundEngine = new SoundEngine();
