/**
 * 零外部文件 · 和风燃系电子战斗 BGM 合成器（纯 Web Audio API）
 * - 音阶：日本经典都节五声音阶（In-Sen Scale: D - Eb - G - A - Bb），自带浓郁和风决斗场热血感
 * - 配器：三味线质感拨弦主旋律 + 电子脉冲低音 Bass + 太鼓节奏鼓点
 * - 动态提速：残血时自动从 128 BPM 切入 148 BPM 决胜狂燃加速模式！
 */

const BGM_STORAGE_KEY = 'naruto_fighter_bgm_enabled';

// D4=293.66, Eb4=311.13, G4=392.00, A4=440.00, Bb4=466.16, D5=587.33, Eb5=622.25, G5=783.99
const MELODY_A = [
  587.33, 0, 622.25, 587.33, 440.0, 0, 466.16, 440.0,
  392.0, 440.0, 587.33, 0, 622.25, 783.99, 622.25, 587.33,
];
const MELODY_B = [
  783.99, 0, 622.25, 587.33, 466.16, 440.0, 392.0, 0,
  440.0, 587.33, 622.25, 587.33, 440.0, 311.13, 293.66, 0,
];
const BASS_LINE = [
  146.83, 146.83, 0, 146.83, 155.56, 0, 146.83, 116.54,
  110.0, 110.0, 0, 110.0, 116.54, 0, 130.81, 146.83,
];

export class BgmEngine {
  private enabled = true;
  private running = false;
  private urgent = false;
  private step = 0;
  private timer: number | null = null;
  private getCtx: () => AudioContext | null;
  private getNoise: (ctx: AudioContext) => AudioBuffer;

  constructor(
    getCtx: () => AudioContext | null,
    getNoise: (ctx: AudioContext) => AudioBuffer
  ) {
    this.getCtx = getCtx;
    this.getNoise = getNoise;
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(BGM_STORAGE_KEY);
        if (saved === '0') this.enabled = false;
      } catch {
        // 忽略存储限制
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BGM_STORAGE_KEY, on ? '1' : '0');
      } catch {
        // 忽略存储限制
      }
    }
    if (!on) {
      this.stop();
    } else {
      this.ensureStarted();
    }
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public setUrgent(urgent: boolean): void {
    this.urgent = urgent;
  }

  public ensureStarted(): void {
    if (!this.enabled || this.running || typeof window === 'undefined') return;
    const ctx = this.getCtx();
    if (!ctx) return;
    this.running = true;
    this.scheduleNext();
  }

  public stop(): void {
    this.running = false;
    if (this.timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(): void {
    if (!this.running || !this.enabled) return;
    const ctx = this.getCtx();
    if (ctx && ctx.state === 'running') {
      this.playStep(ctx, this.step);
      this.step = (this.step + 1) % 32;
    }
    // 普通战斗 128 BPM（十六分音符 ~117ms）；残血加速 148 BPM（~101ms）！
    const stepMs = this.urgent ? 101 : 117;
    this.timer = window.setTimeout(() => this.scheduleNext(), stepMs);
  }

  private playStep(ctx: AudioContext, stepIdx: number): void {
    const now = ctx.currentTime;
    const localStep = stepIdx % 16;
    const melody = stepIdx < 16 ? MELODY_A : MELODY_B;
    const leadFreq = melody[localStep];
    const bassFreq = BASS_LINE[localStep];

    // 1. 和风三味线质感拨弦主旋律
    if (leadFreq > 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(leadFreq, now);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(leadFreq * 2.2, now);
      filter.Q.setValueAtTime(1.6, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.042, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);

      // 残血狂燃态叠一层高八度电子燃音点缀
      if (this.urgent && localStep % 2 === 0) {
        const hi = ctx.createOscillator();
        const hGain = ctx.createGain();
        hi.type = 'triangle';
        hi.frequency.setValueAtTime(leadFreq * 2, now);
        hGain.gain.setValueAtTime(0.018, now);
        hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        hi.connect(hGain);
        hGain.connect(ctx.destination);
        hi.start(now);
        hi.stop(now + 0.09);
      }
    }

    // 2. 燃系电子低音 Bass
    if (bassFreq > 0) {
      const bass = ctx.createOscillator();
      const bGain = ctx.createGain();
      bass.type = 'triangle';
      bass.frequency.setValueAtTime(bassFreq, now);
      bGain.gain.setValueAtTime(0.055, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      bass.connect(bGain);
      bGain.connect(ctx.destination);
      bass.start(now);
      bass.stop(now + 0.12);
    }

    // 3. 太鼓重拍 Kick（每 4 步一记 + 切分反拍）
    if (localStep % 4 === 0 || (this.urgent && localStep === 14)) {
      const drum = ctx.createOscillator();
      const dGain = ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(135, now);
      drum.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      dGain.gain.setValueAtTime(0.075, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      drum.connect(dGain);
      dGain.connect(ctx.destination);
      drum.start(now);
      drum.stop(now + 0.11);
    }

    // 4. 脆响电子军鼓/拍板（第 4、12 步）
    if (localStep === 4 || localStep === 12) {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoise(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1800, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.032, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.07);
    }
  }
}
