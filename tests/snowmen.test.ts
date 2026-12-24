import { DEFAULT_CONFIG } from '../src/logic/config';
import type { PoliceCar } from '../src/logic/police';
import { SnowmanCrew, type SnowmanEvent } from '../src/logic/snowmen';
import { Driver, street, TILE } from './helpers';

const { snowmanRange, snowmanWindUpMs, snowmanRestMs, snowballFlightMs } = DEFAULT_CONFIG;

function car(x: number, y: number): PoliceCar {
  return { id: 7, x, y, mode: 'patrolling', heading: 0, home: { col: 0, row: 0 }, path: [], cameFrom: null };
}

/** Runs one snowman at 0,0 while the car moves by the given speed in pixels a second. */
function run(crew: SnowmanCrew, target: PoliceCar, ms: number, speed = { x: 0, y: 0 }): SnowmanEvent[] {
  const events: SnowmanEvent[] = [];
  for (let t = 0; t < ms; t += 10) {
    target.x += speed.x / 100;
    target.y += speed.y / 100;
    events.push(...crew.update(10, [target]));
  }
  return events;
}
const crewOf = () => new SnowmanCrew([{ x: 0, y: 0 }], DEFAULT_CONFIG);

describe('SnowmanCrew', () => {
  it('ignores cars that are out of range', () => {
    const crew = crewOf();
    expect(run(crew, car(snowmanRange + 1, 0), 5000)).toEqual([]);
    expect(crew.snowmen[0].pose).toBe('resting');
  });

  it('winds up, throws, and lands a snowball on the car', () => {
    const crew = crewOf();
    const target = car(100, 100);
    expect(run(crew, target, snowmanWindUpMs)).toEqual([]);
    expect(crew.snowmen[0].pose).toBe('windingUp');
    expect(run(crew, target, 10)).toEqual([{ type: 'snowballThrown', snowman: 0 }]);
    expect(crew.snowballs).toHaveLength(1);
    const events = run(crew, target, snowballFlightMs + 10);
    expect(events).toEqual([{ type: 'snowballLanded', ballId: 0, at: { x: 100, y: 100 }, carId: 7 }]);
    expect(crew.snowballs).toHaveLength(0);
  });

  it('aims ahead of a moving car, at patrol and at racing speed', () => {
    for (const speed of [DEFAULT_CONFIG.policePatrolSpeed, DEFAULT_CONFIG.policeRaceSpeed]) {
      const landed = run(crewOf(), car(-250, 60), 900, { x: speed, y: 0 }).filter((e) => e.type === 'snowballLanded');
      expect(landed).toHaveLength(1);
      expect(landed[0]).toMatchObject({ carId: 7 });
    }
  });

  it('misses a car that turns off while the snowball is in the air', () => {
    const crew = crewOf();
    const target = car(-100, 60);
    run(crew, target, snowmanWindUpMs + 10, { x: 300, y: 0 });
    const events = run(crew, target, snowballFlightMs + 10, { x: 0, y: 300 });
    expect(events).toContainEqual(expect.objectContaining({ type: 'snowballLanded', carId: null }));
  });

  it('turns towards the car', () => {
    const crew = crewOf();
    run(crew, car(-100, 0), 10);
    expect(crew.snowmen[0].facing).toBe(-1);
    run(crew, car(100, 0), 10);
    expect(crew.snowmen[0].facing).toBe(1);
  });

  it('rests between throws', () => {
    const throws = run(crewOf(), car(100, 0), 2 * (snowmanWindUpMs + snowmanRestMs) + 100).filter((e) => e.type === 'snowballThrown');
    expect(throws).toHaveLength(2);
  });

  it('lowers its arm when the car gets away during the wind-up', () => {
    const crew = crewOf();
    run(crew, car(100, 0), 50);
    expect(run(crew, car(2000, 0), 1000)).toEqual([]);
    expect(crew.snowmen[0].pose).toBe('resting');
  });
});

describe('snowmen in the game', () => {
  const patrol = (snowmen: { x: number; y: number }[]) => {
    const d = new Driver({}, { ...street(), snowmen });
    const track: string[] = [];
    for (let i = 0; i < 1500; i++) {
      d.step();
      track.push(JSON.stringify(d.game.police.cars));
    }
    return { d, track };
  };

  it('hit the police, who carry on exactly as if nothing happened', () => {
    const pelted = patrol([{ x: 36 * TILE, y: 2.5 * TILE }]);
    const quiet = patrol([]);
    expect(pelted.d.events.some((e) => e.type === 'snowballLanded' && e.carId !== null)).toBe(true);
    expect(quiet.d.has('snowballThrown')).toBe(false);
    expect(pelted.track).toEqual(quiet.track);
  });
});
