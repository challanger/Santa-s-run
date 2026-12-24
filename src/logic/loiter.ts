import type { GameConfig } from './config';
import type { Point } from './types';

export type LoiterPhase = 'clear' | 'searching' | 'found';

/** Watches how long Santa stays in one place, and how far the police have got in finding him. */
export class LoiterWatch {
  phase: LoiterPhase = 'clear';
  elapsedMs = 0;
  private anchor: Point;

  constructor(
    start: Point,
    private readonly config: Pick<GameConfig, 'loiterRadius' | 'searchAfterMs' | 'foundAfterMs'>,
  ) {
    this.anchor = { x: start.x, y: start.y };
  }

  /** Returns true when the phase changed. */
  update(position: Point, dtMs: number): boolean {
    const before = this.phase;
    if (Math.hypot(position.x - this.anchor.x, position.y - this.anchor.y) > this.config.loiterRadius) {
      this.reset(position);
    } else {
      this.elapsedMs += dtMs;
      if (this.elapsedMs >= this.config.searchAfterMs + this.config.foundAfterMs) this.phase = 'found';
      else if (this.elapsedMs >= this.config.searchAfterMs) this.phase = 'searching';
    }
    return this.phase !== before;
  }

  reset(position: Point): void {
    this.anchor = { x: position.x, y: position.y };
    this.elapsedMs = 0;
    this.phase = 'clear';
  }
}
