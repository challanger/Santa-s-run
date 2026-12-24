import type Phaser from 'phaser';
import { FONT } from '../assets';

/** Interface scale: how many canvas pixels one layout unit takes. A phone is about 400 units wide. */
export function uiScale(scene: Phaser.Scene): number {
  const { width, height } = scene.scale;
  return Math.min(width / 400, height / 400, Math.max(1, Math.min(3, window.devicePixelRatio || 1)) * 1.35);
}

export function label(scene: Phaser.Scene, text: string, size: number, tint = 0xffffff): Phaser.GameObjects.BitmapText {
  return scene.add.bitmapText(0, 0, FONT, text, size).setOrigin(0.5).setTint(tint);
}

/** A nine-sliced sprite, so corners keep their shape at any size. */
export function panel(scene: Phaser.Scene, key: 'panel' | 'button', width: number, height: number): Phaser.GameObjects.NineSlice {
  return scene.add.nineslice(0, 0, key, undefined, width, height, 28, 28, 28, 32);
}
