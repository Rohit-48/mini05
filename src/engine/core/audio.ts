import { clamp, rand } from './math';

/** A synthesised sound: no audio files needed. */
export interface Synth {
  wave?: OscillatorType | 'noise';
  freq?: number; to?: number; dur?: number; vol?: number; attack?: number;
  /** Low-pass filter start and end, in Hz. */
  filter?: [number, number];
  /** Random pitch change, 0..1. */
  jitter?: number; delay?: number;
}
export const sounds = {
  slash: [{ wave: 'noise', dur: 0.16, vol: 0.35, filter: [7000, 900], jitter: 0.2 }],
  hit: [{ wave: 'noise', dur: 0.12, vol: 0.5, filter: [3000, 300] }, { wave: 'square', freq: 190, to: 50, dur: 0.12, vol: 0.3, jitter: 0.15 }],
  heavy: [{ wave: 'noise', dur: 0.4, vol: 0.6, filter: [2500, 90] }, { wave: 'sine', freq: 130, to: 32, dur: 0.45, vol: 0.8 }],
  jump: [{ wave: 'triangle', freq: 280, to: 560, dur: 0.14, vol: 0.25 }],
  dash: [{ wave: 'noise', dur: 0.22, vol: 0.3, filter: [500, 5000] }],
  hurt: [{ wave: 'sawtooth', freq: 240, to: 80, dur: 0.22, vol: 0.3, filter: [2400, 400] }],
  coin: [{ wave: 'square', freq: 988, to: 988, dur: 0.07, vol: 0.13 }, { wave: 'square', freq: 1319, to: 1319, dur: 0.2, vol: 0.13, delay: 0.07 }],
  charge: [{ wave: 'sawtooth', freq: 90, to: 900, dur: 0.7, vol: 0.2, filter: [500, 5000], attack: 0.3 }],
  chime: [{ wave: 'sine', freq: 1047, dur: 0.6, vol: 0.2 }, { wave: 'sine', freq: 1568, dur: 0.9, vol: 0.16, delay: 0.09 }],
  select: [{ wave: 'triangle', freq: 660, to: 880, dur: 0.07, vol: 0.18 }],
  blip: [{ wave: 'triangle', freq: 520, dur: 0.03, vol: 0.06, jitter: 0.12 }],
} satisfies Record<string, Synth[]>;

/** Generated background music: a chord loop with bass, arpeggio and optional drums. */
export interface Track {
  bpm: number;
  /** One chord per bar, as semitones from `root`: [[0,3,7],[−4,0,3]]. */
  chords: number[][];
  root?: number;
  arp?: number[]; drums?: boolean; wave?: OscillatorType; vol?: number;
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfxBus!: GainNode; private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private stopMusicFn: (() => void) | null = null;
  private pending: (() => void) | null = null;
  volume = { master: 0.8, sfx: 1, music: 0.6 };
  library: Record<string, Synth[]> = { ...sounds };

  constructor() {
    // Browsers keep audio off until the player interacts.
    const wake = () => {
      this.open(); this.ctx?.resume();
      this.pending?.(); this.pending = null;
      for (const e of ['pointerdown', 'keydown']) window.removeEventListener(e, wake);
    };
    for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, wake);
  }
  private open() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const c = (this.ctx = new AudioContext());
    const comp = c.createDynamicsCompressor(); comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(comp);
    this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolume();
  }
  setVolume(v: Partial<AudioSystem['volume']>) { Object.assign(this.volume, v); this.applyVolume(); }
  private applyVolume() {
    if (!this.ctx) return;
    this.master.gain.value = this.volume.master; this.sfxBus.gain.value = this.volume.sfx; this.musicBus.gain.value = this.volume.music;
  }

  /** Play a built-in sound by name, a custom synth list, or an audio file URL. */
  play(sound: string | Synth[], volume = 1) {
    if (!this.ctx) return;
    const list = typeof sound === 'string' ? this.library[sound] : sound;
    if (list) { for (const s of list) this.voice(s, this.ctx.currentTime + (s.delay ?? 0), volume, this.sfxBus); return; }
    void this.load(sound as string).then((buf) => {
      const src = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
      src.buffer = buf; g.gain.value = volume; src.connect(g).connect(this.sfxBus); src.start();
    }).catch((e) => console.warn(`[kaze] sound "${String(sound)}" could not be played`, e));
  }
  private load(url: string) {
    let p = this.buffers.get(url);
    if (!p) {
      p = fetch(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); }).then((b) => this.ctx!.decodeAudioData(b));
      this.buffers.set(url, p);
    }
    return p;
  }

  private voice(s: Synth, at: number, vol: number, out: AudioNode) {
    const c = this.ctx!, dur = s.dur ?? 0.2, g = c.createGain();
    const pitch = 1 + (s.jitter ? rand.range(-s.jitter, s.jitter) : 0);
    let src: AudioScheduledSourceNode;
    if (s.wave === 'noise') {
      const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; n.playbackRate.value = pitch; src = n;
    } else {
      const o = c.createOscillator(); o.type = s.wave ?? 'sine';
      const f = (s.freq ?? 440) * pitch;
      o.frequency.setValueAtTime(f, at);
      if (s.to) o.frequency.exponentialRampToValueAtTime(Math.max(1, s.to * pitch), at + dur);
      src = o;
    }
    const peak = Math.max(0.0001, (s.vol ?? 0.3) * vol);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + (s.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    if (s.filter) {
      const f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(s.filter[0], at); f.frequency.exponentialRampToValueAtTime(s.filter[1], at + dur);
      src.connect(f).connect(g);
    } else src.connect(g);
    g.connect(out);
    src.start(at); src.stop(at + dur + 0.02);
  }

  /** Loop a generated track or an audio file. Replaces the current music. */
  music(track: Track | string | null) {
    this.stopMusicFn?.(); this.stopMusicFn = null; this.pending = null;
    if (!track) return;
    if (!this.ctx) { this.pending = () => this.music(track); return; }
    const c = this.ctx, bus = c.createGain(); bus.connect(this.musicBus);
    let stopped = false;
    const fadeOut = () => {
      stopped = true;
      bus.gain.setTargetAtTime(0, c.currentTime, 0.25);
      setTimeout(() => bus.disconnect(), 1500);
    };
    if (typeof track === 'string') {
      let src: AudioBufferSourceNode | null = null;
      void this.load(track).then((buf) => {
        if (stopped) return;
        src = c.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(bus); src.start();
      }).catch((e) => console.warn(`[kaze] music "${track}" could not be played`, e));
      this.stopMusicFn = () => { fadeOut(); src?.stop(c.currentTime + 1.4); };
      return;
    }
    const beat = 60 / track.bpm / 4, root = track.root ?? 57, vol = track.vol ?? 1;
    const hz = (semi: number) => 440 * 2 ** ((root + semi - 69) / 12);
    const arp = track.arp ?? [0, 1, 2, 1, 3, 2, 1, 2];
    let step = 0, next = c.currentTime + 0.05;
    const timer = setInterval(() => {
      if (next < c.currentTime - 0.5) next = c.currentTime + 0.05; // tab was in the background
      while (next < c.currentTime + 0.3) {
        const chord = track.chords[Math.floor(step / 16) % track.chords.length], s = step % 16;
        const note = (i: number) => chord[i % chord.length] + 12 * Math.floor(i / chord.length);
        if (s % 8 === 0) this.voice({ wave: 'triangle', freq: hz(chord[0] - 24), dur: beat * 7, vol: 0.3 * vol }, next, 1, bus);
        if (s === 0) for (const n of chord) this.voice({ wave: 'sine', freq: hz(n - 12), dur: beat * 16, vol: 0.07 * vol, attack: beat * 3 }, next, 1, bus);
        if (s % 2 === 0) this.voice({ wave: track.wave ?? 'triangle', freq: hz(note(arp[(step / 2) % arp.length]) + 12), dur: beat * 3.5, vol: 0.1 * vol, filter: [3200, 700] }, next, 1, bus);
        if (track.drums) {
          if (s % 8 === 0 || s === 10) this.voice({ wave: 'sine', freq: 150, to: 40, dur: 0.18, vol: 0.55 * vol }, next, 1, bus);
          if (s % 8 === 4) this.voice({ wave: 'noise', dur: 0.14, vol: 0.2 * vol, filter: [6000, 1200] }, next, 1, bus);
          if (s % 2 === 0) this.voice({ wave: 'noise', dur: 0.03, vol: 0.06 * vol, filter: [12000, 8000] }, next, 1, bus);
        }
        step++; next += beat;
      }
    }, 80);
    this.stopMusicFn = () => { clearInterval(timer); fadeOut(); };
  }
  /** Quieten music (0..1) without stopping it, for example under a cut-in. */
  duck(level: number, seconds = 0.2) {
    if (this.ctx) this.musicBus.gain.setTargetAtTime(this.volume.music * clamp(level), this.ctx.currentTime, seconds);
  }
}
