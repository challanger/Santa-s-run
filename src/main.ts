import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { TitleScene } from './scenes/TitleScene';

const parent = document.getElementById('game')!;
/** The canvas is drawn at the screen's real resolution, up to 3x, so sprites stay sharp on phones. */
const density = () => Math.min(3, window.devicePixelRatio || 1);
const size = () => ({ width: Math.max(1, Math.round(parent.clientWidth * density())), height: Math.max(1, Math.round(parent.clientHeight * density())) });

const game = new Phaser.Game({
  type: Phaser.WEBGL,
  parent,
  ...size(),
  backgroundColor: '#1b2140',
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / density() },
  input: { activePointers: 3 },
  audio: { noAudio: true }, // sound effects are synthesised in sound.ts
  scene: [BootScene, TitleScene, GameScene, HudScene],
});

const fit = () => {
  const { width, height } = size();
  game.scale.setZoom(1 / density());
  game.scale.resize(width, height);
};
new ResizeObserver(fit).observe(parent);

if (import.meta.env.DEV) Object.assign(window, { game });
