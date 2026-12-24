/** Texture keys and the frame numbers inside each sheet. Mirrors tools/make_sprites.py. */
export const SHEETS = {
  houses: [128, 128],
  houses_lit: [128, 128],
  house_decor: [128, 128],
  civic: [192, 192],
  civic_lit: [192, 192],
  landmarks: [256, 256],
  trees: [128, 128],
  sleigh: [208, 88],
  santa: [64, 80],
  police: [96, 56],
  fx: [64, 64],
  timer: [48, 48],
  buttons: [160, 160],
  sound: [80, 80],
  snowman: [64, 64],
  snowball: [48, 48],
  birds: [40, 40],
  dots: [16, 16],
} as const;

export const IMAGES = ['tiles', 'props', 'sleigh_shadow', 'glow', 'reticle', 'stick_base', 'stick_knob', 'panel', 'button', 'pixel', 'logo'] as const;

export const FX = { delivered: 0, bellLeft: 1, bellRight: 2, warning: 3, search: 4, sparkle: 5, snow: 6 } as const;
export const SANTA = { standing: 0, withSack: 1, inChimney: 2, caught: 3, officer: 4 } as const;
export const SLEIGH = { firstRun: 0, lastRun: 3, empty: 4 } as const;
/** Wing positions in one row of the birds sheet: up, level, down. */
export const BIRD_FRAMES = 3;
export const SNOWMAN = { still: 0, wave: 1, windUp: 2, throw: 3 } as const;
export const BUTTON = { land: 0, takeOff: 1, nothing: 2 } as const;
export const DOT = { todo: 0, done: 1, police: 2, plain: 3, santa: 4, patrol: 5 } as const;
/** The street lamp in the props sheet, which gets a soft glow. */
export const LAMP_FRAME = 1;
export const TIMER_FRAMES = 12;

/** Houses from this frame on face up the screen, so they need the matching decorations. */
export const FIRST_BACK_HOUSE = 6;
/** The police car with its light bar off. */
export const POLICE_LIGHTS_OFF = 2;

export const FONT = 'fredoka';
export const MAP = 'santas-run';

/** Where the chimney opening sits inside a house sprite. */
export const CHIMNEY = { x: 95, y: 15 };
