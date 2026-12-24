import { RoadNetwork } from '../src/logic/roadNetwork';
import { roadsFrom, TILE } from './helpers';

const roads = roadsFrom([
  '#####.',
  '#...#.',
  '#####.',
  '......',
  '.....#',
]);

describe('RoadNetwork', () => {
  it('rejects a grid of the wrong size', () => {
    expect(() => new RoadNetwork(2, 2, TILE, [true])).toThrow('expected 4');
  });

  it('treats everything outside the map as no road', () => {
    expect(roads.isRoad({ col: -1, row: 0 })).toBe(false);
    expect(roads.isRoad({ col: 0, row: 9 })).toBe(false);
    expect(roads.isRoad({ col: 0, row: 0 })).toBe(true);
  });

  it('converts between cells and world points', () => {
    expect(roads.centreOf({ col: 2, row: 1 })).toEqual({ x: 160, y: 96 });
    expect(roads.cellAt({ x: 160, y: 96 })).toEqual({ col: 2, row: 1 });
  });

  it('finds the nearest road to a point', () => {
    expect(roads.nearestRoad({ x: 2.5 * TILE, y: 3.2 * TILE })).toEqual({ col: 2, row: 2 });
    expect(roadsFrom(['..']).nearestRoad({ x: 0, y: 0 })).toBeNull();
  });

  it('finds the shortest route and only uses road tiles', () => {
    const path = roads.findPath({ col: 0, row: 1 }, { col: 3, row: 0 })!;
    expect(path).toHaveLength(5);
    expect(path[0]).toEqual({ col: 0, row: 1 });
    expect(path[4]).toEqual({ col: 3, row: 0 });
    expect(path.every((cell) => roads.isRoad(cell))).toBe(true);
  });

  it('returns a single tile when already there, and null when cut off', () => {
    expect(roads.findPath({ col: 0, row: 0 }, { col: 0, row: 0 })).toEqual([{ col: 0, row: 0 }]);
    expect(roads.findPath({ col: 0, row: 0 }, { col: 5, row: 4 })).toBeNull();
    expect(roads.findPath({ col: 1, row: 1 }, { col: 0, row: 0 })).toBeNull();
  });

  it('lists the road tiles next to a tile', () => {
    expect(roads.neighboursOf({ col: 0, row: 0 })).toEqual([{ col: 1, row: 0 }, { col: 0, row: 1 }]);
  });

  it('lists the roads within a radius', () => {
    expect(roads.roadsWithin({ col: 0, row: 0 }, 1)).toEqual([{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 0, row: 1 }]);
  });
});
