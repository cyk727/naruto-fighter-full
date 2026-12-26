/**
 * 奶蛙魔性电子笑声合成器（纯 Web Audio API，零外部音频文件依赖，Node/测试环境自动静默）
 * 还原二创视频里标志性的高亢、带电子鬼畜质感的「哈-哈-哈-哈-齁齁齁」魔性狂笑！
 */
/**
 * 播放奶蛙招牌魔性连环大笑（3 技能释放时触发）
 */
export function playNaiwaManiacalLaugh(ctx: AudioContext | null): void {
  if (!ctx) return;

  const now = ctx.currentTime;
  // 8 声急促高亢且音高起伏鬼畜的「哈-哈-哈-哈-齁-齁-哈-哈!!」
  const syllables: Array<{ t: number; fStart: number; fPeak: number; dur: number }> = [
    { t: 0.0, fStart: 540, fPeak: 820, dur: 0.09 },
    { t: 0.11, fStart: 580, fPeak: 920, dur: 0.09 },
    { t: 0.22, fStart: 620, fPeak: 980, dur: 0.09 },
    { t: 0.33, fStart: 670, fPeak: 1080, dur: 0.1 },
    { t: 0.45, fStart: 460, fPeak: 760, dur: 0.085 },
    { t: 0.55, fStart: 490, fPeak: 840, dur: 0.085 },
    { t: 0.65, fStart: 700, fPeak: 1180, dur: 0.11 },
    { t: 0.78, fStart: 740, fPeak: 1260, dur: 0.14 },
  ];

  for (const s of syllables) {
    const start = now + s.t;
    const osc = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    // 锯齿波 + 轻微鼻音共振带通 + 颤音调制 = 极其魔性的电子青蛙狂笑质感
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(s.fStart, start);
    osc.frequency.exponentialRampToValueAtTime(s.fPeak, start + s.dur * 0.45);
    osc.frequency.exponentialRampToValueAtTime(s.fStart * 0.82, start + s.dur);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(28, start);
    modGain.gain.setValueAtTime(42, start);
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350, start);
    filter.Q.setValueAtTime(3.2, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + s.dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    mod.start(start);
    osc.stop(start + s.dur + 0.02);
    mod.stop(start + s.dur + 0.02);
  }
}

/**
 * 1 技能大肚皮充气弹飞时的短促「咯咯嘭！」音效
 */
export function playNaiwaBellyLaugh(ctx: AudioContext | null): void {
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.exponentialRampToValueAtTime(720, now + 0.08);
  osc.frequency.exponentialRampToValueAtTime(180, now + 0.22);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.25);
}
