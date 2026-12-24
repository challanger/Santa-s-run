import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { centreOf } from '../src/logic/buildings';
import { DEFAULT_CONFIG } from '../src/logic/config';
import { Game } from '../src/logic/game';
import { parseMap, type TiledMap, type TiledObject } from '../src/logic/mapLoader';
import { createRng } from '../src/logic/random';
import type { BuildingKind } from '../src/logic/types';

function smallMap(): TiledMap {
  const object = (id: number, more: Partial<TiledObject>): TiledObject => ({ id, name: '', type: '', x: 0, y: 0, width: 0, height: 0, ...more });
  return {
    width: 4,
    height: 3,
    tilewidth: 64,
    tileheight: 64,
    tilesets: [
      { firstgid: 1, name: 'tiles' },
      { firstgid: 10, name: 'houses', tiles: [{ id: 1, type: 'house' }] },
    ],
    layers: [
      { name: 'roads', type: 'tilelayer', data: [0, 0, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5] },
      { name: 'buildings', type: 'objectgroup', objects: [object(7, { gid: 11, x: 64, y: 128, width: 128, height: 128 })] },
      { name: 'landmarks', type: 'objectgroup', objects: [object(8, { name: 'Tree', gid: 1, y: 64, width: 64, height: 64 })] },
      { name: 'towns', type: 'objectgroup', objects: [object(9, { name: 'Smallville', width: 256, height: 192 })] },
      { name: 'markers', type: 'objectgroup', objects: [object(10, { type: 'santa', x: 5, y: 6 }), object(11, { class: 'police', x: 32, y: 160 })] },
    ],
  };
}
const layerOf = (map: TiledMap, name: string) => map.layers.find((l) => l.name === name)!;

describe('parseMap', () => {
  it('reads buildings, taking their class from the tile', () => {
    const world = parseMap(smallMap());
    expect(world.buildings).toEqual([{ id: 7, kind: 'house', town: 'Smallville', x: 64, y: 0, width: 128, height: 128, tileset: 'houses', frame: 1 }]);
    expect(world.santaStart).toEqual({ x: 5, y: 6 });
    expect(world.policeStarts).toEqual([{ x: 32, y: 160 }]);
    expect(world.landmarks).toHaveLength(1);
    expect(world.snowmen).toEqual([]);
    expect(world.roads.isRoad({ col: 0, row: 2 })).toBe(true);
    expect(world.roads.isRoad({ col: 0, row: 0 })).toBe(false);
  });

  it('finds snowmen by their tile class in the props layer', () => {
    const map = smallMap();
    map.tilesets.push({ firstgid: 20, name: 'props', tiles: [{ id: 2, type: 'snowman' }] });
    map.layers.push({ name: 'props', type: 'tilelayer', data: [0, 0, 0, 0, 0, 22, 21, 0, 0, 0, 0, 0] });
    expect(parseMap(map).snowmen).toEqual([{ x: 96, y: 96 }]);
  });

  it('lets an object override the class, and ignores flip flags', () => {
    const map = smallMap();
    Object.assign(layerOf(map, 'buildings').objects![0], { type: 'church', gid: 0x80000000 + 11 });
    expect(parseMap(map).buildings[0]).toMatchObject({ kind: 'church', frame: 1 });
  });

  it.each<[string, (map: TiledMap) => void, string]>([
    ['infinite', (m) => (m.infinite = true), 'Infinite'],
    ['oblong tiles', (m) => (m.tileheight = 32), 'square'],
    ['external tileset', (m) => (m.tilesets[0].source = 'a.tsx'), 'embed'],
    ['compressed layer', (m) => (layerOf(m, 'roads').data = 'eJw'), 'CSV'],
    ['missing layer', (m) => (layerOf(m, 'roads').name = 'streets'), '"roads" is missing'],
    ['no buildings', (m) => (layerOf(m, 'buildings').objects = []), 'empty'],
    ['unknown class', (m) => (layerOf(m, 'buildings').objects![0].type = 'castle'), 'castle'],
    ['no tile', (m) => delete layerOf(m, 'buildings').objects![0].gid, 'Insert Tile'],
    ['outside towns', (m) => (layerOf(m, 'towns').objects = []), 'outside every town'],
    ['no santa', (m) => layerOf(m, 'markers').objects!.shift(), '"santa"'],
    ['no police', (m) => layerOf(m, 'markers').objects!.pop(), '"police"'],
  ])('explains what is wrong: %s', (_, breakIt, message) => {
    const map = smallMap();
    breakIt(map);
    expect(() => parseMap(map)).toThrow(message);
  });
});

/** Run after every edit in Tiled: these catch a map that would load but not play well. */
describe('santas-run.json', () => {
  const file = join(__dirname, '../public/assets/maps/santas-run.json');
  const tiled = JSON.parse(readFileSync(file, 'utf8')) as TiledMap;
  const world = parseMap(tiled);
  const count = (town: string, kind: BuildingKind) => world.buildings.filter((b) => b.town === town && b.kind === kind).length;

  it('has four towns, each with houses, a school, a church and businesses', () => {
    expect(world.towns).toHaveLength(4);
    for (const { name } of world.towns) {
      expect(count(name, 'house')).toBeGreaterThanOrEqual(5);
      expect(count(name, 'school')).toBeGreaterThanOrEqual(1);
      expect(count(name, 'church')).toBeGreaterThanOrEqual(1);
      expect(count(name, 'business')).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives every town a different mix', () => {
    const mixes = world.towns.map(({ name }) => (['house', 'school', 'church', 'business'] as const).map((kind) => count(name, kind)).join());
    expect(new Set(mixes).size).toBe(4);
    expect(new Set(world.towns.map(({ name }) => count(name, 'house'))).size).toBe(4);
  });

  it('gives every town a square and at least two parks', () => {
    for (const town of world.towns) {
      const inside = world.landmarks.filter((l) => {
        const c = centreOf(l);
        return c.x > town.x && c.x < town.x + town.width && c.y > town.y && c.y < town.y + town.height;
      });
      expect(inside.filter((l) => l.name === 'Town tree')).toHaveLength(1);
      expect(inside.filter((l) => l.name === 'Pond' || l.name === 'Gazebo').length).toBeGreaterThanOrEqual(2);
    }
  });

  it('connects every building to every patrol car by road', () => {
    const hub = world.roads.nearestRoad(world.policeStarts[0])!;
    for (const start of world.policeStarts) expect(world.roads.findPath(world.roads.nearestRoad(start)!, hub)).not.toBeNull();
    for (const b of world.buildings) {
      const door = world.roads.nearestRoad(centreOf(b))!;
      expect(world.roads.findPath(door, hub)).not.toBeNull();
      const kerb = world.roads.centreOf(door);
      expect(Math.hypot(kerb.x - centreOf(b).x, kerb.y - centreOf(b).y)).toBeLessThan(5 * world.tileSize);
    }
  });

  it('has houses facing both ways in every town, each fronting its own street', () => {
    const FIRST_BACK_HOUSE = 6;
    for (const { name } of world.towns) {
      const houses = world.buildings.filter((b) => b.town === name && b.kind === 'house');
      const up = houses.filter((b) => b.frame >= FIRST_BACK_HOUSE);
      expect(up.length).toBeGreaterThanOrEqual(3);
      expect(houses.length - up.length).toBeGreaterThanOrEqual(3);
      for (const b of houses) {
        const street = world.roads.centreOf(world.roads.nearestRoad(centreOf(b))!);
        expect(street.y < b.y).toBe(up.includes(b));
      }
    }
  });

  it('has one Christmas tree for birds in every town', () => {
    expect(world.christmasTrees).toHaveLength(4);
    for (const t of world.towns) {
      expect(world.christmasTrees.filter((p) => p.x > t.x && p.x < t.x + t.width && p.y > t.y && p.y < t.y + t.height)).toHaveLength(1);
    }
  });

  it('has a snowman within throwing range of the street in every town', () => {
    for (const t of world.towns) {
      const near = world.snowmen.filter((s) => {
        const kerb = world.roads.centreOf(world.roads.nearestRoad(s)!);
        return s.x > t.x && s.x < t.x + t.width && s.y > t.y && s.y < t.y + t.height && Math.hypot(kerb.x - s.x, kerb.y - s.y) < DEFAULT_CONFIG.snowmanRange;
      });
      expect(near.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps buildings off the roads and off each other', () => {
    for (const b of world.buildings) {
      for (let x = b.x + 1; x < b.x + b.width; x += 32) {
        for (let y = b.y + 1; y < b.y + b.height; y += 32) expect(world.roads.isRoad(world.roads.cellAt({ x, y }))).toBe(false);
      }
      const overlaps = world.buildings.filter((o) => o.id !== b.id && o.x < b.x + b.width && b.x < o.x + o.width && o.y < b.y + b.height && b.y < o.y + o.height);
      expect(overlaps).toEqual([]);
    }
  });

  it('has forest between the towns', () => {
    const trees = layerOf(tiled, 'trees').data as number[];
    const wild = trees.filter((gid, i) => {
      const p = { x: ((i % tiled.width) + 0.5) * 64, y: (Math.floor(i / tiled.width) + 0.5) * 64 };
      return gid && !world.towns.some((t) => p.x > t.x && p.x < t.x + t.width && p.y > t.y && p.y < t.y + t.height);
    });
    expect(wild.length).toBeGreaterThan(1500);
  });

  it('can be won by delivering to every decorated house', () => {
    const game = new Game(world, createRng(12));
    const idle = { steer: { x: 0, y: 0 }, action: false };
    for (const house of game.buildings.filter((b) => b.decorated)) {
      Object.assign(game.santa, centreOf(house));
      game.update(20, { ...idle, action: true });
      while (game.santa.mode === 'delivering') game.update(20, idle);
      game.update(20, { ...idle, action: true });
    }
    expect(game.status).toBe('won');
  });
});
