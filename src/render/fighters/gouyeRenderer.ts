import { fromFp } from '../../core/constants';
import type { HazardZoneEntity } from '../../core/types';

export function drawGouyeMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'SKY_GRAB') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(-14, -42);
    ctx.moveTo(22, 4);
    ctx.lineTo(22, -48);
    ctx.stroke();
    return true;
  }

  if (style === 'GROUND_SLAM') {
    // 还原设计图 5A 落地：放射状冲击波射线！
    if (frame >= 6 && frame <= 20) {
      const alpha = Math.max(0, 1 - (frame - 6) / 14);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.5;
      for (let i = -4; i <= 4; i++) {
        const angle = -Math.PI / 2 + i * 0.24;
        const len = 58 + (i % 2 === 0 ? 18 : 0);
        ctx.beginPath();
        ctx.moveTo(24 + i * 6, 0);
        ctx.lineTo(24 + Math.cos(angle) * len, Math.sin(angle) * len);
        ctx.stroke();
      }
      ctx.restore();
    }
    return true;
  }

  if (style === 'ROLL_BALL') {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -28, 34 + (frame % 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
    return true;
  }

  if (style === 'RIFT_BLAST') {
    // 3技能：两道巨型扭曲能量环轰击（还原手绘图中的两个大圆环 ○○）
    if (frame >= 10 && frame <= 44) {
      const alpha = frame > 36 ? Math.max(0, 1 - (frame - 36) / 8) : 0.92;
      ctx.save();
      ctx.globalAlpha = alpha;
      const r1 = 24 + Math.min(54, (frame - 10) * 3.4);
      const r2 = frame > 20 ? 22 + Math.min(68, (frame - 20) * 4.2) : 0;

      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(90, -48, r1 * 0.62, r1, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (r2 > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.ellipse(145, -52, r2 * 0.62, r2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    return true;
  }

  return false;
}

/**
 * 渲染狗爷 3 技能结束后留在地面的「持续扣血小裂痕」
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
  const glow = 0.65 + Math.sin(worldFrame * 0.25) * 0.25;

  ctx.save();
  ctx.globalAlpha = alpha;

  // 危险范围暗紫红光晕
  const grad = ctx.createRadialGradient(sx, sy, 6, sx, sy, halfW);
  grad.addColorStop(0, `rgba(168, 85, 247, ${0.55 * glow})`);
  grad.addColorStop(0.6, `rgba(239, 68, 68, ${0.32 * glow})`);
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(sx, sy, halfW, zH * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  // 锯齿状地面裂痕
  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(sx - halfW * 0.8, sy + 2);
  ctx.lineTo(sx - halfW * 0.35, sy - 7);
  ctx.lineTo(sx, sy + 4);
  ctx.lineTo(sx + halfW * 0.4, sy - 6);
  ctx.lineTo(sx + halfW * 0.8, sy + 2);
  ctx.stroke();

  // 裂痕内部发光能量丝
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#fda4af';
  ctx.textAlign = 'center';
  
  ctx.restore();
}
