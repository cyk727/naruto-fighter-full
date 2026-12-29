import { drawingFrame } from '../../content/attackTempo';
import { fromFp } from '../../core/constants';
import type { FighterEntity, MoveDef, ProjectileEntity } from '../../core/types';
import { isMobileDevice, type Atlas } from '../actors';
import { skillTransition } from '../skillTransition';
import { joinStride, stridePhase, weightShift } from '../stride';

type RectPivot = readonly [sx: number, sy: number, w: number, h: number, pivot: number];
type Rect = readonly [sx: number, sy: number, w: number, h: number];

/**
 * ck设计稿 基础 16 帧（public/assets/CK_SWORD.png，1024x1024 RGBA PNG，含脚底重心偏移校准）
 * - 0..3:  基础跑动步态
 * - 4..7:  常态待机(4) / A1横斩(5) / A2撩剑(6) / A3流云刺(7)
 * - 8..11: A4挑飞(8) / 一技御剑结诀(9) / 二技劈剑气(10) / 二技御剑冲霄(11)
 * - 12..15: 奥义举诀唤巨剑(12) / 受击(13) / 倒地(14) / 胜利(15)
 */
export const CK_FRAMES: readonly RectPivot[] = [
  [13, 42, 191, 202, -23],
  [267, 41, 197, 203, -42],
  [521, 41, 205, 201, -27],
  [776, 57, 207, 181, 9],
  [66, 277, 133, 229, 8],
  [285, 291, 222, 212, 36],
  [539, 292, 216, 211, 32],
  [790, 301, 195, 200, 14],
  [30, 529, 209, 231, 29],
  [321, 524, 107, 238, -1],
  [547, 554, 168, 206, -4],
  [786, 571, 205, 184, 43],
  [10, 783, 198, 233, -24],
  [305, 813, 163, 201, -6],
  [527, 922, 229, 86, -15],
  [819, 789, 126, 228, -8],
];

/**
 * ck设计稿 扩展 16 帧过渡与技能帧（public/assets/CK_SWORD_FLOW.png，索引 16..31）
 * - 16..19: 额外 4 帧步态过渡（与 0..3 合成 8 帧丝滑御风跑动循环）
 * - 20..23: A1起手蓄力(20) / A1横斩收势(21) / A2A3低蹲蓄势(22) / A2A4高举收势(23)
 * - 24..27: 结诀聚气过渡(24) / 御剑态专属背剑待机(25) / 二技高举重劈蓄力(26) / 二技挥斩收刀(27)
 * - 28..31: 冲霄俯冲起势(28) / 冲霄急停滑步(29) / 太虚巨剑挥令重砸(30) / 单膝起身过渡(31)
 */
export const CK_FLOW_FRAMES: readonly RectPivot[] = [
  [13, 43, 190, 200, -24],
  [314, 41, 144, 202, 18],
  [565, 45, 157, 198, 27],
  [777, 57, 206, 180, 8],
  [10, 304, 206, 200, -32],
  [259, 302, 214, 199, -26],
  [531, 326, 185, 175, -15],
  [820, 260, 192, 245, 32],
  [49, 552, 150, 207, 0],
  [307, 537, 124, 223, -6],
  [552, 518, 166, 242, -4],
  [784, 567, 228, 189, 28],
  [23, 828, 216, 183, 50],
  [260, 825, 226, 190, -26],
  [516, 809, 216, 206, -22],
  [823, 847, 129, 165, -2],
];

/**
 * ck设计稿 专属丝滑跑动过渡帧（public/assets/CK_SWORD_RUN.png，索引 32..47，按胸腔重心精准锚定零晃动）
 * 其中 4..14 号（索引 36..46）全套 11 帧保持统一前斜持剑角度，按步态生物力学排成无缝循环：
 * 触地(40) → 过中位(41) → 蹬伸抬膝(42) → 高抬膝(43) → 蹬离(44) → 腾空(36) → 展腿(46) → 大步滞空(45) → 落脚前伸(37) → 脚跟触地(38) → 缓冲(39)
 */
export const CK_RUN_FRAMES: readonly RectPivot[] = [
  [14, 43, 189, 200, -32],
  [269, 42, 195, 201, -29],
  [523, 42, 202, 199, -29],
  [777, 57, 206, 180, -39],
  [52, 304, 156, 192, -14],
  [303, 301, 167, 199, -12],
  [557, 300, 164, 201, -10],
  [811, 303, 167, 196, -10],
  [44, 559, 161, 198, -11],
  [307, 554, 147, 203, -13],
  [557, 554, 157, 202, -17],
  [811, 554, 161, 202, -19],
  [47, 811, 162, 201, -18],
  [303, 813, 164, 199, -11],
  [560, 813, 156, 196, -12],
  [782, 811, 189, 200, -32],
];

// 手绘仙侠光效图集（CK_SWORD_VFX.png，1024x1024 2x2 透明发光通道 PNG）
const VFX_RECTS: readonly Rect[] = [
  [0, 0, 512, 512],     // 0: 青金月牙剑气斩弧
  [512, 0, 512, 512],   // 1: 御剑冲霄巨型剑气冲击浪
  [0, 512, 512, 512],   // 2: 八卦剑阵金青法阵
  [512, 512, 512, 512], // 3: 四剑星辉爆裂冲击
];

// 手绘仙侠武器图集（CK_SWORD_BLADES.png，1024x1024 2x2 实色金属/灵晶透明 PNG）
const BLADE_RECTS: readonly Rect[] = [
  [26, 198, 459, 118],  // 0: 水平青金长剑（环绕飞剑 / 四剑诛仙阵飞剑）
  [698, 26, 140, 459],  // 1: 竖直朝下太虚巨剑（常态奥义）
  [79, 606, 365, 328],  // 2: 双尾裂空剑气弹（常态二技）
  [568, 512, 402, 484], // 3: 天降剑光柱与阵纹裂地（太虚巨剑落地）
];

let vfxImg: HTMLImageElement | undefined;
let bladesImg: HTMLImageElement | undefined;
function getVfxImg(): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  if (!vfxImg) {
    vfxImg = new Image();
    vfxImg.decoding = 'async';
    vfxImg.src = '/assets/CK_SWORD_VFX.png';
  }
  return vfxImg.complete && vfxImg.naturalWidth ? vfxImg : undefined;
}
function getBladesImg(): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  if (!bladesImg) {
    bladesImg = new Image();
    bladesImg.decoding = 'async';
    bladesImg.src = '/assets/CK_SWORD_BLADES.png';
  }
  return bladesImg.complete && bladesImg.naturalWidth ? bladesImg : undefined;
}

export function warmCkVfx(): void {
  getVfxImg();
  getBladesImg();
}

type Key = [frame: number, pose: number, forward: number, lift: number, tilt: number, height: number];
type Tracks = Partial<Record<MoveDef['id'], Key[]>>;

const rest: Key = [0, 4, 0, 0, 0, 1];
const flowFallback = [0, 1, 2, 3, 4, 5, 6, 8, 9, 4, 10, 10, 11, 7, 12, 9];

/**
 * 32 帧全衔接动作曲线（每招均含：前招承接 → 蓄力反动 → 精准命中帧 → 顺势收刀 → 自然回待机）
 */
const ckTracks: Tracks = {
  A1: [
    [0, 24, 0, 0, 0, 1],
    [2, 20, -4, 0, -4, 0.97],
    [3, 20, 2, 1, 1, 0.99],
    [4, 5, 11, 2, 6, 1.02],
    [7, 5, 10, 1, 4, 1.0],
    [9, 21, 7, 0, 3, 0.99],
    [12, 24, 3, 0, 1, 0.99],
    [16, 4, 0, 0, 0, 1],
  ],
  A2: [
    [0, 21, 4, 0, 2, 0.99],
    [2, 22, -4, 0, -5, 0.95],
    [4, 22, 1, 1, -1, 0.98],
    [5, 6, 11, 3, 4, 1.03],
    [9, 6, 10, 2, 3, 1.01],
    [11, 23, 8, 4, -2, 1.02],
    [15, 24, 3, 1, 0, 0.99],
    [19, 4, 0, 0, 0, 1],
  ],
  A3: [
    [0, 23, 4, 1, -1, 1.0],
    [2, 22, -5, 0, -6, 0.94],
    [4, 20, 2, 1, 2, 0.98],
    [6, 7, 13, 3, 7, 1.02],
    [10, 7, 12, 1, 5, 1.0],
    [12, 27, 9, 0, 4, 0.98],
    [16, 24, 3, 0, 1, 0.99],
    [21, 4, 0, 0, 0, 1],
  ],
  A4: [
    [0, 27, 5, 0, 3, 0.98],
    [3, 22, -5, 0, -6, 0.93],
    [5, 20, 1, 2, -2, 0.98],
    [7, 8, 13, 8, -4, 1.04],
    [11, 8, 12, 11, -3, 1.04],
    [13, 23, 9, 8, -2, 1.02],
    [17, 29, 5, 1, 3, 0.97],
    [21, 24, 2, 0, 0, 0.99],
    [25, 4, 0, 0, 0, 1],
  ],
  SKILL1: [
    [0, 24, 0, 0, 0, 1],
    [2, 24, -2, 2, -2, 0.98],
    [5, 9, 0, 7, 0, 1.03],
    [10, 9, 0, 9, 0, 1.04],
    [14, 25, 0, 6, 0, 1.02],
    [18, 25, 0, 4, 0, 1.01],
    [21, 25, 0, 3, 0, 1.0],
  ],
  SKILL2: [
    [0, 24, 0, 0, 0, 1],
    [3, 26, -5, 1, -6, 0.97],
    [7, 26, -7, 2, -8, 0.95],
    [10, 10, 4, 2, 2, 1.01],
    [11, 10, 12, 2, 7, 1.03],
    [14, 27, 11, 0, 6, 0.98],
    [19, 29, 6, 0, 3, 0.97],
    [22, 24, 2, 0, 0, 0.99],
    [25, 4, 0, 0, 0, 1],
  ],
  SKILL2_B: [
    [0, 25, 0, 2, 0, 1],
    [2, 28, -4, 1, -4, 0.95],
    [4, 28, 10, 5, 7, 1.01],
    [6, 11, 17, 7, 9, 1.03],
    [11, 11, 18, 6, 8, 1.02],
    [13, 7, 15, 5, 6, 1.02],
    [17, 27, 12, 2, 5, 0.99],
    [21, 29, 7, 0, 4, 0.96],
    [25, 24, 2, 1, 1, 0.99],
    [29, 25, 0, 3, 0, 1],
  ],
  ULTIMATE: [
    [0, 24, 0, 0, 0, 1],
    [3, 9, -2, 2, -2, 1.0],
    [7, 12, -3, 5, -3, 1.02],
    [16, 12, -2, 9, -4, 1.04],
    [24, 12, -1, 10, -5, 1.05],
    [26, 30, 11, 2, 8, 0.95],
    [32, 30, 12, 0, 7, 0.94],
    [38, 27, 9, 0, 5, 0.95],
    [46, 31, 4, 0, 3, 0.93],
    [55, 31, 2, 0, 2, 0.94],
    [61, 24, 1, 0, 0, 0.98],
    [67, 4, 0, 0, 0, 1],
  ],
};

/** 单调三次 Hermite 插值（与泰迪同源：流畅承接速度，拐点无过冲无重影！） */
export function sampleCkMotion(move: MoveDef['id'], t: number) {
  const keys = ckTracks[move] ?? [rest];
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

/** 绘制手绘灵剑图元（CK_SWORD_BLADES[0]，水平朝右长剑，支持任意旋转/缩放/透明度） */
function drawPaintedSpiritSword(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  alpha = 1
): void {
  const sheet = getBladesImg();
  if (!sheet) return;
  const [sx, sy, sw, sh] = BLADE_RECTS[0];
  const w = length;
  const h = (length * sh) / sw;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';
  ctx.drawImage(sheet, sx, sy, sw, sh, -w * 0.45, -h * 0.5, w, h);
  ctx.restore();
}

/** 绘制手绘光效图元（CK_SWORD_VFX.png，支持叠加发光渲染） */
function drawVfxSprite(
  ctx: CanvasRenderingContext2D,
  idx: 0 | 1 | 2 | 3,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 1,
  angle = 0,
  additive = true
): void {
  const sheet = getVfxImg();
  if (!sheet || alpha <= 0.01) return;
  const [sx, sy, sw, sh] = VFX_RECTS[idx];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= Math.min(1, alpha);
  if (additive) ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';
  ctx.drawImage(sheet, sx, sy, sw, sh, -w * 0.5, -h * 0.5, w, h);
  ctx.restore();
}

function drawOrbitingSwords(
  ctx: CanvasRenderingContext2D,
  timeFrac: number,
  frontLayer: boolean
): void {
  for (let i = 0; i < 4; i++) {
    const ang = timeFrac * 0.088 + (i * Math.PI) / 2;
    const depth = Math.sin(ang);
    const isFront = depth >= 0;
    if (isFront !== frontLayer) continue;
    const ox = Math.cos(ang) * 62;
    const oy = -68 + depth * 18 + Math.sin(timeFrac * 0.14 + i) * 4;
    const tilt = -Math.PI * 0.5 + Math.cos(ang) * 0.34;
    const scale = 0.86 + depth * 0.16;
    drawPaintedSpiritSword(ctx, ox, oy, tilt, 72 * scale, isFront ? 0.98 : 0.68);
  }
}

const RUN_CYCLE = [0, 16, 1, 17, 2, 18, 3, 19] as const;
// 11 帧全一致持剑角度丝滑跑动循环（触地→过中位→蹬伸→高抬膝→腾空→展腿→落脚→缓冲）
const RUN_SMOOTH_CYCLE = [40, 41, 42, 43, 44, 36, 46, 45, 37, 38, 39] as const;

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
 * ck设计稿 43 帧 120Hz 丝滑渲染入口（11 帧专属步态 + 三次曲线 + 状态阻尼 + 重心精准锚定 + 手绘环绕灵剑）
 */
export function drawCkSword(
  c: CanvasRenderingContext2D,
  base: Atlas,
  f: FighterEntity,
  m: MoveDef | undefined,
  time: number,
  interp = 1,
  flow?: Atlas,
  run?: Atlas
): void {
  if (!base.image.width) return;
  warmCkVfx();

  const t = f.stateFrame;
  const release = m?.projectiles?.[0]?.frame;
  const tFrac = drawingFrame(m, t === release ? t : Math.max(0, t - 1 + interp));
  const tPose = Math.floor(tFrac + 0.5);
  const timeFrac = time > 0 ? Math.max(0, time - 1 + interp) : time;
  const inSwordForm = (f.ck?.swordFormFrames ?? 0) > 0;
  const hasRunSheet = Boolean(run?.image.width);

  let pose = inSwordForm ? 25 : 4;
  let x = 0;
  let lift = 0;
  let tilt = 0;
  let height = 1;

  if (m && f.state === 'ATTACK') {
    ({ pose, x, lift, tilt, height } = sampleCkMotion(m.id, tFrac));
    // 御剑态下收招自然回归背剑待机(25)
    if (inSwordForm && pose === 4) pose = 25;
  } else if (f.state === 'MOVE') {
    const phase = stridePhase(f, interp);
    if (hasRunSheet) {
      const stepIdx = Math.floor(phase * RUN_SMOOTH_CYCLE.length) % RUN_SMOOTH_CYCLE.length;
      pose = RUN_SMOOTH_CYCLE[stepIdx];
      const cellH = CK_RUN_FRAMES[pose - 32][3];
      const flightClearance = Math.max(0, 203 - cellH) * 0.62 * 0.55;
      const bounce = 1 - Math.cos(phase * 4 * Math.PI);
      lift = (inSwordForm ? 3.2 : 0.6) + flightClearance + 1.9 * bounce;
      x = weightShift(phase, 0, 1.2, 0, -1.2);
      tilt = 1.4 - 0.7 * Math.cos(phase * 4 * Math.PI);
      height = 1 - 0.008 * Math.cos(phase * 4 * Math.PI);
    } else {
      const stepIdx = Math.floor(phase * RUN_CYCLE.length) % RUN_CYCLE.length;
      pose = RUN_CYCLE[stepIdx];
      const bounce = 1 - Math.cos(phase * 4 * Math.PI);
      lift = (inSwordForm ? 3.5 : 0.8) + 2.4 * bounce;
      x = weightShift(phase, 0, 1, 0, -2);
      tilt = 1.8 - 0.9 * Math.cos(phase * 4 * Math.PI);
      height = 1 - 0.01 * Math.cos(phase * 4 * Math.PI);
    }
  } else if (f.state === 'KO' || f.state === 'KNOCKDOWN') {
    pose = 14;
  } else if (f.state === 'WAKEUP') {
    pose = tPose < 4 ? 14 : tPose < 11 ? 31 : tPose < 15 ? 24 : inSwordForm ? 25 : 4;
    height = tPose < 4 ? 0.92 : tPose < 11 ? 0.97 : 1.02;
  } else if (f.state === 'HITSTUN' || f.state === 'AIRBORNE') {
    pose = 13;
    x = -6 * Math.exp(-tFrac / 5);
    tilt = -11 * Math.exp(-tFrac / 6);
    height = 1 + 0.045 * Math.exp(-tFrac / 4);
  } else {
    height = 1 + 0.015 * Math.sin(timeFrac * 0.095);
    if (inSwordForm) {
      lift = 3.5 + 2.2 * Math.sin(timeFrac * 0.11);
    }
  }

  // 每逻辑帧阻尼 + 120Hz 亚帧单调线性插值（消除急停/切姿态瞬跳）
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

  // 接入全局技能平滑过渡与步态无缝桥接（携带 span 以平滑吸收待机↔奔跑身高差）
  const scale = 0.62;
  const poseRect = (id: number): RectPivot => {
    if (id >= 32 && hasRunSheet) return CK_RUN_FRAMES[id - 32];
    if (id >= 16 && id < 32 && flow?.image.width) return CK_FLOW_FRAMES[id - 16];
    const fb = id >= 32 ? (id - 32) % 4 : id >= 16 ? flowFallback[id - 16] : id;
    return CK_FRAMES[fb] ?? CK_FRAMES[4];
  };
  const body = skillTransition(f, m, time, tFrac, { id: pose, x, lift, tilt, height });
  const joined = joinStride(
    f,
    time,
    interp,
    { ...body, span: poseRect(body.id)[3] * scale },
    m?.hitboxes[0]?.startFrame
  );
  ({ id: pose, x, lift, tilt, height } = joined);

  const useRun = pose >= 32 && hasRunSheet;
  const useFlow = !useRun && pose >= 16 && pose < 32 && Boolean(flow?.image.width);
  if (pose >= 32 && !useRun) pose = (pose - 32) % 4;
  else if (pose >= 16 && pose < 32 && !useFlow) pose = flowFallback[pose - 16];
  const rect = useRun
    ? CK_RUN_FRAMES[pose - 32]
    : useFlow
      ? CK_FLOW_FRAMES[pose - 16]
      : CK_FRAMES[pose];
  const [sx, sy, w, h, footPivot] = rect;
  const { image, ratio } = useRun ? run! : useFlow ? flow! : base;
  const pad = Math.min(3, sx, sy, image.width / ratio - sx - w, image.height / ratio - sy - h);
  const dw = (w + pad * 2) * scale;
  const dh = (h + pad * 2) * scale;

  c.save();

  // 御剑态：脚底旋转手绘八卦法阵 + 后层环绕灵剑
  if (inSwordForm) {
    c.save();
    c.translate(0, -2);
    c.scale(1, 0.3);
    drawVfxSprite(c, 2, 0, 0, 128, 128, 0.52 + 0.1 * Math.sin(timeFrac * 0.14), timeFrac * 0.032, true);
    c.restore();
    drawOrbitingSwords(c, timeFrac, false);
  }

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';
  c.save();
  // 精准按脚底重心锚点偏移（挥剑伸长绝不让双脚滑步！）
  c.translate(x + footPivot * scale, -lift);
  c.scale(1 / Math.sqrt(height), height);
  c.translate(0, -dh * 0.5);
  c.rotate((tilt * Math.PI) / 180);
  if (!isMobileDevice && f.state === 'IDLE') {
    c.shadowColor = inSwordForm ? 'rgba(56, 189, 248, 0.72)' : 'rgba(6, 12, 30, 0.7)';
    c.shadowOffsetY = 2;
    c.shadowBlur = 6;
  }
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

  // 御剑态：前层环绕手绘灵剑
  if (inSwordForm) {
    drawOrbitingSwords(c, timeFrac, true);
  }

  c.restore();
}

/**
 * ck设计稿全套手绘仙侠招式特效（100% 消费生图手绘光效与武器图集，零粗糙几何线！）
 */
export function drawCkMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number,
  moveId: string
): boolean {
  // 普攻 4A：手绘青金月牙剑气斩弧
  if (style === 'CK_SLASH') {
    const start = moveId === 'A1' ? 3 : moveId === 'A2' ? 4 : moveId === 'A3' ? 5 : 6;
    const end = start + 9;
    if (frame >= start && frame <= end) {
      const p = (frame - start) / (end - start);
      const alpha = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 0.96;
      const size = moveId === 'A4' ? 168 : moveId === 'A3' ? 148 : 132;
      const ox = moveId === 'A4' ? 68 : 60;
      const oy = moveId === 'A4' ? -76 : -66;
      const ang =
        moveId === 'A1'
          ? 0.08 + p * 0.28
          : moveId === 'A2'
            ? -0.58 + p * 0.35
            : moveId === 'A3'
              ? 0.22 - p * 0.32
              : -0.78 + p * 0.45;
      drawVfxSprite(ctx, 0, ox + p * 14, oy, size, size, alpha, ang, true);
    }
    return true;
  }

  // 1 技能·御剑环身：手绘八卦法阵展开 + 星辉剑气爆发
  if (style === 'CK_SWORD_SEAL') {
    if (frame >= 2 && frame <= 20) {
      const p = (frame - 2) / 18;
      const alpha = Math.sin(p * Math.PI);
      const size = 140 + p * 140;
      ctx.save();
      ctx.translate(4, -6);
      ctx.scale(1, 0.32);
      drawVfxSprite(ctx, 2, 0, 0, size, size, alpha * 0.95, p * 1.4, true);
      ctx.restore();
      if (frame >= 4 && frame <= 14) {
        const bp = (frame - 4) / 10;
        drawVfxSprite(ctx, 3, 6, -68, 130 + bp * 90, 130 + bp * 90, (1 - bp) * 0.85, bp * 0.8, true);
      }
    }
    return true;
  }

  // 2 技能（常态）·裂空剑气：挥剑瞬发手绘青金剑弧
  if (style === 'CK_SWORD_QI') {
    if (frame >= 9 && frame <= 19) {
      const p = (frame - 9) / 10;
      drawVfxSprite(ctx, 0, 64 + p * 26, -66, 152 + p * 24, 152 + p * 24, (1 - p) * 0.96, 0.1 + p * 0.25, true);
    }
    return true;
  }

  // 2 技能（御剑态）·御剑冲霄：手绘巨型青金剑气冲击浪 + 两翼手绘飞剑齐冲！
  if (style === 'CK_SWORD_RUSH') {
    if (frame >= 3 && frame <= 24) {
      const p = (frame - 3) / 21;
      const fade = frame < 6 ? (frame - 3) / 3 : frame > 17 ? Math.max(0, (24 - frame) / 7) : 1;
      // 巨型手绘青金剑气浪（覆盖冲刺前方巨大范围！）
      drawVfxSprite(ctx, 1, 74 + p * 24, -66, 260 + p * 44, 196 + p * 26, fade * 0.98, 0, true);
      // 第二段尾斩爆发月牙剑气
      if (frame >= 12 && frame <= 21) {
        const p2 = (frame - 12) / 9;
        drawVfxSprite(ctx, 0, 108 + p2 * 22, -68, 195, 195, (1 - p2) * 0.95, -0.25 + p2 * 0.45, true);
      }
      // 两侧护航破空手绘灵剑
      drawPaintedSpiritSword(ctx, 56 + p * 22, -108, 0.05, 92, fade * 0.95);
      drawPaintedSpiritSword(ctx, 56 + p * 22, -26, -0.05, 92, fade * 0.95);
    }
    return true;
  }

  // 常态握剑奥义·太虚巨剑：天空与地面手绘八卦阵预警 → 巨型青晶手绘太虚巨剑从天劈落 → 剑光柱裂地爆裂！
  if (style === 'CK_GIANT_SWORD') {
    const cx = 116;
    const blades = getBladesImg();

    // 1. 长前摇天空法阵 + 地面落点预警八卦阵 (2..36)
    if (frame >= 2 && frame <= 36) {
      const charge = Math.min(1, (frame - 2) / 22);
      const alpha = frame > 28 ? Math.max(0, (36 - frame) / 8) : 0.3 + 0.7 * charge;
      // 天空召唤剑阵
      ctx.save();
      ctx.translate(cx, -248);
      ctx.scale(1, 0.28);
      drawVfxSprite(ctx, 2, 0, 0, 185 * (0.4 + 0.6 * charge), 185 * (0.4 + 0.6 * charge), alpha, frame * 0.07, true);
      ctx.restore();
      // 地面落点预警法阵
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(1, 0.3);
      drawVfxSprite(ctx, 2, 0, 0, 195, 195, alpha * 0.9, -frame * 0.06, true);
      ctx.restore();
    }

    // 2. 落地剑光柱与阵纹碎裂（画在巨剑底层，增强天降压迫感，24..54）
    if (blades && frame >= 24 && frame <= 54) {
      const sp = (frame - 24) / 30;
      const fade = frame < 27 ? (frame - 24) / 3 : Math.max(0, (54 - frame) / 20);
      const [px, py, pw, ph] = BLADE_RECTS[3];
      const dw = 250 * (0.85 + sp * 0.25);
      const dh = (dw * ph) / pw;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= fade * 0.95;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(blades, px, py, pw, ph, cx - dw * 0.5, -dh + 36, dw, dh);
      ctx.restore();
    }

    // 3. 巨型手绘青晶太虚巨剑坠落劈斩 (21..58)
    if (blades && frame >= 21 && frame <= 58) {
      const drop = Math.min(1, Math.max(0, (frame - 21) / 5));
      const easeDrop = 1 - Math.pow(1 - drop, 3);
      const fade = frame > 43 ? Math.max(0, (58 - frame) / 15) : 1;
      const [gx, gy, gw, gh] = BLADE_RECTS[1];
      const dh = 278;
      const dw = (dh * gw) / gh;
      const topY = -430 + easeDrop * 168;
      ctx.save();
      ctx.globalAlpha *= fade;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(blades, gx, gy, gw, gh, cx - dw * 0.5, topY, dw, dh);
      ctx.restore();
    }

    // 4. 剑尖触地瞬间星辉大爆裂 (25..42)
    if (frame >= 25 && frame <= 42) {
      const bp = (frame - 25) / 17;
      drawVfxSprite(ctx, 3, cx, -32, 180 + bp * 150, 180 + bp * 150, (1 - bp) * 0.98, bp * 0.6, true);
    }
    return true;
  }

  return false;
}

/** 渲染常态二技能·裂空剑气手绘飞行道具 */
export function drawSwordQiProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  sx: number,
  groundY: number,
  worldFrame: number
): void {
  const sy = groundY - fromFp(p.y) - fromFp(p.height) * 0.5;
  const blades = getBladesImg();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(p.facing, 1);
  const pulse = 1 + Math.sin(worldFrame * 0.38) * 0.06;
  if (blades) {
    const [bx, by, bw, bh] = BLADE_RECTS[2];
    const dw = 128 * pulse;
    const dh = (dw * bh) / bw;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(blades, bx, by, bw, bh, -dw * 0.56, -dh * 0.5, dw, dh);
    // 叠加一层柔和手绘剑气外辉
    drawVfxSprite(ctx, 0, 8, 0, 120 * pulse, 120 * pulse, 0.55, 0, true);
  }
  ctx.restore();
}

/**
 * 渲染御剑奥义·四剑诛仙阵（手绘八卦法阵 + 4 柄手绘青金灵剑轮流疾驰飞斩 + 手绘星辉爆裂！）
 */
export function drawCkSwordArray(
  ctx: CanvasRenderingContext2D,
  f: FighterEntity,
  camX: number,
  groundBaseY: number,
  worldFrame: number,
  interp = 1
): void {
  const ck = f.ck;
  if (!ck || ck.arrayFrames <= 0) return;

  const sx = fromFp(ck.arrayX) - camX;
  const sy = groundBaseY + fromFp(ck.arrayZ);
  const fade = Math.min(1, ck.arrayFrames / 18);
  const t = worldFrame + interp;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.globalAlpha *= fade;

  // 1. 地面大型手绘青金八卦剑阵（2.5D 透视缓缓旋转）
  ctx.save();
  ctx.scale(1, 0.31);
  drawVfxSprite(ctx, 2, 0, 0, 290, 290, 0.88, t * 0.025, true);
  ctx.restore();

  // 2. 四把手绘精致灵剑悬列四方，轮流疾驰穿梭斩击阵心！
  const slashAge = 22 - ck.arrayTickFrames;
  for (let i = 0; i < 4; i++) {
    const baseAng = t * 0.052 + (i * Math.PI) / 2;
    const hoverX = Math.cos(baseAng) * 114;
    const hoverY = -108 + Math.sin(baseAng) * 28 + Math.sin(t * 0.15 + i) * 6;
    const isStriking = i === ck.arraySwordIdx && slashAge >= 0 && slashAge <= 11;

    if (isStriking) {
      const u = Math.min(1, slashAge / 6);
      const easeU = 1 - Math.pow(1 - u, 2);
      const tx = -hoverX * 0.65;
      const ty = -48;
      const curX = hoverX + (tx - hoverX) * easeU;
      const curY = hoverY + (ty - hoverY) * easeU;
      const aim = Math.atan2(ty - hoverY, tx - hoverX);

      // 斩击瞬间手绘剑弧与阵心星辉爆裂
      drawVfxSprite(ctx, 0, curX, curY, 128, 128, (1 - slashAge / 12) * 0.9, aim, true);
      if (slashAge >= 3 && slashAge <= 11) {
        const bp = (slashAge - 3) / 8;
        drawVfxSprite(ctx, 3, 0, -52, 90 + bp * 75, 90 + bp * 75, (1 - bp) * 0.82, bp * 0.5, true);
      }
      drawPaintedSpiritSword(ctx, curX, curY, aim, 98, 1);
    } else {
      const aimCenter = Math.atan2(-48 - hoverY, -hoverX);
      drawPaintedSpiritSword(ctx, hoverX, hoverY, aimCenter, 86, 0.95);
    }
  }

  ctx.restore();
}
