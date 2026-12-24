import type { GameConfig } from './config';
import { shuffled, type Rng } from './random';
import type { Building, BuildingSpec, Point, Rect } from './types';

/** How many of a town's houses get decorations. Always within min..max when a whole number fits. */
export function decoratedCount(houses: number, config: Pick<GameConfig, 'decoratedMin' | 'decoratedMax'>, rng: Rng): number {
  const least = Math.ceil(houses * config.decoratedMin - 1e-9);
  const most = Math.floor(houses * config.decoratedMax + 1e-9);
  if (least > most) return Math.round((houses * (config.decoratedMin + config.decoratedMax)) / 2);
  return least + Math.floor(rng() * (most - least + 1));
}

/** Sets up every building for a new game: decorations handed out per town, lights off, nothing delivered. */
export function createBuildings(specs: readonly BuildingSpec[], config: GameConfig, rng: Rng): Building[] {
  const decorated = new Set<number>();
  for (const town of new Set(specs.map((spec) => spec.town))) {
    const houses = specs.filter((spec) => spec.town === town && spec.kind === 'house');
    const count = decoratedCount(houses.length, config, rng);
    for (const house of shuffled(houses, rng).slice(0, count)) decorated.add(house.id);
  }
  return specs.map((spec) => ({
    ...spec,
    decorated: decorated.has(spec.id),
    delivered: false,
    lightsOn: false,
    lightsOffIn: null,
    neighbours: findNeighbours(spec, specs, config.neighbourGap),
  }));
}

/** The nearest building on the left and on the right in the same row, if close enough. */
export function findNeighbours(of: BuildingSpec, all: readonly BuildingSpec[], maxGap: number): number[] {
  const inRow = all.filter((other) => other.id !== of.id && other.y < of.y + of.height && of.y < other.y + other.height);
  const closest = (gap: (other: Rect) => number): number[] => {
    const near = inRow.filter((other) => gap(other) >= 0 && gap(other) <= maxGap).sort((a, b) => gap(a) - gap(b));
    return near.slice(0, 1).map((other) => other.id);
  };
  return [...closest((other) => of.x - (other.x + other.width)), ...closest((other) => other.x - (of.x + of.width))];
}

export function centreOf(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** The building under a point, allowing for the margin. The closest centre wins when two overlap. */
export function buildingAt<T extends Rect>(buildings: readonly T[], point: Point, margin: number): T | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const b of buildings) {
    if (point.x < b.x - margin || point.x > b.x + b.width + margin) continue;
    if (point.y < b.y - margin || point.y > b.y + b.height + margin) continue;
    const centre = centreOf(b);
    const distance = Math.hypot(centre.x - point.x, centre.y - point.y);
    if (distance < bestDistance) {
      best = b;
      bestDistance = distance;
    }
  }
  return best;
}
