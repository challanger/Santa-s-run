import { Driver, street, TILE } from './helpers';

const LEFT = { steer: { x: -1, y: 0 } };

describe('setup', () => {
  it('decorates 60 to 80% of the houses and waits for the player', () => {
    const d = new Driver();
    expect(d.game.deliveriesTotal).toBe(3); // of 4 houses
    d.wait(60000);
    expect(d.game).toMatchObject({ status: 'playing', playedMs: 0 });
    expect(d.events).toEqual([]);
    expect(d.game.police.cars[0].mode).toBe('patrolling');
  });

  it('gives a clear error for an unknown building', () => {
    expect(() => new Driver().game.building(99)).toThrow('No building 99');
  });
});

describe('delivering to a dark, decorated house', () => {
  it('goes down the chimney and marks the house', () => {
    const d = new Driver().decorate(1, 2).landOn(1);
    expect(d.game.santa.mode).toBe('delivering');
    expect(d.has('deliveryStarted')).toBe(true);
    expect(d.game.building(1).delivered).toBe(false);
    d.wait(d.game.config.deliveryMs + 20);
    expect(d.game.building(1).delivered).toBe(true);
    expect(d.game.deliveriesDone).toBe(1);
    expect(d.game.status).toBe('playing');
    expect(d.lit()).toEqual([]);
    expect(d.has('alarm')).toBe(false);
  });

  it('keeps Santa in the chimney until he is done', () => {
    const d = new Driver().decorate(1, 2).landOn(1).wait(500, LEFT).press();
    expect(d.game.santa.mode).toBe('delivering');
  });

  it('wins once every decorated house has its presents', () => {
    const d = new Driver().decorate(1, 3);
    d.landOn(1).wait(2100).press();
    expect(d.game.status).toBe('playing');
    d.landOn(3).wait(2100);
    expect(d.game.status).toBe('won');
    expect(d.has('won')).toBe(true);
    const played = d.game.playedMs;
    expect(d.wait(1000).game.playedMs).toBe(played);
  });

  it('is harmless to land there again', () => {
    const d = new Driver().decorate(1, 2).landOn(1).wait(2100).press().landOn(1).wait(2100);
    expect(d.game.santa.mode).toBe('landed');
    expect(d.game.deliveriesDone).toBe(1);
    expect(d.lit()).toEqual([]);
  });
});

describe('landing on a building without decorations', () => {
  it('sets off the alarm and lights the house and the ones directly beside it', () => {
    const d = new Driver().decorate(1, 2, 4).landOn(3);
    expect(d.has('alarm')).toBe(true);
    expect(d.lit()).toEqual([2, 3, 4]);
    expect(d.game).toMatchObject({ status: 'playing', raid: null });
  });

  it.each(['school', 'church', 'business'] as const)('does the same for a %s', (kind) => {
    const map = street();
    map.buildings[4].kind = kind;
    const d = new Driver({}, map).landOn(5);
    expect(d.has('alarm')).toBe(true);
    expect(d.lit()).toEqual([4, 5]);
  });

  it('keeps the lights on while he stays, then turns them off after the timer', () => {
    const d = new Driver({ lightsOffMs: 5000 }).decorate(1, 2, 4).landOn(3).wait(3000);
    expect(d.game.building(3).lightsOffIn).toBeNull();
    d.press().moveTo({ x: 2000, y: 600 });
    expect(d.game.building(3).lightsOffIn).toBeGreaterThan(4900);
    d.wait(4800);
    expect(d.lit()).toEqual([2, 3, 4]);
    d.wait(300);
    expect(d.lit()).toEqual([]);
    expect(d.events.filter((e) => e.type === 'lightsOff')).toHaveLength(3);
  });

  it('restarts the timer for a house that is lit again by a second alarm', () => {
    const d = new Driver({ lightsOffMs: 5000 }).decorate(2).landOn(1).press().wait(3000);
    expect(d.lit()).toEqual([1, 2]);
    d.landOn(3);
    expect(d.game.building(2).lightsOffIn).toBeNull();
    expect(d.game.building(1).lightsOffIn).not.toBeNull();
    expect(d.lit()).toEqual([1, 2, 3, 4]);
  });

  it('sends the police if he stays too long, and they arrest him', () => {
    const d = new Driver({ alarmStayMs: 2000 }).decorate(1, 2, 4).landOn(3).wait(1900);
    expect(d.game.raid).toBeNull();
    d.wait(200);
    expect(d.game.raid).toBe('overstay');
    expect(d.game.status).toBe('playing');
    d.wait(6000);
    expect(d.game).toMatchObject({ status: 'lost', lossReason: 'overstay' });
  });

  it('calls the police off if he leaves before they arrive', () => {
    const d = new Driver({ alarmStayMs: 2000 }).decorate(1, 2, 4).landOn(3).wait(2200).press();
    expect(d.has('policeCalledOff')).toBe(true);
    expect(d.game.raid).toBeNull();
    d.wait(6000);
    expect(d.game.status).toBe('playing');
    expect(d.game.police.cars.every((car) => car.mode !== 'racing')).toBe(true);
  });
});

describe('landing on a building with its lights on', () => {
  it('has the police race over and arrest him, with no way out', () => {
    const d = new Driver().decorate(1, 2, 4).landOn(3).press().landOn(4);
    expect(d.game.santa.mode).toBe('caught');
    expect(d.game.raid).toBe('lights');
    d.wait(400, LEFT).press();
    expect(d.game.santa.mode).toBe('caught');
    expect(d.game.status).toBe('playing'); // the cars still have to get there
    d.wait(6000);
    expect(d.game).toMatchObject({ status: 'lost', lossReason: 'lights' });
    expect(d.game.building(4).delivered).toBe(false);
  });

  it('is safe again after the lights go out', () => {
    const d = new Driver({ lightsOffMs: 1000 }).decorate(1, 2, 4).landOn(3).press().wait(1100).landOn(4);
    expect(d.game.santa.mode).toBe('delivering');
  });

  it('still arrests him when no car can reach the street', () => {
    const map = street();
    map.policeStarts = [];
    const d = new Driver({ arrestFallbackMs: 1000 }, map).decorate(2).landOn(3).press().landOn(2).wait(900);
    expect(d.game.status).toBe('playing');
    expect(d.wait(200).game.status).toBe('lost');
  });
});

describe('staying in one place', () => {
  const quick = { searchAfterMs: 2000, foundAfterMs: 2000 };

  it('starts a search, then the police find and arrest him', () => {
    const d = new Driver(quick).step(LEFT).wait(2100);
    expect(d.has('searchStarted')).toBe(true);
    expect(d.game.police.cars[0].mode).toBe('searching');
    expect(d.game.raid).toBeNull();
    d.wait(2000);
    expect(d.game.raid).toBe('loitering');
    d.wait(5000);
    expect(d.game).toMatchObject({ status: 'lost', lossReason: 'loitering' });
  });

  it('ends the search when he moves on in time', () => {
    const d = new Driver(quick).step(LEFT).wait(2100).wait(1000, LEFT);
    expect(d.has('policeCalledOff')).toBe(true);
    expect(d.game.police.cars[0].mode).toBe('returning');
    expect(d.game.raid).toBeNull();
  });

  it('lets him escape even after he is found, until a car pulls up', () => {
    // no searching cars, so none happens to be around the corner already
    const d = new Driver({ ...quick, carsPerSearch: 0 }).step(LEFT).wait(4040);
    expect(d.game.raid).toBe('loitering');
    d.moveTo({ x: 300, y: 600 }).step();
    expect(d.game.raid).toBeNull();
    expect(d.game.status).toBe('playing');
  });

  it('also applies while parked on a roof he has already delivered to', () => {
    const d = new Driver(quick).decorate(1, 2).landOn(1).wait(12000);
    expect(d.game).toMatchObject({ status: 'lost', lossReason: 'loitering' });
  });
});

describe('controls', () => {
  it('does nothing when land is pressed over open ground', () => {
    const d = new Driver().moveTo({ x: 2000, y: 600 }).press();
    expect(d.game.santa.mode).toBe('flying');
    expect(d.game.landingTarget()).toBeNull();
  });

  it('only takes off by steering after the stick was released', () => {
    const d = new Driver().decorate(1, 2, 4);
    const b = d.game.building(3);
    d.moveTo({ x: b.x + TILE, y: b.y + TILE }).step({ action: true, ...LEFT }).wait(200, LEFT);
    expect(d.game.santa.mode).toBe('landed');
    d.step().step(LEFT);
    expect(d.game.santa.mode).toBe('flying');
    expect(d.has('tookOff')).toBe(true);
  });

  it('flies on straight after a delivery if the stick is held', () => {
    const d = new Driver().decorate(1, 2).landOn(1).wait(2100, LEFT);
    expect(d.game.santa.mode).toBe('flying');
  });
});
