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
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(28, -36 + i * 10, 24, -0.75, 0.85);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(32, -36, 28, -0.6, 0.7);
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (style === 'MINT_DASH_RUSH') {
    if (frame >= 4 && frame <= 20) {
      ctx.save();
      ctx.globalAlpha *= Math.min(1,(frame-4)/2,(20-frame)/4);
      // 青粉高速冲锋突破风锥
      const grad = ctx.createLinearGradient(-45, -40, 88, -40);
      grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
      grad.addColorStop(0.55, 'rgba(94, 234, 212, 0.33)');
      grad.addColorStop(1, 'rgba(244, 114, 182, 0.88)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-42, -74);
      ctx.lineTo(88, -38);
      ctx.lineTo(-42, -4);
      ctx.closePath();
      ctx.fill();

      // 冲锋高速流线
      ctx.strokeStyle = 'rgba(204, 251, 241, 0.9)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const yy = -62 + i * 16;
        ctx.beginPath();
        ctx.moveTo(-65 - 12*Math.sin(frame*.34+i*1.5), yy);
        ctx.lineTo(44, yy);
        ctx.stroke();
      }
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
