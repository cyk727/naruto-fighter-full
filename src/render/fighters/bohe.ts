import { fx } from '../arenaArt';

/**
 * 严格遵循 Codex 4x4 透明精灵图规范：
 * 资源路径：public/assets/BOHE_CAT.png（1024x1024 真透明 RGBA PNG）
 * 16 格逐行（行优先左→右）紧凑非透明边界框 [sx, sy, w, h]：
 * - Row 1 (0..3):  4 帧疾风奔跑与低身冲刺循环
 * - Row 2 (4..7):  傲娇抱臂待机(4) / 蓄力低伏(5) / 喵爪突刺(6) / 猫尾上挑(7)
 * - Row 3 (8..11): 飞弹头槌冲锋(8) / 小风团回旋冲刺(9) / 龙卷风疾旋A(10) / 龙卷风疾旋B(11)
 * - Row 4 (12..15): 滞空飞扑重砸(12) / 受击(> <)(13) / 倒地晕眩(14) / 得意胜利(:3)(15)
 */
export const BOHE_FRAMES: ReadonlyArray<readonly [number, number, number, number]> = [
  [32, 43, 170, 178],
  [283, 37, 181, 177],
  [544, 49, 165, 171],
  [783, 49, 207, 168],
  [30, 302, 163, 174],
  [288, 315, 167, 167],
  [537, 302, 182, 177],
  [807, 286, 175, 181],
  [7, 567, 223, 168],
  [283, 557, 185, 173],
  [540, 555, 190, 175],
  [800, 555, 191, 177],
  [24, 809, 195, 174],
  [300, 810, 145, 180],
  [540, 851, 176, 159],
  [797, 811, 173, 178],
];

export function drawBoheMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'MINT_CLAW') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const cy = -36 + i * 10;
      ctx.strokeStyle = i === 0 ? 'rgba(94, 234, 212, 0.92)' : 'rgba(244, 114, 182, 0.8)';
      ctx.lineWidth = i === 0 ? 5.5 : 3.5;
      ctx.beginPath();
      ctx.arc(26, cy, 28, -0.82, 0.88);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = i === 0 ? 2 : 1.3;
      ctx.beginPath();
      ctx.arc(28, cy, 28, -0.68, 0.72);
      ctx.stroke();
    }
    fx(ctx, 17, 52, -36, 26, 26, 0.82, frame * 0.2);
    ctx.restore();
    return true;
  }

  if (style === 'MINT_DASH_RUSH') {
    if (frame >= 4 && frame <= 20) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= Math.min(1, (frame - 4) / 2, (20 - frame) / 4);
      // 曲线流线青粉高速突破风锥
      const grad = ctx.createLinearGradient(-52, -40, 92, -40);
      grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
      grad.addColorStop(0.55, 'rgba(94, 234, 212, 0.42)');
      grad.addColorStop(1, 'rgba(244, 114, 182, 0.92)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-52, -76);
      ctx.quadraticCurveTo(32, -68, 92, -38);
      ctx.quadraticCurveTo(32, -8, -52, -2);
      ctx.closePath();
      ctx.fill();

      // 螺旋流线与前端手绘星芒
      ctx.strokeStyle = 'rgba(204, 251, 241, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const yy = -58 + i * 19;
        ctx.beginPath();
        ctx.moveTo(-64 - 10 * Math.sin(frame * 0.34 + i * 1.5), yy);
        ctx.quadraticCurveTo(0, yy + Math.sin(frame * 0.4 + i) * 5, 58, -38 + (i - 1) * 8);
        ctx.stroke();
      }
      fx(ctx, 17, 78, -38, 36, 36, 0.88, frame * 0.24);
      ctx.restore();
    }
    return true;
  }

  if (style === 'CAT_SPIN_CHARGE' || style === 'MINT_TORNADO') {
    const big = style === 'MINT_TORNADO';
    const age = frame - (big ? 4 : 2);
    const left = (big ? 64 : 36) - frame;
    if (age <= 0 || left <= 0) return true;
    const strength = Math.min(1, age / (big ? 7 : 4), left / (big ? 9 : 6));
    const surge = big ? Math.max(0, 1-Math.abs(frame-45)/9) : Math.max(0, 1-Math.abs(frame-23)/6);
    const radius = (big ? 109 : 64) * strength * (1+.22*surge);
    const h = (big ? 208 : 100) * (.58+.42*strength);
    ctx.save();
    ctx.globalAlpha *= strength;
    if (big) {
      const g = ctx.createLinearGradient(0,-h,0,3);
      g.addColorStop(0,'#52ffe38a'); g.addColorStop(.48,'#65fff52a'); g.addColorStop(1,'#ffa4cf18');
      ctx.fillStyle=g;
      ctx.beginPath();ctx.moveTo(-radius,-h);
      ctx.quadraticCurveTo(-radius*.41,-h*.46,-radius*.29,2);
      ctx.lineTo(radius*.29,2);ctx.quadraticCurveTo(radius*.47,-h*.48,radius,-h);ctx.fill();
    }
    // A lifting spiral with tapered edges. Leave the face readable in front.
    const count=big?8:4;
    for(let j=0;j<count;j++){
      const v=((j+age*.082)%count)/count;
      const r=radius*(big ? .32+.72*v*v:.7+.28*Math.sin(Math.PI*v));
      const phase=age*(big?.29:.235)+j*2.4;
      ctx.save();
      ctx.translate(Math.sin(phase)*v*7,-v*h);
      ctx.rotate(.12*Math.sin(phase*.45));
      ctx.scale(1,.24);
      ctx.globalAlpha*=Math.sin(v*Math.PI)**.45;
      ctx.fillStyle=['#adfffa','#f893cb','#4dfad5','#ffffff'][j%4];
      ctx.beginPath();
      for(let k=0;k<=36;k++){
        const q=k<=18?k/18:(36-k)/18;
        const a=phase+q*4.1;
        const d=r-(k>18?(big?19:14)*Math.sin(Math.PI*q)*strength:0);
        ctx.lineTo(Math.cos(a)*d,Math.sin(a)*d);
      }
      ctx.closePath();ctx.fill();ctx.restore();
    }
    for(let j=0;j<(big?12:6);j++){
      const v=(age*.023+j*.381)%1, a=j*2.4+age*.21;
      ctx.save();
      ctx.translate(Math.cos(a)*radius*(.58+.68*v),-h*v+Math.sin(a)*9);
      ctx.rotate(a);ctx.scale(strength,strength);
      ctx.fillStyle=j%3?'#8effd9':'#ffb3db';
      ctx.beginPath();ctx.moveTo(-8,0);ctx.quadraticCurveTo(1,-7,8,0);
      ctx.quadraticCurveTo(-1,6,-8,0);ctx.fill();ctx.restore();
    }
    ctx.strokeStyle='#b0ffef';ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,1,radius*.84,radius*.19,0,0,Math.PI*2);ctx.stroke();
    ctx.restore();
    return true;
  }
  return false;
}
