import { BIRD_COLOURS, BirdFlock } from '../src/logic/birds';
import { DEFAULT_CONFIG } from '../src/logic/config';
import { createRng } from '../src/logic/random';
import { Driver, street } from './helpers';

const { birdWaitMinMs, birdWaitMaxMs, birdFlockMax, birdFlightMs, birdSpeed } = DEFAULT_CONFIG;
const TREE = { x: 1000, y: 1000 };

/** Runs a flock and returns when each group of birds left, and how many were in it. */
function departures(flock: BirdFlock, ms: number): { at: number; count: number }[] {
  const seen = new Set<number>();
  const groups: { at: number; count: number }[] = [];
  for (let t = 10; t <= ms; t += 10) {
    flock.update(10);
    const fresh = flock.birds.filter((bird) => !seen.has(bird.id));
    fresh.forEach((bird) => seen.add(bird.id));
    if (fresh.length > 0) groups.push({ at: t, count: fresh.length });
  }
  return groups;
}

describe('BirdFlock', () => {
  const groups = departures(new BirdFlock([TREE], DEFAULT_CONFIG, createRng(8)), 300000);
  const waits = groups.map(({ at }, i) => at - (groups[i - 1]?.at ?? 0));

  it('sends birds out at random intervals within the limits', () => {
    expect(groups.length).toBeGreaterThan(30);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(birdWaitMinMs - 10);
    expect(Math.max(...waits)).toBeLessThanOrEqual(birdWaitMaxMs + 10);
    expect(new Set(waits).size).toBeGreaterThan(20);
  });

  it('sends between one bird and a small flock', () => {
    const sizes = new Set(groups.map(({ count }) => count));
    expect(Math.min(...sizes)).toBe(1);
    expect(Math.max(...sizes)).toBe(birdFlockMax);
  });

  it('gives each tree its own rhythm', () => {
    const flock = new BirdFlock([TREE, { x: 9000, y: 1000 }], DEFAULT_CONFIG, createRng(3));
    const first: Record<string, number> = {};
    for (let t = 10; t <= birdWaitMaxMs + 10; t += 10) {
      flock.update(10);
      for (const bird of flock.birds) first[bird.x < 5000 ? 'left' : 'right'] ??= t;
    }
    expect(Object.keys(first)).toHaveLength(2);
    expect(first.left).not.toBe(first.right);
  });

  it('starts every bird in its tree and flies it away', () => {
    const flock = new BirdFlock([TREE], DEFAULT_CONFIG, createRng(8));
    while (flock.birds.length === 0) flock.update(10);
    for (const bird of flock.birds) {
      expect(Math.hypot(bird.x - TREE.x, bird.y - TREE.y)).toBeLessThan(60);
      expect(bird.colour).toBeLessThan(BIRD_COLOURS);
    }
    const [bird] = flock.birds;
    const start = { x: bird.x, y: bird.y };
    for (let t = 0; t < 2000; t += 10) flock.update(10);
    expect(Math.hypot(bird.x - start.x, bird.y - start.y)).toBeGreaterThan(birdSpeed);
  });

  it('forgets birds once they are out of sight', () => {
    const flock = new BirdFlock([TREE], { ...DEFAULT_CONFIG, birdWaitMinMs: 100, birdWaitMaxMs: 100 }, createRng(2));
    departures(flock, 60000);
    expect(flock.birds.length).toBeLessThanOrEqual((birdFlightMs / 100 + 12) * birdFlockMax);
    expect(flock.birds.every((bird) => bird.ageMs < birdFlightMs)).toBe(true);
  });

  it('does nothing without trees', () => {
    expect(departures(new BirdFlock([], DEFAULT_CONFIG, createRng(1)), 20000)).toEqual([]);
  });
});

it('birds are already about before the player starts, and cause no events', () => {
  const d = new Driver({}, { ...street(), christmasTrees: [TREE] }).wait(birdWaitMaxMs + 100);
  expect(d.game.birds.birds.length).toBeGreaterThan(0);
  expect(d.events).toEqual([]);
});
