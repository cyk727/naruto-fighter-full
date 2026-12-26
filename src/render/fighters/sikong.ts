import { fromFp } from '../../core/constants';
import type { FighterEntity, MoveDef, ProjectileEntity } from '../../core/types';
import type { Atlas } from '../actors';

type Rect = readonly [number, number, number, number];

/**
 * 严格遵循 Codex 4x4 透明精灵图规范：
 * 资源路径：public/assets/SIKONG_THUNDER.png（1024x1024 真透明 RGBA PNG）
 * - Row 1 (0..3):  4 帧雷霆奔跑与疾闪循环
 * - Row 2 (4..7):  雷霆战神待机(4) / 奔雷直拳(5) / 雷霆罚肘(6) / 天雷上勾(7)
 * - Row 3 (8..11): 天雷强化掌(8) / 奔雷疾突进(9) / 狂雷击蓄力(10) / 狂雷击轰出(11)
 * - Row 4 (12..15): 雷霆万钧升空(12) / 受击(13) / 倒地晕眩(14) / 雷神落地砸地(15)
 */
export const SIKONG_FRAMES: readonly Rect[] = [
  [40, 52, 154, 181],
  [310, 50, 132, 185],
  [546, 52, 151, 181],
  [785, 62, 195, 169],
  [76, 305, 120, 186],
  [309, 308, 167, 183],
  [554, 310, 164, 181],
  [843, 299, 109, 188],
  [42, 564, 183, 183],
  [269, 579, 216, 163],
  [576, 564, 116, 183],
  [818, 564, 174, 183],
  [50, 805, 166, 184],
  [318, 821, 127, 182],
  [549, 907, 181, 114],
  [804, 837, 158, 178],
];

// 与 Codex mintKunMotion.ts 完全同源的关键帧曲线系统：[frame, pose, forward, lift, tilt, height]
type Key = [frame: number, pose: number, forward: number, lift: number, tilt: number, height: number];
type Tracks = Partial<Record<MoveDef['id'], Key[]>>;

const rest: Key = [0, 4, 0, 0, 0, 1];
const sikongTracks: Tracks = {
  A1: [
    rest,
    [2, 10, -4, 0, -5, 0.94],
    [4, 5, 10, 2, 7, 1.02],
    [8, 5, 8, 0, 3, 0.97],
    [12, 4, 2, 0, 0, 0.98],
    [16, 4, 0, 0, 0, 1],
  ],
  A2: [
    rest,
    [3, 10, -5, 0, -7, 0.92],
    [6, 6, 13, 3, 10, 1.03],
    [11, 6, 10, 1, 6, 0.96],
    [15, 3, 4, 0, 2, 0.97],
    [19, 4, 0, 0, 0, 1],
  ],
  A3: [
    rest,
    [3, 15, -4, 0, -6, 0.9],
    [6, 7, 8, 9, -8, 1.05],
    [11, 7, 9, 14, -5, 1.03],
    [16, 12, 5, 6, 0, 0.98],
    [20, 15, 2, 0, 3, 0.93],
    [23, 4, 0, 0, 0, 1],
  ],
  A4: [
    rest,
    [4, 12, -3, 10, -7, 1.04],
    [8, 15, 11, 2, 10, 0.91],
    [14, 15, 9, 0, 6, 0.92],
    [20, 10, 3, 0, -2, 0.96],
    [27, 4, 0, 0, 0, 1],
  ],
  A_EMPOWERED: [
    rest,
    [2, 10, -6, 0, -8, 0.91],
    [5, 8, 15, 3, 9, 1.04],
    [12, 8, 13, 1, 5, 0.97],
    [17, 11, 5, 0, 1, 0.97],
    [21, 4, 0, 0, 0, 1],
  ],
  SKILL1: [
    rest,
    [2, 3, -6, 0, -7, 0.9],
    [5, 9, 18, 4, 11, 1.02],
    [12, 9, 16, 2, 8, 0.96],
    [17, 3, 8, 0, 3, 0.95],
    [21, 10, 2, 0, -1, 0.97],
    [25, 4, 0, 0, 0, 1],
  ],
  SKILL2: [
    rest,
    [3, 10, -6, 1, -8, 0.93],
    [7, 10, -3, 2, -4, 0.96],
    [8, 11, 11, 2, 6, 1.03],
    [14, 11, 8, 0, 3, 0.97],
    [20, 5, 3, 0, 0, 0.98],
    [25, 4, 0, 0, 0, 1],
  ],
  ULTIMATE: [
    rest,
    [3, 15, -3, 0, -6, 0.89],
    [8, 12, 0, 26, -5, 1.05],
    [16, 12, 2, 36, 4, 1.04],
    [25, 12, -2, 40, -4, 1.05],
    [34, 12, 4, 30, 6, 1.03],
    [38, 15, 14, 0, 11, 0.88],
    [48, 15, 11, 0, 6, 0.92],
    [56, 8, 4, 2, -2, 1.01],
    [63, 4, 0, 0, 0, 1],
  ],
};

export function sampleSikongMotion(move: MoveDef['id'], t: number) {
  const keys = sikongTracks[move] ?? [rest];
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1][0] <= t) i++;
  const a = keys[i];
  const b = keys[i + 1] ?? a;
  const u = (t - a[0]) / Math.max(1, b[0] - a[0]);
  const q = u * u * (3 - 2 * u);
  const mix = (n: number) => a[n] + (b[n] - a[n]) * q;
  return {
    pose: a[1],
    x: mix(2),
    lift: mix(3),
    tilt: mix(4),
    height: mix(5),
  };
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  width = 3.5
): void {
  const steps = 5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const bx = x1 + (x2 - x1) * t;
    const by = y1 + (y2 - y1) * t;
    const jitter = Math.sin(seed * 1.9 + i * 2.7) * 14;
    const perpX = -(y2 - y1);
    const perpY = x2 - x1;
    const len = Math.max(1, Math.hypot(perpX, perpY));
    ctx.lineTo(bx + (perpX / len) * jitter, by + (perpY / len) * jitter);
  }
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = width + 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = Math.max(1.2, width * 0.55);
  ctx.stroke();
}

const origins = new WeakMap<FighterEntity, { frame: number; x: number; y: number; face: number }>();

/**
 * Codex `src/render/actors.ts` 丝滑渲染入口（关键帧缓动 + 挤压拉伸 + 残影 + 雷霆觉醒电弧）
 */
export function drawSikong(
  c: CanvasRenderingContext2D,
  base: Atlas,
  f: FighterEntity,
  m: MoveDef | undefined,
  time: number
): void {
  if (!base.image.width) return;

  const t = f.stateFrame;
  let pose = 4;
  let x = 0;
  let lift = 0;
  let tilt = 0;
  let height = 1;
  let afterimage = false;

  if (m && f.state === 'ATTACK') {
    ({ pose, x, lift, tilt, height } = sampleSikongMotion(m.id, t));
    afterimage =
      (m.visualStyle === 'THUNDER_DASH' && t >= 4 && t <= 16) ||
      (m.visualStyle === 'THUNDER_EMPOWERED' && t >= 4 && t <= 13) ||
      (m.visualStyle === 'THUNDER_ASCEND' && t >= 35 && t <= 46);
  } else if (f.state === 'MOVE') {
    const period = 14;
    const phase = (t % period) / period;
    pose = Math.floor(phase * 4);
    lift = 2.8 * (1 - Math.cos(phase * 4 * Math.PI));
    tilt = 3.5 * Math.sin(phase * 2 * Math.PI);
  } else if (f.state === 'KO' || f.state === 'KNOCKDOWN') {
    pose = 14;
  } else if (f.state === 'WAKEUP') {
    pose = t < 5 ? 14 : t < 10 ? 15 : 4;
  } else if (f.state === 'HITSTUN' || f.state === 'AIRBORNE') {
    pose = 13;
    x = -6 * Math.exp(-t / 5);
    tilt = -12 * Math.exp(-t / 6);
  } else {
    height = 1 + 0.016 * Math.sin(time * 0.095);
  }

  // 取消派生的瞬切平滑过渡（与 Codex actors.ts 一致，不影响内核精确坐标与判定框）
  const prev = origins.get(f);
  if (prev && prev.face === f.facing && time >= prev.frame && time - prev.frame < 4 && f.state === 'ATTACK') {
    const weight = 1 - Math.pow(0.44, time - prev.frame);
    x = prev.x + (x - prev.x) * weight;
    lift = prev.y + (lift - prev.y) * weight;
  }
  origins.set(f, { frame: time, x, y: lift, face: f.facing });

  const [sx, sy, w, h] = SIKONG_FRAMES[pose];
  const { image, ratio } = base;
  const scale = 0.62;
  const pad = Math.min(3, sx, sy, image.width / ratio - sx - w, image.height / ratio - sy - h);
  const dw = (w + pad * 2) * scale;
  const dh = (h + pad * 2) * scale;

  c.save();

  // 雷霆觉醒态（大招落地后 8 秒）：周身缠绕狂暴青蓝闪电弧光！
  if (f.berserkFrames > 0) {
    c.save();
    const glow = c.createRadialGradient(0, -56, 8, 0, -56, 62);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.4)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, -56, 62, 0, Math.PI * 2);
    c.fill();
    drawJaggedBolt(c, -28, -12, 26, -96, time, 2.3);
    drawJaggedBolt(c, 28, -18, -24, -92, time + 9, 2.0);
    c.restore();
  }

  if (f.slot === 1) {
    c.strokeStyle = '#38bdf899';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, -2, 26, 8, 0, 0, Math.PI * 2);
    c.stroke();
  }

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = ratio === 1 ? 'high' : 'low';

  const paint = (dx: number) => {
    c.save();
    c.translate(x + dx, -lift);
    c.scale(2 - height, height);
    c.translate(0, -dh * 0.5);
    c.rotate((tilt * Math.PI) / 180);
    c.drawImage(
      image,
      (sx - pad) * ratio,
      (sy - pad) * ratio,
      (w + pad * 2) * ratio,
      (h + pad * 2) * ratio,
      -dw / 2,
      -dh / 2 + pad * scale,
      dw,
      dh
    );
    c.restore();
  };

  if (afterimage) {
    c.save();
    c.globalAlpha *= 0.16;
    paint(-38);
    c.globalAlpha *= 1.85;
    paint(-18);
    c.restore();
  }

  c.shadowColor = f.berserkFrames > 0 ? 'rgba(56, 189, 248, 0.9)' : 'rgba(6, 12, 30, 0.75)';
  c.shadowOffsetY = 2;
  c.shadowBlur = ratio === 1 ? 7 : 0;
  paint(0);
  c.restore();
}

/**
 * 牢大全套雷霆招式特效：天雷掌、罚肘电爆、天雷强化链式闪电、奔雷疾残影、雷霆万钧 5 雷鼓天雷轰顶！
 */
export function drawSikongMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'THUNDER_PALM' || style === 'THUNDER_ELBOW') {
    if (frame >= 4 && frame <= 14) {
      ctx.save();
      drawJaggedBolt(ctx, 18, -58, 84, -54, frame, 3.2);
      if (style === 'THUNDER_ELBOW') {
        drawJaggedBolt(ctx, 22, -40, 82, -72, frame + 5, 2.8);
      }
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_EMPOWERED') {
    if (frame >= 4 && frame <= 16) {
      ctx.save();
      drawJaggedBolt(ctx, 22, -62, 162, -62, frame, 4.8);
      drawJaggedBolt(ctx, 26, -76, 148, -92, frame + 7, 3.2);
      drawJaggedBolt(ctx, 26, -46, 148, -28, frame + 13, 3.2);

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.88)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(92, -60, 24 + (frame - 4) * 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_DASH') {
    if (frame >= 3 && frame <= 16) {
      ctx.save();
      const grad = ctx.createLinearGradient(-68, -56, 92, -56);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.6, 'rgba(56, 189, 248, 0.55)');
      grad.addColorStop(1, 'rgba(224, 242, 254, 0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-68, -90);
      ctx.lineTo(92, -54);
      ctx.lineTo(-68, -18);
      ctx.closePath();
      ctx.fill();

      drawJaggedBolt(ctx, -60, -56, 86, -54, frame, 4.2);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(12, -56, 36, 48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_ORB_CAST') {
    if (frame >= 4 && frame <= 12) {
      ctx.save();
      drawJaggedBolt(ctx, 18, -60, 68, -60, frame, 3.4);
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_ASCEND') {
    ctx.save();
    if (frame >= 4 && frame <= 44) {
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI + (i / 4) * Math.PI + Math.sin(frame * 0.14) * 0.12;
        const dx = Math.cos(ang) * 82;
        const dy = -124 + Math.sin(ang) * 48;
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(dx, dy, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.arc(dx, dy, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (frame >= 10 && frame <= 52) {
      const strikes = frame >= 36 ? [-90, 0, 75, 145] : [-40, 55, 130];
      strikes.forEach((sx, i) => {
        if ((frame + i * 2) % 4 < 3) {
          drawJaggedBolt(
            ctx,
            sx,
            -270,
            sx + (i % 2 === 0 ? 8 : -8),
            4,
            frame + i * 11,
            frame >= 36 ? 6.5 : 4.2
          );
        }
      });
    }

    if (frame >= 36 && frame <= 56) {
      const r = 45 + (frame - 36) * 7.5;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.92)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(45, 0, Math.min(180, r), Math.min(54, r * 0.3), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  return false;
}

/**
 * 渲染 2 技能「狂雷击」球状闪电飞行道具
 */
export function drawThunderOrbProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number,
  worldFrame: number
): void {
  const r = Math.max(18, fromFp(p.width) * 0.44);
  const cy = groundY - fromFp(p.y) - r - 12;

  ctx.save();
  const glow = ctx.createRadialGradient(sx, cy, 4, sx, cy, r * 1.65);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.4, 'rgba(56, 189, 248, 0.92)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, cy, r * 1.65, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 4; i++) {
    const a = worldFrame * 0.4 + i * (Math.PI / 2);
    drawJaggedBolt(
      ctx,
      sx,
      cy,
      sx + Math.cos(a) * r * 1.45,
      cy + Math.sin(a) * r * 1.45,
      worldFrame + i * 7,
      2.2
    );
  }
  ctx.restore();
}
