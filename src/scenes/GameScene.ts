import Phaser from 'phaser';
import { BIRD_FRAMES, CHIMNEY, FIRST_BACK_HOUSE, FX, LAMP_FRAME, MAP, POLICE_LIGHTS_OFF, SANTA, SLEIGH, SNOWMAN, TIMER_FRAMES } from '../assets';
import { centreOf } from '../logic/buildings';
import { Game, type AlertReason, type GameEvent } from '../logic/game';
import { parseMap, type TiledMap, type WorldMap } from '../logic/mapLoader';
import { sirenFor } from '../logic/soundtrack';
import type { Building } from '../logic/types';
import { sound } from '../sound';
import type { HudScene } from './HudScene';

const DEPTH = { ground: 0, landmarks: 5, buildings: 10, cars: 20, trees: 30, glow: 40, markers: 50, birds: 55, shadow: 60, santa: 70, fx: 80 };

interface BuildingView {
  body: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  timer: Phaser.GameObjects.Image;
}

interface CarView {
  body: Phaser.GameObjects.Sprite;
  red: Phaser.GameObjects.Image;
  blue: Phaser.GameObjects.Image;
}

/** Draws the Game from src/logic and feeds it input. It makes no rules of its own. */
export class GameScene extends Phaser.Scene {
  model!: Game;
  world!: WorldMap;
  private hud!: HudScene;
  private buildingViews = new Map<number, BuildingView>();
  private carViews: CarView[] = [];
  private props!: Phaser.Tilemaps.TilemapLayer;
  private snowmanViews: Phaser.GameObjects.Image[] = [];
  private snowballViews = new Map<number, { ball: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image }>();
  private birdViews = new Map<number, { body: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Image }>();
  /** When each snowman last let go, to hold the throwing pose for a moment. */
  private thrownAt: number[] = [];
  private sleigh!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Image;
  private reticle!: Phaser.GameObjects.Image;
  private bell!: Phaser.GameObjects.Sprite;
  private sparkles!: Phaser.GameObjects.Particles.ParticleEmitter;
  private keys: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key> | null = null;
  private actionPressed = false;

  constructor() {
    super('Game');
  }

  create(): void {
    this.buildingViews.clear();
    this.carViews = [];
    this.snowballViews.clear();
    this.birdViews.clear();
    this.actionPressed = false;
    this.world = parseMap(this.cache.tilemap.get(MAP).data as TiledMap);
    this.model = new Game(this.world, Math.random);

    this.drawMap();
    this.model.buildings.forEach((b) => this.addBuilding(b));
    this.model.police.cars.forEach(() => this.addCar());
    this.addSnowmen();
    this.addSanta();
    this.bindKeys();

    const camera = this.cameras.main;
    camera.setBounds(0, 0, this.world.width, this.world.height);
    camera.startFollow(this.sleigh, false, 0.09, 0.09);
    this.fitCamera();
    camera.fadeIn(500, 27, 33, 64);
    this.scale.on('resize', this.fitCamera, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fitCamera, this);
      sound.setSiren(null);
    });

    sound.startMusic();
    this.scene.launch('Hud');
    this.hud = this.scene.get('Hud') as HudScene;
  }

  update(_time: number, delta: number): void {
    // After a pause (a hidden tab, say) carry on from where the game was.
    const dt = Math.min(delta, 50);
    this.model.update(dt, { steer: this.steering(), action: this.actionPressed });
    this.actionPressed = false;
    for (const event of this.model.drainEvents()) this.react(event);
    this.drawSanta(dt);
    this.drawCars(dt);
    this.drawSnowmen();
    this.drawBirds();
    this.drawTimers();
    this.drawReticle();
  }

  /** Called by the HUD's round button and by the Space key. */
  pressAction(): void {
    sound.unlock();
    this.actionPressed = true;
  }

  private steering(): { x: number; y: number } {
    const k = this.keys;
    const x = k ? Number(k.right.isDown || k.d.isDown) - Number(k.left.isDown || k.a.isDown) : 0;
    const y = k ? Number(k.down.isDown || k.s.isDown) - Number(k.up.isDown || k.w.isDown) : 0;
    return x || y ? { x, y } : this.hud.stick;
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    this.keys = keyboard.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D' }) as NonNullable<GameScene['keys']>;
    keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (!event.repeat && this.model.status === 'playing') this.pressAction();
    });
  }

  private fitCamera(): void {
    const { width, height } = this.scale;
    this.cameras.main.setSize(width, height);
    this.cameras.main.setZoom(Math.max(Math.sqrt(width * height) / 1250, width / this.world.width, height / this.world.height));
  }

  // ---------------------------------------------------------------- drawing the world

  private drawMap(): void {
    const map = this.make.tilemap({ key: MAP });
    const sets = ['tiles', 'props', 'trees'].map((name) => map.addTilesetImage(name, name)!);
    map.createLayer('ground', sets)!.setDepth(DEPTH.ground);
    map.createLayer('roads', sets)!.setDepth(DEPTH.ground + 1);
    this.props = map.createLayer('props', sets) as Phaser.Tilemaps.TilemapLayer;
    this.props.setDepth(DEPTH.landmarks + 1);
    const lamp = map.getTileset('props')!.firstgid + LAMP_FRAME;
    this.props.forEachTile((tile) => {
      if (tile.index !== lamp) return;
      this.add.image(tile.getCenterX(), tile.pixelY + 18, 'glow').setScale(1.5).setTint(0xffd98a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.32).setDepth(DEPTH.glow);
    });
    // Tiled stands a tall tile on the bottom of its cell; Phaser hangs it from the top.
    const treeSet = map.getTileset('trees')!;
    const trees = map.createLayer('trees', sets) as Phaser.Tilemaps.TilemapLayer;
    trees.setDepth(DEPTH.trees).setPosition(0, map.tileHeight - treeSet.tileHeight).setCullPadding(3, 3);
    for (const l of this.world.landmarks) this.add.image(l.x, l.y, l.tileset, l.frame).setOrigin(0).setDepth(DEPTH.landmarks).setDisplaySize(l.width, l.height);
  }

  private addBuilding(b: Building): void {
    const c = centreOf(b);
    const body = this.add.image(b.x, b.y, b.tileset, b.frame).setOrigin(0).setDisplaySize(b.width, b.height).setDepth(DEPTH.buildings);
    const facesUp = b.kind === 'house' && b.frame >= FIRST_BACK_HOUSE;
    if (b.decorated) {
      this.add.sprite(b.x, b.y, 'house_decor').setOrigin(0).setDisplaySize(b.width, b.height).setDepth(DEPTH.buildings + 1).play({ key: facesUp ? 'twinkle_back' : 'twinkle', startFrame: b.id % 2 });
    }
    const glow = this.add.image(c.x, c.y + b.height * (facesUp ? 0 : 0.22), 'glow').setDisplaySize(b.width * 2.3, b.height * 1.9);
    glow.setDepth(DEPTH.glow).setTint(0xffb648).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const timer = this.add.image(c.x, b.y - 14, 'timer', 0).setDepth(DEPTH.markers).setVisible(false);
    this.buildingViews.set(b.id, { body, glow, timer });
  }

  private addCar(): void {
    const light = (tint: number) => this.add.image(0, 0, 'glow').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.glow).setScale(1.7).setVisible(false);
    this.carViews.push({ body: this.add.sprite(0, 0, 'police').setDepth(DEPTH.cars).setScale(0.72), red: light(0xff3040), blue: light(0x3d7bff) });
  }

  /** Swaps each snowman tile for a sprite that can move. */
  private addSnowmen(): void {
    this.thrownAt = this.model.snowmen.snowmen.map(() => -Infinity);
    this.snowmanViews = this.model.snowmen.snowmen.map(({ x, y }) => {
      const half = this.world.tileSize / 2;
      this.props.removeTileAtWorldXY(x, y);
      return this.add.image(x, y + half, 'snowman', SNOWMAN.still).setOrigin(0.5, 1).setDepth(DEPTH.landmarks + 1);
    });
  }

  private addSanta(): void {
    const { x, y } = this.model.santa;
    this.shadow = this.add.image(x, y, 'sleigh_shadow').setDepth(DEPTH.shadow).setAlpha(0.8);
    this.sleigh = this.add.sprite(x, y, 'sleigh').setDepth(DEPTH.santa).play('run');
    this.reticle = this.add.image(0, 0, 'reticle').setDepth(DEPTH.markers).setVisible(false);
    this.bell = this.add.sprite(0, 0, 'fx').setDepth(DEPTH.fx).setVisible(false);
    this.sparkles = this.add
      .particles(0, 0, 'fx', { frame: FX.sparkle, lifespan: 700, speed: { min: 10, max: 60 }, scale: { start: 0.3, end: 0 }, rotate: { min: 0, max: 90 }, frequency: 45, blendMode: 'ADD' })
      .setDepth(DEPTH.shadow + 1);
  }

  // ---------------------------------------------------------------- keeping up with the model

  private drawSanta(dt: number): void {
    const { santa } = this.model;
    const flying = santa.mode === 'flying';
    const follow = flying ? 1 : 1 - Math.exp(-dt / 70);
    // On a roof the sleigh sits level, just left of the chimney.
    const heading = flying ? santa.heading : 0;
    this.sleigh.x += (santa.x - 8 - this.sleigh.x) * follow + (flying ? 8 : 0);
    this.sleigh.y += (santa.y - (flying ? 0 : 12) - this.sleigh.y) * follow;
    this.sleigh.rotation = Phaser.Math.Angle.RotateTo(this.sleigh.rotation, heading, dt * 0.009);
    const height = this.shadow.getData('height') ?? 1;
    const lifted = Phaser.Math.Linear(height, flying ? 1 : 0, 1 - Math.exp(-dt / 110));
    this.shadow.setData('height', lifted);
    this.sleigh.setScale(0.8 + 0.2 * lifted);
    this.shadow.setPosition(this.sleigh.x + 6 + 34 * lifted, this.sleigh.y + 6 + 52 * lifted).setRotation(this.sleigh.rotation).setScale(this.sleigh.scale * (1 - 0.12 * lifted));

    const speed = Math.hypot(santa.vx, santa.vy);
    this.sleigh.anims.timeScale = flying ? 0.35 + speed / 400 : 0;
    this.sparkles.emitting = flying && speed > 120;
    this.sparkles.setPosition(this.sleigh.x - Math.cos(this.sleigh.rotation) * 95, this.sleigh.y - Math.sin(this.sleigh.rotation) * 95);
  }

  private drawCars(dt: number): void {
    const blink = Math.sin(this.time.now / 70);
    this.model.police.cars.forEach((car, i) => {
      const { body, red, blue } = this.carViews[i];
      body.setPosition(car.x, car.y);
      body.rotation = Phaser.Math.Angle.RotateTo(body.rotation, car.heading, dt * 0.012);
      const alert = car.mode === 'racing' || car.mode === 'searching';
      if (alert) body.play('siren', true);
      else body.stop().setFrame(POLICE_LIGHTS_OFF);
      const side = 14;
      const sx = Math.sin(body.rotation) * side;
      const sy = Math.cos(body.rotation) * side;
      red.setVisible(alert).setPosition(car.x + sx, car.y - sy).setAlpha(blink > 0 ? 0.9 : 0.15);
      blue.setVisible(alert).setPosition(car.x - sx, car.y + sy).setAlpha(blink > 0 ? 0.15 : 0.9);
    });
    sound.setSiren(this.model.status === 'playing' ? sirenFor(this.model.police.cars, this.model.santa) : null);
  }

  private drawSnowmen(): void {
    const now = this.time.now;
    this.model.snowmen.snowmen.forEach((snowman, i) => {
      const view = this.snowmanViews[i];
      const justThrew = now - this.thrownAt[i] < 260;
      const waving = Math.sin(now / 420 + i * 2) > 0.55;
      view.setFlipX(snowman.facing < 0);
      view.setFrame(justThrew ? SNOWMAN.throw : snowman.pose === 'windingUp' ? SNOWMAN.windUp : waving ? SNOWMAN.wave : SNOWMAN.still);
      view.setScale(1, snowman.pose === 'windingUp' ? 0.94 : 1 + 0.025 * Math.sin(now / 300 + i));
    });
    for (const { id, from, to, progress } of this.model.snowmen.snowballs) {
      let view = this.snowballViews.get(id);
      if (!view) {
        view = {
          shadow: this.add.image(0, 0, 'snowball', 0).setTint(0x1b2140).setAlpha(0.3).setDepth(DEPTH.cars + 1),
          ball: this.add.image(0, 0, 'snowball', 0).setDepth(DEPTH.markers - 1),
        };
        this.snowballViews.set(id, view);
      }
      const x = Phaser.Math.Linear(from.x, to.x, progress);
      const y = Phaser.Math.Linear(from.y, to.y, progress);
      const height = Phaser.Math.Linear(20, 6, progress) + 46 * Math.sin(Math.PI * progress);
      view.shadow.setPosition(x, y).setScale(0.75, 0.45);
      view.ball.setPosition(x, y - height);
    }
  }

  private drawBirds(): void {
    const { birds } = this.model.birds;
    const life = this.model.config.birdFlightMs;
    for (const bird of birds) {
      if (bird.ageMs <= 0) continue;
      let view = this.birdViews.get(bird.id);
      if (!view) {
        view = {
          shadow: this.add.image(0, 0, 'birds', bird.colour * BIRD_FRAMES + 1).setTint(0x1b2140).setDepth(DEPTH.birds - 1),
          body: this.add.sprite(0, 0, 'birds').setDepth(DEPTH.birds).play({ key: `flap${bird.colour}`, startFrame: bird.id % 2 }),
        };
        this.birdViews.set(bird.id, view);
      }
      const { body, shadow } = view;
      const left = Math.cos(bird.heading) < 0;
      const alpha = Math.min(1, bird.ageMs / 150, (life - bird.ageMs) / 900);
      const height = Math.min(1, bird.ageMs / 1500);
      const bob = 5 * Math.sin(bird.ageMs / 170 + bird.id);
      // The sprite is a side view, so it tilts with its climb instead of turning all the way round.
      const tilt = Math.sin(bird.heading) * 0.55 * (left ? -1 : 1);
      body.setPosition(bird.x, bird.y + bob).setFlipX(left).setRotation(tilt).setAlpha(alpha);
      shadow.setPosition(bird.x + 14 + 20 * height, bird.y + 20 + 55 * height).setFlipX(left).setRotation(tilt).setScale(0.85, 0.6).setAlpha(alpha * 0.3 * height);
    }
    const flying = new Set(birds.map((bird) => bird.id));
    for (const [id, { body, shadow }] of this.birdViews) {
      if (flying.has(id)) continue;
      body.destroy();
      shadow.destroy();
      this.birdViews.delete(id);
    }
  }

  private splat(ballId: number, at: { x: number; y: number }, carId: number | null): void {
    const view = this.snowballViews.get(ballId);
    view?.ball.destroy();
    view?.shadow.destroy();
    this.snowballViews.delete(ballId);
    const splat = this.add.sprite(at.x, at.y, 'snowball', 1).setDepth(DEPTH.cars + 2).play('splat');
    // Snow on a car rides along with it.
    const car = carId === null ? undefined : this.model.police.cars.find((c) => c.id === carId);
    const offset = car && { x: at.x - car.x, y: at.y - car.y };
    const follow = () => car && offset && splat.setPosition(car.x + offset.x, car.y + offset.y);
    this.events.on('update', follow);
    splat.once('animationcomplete', () => splat.destroy());
    splat.once('destroy', () => this.events.off('update', follow)); // also when the game restarts
  }

  private drawTimers(): void {
    for (const b of this.model.buildings) {
      const { timer, glow } = this.buildingViews.get(b.id)!;
      timer.setVisible(b.lightsOffIn !== null);
      if (b.lightsOffIn !== null) {
        const gone = 1 - b.lightsOffIn / this.model.config.lightsOffMs;
        timer.setFrame(Phaser.Math.Clamp(Math.floor(gone * TIMER_FRAMES), 0, TIMER_FRAMES - 1));
      }
      if (b.lightsOn) glow.setAlpha(0.6 + 0.06 * Math.sin(this.time.now / 160 + b.id));
    }
  }

  private drawReticle(): void {
    const target = this.model.landingTarget();
    this.reticle.setVisible(target !== null);
    if (!target) return;
    const c = centreOf(target);
    const pulse = 1.12 + 0.03 * Math.sin(this.time.now / 130);
    this.reticle.setPosition(c.x, c.y).setDisplaySize(target.width * pulse, target.height * pulse);
  }

  // ---------------------------------------------------------------- events

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'landed':
        sound.land();
        break;
      case 'tookOff':
        sound.takeOff();
        this.bell.setVisible(false);
        break;
      case 'alarm': {
        const b = this.model.building(event.buildingId);
        this.bell.setPosition(b.x + b.width - 4, b.y).setVisible(true).play('bell');
        this.cameras.main.shake(180, 0.004);
        sound.alarm();
        break;
      }
      case 'lightsOn':
      case 'lightsOff': {
        const b = this.model.building(event.buildingId);
        const view = this.buildingViews.get(b.id)!;
        view.body.setTexture(b.lightsOn ? `${b.tileset}_lit` : b.tileset, b.frame);
        view.glow.setAlpha(b.lightsOn ? 0.6 : 0);
        break;
      }
      case 'deliveryStarted':
        this.goDownChimney(this.model.building(event.buildingId));
        break;
      case 'delivered':
        this.markDelivered(this.model.building(event.buildingId));
        break;
      case 'searchStarted':
        sound.warning();
        break;
      case 'policeRacing':
        sound.warning();
        if (event.reason === 'lights') this.cameras.main.flash(250, 255, 200, 90);
        break;
      case 'arrested':
        this.showArrest(event.reason);
        break;
      case 'won':
        sound.stopMusic();
        sound.won();
        this.time.delayedCall(1300, () => this.hud.showEnd(true));
        break;
      case 'snowballThrown':
        this.thrownAt[event.snowman] = this.time.now;
        break;
      case 'snowballLanded':
        this.splat(event.ballId, event.at, event.carId);
        break;
      case 'policeCalledOff':
        break;
    }
  }

  /** Santa climbs out, drops down the chimney, and pops back up before the sleigh leaves. */
  private goDownChimney(house: Building): void {
    const scale = house.width / 128;
    const x = house.x + CHIMNEY.x * scale;
    const y = house.y + CHIMNEY.y * scale;
    const total = this.model.config.deliveryMs;
    this.sleigh.stop().setFrame(SLEIGH.empty);
    const santa = this.add.image(x - 46, y + 40, 'santa', SANTA.withSack).setOrigin(0.5, 0.95).setDepth(DEPTH.santa + 1).setScale(0.75);
    const fullHeight = 80;
    /** Hides the part of Santa that is already below the chimney's rim. */
    const sink = (depth: number) => santa.setCrop(0, 0, 64, fullHeight * (1 - depth)).setY(y + fullHeight * 0.75 * depth);
    const slide = { depth: 0 };
    this.tweens.chain({
      targets: santa,
      tweens: [
        { x, y, duration: total * 0.22, ease: 'Quad.out' },
        { targets: slide, depth: 1, duration: total * 0.2, ease: 'Quad.in', onStart: () => santa.setFrame(SANTA.inChimney), onUpdate: () => sink(slide.depth) },
        { targets: slide, depth: 0, delay: total * 0.18, duration: total * 0.18, ease: 'Back.out', onUpdate: () => sink(Math.max(0, slide.depth)) },
        { x: x - 46, y: y + 40, duration: total * 0.18, ease: 'Quad.inOut' },
      ],
    });
    this.time.delayedCall(total, () => santa.destroy());
  }

  private markDelivered(house: Building): void {
    this.sleigh.play('run');
    sound.delivered();
    const badge = this.add.image(house.x + 22, house.y + 26, 'fx', FX.delivered).setDepth(DEPTH.markers).setScale(0);
    this.tweens.add({ targets: badge, scale: 0.85, duration: 420, ease: 'Back.out' });
    this.sparkles.explode(14, house.x + house.width / 2, house.y + house.height / 2);
  }

  private showArrest(reason: AlertReason): void {
    sound.stopMusic();
    sound.lost();
    this.sleigh.stop().setFrame(SLEIGH.empty);
    const { x, y } = this.sleigh;
    const santa = this.add.image(x - 26, y + 58, 'santa', SANTA.caught).setDepth(DEPTH.fx).setScale(0);
    const officer = this.add.image(x + 34, y + 62, 'santa', SANTA.officer).setDepth(DEPTH.fx).setScale(0);
    this.tweens.add({ targets: [santa, officer], scale: 1.1, duration: 350, ease: 'Back.out', delay: this.tweens.stagger(180, {}) });
    this.cameras.main.zoomTo(this.cameras.main.zoom * 1.35, 900, 'Sine.easeInOut');
    this.time.delayedCall(1900, () => this.hud.showEnd(false, reason));
  }
}
