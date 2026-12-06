import { glide } from './synth';

interface Tone {
  osc: OscillatorNode;
  base: number;
}

function tone(ctx: AudioContext, type: OscillatorType, freq: number, gain: number, dest: AudioNode, detune = 0): { t: Tone; g: GainNode } {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  const g = ctx.createGain();
  g.gain.value = gain;
  osc.connect(g).connect(dest);
  osc.start();
  return { t: { osc, base: freq }, g };
}

/** LFO lambat yang memodulasi sebuah AudioParam (±depth). */
function lfo(ctx: AudioContext, rate: number, depth: number, target: AudioParam, phase = 0): void {
  const o = ctx.createOscillator();
  o.frequency.value = rate;
  const g = ctx.createGain();
  g.gain.value = depth;
  o.connect(g).connect(target);
  o.start(ctx.currentTime + phase);
}

/**
 * Dengung ambient "sunyi tapi megah" (PRD): drone rendah E1–B1 yang bernapas,
 * angin luar angkasa dari brown noise, kilau nada tinggi tipis di reverb,
 * dan erangan gravitasi sub-bass yang muncul mendekati horizon.
 */
export class AmbientVoice {
  private readonly out: GainNode;
  private readonly tones: Tone[] = [];
  private readonly wind: AudioBufferSourceNode;
  private readonly windFilter: BiquadFilterNode;
  private readonly windGain: GainNode;
  private readonly groanGain: GainNode;
  private readonly shimmerGain: GainNode;

  constructor(
    private readonly ctx: AudioContext,
    bus: AudioNode,
    reverb: AudioNode,
    brown: AudioBuffer,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(bus);

    // Drone: E1, E1 (sedikit sumbang → denyut pelan), B1, E2, B2.
    const droneLp = ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.value = 320;
    droneLp.Q.value = 0.4;
    droneLp.connect(this.out);
    const drones: [number, OscillatorType, number][] = [
      [41.2, 'sine', 0.2],
      [41.47, 'sine', 0.15],
      [61.74, 'triangle', 0.06],
      [82.41, 'sine', 0.055],
      [123.47, 'triangle', 0.018],
    ];
    drones.forEach(([f, type, amp], i) => {
      const { t, g } = tone(ctx, type, f, amp, droneLp);
      this.tones.push(t);
      lfo(ctx, 0.031 + i * 0.017, amp * 0.45, g.gain, i * 1.7);
    });

    // Angin: brown noise yang filternya bergerak sangat pelan.
    this.wind = ctx.createBufferSource();
    this.wind.buffer = brown;
    this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 260;
    this.windFilter.Q.value = 0.8;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.42;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(this.out);
    lfo(ctx, 0.043, 110, this.windFilter.frequency);
    this.wind.start();

    // Kilau tinggi (E4, B4, E5, B5) hampir seluruhnya lewat reverb.
    const shimmerLp = ctx.createBiquadFilter();
    shimmerLp.type = 'lowpass';
    shimmerLp.frequency.value = 2400;
    this.shimmerGain = ctx.createGain();
    this.shimmerGain.gain.value = 1;
    shimmerLp.connect(this.shimmerGain);
    const dry = ctx.createGain();
    dry.gain.value = 0.35;
    this.shimmerGain.connect(dry).connect(this.out);
    this.shimmerGain.connect(reverb);
    [329.63, 493.88, 659.25, 987.77].forEach((f, i) => {
      const { t, g } = tone(ctx, 'triangle', f, 0.0055, shimmerLp, i * 3);
      this.tones.push(t);
      lfo(ctx, 0.07 + i * 0.023, 0.005, g.gain, i * 2.3);
    });

    // Erangan gravitasi (sub-bass) — hanya terdengar dekat KALA.
    this.groanGain = ctx.createGain();
    this.groanGain.gain.value = 0;
    this.groanGain.connect(this.out);
    for (const [f, type] of [
      [29.1, 'sine'],
      [43.65, 'triangle'],
    ] as [number, OscillatorType][]) {
      this.tones.push(tone(ctx, type, f, 0.5, this.groanGain).t);
    }
    lfo(ctx, 0.19, 0.12, this.groanGain.gain);
  }

  fadeIn(seconds: number): void {
    this.out.gain.setTargetAtTime(1, this.ctx.currentTime, seconds / 3);
  }

  update(now: number, pitch: number, proximity: number, paused: boolean): void {
    for (const t of this.tones) glide(t.osc.frequency, t.base * pitch, now, 0.15);
    glide(this.wind.playbackRate, Math.max(0.05, pitch), now, 0.15);
    glide(this.windFilter.frequency, (260 + proximity * 620) * Math.max(0.25, pitch), now, 0.3);
    glide(this.windGain.gain, 0.42 + proximity * 0.55, now, 0.3);
    glide(this.groanGain.gain, Math.pow(proximity, 1.6) * 0.55, now, 0.4);
    glide(this.shimmerGain.gain, 1 - proximity * 0.7, now, 0.4);
    glide(this.out.gain, paused ? 0.55 : 1, now, 0.3);
  }
}

/**
 * Suara mesin: dengung gergaji (sawtooth) ber-filter yang naik-turun
 * mengikuti gas, desing turbin, dan desis plasma yang membesar saat boost.
 */
export class EngineVoice {
  private readonly body: Tone[] = [];
  private readonly ratios = [1, 1.006, 0.5];
  private readonly lp: BiquadFilterNode;
  private readonly bodyGain: GainNode;
  private readonly whine: Tone;
  private readonly whineGain: GainNode;
  private readonly rush: AudioBufferSourceNode;
  private readonly rushFilter: BiquadFilterNode;
  private readonly rushGain: GainNode;

  constructor(ctx: AudioContext, bus: AudioNode, white: AudioBuffer) {
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.Q.value = 2.2;
    this.lp.frequency.value = 300;
    this.bodyGain = ctx.createGain();
    this.bodyGain.gain.value = 0.06;
    this.lp.connect(this.bodyGain).connect(bus);
    this.body.push(tone(ctx, 'sawtooth', 50, 0.5, this.lp).t, tone(ctx, 'sawtooth', 50, 0.5, this.lp).t, tone(ctx, 'square', 25, 0.35, this.lp).t);

    this.whineGain = ctx.createGain();
    this.whineGain.gain.value = 0;
    this.whineGain.connect(bus);
    this.whine = tone(ctx, 'sine', 400, 1, this.whineGain).t;

    this.rush = ctx.createBufferSource();
    this.rush.buffer = white;
    this.rush.loop = true;
    this.rushFilter = ctx.createBiquadFilter();
    this.rushFilter.type = 'bandpass';
    this.rushFilter.Q.value = 0.8;
    this.rushFilter.frequency.value = 800;
    this.rushGain = ctx.createGain();
    this.rushGain.gain.value = 0;
    this.rush.connect(this.rushFilter).connect(this.rushGain).connect(bus);
    this.rush.start();
  }

  update(now: number, pitch: number, thrust: number, speed: number, boost: number): void {
    const f = (46 + 38 * thrust + 22 * boost) * pitch;
    for (let i = 0; i < this.body.length; i++) glide(this.body[i].osc.frequency, f * this.ratios[i], now, 0.08);
    glide(this.lp.frequency, (160 + 1300 * thrust + 1500 * boost) * Math.max(0.2, pitch), now, 0.08);
    glide(this.bodyGain.gain, 0.05 + 0.08 * thrust + 0.05 * boost, now, 0.1);
    glide(this.whine.osc.frequency, (360 + 620 * speed + 480 * boost) * pitch, now, 0.12);
    glide(this.whineGain.gain, 0.007 + 0.014 * speed + 0.01 * boost, now, 0.15);
    glide(this.rush.playbackRate, Math.max(0.05, pitch), now, 0.1);
    glide(this.rushFilter.frequency, (450 + 2200 * speed + 1400 * boost) * Math.max(0.15, pitch), now, 0.1);
    glide(this.rushGain.gain, 0.014 + 0.05 * speed + 0.11 * boost, now, 0.1);
  }
}

/**
 * Lapisan sinematik event horizon: gugus nada gergaji (seperti paduan suara
 * gelap) yang membengkak lalu turun nada mengikuti dilatasi waktu, sub-bass,
 * dan desis terang saat layar memutih.
 */
export class HorizonVoice {
  private readonly tones: Tone[] = [];
  private readonly lp: BiquadFilterNode;
  private readonly gain: GainNode;
  private readonly whiteFilter: BiquadFilterNode;
  private readonly whiteGain: GainNode;
  private readonly bellGain: GainNode;

  constructor(ctx: AudioContext, bus: AudioNode, reverb: AudioNode, white: AudioBuffer) {
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 200;
    this.lp.Q.value = 1.4;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.lp.connect(this.gain);
    this.gain.connect(bus);
    this.gain.connect(reverb);
    const cluster: [number, number][] = [
      [55, -6],
      [55, 7],
      [82.41, -4],
      [110, 5],
      [110, -9],
      [164.81, 3],
      [220, -5],
    ];
    for (const [f, cents] of cluster) this.tones.push(tone(ctx, 'sawtooth', f, 0.09, this.lp, cents).t);
    this.tones.push(tone(ctx, 'sine', 30.87, 0.5, this.gain).t);

    const noise = ctx.createBufferSource();
    noise.buffer = white;
    noise.loop = true;
    this.whiteFilter = ctx.createBiquadFilter();
    this.whiteFilter.type = 'highpass';
    this.whiteFilter.frequency.value = 1600;
    this.whiteGain = ctx.createGain();
    this.whiteGain.gain.value = 0;
    noise.connect(this.whiteFilter).connect(this.whiteGain);
    this.whiteGain.connect(bus);
    this.whiteGain.connect(reverb);
    noise.start();

    this.bellGain = ctx.createGain();
    this.bellGain.gain.value = 0;
    this.bellGain.connect(bus);
    this.bellGain.connect(reverb);
    // Nada lonceng murni (tidak ikut turun nada: cahaya, bukan pesawat).
    tone(ctx, 'sine', 1318.5, 1, this.bellGain);
  }

  start(now: number): void {
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setTargetAtTime(0.22, now, 3.2);
    this.lp.frequency.cancelScheduledValues(now);
    this.lp.frequency.setTargetAtTime(2600, now, 4);
  }

  setPitch(now: number, pitch: number): void {
    for (const t of this.tones) glide(t.osc.frequency, t.base * Math.max(0.12, pitch), now, 0.25);
  }

  white(now: number, seconds: number): void {
    const g = this.whiteGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.28, now + seconds);
    this.whiteFilter.frequency.setTargetAtTime(5200, now, seconds / 2);
    const b = this.bellGain.gain;
    b.cancelScheduledValues(now);
    b.setValueAtTime(b.value, now);
    b.linearRampToValueAtTime(0.05, now + seconds);
    // Gugus nada gelap memudar saat cahaya mengambil alih.
    this.gain.gain.setTargetAtTime(0.05, now, seconds / 2);
  }

  stop(now: number, fade: number): void {
    for (const p of [this.gain.gain, this.whiteGain.gain, this.bellGain.gain]) {
      p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      p.setTargetAtTime(0, now, fade / 3);
    }
    this.lp.frequency.setTargetAtTime(200, now + fade, 0.5);
    this.whiteFilter.frequency.setTargetAtTime(1600, now + fade, 0.5);
  }
}
