import { fromFp } from '../core/constants';
import type { GameEvent } from '../core/types';

interface Particle {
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

/**
 * 纯表现层视觉特效系统（只消费 core 发射的 GameEvent，绝不反向影响逻辑）
 */
export class VfxSystem {
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];

  public ingestEvents(events: GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'HIT': {
          const x = fromFp(ev.x);
          const z = fromFp(ev.z);
          const y = fromFp(ev.y);
          const count = ev.isUltimate ? 22 : 10;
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
              size: ev.isUltimate ? 6 : 4,
              color,
              life: 18,
              maxLife: 18,
            });
          }
          this.texts.push({
            x,
            z,
            y: y + 26,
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

        case 'PROTECTION_TRIGGERED': {
          this.texts.push({
            x: fromFp(ev.x),
            z: fromFp(ev.z),
            y: fromFp(ev.y) + 30,
            text: '红保保护!',
            color: '#f87171',
            life: 44,
            maxLife: 44,
            scale: 1.25,
          });
          break;
        }

        default:
          break;
      }
    }
  }

  private spawnSmoke(x: number, z: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const speed = 1.2 + Math.random() * 3.2;
      this.particles.push({
        x,
        z,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 0.8,
        size: 10 + Math.random() * 10,
        color: '#e2e8f0',
        life: 24,
        maxLife: 24,
      });
    }
  }

  public update(): void {
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= 1;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const t of this.texts) {
      t.y += 1.1;
      t.life -= 1;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  public render(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    groundBaseY: number
  ): void {
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cameraX, groundBaseY + p.z - p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const t of this.texts) {
      const alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(18 * t.scale)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      const sx = t.x - cameraX;
      const sy = groundBaseY + t.z - t.y;
      ctx.strokeText(t.text, sx, sy);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, sx, sy);
      ctx.restore();
    }
  }
}
