import {
  ARENA_MAX_Z_PX,
  ARENA_MIN_Z_PX,
  ARENA_WIDTH_PX,
  GROUND_WEAPON_LIFETIME_FRAMES,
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
  GroundItemEntity,
  NinjaConfig,
  ProjectileEntity,
  WorldState,
} from '../core/types';
import type { SessionStatusInfo } from '../net/types';
import { Camera25D } from './camera';
import {
  drawSnowballProjectile,
  drawWanziMoveVisual,
  drawWanziPuppyModel,
} from './fighters/wanziRenderer';
import { getPortraitImage, renderHud } from './hudRenderer';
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

    // 2. Z 轴深度排序绘制（角色 + 掉落短刀 + 木桩 + 飞行道具）
    type RenderItem =
      | { kind: 'fighter'; z: number; entity: FighterEntity; cfg: NinjaConfig }
      | { kind: 'decoy'; z: number; entity: DecoyEntity }
      | { kind: 'groundItem'; z: number; entity: GroundItemEntity }
      | { kind: 'projectile'; z: number; entity: ProjectileEntity };

    const items: RenderItem[] = [
      { kind: 'fighter', z: world.fighters[0].z, entity: world.fighters[0], cfg: configs[0] },
      { kind: 'fighter', z: world.fighters[1].z, entity: world.fighters[1], cfg: configs[1] },
      ...world.decoys.map((d) => ({ kind: 'decoy' as const, z: d.z, entity: d })),
      ...world.groundItems.map((g) => ({ kind: 'groundItem' as const, z: g.z, entity: g })),
      ...world.projectiles.map((p) => ({ kind: 'projectile' as const, z: p.z, entity: p })),
    ];
    items.sort((a, b) => a.z - b.z);

    for (const item of items) {
      if (item.kind === 'fighter') {
        this.drawFighter(ctx, item.entity, item.cfg, this.camera.x, world.frame);
      } else if (item.kind === 'decoy') {
        this.drawDecoy(ctx, item.entity, this.camera.x);
      } else if (item.kind === 'groundItem') {
        this.drawGroundDagger(ctx, item.entity, this.camera.x, world.frame);
      } else {
        this.drawProjectile(ctx, item.entity, this.camera.x, world.frame);
      }
    }

    // 3. 粒子与飘字特效
    this.vfx.render(ctx, this.camera.x, GROUND_BASE_Y);

    // 4. 奥义横幅演出（带立绘特写）
    if (this.camera.ultimateFlashFrames > 10) {
      const casterCfg = configs[this.camera.ultimateCasterSlot];
      const portrait = getPortraitImage(casterCfg.portraitUrl);
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(0, h / 2 - 52, w, 92);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, h / 2 - 52);
      ctx.lineTo(w, h / 2 - 52);
      ctx.moveTo(0, h / 2 + 40);
      ctx.lineTo(w, h / 2 + 40);
      ctx.stroke();

      if (portrait) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(w / 2 - 220, h / 2 - 49, 86, 86);
        ctx.clip();
        const iw = portrait.naturalWidth;
        const ih = portrait.naturalHeight;
        if (casterCfg.portraitCrop) {
          const sx = iw * casterCfg.portraitCrop.x;
          const sy = ih * casterCfg.portraitCrop.y;
          const s = Math.min(iw, ih) * casterCfg.portraitCrop.size;
          ctx.drawImage(portrait, sx, sy, s, s, w / 2 - 220, h / 2 - 49, 86, 86);
        } else {
          ctx.drawImage(portrait, 0, 0, iw, iw, w / 2 - 220, h / 2 - 49, 86, 86);
        }
        ctx.restore();
      }

      ctx.font = 'italic 900 32px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(this.camera.ultimateBannerText, w / 2 + 30, h / 2 + 4);
      ctx.restore();
    }

    ctx.restore();

    // 5. 顶部 HUD 与底部同步信息
    renderHud(ctx, world, configs, status, w, h);
  }

  private drawStage(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number
  ): void {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_BASE_Y);
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.55, '#7c2d12');
    sky.addColorStop(1, '#ea580c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, GROUND_BASE_Y);

    ctx.fillStyle = 'rgba(254, 240, 138, 0.82)';
    ctx.beginPath();
    ctx.arc(w * 0.5 - camX * 0.08, 128, 46, 0, Math.PI * 2);
    ctx.fill();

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

    const groundGrad = ctx.createLinearGradient(0, GROUND_BASE_Y, 0, h);
    groundGrad.addColorStop(0, '#a16207');
    groundGrad.addColorStop(0.45, '#854d0e');
    groundGrad.addColorStop(1, '#422006');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, GROUND_BASE_Y, w, h - GROUND_BASE_Y);

    ctx.strokeStyle = 'rgba(254, 243, 199, 0.14)';
    ctx.lineWidth = 1;
    for (let z = ARENA_MIN_Z_PX; z <= ARENA_MAX_Z_PX; z += 50) {
      const sy = GROUND_BASE_Y + z;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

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
    camX: number,
    worldFrame: number
  ): void {
    const sx = fromFp(f.x) - camX;
    const groundY = GROUND_BASE_Y + fromFp(f.z);
    const altitude = fromFp(f.y);
    const sy = groundY - altitude;

    // 地面投影
    const shadowScale = Math.max(0.45, 1 - altitude / 280);
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, groundY, 26 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();

    if (f.invulnFrames > 0 && Math.floor(f.invulnFrames / 3) % 2 === 0) {
      ctx.globalAlpha = 0.48;
    }

    const armored = hasSuperArmor(f, cfg);

    ctx.translate(sx, sy);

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

    // 霸体金光 / 红保红光 / 狂暴猩红气焰 / 强化平A 流光圈
    if (f.berserkFrames > 0) {
      ctx.save();
      const pulse = 1 + Math.sin(worldFrame * 0.35) * 0.1;
      const aura = ctx.createRadialGradient(0, -34, 8, 0, -34, 48 * pulse);
      aura.addColorStop(0, 'rgba(239, 68, 68, 0.45)');
      aura.addColorStop(0.6, 'rgba(185, 28, 28, 0.28)');
      aura.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -34, 48 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -36, 30 * pulse, 36 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (armored || f.protectionActive || f.empoweredBasicFrames > 0) {
      ctx.save();
      ctx.strokeStyle = f.protectionActive
        ? '#ef4444'
        : armored
          ? '#facc15'
          : 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = f.empoweredBasicFrames > 0 ? 3 : 4;
      if (f.empoweredBasicFrames > 0 && !armored && !f.protectionActive) {
        ctx.setLineDash([6, 4]);
      }
      ctx.beginPath();
      ctx.ellipse(0, -44, 28, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (cfg.appearance === 'SHIQI_YOUNG') {
      this.drawShiqiYoungModel(ctx, f, worldFrame);
    } else if (cfg.appearance === 'GOUDIE_PUPPY') {
      this.drawGoudiePuppyModel(ctx, f, worldFrame);
    } else if (cfg.appearance === 'WAIGUA_PUPPY') {
      this.drawWaiguaPuppyModel(ctx, f, worldFrame);
    } else if (cfg.appearance === 'WANZI_PUPPY') {
      drawWanziPuppyModel(ctx, f, worldFrame);
    } else {
      this.drawPrototypeModel(ctx, f, cfg);
    }

    // 寒冰减速结霜蓝雾覆层
    if (f.slowFrames > 0) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -34, 26, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 外挂加速疾风蓝环
    if (f.speedBoostFrames > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-36, -16);
      ctx.lineTo(-14, -16);
      ctx.moveTo(-42, -32);
      ctx.lineTo(-18, -32);
      ctx.stroke();
      ctx.restore();
    }

    // 若被狗爹 2 技能大尾巴缠住，在受击角色身上绘制缠绕的毛茸茸尾巴
    if (f.grabbedByTailFrames > 0) {
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const yy = -24 - i * 16;
        ctx.beginPath();
        ctx.ellipse(0, yy, 20, 7, 0.15 * (i % 2 === 0 ? 1 : -1), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, -40, 20, 7, -0.15, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
    }

    // 攻击招式特效
    if (f.state === 'ATTACK' && f.currentMove) {
      const move = cfg.moves[f.currentMove];
      if (move) {
        this.drawMoveVisual(ctx, move.visualStyle, f.stateFrame, cfg.accentColor);
      }
    }

    ctx.restore();

    // 玩家头顶状态标签
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = f.slot === 0 ? '#fde68a' : '#bae6fd';
    const stateLabel =
      f.state === 'ATTACK' && f.currentMove
        ? `${f.currentMove}(${f.stateFrame}f)`
        : f.grabbedByTailFrames > 0
          ? '被尾巴缠住!'
          : f.berserkFrames > 0
            ? `${f.state}[红眼狂暴]`
            : f.speedBoostFrames > 0
              ? `${f.state}[⚡加速]`
              : f.slowFrames > 0
                ? `${f.state}[❄减速]`
                : f.weaponDropped
                  ? `${f.state}[无刀]`
                  : f.empoweredBasicFrames > 0
                    ? `${f.state}[★强化A]`
                    : f.state;
    const isPuppy =
      cfg.appearance === 'GOUDIE_PUPPY' ||
      cfg.appearance === 'WAIGUA_PUPPY' ||
      cfg.appearance === 'WANZI_PUPPY';
    ctx.fillText(`P${f.slot + 1} ${stateLabel}`, sx, sy - (isPuppy ? 76 : 98));
    ctx.restore();

    // 调试 3D 判定框
    if (this.showDebugBoxes) {
      const hurt = getFighterHurtbox(f, cfg);
      this.drawDebugBox(ctx, hurt, camX, 'rgba(34, 197, 94, 0.18)', '#22c55e');

      if (f.state === 'ATTACK' && f.currentMove) {
        const move = cfg.moves[f.currentMove];
        if (move) {
          for (const hb of move.hitboxes) {
            if (f.stateFrame >= hb.startFrame && f.stateFrame <= hb.endFrame) {
              const box = getMoveHitbox3D(f, hb);
              this.drawDebugBox(ctx, box, camX, 'rgba(239, 68, 68, 0.28)', '#ef4444');
            }
          }
        }
      }
    }
  }

  /**
   * 拾柒（小时候）专属造型绘制：深靛蓝金边云纹古风短袍、米白束袖、皮护腕、星芒腰扣、碎发与雕纹短刀
   */
  private drawShiqiYoungModel(
    ctx: CanvasRenderingContext2D,
    f: FighterEntity,
    worldFrame: number
  ): void {
    const walkBob = f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.48) * 3.5 : 0;
    const legSwing = f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.48) * 11 : 0;
    const isP2Mirror = f.slot === 1;
    // P2 镜像同角色时稍微加深袍色以区分阵营
    const robeMain = isP2Mirror ? '#1e293b' : '#243b6b';
    const robeTrim = isP2Mirror ? '#38bdf8' : '#d4af37';

    // 1. 深蓝灰裤腿 + 深棕高筒皮靴
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-6, -32 + walkBob);
    ctx.lineTo(-9 - legSwing, -16);
    ctx.moveTo(6, -32 + walkBob);
    ctx.lineTo(9 + legSwing, -16);
    ctx.stroke();

    ctx.strokeStyle = '#3f2a1d';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(-9 - legSwing, -18);
    ctx.lineTo(-10 - legSwing, -3);
    ctx.moveTo(9 + legSwing, -18);
    ctx.lineTo(10 + legSwing, -3);
    ctx.stroke();

    // 2. 古风长摆短袍（深靛蓝 + 金边）
    ctx.fillStyle = robeMain;
    ctx.beginPath();
    ctx.moveTo(-14, -64 + walkBob);
    ctx.lineTo(14, -64 + walkBob);
    ctx.lineTo(18, -22 + walkBob);
    ctx.lineTo(-18, -22 + walkBob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = robeTrim;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 米白色交领内衫
    ctx.fillStyle = '#efe6d5';
    ctx.beginPath();
    ctx.moveTo(-6, -65 + walkBob);
    ctx.lineTo(7, -65 + walkBob);
    ctx.lineTo(0, -52 + walkBob);
    ctx.closePath();
    ctx.fill();

    // 皮质腰带 + 星芒蓝宝石圆扣 + 刀鞘
    ctx.fillStyle = '#4b3621';
    ctx.fillRect(-15, -46 + walkBob, 30, 6);
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(4, -43 + walkBob, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 垂带
    ctx.fillStyle = robeMain;
    ctx.fillRect(-11, -40 + walkBob, 5, 19);

    // 3. 米白束袖 + 深棕皮护腕 + 持刀手臂
    const isAttacking = f.state === 'ATTACK';
    const armAngle =
      f.currentMove === 'A2'
        ? -0.85
        : f.currentMove === 'A3'
          ? 0.75
          : isAttacking
            ? -0.05
            : 0.35;

    ctx.save();
    ctx.translate(9, -56 + walkBob);
    ctx.rotate(armAngle);
    // 米白袖子
    ctx.strokeStyle = '#efe6d5';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(14, 4);
    ctx.stroke();
    // 深棕皮护腕
    ctx.strokeStyle = '#4b3621';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(10, 3);
    ctx.lineTo(19, 5);
    ctx.stroke();

    // 右手雕纹短刀（丢刀期间手部空手！）
    if (!f.weaponDropped) {
      this.drawHeldDagger(ctx, 20, 5, f.empoweredBasicFrames > 0, worldFrame);
    }
    ctx.restore();

    // 4. 头部与少年脸庞
    ctx.fillStyle = '#f5d6ba';
    ctx.beginPath();
    ctx.arc(0, -76 + walkBob, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 琥珀金色眼神
    ctx.fillStyle = '#b45309';
    ctx.fillRect(3, -78 + walkBob, 4, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(5, -78 + walkBob, 1.5, 1.5);

    // 黑褐色凌乱少年碎发
    ctx.fillStyle = '#271e19';
    ctx.beginPath();
    ctx.arc(-1, -80 + walkBob, 13.5, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(14, -76 + walkBob);
    ctx.lineTo(9, -82 + walkBob);
    ctx.lineTo(15, -86 + walkBob);
    ctx.lineTo(6, -92 + walkBob);
    ctx.lineTo(-2, -95 + walkBob);
    ctx.lineTo(-10, -91 + walkBob);
    ctx.lineTo(-17, -84 + walkBob);
    ctx.lineTo(-13, -75 + walkBob);
    ctx.closePath();
    ctx.fill();
  }

  private drawHeldDagger(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    empowered: boolean,
    frame: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    if (empowered) {
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 12 + (frame % 6);
    }
    // 刀柄
    ctx.strokeStyle = '#5c4033';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
    // 护手
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.lineTo(4, 5);
    ctx.stroke();
    // 银亮短刃
    ctx.fillStyle = empowered ? '#fef08a' : '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(5, -3);
    ctx.lineTo(24, -1.5);
    ctx.lineTo(29, 0);
    ctx.lineTo(22, 3);
    ctx.lineTo(5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /**
   * 狗爹（小时候）专属造型绘制：毛茸茸蓝灰白哈士奇幼犬 + 卷尾 + 开3技能触发发光红眼狂暴！
   */
  private drawGoudiePuppyModel(
    ctx: CanvasRenderingContext2D,
    f: FighterEntity,
    worldFrame: number
  ): void {
    const isBerserk = f.berserkFrames > 0;
    const bounce = f.state === 'MOVE' ? Math.abs(Math.sin(f.stateFrame * 0.55)) * 5 : 0;
    const pawSwing = f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.55) * 7 : 0;
    const tailWag = Math.sin(worldFrame * (isBerserk ? 0.5 : 0.25)) * 0.25;

    const furMain = isBerserk ? '#475569' : f.slot === 1 ? '#5c6b82' : '#6b7b94';
    const furWhite = '#f8fafc';

    // 1. 毛茸茸大卷尾
    ctx.save();
    ctx.translate(-20, -28 - bounce);
    ctx.rotate(-0.4 + tailWag);
    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.ellipse(-6, -12, 9, 17, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = furWhite;
    ctx.beginPath();
    ctx.arc(-8, -22, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. 四只小短腿白爪
    ctx.lineCap = 'round';
    ctx.strokeStyle = furWhite;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-12, -16 - bounce);
    ctx.lineTo(-14 - pawSwing, -3);
    ctx.moveTo(-3, -16 - bounce);
    ctx.lineTo(-4 + pawSwing, -3);
    ctx.moveTo(8, -16 - bounce);
    ctx.lineTo(10 - pawSwing, -3);
    ctx.moveTo(15, -16 - bounce);
    ctx.lineTo(17 + pawSwing, -3);
    ctx.stroke();

    // 3. 圆滚滚毛躯干（上蓝灰下奶白）
    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.ellipse(-1, -26 - bounce, 22, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 胸前与腹部白毛
    ctx.fillStyle = furWhite;
    ctx.beginPath();
    ctx.ellipse(5, -20 - bounce, 15, 9, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // 4. 哈士奇大圆头 + 尖耳
    const headX = 14;
    const headY = -44 - bounce;

    // 左后耳 & 右前耳
    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.moveTo(headX - 13, headY - 8);
    ctx.lineTo(headX - 17, headY - 26);
    ctx.lineTo(headX - 2, headY - 14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX + 1, headY - 12);
    ctx.lineTo(headX + 8, headY - 28);
    ctx.lineTo(headX + 14, headY - 10);
    ctx.closePath();
    ctx.fill();
    // 粉嫩内耳
    ctx.fillStyle = '#fecdd3';
    ctx.beginPath();
    ctx.moveTo(headX + 4, headY - 13);
    ctx.lineTo(headX + 8, headY - 23);
    ctx.lineTo(headX + 11, headY - 12);
    ctx.closePath();
    ctx.fill();

    // 头部主轮廓
    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.arc(headX, headY, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 下半脸白毛 + 狗爹标志性额头白线
    ctx.fillStyle = furWhite;
    ctx.beginPath();
    ctx.ellipse(headX + 3, headY + 5, 14, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX + 3, headY - 15);
    ctx.lineTo(headX + 7, headY - 2);
    ctx.lineTo(headX - 1, headY - 2);
    ctx.closePath();
    ctx.fill();

    // 眼睛：常态圆溜溜棕眸 / 开 3 技能变成发光猩红红眼！
    if (isBerserk) {
      ctx.save();
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(headX + 8, headY - 2, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(headX + 9, headY - 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      // 狂暴怒眉
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(headX + 2, headY - 8);
      ctx.lineTo(headX + 13, headY - 5);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = '#3b2416';
      ctx.beginPath();
      ctx.arc(headX + 8, headY - 2, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(headX + 9.2, headY - 3.2, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 黑鼻头 + 小红舌头（狂暴时变尖牙咆哮）
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(headX + 16, headY + 2, 3.2, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isBerserk) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(headX + 10, headY + 7);
      ctx.lineTo(headX + 12, headY + 12);
      ctx.lineTo(headX + 14, headY + 7);
      ctx.fill();
    } else {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(headX + 13, headY + 9, 3, 4, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * 歪瓜（小时候）专属造型绘制：圆滚滚浅灰白哈士奇幼犬（额头无白线、奶白圆脸颊与甜甜微笑）
   */
  private drawWaiguaPuppyModel(
    ctx: CanvasRenderingContext2D,
    f: FighterEntity,
    worldFrame: number
  ): void {
    const bounce = f.state === 'MOVE' ? Math.abs(Math.sin(f.stateFrame * 0.55)) * 5 : 0;
    const pawSwing = f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.55) * 7 : 0;
    const tailWag = Math.sin(worldFrame * 0.28) * 0.28;

    const furMain = f.slot === 1 ? '#6e758a' : '#80879d';
    const furCream = '#fdfbf7';

    // 小卷尾
    ctx.save();
    ctx.translate(-19, -26 - bounce);
    ctx.rotate(-0.35 + tailWag);
    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.ellipse(-5, -11, 8, 15, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = furCream;
    ctx.beginPath();
    ctx.arc(-7, -20, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 四只奶白小短腿
    ctx.lineCap = 'round';
    ctx.strokeStyle = furCream;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(-11, -15 - bounce);
    ctx.lineTo(-13 - pawSwing, -3);
    ctx.moveTo(-2, -15 - bounce);
    ctx.lineTo(-3 + pawSwing, -3);
    ctx.moveTo(8, -15 - bounce);
    ctx.lineTo(10 - pawSwing, -3);
    ctx.moveTo(15, -15 - bounce);
    ctx.lineTo(16 + pawSwing, -3);
    ctx.stroke();

    // 圆滚滚毛团躯干
    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.ellipse(0, -25 - bounce, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = furCream;
    ctx.beginPath();
    ctx.ellipse(6, -19 - bounce, 15, 9, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // 歪瓜圆脸大头（额头纯灰毛无白线，奶白圆嘟嘟脸颊）
    const headX = 13;
    const headY = -43 - bounce;

    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.moveTo(headX - 12, headY - 9);
    ctx.lineTo(headX - 15, headY - 25);
    ctx.lineTo(headX - 2, headY - 14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX + 2, headY - 12);
    ctx.lineTo(headX + 9, headY - 26);
    ctx.lineTo(headX + 14, headY - 10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = furMain;
    ctx.beginPath();
    ctx.arc(headX, headY, 17.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 奶白圆脸颊（微微鼓起）
    ctx.fillStyle = furCream;
    ctx.beginPath();
    ctx.ellipse(headX + 4, headY + 5, 15, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 黑亮圆眼 + 微笑小嘴
    ctx.fillStyle = '#291c14';
    ctx.beginPath();
    ctx.arc(headX + 8, headY - 1, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(headX + 9.2, headY - 2.2, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(headX + 16, headY + 2, 3.2, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // 甜甜弧形微笑
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(headX + 13, headY + 5, 4, 0.2, Math.PI * 0.85);
    ctx.stroke();
  }

  private drawPrototypeModel(
    ctx: CanvasRenderingContext2D,
    f: FighterEntity,
    cfg: NinjaConfig
  ): void {
    const walkBob = f.state === 'MOVE' ? Math.sin(f.stateFrame * 0.45) * 4 : 0;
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

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -78 + walkBob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawMoveVisual(
    ctx: CanvasRenderingContext2D,
    style: string,
    frame: number,
    accentColor: string
  ): void {
    ctx.save();
    if (drawWanziMoveVisual(ctx, style, frame)) {
      ctx.restore();
      return;
    }
    if (style === 'DAGGER_THRUST') {
      // 平A ①：向前平刺锐利刀芒
      const grad = ctx.createLinearGradient(14, -46, 78, -46);
      grad.addColorStop(0, 'rgba(226, 232, 240, 0.2)');
      grad.addColorStop(0.6, '#e2e8f0');
      grad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(16, -52);
      ctx.lineTo(80, -46);
      ctx.lineTo(16, -40);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'DAGGER_UPSLASH') {
      // 平A ②：斜上挑斩金色弯月弧光
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(22, -40, 44, 0.65, -1.15, true);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(22, -40, 44, 0.55, -1.1, true);
      ctx.stroke();
    } else if (style === 'DAGGER_DOWNSLASH') {
      // 平A ③：由上至下弧形下劈
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(24, -44, 52, -1.35, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(24, -44, 52, -1.2, 0.85);
      ctx.stroke();
    } else if (style === 'DAGGER_EMPOWERED') {
      // 捡刀后的强化平A：金蓝贯穿突刺巨芒
      const grad = ctx.createLinearGradient(10, -44, 112, -44);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.15)');
      grad.addColorStop(0.5, '#facc15');
      grad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(12, -60);
      ctx.lineTo(116, -44);
      ctx.lineTo(12, -28);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'DASH') {
      // 2技能疾步突进风痕残影
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-42 - i * 10, -24 - i * 18);
        ctx.lineTo(-4, -24 - i * 18);
        ctx.stroke();
      }
    } else if (style === 'ULTIMATE') {
      // 3技能·刀分裂：蓄力悬浮 5 把灵光短刀阵列
      if (frame < 24) {
        for (let i = 0; i < 5; i++) {
          const dy = -82 + i * 18;
          const dx = 40 + (i === 2 ? 12 : i === 1 || i === 3 ? 6 : 0);
          ctx.save();
          ctx.translate(dx, dy);
          ctx.fillStyle = '#38bdf8';
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(-10, -3);
          ctx.lineTo(18, 0);
          ctx.lineTo(-10, 3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (style === 'PUPPY_POUNCE') {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(24, -26, 26, -0.8, 0.8);
      ctx.stroke();
    } else if (style === 'TAIL_SWEEP') {
      // 平A ②：毛茸茸大尾巴横扫弧光
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(16, -24, 42, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(16, -24, 42, -0.85, 0.85);
      ctx.stroke();
    } else if (style === 'CLAW_FLURRY') {
      // 平A ③：三道凌厉爪痕
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3.5;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(18, -36 + i * 11);
        ctx.lineTo(64, -24 + i * 11);
        ctx.stroke();
      }
    } else if (style === 'TAIL_GRAB') {
      // 2技能：向前甩出长长的毛茸茸大尾巴抓取
      const reach = Math.min(115, frame * 11);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.quadraticCurveTo(reach * 0.5, -42, reach, -22);
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(reach * 0.5, -34);
      ctx.lineTo(reach + 4, -22);
      ctx.stroke();
    } else if (style === 'WAIGUA_CHEAT') {
      // 1技能·外挂：闪烁赛博金蓝光环
      ctx.strokeStyle = frame % 4 < 2 ? '#facc15' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(4, -32, 30 + frame * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === 'ICE_BREATH') {
      // 2技能·向前方哈气：口部冷气喷雾锥形
      const grad = ctx.createLinearGradient(24, -34, 110, -34);
      grad.addColorStop(0, 'rgba(224, 242, 254, 0.9)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(24, -36);
      ctx.lineTo(112, -62);
      ctx.lineTo(112, -8);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'ICE_PILLAR') {
      // 3技能·召唤冰柱：巨型冰柱从天而降砸落并冰爆碎裂！
      const dropProgress = Math.min(1, Math.max(0, (frame - 6) / 10));
      const pillarX = 115;
      const pillarBottomY = -220 + dropProgress * 220;
      const pillarH = 195;
      const pillarW = 76;

      if (frame >= 6 && frame <= 46) {
        ctx.save();
        // 地面冰裂冲击圈
        if (dropProgress >= 1) {
          const shockR = 45 + (frame - 16) * 3.5;
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.88)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(pillarX, 0, Math.min(140, shockR), Math.min(48, shockR * 0.34), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        const alpha = frame > 34 ? Math.max(0, 1 - (frame - 34) / 12) : 0.92;
        ctx.globalAlpha = alpha;
        const iceGrad = ctx.createLinearGradient(pillarX - pillarW / 2, 0, pillarX + pillarW / 2, 0);
        iceGrad.addColorStop(0, '#0284c7');
        iceGrad.addColorStop(0.45, '#e0f2fe');
        iceGrad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = iceGrad;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;

        // 冰柱晶体多边形
        ctx.beginPath();
        ctx.moveTo(pillarX - pillarW / 2, pillarBottomY - pillarH);
        ctx.lineTo(pillarX + pillarW / 2, pillarBottomY - pillarH);
        ctx.lineTo(pillarX + pillarW * 0.42, pillarBottomY - 18);
        ctx.lineTo(pillarX, pillarBottomY + 4);
        ctx.lineTo(pillarX - pillarW * 0.42, pillarBottomY - 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (style === 'BERSERK_ROAR') {
      // 3技能：猩红狂暴冲击波扩散环
      const radius = 26 + frame * 5.2;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(10, -34, Math.min(150, radius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.fill();
    } else if (style === 'RASENGAN') {
      const radius = 20 + (frame % 4);
      const grad = ctx.createRadialGradient(34, -48, 3, 34, -48, radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(34, -48, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(24, -46, 26, -0.9, 0.9);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 渲染插在地上的掉落短刀（带金色拾取提示光环与剩余时间进度环）
   */
  private drawGroundDagger(
    ctx: CanvasRenderingContext2D,
    item: GroundItemEntity,
    camX: number,
    worldFrame: number
  ): void {
    const sx = fromFp(item.x) - camX;
    const sy = GROUND_BASE_Y + fromFp(item.z);
    const pulse = 1 + Math.sin(worldFrame * 0.22) * 0.14;
    const lifeRatio = Math.max(0, item.remainingFrames / GROUND_WEAPON_LIFETIME_FRAMES);

    ctx.save();
    // 拾取提示金色光圈
    ctx.strokeStyle = item.ownerSlot === 0 ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 26 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 剩余留场时间扇形弧
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy - 42, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
    ctx.stroke();

    // 倒插在地面上的短刀（还原手绘图中的插地短刀！）
    ctx.translate(sx, sy);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-3.5, -24);
    ctx.lineTo(3.5, -24);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fill();
    // 鎏金护手
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(8, -24);
    ctx.stroke();
    // 刀柄
    ctx.strokeStyle = '#5c4033';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(0, -35);
    ctx.stroke();

    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.fillText(`P${item.ownerSlot + 1} 捡刀`, 0, -56);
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
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 40, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    p: ProjectileEntity,
    camX: number,
    worldFrame: number
  ): void {
    const sx = fromFp(p.x) - camX;
    const groundY = GROUND_BASE_Y + fromFp(p.z);
    const sy = groundY - fromFp(p.y) - fromFp(p.height) / 2;

    ctx.save();
    // 地面影子
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, groundY, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.kind === 'SNOWBALL') {
      drawSnowballProjectile(ctx, p, sx, groundY, worldFrame);
    } else if (p.kind === 'ICE_BREATH') {
      // 2技能寒冰哈气冷雾团 + 冰晶颗粒
      const r = fromFp(p.width) / 2;
      const grad = ctx.createRadialGradient(sx, sy, 6, sx, sy, r);
      grad.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
      grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.62)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      // 飘浮冰晶菱形
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        const ox = Math.cos(worldFrame * 0.2 + i * 1.6) * (r * 0.55);
        const oy = Math.sin(worldFrame * 0.25 + i * 1.4) * (r * 0.4);
        ctx.fillRect(sx + ox - 3, sy + oy - 3, 6, 6);
      }
    } else if (p.kind === 'PUPPY_WAIGUA' || p.kind === 'PUPPY_WANZI') {
      // 召唤出来的兄弟：歪瓜 & 丸子（两只萌萌冲锋小哈士奇）
      const isWanzi = p.kind === 'PUPPY_WANZI';
      const hop = Math.abs(Math.sin(worldFrame * 0.55)) * 7;
      ctx.translate(sx, groundY - hop);
      ctx.scale(p.facing, 1);

      const coat = isWanzi ? '#76829e' : '#7c8194';
      // 尾巴
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(-18, -24, 6, 10, -0.4, 0, Math.PI * 2);
      ctx.fill();
      // 身体
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(0, -18, 17, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(4, -13, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // 头部 + 尖耳
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.arc(11, -30, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, -38);
      ctx.lineTo(1, -48);
      ctx.lineTo(10, -41);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(13, -39);
      ctx.lineTo(18, -49);
      ctx.lineTo(20, -37);
      ctx.closePath();
      ctx.fill();
      // 白脸颊（丸子额头带小白菱形印记，歪瓜圆滚滚微笑）
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(13, -26, 10.5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isWanzi) {
        ctx.beginPath();
        ctx.moveTo(12, -39);
        ctx.lineTo(15, -33);
        ctx.lineTo(9, -33);
        ctx.closePath();
        ctx.fill();
      }
      // 圆眼睛 & 小黑鼻
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(16, -31, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(22, -28, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 兄弟头顶名字标签
      ctx.scale(p.facing, 1);
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = isWanzi ? '#fde68a' : '#bae6fd';
      ctx.textAlign = 'center';
      ctx.fillText(isWanzi ? '丸子' : '歪瓜', 0, -54);
    } else if (p.kind === 'DAGGER' || p.kind === 'SPIRIT_DAGGER') {
      const isSpirit = p.kind === 'SPIRIT_DAGGER';
      ctx.translate(sx, sy);
      ctx.scale(p.facing, 1);

      // 飞行破空拖尾
      const tailGrad = ctx.createLinearGradient(-46, 0, 18, 0);
      tailGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      tailGrad.addColorStop(
        1,
        isSpirit ? 'rgba(56, 189, 248, 0.85)' : 'rgba(250, 204, 21, 0.65)'
      );
      ctx.fillStyle = tailGrad;
      ctx.beginPath();
      ctx.moveTo(-48, -5);
      ctx.lineTo(20, 0);
      ctx.lineTo(-48, 5);
      ctx.closePath();
      ctx.fill();

      // 短刀本体
      if (isSpirit) {
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12 + (worldFrame % 5);
      }
      ctx.fillStyle = isSpirit ? '#e0f2fe' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(16, -2.5);
      ctx.lineTo(24, 0);
      ctx.lineTo(16, 3.5);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = isSpirit ? '#38bdf8' : '#d4af37';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -6);
      ctx.lineTo(-14, 6);
      ctx.stroke();
    } else {
      const r = fromFp(p.width) / 2;
      const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, r);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, '#f97316');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0.15)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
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
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x1, yTop, x2 - x1, yBottom - yTop);
    ctx.strokeRect(x1, yTop, x2 - x1, yBottom - yTop);

    const zTop = GROUND_BASE_Y + fromFp(box.minZ);
    const zBot = GROUND_BASE_Y + fromFp(box.maxZ);
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x1, zTop, x2 - x1, zBot - zTop);
    ctx.restore();
  }
}
