import { ARENA_WIDTH_PX, fromFp } from '../core/constants';
import type { GameEvent, WorldState } from '../core/types';

export class Camera25D {
  public x = 220;
  public prevX = 220;
  public shakeX = 0;
  public shakeY = 0;
  private prevShakeX = 0;
  private prevShakeY = 0;
  private shakeFrames = 0;
  private shakeIntensity = 0;
  private kickX = 0;
  public ultimateFlashFrames = 0;
  public ultimateBannerText = '';
  public ultimateCasterSlot: 0 | 1 = 0;

  public getRenderX(alpha: number): number {
    return this.prevX + (this.x - this.prevX) * alpha;
  }

  public getRenderShakeX(alpha: number): number {
    return this.prevShakeX + (this.shakeX - this.prevShakeX) * alpha;
  }

  public getRenderShakeY(alpha: number): number {
    return this.prevShakeY + (this.shakeY - this.prevShakeY) * alpha;
  }

  public update(world: WorldState, viewportWidth: number, events: GameEvent[]): void {
    this.prevX = this.x;
    this.prevShakeX = this.shakeX;
    this.prevShakeY = this.shakeY;
    if(world.frame<=1){this.ultimateFlashFrames=0;this.kickX=0;this.prevX=this.x;this.prevShakeX=0;this.prevShakeY=0;}
    for (const ev of events) {
      if (ev.type === 'HIT') {
        // Let the camera settle between successive blows. Save the full kick for the last one.
        const lightWave = ev.isUltimate && !ev.heavyContact;
        const heavy = Boolean(ev.heavyContact);
        const dir = ev.skillImpactFacing ?? ev.chargeFacing ?? world.fighters[ev.attackerSlot]?.facing ?? 1;
        this.triggerShake(
          lightWave ? 7 : ev.isUltimate ? 18 : ev.heavyContact ? 11 : ev.isAir ? 8 : 6,
          lightWave ? 5 : ev.isUltimate ? 13 : ev.heavyContact ? 9.5 : ev.isAir ? 6.5 : 4.8
        );
        this.kickX = Math.max(-14, Math.min(14, this.kickX + dir * (heavy && ev.skillImpactFacing ? 11 : heavy ? 8.5 : 4.2)));
      } else if (ev.type === 'GUARD_SUCCESS') {
        this.triggerShake(7, 5.5);
      } else if (ev.type === 'SCROLL_CAST') {
        this.triggerShake(8, 5.5);
      } else if (ev.type === 'ULTIMATE_CAST') {
        this.ultimateFlashFrames = 260;
        this.ultimateBannerText = ev.moveName;
        this.ultimateCasterSlot = ev.slot;
        this.triggerShake(8, 5.5);
      } else if (ev.type === 'KO') {
        this.triggerShake(26, 15);
      }
    }

    const [f0, f1] = world.fighters;
    const midX = (fromFp(f0.x) + fromFp(f1.x)) / 2;
    const targetX = Math.max(
      0,
      Math.min(ARENA_WIDTH_PX - viewportWidth, midX - viewportWidth / 2)
    );
    this.x += (targetX - this.x) * 0.14;

    this.kickX *= 0.72;
    if (Math.abs(this.kickX) < 0.2) this.kickX = 0;

    if (this.shakeFrames > 0) {
      this.shakeFrames -= 1;
      const decay = this.shakeFrames / 16;
      const amplitude = this.shakeIntensity * Math.min(1, decay + .16);
      this.shakeX = this.kickX + Math.sin(this.shakeFrames * 1.2) * amplitude * .64;
      this.shakeY = Math.sin(this.shakeFrames * 1.55) * amplitude * .43;
    } else {
      this.shakeIntensity = 0;
      this.shakeX = this.kickX;
      this.shakeY = 0;
    }

    if (this.ultimateFlashFrames > 0) {
      this.ultimateFlashFrames -= 1;
    }
  }

  private triggerShake(frames: number, intensity: number): void {
    this.shakeFrames = Math.max(this.shakeFrames, frames);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }
}
