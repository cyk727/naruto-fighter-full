import {backdrop,warmArena} from './arenaArt';
warmArena();
import { isMobileDevice } from './actors';
import { paintGarden } from './garden';

interface StageGradientSet {
  thunderSky: CanvasGradient;
  thunderFloor: CanvasGradient;
  thunderOrb: CanvasGradient;
  kunWall: CanvasGradient;
  kunCourt: CanvasGradient;
  snowSky: CanvasGradient;
  snowAurora: CanvasGradient;
  snowFloor: CanvasGradient;
}

const stageGradCache = new WeakMap<CanvasRenderingContext2D, StageGradientSet>();

function getStageGrads(c: CanvasRenderingContext2D): StageGradientSet {
  const cached = stageGradCache.get(c);
  if (cached) return cached;

  const thunderSky = c.createLinearGradient(0, -16, 0, 260);
  thunderSky.addColorStop(0, '#050816');
  thunderSky.addColorStop(0.5, '#111b3b');
  thunderSky.addColorStop(1, '#1e3059');

  const thunderFloor = c.createLinearGradient(0, 250, 0, 556);
  thunderFloor.addColorStop(0, '#16213a');
  thunderFloor.addColorStop(0.55, '#0f172a');
  thunderFloor.addColorStop(1, '#070b17');

  const thunderOrb = c.createRadialGradient(490, 68, 2, 490, 68, 24);
  thunderOrb.addColorStop(0, '#e0f2fe');
  thunderOrb.addColorStop(0.45, 'rgba(56, 189, 248, 0.75)');
  thunderOrb.addColorStop(1, 'rgba(56, 189, 248, 0)');

  const kunWall = c.createLinearGradient(0, -16, 0, 252);
  kunWall.addColorStop(0, '#090914');
  kunWall.addColorStop(0.6, '#1a1432');
  kunWall.addColorStop(1, '#2a1d44');

  const kunCourt = c.createLinearGradient(0, 250, 0, 556);
  kunCourt.addColorStop(0, '#9a5a28');
  kunCourt.addColorStop(0.5, '#b87338');
  kunCourt.addColorStop(1, '#7c431b');

  const snowSky = c.createLinearGradient(0, -16, 0, 255);
  snowSky.addColorStop(0, '#071426');
  snowSky.addColorStop(0.55, '#0e2948');
  snowSky.addColorStop(1, '#1d466d');

  const snowAurora = c.createLinearGradient(100, 30, 860, 120);
  snowAurora.addColorStop(0, 'rgba(52, 211, 153, 0)');
  snowAurora.addColorStop(0.35, 'rgba(52, 211, 153, 0.2)');
  snowAurora.addColorStop(0.65, 'rgba(56, 189, 248, 0.22)');
  snowAurora.addColorStop(1, 'rgba(56, 189, 248, 0)');

  const snowFloor = c.createLinearGradient(0, 250, 0, 556);
  snowFloor.addColorStop(0, '#cfe8f9');
  snowFloor.addColorStop(0.28, '#9ec5e2');
  snowFloor.addColorStop(1, '#5882a6');

  const set: StageGradientSet = {
    thunderSky,
    thunderFloor,
    thunderOrb,
    kunWall,
    kunCourt,
    snowSky,
    snowAurora,
    snowFloor,
  };
  stageGradCache.set(c, set);
  return set;
}

export type StageId = 'MOON_GARDEN' | 'THUNDER_PALACE' | 'KUN_COURT' | 'SNOW_FOREST';
export type StageChoice = StageId | 'HOME' | 'RANDOM';

export interface StageDef {
  id: StageId;
  name: string;
  shortName: string;
  homeTag: string;
  accent: string;
}

export const STAGE_LIST: readonly StageDef[] = [
  {
    id: 'MOON_GARDEN',
    name: '月夜枫庭',
    shortName: '月夜枫庭',
    homeTag: '拾柒 / 奶蛙 / 薄荷主场',
    accent: '#fb923c',
  },
  {
    id: 'THUNDER_PALACE',
    name: '雷云紫禁之巅',
    shortName: '紫禁雷巅',
    homeTag: '牢大专属主场',
    accent: '#38bdf8',
  },
  {
    id: 'KUN_COURT',
    name: '聚光街头球馆',
    shortName: '街头球馆',
    homeTag: '小黑子专属主场',
    accent: '#facc15',
  },
  {
    id: 'SNOW_FOREST',
    name: '雪夜松林狗窝',
    shortName: '雪夜松林',
    homeTag: '狗家兄弟专属主场',
    accent: '#67e8f9',
  },
];

export const STAGE_CHOICE_ORDER: readonly StageChoice[] = [
  'HOME',
  'MOON_GARDEN',
  'THUNDER_PALACE',
  'KUN_COURT',
  'SNOW_FOREST',
  'RANDOM',
];

const STAGE_MAP = new Map<StageId, StageDef>(STAGE_LIST.map((s) => [s.id, s]));

export function isStageId(v: unknown): v is StageId {
  return typeof v === 'string' && STAGE_MAP.has(v as StageId);
}

export function getStageDef(id: StageId): StageDef {
  return STAGE_MAP.get(id) ?? STAGE_LIST[0];
}

export function getHomeStageForFighter(ninjaId: string): StageId {
  if (ninjaId === 'sikong_thunder') return 'THUNDER_PALACE';
  if (ninjaId === 'xiaoheizi_kun') return 'KUN_COURT';
  if (
    ninjaId === 'goudie_puppy' ||
    ninjaId === 'waigua_puppy' ||
    ninjaId === 'wanzi_puppy' ||
    ninjaId === 'haha_puppy' ||
    ninjaId === 'gouye_puppy' ||
    ninjaId === 'goujun_bear'
  ) {
    return 'SNOW_FOREST';
  }
  return 'MOON_GARDEN';
}

export function resolveStageId(choice: StageChoice, p1NinjaId: string, seed = 0): StageId {
  if (choice === 'HOME') return getHomeStageForFighter(p1NinjaId);
  if (choice === 'RANDOM') {
    const idx = Math.abs(Math.trunc(seed)) % STAGE_LIST.length;
    return STAGE_LIST[idx].id;
  }
  return choice;
}

export function getStageChoiceLabel(choice: StageChoice, p1NinjaId: string): string {
  if (choice === 'HOME') return `主场·${getStageDef(getHomeStageForFighter(p1NinjaId)).shortName}`;
  if (choice === 'RANDOM') return '地图·随机抽图';
  return `地图·${getStageDef(choice).shortName}`;
}

const still = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

/**
 * 4 大主题决斗场统一渲染入口（全 120Hz 连续时间驱动，场地按需加载，未就绪时使用原有绘制）
 */
export function paintStage(
  c: CanvasRenderingContext2D,
  stageId: StageId,
  camera: number,
  frame: number
): void {
  if(backdrop(c,stageId,camera,still.matches?0:frame/60))return;
  if (stageId === 'MOON_GARDEN') {
    paintGarden(c, camera, frame);
    return;
  }
  const t = still.matches ? 0 : frame / 60;
  if (stageId === 'THUNDER_PALACE') {
    paintThunderPalace(c, camera, t);
  } else if (stageId === 'KUN_COURT') {
    paintKunCourt(c, camera, t);
  } else {
    paintSnowForest(c, camera, t);
  }
}

/** 地图 2：雷云紫禁之巅（牢大主场） */
function paintThunderPalace(c: CanvasRenderingContext2D, camera: number, t: number): void {
  c.save();
  const par = (camera - 220) * 0.14;

  // 1. 雷暴夜空渐变 + 间歇雷云闪光（静态渐变预缓存，移动端零每帧径向渐变分配）
  const grads = getStageGrads(c);
  const flash = Math.pow(Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 7.3)), 8) * 0.45;
  c.fillStyle = grads.thunderSky;
  c.fillRect(-16, -16, 992, 280);

  if (flash > 0.02) {
    c.fillStyle = `rgba(125, 211, 252, ${flash.toFixed(3)})`;
    c.fillRect(-16, -16, 992, 280);
  }

  // 翻涌雷云层
  if (isMobileDevice) {
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 290 + t * 10 - par * 0.4) % 1180) - 90;
      const cy = 44 + (i % 2) * 32;
      c.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.11)' : 'rgba(99, 102, 241, 0.1)';
      c.beginPath();
      c.ellipse(cx, cy, 130, 46, 0, 0, Math.PI * 2);
      c.fill();
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const cx = ((i * 175 + t * 10 - par * 0.4) % 1180) - 90;
      const cy = 42 + (i % 3) * 28;
      const grad = c.createRadialGradient(cx, cy, 12, cx, cy, 115);
      grad.addColorStop(0, i % 2 === 0 ? 'rgba(56, 189, 248, 0.16)' : 'rgba(99, 102, 241, 0.14)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      c.fillStyle = grad;
      c.beginPath();
      c.ellipse(cx, cy, 130, 48, 0, 0, Math.PI * 2);
      c.fill();
    }
  }

  // 远景天际分叉闪电
  if (flash > 0.12) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const bx = 260 + ((Math.floor(t * 1.4) * 233) % 480) - par * 0.5;
    c.strokeStyle = 'rgba(186, 230, 253, 0.9)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(bx, 0);
    c.lineTo(bx - 18, 56);
    c.lineTo(bx + 14, 108);
    c.lineTo(bx - 12, 168);
    c.lineTo(bx + 8, 228);
    c.stroke();
    c.restore();
  }

  // 2. 紫禁城重檐金瓦大殿剪影
  c.save();
  c.translate(-par * 0.7, 0);
  // 主殿底座与红墙
  c.fillStyle = '#251526';
  c.fillRect(180, 155, 620, 96);
  c.fillStyle = '#5c1d24';
  c.fillRect(210, 168, 560, 82);
  // 朱红廊柱
  c.fillStyle = '#7f1d1d';
  for (let i = 0; i < 8; i++) {
    c.fillRect(236 + i * 72, 168, 12, 82);
  }
  // 双层飞檐琉璃瓦顶
  const drawRoof = (cx: number, y: number, w: number, h: number) => {
    c.fillStyle = '#1b2440';
    c.beginPath();
    c.moveTo(cx - w / 2 - 22, y + h);
    c.quadraticCurveTo(cx - w * 0.3, y + h * 0.6, cx - w * 0.28, y);
    c.lineTo(cx + w * 0.28, y);
    c.quadraticCurveTo(cx + w * 0.3, y + h * 0.6, cx + w / 2 + 22, y + h);
    c.closePath();
    c.fill();
    c.strokeStyle = '#fbbf24';
    c.lineWidth = 2.5;
    c.stroke();
  };
  drawRoof(490, 118, 590, 52);
  drawRoof(490, 74, 380, 44);
  // 殿顶雷光宝珠
  c.fillStyle = grads.thunderOrb;
  c.beginPath();
  c.arc(490, 68, 24, 0, Math.PI * 2);
  c.fill();

  // 汉白玉栏杆带
  c.fillStyle = '#334155';
  c.fillRect(-120, 238, 1240, 14);
  c.fillStyle = '#64748b';
  for (let x = -100; x < 1120; x += 48) {
    c.fillRect(x, 226, 8, 24);
  }
  c.restore();

  // 3. 2.5D 雨湿青石玉台地面（含雷电反光）
  c.fillStyle = grads.thunderFloor;
  c.fillRect(-16, 250, 992, 306);

  // 透视石砖纹路
  c.strokeStyle = 'rgba(125, 211, 252, 0.14)';
  c.lineWidth = 1.2;
  for (let row = 0; row < 6; row++) {
    const y = 250 + row * 52;
    c.beginPath();
    c.moveTo(-16, y);
    c.lineTo(976, y);
    c.stroke();
  }
  for (let col = -4; col <= 14; col++) {
    const topX = col * 92 - (camera - 220) * 0.55;
    const botX = (topX - 480) * 1.48 + 480;
    c.beginPath();
    c.moveTo(topX, 250);
    c.lineTo(botX, 556);
    c.stroke();
  }
  // 中心雷纹法阵微光
  const cx = 700 - camera;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.strokeStyle = `rgba(56, 189, 248, ${(0.22 + flash * 0.5).toFixed(2)})`;
  c.lineWidth = 2.4;
  c.beginPath();
  c.ellipse(cx, 375, 130, 42, 0, 0, Math.PI * 2);
  c.stroke();
  c.restore();

  // 4. 120Hz 斜风细雨丝
  c.strokeStyle = 'rgba(186, 230, 253, 0.26)';
  c.lineWidth = 1.1;
  c.beginPath();
  const rainCount = isMobileDevice ? 16 : 38;
  for (let i = 0; i < rainCount; i++) {
    const rx = ((i * 89 + 960 - t * 240 - camera * 0.4) % 1040) - 40;
    const ry = ((i * 137 + t * 560) % 560) - 20;
    c.moveTo(rx, ry);
    c.lineTo(rx - 9, ry + 22);
  }
  c.stroke();
  c.restore();
}

/** 地图 3：聚光灯街头篮球馆（小黑子主场） */
function paintKunCourt(c: CanvasRenderingContext2D, camera: number, t: number): void {
  c.save();
  const par = (camera - 220) * 0.16;
  const grads = getStageGrads(c);

  // 1. 夜晚霓虹球馆背景
  c.fillStyle = grads.kunWall;
  c.fillRect(-16, -16, 992, 270);

  // 顶部舞台灯架 + 扫射聚光灯光束
  c.save();
  c.globalCompositeOperation = 'lighter';
  const beamCount = isMobileDevice ? 2 : 4;
  for (let i = 0; i < beamCount; i++) {
    const lx = (isMobileDevice ? 240 + i * 480 : 130 + i * 240) - par * 0.5;
    const sway = Math.sin(t * (1.1 + i * 0.25) + i * 1.6) * 95;
    if (isMobileDevice) {
      c.fillStyle = i % 2 === 0 ? 'rgba(250, 204, 21, 0.12)' : 'rgba(56, 189, 248, 0.11)';
    } else {
      const beam = c.createLinearGradient(lx, 0, lx + sway, 320);
      beam.addColorStop(0, i % 2 === 0 ? 'rgba(250, 204, 21, 0.24)' : 'rgba(56, 189, 248, 0.22)');
      beam.addColorStop(1, 'rgba(250, 204, 21, 0)');
      c.fillStyle = beam;
    }
    c.beginPath();
    c.moveTo(lx - 12, -10);
    c.lineTo(lx + 12, -10);
    c.lineTo(lx + sway + 92, 310);
    c.lineTo(lx + sway - 92, 310);
    c.closePath();
    c.fill();
  }
  c.restore();

  // 背景霓虹节奏均衡器柱（120Hz 跳动）
  c.save();
  const eqStep = isMobileDevice ? 2 : 1;
  for (let i = 0; i < 24; i += eqStep) {
    const bx = 30 + i * 39 - par * 0.4;
    const bh = 22 + Math.abs(Math.sin(t * 4.2 + i * 0.65)) * 52;
    c.fillStyle = i % 3 === 0 ? 'rgba(250, 204, 21, 0.25)' : i % 3 === 1 ? 'rgba(249, 115, 22, 0.22)' : 'rgba(56, 189, 248, 0.22)';
    c.fillRect(bx, 242 - bh, isMobileDevice ? 30 : 22, bh);
  }
  c.restore();

  // 两侧篮板与篮筐
  c.save();
  for (const bx of [155 - camera * 0.45, 1140 - camera * 0.45]) {
    c.fillStyle = '#334155';
    c.fillRect(bx - 5, 130, 10, 120);
    c.fillStyle = 'rgba(226, 232, 240, 0.22)';
    c.strokeStyle = '#f8fafc';
    c.lineWidth = 2.5;
    c.fillRect(bx - 42, 74, 84, 56);
    c.strokeRect(bx - 42, 74, 84, 56);
    c.strokeStyle = '#f97316';
    c.lineWidth = 3;
    c.strokeRect(bx - 16, 98, 32, 22);
    c.beginPath();
    c.ellipse(bx, 122, 16, 5, 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();

  // 看台栏杆
  c.fillStyle = '#1e1b38';
  c.fillRect(-16, 236, 992, 16);
  c.fillStyle = '#facc15';
  c.fillRect(-16, 248, 992, 3);

  // 2. 2.5D 枫木篮球场地板
  c.fillStyle = grads.kunCourt;
  c.fillRect(-16, 250, 992, 306);

  // 地板木纹拼接线
  c.strokeStyle = 'rgba(67, 29, 8, 0.22)';
  c.lineWidth = 1;
  for (let y = 266; y < 556; y += 20) {
    c.beginPath();
    c.moveTo(-16, y);
    c.lineTo(976, y);
    c.stroke();
  }

  // 白色球场边线、中线、中圈与三分弧
  const midX = 700 - camera;
  c.strokeStyle = 'rgba(255, 251, 235, 0.85)';
  c.lineWidth = 3;
  // 边线
  c.beginPath();
  c.moveTo(-16, 262);
  c.lineTo(976, 262);
  c.moveTo(-16, 512);
  c.lineTo(976, 512);
  // 中线
  c.moveTo(midX, 262);
  c.lineTo(midX, 512);
  c.stroke();

  // 中圈（含金色内涂装）
  c.fillStyle = 'rgba(250, 204, 21, 0.22)';
  c.beginPath();
  c.ellipse(midX, 385, 86, 32, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // 左右油漆区三秒区
  c.fillStyle = 'rgba(30, 58, 138, 0.34)';
  c.fillRect(midX - 560, 328, 175, 114);
  c.strokeRect(midX - 560, 328, 175, 114);
  c.fillRect(midX + 385, 328, 175, 114);
  c.strokeRect(midX + 385, 328, 175, 114);

  // 飘浮音符光尘
  c.fillStyle = 'rgba(254, 240, 138, 0.55)';
  const dustCount = isMobileDevice ? 8 : 16;
  for (let i = 0; i < dustCount; i++) {
    const px = ((i * 173 + t * 28 - camera * 0.3) % 1000) - 20;
    const py = 70 + ((i * 97 + Math.sin(t * 2 + i) * 24) % 175);
    c.beginPath();
    c.arc(px, py, 2 + (i % 3), 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** 地图 4：雪夜松林狗窝（狗家兄弟主场） */
function paintSnowForest(c: CanvasRenderingContext2D, camera: number, t: number): void {
  c.save();
  const par = (camera - 220) * 0.14;
  const grads = getStageGrads(c);

  // 1. 极光雪夜天空
  c.fillStyle = grads.snowSky;
  c.fillRect(-16, -16, 992, 272);

  // 柔和极光绸带（120Hz 波动）
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = grads.snowAurora;
  c.beginPath();
  c.moveTo(-20, 96);
  const aurStep = isMobileDevice ? 120 : 60;
  for (let x = -20; x <= 980; x += aurStep) {
    c.lineTo(x, 66 + Math.sin(x * 0.012 + t * 0.9) * 18);
  }
  c.lineTo(980, 148);
  c.lineTo(-20, 148);
  c.closePath();
  c.fill();
  c.restore();

  // 皎洁冬月
  c.fillStyle = '#f8fafc';
  c.beginPath();
  c.arc(760 - par * 0.25, 68, 28, 0, Math.PI * 2);
  c.fill();

  // 远景覆雪松林
  c.save();
  c.translate(-par * 0.55, 0);
  for (let i = 0; i < 14; i++) {
    const tx = -40 + i * 86;
    const th = 78 + (i % 3) * 24;
    c.fillStyle = i % 2 === 0 ? '#0f2d42' : '#143850';
    c.beginPath();
    c.moveTo(tx, 250 - th);
    c.lineTo(tx - 32, 250);
    c.lineTo(tx + 32, 250);
    c.closePath();
    c.fill();
    // 树梢积雪
    c.fillStyle = 'rgba(224, 242, 254, 0.72)';
    c.beginPath();
    c.moveTo(tx, 250 - th);
    c.lineTo(tx - 15, 250 - th * 0.62);
    c.lineTo(tx + 15, 250 - th * 0.62);
    c.closePath();
    c.fill();
  }

  // 温暖木屋狗窝（中间偏左）
  const hx = 340;
  c.fillStyle = '#5c3a21';
  c.fillRect(hx, 178, 128, 72);
  // 尖顶厚雪屋檐
  c.fillStyle = '#e0f2fe';
  c.beginPath();
  c.moveTo(hx - 18, 184);
  c.lineTo(hx + 64, 134);
  c.lineTo(hx + 146, 184);
  c.closePath();
  c.fill();
  // 暖黄灯光小窗
  c.fillStyle = '#fde68a';
  c.fillRect(hx + 22, 198, 26, 24);
  c.fillRect(hx + 82, 198, 26, 24);
  // 旁边小雪人
  c.fillStyle = '#f1f5f9';
  c.beginPath();
  c.arc(hx + 184, 236, 14, 0, Math.PI * 2);
  c.arc(hx + 184, 214, 10, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#f97316';
  c.beginPath();
  c.moveTo(hx + 184, 214);
  c.lineTo(hx + 195, 217);
  c.lineTo(hx + 184, 219);
  c.closePath();
  c.fill();
  c.restore();

  // 2. 2.5D 覆雪青石地面
  c.fillStyle = grads.snowFloor;
  c.fillRect(-16, 250, 992, 306);

  // 雪地起伏高光波纹
  c.fillStyle = 'rgba(248, 250, 252, 0.25)';
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.ellipse(220 + i * 260 - (camera - 220) * 0.4, 310 + (i % 2) * 85, 165, 26, 0, 0, Math.PI * 2);
    c.fill();
  }

  // 3. 120Hz 多景深飘雪
  const snowCount = isMobileDevice ? 18 : 42;
  for (let i = 0; i < snowCount; i++) {
    const depth = 0.45 + (i % 4) * 0.22;
    const sx = ((i * 151 + 1000 + t * depth * 36 + Math.sin(t * 1.4 + i) * 24 - camera * depth) % 1040) - 40;
    const sy = ((i * 113 + t * depth * 52) % 560) - 10;
    c.fillStyle = `rgba(255, 255, 255, ${(0.38 + depth * 0.45).toFixed(2)})`;
    c.beginPath();
    c.arc(sx, sy, 1.5 + depth * 2.2, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
