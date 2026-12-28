import { OPENING_FRAMES } from '../core/constants';
import type { NinjaConfig, PlayerSlot, WorldState } from '../core/types';
import { drawPortrait } from '../render/hudRenderer';

export interface PlayerMatchStats {
  totalDamage: number;
  maxComboHits: number;
  maxComboDamage: number;
  ultimatesCast: number;
  ultimateHits: number;
  perfectGuards: number;
  substitutionsUsed: number;
  scrollsUsed: number;
  roundsWon: number;
}

export interface MatchSummary {
  winnerSlot: PlayerSlot | -1;
  durationSec: number;
  totalRounds: number;
  isTeam3v3: boolean;
  isUrf: boolean;
  stageName: string;
  p1TeamIds: string[];
  p2TeamIds: string[];
  p1Defeated: number;
  p2Defeated: number;
  players: [PlayerMatchStats, PlayerMatchStats];
  mvpSlot: PlayerSlot;
  mvpTitle: string;
  mvpSubtitle: string;
}

function emptyStats(): PlayerMatchStats {
  return {
    totalDamage: 0,
    maxComboHits: 0,
    maxComboDamage: 0,
    ultimatesCast: 0,
    ultimateHits: 0,
    perfectGuards: 0,
    substitutionsUsed: 0,
    scrollsUsed: 0,
    roundsWon: 0,
  };
}

/**
 * 纯表现层战绩统计器：每逻辑帧只读消费 WorldState 与 GameEvent，绝不干涉确定性内核
 */
export class MatchStatsTracker {
  private players: [PlayerMatchStats, PlayerMatchStats] = [emptyStats(), emptyStats()];
  private lastFrame = -1;

  public reset(): void {
    this.players = [emptyStats(), emptyStats()];
    this.lastFrame = -1;
  }

  public consumeFrame(world: WorldState): void {
    if (world.frame <= 1 && this.lastFrame > 1) {
      this.reset();
    }
    if (world.frame === this.lastFrame) return;
    this.lastFrame = world.frame;

    for (const ev of world.events) {
      switch (ev.type) {
        case 'HIT': {
          const atk = this.players[ev.attackerSlot];
          atk.totalDamage += ev.damage;
          if (ev.isUltimate) atk.ultimateHits += 1;
          break;
        }
        case 'ULTIMATE_CAST':
          this.players[ev.slot].ultimatesCast += 1;
          break;
        case 'GUARD_SUCCESS':
          this.players[ev.slot].perfectGuards += 1;
          break;
        case 'SUBSTITUTION':
          this.players[ev.slot].substitutionsUsed += 1;
          break;
        case 'SCROLL_CAST':
          this.players[ev.slot].scrollsUsed += 1;
          break;
        case 'ROUND_END':
          if (ev.winnerSlot === 0 || ev.winnerSlot === 1) {
            this.players[ev.winnerSlot].roundsWon += 1;
          }
          break;
        case 'KO':
          if (ev.winnerSlot === 0 || ev.winnerSlot === 1) {
            this.players[ev.winnerSlot].roundsWon += 1;
          }
          break;
      }
    }

    // 实时追踪最大连击数与单套最大伤害
    for (const defenderSlot of [0, 1] as const) {
      const attackerSlot: PlayerSlot = defenderSlot === 0 ? 1 : 0;
      const def = world.fighters[defenderSlot];
      const atkStats = this.players[attackerSlot];
      if (def.comboCount > atkStats.maxComboHits) {
        atkStats.maxComboHits = def.comboCount;
      }
      if (def.comboDamage > atkStats.maxComboDamage) {
        atkStats.maxComboDamage = def.comboDamage;
      }
    }
  }

  public buildSummary(
    world: WorldState,
    configs: [NinjaConfig, NinjaConfig],
    stageName: string
  ): MatchSummary {
    const winner = world.winnerSlot ?? -1;
    const isTeam3v3 = world.teams[0].rosterIds.length > 1;
    const mvpSlot: PlayerSlot =
      winner === 0 || winner === 1
        ? winner
        : this.players[0].totalDamage >= this.players[1].totalDamage
          ? 0
          : 1;
    const mvpStats = this.players[mvpSlot];
    const mvpDefeated = world.teams[mvpSlot].defeatedCount;
    const mvpNinja = configs[mvpSlot];
    const { title, subtitle } = pickMvpTitle(
      mvpStats,
      mvpNinja,
      isTeam3v3,
      mvpDefeated,
      winner === mvpSlot
    );

    return {
      winnerSlot: winner,
      durationSec: Math.max(
        1,
        Math.round(
          (world.frame - (world.openingFrames > 0 ? OPENING_FRAMES * world.roundNumber : 0)) / 60
        )
      ),
      totalRounds: world.roundNumber,
      isTeam3v3,
      isUrf: world.matchRule === 'URF',
      stageName,
      p1TeamIds: [...world.teams[0].rosterIds],
      p2TeamIds: [...world.teams[1].rosterIds],
      p1Defeated: world.teams[0].defeatedCount,
      p2Defeated: world.teams[1].defeatedCount,
      players: [{ ...this.players[0] }, { ...this.players[1] }],
      mvpSlot,
      mvpTitle: title,
      mvpSubtitle: subtitle,
    };
  }
}

function pickMvpTitle(
  s: PlayerMatchStats,
  ninja: NinjaConfig,
  is3v3: boolean,
  ownDefeated: number,
  won: boolean
): { title: string; subtitle: string } {
  if (won && is3v3 && ownDefeated === 0) {
    return { title: '👑 一穿三战神', subtitle: `${ninja.name}单挑通关，全场零阵亡统治决斗场！` };
  }
  if (s.perfectGuards >= 3) {
    return { title: '🛡️ 防反宗师', subtitle: `单局 ${s.perfectGuards} 次完美格挡，把对手心理防线打穿！` };
  }
  if (s.maxComboHits >= 10) {
    return { title: '⚡ 连招艺术家', subtitle: `打出 ${s.maxComboHits} HIT 华丽连段，单套轰出 ${s.maxComboDamage} 伤！` };
  }
  if (s.ultimatesCast >= 2 && s.ultimateHits >= 3) {
    return { title: '💥 奥义毁灭者', subtitle: `全场狂轰 ${s.ultimatesCast} 次奥义终结，火力压制拉满！` };
  }
  if (ninja.id === 'sikong_thunder') {
    return { title: '⚡ 罚肘雷霆王', subtitle: '敬肘不吃吃罚肘，以雷霆击碎黑暗！' };
  }
  if (ninja.id === 'waigua_puppy') {
    return { title: '🎲 科技外挂王', subtitle: '运气也是实力，外挂三连把对面秀晕！' };
  }
  if (ninja.id === 'naiwa_frog') {
    return { title: '🐸 魔性大笑家', subtitle: '一边太极回血一边魔性精神攻击！' };
  }
  if (ninja.id === 'xiaoheizi_kun') {
    return { title: '🏀 练习两年半宗师', subtitle: '铁山靠配只因篮球，聚光灯全场最靓！' };
  }
  if (s.substitutionsUsed >= 3) {
    return { title: '🪵 替身反杀大师', subtitle: `精准 ${s.substitutionsUsed} 次替身绕后，极限拉扯翻盘！` };
  }
  return {
    title: '🏆 决斗场 MVP',
    subtitle: `${ninja.name}总计输出 ${s.totalDamage} 伤害，拿下本场胜利！`,
  };
}

/**
 * 渲染 1080×720 战报分享海报 PNG（供一键保存发微信群炫耀）
 */
export function renderMatchPosterBlob(
  summary: MatchSummary,
  resolveName: (id: string) => string
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  // 背景暗夜金纹海报底板
  const bg = ctx.createLinearGradient(0, 0, 1080, 720);
  bg.addColorStop(0, '#071122');
  bg.addColorStop(0.5, '#0f203b');
  bg.addColorStop(1, '#060c18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 720);

  // 左右红蓝阵营光晕
  const g1 = ctx.createRadialGradient(220, 220, 20, 220, 220, 360);
  g1.addColorStop(0, 'rgba(239, 68, 68, 0.25)');
  g1.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 540, 520);

  const g2 = ctx.createRadialGradient(860, 220, 20, 860, 220, 360);
  g2.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
  g2.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(540, 0, 540, 520);

  // 金色外框
  ctx.strokeStyle = 'rgba(237, 198, 138, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, 1036, 676);

  // 顶部标题与赛制标签
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = '900 44px STKaiti, KaiTi, serif';
  const headline =
    summary.winnerSlot === -1
      ? '忍界决斗场 · 势均力敌平局'
      : `忍界决斗场 · P${summary.winnerSlot + 1} 胜出！`;
  ctx.fillText(headline, 540, 82);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  const modeTags = [
    summary.isTeam3v3 ? '3v3 车轮战' : '1v1 单挑',
    summary.isUrf ? '⚡无限火力' : '标准赛制',
    summary.stageName,
    `用时 ${summary.durationSec} 秒`,
  ].join('  ·  ');
  ctx.fillText(modeTags, 540, 118);

  // MVP 荣耀横幅
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(140, 142, 800, 90, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 32px "Microsoft YaHei", sans-serif';
  ctx.fillText(`P${summary.mvpSlot + 1}  ${summary.mvpTitle}`, 540, 183);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px "Microsoft YaHei", sans-serif';
  ctx.fillText(summary.mvpSubtitle, 540, 217);

  // 双方头像队列
  const drawTeamRow = (ids: string[], defeated: number, startX: number, label: string, color: string) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.font = '900 24px "Microsoft YaHei", sans-serif';
    ctx.fillText(label, startX, 276);
    ids.forEach((id, i) => {
      const x = startX + i * 116;
      const y = 290;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = i < defeated ? '#475569' : color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, 86, 86, 12);
      ctx.fill();
      ctx.save();
      ctx.clip();
      if (i < defeated) ctx.globalAlpha = 0.4;
      drawPortrait(ctx, id, x, y, 86);
      ctx.restore();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(resolveName(id), x + 43, y + 108);
      ctx.restore();
    });
  };

  drawTeamRow(summary.p1TeamIds, summary.p1Defeated, 78, `1P 阵营 (${summary.players[0].roundsWon} 胜)`, '#fb923c');
  drawTeamRow(summary.p2TeamIds, summary.p2Defeated, 650, `2P 阵营 (${summary.players[1].roundsWon} 胜)`, '#38bdf8');

  // 中央数据对比条
  const rows: Array<[string, number, number]> = [
    ['总伤害输出', summary.players[0].totalDamage, summary.players[1].totalDamage],
    ['最高连击数 (HIT)', summary.players[0].maxComboHits, summary.players[1].maxComboHits],
    ['单套最高伤害', summary.players[0].maxComboDamage, summary.players[1].maxComboDamage],
    ['奥义施放次数', summary.players[0].ultimatesCast, summary.players[1].ultimatesCast],
    ['替身 / 完美格挡', summary.players[0].substitutionsUsed + summary.players[0].perfectGuards, summary.players[1].substitutionsUsed + summary.players[1].perfectGuards],
  ];

  rows.forEach(([label, v1, v2], idx) => {
    const y = 450 + idx * 46;
    const maxV = Math.max(1, v1, v2);
    // 左条 (P1)
    const w1 = Math.round((v1 / maxV) * 310);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
    ctx.fillRect(110, y - 16, 310, 22);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(420 - w1, y - 16, w1, 22);
    // 右条 (P2)
    const w2 = Math.round((v2 / maxV) * 310);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fillRect(660, y - 16, 310, 22);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(660, y - 16, w2, 22);

    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(label, 540, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fed7aa';
    ctx.fillText(String(v1), 98, y);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(String(v2), 982, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.font = '600 15px "Microsoft YaHei", sans-serif';
  ctx.fillText('忍界决斗场 · 120Hz 原生流畅格斗 · 扫码/点链即开即玩', 540, 682);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
