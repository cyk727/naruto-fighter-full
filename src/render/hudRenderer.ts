import { outbound } from '../core/basketball';
import {
  FIXED_FPS,
  MAX_CHAKRA,
  OPENING_FRAMES,
  PROTECTION_DAMAGE_THRESHOLD,
  RED_PROTECTION_WARN_DAMAGE_THRESHOLD,
  SUB_CHAKRA_COST,
  YELLOW_PROTECTION_DAMAGE_THRESHOLD,
} from '../core/constants';
import { readyLink } from '../core/skillChains';
import { reachableDagger } from '../core/dagger';
import { getScrollDef } from '../core/scrolls';
import type { FighterEntity, NinjaConfig, WorldState } from '../core/types';
import type { SessionStatusInfo } from '../net/types';

// Source rectangles in the 1536 by 1024 transparent portrait atlas.
const portraits: Record<string, number[]> = {
  shiqi_young: [100, 136, 348],
  goudie_puppy: [545, 263, 325],
  waigua_puppy: [1040, 285, 337],
};
const newcomers: Record<string, HTMLImageElement> = {};
if (typeof Image !== 'undefined') {
  for (const [id, url] of Object.entries({
    goudie_prince: '/assets/fighters/goudie-prince-bust.png',
    goudie_adult: '/assets/fighters/goudie-adult-bust.png',
    ck_sword: '/assets/fighters/ck-sword-bust.png',
    maodie: '/assets/MAODIE.png',
    jingen: '/assets/fighters/jingen-scythe.png',
    taidi_panda: '/assets/fighters/taidi_panda.png',
    sikong_thunder: '/assets/fighters/sikong_thunder.png',
    bohe_cat: '/assets/BOHE_CAT.png',
    xiaoheizi_kun: '/assets/XIAOHEIZI_KUN.png',
    naiwa_frog: '/assets/NAIWA_FROG.png',
    goujun_bear: '/assets/GOUJUN_BEAR.png',
    haha_puppy: '/assets/haha.png',
    gouye_puppy: '/assets/gouye.png',
  })) {
    const img = new Image();
    img.src = url;
    newcomers[id] = img;
  }
}
const snow = typeof Image !== 'undefined' ? new Image() : null;
if (snow) snow.src = '/assets/wanzi.png';
const atlas = typeof Image !== 'undefined' ? new Image() : null;
if (atlas) atlas.src = '/assets/roster.png';

export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  size: number
) {
  const portrait = newcomers[id];
  if (portrait?.naturalWidth) {
    if (id === 'sikong_thunder') {
      const w = portrait.naturalWidth;
      const h = portrait.naturalHeight;
      ctx.drawImage(portrait, w * 0.08, h * 0.04, w * 0.84, h * 0.84, x, y, size, size);
      return;
    }
    if (id === 'ck_sword') {
      const s = portrait.naturalWidth * 0.47;
      ctx.drawImage(portrait, portrait.naturalWidth * 0.302, 0, s, s, x, y, size, size);
      return;
    }
    if (id === 'goudie_adult') {
      const s = portrait.naturalWidth * 0.53;
      ctx.drawImage(portrait, (portrait.naturalWidth - s) / 2, 0, s, s, x, y, size, size);
      return;
    }
    if (id === 'goudie_prince') {
      const s = portrait.naturalWidth * 0.49;
      ctx.drawImage(portrait, (portrait.naturalWidth - s) / 2, 0, s, s, x, y, size, size);
      return;
    }
    if (id === 'jingen') {
      const s = portrait.naturalWidth * 0.47;
      ctx.drawImage(portrait, portrait.naturalWidth * 0.207, 0, s, s, x, y, size, size);
      return;
    }
    if (id === 'maodie') {
      ctx.drawImage(portrait, 88, 335, 198, 198, x, y, size, size);
      return;
    }
    if (id === 'taidi_panda') {
      const w = portrait.naturalWidth;
      const h = portrait.naturalHeight;
      ctx.drawImage(portrait, w * 0.18, h * 0.08, w * 0.64, h * 0.64, x, y, size, size);
      return;
    }
    if (id === 'bohe_cat') {
      ctx.drawImage(portrait, 63, 295, 136, 136, x, y, size, size);
      return;
    }
    if (id === 'xiaoheizi_kun') {
      ctx.drawImage(portrait, 53, 281, 152, 152, x, y, size, size);
      return;
    }
    if (id === 'naiwa_frog') {
      ctx.drawImage(portrait, 45, 10, 224, 224, x, y, size, size);
      return;
    }
    if (id === 'goujun_bear') {
      ctx.drawImage(portrait, 108, 15, 200, 200, x, y, size, size);
      return;
    }
    const d = portrait.naturalWidth * 0.65;
    ctx.drawImage(portrait, 0, 0, d, d, x, y, size, size);
    return;
  }
  if (id === 'wanzi_puppy' && snow?.naturalWidth) {
    ctx.drawImage(snow, 80, 0, 815, 815, x, y, size, size);
    return;
  }
  if (!atlas?.naturalWidth || !portraits[id]) return;
  const [sx, sy, w] = portraits[id];
  ctx.drawImage(atlas, sx, sy, w, w, x, y, size, size);
}

// 纯表现层掉血缓降红白尾条状态（按 WorldState 隔离，绝不影响确定性逻辑）
interface HudTrailSlot {
  trailHp: number;
  lastHp: number;
  holdFrames: number;
  flashFrames: number;
  ninjaId: string;
  lastFrame: number;
}

const hudTrailCache = new WeakMap<WorldState, [HudTrailSlot, HudTrailSlot]>();

function sampleHpTrail(world: WorldState, fighter: FighterEntity): HudTrailSlot {
  let pair = hudTrailCache.get(world);
  if (!pair) {
    pair = [
      {
        trailHp: world.fighters[0].hp,
        lastHp: world.fighters[0].hp,
        holdFrames: 0,
        flashFrames: 0,
        ninjaId: world.fighters[0].ninjaId,
        lastFrame: world.frame,
      },
      {
        trailHp: world.fighters[1].hp,
        lastHp: world.fighters[1].hp,
        holdFrames: 0,
        flashFrames: 0,
        ninjaId: world.fighters[1].ninjaId,
        lastFrame: world.frame,
      },
    ];
    hudTrailCache.set(world, pair);
  }
  const st = pair[fighter.slot];
  // 切换角色、回血或重开对局时立刻同步
  if (st.ninjaId !== fighter.ninjaId || world.frame < st.lastFrame || fighter.hp > st.trailHp) {
    st.trailHp = fighter.hp;
    st.lastHp = fighter.hp;
    st.holdFrames = 0;
    st.flashFrames = 0;
    st.ninjaId = fighter.ninjaId;
    st.lastFrame = world.frame;
    return st;
  }
  if (fighter.hp < st.lastHp) {
    st.holdFrames = 14;
    st.flashFrames = 8;
    st.lastHp = fighter.hp;
  }
  const dt = Math.max(0, Math.min(4, world.frame - st.lastFrame));
  if (dt > 0) {
    st.lastFrame = world.frame;
    if (st.flashFrames > 0) st.flashFrames = Math.max(0, st.flashFrames - dt);
    if (st.holdFrames > 0) {
      st.holdFrames = Math.max(0, st.holdFrames - dt);
    } else if (st.trailHp > fighter.hp) {
      const gap = st.trailHp - fighter.hp;
      const decay = Math.max(38, gap * 0.14) * dt;
      st.trailHp = Math.max(fighter.hp, st.trailHp - decay);
    }
  }
  return st;
}

const BAR_W = 342;
const BAR_H = 22;
const BAR_Y = 28;
const BAR_SLANT = 8;

const hudGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  {
    width: number;
    shade: CanvasGradient;
    hpLeftHigh: CanvasGradient;
    hpLeftMid: CanvasGradient;
    hpLeftLow: CanvasGradient;
    hpRightHigh: CanvasGradient;
    hpRightMid: CanvasGradient;
    hpRightLow: CanvasGradient;
    trailGrad: CanvasGradient;
    glossGrad: CanvasGradient;
    timerBg: CanvasGradient;
    goldText: CanvasGradient;
  }
>();

function getHudGradients(ctx: CanvasRenderingContext2D, canvasWidth: number) {
  const cached = hudGradientCache.get(ctx);
  if (cached && cached.width === canvasWidth) return cached;

  const shade = ctx.createLinearGradient(0, 0, 0, 108);
  shade.addColorStop(0, 'rgba(3, 10, 22, 0.92)');
  shade.addColorStop(0.62, 'rgba(5, 16, 34, 0.56)');
  shade.addColorStop(1, 'rgba(5, 16, 34, 0)');

  const leftX = 16 + 52 + 10;
  const rightX = canvasWidth - 16 - 52 - 10 - BAR_W;

  const makeHpGrad = (x0: number, side: 'left' | 'right', tier: 'high' | 'mid' | 'low') => {
    const g =
      side === 'left'
        ? ctx.createLinearGradient(x0, BAR_Y, x0 + BAR_W, BAR_Y)
        : ctx.createLinearGradient(x0 + BAR_W, BAR_Y, x0, BAR_Y);
    if (tier === 'high') {
      g.addColorStop(0, '#0d8a7c');
      g.addColorStop(0.55, '#1fd1a5');
      g.addColorStop(1, '#7cf7cf');
    } else if (tier === 'mid') {
      g.addColorStop(0, '#c26d0b');
      g.addColorStop(0.55, '#f59e0b');
      g.addColorStop(1, '#fde047');
    } else {
      g.addColorStop(0, '#991b1b');
      g.addColorStop(0.55, '#ef4444');
      g.addColorStop(1, '#fda4af');
    }
    return g;
  };

  const trailGrad = ctx.createLinearGradient(0, BAR_Y, 0, BAR_Y + BAR_H);
  trailGrad.addColorStop(0, '#fff7d6');
  trailGrad.addColorStop(0.45, '#fb923c');
  trailGrad.addColorStop(1, '#dc2626');

  const glossGrad = ctx.createLinearGradient(0, BAR_Y, 0, BAR_Y + BAR_H);
  glossGrad.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
  glossGrad.addColorStop(0.46, 'rgba(255, 255, 255, 0.08)');
  glossGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.08)');
  glossGrad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');

  const timerBg = ctx.createLinearGradient(0, 0, 0, 58);
  timerBg.addColorStop(0, '#132440');
  timerBg.addColorStop(0.55, '#091529');
  timerBg.addColorStop(1, '#040a15');

  const goldText = ctx.createLinearGradient(0, 8, 0, 42);
  goldText.addColorStop(0, '#fffbe6');
  goldText.addColorStop(0.55, '#fde08d');
  goldText.addColorStop(1, '#e59a38');

  const entry = {
    width: canvasWidth,
    shade,
    hpLeftHigh: makeHpGrad(leftX, 'left', 'high'),
    hpLeftMid: makeHpGrad(leftX, 'left', 'mid'),
    hpLeftLow: makeHpGrad(leftX, 'left', 'low'),
    hpRightHigh: makeHpGrad(rightX, 'right', 'high'),
    hpRightMid: makeHpGrad(rightX, 'right', 'mid'),
    hpRightLow: makeHpGrad(rightX, 'right', 'low'),
    trailGrad,
    glossGrad,
    timerBg,
    goldText,
  };
  hudGradientCache.set(ctx, entry);
  return entry;
}

/** 绘制朝中央倒计时斜切的格斗血条多边形路径 */
function traceSkewBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  slant: number,
  side: 'left' | 'right'
): void {
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - slant, y + h);
    ctx.lineTo(x, y + h);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + slant, y + h);
  }
  ctx.closePath();
}

function drawPlayerBar(
  ctx: CanvasRenderingContext2D,
  fighter: FighterEntity,
  config: NinjaConfig,
  side: 'left' | 'right',
  canvasWidth: number,
  isLocal: boolean,
  world: WorldState
): void {
  const avatarSize = 52;
  const barW = BAR_W;
  const barH = BAR_H;
  const margin = 16;
  const y = BAR_Y;

  const avatarX = side === 'left' ? margin : canvasWidth - margin - avatarSize;
  const avatarY = 12;
  const barX = side === 'left' ? avatarX + avatarSize + 10 : avatarX - 10 - barW;
  const hpRatio = Math.max(0, Math.min(1, fighter.hp / fighter.maxHp));
  const trail = sampleHpTrail(world, fighter);
  const trailRatio = Math.max(hpRatio, Math.min(1, trail.trailHp / fighter.maxHp));
  const grads = getHudGradients(ctx, canvasWidth);

  const isThunderAwaken = config.id === 'sikong_thunder' && fighter.berserkFrames > 0;
  const isRedProt =
    fighter.protectionActive || fighter.protectionDamage >= RED_PROTECTION_WARN_DAMAGE_THRESHOLD;
  const isYellowProt =
    !isRedProt && fighter.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD;
  const teamAccent = fighter.slot === 0 ? '#fb923c' : '#38bdf8';

  ctx.save();

  // ================= 1. 角色立绘头像框（带外框金属倒角 + 黄/红保脉冲预警） =================
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 10);
  const avatarBg = ctx.createLinearGradient(avatarX, avatarY, avatarX, avatarY + avatarSize);
  avatarBg.addColorStop(0, '#1e293b');
  avatarBg.addColorStop(1, '#091122');
  ctx.fillStyle = avatarBg;
  ctx.fill();
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  drawPortrait(ctx, config.id, avatarX, avatarY, avatarSize);
  // 头像底部微暗渐变，增强立绘层次
  const avShade = ctx.createLinearGradient(0, avatarY + avatarSize - 14, 0, avatarY + avatarSize);
  avShade.addColorStop(0, 'rgba(6, 12, 26, 0)');
  avShade.addColorStop(1, 'rgba(6, 12, 26, 0.55)');
  ctx.fillStyle = avShade;
  ctx.fillRect(avatarX, avatarY + avatarSize - 14, avatarSize, 14);
  ctx.restore();

  // 黄保/红保闪烁预警光圈（零 shadowBlur，120Hz 轻量绘制）
  if (isRedProt || isYellowProt) {
    const pulse = 0.55 + 0.45 * Math.sin(world.frame * (isRedProt ? 0.34 : 0.22));
    ctx.strokeStyle = isRedProt
      ? `rgba(239, 68, 68, ${(0.35 + pulse * 0.55).toFixed(2)})`
      : `rgba(250, 204, 21, ${(0.32 + pulse * 0.52).toFixed(2)})`;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(avatarX - 3, avatarY - 3, avatarSize + 6, avatarSize + 6, 12);
    ctx.stroke();
  }

  // 外框双层描边（深色底框 + 队伍/状态亮边框）
  ctx.strokeStyle = 'rgba(2, 6, 18, 0.9)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 10);
  ctx.stroke();

  ctx.strokeStyle = isRedProt
    ? '#ef4444'
    : isYellowProt
      ? '#facc15'
      : isThunderAwaken
        ? '#38bdf8'
        : fighter.berserkFrames > 0
          ? '#ef4444'
          : fighter.empoweredBasicFrames > 0
            ? '#facc15'
            : teamAccent;
  ctx.lineWidth = isRedProt || isYellowProt || fighter.berserkFrames > 0 ? 2.6 : 2.1;
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 10);
  ctx.stroke();

  // 头像角标（1P / 2P）
  const cornerW = 20;
  const cornerH = 12;
  const cornerX = side === 'left' ? avatarX - 2 : avatarX + avatarSize - cornerW + 2;
  const cornerY = avatarY + avatarSize - cornerH + 2;
  ctx.fillStyle = fighter.slot === 0 ? '#ea580c' : '#0284c7';
  ctx.beginPath();
  ctx.roundRect(cornerX, cornerY, cornerW, cornerH, 4);
  ctx.fill();
  ctx.strokeStyle = '#fff7ed';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.font = '900 9px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(fighter.slot === 0 ? '1P' : '2P', cornerX + cornerW / 2, cornerY + 9);

  // ================= 2. 顶部名字牌（清晰描边 + 称号 + 「你」专属徽章，绝不撞中央计时器） =================
  const nameY = y - 6;
  ctx.save();
  ctx.lineJoin = 'round';

  const nameText = config.name;
  const titleText = config.title;
  ctx.font = '900 15px "Microsoft YaHei", "PingFang SC", sans-serif';
  const nameW = ctx.measureText(nameText).width;
  ctx.font = '700 11px "Microsoft YaHei", "PingFang SC", sans-serif';
  const titleW = ctx.measureText(titleText).width;
  const youPillW = isLocal ? 24 : 0;
  const youGap = isLocal ? 6 : 0;

  if (side === 'left') {
    let cursorX = barX + 1;
    if (isLocal) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(cursorX, nameY - 12, youPillW, 14, 4);
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = '900 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1c1005';
      ctx.fillText('你', cursorX + youPillW / 2, nameY - 1.5);
      cursorX += youPillW + youGap;
    }

    // 角色主名（粗描边 + 高对比象牙白/觉醒高光色）
    ctx.font = '900 15px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 3.8;
    ctx.strokeStyle = 'rgba(3, 10, 24, 0.96)';
    ctx.strokeText(nameText, cursorX, nameY);
    ctx.fillStyle = isThunderAwaken
      ? '#bae6fd'
      : fighter.berserkFrames > 0
        ? '#fecaca'
        : '#fffdf7';
    ctx.fillText(nameText, cursorX, nameY);
    cursorX += nameW + 7;

    // 角色称号（柔和鎏金次级文字）
    if (cursorX + titleW <= barX + barW - 4) {
      ctx.font = '700 11px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(3, 10, 24, 0.92)';
      ctx.strokeText(`· ${titleText}`, cursorX, nameY - 0.5);
      ctx.fillStyle = 'rgba(253, 230, 138, 0.92)';
      ctx.fillText(`· ${titleText}`, cursorX, nameY - 0.5);
    }
  } else {
    let cursorX = barX + barW - 1;
    if (isLocal) {
      const px = cursorX - youPillW;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(px, nameY - 12, youPillW, 14, 4);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = '900 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#041b2d';
      ctx.fillText('你', px + youPillW / 2, nameY - 1.5);
      cursorX -= youPillW + youGap;
    }

    ctx.font = '900 15px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.lineWidth = 3.8;
    ctx.strokeStyle = 'rgba(3, 10, 24, 0.96)';
    ctx.strokeText(nameText, cursorX, nameY);
    ctx.fillStyle = isThunderAwaken
      ? '#bae6fd'
      : fighter.berserkFrames > 0
        ? '#fecaca'
        : '#fffdf7';
    ctx.fillText(nameText, cursorX, nameY);
    cursorX -= nameW + 7;

    if (cursorX - titleW >= barX + 4) {
      ctx.font = '700 11px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(3, 10, 24, 0.92)';
      ctx.strokeText(`${titleText} ·`, cursorX, nameY - 0.5);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.92)';
      ctx.fillText(`${titleText} ·`, cursorX, nameY - 0.5);
    }
  }
  ctx.restore();

  // ================= 3. 斜切立体血条 + 掉血缓降红白尾条 + 刻度分段 + 高亮数字 =================
  // 外层金属底框
  traceSkewBar(ctx, barX - 2, y - 2, barW + 4, barH + 4, BAR_SLANT + 1, side);
  ctx.fillStyle = 'rgba(4, 10, 22, 0.94)';
  ctx.fill();

  // 内部血槽裁剪区
  ctx.save();
  traceSkewBar(ctx, barX, y, barW, barH, BAR_SLANT, side);
  ctx.clip();

  // 深色凹槽底
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(barX, y, barW, barH);

  // 掉血缓降尾条（红白渐变延迟下滑，打击反馈极强）
  if (trailRatio > hpRatio) {
    const trailW = Math.round(barW * trailRatio);
    ctx.fillStyle = trail.flashFrames > 4 ? '#fffbeb' : grads.trailGrad;
    if (side === 'left') {
      ctx.fillRect(barX, y, trailW, barH);
    } else {
      ctx.fillRect(barX + (barW - trailW), y, trailW, barH);
    }
  }

  // 当前真实血量填充（绿松石 → 琥珀金 → 危险绯红）
  const fillW = Math.round(barW * hpRatio);
  const lowPulse = hpRatio <= 0.25 ? 0.8 + 0.2 * Math.sin(world.frame * 0.26) : 1;
  ctx.save();
  ctx.globalAlpha *= lowPulse;
  ctx.fillStyle =
    side === 'left'
      ? hpRatio > 0.45
        ? grads.hpLeftHigh
        : hpRatio > 0.25
          ? grads.hpLeftMid
          : grads.hpLeftLow
      : hpRatio > 0.45
        ? grads.hpRightHigh
        : hpRatio > 0.25
          ? grads.hpRightMid
          : grads.hpRightLow;
  if (side === 'left') {
    ctx.fillRect(barX, y, fillW, barH);
  } else {
    ctx.fillRect(barX + (barW - fillW), y, fillW, barH);
  }
  ctx.restore();

  // 血条前端微亮切光边（仅在非满血非空血时显示）
  if (fillW > 3 && fillW < barW - 2) {
    const edgeX = side === 'left' ? barX + fillW - 2 : barX + (barW - fillW);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillRect(edgeX, y, 2.5, barH);
  }

  // 25% / 50% / 75% 精细刻度线（方便直观判断 20% 斩杀线与血量比例）
  ctx.fillStyle = 'rgba(4, 12, 26, 0.34)';
  for (const frac of [0.25, 0.5, 0.75]) {
    const tx = side === 'left' ? barX + Math.round(barW * frac) : barX + barW - Math.round(barW * frac);
    ctx.fillRect(tx, y, 1, barH);
  }

  // 玻璃质感高光覆层
  ctx.fillStyle = grads.glossGrad;
  ctx.fillRect(barX, y, barW, barH);

  // 受击瞬间血条微白闪反馈
  if (trail.flashFrames > 5) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(barX, y, barW, barH);
  }
  ctx.restore();

  // 血条外框鎏金/状态描边
  traceSkewBar(ctx, barX - 1.5, y - 1.5, barW + 3, barH + 3, BAR_SLANT + 1, side);
  ctx.strokeStyle =
    hpRatio <= 0.25
      ? 'rgba(248, 113, 113, 0.92)'
      : isRedProt
        ? 'rgba(239, 68, 68, 0.9)'
        : isYellowProt
          ? 'rgba(250, 204, 21, 0.85)'
          : 'rgba(238, 198, 134, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 血量数值与百分比（清晰深色描边 + 亮白数字，高对比易读）
  const pct = Math.ceil(hpRatio * 100);
  const hpText = `${fighter.hp} / ${fighter.maxHp}`;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = 'rgba(2, 10, 22, 0.92)';

  // 百分比靠内侧、精确数值靠外侧
  ctx.font = '900 12px "Segoe UI", "Microsoft YaHei", sans-serif';
  if (side === 'left') {
    ctx.textAlign = 'left';
    ctx.strokeText(`${pct}%`, barX + 8, y + 15.5);
    ctx.fillStyle = hpRatio <= 0.25 ? '#fecaca' : '#ecfeff';
    ctx.fillText(`${pct}%`, barX + 8, y + 15.5);

    ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.strokeText(hpText, barX + barW - 12, y + 15.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hpText, barX + barW - 12, y + 15.5);
  } else {
    ctx.textAlign = 'right';
    ctx.strokeText(`${pct}%`, barX + barW - 8, y + 15.5);
    ctx.fillStyle = hpRatio <= 0.25 ? '#fecaca' : '#ecfeff';
    ctx.fillText(`${pct}%`, barX + barW - 8, y + 15.5);

    ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.strokeText(hpText, barX + 12, y + 15.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hpText, barX + 12, y + 15.5);
  }
  ctx.restore();

  // ================= 4. 血条下方斜切保护进度条（白 → 黄保 4600 → 临红 6100 → 红保 7200） =================
  const protY = y + barH + 3.5;
  const protH = 4;
  if (fighter.protectionActive || fighter.protectionDamage > 0) {
    const protRatio = fighter.protectionActive
      ? 1
      : Math.min(1, fighter.protectionDamage / PROTECTION_DAMAGE_THRESHOLD);
    const protW = barW - BAR_SLANT;
    const protX = side === 'left' ? barX : barX + BAR_SLANT;
    const protFillW = Math.round(protW * protRatio);

    ctx.save();
    ctx.fillStyle = 'rgba(7, 15, 30, 0.85)';
    ctx.beginPath();
    ctx.roundRect(protX, protY, protW, protH, 2);
    ctx.fill();

    ctx.fillStyle = isRedProt ? '#ef4444' : isYellowProt ? '#facc15' : '#e2e8f0';
    if (protFillW > 0) {
      ctx.beginPath();
      if (side === 'left') {
        ctx.roundRect(protX, protY, protFillW, protH, 2);
      } else {
        ctx.roundRect(protX + (protW - protFillW), protY, protFillW, protH, 2);
      }
      ctx.fill();
    }

    // 4600 黄保阈值菱形标线
    const yellowTickRatio = YELLOW_PROTECTION_DAMAGE_THRESHOLD / PROTECTION_DAMAGE_THRESHOLD;
    const tickX =
      side === 'left'
        ? protX + Math.round(protW * yellowTickRatio)
        : protX + protW - Math.round(protW * yellowTickRatio);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(tickX - 0.5, protY - 1, 1.5, protH + 2);
    ctx.restore();
  }

  // ================= 5. 4 颗发光查克拉奥义豆 =================
  const beanY = y + barH + 19;
  const ultReadyGlow = fighter.chakra >= MAX_CHAKRA && fighter.ultimateCooldownFrames === 0;
  const ultPulse = ultReadyGlow ? 0.55 + 0.45 * Math.sin(world.frame * 0.24) : 0;

  for (let i = 0; i < MAX_CHAKRA; i++) {
    const bx = side === 'left' ? barX + 10 + i * 22 : barX + barW - 10 - i * 22;
    const lit = i < fighter.chakra;

    if (lit && ultReadyGlow) {
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.22 + ultPulse * 0.26).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx, beanY, 10.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 外凹槽
    ctx.fillStyle = 'rgba(7, 16, 32, 0.92)';
    ctx.beginPath();
    ctx.arc(bx, beanY, 7.6, 0, Math.PI * 2);
    ctx.fill();

    if (lit) {
      const orbG = ctx.createRadialGradient(bx - 2, beanY - 2, 1, bx, beanY, 7);
      if (ultReadyGlow) {
        orbG.addColorStop(0, '#ffffff');
        orbG.addColorStop(0.45, '#7dd3fc');
        orbG.addColorStop(1, '#0284c7');
      } else {
        orbG.addColorStop(0, '#fffbeb');
        orbG.addColorStop(0.45, '#facc15');
        orbG.addColorStop(1, '#d97706');
      }
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(bx, beanY, 6.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = ultReadyGlow ? '#e0f2fe' : '#fef3c7';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // 能量珠高光点
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(bx - 2.1, beanY - 2.1, 1.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  // ================= 6. 圆角磨砂技能/替身/秘卷 CD 徽章 =================
  const scrollDef = getScrollDef(fighter.scrollId);
  const badges = [
    {
      label: fighter.weaponDropped ? '无刀' : '1技',
      cd: fighter.skill1CooldownFrames,
      color: fighter.weaponDropped ? '#64748b' : '#38bdf8',
    },
    fighter.skill2Stage2Frames > 0
      ? { label: '扫尾' + (fighter.skill2Stage2Frames / 60).toFixed(1), cd: 0, color: '#ffda64' }
      : { label: '2技', cd: fighter.skill2CooldownFrames, color: '#c084fc' },
    {
      label: fighter.subCooldownFrames === 0 && fighter.chakra < SUB_CHAKRA_COST ? '缺豆' : '替身',
      cd: fighter.subCooldownFrames,
      color:
        fighter.subCooldownFrames === 0 && fighter.chakra < SUB_CHAKRA_COST ? '#64748b' : '#fb923c',
    },
    { label: scrollDef.shortName, cd: fighter.scrollCooldownFrames, color: scrollDef.color },
    {
      label: '奥义',
      cd: fighter.ultimateCooldownFrames,
      color: ultReadyGlow ? '#38bdf8' : fighter.chakra >= MAX_CHAKRA ? '#facc15' : '#64748b',
    },
  ];

  const route = readyLink(world, fighter);
  if (route) {
    const next = badges[route.to === 'SKILL1' ? 0 : 1];
    next.color = '#fde047';
    next.label = route.label;
  }
  if (fighter.jingen) {
    const j = fighter.jingen;
    const gainAge = world.frame - j.gainAt;
    const prompt = j.swapFrames
      ? '勾月 ' + (j.swapFrames / FIXED_FPS).toFixed(1)
      : fighter.currentMove === 'A3' && j.bodyHit
        ? '接挑月'
        : '';
    if (prompt || (gainAge >= 0 && gainAge < 34)) {
      ctx.save();
      const px = side === 'left' ? barX + 43 : barX + barW - 43;
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#07152a';
      ctx.fillStyle = prompt ? '#8beaff' : '#ffe58c';
      const msg = prompt || j.gainSource + ' +1豆';
      ctx.strokeText(msg, px, beanY + 23);
      ctx.fillText(msg, px, beanY + 23);
      ctx.restore();
    }
    if (j.window) badges[0].label = j.stage + 1 + '段 ' + (j.window / 60).toFixed(1);
    if (j.life) badges[1] = { label: '换影 ' + (j.life / 60).toFixed(1), cd: 0, color: '#8deaff' };
  }
  if (world.fighters[1 - fighter.slot].jingen && fighter.hp > 0 && fighter.hp * 5 < fighter.maxHp) {
    ctx.save();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize + 10, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 11px KaiTi, serif';
    ctx.textAlign = 'center';
    ctx.fillText('斩', avatarX + avatarSize / 2, avatarY + avatarSize + 14);
    ctx.restore();
  }
  if (outbound(world, fighter)) badges[1] = { label: '召回', cd: 0, color: '#67e8f9' };
  if (fighter.ck && fighter.ck.swordFormFrames > 0) {
    badges[0] = {
      label: '收剑 ' + (fighter.ck.swordFormFrames / FIXED_FPS).toFixed(0) + 's',
      cd: 0,
      color: '#fde047',
    };
    if (fighter.skill2CooldownFrames === 0) {
      badges[1] = { label: '冲霄', cd: 0, color: '#38bdf8' };
    }
  }

  const bw = 46;
  const bh = 20;
  const gap = 4;
  const by = y + barH + 9;
  badges.forEach((b, idx) => {
    const bx =
      side === 'left'
        ? barX + 94 + idx * (bw + gap)
        : barX + barW - 94 - (idx + 1) * bw - idx * gap;
    const onCd = b.cd > 0;
    const isMissingChakra = b.label === '缺豆';

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.fillStyle = onCd
      ? 'rgba(7, 15, 28, 0.86)'
      : 'rgba(10, 24, 46, 0.9)';
    ctx.fill();

    // 顶部微亮高光条（就绪态）
    if (!onCd && !isMissingChakra) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.beginPath();
      ctx.roundRect(bx + 1, by + 1, bw - 2, bh * 0.45, [4, 4, 0, 0]);
      ctx.fill();
    }

    ctx.strokeStyle = onCd ? 'rgba(100, 116, 139, 0.55)' : b.color;
    ctx.lineWidth = !onCd && idx === 4 && ultReadyGlow ? 1.8 : 1.25;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.stroke();

    ctx.font = '700 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = onCd ? '#f5b89e' : isMissingChakra ? '#94a3b8' : '#f1f9ff';
    const text = onCd ? `${Math.ceil(b.cd / FIXED_FPS)}s` : b.label;
    ctx.fillText(text, bx + bw / 2, by + 14, bw - 4);
    ctx.restore();
  });

  // ================= 7. 独立状态胶囊（放在血条/徽章下方，色彩分明，绝不遮挡名字或计时器） =================
  const thrust = !!reachableDagger(fighter, world.groundItems);
  let statusPill: { text: string; color: string; bg: string } | null = null;
  if (thrust) {
    statusPill = { text: '★ 瞬刺就绪', color: '#fef08a', bg: 'rgba(133, 77, 14, 0.84)' };
  } else if (fighter.ck && fighter.ck.arrayFrames > 0) {
    statusPill = {
      text: `✦ 四剑阵 ${Math.ceil(fighter.ck.arrayFrames / FIXED_FPS)}s`,
      color: '#7dd3fc',
      bg: 'rgba(7, 52, 84, 0.86)',
    };
  } else if (fighter.ck && fighter.ck.swordFormFrames > 0) {
    statusPill = {
      text: `⚔ 御剑态 ${Math.ceil(fighter.ck.swordFormFrames / FIXED_FPS)}s`,
      color: '#fde047',
      bg: 'rgba(85, 58, 12, 0.84)',
    };
  } else if (fighter.empoweredBasicFrames > 0 && fighter.ultEmpoweredBasicFrames > 0) {
    statusPill = {
      text: `★★ 双雷强化A ${Math.ceil(fighter.ultEmpoweredBasicFrames / FIXED_FPS)}s`,
      color: '#e9d5ff',
      bg: 'rgba(88, 28, 135, 0.86)',
    };
  } else if (fighter.berserkFrames > 0) {
    statusPill = isThunderAwaken
      ? {
          text: `⚡ 雷霆之力 ${Math.ceil(fighter.berserkFrames / FIXED_FPS)}s`,
          color: '#7dd3fc',
          bg: 'rgba(7, 52, 84, 0.88)',
        }
      : {
          text: `★ 红眼狂暴 ${Math.ceil(fighter.berserkFrames / FIXED_FPS)}s`,
          color: '#fecaca',
          bg: 'rgba(127, 29, 29, 0.88)',
        };
  } else if (fighter.speedBoostFrames > 0) {
    statusPill = {
      text: `⚡ 外挂加速 ${Math.ceil(fighter.speedBoostFrames / FIXED_FPS)}s`,
      color: '#7dd3fc',
      bg: 'rgba(12, 74, 110, 0.85)',
    };
  } else if (fighter.slowFrames > 0) {
    statusPill = {
      text: `❄ 寒气减速 ${Math.ceil(fighter.slowFrames / FIXED_FPS)}s`,
      color: '#bae6fd',
      bg: 'rgba(14, 58, 92, 0.86)',
    };
  } else if (fighter.weaponDropped) {
    statusPill = { text: '靠近短刀按 A 拾取', color: '#e2e8f0', bg: 'rgba(30, 41, 59, 0.86)' };
  } else if (fighter.empoweredBasicFrames > 0) {
    statusPill = { text: '★ 强化平A就绪', color: '#fde047', bg: 'rgba(113, 63, 18, 0.86)' };
  }

  if (statusPill) {
    const hasTeamBar = world.teams[0].rosterIds.length > 1;
    ctx.save();
    ctx.font = '700 11px "Microsoft YaHei", sans-serif';
    const pw = Math.min(180, ctx.measureText(statusPill.text).width + 18);
    const ph = 18;
    const pillY = 86;
    const pillX =
      side === 'left'
        ? hasTeamBar
          ? 128
          : barX
        : hasTeamBar
          ? canvasWidth - 128 - pw
          : barX + barW - pw;
    ctx.fillStyle = statusPill.bg;
    ctx.strokeStyle = statusPill.color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pw, ph, 9);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = statusPill.color;
    ctx.fillText(statusPill.text, pillX + pw / 2, pillY + 12.5, pw - 10);
    ctx.restore();
  }

  ctx.restore();
}

export function renderHud(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  configs: [NinjaConfig, NinjaConfig],
  status: SessionStatusInfo,
  canvasWidth: number,
  canvasHeight: number,
  liveFps = 60
): void {
  const grads = getHudGradients(ctx, canvasWidth);
  ctx.fillStyle = grads.shade;
  ctx.fillRect(0, 0, canvasWidth, 108);

  drawPlayerBar(
    ctx,
    world.fighters[0],
    configs[0],
    'left',
    canvasWidth,
    status.localSlot === 0,
    world
  );
  drawPlayerBar(
    ctx,
    world.fighters[1],
    configs[1],
    'right',
    canvasWidth,
    status.mode === 'online' && status.localSlot === 1,
    world
  );

  // 练功房实时连招与单套伤害统计浮板
  if (status.mode === 'practice' && status.comboStats) {
    const cs = status.comboStats;
    const px = 16;
    const py = 114;
    const pw = 192;
    const ph = 78;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 17, 34, 0.84)';
    ctx.strokeStyle = 'rgba(237, 198, 138, 0.68)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 9);
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('练功房 · 实时连招统计', px + 10, py + 17);

    const activeHits = cs.currentHits > 0 ? cs.currentHits : cs.lastComboHits;
    const activeDmg = cs.currentHits > 0 ? cs.currentDamage : cs.lastComboDamage;
    ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = cs.currentHits > 0 ? '#38bdf8' : '#cbd5e1';
    ctx.fillText(`本套: ${activeHits} 连 / ${activeDmg} 伤`, px + 10, py + 39);
    ctx.fillStyle = '#86efac';
    ctx.fillText(`最高: ${cs.maxHits} 连 / ${cs.maxComboDamage} 伤`, px + 10, py + 58);
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('按 O 放秘卷 · 顶部可切木桩/无CD', px + 10, py + 72);
    ctx.restore();
  }

  // 中央回合倒计时徽章（鎏金盾形双描边）
  const seconds = Math.ceil(world.roundTimerFrames / FIXED_FPS);
  const cx = canvasWidth / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 46, 0);
  ctx.lineTo(cx + 46, 0);
  ctx.lineTo(cx + 32, 48);
  ctx.lineTo(cx, 58);
  ctx.lineTo(cx - 32, 48);
  ctx.closePath();
  ctx.fillStyle = grads.timerBg;
  ctx.fill();
  ctx.strokeStyle = seconds <= 10 ? '#f87171' : '#e6ba75';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 内层细金线
  ctx.beginPath();
  ctx.moveTo(cx - 41, 2);
  ctx.lineTo(cx + 41, 2);
  ctx.lineTo(cx + 28, 45);
  ctx.lineTo(cx, 53.5);
  ctx.lineTo(cx - 28, 45);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 240, 195, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.lineJoin = 'round';
  ctx.font = 'italic 900 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(4, 10, 24, 0.9)';
  const secStr = String(seconds).padStart(2, '0');
  ctx.strokeText(secStr, cx, 36);
  ctx.fillStyle = seconds <= 10 ? '#f87171' : grads.goldText;
  ctx.fillText(secStr, cx, 36);

  if (world.matchRule === 'URF') {
    ctx.font = '900 9.5px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText('⚡无限火力', cx, 50);
  }
  ctx.restore();

  // 3v3 车轮战头像栏（圆角高质感框）
  if (world.teams[0].rosterIds.length > 1) {
    ctx.save();
    for (const side of [0, 1] as const) {
      const team = world.teams[side];
      team.rosterIds.forEach((id, i) => {
        const x = side ? canvasWidth - 46 - i * 34 : 16 + i * 34;
        const py = 82;
        const out = i < team.defeatedCount;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, py, 30, 30, 6);
        ctx.fillStyle = '#071525eb';
        ctx.fill();
        ctx.clip();
        ctx.globalAlpha = out ? 0.28 : 1;
        drawPortrait(ctx, id, x, py, 30);
        ctx.restore();

        ctx.strokeStyle = i === team.activeIndex && !out ? '#fde047' : 'rgba(130, 148, 170, 0.72)';
        ctx.lineWidth = i === team.activeIndex && !out ? 2 : 1.1;
        ctx.beginPath();
        ctx.roundRect(x, py, 30, 30, 6);
        ctx.stroke();

        if (out) {
          ctx.strokeStyle = '#ff614b';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x + 7, py + 7);
          ctx.lineTo(x + 23, py + 23);
          ctx.moveTo(x + 7, py + 23);
          ctx.lineTo(x + 23, py + 7);
          ctx.stroke();
        }
      });
    }
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4, 10, 22, 0.9)';
    ctx.fillStyle = '#ffe9ba';
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.strokeText('第 ' + world.roundNumber + ' 局', cx, 74);
    ctx.fillText('第 ' + world.roundNumber + ' 局', cx, 74);

    if (world.roundTransitionFrames) {
      const winner = world.pendingRoundWinner;
      const bg = ctx.createLinearGradient(120, 0, 840, 0);
      bg.addColorStop(0, '#06102000');
      bg.addColorStop(0.24, '#061020ef');
      bg.addColorStop(0.76, '#061020ef');
      bg.addColorStop(1, '#06102000');
      ctx.fillStyle = bg;
      ctx.fillRect(120, 166, 720, 105);
      ctx.fillStyle = '#ffdd95';
      ctx.font = '900 32px KaiTi, serif';
      ctx.fillText(
        winner === -1 ? '本局平手' : 'P' + (Number(winner) + 1) + ' 拿下第 ' + world.roundNumber + ' 局',
        480,
        209
      );
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(
        winner === -1 ? '双方换人 · 下位登场' : '胜者留场回复 15% 生命  ·  下位登场',
        480,
        247
      );
    }
    ctx.restore();
  }

  // 连击大字
  const p2Combo = world.fighters[1].comboCount;
  if (p2Combo >= 2) {
    const leftComboY = status.mode === 'practice' && status.comboStats ? 228 : 146;
    drawComboBanner(
      ctx,
      36,
      leftComboY,
      p2Combo,
      world.fighters[1].protectionActive,
      world.fighters[1].protectionDamage,
      'left'
    );
  }
  const p1Combo = world.fighters[0].comboCount;
  if (p1Combo >= 2) {
    drawComboBanner(
      ctx,
      canvasWidth - 36,
      146,
      p1Combo,
      world.fighters[0].protectionActive,
      world.fighters[0].protectionDamage,
      'right'
    );
  }

  // 右下角实时刷新率徽标（120Hz 高刷屏自动亮绿显标）
  const roundedFps = Math.max(1, Math.round(liveFps));
  ctx.save();
  ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  const fpsTag = roundedFps >= 95 ? `${roundedFps} FPS · 120Hz` : `${roundedFps} FPS`;
  const fpsY = status.mode === 'online' ? canvasHeight - 28 : canvasHeight - 10;
  ctx.fillStyle = 'rgba(7, 23, 40, 0.68)';
  const tw = ctx.measureText(fpsTag).width + 12;
  ctx.beginPath();
  ctx.roundRect(canvasWidth - tw - 10, fpsY - 11, tw, 15, 4);
  ctx.fill();
  ctx.fillStyle = roundedFps >= 95 ? '#4ade80' : '#7dd3fc';
  ctx.fillText(fpsTag, canvasWidth - 16, fpsY);
  ctx.restore();

  if (world.openingFrames) drawOpening(ctx, world, canvasWidth, canvasHeight);
  if (status.mode !== 'online') return;
  ctx.save();
  ctx.fillStyle = '#071728bf';
  ctx.fillRect(0, canvasHeight - 23, canvasWidth, 23);
  ctx.fillStyle = '#fff';
  ctx.font = '12px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('房间 ' + status.roomCode + '  ·  ' + (status.pingMs ?? '—') + ' ms', 14, canvasHeight - 7);
  if (status.waitingForFrame) {
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'right';
    ctx.fillText('等待远端输入帧同步...', canvasWidth - 12, canvasHeight - 8);
  }
  ctx.restore();
}

function drawComboBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hits: number,
  protection: boolean,
  comboDamage: number,
  align: 'left' | 'right'
): void {
  const redWarn = !protection && comboDamage >= RED_PROTECTION_WARN_DAMAGE_THRESHOLD;
  const yellowProt = !protection && !redWarn && comboDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD;

  ctx.save();
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.font = 'italic 900 36px "Segoe UI", Impact, sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(8, 15, 30, 0.94)';
  const label = `${hits} HIT`;
  ctx.strokeText(label, x, y);

  const g = ctx.createLinearGradient(0, y - 30, 0, y + 4);
  if (protection || redWarn) {
    g.addColorStop(0, '#fee2e2');
    g.addColorStop(0.5, '#f87171');
    g.addColorStop(1, '#dc2626');
  } else {
    g.addColorStop(0, '#fffbeb');
    g.addColorStop(0.5, '#fde047');
    g.addColorStop(1, '#f97316');
  }
  ctx.fillStyle = g;
  ctx.fillText(label, x, y);

  if (protection || redWarn || yellowProt) {
    const tag = protection ? '红保触发' : redWarn ? '临近红保' : '黄保减伤';
    ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(tag).width + 14;
    const tx = align === 'left' ? x : x - tw;
    const ty = y + 7;
    ctx.fillStyle = protection || redWarn ? 'rgba(127, 29, 29, 0.88)' : 'rgba(113, 63, 18, 0.88)';
    ctx.strokeStyle = protection || redWarn ? '#f87171' : '#facc15';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = protection || redWarn ? '#fecaca' : '#fef08a';
    ctx.fillText(tag, tx + tw / 2, ty + 12.5);
  }
  ctx.restore();
}

function drawOpening(ctx: CanvasRenderingContext2D, world: WorldState, w: number, h: number) {
  const left = world.openingFrames - world.frame;
  const live = left <= 0;
  if (left <= -24) return;
  const elapsed = OPENING_FRAMES - left;
  const age = live ? -left : ((elapsed % FIXED_FPS) + FIXED_FPS) % FIXED_FPS;
  const scale = 1 + 0.2 * Math.max(0, 1 - age / 10) ** 2;
  ctx.save();
  ctx.translate(w / 2, h * 0.41);
  ctx.scale(scale, scale);
  ctx.globalAlpha = live ? Math.min(1, (24 - age) / 12) : 1;
  if (!live) {
    ctx.fillStyle = 'rgba(7,15,32,.78)';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffce76';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 56, -Math.PI / 2, Math.PI * (1.5 - (2 * age) / FIXED_FPS));
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = live ? 'italic 900 56px sans-serif' : '900 80px sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#151528';
  const label = live ? 'FIGHT!' : String(Math.ceil(left / FIXED_FPS));
  const gold = ctx.createLinearGradient(0, -30, 0, 32);
  gold.addColorStop(0, '#fff9df');
  gold.addColorStop(1, '#ffad40');
  ctx.fillStyle = gold;
  ctx.strokeText(label, 0, 3);
  ctx.fillText(label, 0, 3);
  ctx.restore();
}
