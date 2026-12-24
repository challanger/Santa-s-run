/** Small synthesised sound effects, so the game ships no audio files. */
class Sound {
  muted = false;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private siren: { gain: GainNode } | null = null;

  /** Browsers only allow audio after a tap or key press, so call this from one. */
  unlock(): void {
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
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

  /** A looping two-tone siren. Safe to call every frame. */
  setSiren(on: boolean): void {
    if (!this.context || !this.master) return;
    if (!this.siren) {
      if (!on) return;
      const gain = this.context.createGain();
      gain.gain.value = 0;
      const voice = this.context.createOscillator();
      const wobble = this.context.createOscillator();
      const depth = this.context.createGain();
      voice.type = 'triangle';
      voice.frequency.value = 760;
      wobble.frequency.value = 1.6;
      depth.gain.value = 210;
      wobble.connect(depth).connect(voice.frequency);
      voice.connect(gain).connect(this.master);
      voice.start();
      wobble.start();
      this.siren = { gain };
    }
    this.siren.gain.gain.setTargetAtTime(on ? 0.13 : 0, this.context.currentTime, 0.12);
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
