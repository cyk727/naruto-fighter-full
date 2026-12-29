import { GOUDIE_ADULT_CONFIG } from '../../content/fighters/goudieAdult';
import {huskyStride,handoff} from './goudieMotion';
import { drawingFrame } from '../../content/attackTempo';
import { fromFp } from '../../core/constants';
import type { FighterEntity, MoveDef } from '../../core/types';
import { isMobileDevice, type Atlas } from '../actors';
import { skillTransition } from '../skillTransition';
import { joinStride, stridePhase, weightShift } from '../stride';

type RectPivot = readonly [sx: number, sy: number, w: number, h: number, pivot: number];
type Rect = readonly [sx: number, sy: number, w: number, h: number];

/**
 * 狗爹（成年）基础 16 帧（public/assets/GOUDIE_ADULT.png，1024x1024 RGBA PNG）
 * - 0..3:  基础跑动步态
 * - 4..7:  战斗待机(4) / A1上撩斩(5) / A2下劈斩(6) / A3疾风前刺(7)
 * - 8..11: A4急速连斩(8) / A5交叉十字斩(9) / 1技折返高速冲刺(10) / 2技狂岚乱舞腾跃斩(11)
 * - 12..15: 奥义绕敌画圈疾驰(12) / 受击(13) / 倒地(14) / 胜利(15)
 */
export const GDA_FRAMES: readonly RectPivot[] = [
  [38, 32, 182, 207, 0],
  [285, 29, 187, 210, -5],
  [549, 29, 176, 209, 6],
  [790, 38, 201, 198, 17],
  [38, 279, 160, 219, -8],
  [289, 282, 194, 216, 14],
  [548, 281, 160, 217, -2],
  [789, 301, 224, 196, 38],
  [39, 547, 175, 207, 6],
  [267, 542, 207, 212, -18],
  [542, 567, 198, 179, 28],
  [783, 539, 200, 215, -24],
  [27, 817, 189, 185, 24],
  [303, 799, 170, 213, 2],
  [526, 933, 229, 75, 13],
  [820, 785, 158, 227, -2],
];

/**
 * 狗爹（成年）扩展 16 帧过渡与技能帧（public/assets/GOUDIE_ADULT_FLOW.png，索引 16..31）
 * - 16..19: 额外跑动过渡帧（合成 8 帧顺滑步态；加载专属跑动图集后自动升级为多帧丝滑步态）
 * - 20..23: A1低蹲蓄力(20) / A1上撩高收势(21) / A2下劈低收势(22) / A3突刺蓄势(23)
 * - 24..27: A4连斩二段(24) / A5十字斩收胸蓄力(25) / 1技急停折返蹬步(26) / 1技折返回钩收刀(27)
 * - 28..31: 2技乱舞转身回旋斩(28) / 2技乱舞低伏斜斩(29) / 奥义画圈收尾定格(30) / 单膝起身(31)
 */
export const GDA_FLOW_FRAMES: readonly RectPivot[] = [
  [35, 76, 171, 163, -5],
  [287, 30, 184, 209, -4],
  [549, 30, 175, 208, 6],
  [790, 39, 200, 180, -6],
  [27, 305, 195, 193, -2],
  [289, 271, 190, 227, 12],
  [549, 330, 193, 167, 8],
  [789, 302, 224, 195, 38],
  [26, 547, 157, 207, -16],
  [283, 554, 187, 200, -12],
  [535, 573, 195, 177, 10],
  [805, 550, 205, 203, 20],
  [20, 801, 213, 206, 11],
  [297, 827, 193, 180, 5],
  [546, 824, 217, 184, 29],
  [799, 824, 168, 182, -2],
];

/** 可选专属丝滑跑动图集（public/assets/GOUDIE_ADULT_RUN.png，索引 32..47） */
export let GDA_RUN_FRAMES: readonly RectPivot[] = [];
export let GDA_RUN_CYCLE: readonly number[] = [0, 17, 2, 19, 0, 17, 2, 3];

// 手绘苍狼刀影光效图集（GOUDIE_ADULT_VFX.png，1024x1024 2x2 透明发光通道 PNG）
const VFX_RECTS: readonly Rect[] = [
  [0, 0, 512, 512],     // 0: 苍金弯刀斩弧
  [512, 0, 512, 512],   // 1: 十字交叉 X 斩爆裂
  [0, 512, 512, 512],   // 2: 狂岚乱舞全方位刃网
  [512, 512, 512, 512], // 3: 绕敌绝影多层同心刃环
];

let vfxImg: HTMLImageElement | undefined;
function getVfxImg(): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  if (!vfxImg) {
    vfxImg = new Image();
    vfxImg.decoding = 'async';
    vfxImg.src = '/assets/GOUDIE_ADULT_VFX.png';
  }
  return vfxImg.complete && vfxImg.naturalWidth ? vfxImg : undefined;
}

export function warmGoudieAdultVfx(): void {
  getVfxImg();
}

type Key = [frame: number, pose: number, forward: number, lift: number, tilt: number, height: number];
type Tracks = Partial<Record<MoveDef['id'], Key[]>>;

const rest: Key = [0, 4, 0, 0, 0, 1];
const flowFallback = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 4];

/**
 * 32 帧全衔接动作曲线（全部整数帧键确保 120Hz 亚帧插值严格单调！）
 */
const gdaTracks: Tracks = {
  // ① 上撩斩（↑）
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
  // ② 下劈斩（↓）
  A2: [
    [0, 21, 3, 2, 2, 1.01],
    [2, 6, -3, 3, -5, 1.02],
    [5, 6, 8, 2, 5, 1],
    [7, 7, 11, 1, 7, 0.98],
    [9, 22, 11, 0, 8, 0.94],
    [13, 22, 6, 0, 4, 0.97],
    [15, 20, 2, 0, 1, .98],
    [17, 4, 0, 0, 0, 1],
  ],
  // ③ 疾风前刺（→）
  A3: [
    [0, 22, 4, 0, 3, 0.96],
    [2, 25, -5, 0, -6, 0.95],
    [4, 8, 6, 1, 2, .99],
    [5, 7, 14, 2, 7, 1.01],
    [10, 23, 13, 1, 6, 1.0],
    [15, 20, 5, 0, 2, 0.98],
    [17, 31, 2, 0, 1, .99],
    [19, 4, 0, 0, 0, 1],
  ],
  // ④ 急速连斩（≡，两段高频连击）
  A4: [
    [0, 20, 2, 0, 1, 0.98],
    [3, 25, -3, 0, -4, 0.96],
    [5, 8, 10, 2, 5, 1.01],
    [8, 24, 12, 3, 6, 1.02],
    [10, 8, 13, 3, 7, 1.02],
    [13, 24, 11, 4, 5, 1.02],
    [18, 25, 5, 1, 2, 0.98],
    [22, 4, 0, 0, 0, 1],
  ],
  // ⑤ 交叉十字斩（×）
  A5: [
    [0, 24, 4, 1, 2, 0.99],
    [3, 25, -5, 0, -6, 0.94],
    [7, 9, 13, 7, 4, 1.04],
    [12, 9, 14, 9, 3, 1.04],
    [16, 29, 8, 2, 4, 0.97],
    [21, 20, 3, 0, 1, 0.99],
    [25, 4, 0, 0, 0, 1],
  ],
  // 1技能·折返突袭（先向前冲锋，后回来）
  SKILL1: [
    [0, 20, -3, 0, -5, 0.94],
    [3, 10, 12, 3, 10, 0.98],
    [8, 10, 16, 4, 11, 0.98],
    [12, 26, 12, 1, 6, 0.94],
    [14, 16, 2, 0, -3, 0.96],
    [16, 27, -10, 3, -9, 1.01],
    [21, 27, -12, 2, -8, 1.0],
    [24, 29, -4, 0, -2, 0.97],
    [26, 20, -1, 0, 0, .99],
    [27, 4, 0, 0, 0, 1],
  ],
  // 2技能·狂岚乱舞（向前冲锋，后乱舞）
  SKILL2: [
    [0, 20, -4, 0, -6, 0.94],
    [3, 10, 14, 3, 10, 0.99],
    [8, 10, 16, 4, 9, 1.0],
    [12, 11, 10, 10, 6, 1.04],
    [16, 28, 12, 7, -5, 1.02],
    [20, 29, 14, 3, 8, 0.97],
    [24, 9, 16, 9, 5, 1.05],
    [28, 30, 10, 1, 4, 0.96],
    [30, 20, 3, 0, 1, .98],
    [31, 4, 0, 0, 0, 1],
  ],
  // 3技能（奥义）·绕敌绝影阵（以敌人为中心，画圈）
  ULTIMATE: [
    [0, 25, -3, 0, -5, 0.95],
    [4, 26, -6, 0, -8, 0.92],
    [8, 12, 14, 4, 12, 0.99],
    [24, 12, 14, 5, 12, 1.0],
    [41, 12, 12, 4, 10, 0.99],
    [42, 30, 10, 1, 6, 0.95],
    [48, 30, 8, 0, 4, 0.96],
    [52, 20, 3, 0, 1, 0.99],
    [55, 4, 0, 0, 0, 1],
  ],
};

/** 单调三次 Hermite 插值（严格单调、120Hz 丝滑零过冲） */
export function sampleGdaMotion(move: MoveDef['id'], t: number) {
  const keys = gdaTracks[move] ?? [rest];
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
  flipY = false,
  flipX = false
): void {
  const sheet = getVfxImg();
  if (!sheet || alpha <= 0.01) return;
  const [sx, sy, sw, sh] = VFX_RECTS[idx];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (flipX || flipY) ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';
  ctx.drawImage(sheet, sx, sy, sw, sh, -w * 0.5, -h * 0.5, w, h);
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
 * 狗爹（成年）120Hz 丝滑渲染入口
 */
export function drawGoudieAdult(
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
  warmGoudieAdultVfx();

  const t = f.stateFrame;
  const tFrac = drawingFrame(m, Math.max(0, t - 1 + interp));
  const tPose = Math.floor(tFrac + 0.5);
  const timeFrac = time > 0 ? Math.max(0, time - 1 + interp) : time;

  // 奥义绕敌画圈期间（第 8~41 帧），本体化作残影在世界坐标绕敌高速疾驰（由 drawGoudieAdultUltOverlay 渲染），原位不重复绘制！
  if (f.state === 'ATTACK' && m?.id === 'ULTIMATE' && tFrac >= 8 && tFrac < 42) {
    return;
  }

  const hasRunSheet = Boolean(run?.image.width && GDA_RUN_FRAMES.length >= 16);

  let pose = 4;
  let x = 0;
  let lift = 0;
  let tilt = 0;
  let height = 1;

  if (m && f.state === 'ATTACK') {
    ({ pose, x, lift, tilt, height } = sampleGdaMotion(m.id, tFrac));
  } else if (f.state === 'MOVE') {
    const phase = stridePhase(f, interp);
    if (hasRunSheet) {
      const stepIdx = Math.floor(phase * GDA_RUN_CYCLE.length) % GDA_RUN_CYCLE.length;
      pose = GDA_RUN_CYCLE[stepIdx];
      const cellH = pose >= 32 ? GDA_RUN_FRAMES[pose - 32][3] : GDA_FRAMES[pose][3];
      const flightClearance = Math.max(0, 210 - cellH) * 0.6 * 0.5;
      const bounce = 1 - Math.cos(phase * 4 * Math.PI);
      lift = 0.6 + flightClearance + 1.8 * bounce;
      x = weightShift(phase, 0, 1.2, 0, -1.2);
      tilt = 1.4 - 0.7 * Math.cos(phase * 4 * Math.PI);
      height = 1 - 0.008 * Math.cos(phase * 4 * Math.PI);
    } else {
      ({pose,x,lift,tilt,height}=huskyStride(phase,false));
    }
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

  // 每逻辑帧阻尼 + 120Hz 亚帧单调插值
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
    if (id >= 32 && hasRunSheet) return GDA_RUN_FRAMES[id - 32];
    if (id >= 16 && id < 32 && flow?.image.width) return GDA_FLOW_FRAMES[id - 16];
    const fb = id >= 32 ? (id - 32) % 4 : id >= 16 ? flowFallback[id - 16] : id;
    return GDA_FRAMES[fb] ?? GDA_FRAMES[4];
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

  const useRun = pose >= 32 && hasRunSheet;
  const useFlow = !useRun && pose >= 16 && pose < 32 && Boolean(flow?.image.width);
  if (pose >= 32 && !useRun) pose = (pose - 32) % 4;
  else if (pose >= 16 && pose < 32 && !useFlow) pose = flowFallback[pose - 16];
  const rect = useRun
    ? GDA_RUN_FRAMES[pose - 32]
    : useFlow
      ? GDA_FLOW_FRAMES[pose - 16]
      : GDA_FRAMES[pose];
  const [sx, sy, w, h, footPivot] = rect;
  const { image, ratio } = useRun ? run! : useFlow ? flow! : base;
  const pad = Math.min(3, sx, sy, image.width / ratio - sx - w, image.height / ratio - sy - h);
  const dw = (w + pad * 2) * scale;
  const dh = (h + pad * 2) * scale;

  c.save();

  // 1 技折返冲刺时叠加一抹苍蓝高速残影，突出折返瞬移感
  if (m?.id === 'SKILL1' && f.state === 'ATTACK' && ((tFrac >= 3 && tFrac <= 12) || (tFrac >= 15 && tFrac <= 23))) {
    const dir = tFrac < 14 ? -1 : 1;
    c.save();
    c.globalAlpha *= 0.14 * Math.sin(Math.PI * (tFrac < 14 ? (tFrac-3)/9 : (tFrac-15)/8));
    c.translate(x + footPivot * scale + dir * 16, -lift);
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
  }

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = isMobileDevice ? 'low' : 'high';
  c.translate(x + footPivot * scale, -lift);
  c.scale(1 / Math.sqrt(height), height);
  c.translate(0, -dh * 0.5);
  c.rotate((tilt * Math.PI) / 180);
  if (!isMobileDevice && f.state === 'IDLE') {
    c.shadowColor = 'rgba(30, 64, 175, 0.55)';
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
}

/**
 * 狗爹（成年）招式手绘光效（100% 消费生图手绘光效图集）
 */
export function drawGoudieAdultMoveVisual(
  ctx: CanvasRenderingContext2D,
  style: string,
  frame: number,
  moveId: string
): boolean {
  // 平A ①上撩 ↑ / ②下劈 ↓ / ③前刺 → / ④急速连斩 ≡
  if (style === 'GDA_SLASH') {
    if (moveId === 'A1' && frame >= 3 && frame <= 11) {
      const p = (frame - 3) / 8;
      drawVfxSprite(ctx, 0, 56 + p * 12, -74 - p * 12, 134, 134, Math.sin(p * Math.PI) * 0.96, -0.75 + p * 0.45);
    } else if (moveId === 'A2' && frame >= 4 && frame <= 12) {
      const p = (frame - 4) / 8;
      drawVfxSprite(ctx, 0, 60 + p * 10, -56 + p * 16, 140, 140, Math.sin(p * Math.PI) * 0.96, -0.25 + p * 0.65, true);
    } else if (moveId === 'A3' && frame >= 4 && frame <= 13) {
      const p = (frame - 4) / 9;
      // 水平疾风前刺光刃
      drawVfxSprite(ctx, 0, 74 + p * 26, -64, 178, 86, Math.sin(p * Math.PI) * 0.98, 0.04);
    } else if (moveId === 'A4' && frame >= 4 && frame <= 16) {
      // 急速多段连斩（上下错位双刀弧）
      if (frame <= 11) {
        const p1 = (frame - 4) / 7;
        drawVfxSprite(ctx, 0, 62 + p1 * 16, -72, 132, 110, Math.sin(p1 * Math.PI) * 0.92, -0.35 + p1 * 0.35);
      }
      if (frame >= 8 && frame <= 16) {
        const p2 = (frame - 8) / 8;
        drawVfxSprite(ctx, 0, 68 + p2 * 18, -56, 144, 118, Math.sin(p2 * Math.PI) * 0.96, 0.35 - p2 * 0.4, true);
      }
    }
    return true;
  }

  // 平A ⑤：交叉十字斩（×）
  if (style === 'GDA_CROSS') {
    if (frame >= 6 && frame <= 18) {
      const p = (frame - 6) / 12;
      const alpha = Math.sin(Math.min(1, p * 1.1) * Math.PI);
      const size = 148 + p * 56;
      drawVfxSprite(ctx, 1, 70 + p * 12, -68, size, size, alpha * 0.98, p * 0.12);
    }
    return true;
  }

  // 1技能·折返突袭（先向前冲锋，后回来）
  if (style === 'GDA_RETURN_DASH') {
    // 去程前冲刀弧
    if (frame >= 3 && frame <= 14) {
      const p = (frame - 3) / 11;
      drawVfxSprite(ctx, 0, 62 + p * 24, -64, 185, 132, Math.sin(p * Math.PI) * 0.98, 0.08);
    }
    // 折返瞬间闪光十字节点
    if (frame >= 12 && frame <= 18) {
      const tp = (frame - 12) / 6;
      drawVfxSprite(ctx, 1, 46, -64, 96 + tp * 48, 96 + tp * 48, (1 - tp) * 0.85, tp * 0.4);
    }
    // 回程折返倒钩刀弧
    if (frame >= 15 && frame <= 26) {
      const p = (frame - 15) / 11;
      drawVfxSprite(ctx, 0, 56 - p * 18, -66, 190, 140, Math.sin(p * Math.PI) * 0.98, -0.18, true, true);
    }
    return true;
  }

  // 2技能·狂岚乱舞（向前冲锋，后乱舞）
  if (style === 'GDA_FLURRY') {
    // 前冲切入斩弧
    if (frame >= 3 && frame <= 12) {
      const p = (frame - 3) / 9;
      drawVfxSprite(ctx, 0, 64 + p * 20, -64, 176, 128, Math.sin(p * Math.PI) * 0.96, 0.12);
    }
    // 全方位狂岚乱舞刃网（多层旋转交错！）
    if (frame >= 11 && frame <= 29) {
      const p = (frame - 11) / 18;
      const fade = frame < 14 ? (frame - 11) / 3 : frame > 24 ? Math.max(0, (29 - frame) / 5) : 1;
      const size = 185 + Math.sin(p * Math.PI) * 46;
      drawVfxSprite(ctx, 2, 62, -66, size, size, fade * 0.96, frame * 0.34);
      drawVfxSprite(ctx, 2, 64, -66, size * 0.84, size * 0.84, fade * 0.72, -frame * 0.46, true);
      // 每段乱舞随机方位追加亮刃弧
      drawVfxSprite(ctx, 0, 64 + Math.cos(frame * 1.9) * 20, -66 + Math.sin(frame * 2.3) * 18, 142, 126, fade * 0.82, frame * 1.15);
    }
    // 乱舞终结十字重爆
    if (frame >= 23 && frame <= 32) {
      const p = (frame - 23) / 9;
      drawVfxSprite(ctx, 1, 72, -68, 165 + p * 54, 165 + p * 54, (1 - p) * 0.98, p * 0.2);
    }
    return true;
  }

  // 奥义由世界坐标 drawGoudieAdultUltOverlay 专属渲染
  if (style === 'GDA_CIRCLE_ULT') {
    return true;
  }

  return false;
}

/**
 * 渲染狗爹（成年）奥义·绕敌绝影阵（世界坐标：以敌人为中心高速画圈 + 本体与残影绕敌飞驰 + 终结十字爆环！）
 */
export function drawGoudieAdultUltOverlay(
  ctx: CanvasRenderingContext2D,
  f: FighterEntity,
  base: Atlas,
  camX: number,
  groundBaseY: number,
  interp = 1
): void {
  const ga = f.goudieAdult;
  if (!ga || f.state !== 'ATTACK' || f.currentMove !== 'ULTIMATE') return;

  const frame = drawingFrame(GOUDIE_ADULT_CONFIG.moves.ULTIMATE, Math.max(0, f.stateFrame - 1 + interp));
  const cx = fromFp(ga.ultCenterX) - camX;
  const cy = groundBaseY + fromFp(ga.ultCenterZ);

  ctx.save();
  ctx.translate(cx, cy);

  // 1. 地面与中空多层同心高速旋转刃环（第 6~54 帧，“以敌人为中心，画圈”）
  if (frame >= 6 && frame <= 54) {
    const ramp = Math.min(1, (frame - 6) / 6);
    const fade = frame > 43 ? Math.max(0, (54 - frame) / 11) : 1;
    const alpha = ramp * fade;
    // 随时间不断收紧画圈半径，压迫感拉满！
    const shrink = frame < 42 ? 1.08 - ((frame - 6) / 36) * 0.28 : 0.8 + ((frame - 42) / 12) * 0.45;

    // 底层贴地大型苍金同心圆阵
    ctx.save();
    ctx.translate(0, -10);
    ctx.scale(1, 0.34);
    drawVfxSprite(ctx, 3, 0, 0, 340 * shrink, 340 * shrink, alpha * 0.96, frame * 0.14);
    drawVfxSprite(ctx, 3, 0, 0, 255 * shrink, 255 * shrink, alpha * 0.78, -frame * 0.21);
    ctx.restore();

    // 中层环身立体斜倾刃环（包夹敌人全身）
    ctx.save();
    ctx.translate(0, -56);
    ctx.scale(1, 0.38);
    drawVfxSprite(ctx, 3, 0, 0, 300 * shrink, 300 * shrink, alpha * 0.9, frame * 0.24);
    ctx.restore();

    // 每次命中瞬间在圆心追加一道锐利弯刀斩弧
    const pulse = (frame - 10) % 6;
    if (frame >= 10 && frame <= 40 && pulse >= 0 && pulse <= 4) {
      const sp = pulse / 4;
      drawVfxSprite(ctx, 0, Math.cos(frame * 1.4) * 26, -58 + Math.sin(frame * 1.7) * 14, 185, 130, (1 - sp) * 0.88, frame * 0.9);
    }
  }

  // 2. 狗爹（成年）本体 + 单道淡影高速绕敌椭圆画圈飞驰！（第 8~42 帧）
  if (frame >= 8 && frame < 42 && base.image.width) {
    const p = (frame - 8) / 34;
    const rx = 138 - p * 44;
    const ry = 42 - p * 12;
    const [sx, sy, sw, sh] = GDA_FRAMES[12];
    const scale = 0.58;
    const dw = sw * scale;
    const dh = sh * scale;

    // One silhouette and a tapered orbit trail keep the strike readable.
    for (let trail = 1; trail >= 0; trail--) {
      const tp = Math.max(0, p - trail * 0.011);
      const ang = (tp - .055 * Math.sin(tp * Math.PI * 2)) * Math.PI * 3;
      const ox = Math.cos(ang) * rx;
      const oy = Math.sin(ang) * ry;
      const tangentX = -Math.sin(ang);
      const faceDir = tangentX >= 0 ? 1 : -1;
      const depthScale = 0.88 + Math.sin(ang) * 0.14;
      const alpha = trail === 0 ? 0.98 : 0.16 * Math.sin(Math.PI*p);

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(faceDir * depthScale, depthScale);
      ctx.globalAlpha *= alpha;
      if (trail > 0) ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        base.image,
        sx * base.ratio,
        sy * base.ratio,
        sw * base.ratio,
        sh * base.ratio,
        -dw * 0.5,
        -dh,
        dw,
        dh
      );
      ctx.restore();
    }
  }

  // 3. 终结技：全部同心圆环向圆心坍缩，爆发巨型苍金十字爆环！（第 41~58 帧）
  if (frame >= 41 && frame <= 58) {
    const bp = (frame - 41) / 17;
    const fade = Math.sin(Math.min(1, bp * 1.15) * Math.PI);
    drawVfxSprite(ctx, 1, 0, -64, 210 + bp * 155, 210 + bp * 155, fade * 0.98, bp * 0.18);
    drawVfxSprite(ctx, 2, 0, -62, 180 + bp * 120, 180 + bp * 120, (1 - bp) * 0.9, -bp * 0.8);
  }

  ctx.restore();
}
