import type { FighterEntity, MoveDef } from '../../core/types';
import type { Atlas } from '../actors';

/**
 * 严格遵循 Codex 4x4 透明精灵图规范：
 * 资源路径：public/assets/BOHE_CAT.png（1024x1024 真透明 RGBA PNG）
 * 16 格逐行（行优先左→右）紧凑非透明边界框 [sx, sy, w, h]：
 * - Row 1 (0..3):  4 帧疾风奔跑与低身冲刺循环
 * - Row 2 (4..7):  傲娇抱臂待机(4) / 蓄力低伏(5) / 喵爪突刺(6) / 猫尾上挑(7)
 * - Row 3 (8..11): 飞弹头槌冲锋(8) / 小风团回旋冲刺(9) / 龙卷风疾旋A(10) / 龙卷风疾旋B(11)
 * - Row 4 (12..15): 滞空飞扑重砸(12) / 受击(> <)(13) / 倒地晕眩(14) / 得意胜利(:3)(15)
 */
export const BOHE_FRAMES: ReadonlyArray<readonly [number, number, number, number]> = [
  [32, 43, 170, 178],
  [283, 37, 181, 177],
  [544, 49, 165, 171],
  [783, 49, 207, 168],
  [30, 302, 163, 174],
  [288, 315, 167, 167],
  [537, 302, 182, 177],
  [807, 286, 175, 181],
  [7, 567, 223, 168],
  [283, 557, 185, 173],
  [540, 555, 190, 175],
  [800, 555, 191, 177],
  [24, 809, 195, 174],
  [300, 810, 145, 180],
  [540, 851, 176, 159],
  [797, 811, 173, 178],
];

const isMobileDevice =
  typeof navigator !== 'undefined' &&
  typeof screen !== 'undefined' &&
  navigator.maxTouchPoints > 0 &&
  Math.min(screen.width, screen.height) <= 960;

const origins = new WeakMap<FighterEntity, { frame: number; x: number; y: number; face: number }>();

function sampleSeq(seq: number[], progress: number): number {
  const idx = Math.max(0, Math.min(seq.length - 1, Math.floor(progress * seq.length)));
  return seq[idx];
}

export function drawBohe(
  c: CanvasRenderingContext2D,
  base: Atlas,
  time: number,
  f: FighterEntity,
  m?: MoveDef
): void {
  if (!base.image.width) return;

  const t = f.stateFrame;
  const state = f.state;
  const style = m?.visualStyle;
  const start = Math.max(1, m?.hitboxes[0]?.startFrame ?? 5);
  const end = Math.max(start + 1, m?.hitboxes.at(-1)?.endFrame ?? start + 6);
  const active = t >= start;
  const recovering = t > end;

  let id = 4;
  let x = 0;
  let lift = state === 'IDLE' ? 1.3 * (1 + Math.sin(time * .095)) : 0;
  let afterimage = false;
  let inTornado = false;

  if (state === 'KO' || state === 'KNOCKDOWN') {
    id = 14;
  } else if (state === 'WAKEUP') {
    id = t < 5 ? 14 : t < 11 ? 5 : 4;
  } else if (state === 'HITSTUN' || state === 'AIRBORNE') {
    id = 13;
    x = -6 * Math.exp(-t / 5);
  } else if (state === 'MOVE') {
    id = Math.floor(t / 3) % 4;
    lift = 4 + 4 * Math.sin((t * Math.PI) / 5);
  } else if (m) {
    const a = t / start;
    const b = (t - start) / (end - start + 1);
    const r = (t - end - 1) / Math.max(1, m.totalFrames - end - 1);
    const seq = (wind: number[], hit: number[], exit: number[]) =>
      !active ? sampleSeq(wind, a) : !recovering ? sampleSeq(hit, b) : sampleSeq(exit, r);

    if (style === 'MINT_TORNADO') {
      if (t < 8) {
        id = 5;
      } else if (t <= 58) {
        id = Math.floor(t / 2) % 2 === 0 ? 10 : 11;
        lift = 14 + 6 * Math.sin(t * 0.55);
        afterimage = true;
        inTornado = true;
      } else {
        id = 15;
      }
    } else if (style === 'CAT_SPIN_CHARGE') {
      if (t < 5) {
        id = 5;
      } else if (t <= 30) {
        id = [9, 10, 11][Math.floor(t / 2) % 3];
        lift = 8 + 4 * Math.sin(t * 0.6);
        afterimage = true;
      } else {
        id = 15;
      }
    } else if (style === 'MINT_DASH_RUSH') {
      if (m.id === 'A4') {
        id = seq([5, 12], [12, 8], [8, 4]);
        lift = active && !recovering ? 14 * Math.sin(Math.PI * b) : 0;
        afterimage = active && !recovering;
        x = !active ? -3 : !recovering ? 10 : 10 * (1 - r);
      } else {
        id = seq([5, 3], [8, 8], [3, 4]);
        afterimage = active && !recovering;
        x = !active ? -5 : !recovering ? 14 : 14 * (1 - r);
      }
    } else if (m.id === 'A3') {
      id = seq([5], [7, 7], [4]);
      lift = active && !recovering ? 12 * Math.sin(Math.PI * b) : 0;
      x = !active ? -2 : !recovering ? 7 : 7 * (1 - r);
    } else if (m.id === 'A2') {
      id = seq([5, 6], [6, 3], [4]);
      x = !active ? -2 : !recovering ? 8 : 8 * (1 - r);
    } else {
      id = seq([5], [6], [4]);
      x = !active ? -2 : !recovering ? 6 : 6 * (1 - r);
    }
  }

  const prev = origins.get(f);
  if (prev && prev.face === f.facing && time >= prev.frame && time - prev.frame < 4 && state === 'ATTACK') {
    const w = 1 - Math.pow(0.45, time - prev.frame);
    x = prev.x + (x - prev.x) * w;
    lift = prev.y + (lift - prev.y) * w;
  }
  origins.set(f, { frame: time, x, y: lift, face: f.facing });

  const [sx, sy, w, h] = BOHE_FRAMES[id];
  const { image: sheet, ratio } = base;
  const scale = 0.5;
  const pad = Math.min(3, sx, sy, sheet.width / ratio - sx - w, sheet.height / ratio - sy - h);
  const drawW = (w + pad * 2) * scale;
  const drawH = (h + pad * 2) * scale;
  const left = x - drawW * 0.5;
  const top = -drawH + pad * scale - lift;

  c.save();
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';

  const paint = (dx: number) =>
    c.drawImage(
      sheet,
      (sx - pad) * ratio,
      (sy - pad) * ratio,
      (w + pad * 2) * ratio,
      (h + pad * 2) * ratio,
      left + dx,
      top,
      drawW,
      drawH
    );

  if (afterimage) {
    c.save();
    c.globalAlpha *= 0.2;
    paint(-36);
    c.globalAlpha *= 1.75;
    paint(-17);
    c.restore();
  }

  if (f.slot === 1) {
    c.save();
    c.strokeStyle = 'rgba(244, 114, 182, 0.6)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(0, -2, 26, 8, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  // 化身龙卷风期间：本体略微半透明融入高速风暴眼，再由外层龙卷风漏斗完全包裹！
  if (inTornado) {
    c.globalAlpha *= 0.82;
  }
  c.shadowColor = 'rgba(13, 148, 136, 0.55)';
  c.shadowOffsetY = 2;
  c.shadowBlur = isMobileDevice ? 0 : 8;
  paint(0);
  c.restore();
}

export function drawBoheMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number,
  facing: number
): boolean {
  if (style === 'MINT_CLAW') {
    ctx.save();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(28, -36 + i * 10, 24, -0.75, 0.85);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(32, -36, 28, -0.6, 0.7);
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (style === 'MINT_DASH_RUSH') {
    if (frame >= 4 && frame <= 20) {
      ctx.save();
      // 青粉高速冲锋突破风锥
      const grad = ctx.createLinearGradient(-45, -40, 88, -40);
      grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
      grad.addColorStop(0.55, 'rgba(94, 234, 212, 0.52)');
      grad.addColorStop(1, 'rgba(244, 114, 182, 0.88)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-42, -74);
      ctx.lineTo(88, -38);
      ctx.lineTo(-42, -4);
      ctx.closePath();
      ctx.fill();

      // 冲锋高速流线
      ctx.strokeStyle = 'rgba(204, 251, 241, 0.9)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const yy = -62 + i * 16;
        ctx.beginPath();
        ctx.moveTo(-58 - (frame * 5 + i * 13) % 28, yy);
        ctx.lineTo(44, yy);
        ctx.stroke();
      }
      ctx.restore();
    }
    return true;
  }

  if (style === 'CAT_SPIN_CHARGE') {
    if (frame >= 5 && frame <= 32) {
      ctx.save();
      // 迷你薄荷小风团旋涡（3 层高速旋转风环 + 粉红丝带）
      for (let i = 0; i < 4; i++) {
        const yy = -14 - i * 19;
        const rx = 34 + i * 8 + Math.sin(frame * 0.6 + i) * 4;
        const ry = 10 + i * 2;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(45, 212, 191, 0.88)' : 'rgba(244, 114, 182, 0.78)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        const startA = frame * 0.55 + i * 1.1;
        ctx.ellipse(0, yy, rx, ry, 0, startA, startA + Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.restore();
    }
    return true;
  }

  if (style === 'MINT_TORNADO') {
    if (frame >= 7 && frame <= 60) {
      ctx.save();
      const intensity = frame < 14 ? (frame - 6) / 8 : frame > 52 ? Math.max(0, (60 - frame) / 8) : 1;
      const sway = Math.sin(frame * 0.42) * 8;

      // 1. 巨型薄荷龙卷风半透明漏斗核心主体（上宽下窄气柱）
      const funnelGrad = ctx.createLinearGradient(0, -215, 0, 6);
      funnelGrad.addColorStop(0, `rgba(45, 212, 191, ${0.58 * intensity})`);
      funnelGrad.addColorStop(0.45, `rgba(153, 246, 228, ${0.46 * intensity})`);
      funnelGrad.addColorStop(0.8, `rgba(244, 114, 182, ${0.32 * intensity})`);
      funnelGrad.addColorStop(1, `rgba(45, 212, 191, ${0.18 * intensity})`);
      ctx.fillStyle = funnelGrad;
      ctx.beginPath();
      ctx.moveTo(-108 * intensity + sway, -210);
      ctx.quadraticCurveTo(-68 * intensity, -100, -34 * intensity, 4);
      ctx.lineTo(34 * intensity, 4);
      ctx.quadraticCurveTo(68 * intensity, -100, 108 * intensity + sway, -210);
      ctx.closePath();
      ctx.fill();

      // 2. 8 层高速螺旋气流环（青绿主旋风 + 薄荷粉红挑染风带）
      for (let i = 0; i < 8; i++) {
        const ratio = i / 7;
        const yy = -8 - ratio * 192;
        const rx = (34 + ratio * 78) * intensity;
        const ry = (11 + ratio * 14) * intensity;
        const ox = Math.sin(frame * 0.55 + i * 0.9) * (6 + ratio * 10);
        const startAngle = frame * 0.65 + i * 0.85;

        ctx.strokeStyle =
          i % 3 === 1
            ? `rgba(244, 114, 182, ${0.88 * intensity})`
            : i % 2 === 0
              ? `rgba(45, 212, 191, ${0.95 * intensity})`
              : `rgba(240, 253, 250, ${0.9 * intensity})`;
        ctx.lineWidth = 4.5 + ratio * 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(ox, yy, rx, ry, 0, startAngle, startAngle + Math.PI * 1.35);
        ctx.stroke();
      }

      // 3. 地面狂风卷尘圆环
      ctx.strokeStyle = `rgba(204, 251, 241, ${0.85 * intensity})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 2, (58 + (frame % 6) * 6) * intensity, 18 * intensity, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 4. 绕龙卷风飞舞的薄荷叶与猫爪风刃
      ctx.font = 'bold 18px "Segoe UI Emoji", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 6; i++) {
        const a = frame * 0.32 + i * ((Math.PI * 2) / 6);
        const hRatio = ((frame * 0.04 + i * 0.17) % 1);
        const rad = (42 + hRatio * 74) * intensity;
        const lx = Math.cos(a) * rad;
        const ly = -14 - hRatio * 186;
        ctx.fillStyle = i % 2 === 0 ? '#5eead4' : '#f472b6';
        ctx.fillText(i % 2 === 0 ? '🍃' : '✦', lx, ly);
      }

      ctx.scale(facing, 1);
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0d9488';
      ctx.lineWidth = 3;
      ctx.strokeText('薄荷龙卷风', sway * 0.5, -220);
      ctx.fillText('薄荷龙卷风', sway * 0.5, -220);
      ctx.restore();
    }
    return true;
  }

  return false;
}
