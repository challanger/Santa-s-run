import type { GameConfig } from './config';
import type { Point } from './types';

/**
 * flying: steering freely. landed: sitting on a roof. delivering: down the chimney.
 * caught: landed on a lit building, so he can no longer take off.
 */
export type SantaMode = 'flying' | 'landed' | 'delivering' | 'caught';

export interface Santa extends Point {
  vx: number;
  vy: number;
  /** Direction the sleigh points, in radians. 0 is right. */
  heading: number;
  mode: SantaMode;
  /** The building he is on, unless flying. */
  buildingId: number | null;
  /** Time spent in the current mode. */
  modeMs: number;
}

export function createSanta(start: Point): Santa {
  return { ...start, vx: 0, vy: 0, heading: 0, mode: 'flying', buildingId: null, modeMs: 0 };
}

/** Moves a flying Santa one step. The steering vector may be any length; more than 1 counts as 1. */
export function flySanta(santa: Santa, steer: Point, dtMs: number, config: GameConfig, bounds: { width: number; height: number }): void {
  const dt = dtMs / 1000;
  const strength = Math.hypot(steer.x, steer.y);
  if (strength > 0.05) {
    const scale = 1 / Math.max(1, strength);
    const targetX = steer.x * scale * config.santaMaxSpeed;
    const targetY = steer.y * scale * config.santaMaxSpeed;
    const dx = targetX - santa.vx;
    const dy = targetY - santa.vy;
    const change = Math.hypot(dx, dy);
    const limit = config.santaAcceleration * dt;
    const step = change > limit ? limit / change : 1;
    santa.vx += dx * step;
    santa.vy += dy * step;
  } else {
    const keep = Math.pow(config.santaGlide, dt);
    santa.vx *= keep;
    santa.vy *= keep;
  }
  if (Math.hypot(santa.vx, santa.vy) > 12) santa.heading = Math.atan2(santa.vy, santa.vx);

  santa.x += santa.vx * dt;
  santa.y += santa.vy * dt;
  const x = Math.min(bounds.width, Math.max(0, santa.x));
  const y = Math.min(bounds.height, Math.max(0, santa.y));
  if (x !== santa.x) santa.vx = 0;
  if (y !== santa.y) santa.vy = 0;
  santa.x = x;
  santa.y = y;
}
