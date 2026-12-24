/**
 * The background music as plain data, and the rules for the police siren.
 * Playing them is up to src/sound.ts and src/music.ts.
 *
 * All three carols are in the public domain: "Deck the Halls" (traditional
 * Welsh melody), "Jingle Bells" (J. Pierpont, 1857) and "Silent Night"
 * (F. X. Gruber, 1818). The arrangements were written for this game.
 */
import type { PoliceCar } from './police';
import type { Point } from './types';

export interface Song {
  title: string;
  beatsPerBar: number;
  beatsPerMinute: number;
  /** Sleigh bells on every beat. Left out of the quiet song. */
  bells: boolean;
  /** One string per bar: notes as pitch:beats, such as "F#4:0.5". */
  melody: string[];
  /** One entry per bar, with one chord, or two that share the bar. */
  chords: string[];
}

const DECK_OPENING = ['G4:1.5 F4:0.5 E4:1 D4:1', 'C4:1 D4:1 E4:1 C4:1'];
const DECK_ANSWER = ['D4:0.5 E4:0.5 F4:0.5 D4:0.5 E4:1.5 D4:0.5', 'C4:1 B3:1 C4:2'];
const JINGLE_OPENING = ['E4:1 E4:1 E4:2', 'E4:1 E4:1 E4:2', 'E4:1 G4:1 C4:1.5 D4:0.5', 'E4:4', 'F4:1 F4:1 F4:1.5 F4:0.5', 'F4:1 E4:1 E4:1 E4:0.5 E4:0.5'];

export const SONGS: readonly Song[] = [
  {
    title: 'Deck the Halls',
    beatsPerBar: 4,
    beatsPerMinute: 132,
    bells: true,
    melody: [
      ...DECK_OPENING, ...DECK_ANSWER, ...DECK_OPENING, ...DECK_ANSWER,
      'D4:1.5 E4:0.5 F4:1 D4:1', 'E4:1.5 F4:0.5 G4:1 D4:1', 'E4:0.5 F#4:0.5 G4:1 A4:0.5 B4:0.5 C5:1', 'B4:1 A4:1 G4:2',
      ...DECK_OPENING, 'A4:0.5 A4:0.5 A4:0.5 A4:0.5 G4:1.5 F4:0.5', 'E4:1 D4:1 C4:2',
    ],
    chords: ['C', 'C', 'G C', 'G C', 'C', 'C', 'G C', 'G C', 'G', 'C G', 'G C', 'D G', 'C', 'C', 'F C', 'G C'],
  },
  {
    title: 'Jingle Bells',
    beatsPerBar: 4,
    beatsPerMinute: 138,
    bells: true,
    melody: [...JINGLE_OPENING, 'E4:1 D4:1 D4:1 E4:1', 'D4:2 G4:2', ...JINGLE_OPENING, 'G4:1 G4:1 F4:1 D4:1', 'C4:4'],
    chords: ['C', 'C', 'C', 'C', 'F', 'C', 'D', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G', 'C'],
  },
  {
    title: 'Silent Night',
    beatsPerBar: 3,
    beatsPerMinute: 100,
    bells: false,
    melody: [
      'G4:1.5 A4:0.5 G4:1', 'E4:3', 'G4:1.5 A4:0.5 G4:1', 'E4:3', 'D5:2 D5:1', 'B4:3', 'C5:2 C5:1', 'G4:3',
      'A4:2 A4:1', 'C5:1.5 B4:0.5 A4:1', 'G4:1.5 A4:0.5 G4:1', 'E4:3', 'A4:2 A4:1', 'C5:1.5 B4:0.5 A4:1', 'G4:1.5 A4:0.5 G4:1', 'E4:3',
      'D5:2 D5:1', 'F5:1.5 D5:0.5 B4:1', 'C5:3', 'E5:3', 'C5:1 G4:1 E4:1', 'G4:1.5 F4:0.5 D4:1', 'C4:3', 'C4:3',
    ],
    chords: ['C', 'C', 'C', 'C', 'G', 'G', 'C', 'C', 'F', 'F', 'C', 'C', 'F', 'F', 'C', 'C', 'G', 'G', 'C', 'C', 'C', 'G', 'C', 'C'],
  },
];

export type Part = 'melody' | 'chord' | 'bass' | 'bells';

export interface Note {
  part: Part;
  /** Beats from the start of the song. */
  at: number;
  beats: number;
  /** MIDI note number; 60 is middle C. Meaningless for bells. */
  pitch: number;
}

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pitchOf(name: string): number {
  const match = /^([A-G])(#?)(\d)$/.exec(name);
  if (!match) throw new Error(`Unknown note "${name}"`);
  return 12 * (Number(match[3]) + 1) + SEMITONES[match[1]] + (match[2] ? 1 : 0);
}

export function frequencyOf(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12);
}

export function songBeats(song: Song): number {
  return song.melody.length * song.beatsPerBar;
}

/** Every note of a song in order: the tune, a bass and plucked chords under it, and sleigh bells. */
export function arrange(song: Song): Note[] {
  const notes: Note[] = [];
  song.melody.forEach((bar, index) => {
    const start = index * song.beatsPerBar;
    let at = start;
    for (const token of bar.split(' ')) {
      const [name, beats] = token.split(':');
      notes.push({ part: 'melody', at, beats: Number(beats), pitch: pitchOf(name) + 12 }); // an octave up, like a music box
      at += Number(beats);
    }

    const chords = song.chords[index].split(' ');
    const share = song.beatsPerBar / chords.length;
    for (let beat = 0; beat < song.beatsPerBar; beat++) {
      const root = pitchOf(`${chords[Math.floor(beat / share)]}3`);
      const strong = beat === 0 || (song.beatsPerBar === 4 && beat === 2);
      if (strong) notes.push({ part: 'bass', at: start + beat, beats: 1.5, pitch: root - 12 });
      else for (const step of [0, 4, 7]) notes.push({ part: 'chord', at: start + beat, beats: 0.8, pitch: root + step + 12 });
      if (song.bells) for (const half of [0, 0.5]) notes.push({ part: 'bells', at: start + beat + half, beats: 0.25, pitch: 0 });
    }
  });
  return notes.sort((a, b) => a.at - b.at);
}

export interface Siren {
  /** wail: slow, for a search. yelp: fast, for cars racing to Santa. */
  sound: 'wail' | 'yelp';
  /** 0 to 1, louder when the car is closer to Santa. */
  volume: number;
}

/** Beyond this distance the siren no longer gets quieter. */
const SIREN_FAR = 2600;
const SIREN_QUIETEST = 0.35;

/** What the siren should sound like now, or null when every car is off duty. */
export function sirenFor(cars: readonly Readonly<PoliceCar>[], listener: Point): Siren | null {
  const active = cars.filter((car) => car.mode === 'racing' || car.mode === 'searching');
  if (active.length === 0) return null;
  const nearest = Math.min(...active.map((car) => Math.hypot(car.x - listener.x, car.y - listener.y)));
  return {
    sound: active.some((car) => car.mode === 'racing') ? 'yelp' : 'wail',
    volume: 1 - (1 - SIREN_QUIETEST) * Math.min(1, nearest / SIREN_FAR),
  };
}
