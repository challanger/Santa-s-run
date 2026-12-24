import { arrange, frequencyOf, songBeats, SONGS, type Note, type Song } from './logic/soundtrack';

/** Seconds of music handed to the browser in advance, so a busy frame never causes a gap. */
const AHEAD = 0.6;
/** Loud enough for a phone speaker, still under the sound effects. */
const VOLUME = 1.7;
const PAUSE_BETWEEN_SONGS = 1.6;

/** Plays the carols one after another, on a synthesised music box, until stopped. */
export class Music {
  private readonly out: GainNode;
  private readonly noise: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | null = null;
  private song: Song = SONGS[0];
  private notes: Note[] = [];
  private songIndex = -1;
  private noteIndex = 0;
  private songStart = 0;

  constructor(
    private readonly context: BaseAudioContext,
    destination: AudioNode,
  ) {
    this.out = context.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);
    this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.1), context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  /** Starts from the first song. Does nothing while already playing. */
  start(): void {
    if (this.timer !== null) return;
    this.songIndex = -1;
    this.nextSong(this.context.currentTime + 0.15);
    this.setVolume(1, 0.3);
    this.timer = setInterval(() => this.schedule(this.context.currentTime + AHEAD), 150);
    this.schedule(this.context.currentTime + AHEAD);
  }

  stop(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
    this.setVolume(0, 0.15);
  }

  /** Steps back while a siren is on. */
  duck(ducked: boolean): void {
    if (this.timer !== null) this.setVolume(ducked ? 0.45 : 1, 0.4);
  }

  /** Queues every note that starts before the given time. */
  schedule(until: number): void {
    for (;;) {
      const beat = 60 / this.song.beatsPerMinute;
      const note = this.notes[this.noteIndex];
      if (!note) {
        const end = this.songStart + songBeats(this.song) * beat + PAUSE_BETWEEN_SONGS;
        if (end > until) return;
        this.nextSong(Math.max(end, this.context.currentTime));
        continue;
      }
      const at = this.songStart + note.at * beat;
      if (at > until) return;
      this.noteIndex++;
      if (at >= this.context.currentTime) this.play(note, at, note.beats * beat);
    }
  }

  private nextSong(at: number): void {
    this.songIndex = (this.songIndex + 1) % SONGS.length;
    this.song = SONGS[this.songIndex];
    this.notes = arrange(this.song);
    this.noteIndex = 0;
    this.songStart = at;
  }

  private setVolume(volume: number, seconds: number): void {
    this.out.gain.setTargetAtTime(volume * VOLUME, this.context.currentTime, seconds);
  }

  private play(note: Note, at: number, length: number): void {
    const frequency = frequencyOf(note.pitch);
    switch (note.part) {
      case 'melody': // a bright strike over a ringing tone
        this.pluck('triangle', frequency, at, Math.max(0.7, length * 1.3), 0.17);
        this.pluck('sine', frequency * 2, at, 0.5, 0.05);
        this.pluck('sine', frequency * 4, at, 0.14, 0.03);
        break;
      case 'chord':
        this.pluck('triangle', frequency, at, 0.4, 0.03);
        break;
      case 'bass':
        this.pluck('triangle', frequency, at, Math.max(0.5, length), 0.13);
        break;
      case 'bells':
        this.jingle(at, note.at % 1 === 0 ? 0.035 : 0.016);
        break;
    }
  }

  private pluck(type: OscillatorType, frequency: number, at: number, length: number, volume: number): void {
    const voice = this.context.createOscillator();
    voice.type = type;
    voice.frequency.value = frequency;
    voice.connect(this.fade(at, length, volume));
    voice.start(at);
    voice.stop(at + length + 0.02);
  }

  private jingle(at: number, volume: number): void {
    const shake = this.context.createBufferSource();
    shake.buffer = this.noise;
    const bright = this.context.createBiquadFilter();
    bright.type = 'bandpass';
    bright.frequency.value = 7800;
    bright.Q.value = 2.5;
    shake.connect(bright).connect(this.fade(at, 0.09, volume * 3));
    shake.start(at);
  }

  private fade(at: number, length: number, volume: number): GainNode {
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(this.out);
    return gain;
  }
}
