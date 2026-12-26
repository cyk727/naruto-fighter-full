import { fromFp } from '../../core/constants';
import type { FighterEntity, ProjectileEntity } from '../../core/types';

/**
 * 丸子（小时候）专属造型：毛茸茸圆脸小哈士奇 + 额头标志性菱形白毛 + 大眼睛微笑
 */
export function drawWanziPuppyModel(
  ctx: CanvasRenderingContext2D,
  f: FighterEntity,
  worldFrame: number
): void {
  const bounce = f.state === 'MOVE' ? Math.abs(Math.sin(f.stateFrame * 0.55)) * 5 : 0;
  const pawSwing = f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.55) * 7 : 0;
  const tailWag = Math.sin(worldFrame * 0.3) * 0.3;

  const furMain = f.slot === 1 ? '#64708c' : '#76829e';
  const furWhite = '#ffffff';

  // 蓬松卷尾
  ctx.save();
  ctx.translate(-19, -27 - bounce);
  ctx.rotate(-0.4 + tailWag);
  ctx.fillStyle = furMain;
  ctx.beginPath();
  ctx.ellipse(-5, -12, 8.5, 16, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = furWhite;
  ctx.beginPath();
  ctx.arc(-7, -21, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 四只白色小短腿
  ctx.lineCap = 'round';
  ctx.strokeStyle = furWhite;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-11, -15 - bounce);
  ctx.lineTo(-13 - pawSwing, -3);
  ctx.moveTo(-2, -15 - bounce);
  ctx.lineTo(-3 + pawSwing, -3);
  ctx.moveTo(8, -15 - bounce);
  ctx.lineTo(10 - pawSwing, -3);
  ctx.moveTo(15, -15 - bounce);
  ctx.lineTo(16 + pawSwing, -3);
  ctx.stroke();

  // 毛茸茸躯干
  ctx.fillStyle = furMain;
  ctx.beginPath();
  ctx.ellipse(-1, -25 - bounce, 21, 15.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 蓬松白胸毛
  ctx.fillStyle = furWhite;
  ctx.beginPath();
  ctx.ellipse(6, -19 - bounce, 14.5, 9, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // 圆脸大头 + 粉嫩尖耳
  const headX = 13;
  const headY = -43 - bounce;

  ctx.fillStyle = furMain;
  ctx.beginPath();
  ctx.moveTo(headX - 12, headY - 9);
  ctx.lineTo(headX - 16, headY - 26);
  ctx.lineTo(headX - 2, headY - 14);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(headX + 2, headY - 12);
  ctx.lineTo(headX + 9, headY - 27);
  ctx.lineTo(headX + 14, headY - 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fecdd3';
  ctx.beginPath();
  ctx.moveTo(headX + 5, headY - 13);
  ctx.lineTo(headX + 9, headY - 22);
  ctx.lineTo(headX + 12, headY - 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = furMain;
  ctx.beginPath();
  ctx.arc(headX, headY, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 白脸颊 + 丸子标志性额头菱形白毛
  ctx.fillStyle = furWhite;
  ctx.beginPath();
  ctx.ellipse(headX + 4, headY + 5, 14.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(headX + 4, headY - 14);
  ctx.lineTo(headX + 8, headY - 6);
  ctx.lineTo(headX + 4, headY - 1);
  ctx.lineTo(headX, headY - 6);
  ctx.closePath();
  ctx.fill();

  // 亮晶晶大圆眼 + 小黑鼻 + 微笑
  ctx.fillStyle = '#3b2416';
  ctx.beginPath();
  ctx.arc(headX + 8.5, headY - 1.5, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(headX + 9.8, headY - 2.8, 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(headX + 16, headY + 2, 3.1, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(headX + 13, headY + 5, 4.2, 0.15, Math.PI * 0.85);
  ctx.stroke();
}

/**
 * 丸子招式特效：推雪球动作光效 & 3技能「召唤狗爹、歪瓜打成一团」漫画大乱斗烟尘团！
 */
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

      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(gX, gY, 16, 0, Math.PI * 2);
      ctx.arc(wX, wY, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.fillText('狗爹!', gX, gY - 22);
      ctx.fillStyle = '#bae6fd';
      ctx.fillText('歪瓜!', wX, wY - 22);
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
