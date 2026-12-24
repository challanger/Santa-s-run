import type { PoliceCar, PoliceMode } from '../src/logic/police';
import { arrange, frequencyOf, pitchOf, sirenFor, songBeats, SONGS } from '../src/logic/soundtrack';

describe('notes', () => {
  it('turns names into pitches and frequencies', () => {
    expect(pitchOf('C4')).toBe(60);
    expect(pitchOf('F#4')).toBe(66);
    expect(frequencyOf(pitchOf('A4'))).toBe(440);
    expect(frequencyOf(pitchOf('A5'))).toBeCloseTo(880);
    expect(() => pitchOf('H2')).toThrow('Unknown note "H2"');
  });
});

describe.each(SONGS.map((song) => [song.title, song] as const))('%s', (_, song) => {
  const notes = arrange(song);

  it('has bars of the right length and chords for each', () => {
    for (const bar of song.melody) {
      const beats = bar.split(' ').reduce((sum, token) => sum + Number(token.split(':')[1]), 0);
      expect(`${bar} = ${beats}`).toBe(`${bar} = ${song.beatsPerBar}`);
    }
    expect(song.chords).toHaveLength(song.melody.length);
  });

  it('has an unbroken tune in order, within the song', () => {
    const tune = notes.filter((note) => note.part === 'melody');
    let at = 0;
    for (const note of tune) {
      expect(note.at).toBeCloseTo(at);
      at += note.beats;
    }
    expect(at).toBe(songBeats(song));
    expect(notes.map((note) => note.at)).toEqual(notes.map((note) => note.at).sort((a, b) => a - b));
  });

  it('keeps the bass below the chords, and the tune on top', () => {
    const range = (part: string) => notes.filter((note) => note.part === part).map((note) => note.pitch);
    expect(Math.max(...range('bass'))).toBeLessThan(Math.min(...range('chord')));
    expect(Math.min(...range('melody'))).toBeGreaterThanOrEqual(pitchOf('B4'));
    expect(notes.some((note) => note.part === 'bells')).toBe(song.bells);
  });
});

describe('sirenFor', () => {
  const car = (mode: PoliceMode, x: number): PoliceCar => ({ id: x, x, y: 0, mode, heading: 0, home: { col: 0, row: 0 }, path: [], cameFrom: null });
  const santa = { x: 0, y: 0 };

  it('is silent while the police patrol or drive home', () => {
    expect(sirenFor([], santa)).toBeNull();
    expect(sirenFor([car('patrolling', 10), car('returning', 20)], santa)).toBeNull();
  });

  it('wails during a search and yelps when any car races', () => {
    expect(sirenFor([car('searching', 10), car('patrolling', 5)], santa)?.sound).toBe('wail');
    expect(sirenFor([car('searching', 10), car('racing', 900)], santa)?.sound).toBe('yelp');
  });

  it('gets louder as the nearest active car comes closer, but is always heard', () => {
    const volume = (x: number) => sirenFor([car('racing', x), car('racing', 9000), car('patrolling', 0)], santa)!.volume;
    expect(volume(0)).toBe(1);
    expect(volume(500)).toBeGreaterThan(volume(1500));
    expect(volume(9000)).toBeCloseTo(0.35);
  });
});
