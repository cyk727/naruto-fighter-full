import { skillTransition } from '../skillTransition';
import { drawingFrame } from '../../content/attackTempo';
import { thunderLinks, poseAt } from '../links';
import { paintGait } from '../gait';
import { stridePhase, joinStride, weightShift } from '../stride';
import { fromFp } from '../../core/constants';
import type { FighterEntity, MoveDef, ProjectileEntity } from '../../core/types';
import { isMobileDevice, type Atlas } from '../actors';

type Rect = readonly [number, number, number, number];

/**
 * 严格遵循 Codex 4x4 透明精灵图规范：
 * 资源路径：public/assets/SIKONG_THUNDER.png（1024x1024 真透明 RGBA PNG）
 * - Row 1 (0..3):  4 帧雷霆奔跑与疾闪循环
 * - Row 2 (4..7):  雷霆战神待机(4) / 奔雷直拳(5) / 雷霆罚肘(6) / 天雷上勾(7)
 * - Row 3 (8..11): 天雷强化掌(8) / 奔雷疾突进(9) / 狂雷击蓄力(10) / 狂雷击轰出(11)
 * - Row 4 (12..15): 雷霆万钧升空(12) / 受击(13) / 倒地晕眩(14) / 雷神落地砸地(15)
 */
export const SIKONG_FRAMES: readonly Rect[] = [
  [23, 34, 190, 211],
  [286, 35, 183, 208],
  [536, 31, 186, 214],
  [789, 54, 211, 187],
  [46, 279, 164, 225],
  [278, 293, 215, 210],
  [542, 294, 182, 208],
  [814, 269, 169, 235],
  [29, 547, 190, 213],
  [273, 574, 220, 178],
  [553, 545, 181, 215],
  [798, 543, 201, 217],
  [44, 783, 173, 231],
  [306, 798, 166, 215],
  [525, 942, 225, 74],
  [792, 848, 200, 160],
];

// 与 Codex mintKunMotion.ts 完全同源的关键帧曲线系统：[frame, pose, forward, lift, tilt, height]
type Key = [frame: number, pose: number, forward: number, lift: number, tilt: number, height: number];
type Tracks = Partial<Record<MoveDef['id'], Key[]>>;

const thunderSteps: Partial<Record<MoveDef['id'],number[]>> = {
  SKILL1:[0,0, 2,4, 4,2, 5,-1, 11,3, 14,-1, 17,4, 20,15, 23,0, 25,-1],
  SKILL2:[0,0, 2,8, 5,9, 7,1, 8,-1, 13,3, 16,1, 19,8, 22,0, 25,-1],
  A1:[1,0, 3,1, 4,-1, 9,1, 12,0, 15,-1],
  A2:[1,2, 4,3, 6,-1, 10,3, 13,2, 17,0, 19,-1],
  A3:[1,4, 4,5, 6,-1, 11,6, 15,4, 18,15, 21,-1],
  A4:[1,9, 4,7, 6,13, 8,-1, 13,14, 17,4, 21,15, 25,-1],
  A_EMPOWERED:[1,8, 4,1, 5,-1, 11,1, 15,0, 19,-1],
  ULTIMATE:[1,8, 4,9, 7,10, 10,11, 12,-1, 16,12, 21,11, 24,-1,
    28,12, 32,7, 35,13, 38,-1, 44,14, 49,4, 53,15, 58,0, 61,-1],
};
const rest: Key = [0, 4, 0, 0, 0, 1];
const sikongTracks: Tracks = {
  A1: [
    rest,
    [2, 10, -3, 0, -4, 0.95],
    [3, 10, 3, 1, 1, 0.99],
    [4, 5, 11, 2, 8, 1.03],
    [7, 5, 12, 1, 6, 0.99],
    [10, 11, 7, 0, 3, 0.97],
    [13, 4, 2, 0, 0, 0.98],
    [16, 4, 0, 0, 0, 1],
  ],
  A2: [
    rest,
    [2, 10, -4, 0, -5, 0.94],
    [4, 10, -2, 1, -2, 0.95],
    [6, 6, 15, 3, 11, 1.04],
    [9, 6, 14, 2, 9, 0.98],
    [12, 3, 8, 0, 4, 0.96],
    [16, 10, 2, 0, -1, 0.98],
    [19, 4, 0, 0, 0, 1],
  ],
  A3: [
    rest,
    [2, 15, -4, 0, -6, 0.9],
    [4, 10, -2, 2, -4, 0.94],
    [6, 7, 9, 10, -9, 1.06],
    [9, 7, 11, 16, -7, 1.04],
    [13, 12, 7, 10, -2, 1.01],
    [17, 15, 3, 2, 4, 0.94],
    [20, 10, 1, 0, 0, 0.97],
    [23, 4, 0, 0, 0, 1],
  ],
  A4: [
    rest,
    [2, 10, -4, 2, -6, 0.93],
    [5, 12, -2, 14, -8, 1.05],
    [7, 12, 5, 10, 4, 1.02],
    [8, 15, 14, 0, 12, 0.89],
    [13, 15, 11, 0, 7, 0.92],
    [18, 10, 5, 0, -2, 0.96],
    [23, 4, 1, 0, 0, 0.99],
    [27, 4, 0, 0, 0, 1],
  ],
  A_EMPOWERED: [
    rest,
    [1, 10, -4, 0, -6, 0.93],
    [3, 10, -7, 1, -9, 0.9],
    [5, 8, 17, 4, 10, 1.05],
    [9, 8, 16, 2, 7, 1.0],
    [13, 11, 10, 0, 4, 0.96],
    [17, 10, 3, 0, -1, 0.98],
    [21, 4, 0, 0, 0, 1],
  ],
  SKILL1: [
    rest,
    [2, 3, -6, 0, -8, 0.89],
    [4, 3, 4, 2, 4, 0.96],
    [5, 9, 10, 3, 6, 1.01],
    [10, 9, 12, 3, 6, 0.99],
    [14, 9, 14, 1, 7, 0.96],
    [18, 3, 7, 0, 3, 0.95],
    [22, 10, 2, 0, -1, 0.98],
    [25, 4, 0, 0, 0, 1],
  ],
  SKILL2: [
    rest,
    [2, 10, -5, 0, -6, 0.94],
    [5, 10, -8, 2, -10, 0.92],
    [7, 10, 3, 2, 0, 1],
    [8, 11, 8, 3, 6, 1.02],
    [14, 11, 9, 0, 4, 0.97],
    [19, 5, 4, 0, 1, 0.98],
    [25, 4, 0, 0, 0, 1],
  ],
  ULTIMATE: [
    rest,
    [3, 15, -4, 0, -7, 0.88],
    [6, 10, -2, 12, -6, 1.02],
    [10, 12, 0, 23, -4, 1.04],
    [17, 12, 3, 38, 4, 1.04],
    [26, 12, -3, 42, -4, 1.05],
    [34, 12, 5, 32, 7, 1.03],
    [38, 15, 12, 2, 8, 0.95],
    [39, 15, 15, 0, 11, 0.86],
    [48, 15, 11, 0, 6, 0.93],
    [56, 8, 4, 2, -2, 1.01],
    [63, 4, 0, 0, 0, 1],
  ],
};

export function sampleSikongMotion(move: MoveDef['id'], t: number) {
  const keys = sikongTracks[move] ?? [rest];
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1][0] <= t) i++;
  const a = keys[i];
  const b = keys[i + 1] ?? a;
  const u = (t - a[0]) / Math.max(1, b[0] - a[0]);
  const q = u * u * (3 - 2 * u);
  const mix = (n: number) => a[n] + (b[n] - a[n]) * q;
  return {
    pose: a[1],
    x: mix(2),
    lift: mix(3),
    tilt: mix(4),
    height: mix(5),
  };
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  width = 2.4,
  amp = 9,
  fork = true
): void {
  const steps = 6;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  const pts: Array<[number, number]> = [[x1, y1]];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const taper = Math.sin(t * Math.PI);
    const jitter = (Math.sin(seed * 1.1 + i * 3.1) * 0.65 + Math.cos(seed * .75 - i * 4.3) * 0.35) * amp * taper;
    pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
  }
  pts.push([x2, y2]);

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 柔和外层电光晕
  trace();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
  ctx.lineWidth = width * 2.4;
  ctx.stroke();

  // 中层清透青蓝雷丝
  trace();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.82)';
  ctx.lineWidth = Math.max(1.1, width);
  ctx.stroke();

  // 中心纤细炽白电弧芯
  trace();
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.94)';
  ctx.lineWidth = Math.max(0.7, width * 0.42);
  ctx.stroke();

  // 细腻分叉微电丝（消除生硬折线感）
  if (fork && len > 28) {
    const mid = pts[Math.floor(steps * 0.45)];
    const side = Math.floor(seed / 4) % 2 === 0 ? 1 : -1;
    const fx = mid[0] + dx * 0.24 + nx * side * amp * 1.15;
    const fy = mid[1] + dy * 0.24 + ny * side * amp * 1.15;
    ctx.beginPath();
    ctx.moveTo(mid[0], mid[1]);
    ctx.lineTo((mid[0] + fx) * 0.5 + nx * side * 3, (mid[1] + fy) * 0.5 + ny * side * 3);
    ctx.lineTo(fx, fy);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = Math.max(0.8, width * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPalmPlasma(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  alpha = 0.85
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= alpha;
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  g.addColorStop(0.32, 'rgba(125, 211, 252, 0.72)');
  g.addColorStop(0.7, 'rgba(56, 189, 248, 0.22)');
  g.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const origins = new WeakMap<
  FighterEntity,
  {
    frame: number;
    prevX: number;
    prevY: number;
    prevTilt: number;
    prevHeight: number;
    x: number;
    y: number;
    tilt: number;
    height: number;
    face: number;
  }
>();

/**
 * 牢大丝滑渲染入口（每逻辑帧阻尼 + 120Hz 亚帧单调线性插值 + 挤压拉伸 + 雷霆觉醒电弧）
 */
export function drawSikong(
  c: CanvasRenderingContext2D,
  base: Atlas,
  f: FighterEntity,
  m: MoveDef | undefined,
  time: number,
  interp = 1,
  links?: Atlas
): void {
  if (!base.image.width) return;

  const t = f.stateFrame;
  const release = m?.projectiles?.[0]?.frame;
  const tFrac = drawingFrame(m,t===release ? t : Math.max(0, t - 1 + interp));
  const tPose = Math.floor(tFrac + 0.5);
  const timeFrac = time > 0 ? Math.max(0, time - 1 + interp) : time;
  let pose = 4;
  let x = 0;
  let lift = 0;
  let tilt = 0;
  let height = 1;

  if (m && f.state === 'ATTACK') {
    ({ pose, x, lift, tilt, height } = sampleSikongMotion(m.id, tFrac));
  } else if (f.state === 'MOVE') {
    const phase=stridePhase(f,interp);
    pose=Math.floor(phase*4);
    lift=[2,4,0,15][pose]+1.3*(1-Math.cos(phase*4*Math.PI));
    x=weightShift(phase,0,0,0,-4);
    tilt=1.4-Math.cos(phase*4*Math.PI);
    height=1-.009*Math.cos(phase*4*Math.PI);
  } else if (f.state === 'KO' || f.state === 'KNOCKDOWN') {
    pose = 14;
  } else if (f.state === 'WAKEUP') {
    pose = tPose < 5 ? 14 : tPose < 10 ? 15 : 4;
    height = tPose < 5 ? 0.92 : 1.04;
  } else if (f.state === 'HITSTUN' || f.state === 'AIRBORNE') {
    pose = 13;
    x = -6 * Math.exp(-tFrac / 5);
    tilt = -12 * Math.exp(-tFrac / 6);
    height = 1 + 0.05 * Math.exp(-tFrac / 4);
  } else {
    height = 1 + 0.016 * Math.sin(timeFrac * 0.095);
  }

  // 严格每逻辑帧推进一次阻尼器，并在 120Hz 亚帧间做单调线性插值（彻底消除 60Hz 来回回弹与重影）
  const prev = origins.get(f);
  if(f.state==='MOVE'||m)origins.delete(f);
  else if (!prev || prev.frame !== time) {
    let px = x;
    let py = lift;
    let pt = tilt;
    let ph = height;
    let cx = x;
    let cy = lift;
    let ct = tilt;
    let ch = height;
    if (prev && prev.face === f.facing && time > prev.frame && time - prev.frame < 5 && f.state !== 'KO' && f.state !== 'KNOCKDOWN') {
      const dt = time - prev.frame;
      const weight = 1 - Math.pow(0.42, dt);
      px = prev.x;
      py = prev.y;
      pt = prev.tilt;
      ph = prev.height;
      cx = px + (x - px) * weight;
      cy = py + (lift - py) * weight;
      ct = pt + (tilt - pt) * weight;
      ch = ph + (height - ph) * weight;
    }
    origins.set(f, { frame: time, prevX: px, prevY: py, prevTilt: pt, prevHeight: ph, x: cx, y: cy, tilt: ct, height: ch, face: f.facing });
    x = px + (cx - px) * interp;
    lift = py + (cy - py) * interp;
    tilt = pt + (ct - pt) * interp;
    height = ph + (ch - ph) * interp;
  } else {
    x = prev.prevX + (prev.x - prev.prevX) * interp;
    lift = prev.prevY + (prev.y - prev.prevY) * interp;
    tilt = prev.prevTilt + (prev.tilt - prev.prevTilt) * interp;
    height = prev.prevHeight + (prev.height - prev.prevHeight) * interp;
  }

  const step = links?.image.width && m ? poseAt(thunderSteps[m.id], tFrac) : undefined;
  const body=skillTransition(f,m,time,tFrac,{id:pose,link:step,x,lift,tilt,height});
  const span=body.link!==undefined?thunderLinks[body.link][3]*.51:SIKONG_FRAMES[body.id][3]*.62;
  const joined = joinStride(f,time,interp,{...body,span},m?.hitboxes[0]?.startFrame);
  const link = joined.link;
  ({id:pose,x,lift,tilt,height}=joined);
  const { image, ratio } = link !== undefined ? links! : base;
  const scale = link !== undefined ? 0.51 : 0.62;

  c.save();

  // 雷霆之力态（大招落地后 8.5 秒）：环绕胸肩与战甲雷纹的清透青蓝闪电微弧（不挡腰胯）
  if (f.berserkFrames > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (isMobileDevice) {
      c.fillStyle = 'rgba(56, 189, 248, 0.2)';
      c.beginPath();
      c.arc(0, -86, 56, 0, Math.PI * 2);
      c.fill();
    } else {
      const glow = c.createRadialGradient(0, -86, 6, 0, -86, 66);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      glow.addColorStop(0.65, 'rgba(56, 189, 248, 0.1)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, -86, 66, 0, Math.PI * 2);
      c.fill();
    }
    // 围绕左右尖肩与抬手间跃动的细腻静电弧
    if (time % (isMobileDevice ? 3 : 2) === 0) {
      drawJaggedBolt(c, -26, -104, 24, -100, time, 1.4, 6, false);
    }
    if (!isMobileDevice && (time + 3) % 3 !== 0) {
      drawJaggedBolt(c, 22, -102, 42, -84, time + 7, 1.3, 5, false);
    }
    c.restore();
  }

  if (f.slot === 1) {
    c.strokeStyle = '#38bdf899';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, -2, 26, 8, 0, 0, Math.PI * 2);
    c.stroke();
  }

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';

  const paintPose = (pId: number, px: number, plift: number, ptilt: number, pheight: number) => {
    const [sx, sy, w, h] = link !== undefined ? thunderLinks[link] : SIKONG_FRAMES[pId];
    const pad = Math.min(3, sx, sy, image.width / ratio - sx - w, image.height / ratio - sy - h);
    const dw = (w + pad * 2) * scale;
    const dh = (h + pad * 2) * scale;
    c.save();
    c.translate(px, -plift);
    c.scale(1 / Math.sqrt(pheight), pheight);
    c.translate(0, -dh * 0.5);
    c.rotate((ptilt * Math.PI) / 180);
    c.drawImage(
      image,
      (sx - pad) * ratio,
      (sy - pad) * ratio,
      (w + pad * 2) * ratio,
      (h + pad * 2) * ratio,
      -dw / 2,
      -dh / 2 + pad * scale,
      dw,
      dh
    );
    c.restore();
  };

  if (!isMobileDevice && f.state!=='MOVE' && !m) {
    c.shadowColor = f.berserkFrames > 0 ? 'rgba(56, 189, 248, 0.9)' : 'rgba(6, 12, 30, 0.75)';
    c.shadowOffsetY = 2;
    c.shadowBlur = 7;
  }
  if(!paintGait(c,joined)) paintPose(pose, x, lift, tilt, height);
  c.restore();
}

/**
 * 牢大全套雷霆招式特效：全部对齐掌心/肩臂高度（y≈-88..-96），采用融合电光晕+分叉细弧+冲击环，和谐通透！
 */
export function drawSikongMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'THUNDER_PALM' || style === 'THUNDER_ELBOW') {
    if (frame >= 4 && frame <= 14) {
      const fade = Math.max(0, Math.min(1, (15 - frame) / 5));
      ctx.save();
      ctx.globalAlpha *= fade;
      // 掌心/肘尖起手雷光球（对齐肩臂高度 y = -90）
      drawPalmPlasma(ctx, 42, -90, style === 'THUNDER_ELBOW' ? 20 : 18, 0.9);
      // 弧形雷光挥击残痕
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
      ctx.lineWidth = style === 'THUNDER_ELBOW' ? 4 : 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(30, -88, 46, -0.78, 0.52);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(30, -88, 46, -0.62, 0.4);
      ctx.stroke();
      ctx.restore();

      // 从拳/肘前沿迸出的细腻分叉电丝
      drawJaggedBolt(ctx, 44, -90, 92, -88, frame, 2.0, 7);
      if (style === 'THUNDER_ELBOW') {
        drawJaggedBolt(ctx, 36, -82, 88, -104, frame + 5, 1.7, 6);
      }
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_EMPOWERED') {
    if (frame >= 4 && frame <= 16) {
      const fade = Math.max(0, Math.min(1, (17 - frame) / 5));
      ctx.save();
      ctx.globalAlpha *= fade;
      // 掌心高能天雷核（对齐伸掌高度 y = -92）
      drawPalmPlasma(ctx, 44, -92, 26, 0.95);
      drawJaggedBolt(ctx, 44, -92, 168, -92, frame, 3.0, 10);
      drawJaggedBolt(ctx, 48, -98, 152, -118, frame + 7, 1.9, 8);
      drawJaggedBolt(ctx, 48, -84, 150, -64, frame + 13, 1.9, 8);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(106, -92, 20 + (frame - 4) * 3.4, 15 + (frame - 4) * 2.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_DASH') {
    if (frame >= 3 && frame <= 16) {
      const fade = Math.max(0, Math.min(1, (17 - frame) / 5));
      ctx.save();
      ctx.globalAlpha *= fade;
      ctx.globalCompositeOperation = 'lighter';
      // 环绕胸肩的流线雷霆气锥（中心对齐胸肩 y = -84）
      const grad = ctx.createLinearGradient(-74, -84, 88, -84);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.58, 'rgba(56, 189, 248, 0.34)');
      grad.addColorStop(1, 'rgba(224, 242, 254, 0.78)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-74, -114);
      ctx.quadraticCurveTo(22, -108, 88, -84);
      ctx.quadraticCurveTo(22, -60, -74, -54);
      ctx.closePath();
      ctx.fill();

      drawPalmPlasma(ctx, 56, -84, 22, 0.85);
      drawJaggedBolt(ctx, -56, -96, 78, -86, frame, 2.2, 7);
      drawJaggedBolt(ctx, -44, -70, 74, -82, frame + 5, 1.8, 6);
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_ORB_CAST') {
    if (frame >= 4 && frame <= 12) {
      const fade = Math.max(0, Math.min(1, (13 - frame) / 4));
      ctx.save();
      ctx.globalAlpha *= fade;
      // 抬手掌心聚雷球（精准落在左手掌心 x=44, y=-92！）
      drawPalmPlasma(ctx, 44, -92, 16 + (frame - 4) * 1.4, 0.92);
      drawJaggedBolt(ctx, 26, -104, 44, -92, frame, 1.5, 4, false);
      drawJaggedBolt(ctx, 58, -78, 44, -92, frame + 4, 1.5, 4, false);
      ctx.restore();
    }
    return true;
  }

  if (style === 'THUNDER_ASCEND') {
    ctx.save();
    if (frame >= 4 && frame <= 44) {
      // 背后半圆悬浮 5 面雷霆天鼓（悬于头肩后上方 y = -168..-122）
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI + (i / 4) * Math.PI + Math.sin(frame * 0.14) * 0.1;
        const dx = Math.cos(ang) * 78;
        const dy = -132 + Math.sin(ang) * 44;
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(dx, dy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawPalmPlasma(ctx, dx, dy, 12, 0.85);
        ctx.restore();
      }
    }

    if (frame >= 10 && frame <= 52) {
      const strikes = frame >= 36 ? [-90, 0, 75, 145] : [-40, 55, 130];
      strikes.forEach((sx, i) => {
        if ((frame + i * 2) % 4 < 3) {
          drawJaggedBolt(
            ctx,
            sx,
            -285,
            sx + (i % 2 === 0 ? 8 : -8),
            4,
            frame + i * 11,
            frame >= 36 ? 4.4 : 2.8,
            13
          );
          drawPalmPlasma(ctx, sx, 0, frame >= 36 ? 32 : 20, 0.72);
        }
      });
    }

    if (frame >= 36 && frame <= 56) {
      const u = (frame - 36) / 20;
      const r = 45 + u * 145;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= 1 - u * 0.85;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.92)';
      ctx.lineWidth = 4.2 * (1 - u * 0.6);
      ctx.beginPath();
      ctx.ellipse(45, 0, Math.min(185, r), Math.min(54, r * 0.29), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return true;
  }

  return false;
}

/**
 * 渲染 2 技能「狂雷击」球状闪电飞行道具（对齐手掌发射高度，柔和电晕+细腻电弧）
 */
export function drawThunderOrbProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number,
  worldFrame: number
): void {
  const r = Math.max(18, fromFp(p.width) * 0.44);
  const cy = groundY - fromFp(p.y) - r - 38;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(sx, cy, 3, sx, cy, r * 1.7);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.36, 'rgba(125, 211, 252, 0.88)');
  glow.addColorStop(0.7, 'rgba(56, 189, 248, 0.34)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, cy, r * 1.7, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 4; i++) {
    const a = worldFrame * 0.36 + i * (Math.PI / 2);
    drawJaggedBolt(
      ctx,
      sx,
      cy,
      sx + Math.cos(a) * r * 1.38,
      cy + Math.sin(a) * r * 1.38,
      worldFrame + i * 7,
      1.5,
      5,
      false
    );
  }
  ctx.restore();
}
