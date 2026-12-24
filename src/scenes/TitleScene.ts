import Phaser from 'phaser';
import { FX, SANTA } from '../assets';
import { sound } from '../sound';
import { label, panel, uiScale } from './ui';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    this.draw();
    this.scale.on('resize', this.redraw, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.redraw, this));
    this.input.keyboard?.on('keydown-SPACE', this.start, this);
    this.input.keyboard?.on('keydown-ENTER', this.start, this);
  }

  private start(): void {
    sound.unlock();
    this.scene.start('Game');
  }

  private redraw(): void {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.draw();
  }

  private draw(): void {
    const { width, height } = this.scale;
    const u = uiScale(this);
    const wide = width > height * 1.15;

    this.add.image(0, 0, 'pixel').setOrigin(0).setDisplaySize(width, height).setTint(0x27315f);
    this.add.image(width * 0.5, height * 0.2, 'glow').setDisplaySize(width * 1.6, height * 1.1).setTint(0x5b78d6).setAlpha(0.6);

    // a sleeping street along the bottom of the screen
    const s = u * (wide ? 0.55 : 0.7);
    const ground = height - 34 * u;
    this.add.image(0, height, 'pixel').setOrigin(0, 1).setDisplaySize(width, 62 * u).setTint(0x8ea3d2);
    for (let x = 0, i = 0; x < width + 100 * s; x += 158 * s, i++) {
      this.add.image(x + 80 * s, ground - 26 * s, 'trees', i % 3).setOrigin(0.5, 1).setScale(s * 0.9).setTint(0x8fa4d8);
      const lit = i % 4 === 2;
      this.add.image(x, ground, lit ? 'houses_lit' : 'houses', i % 6).setOrigin(0, 1).setScale(s);
      if (lit) this.add.image(x + 64 * s, ground - 28 * s, 'glow').setScale(1.7 * s, 1.1 * s).setTint(0xffc45c).setBlendMode('ADD').setAlpha(0.7);
      else this.add.sprite(x, ground, 'house_decor').setOrigin(0, 1).setScale(s).play({ key: 'twinkle', startFrame: i % 2 });
    }
    this.add.particles(0, 0, 'fx', {
      frame: FX.snow, x: { min: 0, max: width }, y: -10, lifespan: 14000, speedY: { min: height / 14, max: height / 9 }, speedX: { min: -14 * u, max: 14 * u },
      scale: { min: 0.04 * u, max: 0.13 * u }, alpha: { min: 0.4, max: 0.9 }, frequency: 110, advance: 12000,
    });

    const column = wide ? width * 0.27 : width / 2;
    const logo = this.add.image(column, height * (wide ? 0.21 : 0.14), 'logo');
    logo.setScale(Math.min((wide ? width * 0.48 : width * 0.94) / logo.width, 0.42 * u));
    const sleigh = this.add.sprite(column, logo.y + 72 * u, 'sleigh').setScale(0.62 * u).play('run');
    this.tweens.add({ targets: sleigh, x: { from: column - 30 * u, to: column + 30 * u }, y: '-=8', duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    const rules: [string, string, number, string][] = [
      ['Dark and decorated', 'Land here to deliver presents.', 0, 'houses'],
      ['No decorations', 'Sets off an alarm. Leave fast!', 1, 'houses'],
      ['Lights on', 'Never land here. Police!', 2, 'houses_lit'],
      ['Keep moving', 'Stay in one place and they find you.', 0, 'police'],
    ];
    const cardW = Math.min(360 * u, width * (wide ? 0.46 : 0.92));
    const rowH = 56 * u;
    const cardH = rowH * rules.length + 16 * u;
    const cardX = wide ? width * 0.73 : width / 2;
    const cardY = wide ? height * 0.42 : height * 0.47;
    panel(this, 'panel', cardW, cardH).setPosition(cardX, cardY);
    rules.forEach(([title, text, frame, sheet], i) => {
      const y = cardY - cardH / 2 + 8 * u + rowH * (i + 0.5);
      const iconX = cardX - cardW / 2 + 42 * u;
      this.add.image(iconX, y, sheet, frame).setScale((sheet === 'police' ? 0.52 : 0.4) * u);
      if (i === 0) this.add.sprite(iconX, y, 'house_decor').setScale(0.4 * u).play('twinkle');
      if (i === 2) this.add.image(iconX, y + 8 * u, 'glow').setScale(0.6 * u).setTint(0xffc45c).setBlendMode('ADD').setAlpha(0.7);
      label(this, title, 17 * u, 0xffe08a).setOrigin(0, 0.5).setPosition(iconX + 40 * u, y - 10 * u);
      label(this, text, 14 * u).setOrigin(0, 0.5).setPosition(iconX + 40 * u, y + 10 * u);
    });

    const buttonY = wide ? height * 0.56 : Math.min(cardY + cardH / 2 + 50 * u, ground - 60 * u);
    const button = panel(this, 'button', 190 * u, 58 * u).setPosition(column, buttonY).setInteractive({ useHandCursor: true });
    const text = label(this, 'Fly tonight', 24 * u).setPosition(column, buttonY - 2 * u);
    button.on('pointerup', this.start, this);
    this.tweens.add({ targets: [button, text], scale: 1.04, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const touch = this.sys.game.device.input.touch;
    const help = touch ? 'Drag to steer, tap the round button to land' : 'WASD or arrows to fly, Space to land and take off';
    label(this, help, 13 * u, 0xdbe7ff).setMaxWidth(wide ? width * 0.46 : width * 0.92).setCenterAlign().setPosition(column, buttonY + 48 * u);
    this.add.image(column - 125 * u, buttonY, 'santa', SANTA.withSack).setScale(0.8 * u);
  }
}
