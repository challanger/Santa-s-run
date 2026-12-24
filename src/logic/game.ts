import { BirdFlock } from './birds';
import { buildingAt, centreOf, createBuildings } from './buildings';
import { DEFAULT_CONFIG, type GameConfig } from './config';
import { LoiterWatch } from './loiter';
import type { WorldMap } from './mapLoader';
import { PoliceForce } from './police';
import type { Rng } from './random';
import { createSanta, flySanta, type Santa } from './santa';
import { SnowmanCrew, type SnowmanEvent } from './snowmen';
import type { Building, Point } from './types';

export interface GameInput {
  /** Steering, from -1 to 1 on each axis. */
  steer: Point;
  /** True for the one update in which land/take off was pressed. */
  action: boolean;
}

/** Why the police are after Santa. */
export type AlertReason = 'lights' | 'overstay' | 'loitering';

export type GameEvent =
  | { type: 'landed'; buildingId: number }
  | { type: 'tookOff'; buildingId: number }
  | { type: 'alarm'; buildingId: number }
  | { type: 'lightsOn' | 'lightsOff'; buildingId: number }
  | { type: 'deliveryStarted' | 'delivered'; buildingId: number }
  | { type: 'searchStarted' }
  | { type: 'policeRacing'; reason: AlertReason }
  | { type: 'policeCalledOff' }
  | { type: 'arrested'; reason: AlertReason }
  | { type: 'won' }
  | SnowmanEvent;

export type GameStatus = 'playing' | 'won' | 'lost';

/**
 * The whole game without any graphics. Call update() with the elapsed time and
 * the player's input, then read the state and drain the events to draw it.
 */
export class Game {
  status: GameStatus = 'playing';
  readonly buildings: Building[];
  readonly santa: Santa;
  readonly police: PoliceForce;
  readonly snowmen: SnowmanCrew;
  readonly birds: BirdFlock;
  readonly loiter: LoiterWatch;
  readonly config: GameConfig;
  /** Set while police race to Santa. */
  raid: AlertReason | null = null;
  lossReason: AlertReason | null = null;
  playedMs = 0;

  private readonly byId: Map<number, Building>;
  /** Buildings whose lights the current landing keeps on. */
  private heldLit: Building[] = [];
  private raidMs = 0;
  private started = false;
  /** Steering only takes off once the stick has been released after landing. */
  private steerReleased = false;
  private events: GameEvent[] = [];

  constructor(
    private readonly map: WorldMap,
    rng: Rng,
    config: Partial<GameConfig> = {},
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.buildings = createBuildings(map.buildings, this.config, rng);
    this.byId = new Map(this.buildings.map((b) => [b.id, b]));
    this.santa = createSanta(map.santaStart);
    this.police = new PoliceForce(map.roads, map.policeStarts, this.config, rng);
    this.snowmen = new SnowmanCrew(map.snowmen, this.config);
    this.birds = new BirdFlock(map.christmasTrees, this.config, rng);
    this.loiter = new LoiterWatch(map.santaStart, this.config);
  }

  get deliveriesTotal(): number {
    return this.buildings.filter((b) => b.decorated).length;
  }

  get deliveriesDone(): number {
    return this.buildings.filter((b) => b.delivered).length;
  }

  building(id: number): Building {
    const found = this.byId.get(id);
    if (!found) throw new Error(`No building ${id}`);
    return found;
  }

  /** The building Santa would land on right now. */
  landingTarget(): Building | null {
    if (this.santa.mode !== 'flying') return null;
    return buildingAt(this.buildings, this.santa, this.config.landingMargin);
  }

  /** Returns what happened since the last call. */
  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  update(dtMs: number, input: GameInput): void {
    if (this.status !== 'playing') return;
    const steering = Math.hypot(input.steer.x, input.steer.y) > 0.2;
    // Nothing threatens Santa until the player first touches the controls.
    this.started ||= steering || input.action;
    if (!this.started) {
      this.updateTown(dtMs); // patrols are already out
      return;
    }

    this.playedMs += dtMs;
    this.santa.modeMs += dtMs;
    this.updateSanta(dtMs, input, steering);
    this.updateLights(dtMs);
    if (this.status !== 'playing') return;
    this.updateThreats(dtMs);
    this.updateTown(dtMs);
    this.checkArrest(dtMs);
  }

  /** Everything that goes on around Santa, also before the player starts. */
  private updateTown(dtMs: number): void {
    this.birds.update(dtMs);
    this.police.update(dtMs);
    this.events.push(...this.snowmen.update(dtMs, this.police.cars));
  }

  private updateSanta(dtMs: number, input: GameInput, steering: boolean): void {
    const { santa } = this;
    if (santa.mode === 'flying') {
      flySanta(santa, input.steer, dtMs, this.config, this.map);
      const target = input.action ? this.landingTarget() : null;
      if (target) this.land(target);
    } else if (santa.mode === 'landed') {
      if (!steering) this.steerReleased = true;
      if (input.action || (steering && this.steerReleased)) this.takeOff();
    } else if (santa.mode === 'delivering' && santa.modeMs >= this.config.deliveryMs) {
      this.finishDelivery();
    }
  }

  private land(target: Building): void {
    const { santa } = this;
    Object.assign(santa, centreOf(target), { vx: 0, vy: 0, buildingId: target.id });
    this.steerReleased = false;
    this.emit({ type: 'landed', buildingId: target.id });

    if (target.lightsOn) {
      // Somebody is awake and sees him.
      this.setMode('caught');
      this.startRaid('lights');
    } else if (!target.decorated) {
      this.setMode('landed');
      this.soundAlarm(target);
    } else if (!target.delivered) {
      this.setMode('delivering');
      this.emit({ type: 'deliveryStarted', buildingId: target.id });
    } else {
      this.setMode('landed');
    }
  }

  private soundAlarm(source: Building): void {
    this.heldLit = [source, ...source.neighbours.map((id) => this.building(id))];
    this.emit({ type: 'alarm', buildingId: source.id });
    for (const b of this.heldLit) {
      b.lightsOffIn = null;
      if (b.lightsOn) continue;
      b.lightsOn = true;
      this.emit({ type: 'lightsOn', buildingId: b.id });
    }
  }

  private takeOff(): void {
    const buildingId = this.santa.buildingId!;
    this.santa.buildingId = null;
    this.setMode('flying');
    this.emit({ type: 'tookOff', buildingId });
    for (const b of this.heldLit) b.lightsOffIn = this.config.lightsOffMs;
    this.heldLit = [];
    if (this.raid === 'overstay') {
      this.callOff();
      this.loiter.reset(this.santa);
    }
  }

  private finishDelivery(): void {
    const house = this.building(this.santa.buildingId!);
    house.delivered = true;
    this.setMode('landed');
    this.steerReleased = true; // holding a direction here means "go"
    this.emit({ type: 'delivered', buildingId: house.id });
    if (this.deliveriesDone === this.deliveriesTotal) {
      this.status = 'won';
      this.emit({ type: 'won' });
    }
  }

  private updateLights(dtMs: number): void {
    for (const b of this.buildings) {
      if (b.lightsOffIn === null) continue;
      b.lightsOffIn -= dtMs;
      if (b.lightsOffIn > 0) continue;
      b.lightsOffIn = null;
      b.lightsOn = false;
      this.emit({ type: 'lightsOff', buildingId: b.id });
    }
  }

  private updateThreats(dtMs: number): void {
    const { santa } = this;
    if (santa.mode === 'landed' && this.heldLit.length > 0 && !this.raid && santa.modeMs >= this.config.alarmStayMs) {
      this.startRaid('overstay');
    }

    const changed = this.loiter.update(santa, dtMs);
    if (this.raid === 'lights' || this.raid === 'overstay') return;
    if (this.loiter.phase === 'clear') {
      if (changed) this.callOff();
    } else if (this.loiter.phase === 'searching') {
      if (changed) {
        this.police.searchAround(santa);
        this.emit({ type: 'searchStarted' });
      }
    } else if (!this.raid) {
      this.startRaid('loitering');
    }
  }

  private startRaid(reason: AlertReason): void {
    this.raid = reason;
    this.raidMs = 0;
    this.police.raceTo(this.santa);
    this.emit({ type: 'policeRacing', reason });
  }

  private callOff(): void {
    this.raid = null;
    this.police.standDown();
    this.emit({ type: 'policeCalledOff' });
  }

  private checkArrest(dtMs: number): void {
    if (!this.raid) return;
    this.raidMs += dtMs;
    // The fallback also covers a car that is cut off by a gap in the road.
    if (!this.police.hasArrived() && this.raidMs < this.config.arrestFallbackMs) return;
    this.status = 'lost';
    this.lossReason = this.raid;
    this.emit({ type: 'arrested', reason: this.raid });
  }

  private setMode(mode: Santa['mode']): void {
    this.santa.mode = mode;
    this.santa.modeMs = 0;
  }

  private emit(event: GameEvent): void {
    this.events.push(event);
  }
}
