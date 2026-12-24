import Phaser from 'phaser';
import { BIRD_COLOURS } from '../logic/birds';
import { BIRD_FRAMES, FONT, FX, IMAGES, MAP, SHEETS, SLEIGH } from '../assets';

/** Loads everything, with the sleigh flying across as the progress bar. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.setPath('assets');
    for (const [key, [frameWidth, frameHeight]] of Object.entries(SHEETS)) {
      this.load.spritesheet(key, `sprites/${key}.png`, { frameWidth, frameHeight });
    }
    for (const key of IMAGES) this.load.image(key, `sprites/${key}.png`);
    this.load.bitmapFont(FONT, `fonts/${FONT}.png`, `fonts/${FONT}.xml`);
    this.load.tilemapTiledJSON(MAP, `maps/${MAP}.json`);

    this.load.once('filecomplete-spritesheet-sleigh', () => {
      const sleigh = this.add.sprite(0, this.scale.height / 2, 'sleigh', SLEIGH.firstRun);
      const move = (progress: number) => sleigh.setX(this.scale.width * (0.15 + 0.7 * progress));
      move(this.load.progress);
      this.load.on('progress', move);
    });
  }

  create(): void {
    this.anims.create({ key: 'run', frames: this.anims.generateFrameNumbers('sleigh', { start: SLEIGH.firstRun, end: SLEIGH.lastRun }), frameRate: 10, repeat: -1 });
    this.anims.create({ key: 'twinkle', frames: this.anims.generateFrameNumbers('house_decor', { start: 0, end: 1 }), frameRate: 2, repeat: -1 });
    this.anims.create({ key: 'twinkle_back', frames: this.anims.generateFrameNumbers('house_decor', { start: 2, end: 3 }), frameRate: 2, repeat: -1 });
    this.anims.create({ key: 'splat', frames: this.anims.generateFrameNumbers('snowball', { start: 1, end: 3 }), frameRate: 9, hideOnComplete: true });
    for (let colour = 0; colour < BIRD_COLOURS; colour++) {
      const start = colour * BIRD_FRAMES;
      this.anims.create({ key: `flap${colour}`, frames: this.anims.generateFrameNumbers('birds', { start, end: start + BIRD_FRAMES - 1 }), frameRate: 16, yoyo: true, repeat: -1 });
    }
    this.anims.create({ key: 'siren', frames: this.anims.generateFrameNumbers('police', { start: 0, end: 1 }), frameRate: 7, repeat: -1 });
    this.anims.create({ key: 'bell', frames: this.anims.generateFrameNumbers('fx', { frames: [FX.bellLeft, FX.bellRight] }), frameRate: 9, repeat: -1 });
    this.scene.start('Title');
  }
}
