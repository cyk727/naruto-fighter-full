import { fx } from '../arenaArt';
import { fromFp } from '../../core/constants';
import type { ProjectileEntity } from '../../core/types';

export function drawHahaMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'SPIN_ATTACK') {
    // 4A 高速转圈旋风：多层高光旋风丝带 + 手绘旋风环
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    fx(ctx, 14, 8, -28, 102, 54, 0.82, frame * 0.18);
    for (let i = 0; i < 3; i++) {
      const yy = -14 - i * 16;
      const a = frame * 0.55 + i * 1.4;
      ctx.strokeStyle = i === 1 ? '#ffffff' : 'rgba(125, 211, 252, 0.88)';
      ctx.lineWidth = i === 1 ? 3.5 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(8, yy, 44 - i * 4, 11, 0, a, a + Math.PI * 1.35);
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  if (style === 'DIZZY_ARMOR') {
    // 5A 晕了：头顶 3 颗转圈小金星 + 手绘微辉
    for (let i = 0; i < 3; i++) {
      const a = frame * 0.25 + (Math.PI * 2 * i) / 3;
      const sx = 12 + Math.cos(a) * 22;
      const sy = -99 + Math.sin(a) * 7;
      if (!fx(ctx, 17, sx, sy, 22, 22, 0.92, a)) {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 ? 3 : 7;
          ctx.lineTo(sx + Math.cos(a + (k * Math.PI) / 5) * r, sy + Math.sin(a + (k * Math.PI) / 5) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    return true;
  }

  if (style === 'SPIT_DROOL') {
    ctx.save();
    if (!fx(ctx, 7, 42, -36, 42, 34, 0.9, 0, 1)) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.8)';
      ctx.beginPath();
      ctx.arc(32, -36, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  if (style === 'POUNCE_GRAB') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (!fx(ctx, 8, 34, -30, 74, 74, 0.88, 0.2)) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(26, -26, 28, -0.85, 0.85);
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  if (style === 'DROOL_CANNON') {
    // 3技能：0~19 帧高压聚能水球 → 20~50 帧多层螺旋激流高压水炮！
    if (frame < 20) {
      const charge = frame / 19;
      const r = 10 + frame * 1.8;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fx(ctx, 4, 38, -34, r * 2.4, r * 2.4, 0.88, frame * 0.22);
      const grad = ctx.createRadialGradient(38, -34, 2, 38, -34, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, 'rgba(125, 211, 252, 0.85)');
      grad.addColorStop(1, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(38, -34, r, 0, Math.PI * 2);
      ctx.fill();
      // 聚能水滴向口部汇聚
      for (let i = 0; i < 6; i++) {
        const ang = frame * 0.25 + (i * Math.PI) / 3;
        const dist = (1 - charge * 0.7) * 52;
        fx(ctx, 17, 38 + Math.cos(ang) * dist, -34 + Math.sin(ang) * dist, 16, 16, 0.75, ang);
      }
      ctx.restore();
    } else if (frame <= 50) {
      const alpha = frame > 42 ? Math.max(0, 1 - (frame - 42) / 8) : 0.96;
      const beamH = 72 + Math.sin(frame * 0.85) * 9;
      const beamLen = 335;
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.globalCompositeOperation = 'lighter';

      // 外层深蓝水雾外晕
      const outerGrad = ctx.createLinearGradient(0, -34 - beamH * 0.72, 0, -34 + beamH * 0.72);
      outerGrad.addColorStop(0, 'rgba(2, 132, 199, 0)');
      outerGrad.addColorStop(0.28, 'rgba(56, 189, 248, 0.58)');
      outerGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.96)');
      outerGrad.addColorStop(0.72, 'rgba(56, 189, 248, 0.58)');
      outerGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.roundRect(28, -34 - beamH * 0.72, beamLen, beamH * 1.44, 34);
      ctx.fill();

      // 中心高亮激流主芯
      const coreH = beamH * 0.42;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.roundRect(30, -34 - coreH / 2, beamLen - 8, coreH, coreH / 2);
      ctx.fill();

      // 沿炮身高速螺旋的激流水带
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.88)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let x = 34; x <= 34 + beamLen; x += 14) {
        const yOff = Math.sin(x * 0.045 - frame * 0.72) * (beamH * 0.36);
        if (x === 34) ctx.moveTo(x, -34 + yOff);
        else ctx.lineTo(x, -34 + yOff);
      }
      ctx.stroke();

      // 炮口手绘激波环与水花飞溅
      fx(ctx, 14, 42, -34, 48, beamH * 1.35, 0.92, Math.PI / 2);
      fx(ctx, 7, 130 + ((frame * 26) % 180), -34 + Math.sin(frame) * 18, 92, 68, 0.72, 0, 1);
      fx(ctx, 7, 220 + ((frame * 19) % 130), -34 - Math.cos(frame) * 16, 84, 62, 0.65, 0, 1);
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

  ctx.fillStyle = '#e0f2fe';
  const dropOffset = (worldFrame % 8) * 1.5;
  ctx.beginPath();
  ctx.arc(-r - dropOffset, -8, 3.5, 0, Math.PI * 2);
  ctx.arc(-r * 0.8 - dropOffset, 9, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
