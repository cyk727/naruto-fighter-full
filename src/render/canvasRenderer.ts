import {
  ARENA_MAX_Z_PX,
  ARENA_MIN_Z_PX,
  ARENA_WIDTH_PX,
  fromFp,
} from '../core/constants';
import {
  getFighterHurtbox,
  getMoveHitbox3D,
  getProjectileHitbox3D,
  hasSuperArmor,
} from '../core/combat';
import type {
  DecoyEntity,
  FighterEntity,
  NinjaConfig,
  ProjectileEntity,
  WorldState,
} from '../core/types';
import type { SessionStatusInfo } from '../net/types';
import { Camera25D } from './camera';
import { renderHud } from './hudRenderer';
import { VfxSystem } from './vfxSystem';

export const GROUND_BASE_Y = 250;

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  public readonly camera = new Camera25D();
  public readonly vfx = new VfxSystem();
  public showDebugBoxes = true;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D canvas context');
    }
    this.canvas = canvas;
    this.ctx = ctx;
  }

  public render(
    world: WorldState,
    configs: [NinjaConfig, NinjaConfig],
    status: SessionStatusInfo
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    this.camera.update(world, w, world.events);
    this.vfx.ingestEvents(world.events);
    this.vfx.update();

    ctx.save();
    ctx.translate(this.camera.shakeX, this.camera.shakeY);

    // 1. 决斗场背景与 2.5D 透视地面
    this.drawStage(ctx, w, h, this.camera.x);

    // 奥义全屏暗化演出层
    if (this.camera.ultimateFlashFrames > 0) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Z 轴深度排序绘制（角色 + 木桩 + 飞行道具）
    type RenderItem =
      | { kind: 'fighter'; z: number; entity: FighterEntity; cfg: NinjaConfig }
      | { kind: 'decoy'; z: number; entity: DecoyEntity }
      | { kind: 'projectile'; z: number; entity: ProjectileEntity };

    const items: RenderItem[] = [
      { kind: 'fighter', z: world.fighters[0].z, entity: world.fighters[0], cfg: configs[0] },
      { kind: 'fighter', z: world.fighters[1].z, entity: world.fighters[1], cfg: configs[1] },
      ...world.decoys.map((d) => ({ kind: 'decoy' as const, z: d.z, entity: d })),
      ...world.projectiles.map((p) => ({ kind: 'projectile' as const, z: p.z, entity: p })),
    ];
    items.sort((a, b) => a.z - b.z);

    for (const item of items) {
      if (item.kind === 'fighter') {
        this.drawFighter(ctx, item.entity, item.cfg, this.camera.x);
      } else if (item.kind === 'decoy') {
        this.drawDecoy(ctx, item.entity, this.camera.x);
      } else {
        this.drawProjectile(ctx, item.entity, this.camera.x);
      }
    }

    // 3. 粒子与飘字特效
    this.vfx.render(ctx, this.camera.x, GROUND_BASE_Y);

    // 4. 奥义横幅演出
    if (this.camera.ultimateFlashFrames > 10) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(0, h / 2 - 44, w, 74);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, h / 2 - 44);
      ctx.lineTo(w, h / 2 - 44);
      ctx.moveTo(0, h / 2 + 30);
      ctx.lineTo(w, h / 2 + 30);
      ctx.stroke();
      ctx.font = 'italic 900 32px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.fillText(this.camera.ultimateBannerText, w / 2, h / 2 + 4);
      ctx.restore();
    }

    ctx.restore();

    // 5. 顶部 HUD 与底部同步信息（不随镜头震动）
    renderHud(ctx, world, configs, status, w, h);
  }

  private drawStage(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number
  ): void {
    // 夕阳天空渐变（木叶决斗场风格）
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_BASE_Y);
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.55, '#7c2d12');
    sky.addColorStop(1, '#ea580c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, GROUND_BASE_Y);

    // 远景夕阳
    ctx.fillStyle = 'rgba(254, 240, 138, 0.82)';
    ctx.beginPath();
    ctx.arc(w * 0.5 - camX * 0.08, 128, 46, 0, Math.PI * 2);
    ctx.fill();

    // 远景山脉视差
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_BASE_Y);
    for (let x = -100; x <= w + 160; x += 120) {
      const worldOffset = x + camX * 0.25;
      const peak = 52 + Math.sin(worldOffset * 0.011) * 28 + Math.cos(worldOffset * 0.023) * 18;
      ctx.lineTo(x, GROUND_BASE_Y - peak);
    }
    ctx.lineTo(w, GROUND_BASE_Y);
    ctx.closePath();
    ctx.fill();

    // 木叶演习场围栏（中景视差）
    const fenceY = GROUND_BASE_Y - 34;
    ctx.fillStyle = '#451a03';
    ctx.fillRect(0, fenceY + 12, w, 6);
    ctx.fillRect(0, fenceY + 24, w, 5);
    for (let wx = 0; wx <= ARENA_WIDTH_PX; wx += 90) {
      const sx = wx - camX;
      if (sx < -20 || sx > w + 20) continue;
      ctx.fillStyle = '#78350f';
      ctx.fillRect(sx - 5, fenceY, 10, 36);
    }

    // 2.5D 可行走地面（Z: 0 ~ 250）
    const groundGrad = ctx.createLinearGradient(0, GROUND_BASE_Y, 0, h);
    groundGrad.addColorStop(0, '#a16207');
    groundGrad.addColorStop(0.45, '#854d0e');
    groundGrad.addColorStop(1, '#422006');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, GROUND_BASE_Y, w, h - GROUND_BASE_Y);

    // Z 轴纵深参考线（让玩家清晰感知上下错位空间）
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.14)';
    ctx.lineWidth = 1;
    for (let z = ARENA_MIN_Z_PX; z <= ARENA_MAX_Z_PX; z += 50) {
      const sy = GROUND_BASE_Y + z;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // X 轴透视网格线
    for (let wx = 0; wx <= ARENA_WIDTH_PX; wx += 140) {
      const sx = wx - camX;
      ctx.beginPath();
      ctx.moveTo(sx, GROUND_BASE_Y);
      ctx.lineTo(sx, GROUND_BASE_Y + ARENA_MAX_Z_PX);
      ctx.stroke();
    }
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    f: FighterEntity,
    cfg: NinjaConfig,
    camX: number
  ): void {
    const sx = fromFp(f.x) - camX;
    const groundY = GROUND_BASE_Y + fromFp(f.z);
    const altitude = fromFp(f.y);
    const sy = groundY - altitude;

    // 地面投影（随高度缩小）
    const shadowScale = Math.max(0.45, 1 - altitude / 280);
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, groundY, 26 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();

    // 无敌闪烁 / 红保特效
    if (f.invulnFrames > 0 && Math.floor(f.invulnFrames / 3) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    const armored = hasSuperArmor(f, cfg);

    // 角色朝向翻转绘制（占位火柴人忍者骨骼，后续无缝替换为精灵/Spine）
    ctx.translate(sx, sy);

    // 倒地 / KO 躺平旋转
    if (f.state === 'KNOCKDOWN' || f.state === 'KO') {
      ctx.translate(0, -14);
      ctx.rotate((-f.facing * Math.PI) / 2.2);
    } else if (f.state === 'AIRBORNE') {
      ctx.translate(0, -34);
      ctx.rotate(-f.facing * 0.45);
      ctx.translate(0, 34);
    } else if (f.state === 'HITSTUN') {
      ctx.translate(-f.facing * 6, 0);
    }

    ctx.scale(f.facing, 1);

    // 霸体金光 / 红保红光描边
    if (armored || f.protectionActive) {
      ctx.save();
      ctx.strokeStyle = f.protectionActive ? '#ef4444' : '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, -44, 28, 48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const walkBob =
      f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.45) * 4 : 0;

    // 腿部
    const legSwing = f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.45) * 11 : 0;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -32 + walkBob);
    ctx.lineTo(-10 - legSwing, -4);
    ctx.moveTo(6, -32 + walkBob);
    ctx.lineTo(10 + legSwing, -4);
    ctx.stroke();

    // 躯干（白盒占位，按 P1 / P2 阵营区分配色，后续接入具体角色资源）
    const bodyColor =
      cfg.id === 'prototype'
        ? f.slot === 0
          ? '#f97316'
          : '#38bdf8'
        : cfg.primaryColor;
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-14, -68 + walkBob, 28, 38, 7);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 领口/护额飘带
    ctx.strokeStyle = cfg.headbandColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-10, -76 + walkBob);
    ctx.quadraticCurveTo(-28, -74 + walkBob, -34, -62 + walkBob);
    ctx.stroke();

    // 头部
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -78 + walkBob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 忍者护额
    ctx.fillStyle = cfg.headbandColor;
    ctx.fillRect(-13, -86 + walkBob, 26, 6);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-5, -85 + walkBob, 11, 4);

    // 攻击招式视觉特效（螺旋丸 / 千鸟 / 斩击）
    if (f.state === 'ATTACK' && f.currentMove) {
      const move = cfg.moves[f.currentMove];
      this.drawMoveVisual(ctx, move.visualStyle, f.stateFrame, cfg.accentColor);
    }

    ctx.restore();

    // 玩家头顶状态标签（便于测试状态机与技能）
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = f.slot === 0 ? '#fed7aa' : '#c7d2fe';
    const stateLabel =
      f.state === 'ATTACK' && f.currentMove
        ? `${f.currentMove}(${f.stateFrame}f)`
        : f.state;
    ctx.fillText(`P${f.slot + 1} ${stateLabel}`, sx, sy - 98);
    ctx.restore();

    // 调试用 3D 判定框与受击框
    if (this.showDebugBoxes) {
      const hurt = getFighterHurtbox(f, cfg);
      this.drawDebugBox(ctx, hurt, camX, 'rgba(34, 197, 94, 0.2)', '#22c55e');

      if (f.state === 'ATTACK' && f.currentMove) {
        const move = cfg.moves[f.currentMove];
        for (const hb of move.hitboxes) {
          if (f.stateFrame >= hb.startFrame && f.stateFrame <= hb.endFrame) {
            const box = getMoveHitbox3D(f, hb);
            this.drawDebugBox(ctx, box, camX, 'rgba(239, 68, 68, 0.28)', '#ef4444');
          }
        }
      }
    }
  }

  private drawMoveVisual(
    ctx: CanvasRenderingContext2D,
    style: string,
    frame: number,
    accentColor: string
  ): void {
    ctx.save();
    if (style === 'RASENGAN' || style === 'ULTIMATE') {
      const radius = style === 'ULTIMATE' ? 42 + (frame % 6) * 2 : 20 + (frame % 4);
      const cx = style === 'ULTIMATE' ? 48 : 34;
      const grad = ctx.createRadialGradient(cx, -48, 3, cx, -48, radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, -48, radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'CHIDORI') {
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(16, -48);
        ctx.lineTo(36 + i * 10, -48 + ((frame * 7 + i * 13) % 24) - 12);
        ctx.lineTo(64, -44);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(24, -46, 26, -0.9, 0.9);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDecoy(ctx: CanvasRenderingContext2D, d: DecoyEntity, camX: number): void {
    const sx = fromFp(d.x) - camX;
    const sy = GROUND_BASE_Y + fromFp(d.z) - fromFp(d.y);
    ctx.save();
    ctx.globalAlpha = Math.min(1, d.remainingFrames / 16);
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx - 12, sy - 42, 24, 40, 6);
    ctx.fill();
    ctx.stroke();
    // 木纹年轮
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 40, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    p: ProjectileEntity,
    camX: number
  ): void {
    const sx = fromFp(p.x) - camX;
    const groundY = GROUND_BASE_Y + fromFp(p.z);
    const sy = groundY - fromFp(p.y) - fromFp(p.height) / 2;
    const r = fromFp(p.width) / 2;

    // 地面影子
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.beginPath();
    ctx.ellipse(sx, groundY, r * 0.7, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 豪火球 / 飞行道具主体
    const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, r);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.5, '#f97316');
    grad.addColorStop(1, 'rgba(220, 38, 38, 0.15)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (this.showDebugBoxes) {
      this.drawDebugBox(ctx, getProjectileHitbox3D(p), camX, 'rgba(249, 115, 22, 0.25)', '#f97316');
    }
  }

  private drawDebugBox(
    ctx: CanvasRenderingContext2D,
    box: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
    camX: number,
    fill: string,
    stroke: string
  ): void {
    const midZ = fromFp((box.minZ + box.maxZ) / 2);
    const x1 = fromFp(box.minX) - camX;
    const x2 = fromFp(box.maxX) - camX;
    const yBottom = GROUND_BASE_Y + midZ - fromFp(box.minY);
    const yTop = GROUND_BASE_Y + midZ - fromFp(box.maxY);

    ctx.save();
    // 空中判定矩形
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x1, yTop, x2 - x1, yBottom - yTop);
    ctx.strokeRect(x1, yTop, x2 - x1, yBottom - yTop);

    // 地面 Z 轴纵深覆盖投影
    const zTop = GROUND_BASE_Y + fromFp(box.minZ);
    const zBot = GROUND_BASE_Y + fromFp(box.maxZ);
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x1, zTop, x2 - x1, zBot - zTop);
    ctx.restore();
  }
}
