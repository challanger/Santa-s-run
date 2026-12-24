import type { GameConfig } from './config';
import type { Rng } from './random';
import type { Point } from './types';

export const BIRD_COLOURS = 3;

export interface Bird extends Point {
  id: number;
  /** Which of the BIRD_COLOURS it has. */
  colour: number;
  /** Direction of flight in radians. It drifts, so the birds fly in curves. */
  heading: number;
  /** Radians a second. */
  turn: number;
  /** Negative while the bird is still waiting its turn in the tree. */
  ageMs: number;
}

type BirdConfig = Pick<GameConfig, 'birdWaitMinMs' | 'birdWaitMaxMs' | 'birdFlockMax' | 'birdSpeed' | 'birdFlightMs'>;

/** Birds that now and then fly out of the Christmas trees. Decoration only: nothing reacts to them. */
export class BirdFlock {
  /** Includes birds that are about to leave; see ageMs. */
  birds: Bird[] = [];
  private readonly trees: { at: Point; waitMs: number }[];
  private nextId = 0;

  constructor(
    trees: readonly Point[],
    private readonly config: BirdConfig,
    private readonly rng: Rng,
  ) {
    this.trees = trees.map((at) => ({ at, waitMs: this.nextWait() }));
  }

  update(dtMs: number): void {
    for (const bird of this.birds) this.fly(bird, dtMs);
    this.birds = this.birds.filter((bird) => bird.ageMs < this.config.birdFlightMs);
    for (const tree of this.trees) {
      tree.waitMs -= dtMs;
      if (tree.waitMs > 0) continue;
      tree.waitMs = this.nextWait();
      this.leave(tree.at);
    }
  }

  private nextWait(): number {
    const { birdWaitMinMs, birdWaitMaxMs } = this.config;
    return birdWaitMinMs + this.rng() * (birdWaitMaxMs - birdWaitMinMs);
  }

  /** One to birdFlockMax birds, one after the other, in roughly the same direction. */
  private leave(tree: Point): void {
    const count = 1 + Math.floor(this.rng() * this.config.birdFlockMax);
    const direction = this.rng() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      this.birds.push({
        id: this.nextId++,
        x: tree.x + (this.rng() - 0.5) * 70,
        y: tree.y + (this.rng() - 0.5) * 60,
        colour: Math.floor(this.rng() * BIRD_COLOURS),
        heading: direction + (this.rng() - 0.5) * 0.9,
        turn: (this.rng() - 0.5) * 0.7,
        ageMs: -i * (90 + this.rng() * 160),
      });
    }
  }

  private fly(bird: Bird, dtMs: number): void {
    bird.ageMs += dtMs;
    if (bird.ageMs <= 0) return;
    const dt = dtMs / 1000;
    bird.heading += bird.turn * dt;
    bird.x += Math.cos(bird.heading) * this.config.birdSpeed * dt;
    bird.y += Math.sin(bird.heading) * this.config.birdSpeed * dt;
  }
}
