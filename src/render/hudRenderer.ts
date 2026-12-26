import { FIXED_FPS, MAX_CHAKRA } from '../core/constants';
import type { FighterEntity, NinjaConfig, WorldState } from '../core/types';
import type { SessionStatusInfo } from '../net/types';

const portraitCache = new Map<string, HTMLImageElement>();

export function getPortraitImage(url?: string): HTMLImageElement | null {
  if (!url) return null;
  let img = portraitCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    portraitCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawPlayerBar(
  ctx: CanvasRenderingContext2D,
  fighter: FighterEntity,
  config: NinjaConfig,
  side: 'left' | 'right',
  canvasWidth: number,
  isLocal: boolean
): void {
  const avatarSize = 48;
  const barW = 312;
  const barH = 20;
  const margin = 18;
  const y = 26;

  const avatarX = side === 'left' ? margin : canvasWidth - margin - avatarSize;
  const avatarY = 14;
  const barX =
    side === 'left'
      ? avatarX + avatarSize + 10
      : avatarX - 10 - barW;
  const hpRatio = Math.max(0, fighter.hp / fighter.maxHp);

  ctx.save();

  // 角色头像框（接入立绘）
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 10);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.clip();

  const img = getPortraitImage(config.portraitUrl);
  if (img) {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (config.portraitCrop) {
      const sx = iw * config.portraitCrop.x;
      const sy = ih * config.portraitCrop.y;
      const s = Math.min(iw, ih) * config.portraitCrop.size;
      ctx.drawImage(img, sx, sy, s, s, avatarX, avatarY, avatarSize, avatarSize);
    } else {
      const srcH = Math.min(ih, iw * 0.95);
      ctx.drawImage(img, 0, 0, iw, srcH, avatarX, avatarY, avatarSize, avatarSize);
    }
  } else {
    ctx.fillStyle = fighter.slot === 0 ? '#f97316' : '#38bdf8';
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
  }
  ctx.restore();

  ctx.strokeStyle =
    fighter.berserkFrames > 0
      ? '#ef4444'
      : fighter.empoweredBasicFrames > 0
        ? '#facc15'
        : fighter.slot === 0
          ? '#f97316'
          : '#38bdf8';
  ctx.lineWidth = fighter.berserkFrames > 0 ? 3 : 2.5;
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 10);
  ctx.stroke();

  // 名称与状态提示（无刀 / 强化平A / 红眼狂暴 / 加速 / 减速）
  ctx.font = 'bold 13px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = fighter.berserkFrames > 0 ? '#fca5a5' : fighter.slowFrames > 0 ? '#7dd3fc' : '#f8fafc';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  const tag = isLocal ? ' [你]' : '';
  const statusTag = fighter.berserkFrames > 0
    ? ` · ★红眼狂暴 ${Math.ceil(fighter.berserkFrames / FIXED_FPS)}s`
    : fighter.speedBoostFrames > 0
      ? ` · ⚡外挂加速 ${Math.ceil(fighter.speedBoostFrames / FIXED_FPS)}s`
      : fighter.slowFrames > 0
        ? ` · ❄寒气减速 ${Math.ceil(fighter.slowFrames / FIXED_FPS)}s`
        : fighter.weaponDropped
          ? ' · 无刀(禁平A)'
          : fighter.empoweredBasicFrames > 0
            ? ' · ★强化平A就绪'
            : '';
  ctx.fillText(
    `${config.name}（${config.title}）${tag}${statusTag}`,
    side === 'left' ? barX : barX + barW,
    y - 7
  );

  // 血条背景
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(barX - 2, y - 2, barW + 4, barH + 4);

  // 血条填充
  const grad = ctx.createLinearGradient(barX, y, barX + barW, y);
  if (hpRatio > 0.35) {
    grad.addColorStop(0, '#22c55e');
    grad.addColorStop(1, '#84cc16');
  } else {
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(1, '#f97316');
  }
  ctx.fillStyle = grad;
  const fillW = Math.round(barW * hpRatio);
  if (side === 'left') {
    ctx.fillRect(barX, y, fillW, barH);
  } else {
    ctx.fillRect(barX + (barW - fillW), y, fillW, barH);
  }

  // 血量数字
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = side === 'left' ? 'right' : 'left';
  ctx.fillText(
    `${fighter.hp} / ${fighter.maxHp}`,
    side === 'left' ? barX + barW - 6 : barX + 6,
    y + 14
  );

  // 4 颗奥义豆（查克拉豆）
  const beanY = y + barH + 14;
  for (let i = 0; i < MAX_CHAKRA; i++) {
    const bx = side === 'left' ? barX + 10 + i * 22 : barX + barW - 10 - i * 22;
    ctx.beginPath();
    ctx.arc(bx, beanY, 6.5, 0, Math.PI * 2);
    if (i < fighter.chakra) {
      ctx.fillStyle = fighter.chakra >= MAX_CHAKRA ? '#38bdf8' : '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // 技能与替身术 CD 徽章
  const badges = [
    {
      label: fighter.weaponDropped ? '无刀' : '1技',
      cd: fighter.skill1CooldownFrames,
      color: fighter.weaponDropped ? '#64748b' : '#38bdf8',
    },
    { label: '2技', cd: fighter.skill2CooldownFrames, color: '#a855f7' },
    { label: '替身', cd: fighter.subCooldownFrames, color: '#f97316' },
  ];

  badges.forEach((b, idx) => {
    const bw = 48;
    const bh = 20;
    const bx =
      side === 'left'
        ? barX + 106 + idx * (bw + 6)
        : barX + barW - 106 - (idx + 1) * bw - idx * 6;
    const by = y + barH + 4;

    ctx.fillStyle = b.cd > 0 ? 'rgba(15, 23, 42, 0.85)' : b.color;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(bx, by, bw, bh);

    ctx.font = 'bold 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = b.cd > 0 ? '#94a3b8' : '#0f172a';
    const text = b.cd > 0 ? `${Math.ceil(b.cd / FIXED_FPS)}s` : b.label;
    ctx.fillText(text, bx + bw / 2, by + 14);
  });

  ctx.restore();
}

export function renderHud(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  configs: [NinjaConfig, NinjaConfig],
  status: SessionStatusInfo,
  canvasWidth: number,
  canvasHeight: number
): void {
  drawPlayerBar(ctx, world.fighters[0], configs[0], 'left', canvasWidth, status.localSlot === 0);
  drawPlayerBar(
    ctx,
    world.fighters[1],
    configs[1],
    'right',
    canvasWidth,
    status.mode === 'online' && status.localSlot === 1
  );

  // 中央回合倒计时
  const seconds = Math.ceil(world.roundTimerFrames / FIXED_FPS);
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(canvasWidth / 2 - 32, 16, 64, 40);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.strokeRect(canvasWidth / 2 - 32, 16, 64, 40);
  ctx.font = '900 23px monospace';
  ctx.fillStyle = seconds <= 10 ? '#f87171' : '#fef08a';
  ctx.textAlign = 'center';
  ctx.fillText(String(seconds).padStart(2, '0'), canvasWidth / 2, 44);
  ctx.restore();

  // 连击大字
  const p2Combo = world.fighters[1].comboCount;
  if (p2Combo >= 2) {
    drawComboBanner(ctx, 44, 130, p2Combo, world.fighters[1].protectionActive, 'left');
  }
  const p1Combo = world.fighters[0].comboCount;
  if (p1Combo >= 2) {
    drawComboBanner(ctx, canvasWidth - 44, 130, p1Combo, world.fighters[0].protectionActive, 'right');
  }

  // 底部架构与联机同步状态条
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(0, canvasHeight - 24, canvasWidth, 24);
  ctx.font = '11px monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.textAlign = 'left';
  const modeLabel =
    status.mode === 'online'
      ? `ONLINE 房间:${status.roomCode ?? '-'} | Ping:${status.pingMs ?? '--'}ms | Desync:${status.desyncCount}`
      : status.mode === 'local2p'
        ? 'LOCAL 2P 同屏对战'
        : 'TRAINING 陪练 AI';
  ctx.fillText(
    `${modeLabel}  |  Frame:${world.frame}  |  Hash:0x${status.lastHash.toString(16).padStart(8, '0')}`,
    12,
    canvasHeight - 8
  );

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
  align: 'left' | 'right'
): void {
  ctx.save();
  ctx.textAlign = align;
  ctx.font = '900 34px "Segoe UI", sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  const label = `${hits} HIT`;
  ctx.strokeText(label, x, y);
  ctx.fillStyle = protection ? '#f87171' : '#facc15';
  ctx.fillText(label, x, y);

  if (protection) {
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('红保触发', x, y + 18);
  }
  ctx.restore();
}
