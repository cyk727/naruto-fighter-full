import { fx } from '../arenaArt';
import { fromFp } from '../../core/constants';
import type { ProjectileEntity } from '../../core/types';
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

export function drawXiaoheiziMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number,
  facing: number,
  start: number,
  end: number
): boolean {
  if (style === 'KUN_DRIBBLE' || style === 'KUN_SPIN') {
    ctx.save();
    const p = Math.max(0, Math.min(1,(frame-start+2)/(end-start+6)));
    const sign = style==='KUN_SPIN' ? -1 : 1;
    ctx.translate(4,-46);
    ctx.scale(1,sign);
    ctx.globalAlpha *= Math.sin(Math.PI*p);
    for(let j=0;j<2;j++){
      ctx.strokeStyle=j?'#fff5ab':'#ff8a26';
      ctx.lineWidth=j?2:6;
      ctx.beginPath();
      ctx.arc(0,0,54-j*5,-2.1+p*2.8,-1.5+p*3.3);
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  if (style === 'IRON_SHOULDER') {
    if (frame >= 5 && frame <= 18) {
      ctx.save();
      const fade = Math.min(1, (frame - 5) / 2, (18 - frame) / 4);
      ctx.globalAlpha *= fade;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // 曲线金橙音爆冲击锥
      const grad = ctx.createLinearGradient(0, -44, 92, -44);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      grad.addColorStop(0.55, 'rgba(249, 115, 22, 0.56)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0.94)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(4, -78);
      ctx.quadraticCurveTo(54, -70, 92, -46);
      ctx.quadraticCurveTo(54, -22, 4, -14);
      ctx.closePath();
      ctx.fill();

      const ringR = 16 + (frame - 5) * 2.4;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(48, -46, ringR * 0.42, ringR, 0, 0, Math.PI * 2);
      ctx.stroke();
      fx(ctx, 1, 66, -46, 62, 62, fade * 0.72, frame * 0.15);
      ctx.restore();

      ctx.font = 'italic 900 15px "Microsoft YaHei", sans-serif';
      ctx.translate(45, -86);
      ctx.scale(facing, 1);
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = '#1e1005';
      ctx.strokeText('铁山靠!', 0, 0);
      ctx.fillStyle = '#fef08a';
      ctx.fillText('铁山靠!', 0, 0);
      ctx.restore();
    }
    return true;
  }

  if (style === 'BASKETBALL_THROW') {
    if (frame >= 7 && frame <= 14) {
      const p = (frame - 7) / 7;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= 1 - p * 0.8;
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.88)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(36, -44, 24 + p * 12, -0.9, 0.7);
      ctx.stroke();
      fx(ctx, 17, 54 + p * 16, -44, 22, 22, (1 - p) * 0.85, frame * 0.25);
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
    const pulse = 1 + Math.sin(frame * 0.31) * 0.12;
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
      const angle = frame * 0.11 + i * ((Math.PI * 2) / 6);
      const radius = 58 + ((frame * 2 + i * 24) % 96);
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
  groundY: number,
  bounceHeight=fromFp(p.y), interp=1, reach=0
): void {
  const r = fromFp(p.width) / 2*(1-.38*reach);
  const cy = groundY - r - bounceHeight;
  const contact=Math.max(0,1-bounceHeight/7);
  const squash = 1+.14*contact;
  const stretch = 1-.12*contact;
  const spin = -(p.remainingFrames+1-interp)*.38*p.facing;

  ctx.save();
  if(p.ballMode){
    const fire=p.ballMode==='fire';
    ctx.save();ctx.globalAlpha*=1-reach;ctx.translate(sx,cy);ctx.scale(p.facing,1);
    ctx.shadowBlur=6;ctx.shadowColor=fire?'#ff4321':'#46eaff';
    for(let i=0;i<3;i++){
      ctx.fillStyle=fire?['#ff4119','#ff9820','#fff791'][i]:['#19aeeb','#63ebff','#cdffff'][i];
      const h=r*(1.18-i*.28), length=(fire?78:43)-10*i;
      ctx.beginPath();ctx.moveTo(0,-h);
      for(let j=1;j<8;j++)ctx.lineTo(-length*((j%2?.82:.38)+.14*Math.sin(spin+j)),h*(j/4-1));
      ctx.lineTo(0,h);ctx.arc(0,0,h,Math.PI/2,-Math.PI/2,true);ctx.fill();
    }
    ctx.restore();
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
