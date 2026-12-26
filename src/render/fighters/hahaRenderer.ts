import { fromFp } from '../../core/constants';
import type { ProjectileEntity } from '../../core/types';

export function drawHahaMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'SPIN_ATTACK') {
    // 4A 高速转圈旋风
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const yy = -16 - i * 16;
      const a = frame * 0.55 + i * 1.4;
      ctx.beginPath();
      ctx.ellipse(8, yy, 42 - i * 4, 11, 0, a, a + Math.PI * 1.35);
      ctx.stroke();
    }
    return true;
  }

  if (style === 'DIZZY_ARMOR') {
    // 5A 晕了：头顶 3 颗转圈小金星 + 霸体光晕
    for (let i = 0; i < 3; i++) {
      const a = frame * 0.25 + (Math.PI * 2 * i) / 3;
      const sx = 12 + Math.cos(a) * 22;
      const sy = -99 + Math.sin(a) * 7;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for(let k=0;k<10;k++){
          const r=k%2?3:7;
          ctx.lineTo(sx+Math.cos(a+k*Math.PI/5)*r,sy+Math.sin(a+k*Math.PI/5)*r);
        }
        ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    
    return true;
  }

  if (style === 'SPIT_DROOL') {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.78)';
    ctx.beginPath();
    ctx.arc(32, -36, 9, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }

  if (style === 'POUNCE_GRAB') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(26, -26, 28, -0.85, 0.85);
    ctx.stroke();
    return true;
  }

  if (style === 'DROOL_CANNON') {
    // 3技能：0~19 帧口前蓄力越变越大的巨型口水球 → 20~50 帧横贯全屏超粗高压水柱炮！
    if (frame < 20) {
      const r = 8 + frame * 1.7;
      const grad = ctx.createRadialGradient(36, -34, 3, 36, -34, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#38bdf8');
      grad.addColorStop(1, 'rgba(2, 132, 199, 0.1)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(36, -34, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (frame <= 50) {
      const alpha = frame > 42 ? Math.max(0, 1 - (frame - 42) / 8) : 0.94;
      const beamH = 68 + Math.sin(frame * 0.9) * 10;
      ctx.save();
      ctx.globalAlpha = alpha;
      const beamGrad = ctx.createLinearGradient(0, -34 - beamH / 2, 0, -34 + beamH / 2);
      beamGrad.addColorStop(0, 'rgba(2, 132, 199, 0.75)');
      beamGrad.addColorStop(0.35, '#bae6fd');
      beamGrad.addColorStop(0.5, '#ffffff');
      beamGrad.addColorStop(0.65, '#38bdf8');
      beamGrad.addColorStop(1, 'rgba(2, 132, 199, 0.75)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.roundRect(30, -34 - beamH / 2, 330, beamH, 24);
      ctx.fill();

      // 炮口水花爆发环
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(36, -34, 16, beamH * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return true;
  }

  return false;
}

/**
 * 1技能·吐水（口水弹）飞行道具渲染
 */
export function drawDroolProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number,
  sy: number,
  worldFrame: number
): void {
  const r = fromFp(p.width) / 2.2;
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(sx, groundY, r * 0.85, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(sx, sy);
  ctx.scale(p.facing, 1);

  // 水滴拉长水弹主体
  const grad = ctx.createRadialGradient(4, -3, 3, 0, 0, r * 1.2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#7dd3fc');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(r * 1.15, 0);
  ctx.quadraticCurveTo(0, -r * 0.9, -r * 1.35, 0);
  ctx.quadraticCurveTo(0, r * 0.9, r * 1.15, 0);
  ctx.closePath();
  ctx.fill();

  // 飞溅小水珠
  ctx.fillStyle = '#e0f2fe';
  const dropOffset = (worldFrame % 8) * 1.5;
  ctx.beginPath();
  ctx.arc(-r - dropOffset, -8, 3.5, 0, Math.PI * 2);
  ctx.arc(-r * 0.8 - dropOffset, 9, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
