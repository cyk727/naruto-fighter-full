import { fromFp } from '../../core/constants';
import type { FighterEntity, MoveDef, ProjectileEntity } from '../../core/types';

export type Atlas = {
  image: HTMLImageElement | HTMLCanvasElement;
  ratio: number;
};

/**
 * 严格遵循 Codex 4x4 透明精灵图规范：
 * 资源路径：public/assets/XIAOHEIZI_KUN.png（1024x1024 真透明 RGBA PNG）
 * 16 格逐行（行优先左→右）紧凑非透明边界框 [sx, sy, w, h]：
 * - Row 1 (0..3):  4 帧运球跑动循环
 * - Row 2 (4..7):  待机(4) / 胯下运球蓄力(5) / 转身背运拍击(6) / 指尖转球挑飞(7)
 * - Row 3 (8..11): 铁山靠(8) / 滞空暴扣(9) / 投篮蓄力(10) / 投出篮球空手收势(11)
 * - Row 4 (12..15): 唱跳耸肩舞步(12) / 受击护球(13) / 倒地晕眩(14) / 聚光灯巨星指天(15)
 */
export const XIAOHEIZI_FRAMES: ReadonlyArray<readonly [number, number, number, number]> = [
  [38, 38, 170, 200],
  [296, 38, 192, 200],
  [551, 39, 196, 199],
  [808, 42, 174, 190],
  [56, 297, 137, 200],
  [295, 306, 163, 189],
  [543, 305, 208, 187],
  [802, 275, 174, 223],
  [40, 561, 183, 188],
  [304, 532, 177, 201],
  [544, 548, 169, 204],
  [807, 552, 178, 196],
  [30, 802, 196, 204],
  [293, 805, 181, 200],
  [526, 878, 231, 128],
  [815, 799, 171, 208],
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

export function drawXiaoheizi(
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
  const start = Math.max(1, m?.hitboxes[0]?.startFrame ?? m?.projectiles?.[0]?.frame ?? 6);
  const end = Math.max(start + 1, m?.hitboxes.at(-1)?.endFrame ?? start + 6);
  const active = t >= start;
  const recovering = t > end;

  let id = 4;
  let x = 0;
  let lift = 0;
  let afterimage = false;

  if (state === 'KO' || state === 'KNOCKDOWN') {
    id = 14;
  } else if (state === 'WAKEUP') {
    id = t < 5 ? 14 : t < 11 ? 5 : 4;
  } else if (state === 'HITSTUN' || state === 'AIRBORNE') {
    id = 13;
    x = -6 * Math.exp(-t / 5);
  } else if (state === 'MOVE') {
    id = Math.floor(t / 4) % 4;
    lift = 2.5 - 2.5 * Math.cos((t * Math.PI) / 4);
  } else if (m) {
    const a = t / start;
    const b = (t - start) / (end - start + 1);
    const r = (t - end - 1) / Math.max(1, m.totalFrames - end - 1);
    const seq = (wind: number[], hit: number[], exit: number[]) =>
      !active ? sampleSeq(wind, a) : !recovering ? sampleSeq(hit, b) : sampleSeq(exit, r);

    if (style === 'IRON_SHOULDER') {
      id = seq([5, 5], [8, 8], [8, 4]);
      afterimage = active && !recovering;
      x = !active ? -5 * Math.sin(a * Math.PI) : !recovering ? 12 : 12 * (1 - r);
    } else if (style === 'BASKETBALL_THROW') {
      id = seq([5, 10, 10], [11, 11], [11, 4]);
      x = !active ? -4 : !recovering ? 8 : 8 * (1 - r);
    } else if (style === 'CHICKEN_BEAUTIFUL') {
      // 聚光灯舞台：唱跳耸肩 → 指尖转球 → 耸肩律动 → 终极铁山靠 → 巨星指天收尾！
      if (t < 10) {
        id = 12;
      } else if (t < 22) {
        id = Math.floor((t - 10) / 3) % 2 === 0 ? 12 : 7;
        lift = 4 * Math.abs(Math.sin(t * 0.45));
      } else if (t < 36) {
        id = Math.floor((t - 22) / 3) % 2 === 0 ? 6 : 12;
        lift = 5 * Math.abs(Math.sin(t * 0.5));
      } else if (t < 49) {
        id = 8;
        x = 14;
        afterimage = true;
      } else {
        id = 15;
        x = 6 * (1 - (t - 49) / Math.max(1, m.totalFrames - 49));
      }
    } else if (m.id === 'A4') {
      id = seq([5, 9], [9, 6], [6, 4]);
      lift = active && !recovering ? 16 * Math.sin(Math.PI * b) : 0;
      afterimage = active && !recovering;
      x = !active ? -3 : !recovering ? 10 : 10 * (1 - r);
    } else if (m.id === 'A3') {
      id = seq([5, 6], [7, 7], [7, 4]);
      lift = active && !recovering ? 10 * Math.sin(Math.PI * b) : 0;
      x = !active ? -2 : !recovering ? 7 : 7 * (1 - r);
    } else if (m.id === 'A2') {
      id = seq([5, 6], [6, 3], [5, 4]);
      x = !active ? -2 : !recovering ? 8 : 8 * (1 - r);
    } else {
      // A1 或兜底招式
      id = seq([5], [6, 5], [4]);
      x = !active ? -2 : !recovering ? 6 : 6 * (1 - r);
    }
  } else {
    // 站立待机轻微呼吸感（保持与 Codex 地面脚锚定一致）
    id = 4;
    lift=1.3*(1-Math.cos(t*.105));
  }

  const prev = origins.get(f);
  if (prev && prev.face === f.facing && time >= prev.frame && time - prev.frame < 4 && state === 'ATTACK') {
    const w = 1 - Math.pow(0.45, time - prev.frame);
    x = prev.x + (x - prev.x) * w;
    lift = prev.y + (lift - prev.y) * w;
  }
  origins.set(f, { frame: time, x, y: lift, face: f.facing });

  const [sx, sy, w, h] = XIAOHEIZI_FRAMES[id];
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
    c.globalAlpha *= 0.18;
    paint(-32);
    c.globalAlpha *= 1.75;
    paint(-15);
    c.restore();
  }

  // P2 镜像同角色时，加一圈柔和冰蓝脚底光晕帮助区分阵营，不破坏原本精绘色彩
  if (f.slot === 1) {
    c.save();
    c.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(0, -2, 26, 8, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  c.shadowColor = 'rgba(6,12,30,.75)';
  c.shadowOffsetY = 2;
  c.shadowBlur = isMobileDevice ? 0 : 6;
  paint(0);
  c.restore();
}

/**
 * 小黑子招式叠加特效（铁山靠气浪、运球音符、鸡你太美聚光灯舞台）
 */
export function drawXiaoheiziMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number,
  facing: number
): boolean {
  if (style === 'KUN_DRIBBLE' || style === 'KUN_SPIN') {
    ctx.save();
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.82)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(30, -44, 24 + (frame % 5) * 2, -0.9, 1.0);
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (style === 'IRON_SHOULDER') {
    if (frame >= 5 && frame <= 18) {
      ctx.save();
      // 铁山靠金橙色冲击锥与音爆圆环
      const grad = ctx.createLinearGradient(0, -44, 84, -44);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.05)');
      grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.55)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0.92)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(8, -76);
      ctx.lineTo(82, -46);
      ctx.lineTo(8, -14);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      const ringR = 14 + (frame - 5) * 2.2;
      ctx.beginPath();
      ctx.ellipse(46, -46, ringR * 0.45, ringR, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('铁山靠!', 24, -84);
      ctx.restore();
    }
    return true;
  }

  if (style === 'BASKETBALL_THROW') {
    if (frame >= 7 && frame <= 14) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(22, -52);
      ctx.lineTo(64, -46);
      ctx.moveTo(20, -38);
      ctx.lineTo(54, -36);
      ctx.stroke();
      ctx.restore();
    }
    return true;
  }

  if (style === 'CHICKEN_BEAUTIFUL') {
    ctx.save();
    // 1. 聚光灯舞台光束（从天而降的舞台光锥）
    const coneGrad = ctx.createLinearGradient(0, -260, 0, 10);
    coneGrad.addColorStop(0, 'rgba(254, 240, 138, 0.58)');
    coneGrad.addColorStop(0.55, 'rgba(249, 115, 22, 0.22)');
    coneGrad.addColorStop(1, 'rgba(250, 204, 21, 0.04)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(-26, -260);
    ctx.lineTo(26, -260);
    ctx.lineTo(148, 12);
    ctx.lineTo(-148, 12);
    ctx.closePath();
    ctx.fill();

    // 地面舞台聚光圆环
    const pulse = 1 + Math.sin(frame * 0.45) * 0.12;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 128 * pulse, 36 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 2. 漫天飘舞的金色音符与旋转篮球波纹
    ctx.scale(facing,1);
    const notes = ['♪', '♫', '♬', '✦'];
    ctx.font = 'bold 20px "Segoe UI Emoji", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 6; i++) {
      const angle = frame * 0.16 + i * ((Math.PI * 2) / 6);
      const radius = 58 + ((frame * 3 + i * 24) % 96);
      const nx = Math.cos(angle) * radius;
      const ny = -54 + Math.sin(angle) * 34 - ((frame * 1.2 + i * 11) % 36);
      ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#fb923c';
      ctx.fillText(notes[i % notes.length], nx, ny);
    }

    // 3. 阶段节拍字幕：唱 → 跳 → Rap → 篮球！
    const chant =
      frame < 14
        ? '♪ 唱!'
        : frame < 26
          ? '♫ 跳!'
          : frame < 38
            ? '♬ Rap!'
            : frame < 50
              ? '篮球！'
              : '★ 练习两年半 ★';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 3;
    ctx.strokeText(chant, 0, -123);
    ctx.fillText(chant, 0, -123);
    ctx.restore();
    return true;
  }

  return false;
}

/**
 * 渲染 2 技能「只因篮球」高速弹跳旋转篮球飞行道具
 */
export function drawBasketballProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number
): void {
  const r = fromFp(p.width) / 2;
  const bounceHeight = fromFp(p.y);
  const cy = groundY - r - bounceHeight;
  const squash = bounceHeight < 4 ? 1.18 : 1;
  const stretch = bounceHeight < 4 ? 0.84 : 1;
  const spin = -p.remainingFrames * 0.38 * p.facing;

  ctx.save();
  // 橘色高速拖尾残影
  for (let i = 1; i <= 3; i++) {
    ctx.fillStyle = `rgba(249, 115, 22, ${0.26 - i * 0.06})`;
    ctx.beginPath();
    ctx.arc(sx - p.facing * i * 14, cy + i * 2, r * (1 - i * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }

  // 篮球本体（立体渐变 + 黑色经典纹路）
  ctx.translate(sx, cy);
  ctx.scale(squash, stretch);
  ctx.rotate(spin);

  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
  grad.addColorStop(0, '#fdba74');
  grad.addColorStop(0.5, '#ea580c');
  grad.addColorStop(1, '#9a3412');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 中线与两侧弧形接缝
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-r * 0.72, 0, r * 0.72, -Math.PI * 0.38, Math.PI * 0.38);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(r * 0.72, 0, r * 0.72, Math.PI * 0.62, Math.PI * 1.38);
  ctx.stroke();

  ctx.restore();
}
