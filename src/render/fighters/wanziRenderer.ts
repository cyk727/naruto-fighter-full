import { fx } from '../arenaArt';
import { drawActor } from '../actors';
import { fromFp } from '../../core/constants';
import type { ProjectileEntity } from '../../core/types';

export function drawWanziMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'PUSH_SNOWBALL') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    fx(ctx, 16, 36, -28, 28, 28, 0.85, frame * 0.2);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(28, -24, 24, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (style === 'BROTHERS_BRAWL') {
    const cx = 100;
    const cy = -44;

    if (frame < 14) {
      // 0~13 帧：狗爹与歪瓜两道残影从天而降扑向中心点！
      const t = frame / 13;
      const gX = cx - 90 * (1 - t);
      const gY = cy - 120 * (1 - t);
      const wX = cx + 90 * (1 - t);
      const wY = cy - 110 * (1 - t);

      ctx.save();
      ctx.translate(gX, gY + 19);
      ctx.scale(0.6, 0.6);
      drawActor(ctx, 'GOUDIE_PUPPY', frame);
      ctx.restore();
      ctx.save();
      ctx.translate(wX, wY + 19);
      ctx.scale(-0.6, 0.6);
      drawActor(ctx, 'WAIGUA_PUPPY', frame);
      ctx.restore();

      ctx.save();
      ctx.font = '900 12px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#071326';
      ctx.strokeText('狗爹!', gX, gY - 30);
      ctx.fillStyle = '#fde68a';
      ctx.fillText('狗爹!', gX, gY - 30);
      ctx.strokeText('歪瓜!', wX, wY - 30);
      ctx.fillStyle = '#bae6fd';
      ctx.fillText('歪瓜!', wX, wY - 30);
      ctx.restore();
      return true;
    }

    if (frame <= 54) {
      // 14~54 帧：手绘动漫乱斗大烟尘团 + 闪爆星芒 + 漫画冲击字！
      const wobble = Math.sin(frame * 0.9) * 5;
      const scale = frame > 46 ? Math.max(0.15, (55 - frame) / 9) : 1 + Math.sin(frame * 0.65) * 0.08;
      const alpha = frame > 46 ? Math.max(0, (55 - frame) / 9) : 1;

      ctx.save();
      ctx.translate(cx + wobble * 0.5, cy);
      ctx.scale(scale, scale);
      ctx.globalAlpha *= alpha;

      // 地面扬尘气浪环
      fx(ctx, 14, 0, 40, 178, 52, 0.72, 0);

      // 多层手绘蓬松动漫烟尘球（effects.webp #3）
      let usedArt = false;
      for (let i = 0; i < 4; i++) {
        const ang = frame * 0.14 + (i * Math.PI) / 2;
        const ox = Math.cos(ang) * 26;
        const oy = Math.sin(ang) * 18;
        if (fx(ctx, 3, ox, oy, 118, 110, 0.88, ang * 0.4)) usedArt = true;
      }
      if (!usedArt) {
        const cloudG = ctx.createRadialGradient(-12, -16, 12, 0, 0, 74);
        cloudG.addColorStop(0, '#ffffff');
        cloudG.addColorStop(0.7, '#e2e8f0');
        cloudG.addColorStop(1, '#94a3b8');
        ctx.fillStyle = cloudG;
        ctx.beginPath();
        ctx.arc(0, 0, 68, 0, Math.PI * 2);
        ctx.fill();
      }

      // 乱斗闪爆火光与碰撞星芒（effects.webp #0 / #1 / #17）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.42 + i * 2.09;
        const px = Math.cos(a) * 52;
        const py = Math.sin(a) * 40;
        fx(ctx, i === 0 ? 1 : 0, px, py, 56, 56, 0.85, a);
        fx(ctx, 17, -px * 0.9, -py * 0.9, 34, 34, 0.9, -a);
      }
      // 高速漫画旋涡风弧
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.78)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.35 + i * 2.1;
        ctx.beginPath();
        ctx.arc(0, 0, 32 + i * 16, a, a + 1.35);
        ctx.stroke();
      }
      ctx.restore();

      // 立体漫画拟声字轮播
      const words = ['砰!!', '啪!!', '汪!!', '打成一团!'];
      const word = words[Math.floor(frame / 5) % words.length];
      ctx.font = 'italic 900 24px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#090f20';
      ctx.strokeText(word, 0, 8);
      const wg = ctx.createLinearGradient(0, -14, 0, 14);
      wg.addColorStop(0, '#fffbeb');
      wg.addColorStop(0.5, '#fde047');
      wg.addColorStop(1, '#f97316');
      ctx.fillStyle = wg;
      ctx.fillText(word, 0, 8);

      ctx.restore();
    }
    return true;
  }

  return false;
}

/**
 * 1技能·推雪球：越滚越大、带旋转雪纹的巨型雪球
 */
export function drawSnowballProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number,
  worldFrame: number
): void {
  const baseR = fromFp(p.width) / 2;
  // 随着滚动时间越滚越大（最多膨胀到 1.28 倍）
  const elapsed = Math.max(0, 56 - p.remainingFrames);
  const grow = Math.min(1.28, 0.88 + elapsed * 0.01);
  const r = baseR * grow;
  const cy = groundY - r + 4;

  ctx.save();
  // 雪球地面影子
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(sx, groundY + 2, r * 0.9, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  // 雪球主体渐变
  ctx.translate(sx, cy);
  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.15, 0, 0, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.65, '#e0f2fe');
  grad.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating ice facets and spray along the ground.
  ctx.save();
  ctx.scale(p.facing,1);
  for(let j=0;j<20;j++){
    const t=((worldFrame*2+j*7)%37)/37;
    ctx.fillStyle='rgba(221,250,255,'+(1-t)+')';
    ctx.beginPath();
    ctx.arc(-r*(.45+1.4*t),r*(.86-.48*Math.sin(Math.PI*t)*(1+j%3)),1+j%4,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
  ctx.rotate(p.facing*worldFrame*.14);
  for(let n=0;n<12;n++){
    ctx.rotate(Math.PI/6);
    ctx.fillStyle=n%2?'#ffffffa0':'#4ca4ee60';
    ctx.beginPath();
    ctx.moveTo(r*.28,0);ctx.lineTo(r*.87,-r*.16);ctx.lineTo(r*.96,r*.06);
    ctx.lineTo(r*.65,r*.2);ctx.fill();
  }

  // 随滚动旋转的螺旋雪纹
  ctx.rotate(p.facing * worldFrame * 0.22);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 1.15);
  ctx.moveTo(-r * 0.32, 0);
  ctx.arc(0, 0, r * 0.32, Math.PI, Math.PI * 1.9);
  ctx.stroke();

  ctx.restore();
}
