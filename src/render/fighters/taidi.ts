import { drawingFrame } from '../../content/attackTempo';
import { skillTransition } from '../skillTransition';
import { skillLinks, poseAt } from '../links';
import { fromFp } from '../../core/constants';
import type { FighterEntity, MoveDef, ProjectileEntity } from '../../core/types';
import { isMobileDevice, type Atlas } from '../actors';
import { paintGait } from '../gait';
import { stridePhase, joinStride, weightShift } from '../stride';

type Rect = readonly [number, number, number, number];

/**
 * 泰迪 4x4 透明精灵图（public/assets/TAIDI_PANDA.png，1024x1024 真透明 RGBA PNG）
 * - Row 1 (0..3):  4 帧圆滚滚熊猫奔跑循环
 * - Row 2 (4..7):  待机(4) / 平推掌(5) / 上挑掌(6) / 熊猫猛撞(7)
 * - Row 3 (8..11): 跃空下砸(8) / 冲天上勾(9) / 掷竹子(10) / 炸气霸体(11)
 * - Row 4 (12..15): 竹林斩击(12) / 受击(13) / 倒地晕眩(14) / 扛竹收招(15)
 */
export const TAIDI_FRAMES: readonly Rect[] = [
  [38, 29, 185, 209],
  [292, 23, 188, 208],
  [555, 30, 159, 205],
  [801, 33, 187, 205],
  [53, 284, 160, 209],
  [300, 283, 181, 210],
  [553, 281, 188, 212],
  [800, 293, 182, 200],
  [28, 545, 192, 190],
  [303, 532, 167, 219],
  [538, 544, 218, 205],
  [797, 538, 200, 211],
  [35, 794, 200, 199],
  [291, 797, 186, 207],
  [527, 886, 228, 117],
  [781, 806, 220, 197],
];

type Key = [frame: number, pose: number, forward: number, lift: number, tilt: number, height: number];
type Tracks = Partial<Record<MoveDef['id'], Key[]>>;

const rest: Key = [0, 4, 0, 0, 0, 1];
const extraFrames: readonly Rect[] = [
  [62,53,196,236],[357,39,234,250],[661,59,231,231],[975,91,244,199],
  [66,337,211,253],[351,389,238,215],[619,357,280,246],[964,368,269,235],
  [16,681,257,229],[325,683,344,224],[676,662,227,246],[984,652,242,258],
  [15,988,276,232],[330,1024,320,203],[669,955,203,256],[962,1016,238,209],
];
// Weapon lengths differ. Keep the body over its feet when switching drawings.
const pivotX = [0, 1, 0, 0, 0, 0, -10, 10, -7, 25, 0, 8, -12, 18, -4, 0];
const fallback = [4,5,7,8,8,9,10,5,15,12,15,12,15,12,12,12];
// In-betweens 32..39 (palms, shoulder, jump) and 40..47 (blade).
const flowFrames: readonly Rect[] = [
  [51,43,206,254], [352,36,244,261], [658,67,225,230], [981,39,237,259],
  [29,375,247,237], [355,364,254,248], [667,321,246,260], [980,365,249,246],
  [41,664,240,256], [339,659,243,261], [674,658,214,262], [949,650,274,268],
  [27,1002,271,226], [339,977,274,252], [644,957,256,259], [962,1002,245,226],
];
const flowPivot = [0,5,0,3,4,1,0,8,6,3,0,-8,9,10,-6,0];
const flowFallback = [16,5,21,17,18,16,20,8,26,26,27,24,29,25,30,31];
const settle = (frame: number): Key => [frame,4,0,0,0,1];
const taidiTracks: Tracks = {
  // Each held link starts in the preceding recovery pose.
  A1: [rest, [1,32,-1,0,-1,1], [2,33,1,0,0,1], [4,5,7,1,3,1.01],
    [7,5,7,0,2,1], [9,33,4,0,1,1], [12,32,0,0,0,1], settle(18)],
  A2: [[0,32,0,0,0,1], [2,34,-3,0,-3,.99], [4,35,1,0,-2,1],
    [6,6,7,2,-3,1.02], [10,6,6,1,-2,1], [12,35,3,0,-1,1],
    [14,32,0,0,0,1], [18,16,0,0,0,1], settle(21)],
  A3: [[0,32,0,0,0,1], [3,18,-3,0,-2,.99], [5,36,1,0,1,1],
    [7,7,8,1,4,1], [11,7,7,0,3,.99], [13,36,4,0,2,1],
    [16,34,1,0,1,1], [20,32,0,0,0,1], settle(24)],
  A4: [[0,34,1,0,1,1], [2,37,0,0,-1,.99], [4,38,1,1,-3,1],
    [6,20,3,2,-3,1], [9,8,7,2,4,1], [12,8,6,0,5,.99],
    [14,39,4,0,3,1], [17,19,2,0,1,.98], [20,34,1,0,0,1],
    [23,32,0,0,0,1], settle(27)],
  A5: [[0,19,2,0,1,.98], [2,21,-1,0,0,1], [4,34,-3,0,-3,1],
    [6,17,-1,0,-2,1], [8,35,4,1,-3,1], [9,9,7,3,-5,1.02],
    [14,9,7,2,-4,1], [17,6,5,1,-2,1], [20,35,3,0,0,1],
    [23,34,1,0,1,.99], [27,32,0,0,0,1], settle(31)],
  SKILL1: [[0,32,0,0,0,1], [2,10,-2,0,-2,1], [4,22,-5,0,-4,.99],
    [6,22,-1,0,-1,1], [8,23,7,1,4,1], [12,23,6,0,2,1], [15,33,4,0,1,.99],
    [18,16,1,0,0,1], [21,32,0,0,0,1], settle(24)],
  SKILL2: [[0,32,0,0,0,1], [2,34,-1,0,-1,.99], [4,21,0,0,0,.97],
    [6,11,0,2,0,1.03], [10,11,0,3,0,1.04], [14,37,0,1,0,1.01],
    [17,16,0,0,0,.99], [21,32,0,0,0,1], settle(24)],
  ULTIMATE: [rest, [3,15,-2,0,-2,1], [7,24,-4,0,-3,.99],
    [10,26,-3,0,-2,1], [12,40,2,0,1,1], [14,25,9,0,3,1],
    [18,40,6,0,1,1], [21,41,1,0,-1,1], [24,45,2,1,-2,1],
    [27,27,6,3,-4,1.02], [31,42,3,1,-2,1], [34,28,-1,1,1,1],
    [37,24,0,0,2,.99], [40,29,8,0,2,.99], [44,44,5,0,1,1],
    [47,41,1,0,-1,1], [50,43,-3,0,-4,1], [52,45,2,1,0,1],
    [54,12,8,1,4,1], [58,41,4,0,1,1], [61,42,0,0,-1,.99],
    [64,43,-3,0,-5,.99], [66,46,-1,2,-6,1], [68,30,2,3,-3,1],
    [71,31,9,0,3,.98], [75,47,7,0,1,1], [78,44,5,0,0,1],
    [81,26,2,0,0,1], [85,15,1,0,0,1], settle(88)],
};

export function sampleTaidiMotion(move: MoveDef['id'], t: number) {
  const keys = taidiTracks[move] ?? [rest];
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1][0] <= t) i++;
  const a = keys[i];
  const b = keys[i + 1] ?? a;
  // Monotone Hermite interpolation carries velocity through intermediate
  // drawings, braking only at reversals. Never blend two silhouettes.
  const span = b[0] - a[0] || 1;
  const u = Math.min(1, Math.max(0, (t - a[0]) / span));
  const q = u * u * (3 - 2 * u);
  const tangent = (j: number, n: number) => {
    const l = keys[j-1], c = keys[j], r = keys[j+1];
    if (!l || !r) return 0;
    const left = (c[n] - l[n]) / (c[0] - l[0]);
    const right = (r[n] - c[n]) / (r[0] - c[0]);
    return left * right > 0 ? 2 * left * right / (left + right) : 0;
  };
  const mix = (n: number) => a[n] + (b[n] - a[n]) * q +
    span * u * (1-u) * ((1-u) * tangent(i,n) - u * tangent(i+1,n));
  return {
    pose: a[1],
    x: mix(2),
    lift: mix(3),
    tilt: mix(4),
    height: mix(5),
  };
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
 * 泰迪 120Hz 丝滑渲染入口（无叠影残影 + 每逻辑帧阻尼 + 亚帧单调线性插值）
 */
export function drawTaidi(
  c: CanvasRenderingContext2D,
  base: Atlas,
  f: FighterEntity,
  m: MoveDef | undefined,
  time: number,
  interp = 1,
  plus?: Atlas,
  flow?: Atlas,
  skill?: Atlas
): void {
  if (!base.image.width) return;

  const t = f.stateFrame;
  const release = m?.projectiles?.[0]?.frame;
  const tFrac = drawingFrame(m,t===release ? t : Math.max(0,t-1+interp));
  const tPose = Math.floor(tFrac + 0.5);
  const timeFrac = time > 0 ? Math.max(0, time - 1 + interp) : time;

  let pose = 4;
  let x = 0;
  let lift = 0;
  let tilt = 0;
  let height = 1;


  if (m && f.state === 'ATTACK') {
    ({ pose, x, lift, tilt, height } = sampleTaidiMotion(m.id, tFrac));
  } else if (f.state === 'MOVE') {
    const phase = stridePhase(f, interp);
    pose = Math.floor(phase * 4);
    x = weightShift(phase,0,-3,-6,-2);
    tilt = 1.5+1.2*Math.sin(phase*2*Math.PI);
    height = 1-.014*Math.cos(phase*4*Math.PI);
    lift = [0,.6,2,2][pose] + 1 - Math.cos(phase * 4 * Math.PI);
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
    height = 1 + 0.018 * Math.sin(timeFrac * 0.095);
  }

  const prev = origins.get(f);
  if (f.state === 'MOVE' || m) origins.delete(f);
  else if (!prev || prev.frame !== time) {
    let px = x;
    let py = lift;
    let pt = tilt;
    let ph = height;
    let cx = x;
    let cy = lift;
    let ct = tilt;
    let ch = height;
    if (
      prev &&
      prev.face === f.facing &&
      time > prev.frame &&
      time - prev.frame < 5 &&
      f.state !== 'KO' &&
      f.state !== 'KNOCKDOWN'
    ) {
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
    origins.set(f, {
      frame: time,
      prevX: px,
      prevY: py,
      prevTilt: pt,
      prevHeight: ph,
      x: cx,
      y: cy,
      tilt: ct,
      height: ch,
      face: f.facing,
    });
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

  const special = skill?.image.width && m?.id==='SKILL1'
    ? poseAt([2,12, 4,-1, 6,13, 8,14, 11,-1],tFrac)
    : skill?.image.width && m?.id==='SKILL2' ? poseAt([6,15, 10,-1],tFrac) : undefined;
  const body=skillTransition(f,m,time,tFrac,{id:pose,x,lift,tilt,height});
  const joined=joinStride(f,time,interp,{...body,special},m?.hitboxes[0]?.startFrame);
  ({id:pose,x,lift,tilt,height}=joined);
  const skillPose=joined.special;
  const transition = pose >= 32 && flow?.image.width ? flow : undefined;
  if (pose >= 32 && !transition) pose = flowFallback[pose - 32];
  const extended = !transition && pose >= 16 && plus?.image.width ? plus : undefined;
  if (pose >= 16 && !transition && !extended) pose = fallback[pose - 16];
  if (skillPose !== undefined) x += [1,-6,9,0][skillPose-12];
  else if (transition) x += flowPivot[pose - 32];
  else if (extended) x += pivotX[pose - 16];
  const { image, ratio } = skillPose !== undefined ? skill! : transition ?? extended ?? base;
  const scale = skillPose !== undefined ? .427 : transition ? 0.435 : extended ? 0.465 : 0.56;

  c.save();

  // 炸气霸体持续态：周身环绕翠绿/金白气焰微刺（一眼辨识霸体在线）
  if (f.scrollArmorFrames > 0) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const pulse = 0.5 + 0.5 * Math.sin(timeFrac * 0.28);
    const aura = c.createRadialGradient(0, -56, 8, 0, -56, 62 + pulse * 8);
    aura.addColorStop(0, 'rgba(167, 243, 208, 0.34)');
    aura.addColorStop(0.55, 'rgba(52, 211, 153, 0.16)');
    aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
    c.fillStyle = aura;
    c.beginPath();
    c.arc(0, -56, 70, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(254, 240, 138, 0.55)';
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const ox = -26 + i * 17 + Math.sin(timeFrac * 0.25 + i) * 3;
      const h = 18 + ((time + i * 5) % 12);
      c.beginPath();
      c.moveTo(ox, -10);
      c.lineTo(ox + (i < 2 ? -5 : 5), -10 - h);
      c.stroke();
    }
    c.restore();
  }

  if (f.slot === 1) {
    c.strokeStyle = '#34d39999';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, -2, 26, 8, 0, 0, Math.PI * 2);
    c.stroke();
  }

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';

  const paintPose = (pId: number, px: number, plift: number, ptilt: number, pheight: number) => {
    const [sx, sy, w, h] = skillPose !== undefined ? skillLinks[skillPose] : transition ? flowFrames[pId - 32] : extended ? extraFrames[pId - 16] : TAIDI_FRAMES[pId];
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

  if (!isMobileDevice && f.state === 'IDLE') {
    c.shadowColor = f.scrollArmorFrames > 0 ? 'rgba(52, 211, 153, 0.8)' : 'rgba(6, 12, 30, 0.72)';
    c.shadowOffsetY = 2;
    c.shadowBlur = 6;
  }
  if(!paintGait(c,joined)) paintPose(pose, x, lift, tilt, height);
  c.restore();
}

function drawBambooLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len = 13) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = '#4ade80';
  ctx.strokeStyle = '#166534';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.28, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.28, 0, 0);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBambooStalk(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness = 8
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  const grad = ctx.createLinearGradient(0, -thickness / 2, 0, thickness / 2);
  grad.addColorStop(0, '#bbf7d0');
  grad.addColorStop(0.35, '#22c55e');
  grad.addColorStop(0.8, '#15803d');
  grad.addColorStop(1, '#14532d');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(0, -thickness / 2, len, thickness, 3);
  ctx.fill();
  ctx.stroke();

  // 竹节横环
  const seg = Math.max(22, thickness * 3.4);
  ctx.strokeStyle = '#dcfce7';
  ctx.lineWidth = 2;
  for (let p = seg; p < len - 8; p += seg) {
    ctx.beginPath();
    ctx.moveTo(p, -thickness * 0.58);
    ctx.lineTo(p, thickness * 0.58);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBambooGrove(ctx: CanvasRenderingContext2D, frame: number) {
  const grow = Math.min(1, frame / 13);
  ctx.save();
  ctx.globalAlpha *= .7 * Math.min(1, Math.max(0, (89 - frame) / 16));
    // 1. 大片破土翠绿竹林（10 根错落高低竹竿 + 摇曳竹叶）
    const stalks: ReadonlyArray<[number, number, number, number]> = [
      [-65, 225, -0.06, 9],
      [-32, 260, 0.04, 11],
      [6, 240, -0.03, 9],
      [42, 275, 0.05, 11],
      [78, 250, -0.04, 10],
      [112, 285, 0.03, 12],
      [148, 258, -0.05, 10],
      [182, 270, 0.04, 11],
      [216, 238, -0.04, 9],
      [246, 220, 0.06, 8],
    ];
    for (let i = 0; i < stalks.length; i++) {
      const [bx, bh, lean, th] = stalks[i];
      const h = bh * grow;
      const sway = Math.sin(frame * 0.16 + i * 0.9) * 5;
      const topX = bx + lean * h + sway;
      const topY = -h;
      drawBambooStalk(ctx, bx, 6, topX, topY, th);
      if (grow > 0.6) {
        drawBambooLeaf(ctx, bx + (topX - bx) * 0.62, topY * 0.62, -0.45 + sway * 0.02, 17);
        drawBambooLeaf(ctx, bx + (topX - bx) * 0.82, topY * 0.82, 0.38 - sway * 0.02, 16);
      }
    }

  ctx.restore();
}

/**
 * 泰迪全套招式视觉特效：翠掌风弧 / 熊猫猛撞 / 跃空砸地 / 掷竹叶旋 / 主动炸气霸体波 / 大片竹林连斩！
 */
export function drawTaidiMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number
): boolean {
  if (style === 'PANDA_PALM' || style === 'PANDA_UPPER_PALM' || style === 'PANDA_UPPERCUT') {
    const hit = style === 'PANDA_PALM' ? 4 : style === 'PANDA_UPPER_PALM' ? 6 : 9;
    const age = frame - hit;
    if (age >= -1 && age <= 8) {
      const fade = Math.min(1, age + 1, (8 - age) / 6);
      ctx.save();
      ctx.translate(3 * Math.min(3, age), style === 'PANDA_PALM' ? 0 : -3 * age);
      ctx.globalAlpha *= fade;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.85)';
      ctx.lineWidth = style === 'PANDA_UPPERCUT' ? 6 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (style === 'PANDA_PALM') {
        ctx.arc(38, -56, 36, -0.7, 0.6);
      } else if (style === 'PANDA_UPPER_PALM') {
        ctx.arc(40, -60, 42, -1.25, 0.25);
      } else {
        ctx.arc(36, -64, 54, -1.55, 0.35);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(236, 253, 245, 0.92)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    return true;
  }

  if (style === 'PANDA_RAM') {
    if (frame >= 6 && frame <= 15) {
      const u = (frame - 6) / 9;
      ctx.save();
      ctx.globalAlpha *= 1 - u * 0.85;
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(-20, -48, 84, -48);
      grad.addColorStop(0, 'rgba(52, 211, 153, 0)');
      grad.addColorStop(0.6, 'rgba(52, 211, 153, 0.42)');
      grad.addColorStop(1, 'rgba(236, 253, 245, 0.88)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-20, -78);
      ctx.quadraticCurveTo(46, -70, 86, -48);
      ctx.quadraticCurveTo(46, -24, -20, -18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    return true;
  }

  if (style === 'PANDA_SLAM') {
    if (frame >= 9 && frame <= 19) {
      const u = (frame - 9) / 10;
      ctx.save();
      ctx.globalAlpha *= 1 - u * 0.85;
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 4 * (1 - u * 0.5);
      ctx.beginPath();
      ctx.ellipse(48, 0, 26 + u * 66, 9 + u * 18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return true;
  }

  if (style === 'BAMBOO_THROW') {
    if (frame >= 8 && frame <= 18) {
      const u = (frame - 8) / 10;
      ctx.save();
      ctx.globalAlpha *= 1 - u * 0.85;
      for (let i = 0; i < 4; i++) {
        drawBambooLeaf(
          ctx,
          32 + u * 44 + i * 7,
          -58 + (i - 1.5) * 14,
          0.35 * i + u * 2,
          12
        );
      }
      ctx.restore();
    }
    return true;
  }

  // 2 技能·主动炸气，开启霸体：爆裂冲天气焰尖刺 + 360° 翠金冲击环
  if (style === 'PANDA_KI_BURST') {
    if (frame >= 4 && frame <= 22) {
      const u = (frame - 4) / 18;
      ctx.save();
      ctx.globalAlpha *= 1 - u * 0.82;
      ctx.globalCompositeOperation = 'lighter';

      // 爆裂球心光晕
      const r = 46 + u * 96;
      const g = ctx.createRadialGradient(8, -52, 6, 8, -52, r);
      g.addColorStop(0, 'rgba(254, 249, 195, 0.55)');
      g.addColorStop(0.42, 'rgba(52, 211, 153, 0.55)');
      g.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(8, -52, r, 0, Math.PI * 2);
      ctx.fill();

      // 还原手绘图两侧冲天炸气尖刺！
      ctx.fillStyle = 'rgba(254, 240, 138, 0.78)';
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI + (i / 9) * Math.PI;
        const spread = 32 + u * 72;
        const tip = 68 + u * 78 + (i % 2) * 18;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang - 0.1) * spread, -32 + Math.sin(ang - 0.1) * spread * 0.65);
        ctx.lineTo(Math.cos(ang) * tip, -42 + Math.sin(ang) * tip * 0.85);
        ctx.lineTo(Math.cos(ang + 0.1) * spread, -32 + Math.sin(ang + 0.1) * spread * 0.65);
        ctx.closePath();
        ctx.fill();
      }

      // 地面炸气扩散环
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4.5 * (1 - u * 0.6);
      ctx.beginPath();
      ctx.ellipse(10, 0, 36 + u * 118, 12 + u * 34, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
    return true;
  }

  // 3 技能（奥义）·在大片竹子中斩击敌人：破土涌现大片竹林 + 高速翠竹剑光连斩 + 漫天竹叶！
  if (style === 'BAMBOO_FOREST_SLASH') {
    ctx.save();
    const exit = frame > 73 ? Math.max(0, (89 - frame) / 16) : 1;
    ctx.globalAlpha *= exit;

    // 2. 竹林间高速交错斩击剑光（对应 4 段穿梭斩 + 终结巨型十字斩）
    const drawSlash = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      alpha: number,
      width = 9
    ) => {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= alpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
      ctx.lineWidth = width * 2.1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = width * 0.65;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    };

    const slashes: ReadonlyArray<[number, number, number, number, number]> = [
      [14, 48, -58, 218, -67],
      [27, 34, -32, 163, -173],
      [40, 38, -17, 213, -39],
      [54, 20, -148, 195, -18],
      [71, 15, -185, 213, 4],
      [71, 16, 3, 214, -164],
    ];
    for (const [hit, x1, y1, x2, y2] of slashes) {
      const age = frame - hit;
      if (age < -2 || age >= 10) continue;
      const reach = Math.min(1, (age + 2) / 3);
      const fade = 1 - Math.max(0, age - 1) / 9;
      drawSlash(x1, y1, x1 + (x2-x1)*reach, y1 + (y2-y1)*reach, fade, hit === 71 ? 13 : 6);
    }

    // 3. 漫天飘落飞舞竹叶
    for (let i = 0; i < 14; i++) {
      const lx = -50 + ((i * 53 + frame * 7) % 310);
      const ly = -210 + ((i * 37 + frame * 5) % 210);
      drawBambooLeaf(ctx, lx, ly, frame * 0.14 + i * 1.1, 14);
    }

    ctx.restore();
    return true;
  }

  return false;
}

/**
 * 渲染泰迪 1 技能飞竹长枪飞行道具
 */
export function drawBambooSpearProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number,
  worldFrame: number
): void {
  const sy = groundY - fromFp(p.y) - fromFp(p.height) * 0.5;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(p.facing, 1);

  // 翠绿破风尾迹
  const trail = ctx.createLinearGradient(-72, 0, 32, 0);
  trail.addColorStop(0, 'rgba(52, 211, 153, 0)');
  trail.addColorStop(0.65, 'rgba(52, 211, 153, 0.45)');
  trail.addColorStop(1, 'rgba(236, 253, 245, 0.85)');
  ctx.fillStyle = trail;
  ctx.beginPath();
  ctx.moveTo(-72, -8);
  ctx.lineTo(38, 0);
  ctx.lineTo(-72, 8);
  ctx.closePath();
  ctx.fill();

  // 翠竹长枪本体 + 削尖枪头
  drawBambooStalk(ctx, -38, 0, 34, 0, 9);
  ctx.fillStyle = '#dcfce7';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(32, -4.5);
  ctx.lineTo(48, 0);
  ctx.lineTo(32, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 竹节飘叶
  drawBambooLeaf(ctx, -10, -4, -0.55 + Math.sin(worldFrame * 0.4) * 0.15, 14);
  drawBambooLeaf(ctx, -20, 4, 0.52 - Math.sin(worldFrame * 0.4) * 0.15, 13);
  ctx.restore();
}

/**
 * 渲染泰迪 1 技能命中后的「交叉翠竹牢笼」困敌特效（直接画在受控敌人身上）
 */
export function drawBambooCageOverlay(
  ctx: CanvasRenderingContext2D,
  remainingFrames: number,
  worldFrame: number
): void {
  const fade = Math.min(1, remainingFrames / 10);
  ctx.save();
  ctx.globalAlpha *= fade;

  // 地面翠绿束缚阵环
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 11, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 4 根破土交叉翠竹牢笼将敌人死死锁在原地！
  drawBambooStalk(ctx, -32, 4, 24, -102, 8);
  drawBambooStalk(ctx, 32, 4, -24, -102, 8);
  drawBambooStalk(ctx, -22, 6, 36, -86, 7);
  drawBambooStalk(ctx, 22, 6, -36, -86, 7);

  // 竹梢绿叶
  const sway = Math.sin(worldFrame * 0.22) * 0.12;
  drawBambooLeaf(ctx, 22, -96, -0.35 + sway, 15);
  drawBambooLeaf(ctx, -22, -96, -2.75 - sway, 15);
  drawBambooLeaf(ctx, 32, -80, 0.25 + sway, 13);
  drawBambooLeaf(ctx, -32, -80, 2.85 - sway, 13);

  ctx.restore();
}
