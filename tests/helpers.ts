import { Game, type GameEvent, type GameInput } from '../src/logic/game';
import type { GameConfig } from '../src/logic/config';
import type { WorldMap } from '../src/logic/mapLoader';
import { createRng } from '../src/logic/random';
import { RoadNetwork } from '../src/logic/roadNetwork';
import type { Building, BuildingKind, BuildingSpec, Point } from '../src/logic/types';

export const TILE = 64;

export function roadsFrom(rows: string[]): RoadNetwork {
  return new RoadNetwork(rows[0].length, rows.length, TILE, rows.flatMap((row) => [...row].map((c) => c === '#')));
}

export function spec(id: number, x: number, y = 0, kind: BuildingKind = 'house', town = 'Testville'): BuildingSpec {
  return { id, kind, town, x, y, width: 128, height: 128, tileset: 'houses', frame: 0 };
}

/**
 * One street of five buildings, 64px apart, with a road running below them:
 * houses 1 to 4 and shop 5. One police car waits at the right end.
 */
export function street(): WorldMap {
  const grid = Array.from({ length: 12 }, (_, row) => (row === 3 ? '#'.repeat(40) : '.'.repeat(40)));
  return {
    width: 40 * TILE,
    height: 12 * TILE,
    tileSize: TILE,
    roads: roadsFrom(grid),
    buildings: [0, 1, 2, 3, 4].map((i) => spec(i + 1, i * 192, 64, i === 4 ? 'business' : 'house')),
    towns: [{ name: 'Testville', x: 0, y: 0, width: 40 * TILE, height: 12 * TILE }],
    landmarks: [],
    santaStart: { x: 1800, y: 600 },
    policeStarts: [{ x: 39 * TILE, y: 3.5 * TILE }],
    snowmen: [],
    christmasTrees: [],
  };
}

const IDLE: GameInput = { steer: { x: 0, y: 0 }, action: false };

/** Drives a Game in 20 ms steps and keeps every event. */
export class Driver {
  readonly events: GameEvent[] = [];
  readonly game: Game;

  constructor(config: Partial<GameConfig> = {}, map: WorldMap = street(), seed = 1) {
    this.game = new Game(map, createRng(seed), config);
  }

  step(input: Partial<GameInput> = {}, dtMs = 20): this {
    this.game.update(dtMs, { ...IDLE, ...input });
    this.events.push(...this.game.drainEvents());
    return this;
  }

  wait(ms: number, input: Partial<GameInput> = {}): this {
    for (let t = 0; t < ms; t += 20) this.step(input);
    return this;
  }

  press(): this {
    return this.step({ action: true });
  }

  /** Places Santa over a building and presses land. */
  landOn(id: number): this {
    const b = this.game.building(id);
    this.moveTo({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    return this.press();
  }

  moveTo(point: Point): this {
    Object.assign(this.game.santa, point, { vx: 0, vy: 0 });
    return this;
  }

  /** Fixes which houses are decorated, so a test does not depend on the dice. */
  decorate(...ids: number[]): this {
    for (const b of this.game.buildings) b.decorated = ids.includes(b.id);
    return this;
  }

  lit(): number[] {
    return this.game.buildings.filter((b: Building) => b.lightsOn).map((b) => b.id);
  }

  has(type: GameEvent['type']): boolean {
    return this.events.some((event) => event.type === type);
  }
}
