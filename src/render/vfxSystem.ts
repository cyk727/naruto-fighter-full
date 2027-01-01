import {fx,scrollArt} from './arenaArt';
import { fromFp } from '../core/constants';
import { getScrollDef } from '../core/scrolls';
import type { ScrollId } from '../core/scrolls';
import type { FighterEntity, GameEvent } from '../core/types';
import { isMobileDevice } from './actors';

const MAX_PARTICLES = isMobileDevice ? 48 : 160;

interface Particle {
  art?: number;
  x: number;
  z: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  z: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface ScrollBurst {
  scrollId: ScrollId;
  x: number;
  z: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ShockRing {
  x: number;
  z: number;
  y: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  flat?: boolean;
}

/**
 * 纯表现层视觉特效系统（只消费 core 发射的 GameEvent，绝不反向影响逻辑）
 */
export class VfxSystem {
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private scrollBursts: ScrollBurst[] = [];
  private rings: ShockRing[] = [];

  public ingestEvents(
    events: GameEvent[],
    fighters?: readonly [FighterEntity, FighterEntity]
  ): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'SKILL_LINK':
          this.texts.push({
            x:fromFp(ev.x),z:fromFp(ev.z),y:126,text:ev.label,
            color:'#ffe59b',life:24,maxLife:24,scale:1,
          });
          break;
        case 'CK_STANCE': {
          const cx = fromFp(ev.x);
          const cz = fromFp(ev.z);
          const isArray = ev.mode === 'SWORD_ARRAY';
          const isSheathe = ev.mode === 'SHEATHE';
          const cnt = isMobileDevice ? (isSheathe ? 5 : 8) : (isSheathe ? 10 : 16);
          for (let i = 0; i < cnt; i++) {
            const ang = (Math.PI * 2 * i) / cnt;
            const spd = isArray ? 5.5 : isSheathe ? 2.8 : 3.8;
            this.particles.push({
              x: cx,
              z: cz,
              y: 52,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd + 1.2,
              art: !isSheathe && i % 3 === 0 ? 17 : undefined,
              size: isArray ? 5.5 : 4.2,
              color: isSheathe ? '#e2e8f0' : i % 2 === 0 ? '#38bdf8' : '#fde047',
              life: isSheathe ? 18 : 24,
              maxLife: isSheathe ? 18 : 24,
            });
          }
          if (!isSheathe) {
            this.rings.push({
              x: cx, z: cz, y: 12, maxRadius: isArray ? 132 : 88,
              color: isArray ? '#38bdf8' : '#fde047', life: 18, maxLife: 18, flat: true,
            });
          }
          this.texts.push({
            x: cx,
            z: cz,
            y: 118,
            text: isArray ? '四剑诛仙阵!!' : isSheathe ? '收剑归鞘' : '御剑环身!',
            color: isArray ? '#7dd3fc' : isSheathe ? '#e2e8f0' : '#fde047',
            life: isSheathe ? 30 : 44,
            maxLife: isSheathe ? 30 : 44,
            scale: isArray ? 1.32 : isSheathe ? 1.05 : 1.15,
          });
          break;
        }
        case 'PRINCE_EMPOWER': {
          const px = fromFp(ev.x);
          const pz = fromFp(ev.z);
          const cnt = isMobileDevice ? 8 : 16;
          for (let i = 0; i < cnt; i++) {
            const ang = (Math.PI * 2 * i) / cnt;
            this.particles.push({
              x: px,
              z: pz,
              y: 56,
              vx: Math.cos(ang) * 4.6,
              vy: Math.sin(ang) * 4.6 + 1.4,
              art: i % 3 === 0 ? 17 : undefined,
              size: 4.8,
              color: i % 2 === 0 ? '#facc15' : '#34d399',
              life: 24,
              maxLife: 24,
            });
          }
          this.rings.push({
            x: px, z: pz, y: 14, maxRadius: ev.kind === 'ULT' ? 128 : 92,
            color: ev.kind === 'ULT' ? '#fde047' : '#34d399', life: 18, maxLife: 18, flat: true,
          });
          const label =
            ev.kind === 'READY'
              ? '龙纹蓄满 · 下招强化!'
              : ev.kind === 'S1'
                ? '强化 · 五剑御守!'
                : ev.kind === 'S2'
                  ? '强化 · 三道剑痕!'
                  : '强化 · 三皇共斩!!';
          this.texts.push({
            x: px,
            z: pz,
            y: 124,
            text: label,
            color: ev.kind === 'ULT' ? '#fde047' : '#34d399',
            life: 46,
            maxLife: 46,
            scale: ev.kind === 'ULT' ? 1.34 : 1.16,
          });
          break;
        }
        case 'HEAL': {
          const hx = fromFp(ev.x);
          const hz = fromFp(ev.z);
          const hy = fromFp(ev.y);
          const healCount = isMobileDevice ? 5 : 10;
          for (let i = 0; i < healCount; i++) {
            const angle = (Math.PI * 2 * i) / healCount;
            this.particles.push({
              x: hx + Math.cos(angle) * 18,
              z: hz,
              y: hy - 20 + (i % 3) * 10,
              vx: Math.cos(angle) * 1.4,
              vy: 2.2 + (i % 3) * 0.9,
              art: i % 2 === 0 ? 17 : undefined,
              size: 4.5,
              color: i % 2 === 0 ? '#86efac' : '#fde047',
              life: 26,
              maxLife: 26,
            });
          }
          this.rings.push({
            x: hx, z: hz, y: 6, maxRadius: 72,
            color: '#86efac', life: 18, maxLife: 18, flat: true,
          });
          this.texts.push({
            x:hx,z:hz,y:hy+66,
            text:'+'+ev.amount,color:'#90ffae',life:42,maxLife:42,scale:1.15,
          });
          break;
        }
        case 'GUARD_SUCCESS': {
          const gx = fromFp(ev.x);
          const gz = fromFp(ev.z);
          const gy = fromFp(ev.y);
          const isMaodie = fighters?.[ev.slot]?.ninjaId === 'maodie';
          const guardCount = isMobileDevice ? 6 : 12;
          for (let i = 0; i < guardCount; i++) {
            const angle = (Math.PI * 2 * i) / guardCount;
            this.particles.push({
              x: gx,
              z: gz,
              y: gy,
              vx: Math.cos(angle) * 4.2,
              vy: Math.sin(angle) * 4.2,
              art: i % 2 === 0 ? 17 : undefined,
              size: 4.5,
              color: i % 2 === 0 ? '#fde047' : '#fffbeb',
              life: 16,
              maxLife: 16,
            });
          }
          this.rings.push({
            x: gx, z: gz, y: gy, maxRadius: 74,
            color: '#fde047', life: 14, maxLife: 14,
          });
          this.texts.push({
            x: gx,
            z: gz,
            y: gy + 56,
            text: isMaodie ? '护食反击!' : '格挡!',
            color: '#fde047',
            life: 32,
            maxLife: 32,
            scale: 1.15,
          });
          break;
        }
        case 'HIT': {
          const x = fromFp(ev.x);
          const z = fromFp(ev.z);
          const y = fromFp(ev.y);
          const count = isMobileDevice
            ? (ev.isUltimate ? 10 : 5)
            : (ev.isUltimate ? 22 : 10);
          const color = ev.blockedByArmor ? '#facc15' : ev.isUltimate ? '#38bdf8' : '#fb923c';
          for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
            const speed = 2.5 + Math.random() * (ev.isUltimate ? 7 : 4.5);
            this.particles.push({
              x,
              z,
              y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              art: i % 2 === 0 ? 17 : undefined,
              size: ev.isUltimate ? 6 : 4,
              color,
              life: 18,
              maxLife: 18,
            });
          }
          this.texts.push({
            x,
            z,
            y: y + 72 + (ev.comboCount % 2) * 16,
            text: ev.blockedByArmor ? `霸体 -${ev.damage}` : `-${ev.damage}`,
            color: ev.blockedByArmor ? '#fde047' : ev.isUltimate ? '#38bdf8' : '#ffffff',
            life: 32,
            maxLife: 32,
            scale: ev.isUltimate ? 1.35 : 1,
          });
          break;
        }

        case 'SUBSTITUTION': {
          this.spawnSmoke(fromFp(ev.fromX), fromFp(ev.fromZ), 24);
          this.spawnSmoke(fromFp(ev.toX), fromFp(ev.toZ), 24);
          this.texts.push({
            x: fromFp(ev.toX),
            z: fromFp(ev.toZ),
            y: 96,
            text: '替身术!',
            color: '#e2e8f0',
            life: 36,
            maxLife: 36,
            scale: 1.15,
          });
          break;
        }

        case 'YELLOW_PROTECTION_TRIGGERED': {
          const yx = fromFp(ev.x);
          const yz = fromFp(ev.z);
          const yy = fromFp(ev.y);
          this.rings.push({
            x: yx, z: yz, y: yy + 10, maxRadius: 76,
            color: '#facc15', life: 16, maxLife: 16,
          });
          this.texts.push({
            x: yx,
            z: yz,
            y: yy + 26,
            text: '黄保!',
            color: '#facc15',
            life: 36,
            maxLife: 36,
            scale: 1.12,
          });
          break;
        }

        case 'PROTECTION_TRIGGERED': {
          const rx = fromFp(ev.x);
          const rz = fromFp(ev.z);
          const ry = fromFp(ev.y);
          this.rings.push({
            x: rx, z: rz, y: ry + 12, maxRadius: 108,
            color: '#ef4444', life: 20, maxLife: 20,
          });
          this.texts.push({
            x: rx,
            z: rz,
            y: ry + 30,
            text: '红保保护!',
            color: '#f87171',
            life: 44,
            maxLife: 44,
            scale: 1.25,
          });
          break;
        }

        case 'WEAPON_DROP': {
          this.spawnSmoke(fromFp(ev.x), fromFp(ev.z), 8);
          this.texts.push({
            x: fromFp(ev.x),
            z: fromFp(ev.z),
            y: 44,
            text: '短刀落地',
            color: '#cbd5e1',
            life: 32,
            maxLife: 32,
            scale: 0.95,
          });
          break;
        }

        case 'WEAPON_PICKUP': {
          const x = fromFp(ev.x);
          const z = fromFp(ev.z);
          const pickupCount = isMobileDevice ? 7 : 14;
          for (let i = 0; i < pickupCount; i++) {
            const angle = (Math.PI * 2 * i) / pickupCount;
            this.particles.push({
              x,
              z,
              y: 32,
              vx: Math.cos(angle) * 3.8,
              vy: Math.sin(angle) * 3.8 + 1.2,
              art: ev.empowered && i % 2 === 0 ? 17 : undefined,
              size: 5,
              color: ev.empowered ? '#facc15' : '#94a3b8',
              life: 20,
              maxLife: 20,
            });
          }
          this.texts.push({
            x,
            z,
            y: 92,
            text: ev.empowered ? '拾刀 · 强化平A!' : '短刀归位',
            color: ev.empowered ? '#fde047' : '#cbd5e1',
            life: 42,
            maxLife: 42,
            scale: ev.empowered ? 1.2 : 0.95,
          });
          break;
        }

        case 'TAIL_GRAB_HIT': {
          this.texts.push({
            x: fromFp(ev.x),
            z: fromFp(ev.z),
            y: 96,
            text: '尾巴缠住!',
            color: '#f8fafc',
            life: 42,
            maxLife: 42,
            scale: 1.15,
          });
          break;
        }

        case 'BERSERK_START': {
          const x = fromFp(ev.x);
          const z = fromFp(ev.z);
          const isThunder = fighters?.[ev.slot]?.ninjaId === 'sikong_thunder';
          const burstCount = isMobileDevice ? 12 : 26;
          for (let i = 0; i < burstCount; i++) {
            const angle = (Math.PI * 2 * i) / burstCount;
            const speed = 3 + Math.random() * 6.5;
            this.particles.push({
              x,
              z,
              y: 36,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed + 1.5,
              art: i % 3 === 0 ? 17 : undefined,
              size: 6 + Math.random() * 4,
              color: isThunder
                ? (i % 2 === 0 ? '#38bdf8' : '#e0f2fe')
                : (i % 2 === 0 ? '#ef4444' : '#fca5a5'),
              life: 28,
              maxLife: 28,
            });
          }
          this.rings.push({
            x, z, y: 12, maxRadius: 126,
            color: isThunder ? '#38bdf8' : '#ef4444', life: 22, maxLife: 22, flat: true,
          });
          this.texts.push({
            x,
            z,
            y: 100,
            text: isThunder ? '雷霆之力!!' : '红眼狂暴!!',
            color: isThunder ? '#38bdf8' : '#f87171',
            life: 48,
            maxLife: 48,
            scale: 1.4,
          });
          break;
        }

        case 'CHEAT_TRIGGERED': {
          const x = fromFp(ev.x);
          const z = fromFp(ev.z);
          const label =
            ev.effect === 'INVULN_3S'
              ? '外挂: 无敌 2.2s!'
              : ev.effect === 'TELEPORT_BEHIND'
                ? '外挂: 瞬身背后!'
                : '外挂: 加速 5s!';
          const color =
            ev.effect === 'INVULN_3S'
              ? '#facc15'
              : ev.effect === 'TELEPORT_BEHIND'
                ? '#c084fc'
                : '#38bdf8';
          const cheatCount = isMobileDevice ? 9 : 18;
          for (let i = 0; i < cheatCount; i++) {
            const angle = (Math.PI * 2 * i) / cheatCount;
            this.particles.push({
              x,
              z,
              y: 34,
              vx: Math.cos(angle) * 4.5,
              vy: Math.sin(angle) * 4.5 + 1,
              art: i % 3 === 0 ? 17 : undefined,
              size: 5,
              color,
              life: 22,
              maxLife: 22,
            });
          }
          this.rings.push({
            x, z, y: 24, maxRadius: 86, color, life: 18, maxLife: 18, flat: true,
          });
          this.texts.push({
            x,
            z,
            y: 94,
            text: label,
            color,
            life: 46,
            maxLife: 46,
            scale: 1.25,
          });
          break;
        }

        case 'SCROLL_CAST': {
          const def = getScrollDef(ev.scrollId);
          const tx = fromFp(ev.targetX);
          const tz = fromFp(ev.targetZ);
          this.scrollBursts.push({
            scrollId: ev.scrollId,
            x: tx,
            z: tz,
            life: 26,
            maxLife: 26,
            color: def.color,
          });
          const scrollCount = isMobileDevice ? 9 : 18;
          for (let i = 0; i < scrollCount; i++) {
            const angle = (Math.PI * 2 * i) / scrollCount;
            const spd = 2.6 + (i % 4) * 1.1;
            this.particles.push({
              x: tx,
              z: tz,
              y: 34,
              vx: Math.cos(angle) * spd,
              vy: Math.sin(angle) * spd + 1.2,
              art: i % 3 === 0 ? 17 : undefined,
              size: 5.5,
              color: def.color,
              life: 22,
              maxLife: 22,
            });
          }
          this.texts.push({
            x: tx,
            z: tz,
            y: 112,
            text: `秘卷·${def.name}!`,
            color: def.color,
            life: 44,
            maxLife: 44,
            scale: 1.22,
          });
          break;
        }

        default:
          break;
      }
    }
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
    if (this.rings.length > 16) {
      this.rings.splice(0, this.rings.length - 16);
    }
  }

  private spawnSmoke(x: number, z: number, y: number): void {
    const count = isMobileDevice ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = 1.2 + Math.random() * 3.2;
      this.particles.push({
        x,
        z,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 0.8,
        art:3,size: 14 + Math.random() * 8,
        color: '#e2e8f0',
        life: 24,
        maxLife: 24,
      });
    }
  }

  public update(): void {
    let pw = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= 1;
      if (p.life > 0) this.particles[pw++] = p;
    }
    this.particles.length = pw;

    let tw = 0;
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      t.y += 1.1;
      t.life -= 1;
      if (t.life > 0) this.texts[tw++] = t;
    }
    this.texts.length = tw;

    let bw = 0;
    for (let i = 0; i < this.scrollBursts.length; i++) {
      const b = this.scrollBursts[i];
      b.life -= 1;
      if (b.life > 0) this.scrollBursts[bw++] = b;
    }
    this.scrollBursts.length = bw;

    let rw = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.life -= 1;
      if (r.life > 0) this.rings[rw++] = r;
    }
    this.rings.length = rw;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    groundBaseY: number,
    interp = 1
  ): void {
    const back = 1 - interp;
    for (const b of this.scrollBursts) {
      const life = Math.min(b.maxLife, b.life + back);
      const progress = Math.max(0, 1 - life / b.maxLife);
      const alpha = Math.max(0, life / b.maxLife);
      const sx = b.x - cameraX;
      const sy = groundBaseY + b.z;
      ctx.save();
      ctx.globalAlpha = alpha;
      if(scrollArt(ctx,b.scrollId,sx,sy,progress)){ctx.restore();continue;}
      if (b.scrollId === 'LIGHTNING_STRIKE') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 11 * alpha + 2;
        ctx.beginPath();
        ctx.moveTo(sx - 10, sy - 280);
        ctx.lineTo(sx + 12, sy - 190);
        ctx.lineTo(sx - 11, sy - 100);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4 * alpha + 1;
        ctx.stroke();
        const r = 24 + progress * 92;
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 3.5 * alpha;
        ctx.beginPath();
        ctx.ellipse(sx, sy, r, r * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.scrollId === 'FROST_SNOW') {
        ctx.globalCompositeOperation = 'lighter';
        const r = 34 + progress * 102;
        ctx.fillStyle = 'rgba(103, 232, 249, 0.32)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, r, r * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (b.scrollId === 'CYCLONE' || b.scrollId === 'CHAKRA_SURGE' || b.scrollId === 'SUPER_ARMOR') {
        ctx.globalCompositeOperation = 'lighter';
        const r = 28 + progress * 116;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 5.5 * alpha + 1.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 18, r, r * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (b.scrollId === 'CHAKRA_SURGE' || b.scrollId === 'SUPER_ARMOR') {
          const beamW = 36 * alpha;
          const beamGrad = ctx.createLinearGradient(sx - beamW, sy, sx + beamW, sy);
          beamGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
          beamGrad.addColorStop(0.5, b.scrollId === 'CHAKRA_SURGE' ? 'rgba(250, 204, 21, 0.42)' : 'rgba(245, 158, 11, 0.34)');
          beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = beamGrad;
          ctx.fillRect(sx - beamW, sy - 230, beamW * 2, 230);
        }
      }
      ctx.restore();
    }

    // 扩散冲击波光环（格挡 / 黄保 / 红保 / 觉醒 / 强化）
    if (this.rings.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const r of this.rings) {
        const life = Math.min(r.maxLife, r.life + back);
        const u = Math.max(0, 1 - life / r.maxLife);
        const alpha = (1 - u) * (1 - u * 0.45);
        const rad = 16 + r.maxRadius * Math.sqrt(u);
        const sx = r.x - cameraX;
        const sy = groundBaseY + r.z - r.y;
        ctx.globalAlpha = alpha * 0.88;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1.2, 4.2 * (1 - u));
        ctx.beginPath();
        if (r.flat) {
          ctx.ellipse(sx, sy, rad, rad * 0.32, 0, 0, Math.PI * 2);
        } else {
          ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.65;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, 1.8 * (1 - u));
        ctx.beginPath();
        if (r.flat) {
          ctx.ellipse(sx, sy, rad * 0.78, rad * 0.24, 0, 0, Math.PI * 2);
        } else {
          ctx.arc(sx, sy, rad * 0.78, 0, Math.PI * 2);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.particles.length > 0) {
      ctx.save();
      for (const p of this.particles) {
        const life = Math.min(p.maxLife, p.life + back);
        const alpha = Math.max(0, life / p.maxLife);
        const r = p.size * alpha;
        if (r <= 0.4) continue;
        const px = p.x - p.vx * back;
        const py = p.y - p.vy * back;
        const sx = px - cameraX;
        const sy = groundBaseY + p.z - py;
        ctx.globalAlpha = alpha;
        if (p.art !== undefined) {
          const size = p.art === 3 ? p.size * (3.4 + 2 * (1 - alpha)) : r * 3.4;
          if (fx(ctx, p.art, sx, sy, size, size, p.art === 3 ? 0.85 : 0.92, p.vx * 0.19)) continue;
        }
        // 高光速度拉丝星芒粒子（告别生硬单色圆点/像素点）
        const speed = Math.hypot(p.vx, p.vy);
        const ang = Math.atan2(-p.vy, p.vx);
        const len = Math.max(r * 2.1, speed * 2.6 * alpha);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-len * 0.8, 0);
        ctx.lineTo(0, -r * 0.72);
        ctx.lineTo(len * 0.55, 0);
        ctx.lineTo(0, r * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-len * 0.4, 0);
        ctx.lineTo(0, -r * 0.34);
        ctx.lineTo(len * 0.3, 0);
        ctx.lineTo(0, r * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    if (this.texts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.6;
      ctx.strokeStyle = 'rgba(6, 12, 26, 0.95)';
      for (const t of this.texts) {
        const life = Math.min(t.maxLife, t.life + back);
        const age = Math.max(0, t.maxLife - life);
        const pop = age < 5 ? 1 + 0.42 * (1 - age / 5) : 1;
        const alpha = Math.min(1, (life / t.maxLife) * 1.45);
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${Math.round(18 * t.scale * pop)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
        const sx = t.x - cameraX;
        const sy = groundBaseY + t.z - (t.y - 1.1 * back);
        if (isMobileDevice) {
          ctx.fillStyle = 'rgba(6, 12, 26, 0.92)';
          ctx.fillText(t.text, sx + 1.5, sy + 1.5);
        } else {
          ctx.strokeText(t.text, sx, sy);
        }
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, sx, sy);
      }
      ctx.restore();
    }
  }
}
