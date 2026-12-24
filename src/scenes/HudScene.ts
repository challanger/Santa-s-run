import Phaser from 'phaser';
import { BUTTON, DOT, FX, SANTA } from '../assets';
import { centreOf } from '../logic/buildings';
import type { AlertReason, Game } from '../logic/game';
import { sound } from '../sound';
import type { GameScene } from './GameScene';
import { label, panel, uiScale } from './ui';

const LOSS_TEXT: Record<AlertReason, string> = {
  lights: 'You landed on a house with its lights on. Somebody was awake!',
  overstay: 'The alarm rang for too long. Take off sooner next time.',
  loitering: 'You stayed in one place and the search party found you.',
};

/** Everything that stays put on screen: counter, minimap, warnings, touch controls, end card. */
export class HudScene extends Phaser.Scene {
  /** Steering from the on-screen stick, read by the game scene. */
  stick = { x: 0, y: 0 };

  private main!: GameScene;
  private u = 1;
  private ended: { won: boolean; reason?: AlertReason } | null = null;
  private stickPointer: number | null = null;
  private origin = new Phaser.Math.Vector2();

  private count!: Phaser.GameObjects.BitmapText;
  private clock!: Phaser.GameObjects.BitmapText;
  private notice!: Phaser.GameObjects.Container;
  private noticeText!: Phaser.GameObjects.BitmapText;
  private noticePanel!: Phaser.GameObjects.NineSlice;
  private noticeIcon!: Phaser.GameObjects.Image;
  private action!: Phaser.GameObjects.Image;
  private actionLabel!: Phaser.GameObjects.BitmapText;
  private base!: Phaser.GameObjects.Image;
  private knob!: Phaser.GameObjects.Image;
  private mapFrame = new Phaser.Geom.Rectangle();
  private houseDots = new Map<number, Phaser.GameObjects.Image>();
  private carDots: Phaser.GameObjects.Image[] = [];
  private santaDot!: Phaser.GameObjects.Image;

  constructor() {
    super('Hud');
  }

  private get model(): Game {
    return this.main.model;
  }

  create(): void {
    this.main = this.scene.get('Game') as GameScene;
    this.ended = null;
    this.stick = { x: 0, y: 0 };
    this.stickPointer = null;
    this.makeMinimapTexture();
    this.draw();

    this.input.on('pointerdown', this.stickDown, this);
    this.input.on('pointermove', this.stickMove, this);
    this.input.on('pointerup', this.stickUp, this);
    this.input.on('pointerupoutside', this.stickUp, this);
    const again = () => this.ended && this.playAgain();
    this.input.keyboard?.on('keydown-SPACE', again);
    this.input.keyboard?.on('keydown-ENTER', again);
    this.input.keyboard?.on('keydown-M', this.toggleSound, this);
    this.scale.on('resize', this.redraw, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.redraw, this));
  }

  showEnd(won: boolean, reason?: AlertReason): void {
    this.ended = { won, reason };
    this.redraw();
  }

  update(): void {
    if (this.ended) return;
    const { model } = this;
    this.count.setText(`${model.deliveriesDone} / ${model.deliveriesTotal}`);
    this.clock.setText(formatTime(model.playedMs));
    this.updateNotice();
    this.updateAction();
    this.updateMinimap();
  }

  // ---------------------------------------------------------------- layout

  private redraw(): void {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.houseDots.clear();
    this.carDots = [];
    this.releaseStick();
    this.draw();
  }

  private draw(): void {
    this.u = uiScale(this);
    if (this.ended) this.drawEnd(this.ended.won, this.ended.reason);
    else this.drawPlaying();
  }

  private drawPlaying(): void {
    const { width, height } = this.scale;
    const { u } = this;
    const pad = 10 * u;

    panel(this, 'panel', 132 * u, 62 * u).setOrigin(0).setPosition(pad, pad);
    this.add.image(pad + 28 * u, pad + 31 * u, 'fx', FX.delivered).setScale(0.62 * u);
    this.count = label(this, '', 21 * u).setOrigin(0, 0.5).setPosition(pad + 52 * u, pad + 21 * u);
    this.clock = label(this, '', 15 * u, 0xc9d8f5).setOrigin(0, 0.5).setPosition(pad + 52 * u, pad + 43 * u);

    const mapW = 150 * u;
    const mapH = (mapW * this.main.world.height) / this.main.world.width;
    this.mapFrame.setTo(width - pad - mapW - 7 * u, pad + 7 * u, mapW, mapH);
    panel(this, 'panel', mapW + 14 * u, mapH + 14 * u).setOrigin(1, 0).setPosition(width - pad, pad);
    this.add.image(this.mapFrame.x, this.mapFrame.y, 'minimap').setOrigin(0).setDisplaySize(mapW, mapH);
    for (const b of this.model.buildings) {
      const p = this.toMap(centreOf(b));
      const dot = this.add.image(p.x, p.y, 'dots', DOT.plain).setScale((b.decorated ? 0.4 : 0.26) * u);
      if (b.decorated) dot.setDepth(1);
      this.houseDots.set(b.id, dot);
    }
    this.carDots = this.model.police.cars.map(() => this.add.image(0, 0, 'dots', DOT.patrol).setScale(0.55 * u).setDepth(2));
    this.santaDot = this.add.image(0, 0, 'dots', DOT.santa).setScale(0.68 * u).setDepth(3);

    const mute = this.add.image(pad, pad + 70 * u, 'sound', sound.muted ? 1 : 0).setOrigin(0).setScale(0.52 * u).setInteractive({ useHandCursor: true });
    mute.setName('mute').on('pointerdown', (_p: unknown, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      this.toggleSound();
    });

    this.noticePanel = panel(this, 'panel', 100, 44 * u);
    this.noticeIcon = this.add.image(0, 0, 'fx', FX.warning).setScale(0.5 * u);
    this.noticeText = label(this, '', 16 * u).setOrigin(0, 0.5);
    this.notice = this.add.container(width / 2, 0, [this.noticePanel, this.noticeIcon, this.noticeText]).setVisible(false);

    this.action = this.add.image(width - 68 * u, height - 74 * u, 'buttons', BUTTON.nothing).setScale(0.62 * u).setInteractive({ useHandCursor: true });
    this.action.on('pointerdown', (_p: unknown, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      this.main.pressAction();
    });
    this.actionLabel = label(this, '', 14 * u).setPosition(this.action.x, this.action.y + 56 * u);

    this.base = this.add.image(0, 0, 'stick_base').setScale(0.6 * u);
    this.knob = this.add.image(0, 0, 'stick_knob').setScale(0.55 * u);
    this.restStick();
  }

  private updateNotice(): void {
    const { model, u } = this;
    const { raid, loiter, santa, config } = model;
    let text = '';
    let icon: number = FX.warning;
    if (raid === 'lights') [text, icon] = ['Caught! Police on the way', FX.bellLeft];
    else if (raid === 'overstay') [text, icon] = ['Police coming, take off!', FX.bellLeft];
    else if (raid === 'loitering') [text, icon] = ['They found you, fly!', FX.warning];
    else if (loiter.phase === 'searching') {
      const left = Math.max(0, config.searchAfterMs + config.foundAfterMs - loiter.elapsedMs);
      [text, icon] = [`Police searching, move on! ${Math.ceil(left / 1000)}`, FX.search];
    } else if (santa.mode === 'landed' && model.building(santa.buildingId!).lightsOn) {
      [text, icon] = [`Alarm! Leave in ${Math.max(1, Math.ceil((config.alarmStayMs - santa.modeMs) / 1000))}`, FX.bellLeft];
    } else if (model.playedMs === 0) [text, icon] = ['Find dark houses with decorations', FX.delivered];

    this.notice.setVisible(text !== '');
    if (!text) return;
    this.noticeText.setText(text);
    this.noticeIcon.setFrame(icon);
    const inner = this.noticeText.width + 36 * u;
    const y = Math.max(this.mapFrame.bottom + 40 * u, 0);
    const room = this.scale.width - 2 * (this.mapFrame.width + 30 * u);
    this.notice.setPosition(this.scale.width / 2, room > inner + 40 * u ? 34 * u : Math.max(y, 122 * u));
    this.noticePanel.setSize(inner + 26 * u, 44 * u);
    this.noticeIcon.setPosition(-inner / 2 + 12 * u, 0);
    this.noticeText.setPosition(-inner / 2 + 34 * u, 0);
    const urgent = raid !== null || icon !== FX.delivered;
    this.noticePanel.setTint(urgent && Math.sin(this.time.now / 120) > 0 ? 0xff9aa2 : 0xffffff);
  }

  private updateAction(): void {
    const { santa } = this.model;
    const canLand = this.model.landingTarget() !== null;
    const canLeave = santa.mode === 'landed';
    this.action.setFrame(canLeave ? BUTTON.takeOff : canLand ? BUTTON.land : BUTTON.nothing).setAlpha(canLand || canLeave ? 1 : 0.45);
    this.actionLabel.setText(canLeave ? 'Take off' : canLand ? 'Land' : '');
  }

  // ---------------------------------------------------------------- minimap

  private makeMinimapTexture(): void {
    if (this.textures.exists('minimap')) this.textures.remove('minimap');
    const { world } = this.main;
    const { cols, rows, tileSize } = world.roads;
    const texture = this.textures.createCanvas('minimap', cols, rows)!;
    const ctx = texture.context;
    ctx.fillStyle = '#4a7d86';
    ctx.fillRect(0, 0, cols, rows);
    ctx.fillStyle = '#a9bbe4';
    for (const t of world.towns) ctx.fillRect(t.x / tileSize - 1, t.y / tileSize - 1, t.width / tileSize + 2, t.height / tileSize + 2);
    ctx.fillStyle = '#232a52';
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) if (world.roads.isRoad({ col, row })) ctx.fillRect(col, row, 1, 1);
    texture.refresh();
  }

  private toMap(p: { x: number; y: number }): { x: number; y: number } {
    const { world } = this.main;
    return { x: this.mapFrame.x + (p.x / world.width) * this.mapFrame.width, y: this.mapFrame.y + (p.y / world.height) * this.mapFrame.height };
  }

  private updateMinimap(): void {
    const { model } = this;
    for (const b of model.buildings) {
      const frame = b.delivered ? DOT.done : b.decorated ? DOT.todo : DOT.plain;
      this.houseDots.get(b.id)!.setFrame(frame);
    }
    model.police.cars.forEach((car, i) => {
      const p = this.toMap(car);
      const alert = car.mode === 'racing' || car.mode === 'searching';
      this.carDots[i].setPosition(p.x, p.y).setFrame(alert ? DOT.police : DOT.patrol).setAlpha(alert && Math.sin(this.time.now / 80) < 0 ? 0.3 : 1);
    });
    const p = this.toMap(model.santa);
    this.santaDot.setPosition(p.x, p.y);
  }

  // ---------------------------------------------------------------- stick

  private restStick(): void {
    const touch = this.sys.game.device.input.touch;
    const x = 82 * this.u;
    const y = this.scale.height - 88 * this.u;
    this.base.setPosition(x, y).setAlpha(0.45).setVisible(touch);
    this.knob.setPosition(x, y).setAlpha(0.45).setVisible(touch);
  }

  private stickDown(pointer: Phaser.Input.Pointer): void {
    sound.unlock();
    if (this.ended || this.stickPointer !== null) return;
    this.stickPointer = pointer.id;
    this.origin.set(pointer.x, pointer.y);
    this.base.setPosition(pointer.x, pointer.y).setAlpha(0.8).setVisible(true);
    this.knob.setPosition(pointer.x, pointer.y).setAlpha(1).setVisible(true);
  }

  private stickMove(pointer: Phaser.Input.Pointer): void {
    if (this.ended || pointer.id !== this.stickPointer) return;
    const reach = 46 * this.u;
    const pull = new Phaser.Math.Vector2(pointer.x - this.origin.x, pointer.y - this.origin.y).limit(reach);
    this.knob.setPosition(this.origin.x + pull.x, this.origin.y + pull.y);
    this.stick = { x: pull.x / reach, y: pull.y / reach };
  }

  private stickUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.stickPointer) return;
    this.releaseStick();
    if (!this.ended) this.restStick();
  }

  private releaseStick(): void {
    this.stickPointer = null;
    this.stick = { x: 0, y: 0 };
  }

  private toggleSound(): void {
    sound.unlock();
    const muted = sound.toggleMute();
    (this.children.getByName('mute') as Phaser.GameObjects.Image | null)?.setFrame(muted ? 1 : 0);
  }

  // ---------------------------------------------------------------- the end

  private drawEnd(won: boolean, reason?: AlertReason): void {
    const { width, height } = this.scale;
    const { u, model } = this;
    this.add.image(0, 0, 'pixel').setOrigin(0).setDisplaySize(width, height).setTint(0x10152e).setAlpha(0.72);
    if (won) {
      this.add.particles(0, 0, 'fx', { frame: FX.sparkle, x: { min: 0, max: width }, y: { min: 0, max: height }, lifespan: 1400, scale: { start: 0, end: 0.6 * u }, alpha: { start: 1, end: 0 }, frequency: 90 });
    }
    const w = Math.min(350 * u, width * 0.92);
    const h = 330 * u;
    const x = width / 2;
    const y = height / 2;
    const top = y - h / 2;
    panel(this, 'panel', w, h).setPosition(x, y);
    const portrait = this.add.image(x - (won ? 0 : 34 * u), top + 58 * u, 'santa', won ? SANTA.withSack : SANTA.caught).setScale(1.1 * u);
    if (!won) this.add.image(x + 38 * u, top + 60 * u, 'santa', SANTA.officer).setScale(1.1 * u);
    this.tweens.add({ targets: portrait, y: '-=6', duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    label(this, won ? 'Merry Christmas!' : 'Santa is arrested', 30 * u, won ? 0xffe08a : 0xff8b95).setPosition(x, top + 128 * u);
    const text = won ? 'Every decorated house has its presents.' : LOSS_TEXT[reason ?? 'lights'];
    label(this, text, 16 * u).setMaxWidth(w - 44 * u).setCenterAlign().setPosition(x, top + 172 * u);
    label(this, `${model.deliveriesDone} of ${model.deliveriesTotal} houses in ${formatTime(model.playedMs)}`, 18 * u, 0xc9d8f5).setPosition(x, top + 220 * u);
    const button = panel(this, 'button', 190 * u, 58 * u).setPosition(x, top + 278 * u).setInteractive({ useHandCursor: true });
    label(this, won ? 'Fly again' : 'Try again', 23 * u).setPosition(x, button.y - 2 * u);
    button.on('pointerup', this.playAgain, this);
  }

  private playAgain(): void {
    this.scene.stop();
    this.scene.get('Game').scene.restart();
  }
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
