import { drawActor } from '../actors';
import { fromFp } from '../../core/constants';
import type { ProjectileEntity } from '../../core/types';

export function drawWanziMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'PUSH_SNOWBALL') {
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(28, -24, 22, -0.9, 0.9);
    ctx.stroke();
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
      ctx.scale(.6, .6);
      drawActor(ctx, 'GOUDIE_PUPPY', frame);
      ctx.restore();
      ctx.save();
      ctx.translate(wX, wY + 19);
      ctx.scale(-.6, .6);
      drawActor(ctx, 'WAIGUA_PUPPY', frame);
      ctx.restore();
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.fillText('狗爹!', gX, gY - 30);
      ctx.fillStyle = '#bae6fd';
      ctx.fillText('歪瓜!', wX, wY - 30);
      return true;
    }

    if (frame <= 54) {
      // 14~54 帧：经典动漫乱斗大烟尘团（打成一团！）
      const wobble = Math.sin(frame * 0.9) * 6;
      const cloudR = frame > 46 ? 68 - (frame - 46) * 5 : 64 + Math.sin(frame * 0.7) * 8;

      ctx.save();
      ctx.translate(cx + wobble * 0.5, cy);

      // 蓬松多层烟尘球
      ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      const lobes = 8;
      ctx.beginPath();
      for (let i = 0; i < lobes; i++) {
        const angle = (Math.PI * 2 * i) / lobes + frame * 0.14;
        const r = cloudR * (0.78 + ((i + frame) % 3) * 0.12);
        const lx = Math.cos(angle) * (cloudR * 0.42);
        const ly = Math.sin(angle) * (cloudR * 0.36);
        ctx.moveTo(lx + r * 0.55, ly);
        ctx.arc(lx, ly, r * 0.55, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      // 乱飞的漫画速度旋涡线
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.35 + i * 2.1;
        ctx.beginPath();
        ctx.arc(0, 0, 26 + i * 14, a, a + 1.4);
        ctx.stroke();
      }

      // 从烟尘团里乱蹦出来的哈士奇耳朵、爪子与撞击金星
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.45 + i * 2.05;
        const px = Math.cos(a) * (cloudR * 0.78);
        const py = Math.sin(a) * (cloudR * 0.65);
        ctx.fillStyle = i === 0 ? '#facc15' : i === 1 ? '#f97316' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 漫画拟声字轮播
      const words = ['砰!!', '啪!!', '汪!!', '打成一团!'];
      const word = words[Math.floor(frame / 5) % words.length];
      ctx.font = '900 22px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText(word, 0, 6);
      ctx.fillStyle = frame % 6 < 3 ? '#facc15' : '#fb923c';
      ctx.fillText(word, 0, 6);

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
