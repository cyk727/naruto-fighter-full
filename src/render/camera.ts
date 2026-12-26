import { ARENA_WIDTH_PX, fromFp } from '../core/constants';
import type { GameEvent, WorldState } from '../core/types';

export class Camera25D {
  public x = 220;
  public shakeX = 0;
  public shakeY = 0;
  private shakeFrames = 0;
  private shakeIntensity = 0;
  public ultimateFlashFrames = 0;
  public ultimateBannerText = '';
  public ultimateCasterSlot: 0 | 1 = 0;

  public update(world: WorldState, viewportWidth: number, events: GameEvent[]): void {
    if(world.frame<=1)this.ultimateFlashFrames=0;
    for (const ev of events) {
      if (ev.type === 'HIT') {
        this.triggerShake(ev.isUltimate ? 16 : 6, ev.isUltimate ? 11 : 4.5);
      } else if (ev.type === 'ULTIMATE_CAST') {
        this.ultimateFlashFrames = 45;
        this.ultimateBannerText = ev.moveName;
        this.ultimateCasterSlot = ev.slot;
        this.triggerShake(6, 4);
      } else if (ev.type === 'KO') {
        this.triggerShake(22, 12);
      }
    }

    const [f0, f1] = world.fighters;
    const midX = (fromFp(f0.x) + fromFp(f1.x)) / 2;
    const targetX = Math.max(
      0,
      Math.min(ARENA_WIDTH_PX - viewportWidth, midX - viewportWidth / 2)
    );
    this.x += (targetX - this.x) * 0.14;

    if (this.shakeFrames > 0) {
      this.shakeFrames -= 1;
      const decay = this.shakeFrames / 16;
      this.shakeX = (Math.random() * 2 - 1) * this.shakeIntensity * Math.min(1, decay + 0.25);
      this.shakeY = (Math.random() * 2 - 1) * this.shakeIntensity * Math.min(1, decay + 0.25);
    } else {
      this.shakeIntensity = 0;
      this.shakeX = 0;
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
