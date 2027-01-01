import {fx,projectileArt} from './arenaArt';
import { getScrollDef, SCROLL_WINDUP_FRAMES } from '../core/scrolls';
import { drawingFrame, drawingMove } from '../content/attackTempo';
import { bladeDestination } from '../core/skillChains';
import { reachableDagger } from '../core/dagger';
import { advanceStride, stridePhase } from './stride';
import { getEmoteDef, type EmoteId } from '../content/emotes';
import { getIntroBanter, getVictoryBanter } from '../content/fighterBanter';
import {drawBoheMoveVisual} from './fighters/bohe';
import {drawMaodieMoveVisual} from './fighters/maodie';
import {drawSikongMoveVisual,drawThunderOrbProjectile} from './fighters/sikong';
import {drawBambooGrove,drawBambooCageOverlay,drawBambooSpearProjectile,drawTaidiMoveVisual} from './fighters/taidi';
import {drawCkMoveVisual,drawCkSwordArray,drawSwordQiProjectile} from './fighters/ckSword';
import {drawGoudieAdultMoveVisual,drawGoudieAdultUltOverlay} from './fighters/goudieAdult';
import {drawGoudiePrinceMoveVisual,drawPrinceScarProjectile,drawPrinceSwordProjectile} from './fighters/goudiePrince';
import {goudieAdultAtlas} from './actors';
import {drawBasketballProjectile,drawXiaoheiziMoveVisual} from './fighters/xiaoheizi';
import type {MinionEntity, PlayerSlot} from '../core/types';
import {drawHahaMoveVisual,drawDroolProjectile} from './fighters/hahaRenderer';
import {drawGouyeMoveVisual,drawGroundCrackHazard} from './fighters/gouyeRenderer';
import {advanceFeedback, paintImpact, zoomImpact, paintSkill} from './feedback';
import {drawActor, isMobileDevice, jingenSheet, jingenFlow, jingenBasic} from './actors';
import { paintStage, type StageId } from './stages';
import {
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
} from './fighters/wanziRenderer';
import { cutIn, finisher } from './finisher';
import { kunShow } from './fighters/kunShow';
import { isExecuting, executionAge } from '../core/jingen';
import { drawExecution, drawMirror } from './fighters/jingen';
import { renderHud } from './hudRenderer';
import { VfxSystem } from './vfxSystem';

const fighterShadowGradCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();

function getFighterShadowGrad(ctx: CanvasRenderingContext2D): CanvasGradient {
  let grad = fighterShadowGradCache.get(ctx);
  if (!grad) {
    grad = ctx.createRadialGradient(0, 0, 3, 0, 0, 62);
    grad.addColorStop(0, '#070919bb');
    grad.addColorStop(0.56, '#080d21a0');
    grad.addColorStop(1, '#12223800');
    fighterShadowGradCache.set(ctx, grad);
  }
  return grad;
}

export const GROUND_BASE_Y = 250;

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  private pixelScale=1;
  public readonly camera = new Camera25D();
  public readonly vfx = new VfxSystem();
  public showDebugBoxes = false;
  public stageId: StageId = 'MOON_GARDEN';
  private activeEmotes: Array<{ emoteId: EmoteId; remaining: number; max: number } | null> = [null, null];
  // 高刷屏（90/120/144Hz）亚帧平滑插值快照 + 转身弹性缓冲 + 落地减震挤压
  private prevFighters: Array<{ x: number; y: number; z: number; facing: 1 | -1; ninjaId: string } | null> = [null, null];
  private prevProjectiles = new Map<number, { x: number; y: number; z: number }>();
  private prevMinions = new Map<number, { x: number; y: number; z: number }>();
  private turnPulse = [0, 0];
  private landPulse = [0, 0];
  private scrollCastPulse = [0, 0];
  private scrollCastColor: [string, string] = ['#facc15', '#facc15'];
  private lastSnapFrame = -1;
  private frozenStep = false;
  private lastRenderWorldFrame = -1;
  private lastRenderInterp = 0;

  constructor(canvas: HTMLCanvasElement) {
    // 禁用 desynchronized（移动端 DOM 叠加触控层下会触发 GPU 围栏卡死与贴图丢失），保留 alpha:false 硬件加速！
    const ctx =
      canvas.getContext('2d', { alpha: false }) ??
      canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D canvas context');
    }
    this.canvas = canvas;
    const updateScale=()=>{
      const width=canvas.clientWidth;
      this.pixelScale=isMobileDevice ? 1 :
        Math.min(2,Math.max(1,Math.ceil(width*devicePixelRatio/960)));
    };
    updateScale();
    new ResizeObserver(updateScale).observe(canvas);
    this.ctx = ctx;
  }

  /**
   * 在逻辑帧步进前记录上一逻辑帧位置（供 120Hz/144Hz 亚帧平滑插值，绝不影响确定性内核）
   */
  public captureSnapshot(world: WorldState): void {
    this.lastSnapFrame = world.frame;
    this.frozenStep = world.hitstopFrames > 0;
    for (const slot of [0, 1] as const) {
      const f = world.fighters[slot];
      this.prevFighters[slot] = { x: f.x, y: f.y, z: f.z, facing: f.facing, ninjaId: f.ninjaId };
    }
    this.prevProjectiles.clear();
    for (const p of world.projectiles) {
      this.prevProjectiles.set(p.id, { x: p.x, y: p.y, z: p.z });
    }
    this.prevMinions.clear();
    for (const m of world.minions) {
      this.prevMinions.set(m.id, { x: m.x, y: m.y, z: m.z });
    }
  }

  public triggerEmote(slot: PlayerSlot, emoteId: EmoteId): void {
    this.activeEmotes[slot] = { emoteId, remaining: 140, max: 140 };
  }

  public clearEmotes(): void {
    this.activeEmotes = [null, null];
  }

  public advance(world: WorldState): void {
    for (const slot of [0, 1] as const) {
      const em = this.activeEmotes[slot];
      if (em) {
        em.remaining -= 1;
        if (em.remaining <= 0) this.activeEmotes[slot] = null;
      }
    }
    for (const slot of [0, 1] as const) {
      const f = world.fighters[slot];
      const prev = this.prevFighters[slot];
      advanceStride(f,prev,world.frame,this.frozenStep);
      if (prev && prev.ninjaId === f.ninjaId) {
        if (prev.facing !== f.facing && f.state !== 'KNOCKDOWN' && f.state !== 'KO') {
          this.turnPulse[slot] = 4;
        }
        if (prev.y > 400 && f.y === 0 && f.state !== 'KNOCKDOWN' && f.state !== 'KO') {
          this.landPulse[slot] = 6;
        }
      }
      if (this.turnPulse[slot] > 0) this.turnPulse[slot] -= 1;
      if (this.landPulse[slot] > 0) this.landPulse[slot] -= 1;
      if (this.scrollCastPulse[slot] > 0) this.scrollCastPulse[slot] -= 1;
    }
    for (const ev of world.events) {
      if (ev.type === 'SCROLL_CAST') {
        this.scrollCastPulse[ev.slot] = 11;
        this.scrollCastColor[ev.slot] = getScrollDef(ev.scrollId).color;
      }
    }
    this.camera.update(world, 960, world.events);
    this.vfx.update();
    this.vfx.ingestEvents(world.events, world.fighters);
    advanceFeedback(world);
  }

  public render(
    world: WorldState,
    configs: [NinjaConfig, NinjaConfig],
    status: SessionStatusInfo,
    alpha = 1,
    liveFps = 60
  ): void {
    const ctx = this.ctx;
    const w = 960;
    const h = 540;
    const scale=this.pixelScale;
    if(this.canvas.width!==w*scale){this.canvas.width=w*scale;this.canvas.height=h*scale}
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.imageSmoothingEnabled = true;
    if (!isMobileDevice) ctx.imageSmoothingQuality = 'high';

    // 顿帧定格或帧跳变时直接锁定最新逻辑帧；同一逻辑帧内强制插值单调递增，杜绝 120Hz 回跳卡顿
    let interp =
      this.frozenStep || world.hitstopFrames > 0 || world.frame - this.lastSnapFrame !== 1
        ? 1
        : Math.max(0, Math.min(1, alpha));
    if (world.frame === this.lastRenderWorldFrame) {
      interp = Math.max(this.lastRenderInterp, interp);
    }
    this.lastRenderWorldFrame = world.frame;
    this.lastRenderInterp = interp;
    const camX = this.camera.getRenderX(interp);
    const renderTime = Math.max(0, world.frame - 1 + interp);

    ctx.save();
    zoomImpact(ctx,camX,interp);
    ctx.translate(this.camera.getRenderShakeX(interp), this.camera.getRenderShakeY(interp));

    // 1. 决斗场多主题背景与 2.5D 透视地面（120Hz 连续时间驱动）
    paintStage(ctx,this.stageId,camX,renderTime);

    const slot=this.camera.ultimateCasterSlot;
    const age=259-this.camera.ultimateFlashFrames;
    const caster=world.fighters[slot];
    const ultBackdropDur=caster.ck && caster.ck.arrayFrames>0 && caster.currentMove!=='ULTIMATE'
      ? 110
      : Math.min(250, Math.max(82, Math.round(configs[slot].moves.ULTIMATE.totalFrames * 1.05)));
    if(age<ultBackdropDur)finisher(ctx,world,slot,configs[slot],camX,age,ultBackdropDur);

    for(const zone of world.hazardZones){
      if(zone.kind==='WIND_VORTEX'){
        this.drawWindVortexHazard(ctx,zone,camX,GROUND_BASE_Y,world.frame);
      }else{
        drawGroundCrackHazard(ctx,zone,camX,GROUND_BASE_Y,world.frame);
      }
    }
    // 2. Z 轴深度排序绘制（角色 + 掉落短刀 + 木桩 + 飞行道具）
    type RenderItem =
      | { kind: 'fighter'; z: number; entity: FighterEntity; cfg: NinjaConfig }
      | { kind: 'decoy'; z: number; entity: DecoyEntity }
      | { kind: 'groundItem'; z: number; entity: GroundItemEntity }
      | { kind: 'ally'; z:number; entity:MinionEntity }
      | { kind: 'projectile'; z: number; entity: ProjectileEntity };

    // Mark the projected landing point only during the linked dash.
    for(const f of world.fighters){
      if(!f.linkedSkill || f.state!=='ATTACK' || f.currentMove!=='SKILL2')continue;
      const blade=bladeDestination(world,f);
      if(!blade)continue;
      const x=fromFp(blade.x)-camX, y=GROUND_BASE_Y+fromFp(blade.z);
      const prev=this.prevFighters[f.slot]??f;
      const px=fromFp(prev.x+(f.x-prev.x)*interp)-camX;
      const py=GROUND_BASE_Y+fromFp(prev.z+(f.z-prev.z)*interp);
      ctx.save();
      ctx.globalAlpha=Math.min(1,Math.hypot(px-x,py-y)/95);
      ctx.strokeStyle='#ffe29ecc';
      ctx.lineWidth=1.6;
      ctx.setLineDash([9,7]);
      ctx.lineDashOffset=-renderTime*2;
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(x,y);ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();ctx.ellipse(x,y,22,7,0,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle='#fff2c7';
      ctx.beginPath();ctx.moveTo(x-5,y-24);ctx.lineTo(x+5,y-24);ctx.lineTo(x,y-14);ctx.fill();
      ctx.restore();
    }

    const items: RenderItem[] = [
      { kind: 'fighter', z: world.fighters[0].z, entity: world.fighters[0], cfg: configs[0] },
      { kind: 'fighter', z: world.fighters[1].z, entity: world.fighters[1], cfg: configs[1] },
    ];
    for (let i = 0; i < world.decoys.length; i++) {
      const d = world.decoys[i];
      items.push({ kind: 'decoy', z: d.z, entity: d });
    }
    for (let i = 0; i < world.groundItems.length; i++) {
      const g = world.groundItems[i];
      items.push({ kind: 'groundItem', z: g.z, entity: g });
    }
    for (let i = 0; i < world.minions.length; i++) {
      const m = world.minions[i];
      items.push({ kind: 'ally', z: m.z, entity: m });
    }
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      items.push({ kind: 'projectile', z: p.z, entity: p });
    }
    items.sort((a, b) => a.z - b.z);

    for (const item of items) {
      if (item.kind === 'fighter') {
        const owner=item.entity;
        const mirror=owner.jingen;
        if(mirror){
          ctx.save();
          ctx.translate(fromFp(mirror.x)-camX,GROUND_BASE_Y+fromFp(mirror.z));
          const move=owner.state==='ATTACK' && owner.currentMove ? item.cfg.moves[owner.currentMove] : undefined;
          drawMirror(ctx,owner,move,world.frame,interp,jingenSheet(),jingenFlow(),jingenBasic());
          ctx.restore();
        }
        this.drawFighter(ctx, item.entity, item.cfg, camX, world.frame, interp,
          !!owner.kun && world.projectiles.some(p=>p.ownerSlot===owner.slot && p.kind==='BASKETBALL'));
      } else if(item.kind==='ally'){
        const m=item.entity;
        const pm=this.prevMinions.get(m.id);
        const mx=pm&&Math.abs(m.x-pm.x)<8000?pm.x+(m.x-pm.x)*interp:m.x;
        const my=pm?pm.y+(m.y-pm.y)*interp:m.y;
        const mz=pm?pm.z+(m.z-pm.z)*interp:m.z;
        const x=fromFp(mx)-camX,y=GROUND_BASE_Y+fromFp(mz);
        ctx.save();
        ctx.fillStyle='#08112270';ctx.beginPath();ctx.ellipse(x,y,26,6,0,0,Math.PI*2);ctx.fill();
        ctx.translate(x,y-fromFp(my));
        const mRatio = Math.max(0, Math.min(1, m.hp / m.maxHp));
        ctx.fillStyle = 'rgba(7, 15, 30, 0.88)';
        ctx.beginPath();
        ctx.roundRect(-18, -62, 36, 6, 3);
        ctx.fill();
        ctx.fillStyle = m.ownerSlot ? '#38bdf8' : '#fb923c';
        if (mRatio > 0) {
          ctx.beginPath();
          ctx.roundRect(-17, -61, Math.max(3, 34 * mRatio), 4, 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(-18, -62, 36, 6, 3);
        ctx.stroke();
        if(m.hurtCooldownFrames>6)ctx.globalAlpha=.55;
        const scale=m.aiState==='WINDUP'?.48:.57;
        ctx.scale(m.facing*.57,scale);
        drawActor(ctx,m.flankOffsetZ<0?'WANZI_PUPPY':m.flankOffsetZ?'WAIGUA_PUPPY':'GOUDIE_PUPPY',
          m.aiState==='CHASE'||m.aiState==='POUNCE'?world.frame+m.id:0);
        ctx.restore();
      } else if (item.kind === 'decoy') {
        this.drawDecoy(ctx, item.entity, camX);
      } else if (item.kind === 'groundItem') {
        const blade = item.entity;
        this.drawGroundDagger(ctx, blade, camX, world.frame,
          reachableDagger(world.fighters[blade.ownerSlot],world.groundItems) === blade);
      } else {
        this.drawProjectile(ctx, item.entity, camX, world.frame, interp, world.fighters[item.entity.ownerSlot]);
      }
    }

    // 3. 粒子与飘字特效 + 角色彩蛋互动台词与实时快捷表情气泡（全 120Hz 亚帧插值）
    for(const f of world.fighters)if(f.ck && f.ck.arrayFrames>0)drawCkSwordArray(ctx,f,camX,GROUND_BASE_Y,world.frame,interp);
    for(const f of world.fighters)if(f.goudieAdult)drawGoudieAdultUltOverlay(ctx,f,goudieAdultAtlas(),camX,GROUND_BASE_Y,interp);
    paintImpact(ctx,camX,interp);
    for(const f of world.fighters)if(f.kun)kunShow(ctx,world,f,camX,GROUND_BASE_Y,interp);
    this.vfx.render(ctx, camX, GROUND_BASE_Y, interp);
    this.drawBanterBubbles(ctx, world, configs, camX);
    this.drawEmoteBubbles(ctx, world, camX);

    ctx.restore();
    if(age<56)cutIn(ctx,configs[slot],age,slot);

    // 5. 顶部 HUD、实测帧率徽标与底部同步信息
    renderHud(ctx, world, configs, status, w, h, liveFps);
    for(const f of world.fighters)if(isExecuting(f,world.frame))
      drawExecution(ctx,Math.max(0,executionAge(f,world.frame)+interp-1),jingenSheet());
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    f: FighterEntity,
    cfg: NinjaConfig,
    camX: number,
    worldFrame: number,
    interp = 1, ballAway = false
  ): void {
    // End the frozen attack visually after the finishing impact.
    if(f.kun && worldFrame-f.kun.victory>=12 && worldFrame-f.kun.victory<72)
      f={...f,state:'IDLE',currentMove:null};
    const prev = this.prevFighters[f.slot];
    const smoothPos =
      prev &&
      prev.ninjaId === f.ninjaId &&
      !(f.jingen && f.currentMove==='SKILL2' && f.stateFrame<=1) &&
      Math.abs(f.x - prev.x) < 8000 &&
      Math.abs(f.z - prev.z) < 6000;
    const rx = smoothPos ? prev.x + (f.x - prev.x) * interp : f.x;
    const ry = smoothPos ? prev.y + (f.y - prev.y) * interp : f.y;
    const rz = smoothPos ? prev.z + (f.z - prev.z) * interp : f.z;

    const sx = fromFp(rx) - camX;
    const groundY = GROUND_BASE_Y + fromFp(rz);
    const altitude = fromFp(ry);
    const sy = groundY - altitude;

    if (f.scrollWindupFrames > 0) {
      const scroll = getScrollDef(f.scrollId);
      const progress = Math.max(0, Math.min(1, 1 - (f.scrollWindupFrames - interp) / SCROLL_WINDUP_FRAMES));
      ctx.save();
      ctx.translate(sx, sy - 150);
      ctx.fillStyle = 'rgba(7, 15, 32, 0.9)';
      ctx.strokeStyle = scroll.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-40, -21, 80, 29, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = scroll.color;
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`秘卷·${scroll.shortName}`, 0, -5);

      ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.beginPath();
      ctx.roundRect(-33, 0, 66, 4.5, 2.5);
      ctx.fill();
      ctx.fillStyle = scroll.color;
      if (progress > 0.02) {
        ctx.beginPath();
        ctx.roundRect(-33, 0, 66 * progress, 4.5, 2.5);
        ctx.fill();
      }
      ctx.restore();
    }
    // 地面投影
    const phase=stridePhase(f,interp);
    const bounds=f.ninjaId.endsWith('_puppy')||f.ninjaId==='goujun_bear'||f.ninjaId==='bohe_cat';
    const flight=(1-Math.cos(phase*Math.PI*(bounds?2:4)))*.5;
    const shadowScale = Math.max(0.45, 1 - altitude / 280)*(1-flight*.065);
    ctx.save();
    ctx.translate(sx,groundY);
    ctx.scale(shadowScale,shadowScale*.23);
    if (isMobileDevice) {
      ctx.fillStyle='#080d2196';
      ctx.beginPath();
      ctx.arc(0,0,50,0,Math.PI*2);
      ctx.fill();
    } else {
      ctx.fillStyle=getFighterShadowGrad(ctx);
      ctx.fillRect(-62,-62,124,124);
    }
    ctx.restore();

    // 1P 脚下蓝圈 / 2P 脚下红圈（清晰区分双方站位，镜像局也能一眼认出自己）
    if (f.state !== 'KO') {
      const isP1 = f.slot === 0;
      const ringScale = Math.max(0.62, shadowScale);
      const rx = 44 * ringScale;
      const ry = 13.5 * ringScale;
      ctx.save();
      ctx.translate(sx, groundY);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = isP1 ? 'rgba(56, 189, 248, 0.16)' : 'rgba(248, 113, 113, 0.16)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = isP1 ? 'rgba(56, 189, 248, 0.92)' : 'rgba(248, 113, 113, 0.92)';
      if (!isMobileDevice) {
        ctx.shadowColor = isP1 ? '#0ea5e9' : '#ef4444';
        ctx.shadowBlur = 10;
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = isP1 ? 'rgba(186, 230, 253, 0.65)' : 'rgba(254, 202, 202, 0.65)';
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();

    if (f.invulnFrames > 0) {
      const remaining = f.invulnFrames + 1 - interp;
      ctx.globalAlpha *= 1 - Math.min(1,remaining/4) * (.25 + .13*Math.sin(remaining*.34));
    }

    const armored = hasSuperArmor(f, cfg);

    // A single directional recoil stays still during hitstop, then settles.
    const struck = f.state === 'HITSTUN' || f.state === 'AIRBORNE';
    const recoilAge = Math.max(0, f.stateFrame - 1 + interp);
    const recoil = struck ? 8 * Math.max(0, 1 - recoilAge / 6) ** 2 : 0;
    ctx.translate(sx - f.facing * recoil, sy);

    ctx.scale(f.facing, 1);

    // 转身弹性压缩（120Hz 连续过渡，告别生硬 1 帧镜像瞬翻）+ 落地减震挤压
    const tp = Math.max(0, this.turnPulse[f.slot] - interp);
    if (tp > 0) {
      const tu = tp / 4;
      const turnScaleX = 1 - (f.state==='MOVE' || f.state==='ATTACK' ? .06 : .16) * tu * tu;
      ctx.scale(turnScaleX, 1 + (f.state==='MOVE' ? .008 : .04) * tu);
    }
    const lp = Math.max(0, this.landPulse[f.slot] - interp);
    if (lp > 0 && altitude <= 2) {
      const lu = lp / 6;
      const landScaleY = 1 - 0.14 * Math.sin(lu * Math.PI) + 0.03 * Math.sin((1 - lu) * Math.PI);
      ctx.scale(1 / Math.sqrt(landScaleY), landScaleY);
    }

    // 秘卷结印蓄力动作（9 帧后倾聚气结印）+ 释放瞬间前推掌势动作（11 帧顺滑回弹，告别僵硬站桩）
    if (f.scrollWindupFrames > 0) {
      const scroll = getScrollDef(f.scrollId);
      const charge = Math.max(0, Math.min(1, 1 - (f.scrollWindupFrames - interp) / SCROLL_WINDUP_FRAMES));
      const ease = Math.sin(charge * Math.PI * 0.5);
      // 脚底旋转结印法阵
      ctx.save();
      ctx.scale(1, 0.32);
      ctx.strokeStyle = scroll.color;
      ctx.globalAlpha = 0.45 + 0.45 * charge;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 32 + 12 * (1 - charge), 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate(worldFrame * 0.22);
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.restore();
      // 上升查克拉丝带
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = scroll.color;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const ang = worldFrame * 0.24 + i * (Math.PI / 2);
        const rx = Math.cos(ang) * (28 - 10 * charge);
        const ry0 = -8 - ((worldFrame * 4 + i * 18) % 62);
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.moveTo(rx, ry0 + 16);
        ctx.lineTo(rx * 0.65, ry0);
        ctx.stroke();
      }
      ctx.restore();
      // 蓄力屈膝后仰结印姿态
      const tremble = Math.sin(worldFrame * 1.4) * 1.2 * charge;
      ctx.translate(-6 * ease + tremble, 0);
      ctx.rotate(-0.12 * ease);
      ctx.scale(1 + 0.08 * ease, 1 - 0.11 * ease);
    } else if (this.scrollCastPulse[f.slot] > 0) {
      const sp = Math.max(0, this.scrollCastPulse[f.slot] - interp);
      const su = sp / 11;
      const snap = Math.sin(su * Math.PI) * su;
      ctx.translate(13 * snap, -7 * snap);
      ctx.rotate(0.14 * snap);
      ctx.scale(1 - 0.06 * snap, 1 + 0.1 * snap);
    }

    // 受击前 3 帧高光受击冲击闪光
    if ((f.state === 'HITSTUN' || f.state === 'AIRBORNE') && f.stateFrame <= 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (isMobileDevice) {
        ctx.fillStyle = 'rgba(255, 224, 178, 0.34)';
        ctx.beginPath();
        ctx.arc(0, -52, 42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const hitGlow = ctx.createRadialGradient(0, -52, 4, 0, -52, 56);
        hitGlow.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
        hitGlow.addColorStop(0.55, 'rgba(251, 146, 60, 0.34)');
        hitGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = hitGlow;
        ctx.beginPath();
        ctx.arc(0, -52, 56, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const hasStackedEmpowered =
      (f.empoweredBasicFrames > 0 && f.ultEmpoweredBasicFrames > 0) || f.stackedEmpoweredActive;
    if (armored || f.berserkFrames || f.protectionActive || f.empoweredBasicFrames || f.ultEmpoweredBasicFrames) {
      ctx.save();
      const isThunderAwaken = f.ninjaId === 'sikong_thunder' && f.berserkFrames > 0;
      const color = hasStackedEmpowered
        ? '#c084fc'
        : isThunderAwaken
          ? '#38bdf8'
          : f.berserkFrames || f.protectionActive
            ? '#ff4637'
            : '#ffbf49';
      const radius = (hasStackedEmpowered ? 84 : 74) + Math.sin(worldFrame * 0.24) * 6;
      ctx.globalCompositeOperation = 'lighter';
      if (isMobileDevice) {
        ctx.fillStyle = color + '34';
        ctx.beginPath();
        ctx.arc(0, -48, radius * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color + '48';
        ctx.beginPath();
        ctx.arc(0, -48, radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const aura = ctx.createRadialGradient(0, -48, 8, 0, -48, radius);
        aura.addColorStop(0, color + 'cc');
        aura.addColorStop(0.62, color + '52');
        aura.addColorStop(1, color + '00');
        ctx.fillStyle = aura;
        ctx.fillRect(-90, -140, 180, 190);
      }
      ctx.restore();
    }

    const move = f.state === 'ATTACK' && f.currentMove ? cfg.moves[f.currentMove] : undefined;
    if (cfg.appearance && cfg.appearance !== 'PROTOTYPE') {
      if (move?.visualStyle === 'BAMBOO_FOREST_SLASH') {
        ctx.save();
        ctx.translate(0, altitude);
        drawBambooGrove(ctx, drawingFrame(move, Math.max(0, f.stateFrame - 1 + interp)));
        ctx.restore();
      }
      drawActor(ctx, cfg.appearance, worldFrame, f, move, interp, ballAway);
    } else {
      this.drawPrototypeModel(ctx, f, cfg);
    }

    // 秘卷结印胸前光印 / 释放瞬间前推印纹冲击环
    if (f.scrollWindupFrames > 0) {
      const scroll = getScrollDef(f.scrollId);
      const charge = Math.max(0, Math.min(1, 1 - (f.scrollWindupFrames - interp) / SCROLL_WINDUP_FRAMES));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(18, -48);
      ctx.fillStyle = scroll.color;
      ctx.globalAlpha = 0.5 + 0.45 * charge;
      ctx.beginPath();
      ctx.arc(0, 0, 7 + 8 * charge, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('印', 0, 0);
      ctx.restore();
    } else if (this.scrollCastPulse[f.slot] > 0) {
      const sp = Math.max(0, this.scrollCastPulse[f.slot] - interp);
      const prog = 1 - sp / 11;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = this.scrollCastColor[f.slot];
      ctx.globalAlpha = (1 - prog) * 0.9;
      ctx.lineWidth = 3.5 * (1 - prog * 0.5);
      ctx.beginPath();
      ctx.ellipse(26 + prog * 28, -46, 10 + prog * 18, 22 + prog * 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 寒冰减速结霜蓝雾覆层（脚下寒霜阵 + 环绕手绘雪花，不糊住角色立绘）
    if (f.slowFrames > 0) {
      ctx.save();
      const frostGrad = ctx.createRadialGradient(0, -4, 4, 0, -4, 40);
      frostGrad.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
      frostGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.16)');
      frostGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = frostGrad;
      ctx.beginPath();
      ctx.ellipse(0, -4, 40, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const ang = worldFrame * 0.08 + i * ((Math.PI * 2) / 3);
        const fxX = Math.cos(ang) * 32;
        const fxY = -38 + Math.sin(ang) * 14 - (i % 2) * 10;
        if (!fx(ctx, 16, fxX, fxY, 16, 16, 0.82, ang)) {
          ctx.fillStyle = '#bae6fd';
          ctx.beginPath();
          ctx.arc(fxX, fxY, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 外挂加速疾风流线光带
    if (f.speedBoostFrames > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const yy = -18 - i * 18;
        const phase = ((worldFrame * 4 + i * 17) % 28);
        const grad = ctx.createLinearGradient(-56 - phase * 0.6, yy, -10, yy);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
        grad.addColorStop(0.7, 'rgba(125, 211, 252, 0.65)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-56 - phase * 0.6, yy);
        ctx.lineTo(-10, yy - 2.2);
        ctx.lineTo(-14, yy + 2.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 若被狗爹 2 技能大尾巴缠住，绘制带立体毛绒渐变与光环的缠绕大尾巴
    if (f.grabbedByTailFrames > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const yy = -24 - i * 16;
        const rot = 0.14 * (i % 2 === 0 ? 1 : -1);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.ellipse(0, yy, 22, 7.5, rot, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, yy - 1.2, 20, 6.2, rot, -0.4, Math.PI * 0.9);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 若被泰迪 1 技能翠竹命中，在受控角色身上绘制破土交叉翠竹牢笼
    if (f.bambooTrapFrames > 0) {
      drawBambooCageOverlay(ctx, f.bambooTrapFrames, worldFrame);
    }

    // 攻击招式特效
    if (f.state === 'ATTACK' && f.currentMove) {
      const move = cfg.moves[f.currentMove];
      if (move) {
        const start = move.hitboxes[0]?.startFrame ?? move.projectiles?.[0]?.frame ?? 6;
        const end = move.hitboxes.at(-1)?.endFrame ?? start+5;
        const quick=/^MINT_CLAW|^MINT_DASH_RUSH|^DAGGER_|^PUPPY_|^CLAW_|^TAIL_SWEEP|^DASH/.test(move.visualStyle);
        const bearFX=/^(BURROW_|CAP_|DOG_ARMY_)/.test(move.visualStyle);
        if (cfg.appearance==='MAODIE') {
          ctx.save();
          const fxTime=drawingFrame(move,Math.max(0,f.stateFrame-1+interp));
          drawMaodieMoveVisual(ctx,move.id,fxTime,f.moveGrantedGuardChakra);
          ctx.restore();
        } else if (cfg.appearance==='CK_SWORD') {
          ctx.save();
          const fxTime=drawingFrame(move,Math.max(0,f.stateFrame-1+interp));
          drawCkMoveVisual(ctx,move.visualStyle,fxTime,move.id);
          ctx.restore();
        } else if (cfg.appearance==='GOUDIE_ADULT') {
          ctx.save();
          const fxTime=drawingFrame(move,Math.max(0,f.stateFrame-1+interp));
          drawGoudieAdultMoveVisual(ctx,move.visualStyle,fxTime,move.id);
          ctx.restore();
        } else if (cfg.appearance==='GOUDIE_PRINCE') {
          ctx.save();
          const fxTime=drawingFrame(move,Math.max(0,f.stateFrame-1+interp));
          drawGoudiePrinceMoveVisual(ctx,move.visualStyle,fxTime,move.id,Boolean(f.prince?.empoweredCast));
          ctx.restore();
        } else if (cfg.appearance!=='JINGEN' && cfg.appearance!=='NAIWA_FROG' && !bearFX && (!quick || (f.stateFrame>=start-1 && f.stateFrame<=end+3))) {
          ctx.save();
          if (move.visualStyle==='DAGGER_EMPOWERED' && f.moveHitIds.length) ctx.globalAlpha*=.28;
          if (quick) ctx.globalAlpha*=Math.min(1,(end+4-f.stateFrame)/4);
          const fxTime=drawingFrame(move,Math.max(0,f.stateFrame-1+interp));
          const art=drawingMove(move);
          if(cfg.appearance==='BOHE_CAT'){
            drawBoheMoveVisual(ctx,move.visualStyle,fxTime);
          }else if(cfg.appearance==='XIAOHEIZI_KUN'){
            drawXiaoheiziMoveVisual(ctx,move.visualStyle,fxTime,f.facing,art.hitboxes[0]?.startFrame??start,art.hitboxes.at(-1)?.endFrame??end);
          }else if(cfg.appearance==='SIKONG_THUNDER'){
            drawSikongMoveVisual(ctx,move.visualStyle,fxTime);
          }else if(cfg.appearance==='TAIDI_PANDA'){
            drawTaidiMoveVisual(ctx,move.visualStyle,fxTime);
          }else if (!paintSkill(ctx, art, fxTime))
            this.drawMoveVisual(ctx, move.visualStyle, fxTime, cfg.accentColor);
          ctx.restore();
        }
      }
    }

    ctx.restore();

    // 玩家头顶精致胶囊名牌（清晰区分 1P/2P 与角色名，告别生硬纯白等宽小字）
    if (f.state !== 'KO') {
      ctx.save();
      const stateLabel =
        f.state === 'ATTACK' && f.currentMove
          ? `${f.currentMove}(${f.stateFrame}f)`
          : f.bambooTrapFrames > 0
            ? '被竹牢困住!'
            : f.grabbedByTailFrames > 0
              ? '被尾巴缠住!'
            : f.berserkFrames > 0
              ? `${f.state}[${f.ninjaId === 'sikong_thunder' ? '雷霆之力' : '红眼狂暴'}]`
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
        cfg.appearance === 'GOUJUN_BEAR' || cfg.appearance === 'GOUDIE_PUPPY' ||
        cfg.appearance === 'WAIGUA_PUPPY' ||
        cfg.appearance === 'WANZI_PUPPY' || cfg.appearance === 'GOUYE_PUPPY' || cfg.appearance === 'HAHA_PUPPY';
      const ty = sy - (isPuppy ? 114 : cfg.appearance === 'BOHE_CAT' || cfg.appearance === 'MAODIE' ? 116 : cfg.appearance === 'TAIDI_PANDA' ? 130 : cfg.appearance === 'NAIWA_FROG' ? 137 : cfg.appearance === 'XIAOHEIZI_KUN' ? (move?.id === 'ULTIMATE' ? 153 : 128) : 164);
      const isP1 = f.slot === 0;
      const tagColor = isP1 ? '#fb923c' : '#38bdf8';
      const label = this.showDebugBoxes ? `P${f.slot + 1} ${stateLabel}` : `P${f.slot + 1} · ${cfg.name}`;
      ctx.font = '700 10.5px "Microsoft YaHei", "Segoe UI", sans-serif';
      const textW = ctx.measureText(label).width;
      const pillW = textW + 14;
      const pillH = 16;
      const pillX = sx - pillW / 2;
      const pillY = ty - pillH + 2;

      ctx.fillStyle = 'rgba(5, 13, 28, 0.78)';
      ctx.strokeStyle = isP1 ? 'rgba(251, 146, 60, 0.85)' : 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 8);
      ctx.fill();
      ctx.stroke();

      // 下方精巧指向三角
      ctx.fillStyle = tagColor;
      ctx.beginPath();
      ctx.moveTo(sx - 3.5, pillY + pillH + 1);
      ctx.lineTo(sx + 3.5, pillY + pillH + 1);
      ctx.lineTo(sx, pillY + pillH + 5);
      ctx.closePath();
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = isP1 ? '#fff7ed' : '#f0f9ff';
      ctx.fillText(label, sx, pillY + 11.5);
      ctx.restore();
    }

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
    if(style==='DROOL_CANNON'||style==='SPIT_DROOL')ctx.translate(5,-16);
    if (drawHahaMoveVisual(ctx,style,frame)||drawGouyeMoveVisual(ctx,style,frame)||drawWanziMoveVisual(ctx, style, frame)) {
      ctx.restore();
      return;
    }
    if (style === 'ULTIMATE') {
      // 3技能·刀分裂：蓄力悬浮 5 把灵光短刀阵列（金属刀锋 + 手绘星芒 + 聚气法阵）
      if (frame < 24) {
        const charge = Math.min(1, frame / 16);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        fx(ctx, 14, 34, -46, 84 * (0.65 + 0.35 * charge), 116 * (0.65 + 0.35 * charge), 0.55 * charge, frame * 0.14);
        ctx.restore();
        for (let i = 0; i < 5; i++) {
          const dy = -84 + i * 19;
          const dx = 38 + (i === 2 ? 14 : i === 1 || i === 3 ? 7 : 0);
          ctx.save();
          ctx.translate(dx, dy);
          // 灵光刃气外辉
          const aura = ctx.createLinearGradient(-16, 0, 24, 0);
          aura.addColorStop(0, 'rgba(56, 189, 248, 0)');
          aura.addColorStop(0.6, 'rgba(56, 189, 248, 0.72)');
          aura.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.moveTo(-18, -5.5);
          ctx.lineTo(24, 0);
          ctx.lineTo(-18, 5.5);
          ctx.closePath();
          ctx.fill();
          // 锐利银蓝刃体
          ctx.fillStyle = '#f0f9ff';
          ctx.beginPath();
          ctx.moveTo(-11, -2.6);
          ctx.lineTo(19, 0);
          ctx.lineTo(-11, 2.6);
          ctx.closePath();
          ctx.fill();
          // 鎏金刀镡
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-11, -5);
          ctx.lineTo(-11, 5);
          ctx.stroke();
          if (i === 2 || frame % 6 < 3) {
            fx(ctx, 17, 14, 0, 22, 22, 0.75 * charge, frame * 0.12 + i);
          }
          ctx.restore();
        }
      }
    } else if (style === 'TAIL_GRAB') {
      // 2技能：向前甩出毛绒立体大尾巴抓取 + 破风气弧
      const reach = Math.min(118, frame * 11.5);
      ctx.save();
      ctx.lineCap = 'round';
      // 阴影轮廓 + 灰白渐变毛绒尾身 + 亮白高光毛边
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.quadraticCurveTo(reach * 0.5, -45, reach, -22);
      ctx.stroke();

      const tailGrad = ctx.createLinearGradient(0, -42, reach, -20);
      tailGrad.addColorStop(0, '#94a3b8');
      tailGrad.addColorStop(0.65, '#cbd5e1');
      tailGrad.addColorStop(1, '#f8fafc');
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = 12;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(reach * 0.45, -36);
      ctx.quadraticCurveTo(reach * 0.76, -34, reach + 4, -22);
      ctx.stroke();

      if (frame >= 4 && frame <= 14) {
        fx(ctx, 14, reach, -22, 48, 48, Math.max(0, 1 - (frame - 4) / 10) * 0.75, frame * 0.25);
      }
      ctx.restore();
    } else if (style === 'WAIGUA_CHEAT') {
      // 1技能·外挂：手绘金光护阵 + 赛博青金双逆转能量环 + 星辉爆发
      const p = Math.min(1, frame / 18);
      const fade = Math.max(0, 1 - p * 0.85);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fx(ctx, 12, 4, -44, 126 + p * 36, 134 + p * 36, fade * 0.72, 0);
      fx(ctx, 17, 4, -52, 82 * (1 - p * 0.35), 82 * (1 - p * 0.35), fade * 0.9, frame * 0.16);
      // 脚下赛博青金双环
      ctx.strokeStyle = frame % 4 < 2 ? 'rgba(250, 204, 21, 0.88)' : 'rgba(56, 189, 248, 0.88)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(4, -2, 34 + p * 38, 12 + p * 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (style === 'ICE_BREATH') {
      // 2技能·向前方哈气：优先使用手绘寒霜喷雾贴图（effects.webp #6）
      const p = Math.min(1, Math.max(0, (frame - 4) / 14));
      const fade = Math.sin(Math.min(1, p) * Math.PI);
      if (fx(ctx, 6, 78, -36, 128 + p * 26, 86 + p * 18, Math.max(0.35, fade) * 0.95, 0, 1)) {
        fx(ctx, 16, 108, -42, 22, 22, fade * 0.85, frame * 0.18);
      } else {
        const grad = ctx.createLinearGradient(24, -34, 114, -34);
        grad.addColorStop(0, 'rgba(224, 242, 254, 0.9)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(24, -36);
        ctx.lineTo(114, -62);
        ctx.lineTo(114, -8);
        ctx.closePath();
        ctx.fill();
      }
    } else if (style === 'ICE_PILLAR') {
      // 3技能·召唤冰柱：巨型冰柱从天而降砸落并冰爆碎裂！
      const dropProgress = Math.min(1, Math.max(0, (frame - 6) / 10));
      const pillarX = 115;
      const pillarBottomY = -220 + dropProgress * 220;
      const pillarH = 195;
      const pillarW = 76;
      if(frame>=6 && frame<=46 && fx(ctx,10,pillarX,pillarBottomY-85,182,202,Math.min(1,(46-frame)/10))){
        if (dropProgress >= 1) {
          fx(ctx, 14, pillarX, -2, 160 + (frame - 16) * 4, 52 + (frame - 16) * 1.4, Math.max(0, (46 - frame) / 28) * 0.8);
        }
        ctx.restore();return;
      }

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
      // 3技能：猩红狂暴怒吼爆发（蓄力后一次性手绘赤金爆裂 + 冲天气浪 + 地面裂震环）
      const u = Math.min(1, Math.max(0, (frame - 8) / 26));
      const fade = frame < 8 ? (frame / 8) * 0.5 : Math.max(0, 1 - u * 0.85);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fx(ctx, 1, 10, -44, 150 + u * 135, 150 + u * 135, fade * 0.95, u * 0.35);
      fx(ctx, 12, 10, -52, 128 + u * 48, 140 + u * 52, fade * 0.72, 0);
      const r = 34 + u * 136;
      const g = ctx.createRadialGradient(10, -38, 12, 10, -38, r);
      g.addColorStop(0, 'rgba(254, 202, 202, 0.32)');
      g.addColorStop(0.55, 'rgba(239, 68, 68, 0.28)');
      g.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(10, -38, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(252, 165, 165, ${(fade * 0.9).toFixed(2)})`;
      ctx.lineWidth = 4.5 * (1 - u * 0.55);
      ctx.beginPath();
      ctx.ellipse(10, -2, 42 + u * 128, 14 + u * 38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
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
      if (!fx(ctx, 8, 28, -46, 68, 68, 0.85, 0)) {
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(24, -46, 26, -0.9, 0.9);
        ctx.stroke();
      }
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
    worldFrame: number,
    ready: boolean
  ): void {
    const sx = fromFp(item.x) - camX;
    const sy = GROUND_BASE_Y + fromFp(item.z);
    const pulse = 1 + Math.sin(worldFrame * 0.22) * 0.14;
    const lifeRatio = Math.max(0, item.remainingFrames / GROUND_WEAPON_LIFETIME_FRAMES);

    ctx.save();
    if (ready) {
      ctx.font='bold 14px "Microsoft YaHei",sans-serif';
      ctx.textAlign='center';
      ctx.lineWidth=4;
      ctx.strokeStyle='#132039';
      ctx.strokeText('A · 瞬刺',sx,sy-63);
      ctx.fillStyle='#fff2a8';
      ctx.fillText('A · 瞬刺',sx,sy-63);
    }
    // 拾取提示金色光圈（双层呼吸辉光）
    const glowColor = item.ownerSlot === 0 ? '#facc15' : '#38bdf8';
    const ringGrad = ctx.createRadialGradient(sx, sy, 2, sx, sy, 32 * pulse);
    ringGrad.addColorStop(0, item.ownerSlot === 0 ? 'rgba(250, 204, 21, 0.36)' : 'rgba(56, 189, 248, 0.36)');
    ringGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 32 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 26 * pulse, 9.5 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 剩余留场时间扇形弧（带深色底环）
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(sx, sy - 44, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(sx, sy - 44, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
    ctx.stroke();

    // 倒插在地面上的短刀（双面钢刃渐变 + 鎏金护手 + 缠绳刀柄 + 手绘寒光）
    ctx.translate(sx, sy);
    const bladeGrad = ctx.createLinearGradient(-4, -24, 4, -24);
    bladeGrad.addColorStop(0, '#94a3b8');
    bladeGrad.addColorStop(0.5, '#ffffff');
    bladeGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = bladeGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, -24);
    ctx.lineTo(4, -24);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 刃脊中线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(0, 0);
    ctx.stroke();
    // 鎏金菱形护手
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-8.5, -26, 17, 3.6, 1.8);
    ctx.fill();
    ctx.stroke();
    // 缠柄
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.roundRect(-2.4, -37, 4.8, 11.5, 2);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-2, -34);
    ctx.lineTo(2, -32);
    ctx.moveTo(-2, -30);
    ctx.lineTo(2, -28);
    ctx.stroke();
    fx(ctx, 17, 0, -24, 24, 24, 0.72, worldFrame * 0.08);

    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(6, 12, 26, 0.92)';
    ctx.textAlign = 'center';
    ctx.strokeText(`P${item.ownerSlot + 1} 捡刀`, 0, -58);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`P${item.ownerSlot + 1} 捡刀`, 0, -58);
    ctx.restore();
  }

  private drawWindVortexHazard(
    ctx: CanvasRenderingContext2D,
    hz: { x: number; z: number; width: number; zHalfWidth: number; remainingFrames: number },
    camX: number,
    groundBaseY: number,
    worldFrame: number
  ): void {
    const sx = fromFp(hz.x) - camX;
    const sy = groundBaseY + fromFp(hz.z);
    const rx = fromFp(hz.width) * 0.5;
    const ry = fromFp(hz.zHalfWidth) * 0.55;
    const fade = Math.min(1, hz.remainingFrames / 24);
    if(fx(ctx,11,sx,sy-rx*.92,rx*2.26,rx*2.28,.82*fade,.03*Math.sin(worldFrame*.15))){
      fx(ctx,14,sx,sy,rx*2.15,ry*3,.72*fade);return;
    }
    ctx.save();
    ctx.globalAlpha = 0.86 * fade;
    const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, rx);
    grad.addColorStop(0, 'rgba(52, 211, 153, 0.55)');
    grad.addColorStop(0.6, 'rgba(16, 185, 129, 0.25)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4 层高速旋转吸附青风环
    for (let i = 0; i < 4; i++) {
      const yy = sy - i * 24 - 6;
      const r = rx * (0.45 + i * 0.16);
      const start = worldFrame * 0.35 + i * 1.4;
      ctx.strokeStyle = i % 2 === 0 ? '#6ee7b7' : '#d1fae5';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(sx, yy, r, Math.max(8, ry * 0.38), 0, start, start + Math.PI * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBanterBubbles(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    configs: [NinjaConfig, NinjaConfig],
    camX: number
  ): void {
    const isIntro =
      world.roundNumber === 1 &&
      world.winnerSlot === null &&
      world.frame >= 6 &&
      world.frame <= 185;
    const isWin = world.winnerSlot === 0 || world.winnerSlot === 1;
    if (!isIntro && !isWin) return;

    const drawBubble = (slot: 0 | 1, text: string, alpha: number) => {
      const f = world.fighters[slot];
      const sx = Math.max(92, Math.min(868, fromFp(f.x) - camX));
      const sy = GROUND_BASE_Y + fromFp(f.z) - fromFp(f.y) - 138;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      const padX = 11;
      const w = Math.min(240, ctx.measureText(text).width + padX * 2);
      const h = 28;
      const bx = Math.max(12, Math.min(948 - w, sx - w / 2));
      const by = Math.max(66, sy - h);

      ctx.fillStyle = slot === 0 ? 'rgba(15, 23, 42, 0.92)' : 'rgba(12, 24, 44, 0.92)';
      ctx.strokeStyle = slot === 0 ? '#fb923c' : '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, h, 9);
      ctx.fill();
      ctx.stroke();

      // 气泡小尖角
      ctx.beginPath();
      ctx.moveTo(sx - 5, by + h);
      ctx.lineTo(sx, by + h + 7);
      ctx.lineTo(sx + 5, by + h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef9c3';
      ctx.textAlign = 'center';
      ctx.fillText(text, bx + w / 2, by + 18, w - 12);
      ctx.restore();
    };

    if (isIntro) {
      const [line1, line2] = getIntroBanter(configs[0].id, configs[1].id);
      const fade = world.frame > 160 ? Math.max(0, (185 - world.frame) / 25) : Math.min(1, (world.frame - 6) / 14);
      if (world.frame <= 110 && !this.activeEmotes[0]) {
        drawBubble(0, line1, fade);
      }
      if (world.frame >= 48 && !this.activeEmotes[1]) {
        const fade2 = world.frame > 160 ? fade : Math.min(1, (world.frame - 48) / 14);
        drawBubble(1, line2, fade2);
      }
    } else if (world.winnerSlot === 0 || world.winnerSlot === 1) {
      const winSlot = world.winnerSlot;
      const loseSlot = winSlot === 0 ? 1 : 0;
      const winLine = getVictoryBanter(configs[winSlot].id, configs[loseSlot].id);
      if (!this.activeEmotes[winSlot]) drawBubble(winSlot, winLine, 0.96);
    }
  }

  private drawEmoteBubbles(
    ctx: CanvasRenderingContext2D,
    world: WorldState,
    camX: number
  ): void {
    for (const slot of [0, 1] as const) {
      const em = this.activeEmotes[slot];
      if (!em) continue;
      const def = getEmoteDef(em.emoteId);
      const f = world.fighters[slot];
      const age = em.max - em.remaining;
      const pop = age < 10 ? 0.55 + 0.55 * Math.sin((age / 10) * Math.PI * 0.75) : 1;
      const alpha = em.remaining < 24 ? em.remaining / 24 : 1;
      const bob = Math.sin(age * 0.22) * 3;
      const sx = Math.max(96, Math.min(864, fromFp(f.x) - camX));
      const sy = GROUND_BASE_Y + fromFp(f.z) - fromFp(f.y) - 146 + bob;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.scale(pop, pop);
      const label = `${def.icon} ${def.text}`;
      ctx.font = 'bold 13px "Segoe UI", "Microsoft YaHei", sans-serif';
      const w = Math.min(248, ctx.measureText(label).width + 24);
      const h = 32;
      ctx.fillStyle = 'rgba(7, 16, 32, 0.94)';
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h, 11);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(6, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -11, w - 16);
      ctx.restore();
    }
  }

  private drawDecoy(ctx: CanvasRenderingContext2D, d: DecoyEntity, camX: number): void {
    const sx = fromFp(d.x) - camX;
    const sy = GROUND_BASE_Y + fromFp(d.z) - fromFp(d.y);
    ctx.save();
    ctx.globalAlpha = Math.min(1, d.remainingFrames / 16);
    // 地面影子
    ctx.fillStyle = 'rgba(7, 14, 28, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1, 18, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 圆柱木桩立体树皮渐变
    const bark = ctx.createLinearGradient(sx - 13, sy - 42, sx + 13, sy - 42);
    bark.addColorStop(0, '#451a03');
    bark.addColorStop(0.35, '#92400e');
    bark.addColorStop(0.7, '#78350f');
    bark.addColorStop(1, '#3b1603');
    ctx.fillStyle = bark;
    ctx.strokeStyle = '#290f02';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(sx - 13, sy - 44, 26, 44, 7);
    ctx.fill();
    ctx.stroke();
    // 树皮竖纹
    ctx.strokeStyle = 'rgba(41, 15, 2, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy - 34);
    ctx.lineTo(sx - 6, sy - 6);
    ctx.moveTo(sx + 5, sy - 30);
    ctx.lineTo(sx + 5, sy - 8);
    ctx.stroke();
    // 忍者赤红绑绳
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy - 22);
    ctx.quadraticCurveTo(sx, sy - 18, sx + 12, sy - 22);
    ctx.stroke();
    // 顶面年轮切面
    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(sx, sy - 42, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(sx, sy - 42, 6.5, 2.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 顶部可爱嫩叶
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx + 9, sy - 34);
    ctx.quadraticCurveTo(sx + 19, sy - 44, sx + 21, sy - 34);
    ctx.quadraticCurveTo(sx + 15, sy - 30, sx + 9, sy - 34);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    p: ProjectileEntity,
    camX: number,
    worldFrame: number,
    interp = 1, owner?: FighterEntity
  ): void {
    const pp = this.prevProjectiles.get(p.id);
    const px = pp && Math.abs(p.x - pp.x) < 12000 ? pp.x + (p.x - pp.x) * interp : p.x;
    const py = pp ? pp.y + (p.y - pp.y) * interp : p.y;
    const pz = pp ? pp.z + (p.z - pp.z) * interp : p.z;
    const sx = fromFp(px) - camX;
    const groundY = GROUND_BASE_Y + fromFp(pz);
    const sy = groundY - fromFp(py) - fromFp(p.height) / 2;

    ctx.save();
    // 地面影子
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, groundY, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if(projectileArt(ctx,p.kind,sx,sy,fromFp(p.width),fromFp(p.height),worldFrame,p.facing)){
      // Keep the original shadow and collision debug overlay.
    }else if(p.kind==='BASKETBALL'){
      // Ease the returning ball into the palms instead of the fighter's root.
      const reach=owner && p.ballMode==='return' && (owner.state==='IDLE'||owner.currentMove==='SKILL2')
        ? Math.max(0,1-Math.hypot(fromFp(px-owner.x),fromFp(pz-owner.z))/100):0;
      const hand=owner?fromFp(owner.x)-camX+39*owner.facing:sx;
      drawBasketballProjectile(ctx,p,sx+(hand-sx)*reach,groundY,
        fromFp(py)*(1-reach)+24*reach,interp,reach);
    }else if(p.kind==='THUNDER_ORB'){
      drawThunderOrbProjectile(ctx,p,sx,groundY,worldFrame);
    }else if(p.kind==='BAMBOO_SPEAR'){
      drawBambooSpearProjectile(ctx,p,sx,groundY,worldFrame);
    }else if(p.kind==='SWORD_QI'){
      drawSwordQiProjectile(ctx,p,sx,groundY,worldFrame);
    }else if(p.kind==='PRINCE_SWORD'){
      drawPrinceSwordProjectile(ctx,p,sx,groundY,worldFrame);
    }else if(p.kind==='PRINCE_SCAR'){
      drawPrinceScarProjectile(ctx,p,sx,groundY,worldFrame);
    }else if(p.kind==='DOG_ARMY_PUPPY'){
      ctx.translate(sx,groundY);ctx.scale(.61*p.facing,.61);
      const stride=p.id*7-p.remainingFrames;
      const trail=ctx.createLinearGradient(-148,0,0,0);
      trail.addColorStop(0,'#49aaff00');
      trail.addColorStop(.7,p.hitstopFrames===6?'#ffb13bbc':'#64d8ff99');
      trail.addColorStop(1,'#fffbdc');
      ctx.fillStyle=trail;
      for(let i=0;i<4;i++){
        const y=-12-i*12;
        ctx.beginPath();
        ctx.moveTo(-145+19*Math.sin(stride*.36+i),y+6);
        ctx.lineTo(-10,y-3);ctx.lineTo(-10,y+3);ctx.fill();
      }
      ctx.fillStyle='#ffe2aa99';
      for(let i=0;i<5;i++){
        const u=((stride+i*3)%16+16)%16/16;
        ctx.beginPath();ctx.arc(-30-87*u,1-19*u*u,4*(1-u),0,Math.PI*2);ctx.fill();
      }
      drawActor(ctx,['GOUDIE_PUPPY','WANZI_PUPPY','WAIGUA_PUPPY'][p.id%3],stride+80);
    }else if(p.kind==='DROOL_SHOT'){
      drawDroolProjectile(ctx,p,sx,groundY,sy,worldFrame);
    }else if (p.kind === 'SNOWBALL') {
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
        ctx.save();
          ctx.translate(sx+ox,sy+oy);
          ctx.rotate(i+worldFrame*.09);
          ctx.beginPath();
          ctx.moveTo(-3,0);ctx.lineTo(0,-9);ctx.lineTo(3,0);ctx.lineTo(0,9);
          ctx.fill();
          ctx.restore();
      }
    } else if (p.kind === 'PUPPY_WAIGUA' || p.kind === 'PUPPY_WANZI') {
      // 召唤出来的兄弟：歪瓜 & 丸子（两只萌萌冲锋小哈士奇）
      const isWanzi = p.kind === 'PUPPY_WANZI';
      const hop = Math.abs(Math.sin(worldFrame * 0.55)) * 7;
      ctx.translate(sx, groundY - hop);
      ctx.scale(p.facing, 1);

      ctx.save();
      ctx.scale(.68,.68);
      drawActor(ctx,isWanzi?'WANZI_PUPPY':'WAIGUA_PUPPY',worldFrame);
      ctx.restore();
      // 兄弟头顶带描边名字标签
      ctx.scale(p.facing, 1);
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5, 13, 28, 0.92)';
      const buddyName = isWanzi ? '丸子' : '歪瓜';
      ctx.strokeText(buddyName, 0, -72);
      ctx.fillStyle = isWanzi ? '#fde68a' : '#bae6fd';
      ctx.fillText(buddyName, 0, -72);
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
      if (isSpirit && !isMobileDevice) {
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