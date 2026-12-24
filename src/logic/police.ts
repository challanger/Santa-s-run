import type { GameConfig } from './config';
import type { Rng } from './random';
import type { RoadNetwork } from './roadNetwork';
import type { Cell, Point } from './types';

/** racing: straight to a target with sirens on. searching: roaming streets near Santa. */
export type PoliceMode = 'parked' | 'racing' | 'searching' | 'returning';

export interface PoliceCar extends Point {
  id: number;
  mode: PoliceMode;
  heading: number;
  home: Cell;
  /** Road tiles still ahead. */
  path: Cell[];
}

export class PoliceForce {
  readonly cars: PoliceCar[] = [];
  private searchArea: Cell[] = [];

  constructor(
    private readonly roads: RoadNetwork,
    starts: readonly Point[],
    private readonly config: GameConfig,
    private readonly rng: Rng,
  ) {
    for (const start of starts) {
      const home = roads.nearestRoad(start);
      if (home) this.cars.push({ id: this.cars.length, mode: 'parked', heading: 0, home, path: [], ...roads.centreOf(home) });
    }
  }

  /** Sends the closest cars racing to the street by a point. Returns how many can get there. */
  raceTo(point: Point): number {
    const target = this.roads.nearestRoad(point);
    const routes = target ? this.closestTo(target).slice(0, this.config.carsPerRaid) : [];
    this.releaseExcept(routes.map(({ car }) => car));
    routes.forEach(({ car, path }, place) => {
      // later cars stop a little short, so they line up instead of stacking
      this.setRoute(car, 'racing', path.slice(0, Math.max(1, path.length - place)));
    });
    return routes.length;
  }

  /** Sends the closest cars to roam the streets around a point. Returns how many can get there. */
  searchAround(point: Point): number {
    const centre = this.roads.nearestRoad(point);
    if (!centre) return 0;
    this.searchArea = this.roads.roadsWithin(centre, this.config.searchRadiusTiles);
    const routes = this.closestTo(centre).slice(0, this.config.carsPerSearch);
    this.releaseExcept(routes.map(({ car }) => car));
    for (const { car } of routes) {
      car.mode = 'searching';
      this.pickSearchStreet(car);
    }
    return routes.length;
  }

  standDown(): void {
    this.releaseExcept([]);
  }

  /** True once a racing car has pulled up. */
  hasArrived(): boolean {
    return this.cars.some((car) => car.mode === 'racing' && car.path.length === 0);
  }

  update(dtMs: number): void {
    for (const car of this.cars) {
      if (car.mode === 'parked') continue;
      this.drive(car, dtMs);
      if (car.path.length > 0) continue;
      if (car.mode === 'searching') this.pickSearchStreet(car);
      else if (car.mode === 'returning') car.mode = 'parked';
    }
  }

  private closestTo(target: Cell): { car: PoliceCar; path: Cell[] }[] {
    return this.cars
      .map((car) => ({ car, path: this.roads.findPath(this.roads.cellAt(car), target) }))
      .filter((route): route is { car: PoliceCar; path: Cell[] } => route.path !== null)
      .sort((a, b) => a.path.length - b.path.length);
  }

  private releaseExcept(busy: readonly PoliceCar[]): void {
    for (const car of this.cars) {
      if (car.mode === 'parked' || busy.includes(car)) continue;
      this.setRoute(car, 'returning', this.roads.findPath(this.roads.cellAt(car), car.home) ?? []);
    }
  }

  private pickSearchStreet(car: PoliceCar): void {
    const street = this.searchArea[Math.floor(this.rng() * this.searchArea.length)];
    this.setRoute(car, 'searching', this.roads.findPath(this.roads.cellAt(car), street) ?? []);
  }

  private setRoute(car: PoliceCar, mode: PoliceMode, path: Cell[]): void {
    car.mode = mode;
    car.path = [...path];
    // A car between two tiles need not back up to the centre of the one it is leaving.
    if (car.path.length > 1) {
      const next = this.roads.centreOf(car.path[1]);
      if (Math.hypot(next.x - car.x, next.y - car.y) <= this.roads.tileSize) car.path.shift();
    }
  }

  private drive(car: PoliceCar, dtMs: number): void {
    const { policeRaceSpeed, policeSearchSpeed, policeReturnSpeed } = this.config;
    const speed = car.mode === 'racing' ? policeRaceSpeed : car.mode === 'searching' ? policeSearchSpeed : policeReturnSpeed;
    let budget = (speed * dtMs) / 1000;
    while (budget > 0 && car.path.length > 0) {
      const next = this.roads.centreOf(car.path[0]);
      const dx = next.x - car.x;
      const dy = next.y - car.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0) car.heading = Math.atan2(dy, dx);
      if (distance <= budget) {
        car.x = next.x;
        car.y = next.y;
        car.path.shift();
        budget -= distance;
      } else {
        car.x += (dx / distance) * budget;
        car.y += (dy / distance) * budget;
        budget = 0;
      }
    }
  }
}
