import type { GameConfig } from './config';
import type { PoliceCar } from './police';
import type { Point } from './types';

export type SnowmanPose = 'resting' | 'windingUp';

export interface Snowman extends Point {
  pose: SnowmanPose;
  /** Time left in the wind-up, or before the next throw. */
  waitMs: number;
  /** -1 throws to the left, 1 to the right. */
  facing: -1 | 1;
}

export interface Snowball {
  id: number;
  from: Point;
  to: Point;
  /** 0 when it leaves the hand, 1 when it lands. */
  progress: number;
}

export type SnowmanEvent =
  | { type: 'snowballThrown'; snowman: number }
  /** carId is the police car it splashed on, or null for a miss. */
  | { type: 'snowballLanded'; ballId: number; at: Point; carId: number | null };

type SnowmanConfig = Pick<GameConfig, 'snowmanRange' | 'snowmanWindUpMs' | 'snowmanRestMs' | 'snowballFlightMs' | 'snowballHitRadius'>;

/**
 * The snowmen that pelt passing police cars. Purely for fun: this only reads
 * the cars, so a hit never changes what the police do.
 */
export class SnowmanCrew {
  readonly snowmen: Snowman[];
  snowballs: Snowball[] = [];
  private nextBall = 0;
  private lastSeen = new Map<number, Point>();

  constructor(
    spots: readonly Point[],
    private readonly config: SnowmanConfig,
  ) {
    this.snowmen = spots.map(({ x, y }) => ({ x, y, pose: 'resting', waitMs: 0, facing: 1 }));
  }

  update(dtMs: number, cars: readonly Readonly<PoliceCar>[]): SnowmanEvent[] {
    const events: SnowmanEvent[] = [];
    this.moveSnowballs(dtMs, cars, events);
    this.snowmen.forEach((snowman, index) => {
      snowman.waitMs = Math.max(0, snowman.waitMs - dtMs);
      const target = this.closestCar(snowman, cars);
      if (target) snowman.facing = target.x < snowman.x ? -1 : 1;
      if (snowman.waitMs > 0) return;
      if (snowman.pose === 'windingUp') {
        snowman.pose = 'resting';
        if (!target) return; // it drove off; keep the snowball for the next one
        snowman.waitMs = this.config.snowmanRestMs;
        this.throwAt(snowman, target, dtMs);
        events.push({ type: 'snowballThrown', snowman: index });
      } else if (target) {
        snowman.pose = 'windingUp';
        snowman.waitMs = this.config.snowmanWindUpMs;
      }
    });
    for (const car of cars) this.lastSeen.set(car.id, { x: car.x, y: car.y });
    return events;
  }

  private closestCar(snowman: Snowman, cars: readonly Readonly<PoliceCar>[]): Readonly<PoliceCar> | null {
    let best: Readonly<PoliceCar> | null = null;
    let bestDistance = this.config.snowmanRange;
    for (const car of cars) {
      const distance = Math.hypot(car.x - snowman.x, car.y - snowman.y);
      if (distance <= bestDistance) {
        best = car;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Aims where the car will be if it keeps going straight, so a car that turns gets away. */
  private throwAt(snowman: Snowman, car: Readonly<PoliceCar>, dtMs: number): void {
    const before = this.lastSeen.get(car.id) ?? car;
    const steps = dtMs > 0 ? this.config.snowballFlightMs / dtMs : 0;
    this.snowballs.push({
      id: this.nextBall++,
      from: { x: snowman.x, y: snowman.y },
      to: { x: car.x + (car.x - before.x) * steps, y: car.y + (car.y - before.y) * steps },
      progress: 0,
    });
  }

  private moveSnowballs(dtMs: number, cars: readonly Readonly<PoliceCar>[], events: SnowmanEvent[]): void {
    for (const ball of this.snowballs) {
      ball.progress += dtMs / this.config.snowballFlightMs;
      if (ball.progress < 1) continue;
      const hit = cars.find((car) => Math.hypot(car.x - ball.to.x, car.y - ball.to.y) <= this.config.snowballHitRadius);
      events.push({ type: 'snowballLanded', ballId: ball.id, at: ball.to, carId: hit?.id ?? null });
    }
    this.snowballs = this.snowballs.filter((ball) => ball.progress < 1);
  }
}
