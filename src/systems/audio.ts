// Procedural audio engine — every sound in GetThere is synthesised at runtime with the Web Audio
// API (wind ambience, choir-like drone, footsteps, bell chimes). No sample files, no licences,
// no cost. The context is created lazily on the first player gesture, so nothing plays before
// the player interacts with the page.
import type { Settings } from '../game/types';

type SfxName =
  | 'step-grass'
  | 'step-stone'
  | 'jump'
  | 'land'
  | 'ui'
  | 'open'
  | 'close'
  | 'interact'
  | 'ignite'
  | 'quest-accept'
  | 'quest-complete'
  | 'level-up'
  | 'rest'
  | 'achievement'
  | 'deny';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private started = false;
  private volumes: Settings | null = null;
  private stepFlip = false;

  get isReady() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  init(settings?: Settings) {
    if (settings) this.volumes = settings;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(ctx.destination);
      this.ambienceBus = ctx.createGain();
      this.ambienceBus.gain.value = 0.7;
      this.ambienceBus.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.85;
      this.sfxBus.connect(this.master);

      // white noise buffer reused by wind and impacts
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 3.2 + w * 0.25;
      }
      this.noiseBuffer = buf;
      if (this.volumes) this.applyVolumes(this.volumes);
      void ctx.resume();
      if (!this.started) {
        this.started = true;
        this.startAmbience();
      }
    } catch (e) {
      console.warn('[getthere] audio unavailable', e);
    }
  }

  applyVolumes(s: Settings) {
    this.volumes = s;
    if (!this.ctx || !this.master || !this.ambienceBus || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, 0.05);
    this.ambienceBus.gain.setTargetAtTime(s.ambience, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
  }

  private startAmbience() {
    const ctx = this.ctx!;
    const bus = this.ambienceBus!;
    // ---- Wind: filtered noise, slowly breathing
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.9;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.16;
    wind.connect(windFilter).connect(windGain).connect(bus);
    // slow LFO on filter frequency & gain
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.11;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 0.06;
    lfo2.connect(lfo2Gain).connect(windGain.gain);
    lfo.start();
    lfo2.start();
    wind.start();

    // higher whistling layer
    const whistle = ctx.createBufferSource();
    whistle.buffer = this.noiseBuffer;
    whistle.loop = true;
    whistle.playbackRate.value = 1.37;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 720;
    bp.Q.value = 2.2;
    const wg = ctx.createGain();
    wg.gain.value = 0.035;
    const lfo3 = ctx.createOscillator();
    lfo3.frequency.value = 0.19;
    const lfo3g = ctx.createGain();
    lfo3g.gain.value = 240;
    lfo3.connect(lfo3g).connect(bp.frequency);
    whistle.connect(bp).connect(wg).connect(bus);
    lfo3.start();
    whistle.start();

    // ---- Sacred drone: D minor-ish open fifths, very soft
    const padGain = ctx.createGain();
    padGain.gain.value = 0.028;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 520;
    padFilter.Q.value = 0.6;
    padGain.connect(padFilter).connect(bus);
    const notes = [73.42, 110.0, 146.83, 174.61, 220.0];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 === 0 ? 'triangle' : 'sine';
      o.frequency.value = f;
      o.detune.value = (i - 2) * 4;
      const g = ctx.createGain();
      g.gain.value = 0.42 / notes.length;
      const trem = ctx.createOscillator();
      trem.frequency.value = 0.05 + i * 0.017;
      const tg = ctx.createGain();
      tg.gain.value = 0.18 / notes.length;
      trem.connect(tg).connect(g.gain);
      o.connect(g).connect(padGain);
      o.start();
      trem.start();
    });

    // distant bell every ~26 s
    const bell = () => {
      if (this.ctx && this.volumes && !this.volumes.muted) this.bell(146.83, 0.055, 7, bus);
      setTimeout(bell, 24000 + Math.random() * 9000);
    };
    setTimeout(bell, 6000);
  }

  private bell(freq: number, gain = 0.12, decay = 3.2, dest?: AudioNode) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    out.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    out.connect(dest ?? this.sfxBus!);
    const partials = [1, 2.01, 2.98, 4.2, 5.43];
    partials.forEach((p, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * p;
      const g = ctx.createGain();
      g.gain.value = 0.55 / (i + 1);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + decay + 0.1);
    });
  }

  private noiseBurst(duration: number, freq: number, gain: number, type: BiquadFilterType = 'lowpass', q = 0.8) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const off = Math.random() * 1.2;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, off, duration + 0.05);
  }

  sfx(name: SfxName | string) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'step-grass':
        this.noiseBurst(0.14, 420 + Math.random() * 160, 0.16, 'lowpass');
        this.noiseBurst(0.07, 1900 + Math.random() * 600, 0.03, 'bandpass', 1.2);
        break;
      case 'step-stone':
        this.noiseBurst(0.09, 760 + Math.random() * 180, 0.14, 'bandpass', 1.4);
        this.noiseBurst(0.05, 240 + Math.random() * 60, 0.12, 'lowpass');
        break;
      case 'jump':
        this.noiseBurst(0.18, 300, 0.1, 'lowpass');
        this.tone(180, 130, 0.16, 0.05, 'triangle');
        break;
      case 'land':
        this.noiseBurst(0.22, 150, 0.32, 'lowpass');
        this.tone(90, 48, 0.2, 0.14, 'sine');
        break;
      case 'ui':
        this.tone(880, 880, 0.06, 0.035, 'sine');
        break;
      case 'open':
        this.tone(330, 440, 0.14, 0.04, 'sine');
        break;
      case 'close':
        this.tone(440, 300, 0.12, 0.035, 'sine');
        break;
      case 'interact':
        this.bell(587.33, 0.05, 1.1);
        break;
      case 'ignite':
        this.noiseBurst(0.7, 900, 0.2, 'lowpass');
        this.noiseBurst(0.35, 2400, 0.05, 'bandpass', 0.8);
        this.tone(196, 392, 0.5, 0.05, 'triangle');
        this.bell(587.33, 0.045, 1.8);
        break;
      case 'quest-accept':
        this.bell(293.66, 0.09, 2.2);
        setTimeout(() => this.bell(440, 0.08, 2.4), 140);
        setTimeout(() => this.bell(587.33, 0.07, 2.8), 300);
        break;
      case 'quest-complete':
        [293.66, 440, 587.33, 739.99, 880].forEach((f, i) => setTimeout(() => this.bell(f, 0.085, 3.2), i * 150));
        break;
      case 'level-up':
        [220, 329.63, 440, 554.37, 659.25, 880].forEach((f, i) => setTimeout(() => this.bell(f, 0.09, 3.8), i * 110));
        this.tone(110, 220, 1.2, 0.05, 'triangle');
        break;
      case 'rest':
        this.tone(146.83, 110, 1.6, 0.06, 'sine');
        this.bell(220, 0.06, 3.5);
        break;
      case 'achievement':
        this.bell(659.25, 0.07, 2.2);
        setTimeout(() => this.bell(987.77, 0.055, 2.6), 130);
        break;
      case 'deny':
        this.tone(130, 90, 0.2, 0.07, 'sawtooth');
        break;
      default:
        break;
    }
    void t;
  }

  private tone(from: number, to: number, dur: number, gain: number, type: OscillatorType) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    o.connect(f).connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

export const audio = new AudioEngine();
