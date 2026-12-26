/** Tiny procedural audio engine (WebAudio, no asset files).
 *
 *  Everything you hear is synthesised at runtime: sound effects and the score.
 *  There are no samples, no third-party tracks and therefore no licence to
 *  honour, nothing to attribute and no audio files to ship.
 */
export type Sfx = 'switch' | 'interact' | 'plate' | 'gate' | 'frag' | 'complete' | 'error' | 'step';

export type TrackId = 'title' | 'station' | 'garden' | 'city' | 'maze' | 'bridge' | 'ending';

interface TrackDef {
  bpm: number;
  /** one chord (midi notes) per bar, looped */
  chords: number[][];
  /** which chord note each 8th step plays, -1 = rest */
  arp: number[];
  /** transpose the arpeggio (semitones) */
  arpShift: number;
  pad: number; // 0..1 pad level
  bass: number; // 0..1 bass level
  lead?: number[]; // optional melody, one midi note per bar (-1 = rest)
  noise: number; // 0..1 rain / wind bed
  gain: number;
}

const TRACKS: Record<TrackId, TrackDef> = {
  // soft, unresolved: waiting for someone
  title: {
    bpm: 72,
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
    ],
    arp: [0, 1, 2, 1, 0, 2, 1, 2],
    arpShift: 12,
    pad: 0.7,
    bass: 0.5,
    noise: 0.02,
    gain: 0.85,
  },
  // warm, slow, a platform at night
  station: {
    bpm: 76,
    chords: [
      [50, 53, 57],
      [46, 50, 53],
      [41, 45, 48],
      [48, 52, 55],
    ],
    arp: [0, 2, 1, 2, 0, 1, 2, 1],
    arpShift: 12,
    pad: 0.75,
    bass: 0.55,
    noise: 0.04,
    gain: 0.85,
  },
  // brighter, growing things
  garden: {
    bpm: 88,
    chords: [
      [55, 59, 62],
      [52, 55, 59],
      [48, 52, 55],
      [50, 54, 57],
    ],
    arp: [0, 1, 2, 1, 0, 1, 2, 2],
    arpShift: 24,
    pad: 0.55,
    bass: 0.45,
    noise: 0.03,
    gain: 0.8,
  },
  // rain, neon, a pulse that keeps walking
  city: {
    bpm: 96,
    chords: [
      [48, 51, 55],
      [44, 48, 51],
      [39, 43, 46],
      [46, 50, 53],
    ],
    arp: [0, 0, 2, 0, 1, 0, 2, 1],
    arpShift: 12,
    pad: 0.45,
    bass: 0.75,
    noise: 0.3,
    gain: 0.8,
  },
  // fractured: sparse, dissonant, ticking
  maze: {
    bpm: 58,
    chords: [
      [45, 48, 52],
      [40, 44, 47],
      [41, 45, 48],
      [40, 44, 47],
    ],
    arp: [0, -1, 2, -1, 1, -1, 2, -1],
    arpShift: 12,
    pad: 0.8,
    bass: 0.4,
    noise: 0.08,
    gain: 0.75,
  },
  // sunrise, swelling, arriving somewhere
  bridge: {
    bpm: 82,
    chords: [
      [48, 52, 55],
      [43, 47, 50],
      [45, 48, 52],
      [41, 45, 48],
    ],
    arp: [0, 1, 2, 2, 1, 0, 1, 2],
    arpShift: 12,
    pad: 0.9,
    bass: 0.5,
    lead: [64, 67, 69, 65],
    noise: 0.05,
    gain: 0.85,
  },
  // quiet, warm, the two of them
  ending: {
    bpm: 64,
    chords: [
      [41, 45, 48, 52],
      [36, 40, 43, 47],
      [38, 41, 45, 48],
      [34, 38, 41, 45],
    ],
    arp: [0, -1, 1, -1, 2, -1, 3, -1],
    arpShift: 24,
    pad: 1,
    bass: 0.3,
    lead: [69, 67, 65, 64],
    noise: 0.02,
    gain: 0.8,
  },
};

const midiToHz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private delay: DelayNode | null = null;
  private analyser: AnalyserNode | null = null;

  private volume = 0.6;
  private muted = false;
  private musicOn = true;
  private ducked = false;

  private trackId: TrackId | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private noiseBed: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  init(volume: number, muted: boolean, musicOn = true) {
    this.volume = volume;
    this.muted = muted;
    this.musicOn = musicOn;
    if (this.ctx) return;
    try {
      const Ctor: typeof AudioContext =
        (window as unknown as { AudioContext: typeof AudioContext }).AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      // a gentle limiter so music + effects never clip
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 6;
      comp.ratio.value = 8;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      this.master.connect(comp);
      comp.connect(ctx.destination);

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      comp.connect(this.analyser);

      // music sits under the effects on its own bus, with a soft echo for space
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 1.6;
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'lowpass';
      shelf.frequency.value = 4200;
      this.delay = ctx.createDelay(1);
      this.delay.delayTime.value = 0.32;
      const fb = ctx.createGain();
      fb.gain.value = 0.32;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      this.musicBus.connect(shelf);
      shelf.connect(this.master);
      shelf.connect(this.delay);
      this.delay.connect(fb);
      fb.connect(this.delay);
      this.delay.connect(wet);
      wet.connect(this.master);
    } catch {
      this.ctx = null;
    }
  }

  /** browsers require a gesture before audio may start */
  unlock() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.trackId && this.timer === null) this.startMusic(this.trackId);
  }

  setVolume(v: number) {
    this.volume = v;
    this.applyGain();
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.applyGain();
  }

  setMusicEnabled(on: boolean) {
    this.musicOn = on;
    this.applyGain();
  }

  duck(on: boolean) {
    this.ducked = on;
    this.applyGain();
  }

  private applyGain() {
    if (!this.ctx) return;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    if (this.musicBus) {
      const target = 1.6 * (this.musicOn ? 1 : 0) * (this.ducked ? 0.35 : 1);
      this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
  }

  /* ---------------------------------------------------------------- */
  /* sound effects                                                     */
  /* ---------------------------------------------------------------- */

  private tone(freq: number, dur: number, type: OscillatorType, gain = 0.25, delay = 0, slideTo?: number) {
    if (!this.ctx || !this.master || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain * 1.9, t0 + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  play(sfx: Sfx) {
    if (!this.ctx || this.muted) return;
    switch (sfx) {
      case 'switch':
        this.tone(520, 0.18, 'sine', 0.18);
        this.tone(780, 0.22, 'sine', 0.12, 0.05);
        break;
      case 'interact':
        this.tone(660, 0.09, 'triangle', 0.14);
        break;
      case 'plate':
        this.tone(180, 0.16, 'triangle', 0.2, 0, 120);
        break;
      case 'gate':
        this.tone(120, 0.35, 'sawtooth', 0.09, 0, 260);
        break;
      case 'frag':
        [880, 1108, 1320, 1760].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.12, i * 0.07));
        break;
      case 'complete':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.7, 'sine', 0.14, i * 0.12));
        break;
      case 'error':
        this.tone(220, 0.2, 'square', 0.1, 0, 160);
        break;
      case 'step':
        this.tone(90, 0.05, 'square', 0.04);
        break;
    }
  }

  /* ---------------------------------------------------------------- */
  /* score                                                             */
  /* ---------------------------------------------------------------- */

  startMusic(id: TrackId) {
    this.trackId = id;
    if (!this.ctx || !this.musicBus) return;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.stopNoiseBed();
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.12;
    const def = TRACKS[id];
    if (def.noise > 0) this.startNoiseBed(def.noise);
    this.timer = window.setInterval(() => this.schedule(), 60);
    this.schedule();
  }

  stopMusic() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.stopNoiseBed();
    this.trackId = null;
  }

  /** used by the settings screen and by tests */
  musicState() {
    return {
      track: this.trackId,
      running: this.timer !== null,
      context: this.ctx?.state ?? 'none',
      musicGain: this.musicBus?.gain.value ?? 0,
      musicOn: this.musicOn,
      muted: this.muted,
      ducked: this.ducked,
    };
  }

  /** measures the master bus so a test can prove sound is actually being made */
  probe(ms = 700): Promise<{ peak: number; rms: number }> {
    return new Promise((resolve) => {
      if (!this.analyser || !this.ctx) {
        resolve({ peak: 0, rms: 0 });
        return;
      }
      const buf = new Float32Array(this.analyser.fftSize);
      let peak = 0;
      let sum = 0;
      let n = 0;
      const started = performance.now();
      const tick = () => {
        this.analyser!.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs(buf[i]);
          if (v > peak) peak = v;
          sum += v * v;
          n++;
        }
        if (performance.now() - started < ms) requestAnimationFrame(tick);
        else resolve({ peak: Number(peak.toFixed(4)), rms: Number(Math.sqrt(sum / Math.max(1, n)).toFixed(4)) });
      };
      requestAnimationFrame(tick);
    });
  }

  private startNoiseBed(level: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish noise: rain on a street, not hiss
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(band).connect(g).connect(this.musicBus);
    src.start();
    g.gain.setTargetAtTime(level * 0.5, ctx.currentTime, 1.2);
    this.noiseBed = { src, gain: g };
  }

  private stopNoiseBed() {
    if (!this.noiseBed || !this.ctx) return;
    const { src, gain } = this.noiseBed;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    const stopAt = this.ctx.currentTime + 1.2;
    try {
      src.stop(stopAt);
    } catch {
      /* already stopped */
    }
    this.noiseBed = null;
  }

  private schedule() {
    if (!this.ctx || !this.musicBus || !this.trackId) return;
    const ctx = this.ctx;
    const def = TRACKS[this.trackId];
    const stepDur = 60 / def.bpm / 2; // one 8th note
    while (this.nextTime < ctx.currentTime + 0.35) {
      const bar = Math.floor(this.step / 8) % def.chords.length;
      const inBar = this.step % 8;
      const chord = def.chords[bar];
      const t = this.nextTime;

      if (inBar === 0 && def.pad > 0) this.padChord(chord, t, stepDur * 8, def.pad * def.gain);
      if ((inBar === 0 || inBar === 4) && def.bass > 0) this.bassNote(chord[0] - 12, t, stepDur * 3.4, def.bass * def.gain);
      const arpIdx = def.arp[inBar];
      if (arpIdx >= 0 && arpIdx < chord.length) this.pluck(chord[arpIdx] + def.arpShift, t, 0.42, def.gain);
      if (def.lead && inBar === 0) {
        const n = def.lead[bar];
        if (n >= 0) this.leadNote(n, t, stepDur * 5, def.gain);
      }

      this.nextTime += stepDur;
      this.step = (this.step + 1) % (def.chords.length * 8);
    }
  }

  private padChord(notes: number[], at: number, dur: number, level: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    notes.forEach((n, i) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.05 * level, at + 0.9);
      g.gain.setTargetAtTime(0, at + dur * 0.7, dur * 0.35);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1200;
      g.connect(filt).connect(this.musicBus!);
      for (const detune of [-4, 4]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = midiToHz(n);
        o.detune.value = detune;
        o.connect(g);
        o.start(at);
        o.stop(at + dur + 1.4);
      }
      if (i === 0) {
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.value = midiToHz(n - 12);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0, at);
        sg.gain.linearRampToValueAtTime(0.05 * level, at + 1.2);
        sg.gain.setTargetAtTime(0, at + dur * 0.6, dur * 0.4);
        sub.connect(sg).connect(this.musicBus!);
        sub.start(at);
        sub.stop(at + dur + 1.2);
      }
    });
  }

  private pluck(midi: number, at: number, dur: number, level: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.value = midiToHz(midi);
    o2.frequency.value = midiToHz(midi + 12);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.07 * level, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    o2.connect(g);
    g.connect(this.musicBus);
    o.start(at);
    o2.start(at);
    o.stop(at + dur + 0.05);
    o2.stop(at + dur + 0.05);
  }

  private bassNote(midi: number, at: number, dur: number, level: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 420;
    o.type = 'sine';
    o.frequency.value = midiToHz(midi);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.12 * level, at + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(filt).connect(this.musicBus);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private leadNote(midi: number, at: number, dur: number, level: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = midiToHz(midi);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.055 * level, at + 0.35);
    g.gain.setTargetAtTime(0, at + dur * 0.6, dur * 0.3);
    o.connect(g).connect(this.musicBus);
    o.start(at);
    o.stop(at + dur + 1);
  }
}

export const audio = new Audio();
