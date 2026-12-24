import { DEFAULT_CONFIG } from '../src/logic/config';
import { LoiterWatch } from '../src/logic/loiter';
import { createSanta, flySanta } from '../src/logic/santa';

const BOUNDS = { width: 5000, height: 5000 };

function fly(steer: { x: number; y: number }, ms: number, santa = createSanta({ x: 1000, y: 1000 })) {
  for (let t = 0; t < ms; t += 20) flySanta(santa, steer, 20, DEFAULT_CONFIG, BOUNDS);
  return santa;
}

describe('flySanta', () => {
  it('speeds up to the limit, also on diagonals and with an oversized stick', () => {
    expect(fly({ x: 1, y: 0 }, 1000).vx).toBeCloseTo(DEFAULT_CONFIG.santaMaxSpeed);
    const diagonal = fly({ x: 5, y: 5 }, 1000);
    expect(Math.hypot(diagonal.vx, diagonal.vy)).toBeCloseTo(DEFAULT_CONFIG.santaMaxSpeed);
  });

  it('flies slower when the stick is only half pushed', () => {
    expect(fly({ x: 0.5, y: 0 }, 1000).vx).toBeCloseTo(DEFAULT_CONFIG.santaMaxSpeed / 2);
  });

  it('points the sleigh where it is going', () => {
    expect(fly({ x: 0, y: 1 }, 500).heading).toBeCloseTo(Math.PI / 2);
  });

  it('glides to a stop and keeps its heading', () => {
    const santa = fly({ x: 0, y: 0 }, 2500, fly({ x: -1, y: 0 }, 1000));
    expect(Math.abs(santa.vx)).toBeLessThan(1);
    expect(Math.abs(santa.heading)).toBeCloseTo(Math.PI);
  });

  it('stops at the edge of the map', () => {
    expect(fly({ x: -1, y: -1 }, 6000)).toMatchObject({ x: 0, y: 0, vx: 0, vy: 0 });
  });
});

describe('LoiterWatch', () => {
  const config = { loiterRadius: 100, searchAfterMs: 1000, foundAfterMs: 500 };

  it('goes from clear to searching to found', () => {
    const watch = new LoiterWatch({ x: 0, y: 0 }, config);
    expect(watch.update({ x: 0, y: 0 }, 999)).toBe(false);
    expect(watch.update({ x: 0, y: 0 }, 1)).toBe(true);
    expect(watch.phase).toBe('searching');
    expect(watch.update({ x: 0, y: 0 }, 500)).toBe(true);
    expect(watch.phase).toBe('found');
  });

  it('is not fooled by small movements', () => {
    const watch = new LoiterWatch({ x: 0, y: 0 }, config);
    for (let i = 0; i < 10; i++) watch.update({ x: i % 2 ? 90 : -90, y: 0 }, 100);
    expect(watch.phase).toBe('searching');
  });

  it('clears once Santa moves on, and counts from the new place', () => {
    const watch = new LoiterWatch({ x: 0, y: 0 }, config);
    watch.update({ x: 0, y: 0 }, 1200);
    expect(watch.update({ x: 101, y: 0 }, 20)).toBe(true);
    expect(watch.phase).toBe('clear');
    watch.update({ x: 150, y: 0 }, 999);
    expect(watch.phase).toBe('clear');
  });
});
