import { buildingAt, createBuildings, decoratedCount, findNeighbours } from '../src/logic/buildings';
import { DEFAULT_CONFIG } from '../src/logic/config';
import { createRng, shuffled } from '../src/logic/random';
import { spec } from './helpers';

describe('decoratedCount', () => {
  it('stays between 60% and 80% for every town size where that is possible', () => {
    const rng = createRng(3);
    for (let houses = 3; houses <= 40; houses++) {
      for (let i = 0; i < 20; i++) {
        const share = decoratedCount(houses, DEFAULT_CONFIG, rng) / houses;
        expect(share).toBeGreaterThanOrEqual(0.6 - 1e-9);
        expect(share).toBeLessThanOrEqual(0.8 + 1e-9);
      }
    }
  });

  it('reaches both ends of the range', () => {
    expect(decoratedCount(10, DEFAULT_CONFIG, () => 0)).toBe(6);
    expect(decoratedCount(10, DEFAULT_CONFIG, () => 0.999)).toBe(8);
  });

  it('falls back to the closest whole number for tiny towns', () => {
    expect(decoratedCount(0, DEFAULT_CONFIG, () => 0)).toBe(0);
    expect(decoratedCount(1, DEFAULT_CONFIG, () => 0)).toBe(1);
    expect(decoratedCount(2, DEFAULT_CONFIG, () => 0)).toBe(1);
  });
});

describe('createBuildings', () => {
  const specs = [
    ...Array.from({ length: 10 }, (_, i) => spec(i + 1, i * 192)),
    ...Array.from({ length: 5 }, (_, i) => spec(i + 11, i * 192, 500, 'house', 'Other')),
    spec(20, 2000, 0, 'school'),
    spec(21, 2200, 0, 'church'),
    spec(22, 2400, 0, 'business'),
  ];

  it('decorates each town separately and never decorates other buildings', () => {
    const made = createBuildings(specs, DEFAULT_CONFIG, createRng(5));
    const decorated = (town: string) => made.filter((b) => b.town === town && b.decorated);
    expect(decorated('Testville').length).toBeGreaterThanOrEqual(6);
    expect(decorated('Testville').length).toBeLessThanOrEqual(8);
    expect(decorated('Other').length).toBeGreaterThanOrEqual(3);
    expect(decorated('Other').length).toBeLessThanOrEqual(4);
    expect(made.filter((b) => b.kind !== 'house' && b.decorated)).toEqual([]);
  });

  it('starts dark and undelivered', () => {
    for (const b of createBuildings(specs, DEFAULT_CONFIG, createRng(5))) {
      expect(b).toMatchObject({ delivered: false, lightsOn: false, lightsOffIn: null });
    }
  });

  it('picks different houses for different games', () => {
    const pick = (seed: number) => createBuildings(specs, DEFAULT_CONFIG, createRng(seed)).filter((b) => b.decorated).map((b) => b.id).join();
    expect(new Set([1, 2, 3, 4, 5].map(pick)).size).toBeGreaterThan(1);
    expect(pick(1)).toBe(pick(1));
  });
});

describe('findNeighbours', () => {
  const row = [spec(1, 0), spec(2, 192), spec(3, 384), spec(4, 900), spec(5, 192, 400)];

  it('finds one building on each side in the same row', () => {
    expect(findNeighbours(row[1], row, 96)).toEqual([1, 3]);
  });

  it('skips buildings that are too far away or in another row', () => {
    expect(findNeighbours(row[0], row, 96)).toEqual([2]);
    expect(findNeighbours(row[3], row, 96)).toEqual([]);
    expect(findNeighbours(row[4], row, 96)).toEqual([]);
  });
});

describe('buildingAt', () => {
  const row = [spec(1, 0), spec(2, 160)];

  it('finds the building under a point, with a margin', () => {
    expect(buildingAt(row, { x: 64, y: 64 }, 0)?.id).toBe(1);
    expect(buildingAt(row, { x: 64, y: 140 }, 0)).toBeNull();
    expect(buildingAt(row, { x: 64, y: 140 }, 24)?.id).toBe(1);
  });

  it('prefers the closer building where margins overlap', () => {
    expect(buildingAt(row, { x: 150, y: 64 }, 24)?.id).toBe(2);
  });
});

describe('random', () => {
  it('repeats for a seed and stays within 0 and 1', () => {
    const a = createRng(9);
    const b = createRng(9);
    for (let i = 0; i < 100; i++) {
      const n = a();
      expect(n).toBe(b());
      expect(n >= 0 && n < 1).toBe(true);
    }
  });

  it('shuffles without losing items or touching the original', () => {
    const items = [1, 2, 3, 4, 5];
    expect(shuffled(items, createRng(2)).sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });
});
