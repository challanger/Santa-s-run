import { DEFAULT_CONFIG } from '../src/logic/config';
import { PoliceForce } from '../src/logic/police';
import { createRng } from '../src/logic/random';
import type { RoadNetwork } from '../src/logic/roadNetwork';
import { roadsFrom, TILE } from './helpers';

const GRID = roadsFrom([
  '####################',
  '#.........#........#',
  '#.........#........#',
  '####################',
  '....................',
  '##..................',
]);
const at = (col: number, row: number) => ({ x: (col + 0.5) * TILE, y: (row + 0.5) * TILE });

function force(starts = [at(0, 0), at(19, 0), at(10, 3), at(19, 3)], roads: RoadNetwork = GRID) {
  return new PoliceForce(roads, starts, DEFAULT_CONFIG, createRng(4));
}

function run(police: PoliceForce, ms: number, each: () => void = () => undefined) {
  for (let t = 0; t < ms; t += 20) {
    police.update(20);
    each();
  }
}

describe('PoliceForce', () => {
  it('starts each car on patrol from the road nearest its marker', () => {
    const police = force([{ x: 5.5 * TILE, y: 1.2 * TILE }]);
    expect(police.cars[0]).toMatchObject({ mode: 'patrolling', home: { col: 5, row: 0 } });
  });

  it('sends the closest cars and leaves the rest', () => {
    const police = force();
    expect(police.raceTo(at(18, 1))).toBe(3);
    expect(police.cars.map((car) => car.mode)).toEqual(['patrolling', 'racing', 'racing', 'racing']);
  });

  it('reaches the target in the time the distance takes', () => {
    const police = force([at(0, 0)]);
    police.raceTo(at(10, 0));
    const expected = (10 * TILE * 1000) / DEFAULT_CONFIG.policeRaceSpeed;
    run(police, expected - 60);
    expect(police.hasArrived()).toBe(false);
    run(police, 120);
    expect(police.hasArrived()).toBe(true);
    expect(police.cars[0]).toMatchObject(at(10, 0));
  });

  it('never leaves the road', () => {
    const police = force();
    let offRoad = 0;
    const check = () => {
      offRoad += police.cars.filter((car) => !GRID.isRoad(GRID.cellAt(car))).length;
    };
    police.searchAround(at(10, 1));
    run(police, 5000, check);
    police.raceTo(at(3, 2));
    run(police, 3000, check);
    police.standDown();
    run(police, 9000, check);
    expect(offRoad).toBe(0);
  });

  it('keeps searching cars moving near the point', () => {
    const police = force([at(10, 0)]);
    police.searchAround(at(10, 1));
    const visited = new Set<string>();
    run(police, 12000, () => visited.add(JSON.stringify(GRID.cellAt(police.cars[0]))));
    expect(visited.size).toBeGreaterThan(8);
    expect(police.cars[0].mode).toBe('searching');
    expect(police.hasArrived()).toBe(false);
    for (const cell of visited) expect(Math.abs(JSON.parse(cell).col - 10)).toBeLessThanOrEqual(DEFAULT_CONFIG.searchRadiusTiles);
  });

  it('drives home and goes back on patrol after standing down', () => {
    const police = force([at(0, 0)]);
    police.raceTo(at(10, 0));
    run(police, 500);
    police.standDown();
    expect(police.cars[0].mode).toBe('returning');
    let ms = 0;
    for (; police.cars[0].mode === 'returning' && ms < 10000; ms += 20) police.update(20);
    expect(police.cars[0]).toMatchObject({ mode: 'patrolling', ...at(0, 0) });
  });

  it('does not back up when it turns around between two tiles', () => {
    const police = force([at(0, 0)]);
    police.raceTo(at(10, 0));
    run(police, 200);
    const x = police.cars[0].x;
    police.raceTo(at(12, 0));
    police.update(20);
    expect(police.cars[0].x).toBeGreaterThan(x);
  });

  it('keeps idle cars driving near home at patrol speed, without turning around mid-street', () => {
    const police = force([at(10, 1)]);
    const [car] = police.cars;
    const visited: string[] = [];
    run(police, 60000, () => {
      const cell = GRID.cellAt(car);
      const key = `${cell.col},${cell.row}`;
      if (visited.at(-1) !== key) visited.push(key);
      expect(GRID.isRoad(cell)).toBe(true);
      expect(Math.hypot(cell.col - 10, cell.row - 1)).toBeLessThanOrEqual(DEFAULT_CONFIG.patrolRadiusTiles);
    });
    expect(car.mode).toBe('patrolling');
    expect(police.hasArrived()).toBe(false);
    const expected = (60 * DEFAULT_CONFIG.policePatrolSpeed) / TILE;
    expect(visited.length).toBeGreaterThan(expected * 0.9);
    const uTurns = visited.filter((key, i) => i >= 2 && visited[i - 2] === key).length;
    expect(uTurns).toBe(0);
  });

  it('turns around at a dead end, and waits where there is only one road tile', () => {
    const lane = force([at(0, 0)], roadsFrom(['##.#']));
    const visited = new Set<number>();
    run(lane, 3000, () => visited.add(GRID.cellAt(lane.cars[0]).col));
    expect([...visited].sort()).toEqual([0, 1]);
    const alone = force([at(3, 0)], roadsFrom(['##.#']));
    run(alone, 500);
    expect(alone.cars[0]).toMatchObject(at(3, 0));
  });

  it('ignores cars that have no route', () => {
    const police = force([at(0, 5)]);
    expect(police.raceTo(at(10, 0))).toBe(0);
    expect(police.searchAround(at(10, 0))).toBe(0);
    expect(police.hasArrived()).toBe(false);
  });
});
