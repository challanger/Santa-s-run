import type { Siren } from './logic/soundtrack';
import { Music } from './music';

/** All sound is synthesised, so the game ships no audio files. */
class Sound {
  muted = false;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private siren: { gain: GainNode; sweep: OscillatorNode } | null = null;
  private sirenOn = false;
  private music: Music | null = null;
  private musicWanted = false;

  /** Browsers only allow audio after a tap or key press, so call this from one. */
  unlock(): void {
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.context.destination);
        if (this.musicWanted) this.startMusic();
        // Silence when the player switches to another tab or app.
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) void this.context?.suspend().catch(() => undefined);
          else void this.context?.resume().catch(() => undefined);
        });
      }
      // iPhones also report "interrupted", after a phone call for example
      if (this.context.state !== 'running') void this.context.resume().catch(() => undefined);
    } catch {
      this.context = null; // no audio here; the game plays on without it
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  land(): void {
    this.tone(220, 0, 0.12, 'sine', 0.35, 110);
  }

  takeOff(): void {
    [1320, 1760, 2093].forEach((f, i) => this.tone(f, i * 0.06, 0.18, 'triangle', 0.18));
  }

  alarm(): void {
    for (let i = 0; i < 6; i++) this.tone(i % 2 ? 660 : 880, i * 0.13, 0.12, 'square', 0.13);
  }

  warning(): void {
    [440, 440].forEach((f, i) => this.tone(f, i * 0.2, 0.14, 'sawtooth', 0.12));
  }

  delivered(): void {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, i * 0.09, 0.3, 'triangle', 0.25));
  }

  won(): void {
    // the first notes of Jingle Bells
    const E = 659, G = 784, C = 523, D = 587;
    const tune: [number, number][] = [[E, 0], [E, 0.2], [E, 0.4], [E, 0.8], [E, 1.0], [E, 1.2], [E, 1.6], [G, 1.8], [C, 2.0], [D, 2.3], [E, 2.4]];
    for (const [f, at] of tune) this.tone(f, at, 0.28, 'triangle', 0.3);
  }

  lost(): void {
    [392, 370, 349, 330].forEach((f, i) => this.tone(f, i * 0.28, i === 3 ? 0.9 : 0.26, 'sawtooth', 0.14));
  }

  startMusic(): void {
    this.musicWanted = true;
    if (!this.context || !this.master) return; // unlock() starts it
    this.music ??= new Music(this.context, this.master);
    this.music.start();
  }

  stopMusic(): void {
    this.musicWanted = false;
    this.music?.stop();
  }

  /** The police siren. Safe to call every frame; null turns it off. */
  setSiren(siren: Siren | null): void {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    if (siren && !this.siren) this.siren = this.buildSiren(this.context, this.master);
    if (!this.siren) return;
    const { gain, sweep } = this.siren;
    gain.gain.setTargetAtTime(siren ? siren.volume * 0.4 : 0, now, 0.1);
    if (siren) sweep.frequency.setTargetAtTime(siren.sound === 'yelp' ? 3 : 0.55, now, 0.05);
    if ((siren !== null) !== this.sirenOn) {
      this.sirenOn = siren !== null;
      this.music?.duck(this.sirenOn);
    }
  }

  /** One tone that sweeps up and down between about 600 and 1400 Hz. */
  private buildSiren(context: AudioContext, destination: AudioNode): { gain: GainNode; sweep: OscillatorNode } {
    const gain = context.createGain();
    gain.gain.value = 0;
    const horn = context.createBiquadFilter();
    horn.type = 'lowpass';
    horn.frequency.value = 2600;
    const voice = context.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.value = 1000;
    const sweep = context.createOscillator();
    sweep.type = 'triangle';
    const depth = context.createGain();
    depth.gain.value = 400;
    sweep.connect(depth).connect(voice.frequency);
    voice.connect(horn).connect(gain).connect(destination);
    voice.start();
    sweep.start();
    return { gain, sweep };
  }

  private tone(frequency: number, delay: number, length: number, type: OscillatorType, volume: number, slideTo?: number): void {
    if (!this.context || !this.master) return;
    const start = this.context.currentTime + delay;
    const voice = this.context.createOscillator();
    const gain = this.context.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(frequency, start);
    if (slideTo) voice.frequency.exponentialRampToValueAtTime(slideTo, start + length);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    voice.connect(gain).connect(this.master);
    voice.start(start);
    voice.stop(start + length + 0.02);
  }
}

export const sound = new Sound();
