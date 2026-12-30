import {huskyStride,handoff} from './goudieMotion';
import { drawingFrame } from '../../content/attackTempo';
import { fromFp } from '../../core/constants';
import type { FighterEntity, MoveDef, ProjectileEntity } from '../../core/types';
import { isMobileDevice, type Atlas } from '../actors';
import { skillTransition } from '../skillTransition';
import { joinStride, stridePhase } from '../stride';

type RectPivot = readonly [sx: number, sy: number, w: number, h: number, pivot: number];
type Rect = readonly [sx: number, sy: number, w: number, h: number];

/**
 * 狗爹（太子）独立重绘基础 16 帧（public/assets/GOUDIE_PRINCE.png，1024x1024 皇室金蓝龙袍 + 翡翠金冠 + 皇室直剑）
 */
export const GDP_FRAMES: readonly RectPivot[] = [
  [42, 24, 174, 220, -4],
  [296, 26, 173, 219, -7],
  [538, 30, 188, 210, 0],
  [791, 29, 198, 206, 6],
  [36, 272, 170, 229, -4],
  [286, 280, 212, 221, 28],
  [541, 286, 211, 214, 18],
  [786, 290, 228, 208, 42],
  [44, 539, 168, 217, -2],
  [277, 528, 171, 232, -20],
  [546, 526, 184, 234, 8],
  [810, 542, 143, 216, -4],
  [32, 790, 191, 224, -1],
  [298, 798, 176, 218, -2],
  [526, 935, 231, 81, 12],
  [842, 779, 134, 237, 6],
];

/**
 * 狗爹（太子）独立重绘扩展 16 帧过渡与技能帧（public/assets/GOUDIE_PRINCE_FLOW.png，索引 16..31）
 * 含无杂剑御剑结诀(26)、奥义冲刺抓取(28)、居合按柄蓄拔(29)、拔剑横扫终结(30)、单膝拄剑起身(31)
 */
export const GDP_FLOW_FRAMES: readonly RectPivot[] = [
  [43, 24, 172, 220, -4],
  [296, 26, 172, 218, -8],
  [539, 31, 186, 208, 0],
  [793, 30, 195, 204, 7],
  [37, 273, 168, 227, -2],
  [287, 280, 211, 220, 29],
  [542, 286, 209, 214, 18],
  [787, 290, 225, 207, 41],
  [44, 540, 168, 215, -2],
  [278, 528, 170, 231, -20],
  [546, 527, 171, 232, 4],
  [811, 543, 141, 214, -4],
  [32, 806, 212, 200, 36],
  [278, 809, 176, 203, -12],
  [536, 808, 229, 204, 37],
  [811, 814, 147, 195, -3],
];
import {seal, burst, wake} from './princeEffects';

// 手绘皇室金青特效图集（GOUDIE_PRINCE_VFX.png，1024x1024 2x2 透明发光通道 PNG）
const VFX_RECTS: readonly Rect[] = [
  [0, 0, 512, 512],     // 0: 皇室金青龙纹剑气斩弧
  [512, 0, 512, 512],   // 1: 水平金玉御剑（环绕 / 平A发射飞行道具）
  [0, 512, 512, 512],   // 2: 镇地剑痕地裂爆发波（2技能 / 强化3道剑痕）
  [512, 512, 512, 512], // 3: 御龙拔剑冲天光柱与龙纹法阵（奥义 / 强化防御护盾）
];

let vfxImg: HTMLImageElement | undefined;
function getVfxImg(): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  if (!vfxImg) {
    vfxImg = new Image();
    vfxImg.decoding = 'async';
    vfxImg.src = '/assets/GOUDIE_PRINCE_VFX.png?v=2';
  }
  return vfxImg.complete && vfxImg.naturalWidth ? vfxImg : undefined;
}

export function warmGoudiePrinceVfx(): void {
  getVfxImg();
}

type Key = [frame: number, pose: number, forward: number, lift: number, tilt: number, height: number];
type Tracks = Partial<Record<MoveDef['id'], Key[]>>;

const rest: Key = [0, 4, 0, 0, 0, 1];
const flowFallback = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 7, 10, 12, 4];

const gdpTracks: Tracks = {
  A1: [
    [0, 20, -2, 0, -4, 0.96],
    [2, 20, -4, 0, -5, 0.95],
    [3, 4, 2, 1, 0, 0.985],
    [4, 5, 10, 3, 5, 1.03],
    [8, 21, 9, 4, 4, 1.03],
    [11, 8, 6, 2, 2, 1],
    [13, 20, 2, 0, 0, 0.98],
    [15, 4, 0, 0, 0, 1],
  ],
  A2: [
    [0, 21, 3, 2, 2, 1.01],
    [2, 6, -3, 3, -5, 1.02],
    [5, 6, 8, 2, 5, 1],
    [7, 7, 11, 1, 7, 0.98],
    [9, 22, 11, 0, 7, 0.95],
    [13, 22, 6, 0, 3, 0.97],
    [15, 20, 2, 0, 1, .98],
    [17, 4, 0, 0, 0, 1],
  ],
  A3: [
    [0, 22, 3, 0, 2, 0.97],
    [2, 23, -5, 0, -6, 0.95],
    [4, 8, 6, 1, 2, .99],
    [5, 7, 14, 2, 7, 1.01],
    [10, 23, 13, 1, 6, 1.0],
    [15, 20, 5, 0, 2, 0.98],
    [17, 31, 2, 0, 1, .99],
    [19, 4, 0, 0, 0, 1],
  ],
  A4: [
    [0, 23, 3, 0, 2, 0.98],
    [3, 20, -4, 1, -5, 0.96],
    [6, 8, 12, 3, 6, 1.02],
    [11, 24, 11, 2, 5, 1.01],
    [16, 20, 4, 0, 2, 0.99],
    [21, 4, 0, 0, 0, 1],
  ],
  A5: [
    [0, 24, 4, 1, 2, 0.99],
    [3, 25, -2, 14, -4, 1.04],
    [7, 9, 13, 10, 6, 1.02],
    [12, 9, 14, 2, 7, 0.96],
    [17, 22, 8, 0, 4, 0.96],
    [21, 20, 3, 0, 1, 0.99],
    [23, 20, 1, 0, 1, .99],
    [25, 4, 0, 0, 0, 1],
  ],
  SKILL1: [
    [0, 20, 0, 0, 0, 1],
    [3, 26, -2, 4, -2, 1.02],
    [8, 26, 0, 8, 0, 1.04],
    [14, 26, 0, 5, 0, 1.02],
    [16, 8, 0, 3, -1, 1.01],
    [19, 20, 0, 1, 0, 1.0],
    [21, 4, 0, 0, 0, 1],
  ],
  SKILL1_B: [
    [0, 20, 0, 0, 0, 1],
    [3, 26, -2, 6, -2, 1.03],
    [8, 26, 0, 11, 0, 1.05],
    [14, 26, 0, 7, 0, 1.03],
    [18, 20, 0, 3, 0, 1.0],
    [21, 4, 0, 0, 0, 1],
  ],
  SKILL2: [
    [0, 20, 0, 0, 0, 1],
    [3, 27, -3, 10, -5, 1.04],
    [7, 11, 8, 0, 6, 0.94],
    [14, 11, 9, 0, 5, 0.94],
    [17, 29, 7, 0, 4, .96],
    [20, 22, 4, 0, 2, 0.97],
    [23, 20, 1, 0, 1, .99],
    [25, 4, 0, 0, 0, 1],
  ],
  SKILL2_B: [
    [0, 20, 0, 0, 0, 1],
    [3, 27, -4, 13, -6, 1.05],
    [7, 11, 10, 0, 7, 0.93],
    [14, 11, 11, 0, 6, 0.93],
    [17, 29, 7, 0, 4, .96],
    [20, 22, 5, 0, 2, 0.97],
    [23, 20, 1, 0, 1, .99],
    [25, 4, 0, 0, 0, 1],
  ],
  ULTIMATE: [
    [0, 29, -4, 0, -6, 0.95],
    [4, 28, 12, 3, 9, 0.99],
    [10, 28, 16, 4, 10, 1.0],
    [16, 29, 8, 0, -4, 0.94],
    [22, 12, 14, 6, 6, 1.04],
    [30, 25, 4, 14, -4, 1.05],
    [33, 12, 16, 2, 8, 0.96],
    [42, 30, 12, 0, 5, 0.95],
    [48, 20, 4, 0, 1, 0.99],
    [53, 4, 0, 0, 0, 1],
  ],
};

export function sampleGdpMotion(move: MoveDef['id'], t: number) {
  const keys = gdpTracks[move] ?? [rest];
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1][0] <= t) i++;
  const a = keys[i];
  const b = keys[i + 1] ?? a;
  const span = b[0] - a[0] || 1;
  const u = Math.min(1, Math.max(0, (t - a[0]) / span));
  const q = u * u * (3 - 2 * u);
  const tangent = (j: number, n: number) => {
    const l = keys[j - 1],
      c = keys[j],
      r = keys[j + 1];
    if (!l || !r) return 0;
    const left = (c[n] - l[n]) / (c[0] - l[0]);
    const right = (r[n] - c[n]) / (r[0] - c[0]);
    return left * right > 0 ? (2 * left * right) / (left + right) : 0;
  };
  const mix = (n: number) =>
    a[n] + (b[n] - a[n]) * q + span * u * (1 - u) * ((1 - u) * tangent(i, n) - u * tangent(i + 1, n));
  return {
    pose: a[1],
    x: mix(2),
    lift: mix(3),
    tilt: mix(4),
    height: mix(5),
  };
}

function drawVfxSprite(
  ctx: CanvasRenderingContext2D,
  idx: 0 | 1 | 2 | 3,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 1,
  angle = 0,
  flipY = false
): void {
  const sheet = getVfxImg();
  if (!sheet || alpha <= 0.01) return;
  const [sx, sy, sw, sh] = VFX_RECTS[idx];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (flipY) ctx.scale(1, -1);
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';
  ctx.drawImage(sheet, sx, sy, sw, sh, -w * 0.5, -h * 0.5, w, h);
  ctx.restore();
}

/** 绘制环绕太子的 3 把 / 5 把金玉御剑 */
function drawOrbitingPrinceSwords(
  ctx: CanvasRenderingContext2D,
  count: number,
  timeFrac: number,
  frontLayer: boolean,
  empowered: boolean
): void {
  if (count <= 0) return;
  const sheet = getVfxImg();
  for (let i = 0; i < count; i++) {
    const ang = timeFrac * 0.052 + (i * Math.PI * 2) / count;
    const depth = Math.sin(ang);
    const isFront = depth >= 0;
    if (isFront !== frontLayer) continue;
    const rx = empowered ? 66 : 58;
    const ox = Math.cos(ang) * rx;
    const oy = -65 + depth * 24 + Math.sin(timeFrac * 0.14 + i) * 4;
    const tilt = -Math.PI * 0.48 + Math.cos(ang) * 0.3;
    const sc = 0.86 + depth * 0.16;
    ctx.save();
    ctx.globalAlpha *= isFront ? .65 : .38;
    ctx.strokeStyle=empowered?'#64ffe3':'#ffdf84';
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.ellipse(0,-65,rx,24,0,ang-.42,ang);
    ctx.stroke();ctx.restore();
    if (sheet) {
      drawVfxSprite(ctx, 1, ox, oy, 84 * sc, 54 * sc, isFront ? 0.83 : 0.55, tilt);
    } else {
      // 图集未加载完成时的优雅金玉剑光回退
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(tilt);
      ctx.globalAlpha *= isFront ? 0.95 : 0.6;
      ctx.fillStyle = empowered ? '#34d399' : '#facc15';
      ctx.fillRect(-26 * sc, -3 * sc, 52 * sc, 6 * sc);
      ctx.restore();
    }
  }
}

/** 绘制太子头顶 3 颗龙纹充能宝石（直观展示 0/1/2/3 层被动，满 3 层金玉闪耀！） */
function drawPrinceChargeGems(ctx: CanvasRenderingContext2D, charge: number, timeFrac: number): void {
  const ready = charge >= 3;
  const pulse = ready ? 1.15 + Math.sin(timeFrac * 0.25) * 0.16 : 1;
  ctx.save();
  ctx.translate(0, -158);
  for (let i = 0; i < 3; i++) {
    const gx = (i - 1) * 14;
    const filled = i < charge;
    ctx.save();
    ctx.translate(gx, 0);
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4.8, 0);
    ctx.lineTo(0, 5.5);
    ctx.lineTo(-4.8, 0);
    ctx.closePath();
    ctx.fillStyle = filled ? (ready ? '#34d399' : '#facc15') : 'rgba(15, 23, 42, 0.55)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = ready ? '#fef08a' : '#f59e0b';
    ctx.stroke();
    ctx.restore();
  }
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

export function drawGoudiePrince(
  c: CanvasRenderingContext2D,
  base: Atlas,
  f: FighterEntity,
  m: MoveDef | undefined,
  time: number,
  interp = 1,
  flow?: Atlas
): void {
  if (!base.image.width) return;
  warmGoudiePrinceVfx();

  const t = f.stateFrame;
  const tFrac = drawingFrame(m, Math.max(0, t - 1 + interp));
  const tPose = Math.floor(tFrac + 0.5);
  const timeFrac = time > 0 ? Math.max(0, time - 1 + interp) : time;
  const p = f.prince;
  const swords = p?.swords ?? 0;
  const defActive = (p?.defenseFrames ?? 0) > 0;
  const ultClones = Boolean(p?.empoweredCast && f.state === 'ATTACK' && m?.id === 'ULTIMATE');

  let pose = 4;
  let x = 0;
  let lift = 0;
  let tilt = 0;
  let height = 1;

  if (m && f.state === 'ATTACK') {
    ({ pose, x, lift, tilt, height } = sampleGdpMotion(m.id, tFrac));
  } else if (f.state === 'MOVE') {
    const phase = stridePhase(f, interp);
    ({pose,x,lift,tilt,height}=huskyStride(phase,true));
  } else if (f.state === 'KO' || f.state === 'KNOCKDOWN') {
    pose = 14;
  } else if (f.state === 'WAKEUP') {
    pose = tPose < 4 ? 14 : tPose < 11 ? 31 : tPose < 15 ? 20 : 4;
    height = tPose < 4 ? 0.92 : tPose < 11 ? 0.97 : 1.02;
  } else if (f.state === 'HITSTUN' || f.state === 'AIRBORNE') {
    pose = 13;
    x = -6 * Math.exp(-tFrac / 5);
    tilt = -11 * Math.exp(-tFrac / 6);
    height = 1 + 0.045 * Math.exp(-tFrac / 4);
  } else {
    height = 1 + 0.015 * Math.sin(timeFrac * 0.095);
  }

  const prev = origins.get(f);
  if (f.state === 'MOVE' || m) origins.delete(f);
  else if (!prev || prev.frame !== time) {
    let px = x,
      py = lift,
      pt = tilt,
      ph = height;
    let cx = x,
      cy = lift,
      ct = tilt,
      ch = height;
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

  const scale = 0.6;
  const poseRect = (id: number): RectPivot => {
    if (id >= 16 && flow?.image.width) return GDP_FLOW_FRAMES[id - 16];
    const fb = id >= 16 ? flowFallback[id - 16] : id;
    return GDP_FRAMES[fb] ?? GDP_FRAMES[4];
  };
  const body = skillTransition(f, m, time, tFrac, { id: pose, x, lift, tilt, height });
  const joined = joinStride(
    f,
    time,
    interp,
    { ...body, span: poseRect(body.id)[3] * scale },
    m?.hitboxes[0]?.startFrame
  );
  ({ id: pose, x, lift, tilt, height } = handoff(f,m,time,interp,joined));

  const useFlow = pose >= 16 && Boolean(flow?.image.width);
  if (pose >= 16 && !useFlow) pose = flowFallback[pose - 16];
  const rect = useFlow ? GDP_FLOW_FRAMES[pose - 16] : GDP_FRAMES[pose];
  const [sx, sy, w, h, footPivot] = rect;
  const { image, ratio } = useFlow ? flow! : base;
  const pad = Math.min(3, sx, sy, image.width / ratio - sx - w, image.height / ratio - sy - h);
  const dw = (w + pad * 2) * scale;
  const dh = (h + pad * 2) * scale;

  const paintSilhouette = (ox: number, oy: number, alpha = 1, glow = false) => {
    c.save();
    c.globalAlpha *= alpha;
    if (glow) c.globalCompositeOperation = 'lighter';
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';
    c.translate(x + footPivot * scale + ox, -lift + oy);
    c.scale(1 / Math.sqrt(height), height);
    c.translate(0, -dh * 0.5);
    c.rotate((tilt * Math.PI) / 180);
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

  c.save();

  // 强化 1 技防御护盾：脚底金玉龙纹光阵 + 护体光环
  if (defActive) {
    seal(c,0,-4,72,timeFrac*.018,.78,true);
    c.save();
    const edge=c.createRadialGradient(0,-64,34,0,-64,71);
    edge.addColorStop(0,'#46ffcb00');edge.addColorStop(1,'#46ffcb52');
    c.fillStyle=edge;
    c.strokeStyle = 'rgba(102, 255, 213, 0.65)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(0, -64, 55, 72, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }

  // 后层环绕御剑
  if (swords > 0) drawOrbitingPrinceSwords(c, swords, timeFrac, false, defActive);

  // 强化 3 技：后排分身（上方 Z 偏移 -34px）协同冲锋与拔剑！
  if (ultClones && tFrac >= 2 && tFrac <= 46) {
    const ca = .46*Math.min(1,(tFrac-2)/5,(46-tFrac)/6);
    paintSilhouette(-36, -34, ca, true);
  }

  // 本体绘制
  paintSilhouette(0, 0, 1, false);

  // 强化 3 技：前排分身（下方 Z 偏移 +34px）协同冲锋与拔剑！
  if (ultClones && tFrac >= 2 && tFrac <= 46) {
    const ca = .46*Math.min(1,(tFrac-2)/5,(46-tFrac)/6);
    paintSilhouette(-28, 34, ca, true);
  }

  // 前层环绕御剑
  if (swords > 0) drawOrbitingPrinceSwords(c, swords, timeFrac, true, defActive);

  // 头顶 3 层龙纹被动充能宝石
  if (f.state !== 'KO' && p) {
    drawPrinceChargeGems(c, p.charge, timeFrac);
  }

  c.restore();
}

export function drawGoudiePrinceMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number,
  moveId: string,
  empowered = false
): boolean {
  // 平A 5 段：皇室金青龙纹剑气弧
  if (style === 'GDP_SLASH') {
    if (moveId === 'A1' && frame >= 3 && frame <= 11) {
      const p = (frame - 3) / 8;
      drawVfxSprite(ctx, 0, 56 + p * 12, -74 - p * 10, 136, 136, Math.sin(p * Math.PI) * 0.96, -0.72 + p * 0.42);
    } else if (moveId === 'A2' && frame >= 4 && frame <= 12) {
      const p = (frame - 4) / 8;
      drawVfxSprite(ctx, 0, 60 + p * 10, -56 + p * 14, 142, 142, Math.sin(p * Math.PI) * 0.96, -0.25 + p * 0.62, true);
    } else if (moveId === 'A3' && frame >= 4 && frame <= 13) {
      const p = (frame - 4) / 9;
      drawVfxSprite(ctx, 0, 74 + p * 26, -64, 180, 88, Math.sin(p * Math.PI) * 0.98, 0.04);
    } else if (moveId === 'A4' && frame >= 5 && frame <= 15) {
      const p = (frame - 5) / 10;
      drawVfxSprite(ctx, 0, 64 + p * 16, -62, 154, 142, Math.sin(p * Math.PI) * 0.96, 0.25 - p * 0.5, true);
    } else if (moveId === 'A5' && frame >= 6 && frame <= 17) {
      const p = (frame - 6) / 11;
      drawVfxSprite(ctx, 0, 68 + p * 14, -58 + p * 18, 172, 162, Math.sin(p * Math.PI) * 0.98, 0.45, true);
      drawVfxSprite(ctx, 2, 74, -18, 128 + p * 36, 78, (1 - p) * 0.82, 0);
    }
    return true;
  }

  // 1技能·三剑护驾 / 强化·五剑御守
  if (style === 'GDP_SEAL') {
    if (frame >= 2 && frame <= 19) {
      const p = (frame - 2) / 17;
      const alpha = Math.sin(p * Math.PI);
      const sz = (empowered ? 210 : 165) + p * 95;
      seal(ctx,6,-6,sz*.46,p*1.4,alpha,empowered);
      burst(ctx,8,-64,p,empowered);
    }
    return true;
  }

  // 2技能·镇地剑痕 / 强化·三道剑痕
  if (style === 'GDP_SCAR') {
    burst(ctx,63,-7,(frame-6)/13,empowered);
    if (frame >= 6 && frame <= 20) {
      const p = (frame - 6) / 14;
      const alpha = Math.sin(p * Math.PI);
      drawVfxSprite(ctx, 2, 62 + p * 26, -24, 160 + p * 54, 118, alpha * 0.96, 0);
      if (empowered) {
        drawVfxSprite(ctx, 2, 54 + p * 24, -54, 146 + p * 44, 96, alpha * 0.88, -0.05);
        drawVfxSprite(ctx, 2, 54 + p * 24, 6, 146 + p * 44, 96, alpha * 0.88, 0.05);
      }
    }
    return true;
  }

  // 3技能（奥义）·御龙拔剑斩 / 强化·三皇共斩（2 分身同步拔剑终结！）
  if (style === 'GDP_ULT') {
    burst(ctx,82,-67,(frame-5)/10,empowered);
    burst(ctx,87,-60,(frame-21)/10,empowered);
    if(frame>=26 && frame<49){
      const u=(frame-26)/23;
      seal(ctx,86,-4,(empowered?132:103)*(.6+.4*Math.min(1,u*3)),u*1.6,Math.sin(Math.PI*u),empowered);
      burst(ctx,86,-56,(frame-32)/15,empowered);
    }
    // 冲刺抓取闪光
    if (frame >= 4 && frame <= 16) {
      const p = (frame - 4) / 12;
      drawVfxSprite(ctx, 0, 72 + p * 22, -62, 185, 116, Math.sin(p * Math.PI) * 0.96, 0.05);
      if (empowered) {
        drawVfxSprite(ctx, 0, 62 + p * 22, -96, 160, 96, Math.sin(p * Math.PI) * 0.82, 0.05);
        drawVfxSprite(ctx, 0, 62 + p * 22, -28, 160, 96, Math.sin(p * Math.PI) * 0.82, 0.05);
      }
    }
    // 拔剑初闪
    if (frame >= 20 && frame <= 32) {
      const p = (frame - 20) / 12;
      drawVfxSprite(ctx, 0, 78 + p * 16, -68, 215, 175, Math.sin(p * Math.PI) * 0.98, -0.45 + p * 0.8);
      if (empowered) {
        drawVfxSprite(ctx, 0, 68 + p * 16, -104, 185, 145, Math.sin(p * Math.PI) * 0.85, -0.4 + p * 0.75);
        drawVfxSprite(ctx, 0, 68 + p * 16, -32, 185, 145, Math.sin(p * Math.PI) * 0.85, -0.4 + p * 0.75);
      }
    }
    // 终结拔剑冲天龙纹重劈！
    if (frame >= 31 && frame <= 48) {
      const p = (frame - 31) / 17;
      const alpha = Math.sin(Math.min(1, p * 1.15) * Math.PI);
      drawVfxSprite(ctx, 3, 86, -86, 235 + p * 85, 290 + p * 55, alpha * 0.98, 0);
      drawVfxSprite(ctx, 2, 86, -20, 220 + p * 75, 130, alpha * 0.94, 0);
      if (empowered) {
        for(const side of [-1,1]){
          drawVfxSprite(ctx,1,86+side*(70-40*p),-148+p*125,184,98,alpha*.8,Math.PI/2+side*.31);
        }
      }
    }
    return true;
  }

  return false;
}

/** 渲染 1 技能点平A射出的金玉御剑飞行道具 */
export function drawPrinceSwordProjectile(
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
  const pulse = 1 + Math.sin(worldFrame * 0.4) * 0.05;
  wake(ctx,worldFrame,true);
  drawVfxSprite(ctx, 1, 0, 0, 118 * pulse, 72 * pulse, 0.98, 0);
  ctx.restore();
}

/** 渲染 2 技能镇地剑痕地裂爆发波（常态 1 道 / 强化 3 道） */
export function drawPrinceScarProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number,
  worldFrame: number
): void {
  const sy = groundY - 26;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(p.facing, 1);
  const pulse = 1 + Math.sin(worldFrame * 0.42 + p.id) * 0.07;
  wake(ctx,worldFrame,false);
  drawVfxSprite(ctx, 2, 0, 0, 152 * pulse, 112 * pulse, 0.98, 0);
  drawVfxSprite(ctx, 0, 14, -18, 110 * pulse, 84 * pulse, 0.65, -0.35);
  ctx.restore();
}
