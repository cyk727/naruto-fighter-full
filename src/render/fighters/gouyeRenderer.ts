import { fx } from '../arenaArt';
import { fromFp } from '../../core/constants';
import type { HazardZoneEntity } from '../../core/types';

export function drawGouyeMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'SKY_GRAB') {
    const p = Math.min(1, frame / 14);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= Math.max(0.25, 1 - p * 0.65);
    fx(ctx, 14, 4, -8, 92, 34, 0.72, frame * 0.22);
    for (const ox of [-18, 22]) {
      const grad = ctx.createLinearGradient(ox, 8, ox, -64);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, 'rgba(125, 211, 252, 0.78)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ox - 5, 6);
      ctx.quadraticCurveTo(ox + Math.sin(frame * 0.4) * 6, -28, ox, -66);
      ctx.quadraticCurveTo(ox + 5, -28, ox + 4, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  if (style === 'GROUND_SLAM') {
    // 5A 重砸落地：手绘赤金爆裂 + 地面碎震环 + 锥形放射气刃
    if (frame >= 6 && frame <= 22) {
      const u = (frame - 6) / 16;
      const alpha = Math.max(0, 1 - u);
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.globalCompositeOperation = 'lighter';
      fx(ctx, 1, 26, -12, 110 + u * 55, 76 + u * 35, alpha * 0.92, 0);
      fx(ctx, 14, 26, 2, 128 + u * 64, 38 + u * 18, alpha * 0.85, 0);
      for (let i = -3; i <= 3; i++) {
        const angle = -Math.PI / 2 + i * 0.28;
        const len = (54 + (i % 2 === 0 ? 22 : 0)) * (0.65 + u * 0.5);
        const cx = 26 + i * 5;
        ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#c084fc';
        ctx.beginPath();
        ctx.moveTo(cx - 2.5, 0);
        ctx.lineTo(cx + Math.cos(angle) * len, Math.sin(angle) * len);
        ctx.lineTo(cx + 2.5, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    return true;
  }

  if (style === 'ROLL_BALL') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = 36 + Math.sin(frame * 0.6) * 3;
    const aura = ctx.createRadialGradient(0, -30, 8, 0, -30, r * 1.3);
    aura.addColorStop(0, 'rgba(186, 230, 253, 0.28)');
    aura.addColorStop(0.7, 'rgba(56, 189, 248, 0.36)');
    aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -30, r * 1.3, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 2; k++) {
      const a = frame * 0.42 + k * Math.PI;
      ctx.strokeStyle = k === 0 ? 'rgba(224, 242, 254, 0.92)' : 'rgba(56, 189, 248, 0.8)';
      ctx.lineWidth = k === 0 ? 4 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -30, r - k * 5, a, a + Math.PI * 1.15);
      ctx.stroke();
    }
    fx(ctx, 17, Math.cos(frame * 0.5) * r, -30 + Math.sin(frame * 0.5) * r, 24, 24, 0.78, frame * 0.2);
    ctx.restore();
    return true;
  }

  if (style === 'RIFT_BLAST') {
    // 3技能：两道立体次元裂隙旋涡环轰击（深渊紫核 + 冰蓝外弧 + 手绘爆裂星辉）
    if (frame >= 10 && frame <= 46) {
      const alpha = frame > 36 ? Math.max(0, 1 - (frame - 36) / 10) : 0.96;
      const drawPortal = (cx: number, cy: number, r: number, primary: string, secondary: string, phase: number) => {
        if (r <= 0) return;
        ctx.save();
        ctx.translate(cx, cy);
        // 内部深渊旋涡渐变
        const voidGrad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
        voidGrad.addColorStop(0, 'rgba(15, 7, 36, 0.85)');
        voidGrad.addColorStop(0.55, primary + '55');
        voidGrad.addColorStop(0.86, secondary + 'aa');
        voidGrad.addColorStop(1, secondary + '00');
        ctx.fillStyle = voidGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.65, r, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'lighter';
        // 双层旋转高能裂隙光环
        ctx.strokeStyle = primary;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.62, r, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.56, r * 0.92, 0, phase, phase + Math.PI * 1.4);
        ctx.stroke();

        fx(ctx, 1, 0, 0, r * 1.8, r * 1.8, 0.55, phase * 0.5);
        fx(ctx, 17, 0, -r * 0.85, 34, 34, 0.85, phase);
        ctx.restore();
      };

      ctx.save();
      ctx.globalAlpha *= alpha;
      const r1 = 24 + Math.min(58, (frame - 10) * 3.6);
      const r2 = frame > 20 ? 22 + Math.min(72, (frame - 20) * 4.4) : 0;
      drawPortal(90, -48, r1, '#a855f7', '#e879f9', frame * 0.24);
      if (r2 > 0) {
        drawPortal(148, -54, r2, '#38bdf8', '#c084fc', -frame * 0.28);
        fx(ctx, 14, 120, -2, 185, 56, alpha * 0.78, 0);
      }
      ctx.restore();
    }
    return true;
  }

  return false;
}

/**
 * 渲染狗爷 3 技能结束后留在地面的「持续扣血次元裂痕」
 */
export function drawGroundCrackHazard(
  ctx: CanvasRenderingContext2D,
  hz: HazardZoneEntity,
  camX: number,
  groundBaseY: number,
  worldFrame: number
): void {
  const sx = fromFp(hz.x) - camX;
  const sy = groundBaseY + fromFp(hz.z);
  const halfW = fromFp(hz.width) / 2;
  const zH = fromFp(hz.zHalfWidth);
  const alpha = Math.min(1, hz.remainingFrames / 30);
  const glow = 0.72 + Math.sin(worldFrame * 0.22) * 0.24;

  ctx.save();
  ctx.globalAlpha = alpha;

  // 危险范围暗紫赤红裂地辉光
  const grad = ctx.createRadialGradient(sx, sy, 6, sx, sy, halfW);
  grad.addColorStop(0, `rgba(217, 70, 239, ${(0.52 * glow).toFixed(2)})`);
  grad.addColorStop(0.55, `rgba(168, 85, 247, ${(0.28 * glow).toFixed(2)})`);
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(sx, sy, halfW, zH * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  // 主裂隙与侧分支暗渊沟壑
  const traceCrack = () => {
    ctx.beginPath();
    ctx.moveTo(sx - halfW * 0.82, sy + 2);
    ctx.lineTo(sx - halfW * 0.42, sy - 7);
    ctx.lineTo(sx - halfW * 0.08, sy + 5);
    ctx.lineTo(sx + halfW * 0.36, sy - 6);
    ctx.lineTo(sx + halfW * 0.82, sy + 2);
    // 分支裂纹
    ctx.moveTo(sx - halfW * 0.42, sy - 7);
    ctx.lineTo(sx - halfW * 0.56, sy - 15);
    ctx.moveTo(sx - halfW * 0.08, sy + 5);
    ctx.lineTo(sx + halfW * 0.08, sy + 15);
    ctx.moveTo(sx + halfW * 0.36, sy - 6);
    ctx.lineTo(sx + halfW * 0.55, sy - 14);
  };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  traceCrack();
  ctx.strokeStyle = '#150826';
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  traceCrack();
  ctx.strokeStyle = '#e879f9';
  ctx.lineWidth = 3;
  ctx.stroke();
  traceCrack();
  ctx.strokeStyle = '#fff1f2';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 裂痕冒出的细碎次元星辉
  for (let i = 0; i < 4; i++) {
    const u = ((worldFrame * 0.035 + i * 0.27) % 1);
    const ex = sx + Math.sin(i * 2.1 + worldFrame * 0.04) * halfW * 0.62;
    const ey = sy - u * 28;
    fx(ctx, 17, ex, ey, 14 * (1 - u), 14 * (1 - u), (1 - u) * 0.82, worldFrame * 0.1 + i);
  }
  ctx.restore();
  ctx.restore();
}
