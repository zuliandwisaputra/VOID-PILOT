import { envelope } from './synth';

/**
 * Efek suara sesaat (dibuat saat peristiwa terjadi — node Web Audio memang
 * sekali pakai, lalu dibuang otomatis setelah selesai).
 */
export class Sfx {
  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
    private readonly reverb: AudioNode,
    private readonly white: AudioBuffer,
    private readonly brown: AudioBuffer,
  ) {}

  /** Penguat dengan envelope, tersambung ke bus (+ kirim reverb). */
  private amp(start: number, peak: number, attack: number, release: number, send = 0, dest: AudioNode = this.out): GainNode {
    const g = this.ctx.createGain();
    envelope(g.gain, start, peak, attack, release);
    g.connect(dest);
    if (send > 0) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.reverb);
    }
    return g;
  }

  private noise(buf: AudioBuffer, start: number, duration: number, rate: number, dest: AudioNode): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = rate;
    src.connect(dest);
    src.start(start, Math.random() * (buf.duration - 0.05));
    src.stop(start + duration);
    return src;
  }

  private osc(type: OscillatorType, freq: number, start: number, duration: number, dest: AudioNode): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    o.connect(dest);
    o.start(start);
    o.stop(start + duration);
    return o;
  }

  private filter(type: BiquadFilterType, freq: number, q: number, dest: AudioNode): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(dest);
    return f;
  }

  /** Benturan asteroid: desis pecah, hentakan rendah, dan dentang logam lambung. */
  impact(strength: number, pitch: number): void {
    const t = this.ctx.currentTime + 0.005;
    const s = Math.min(1, Math.max(0.15, strength));
    const p = Math.max(0.1, pitch);
    const crunch = this.amp(t, 0.55 * s, 0.003, 0.35 + 0.5 * s, 0.25);
    this.noise(this.white, t, 1.2, p, this.filter('lowpass', (900 + 2400 * s) * p, 0.6, crunch));
    const thump = this.amp(t, 0.9 * s, 0.004, 0.5);
    const o = this.osc('sine', 120 * p, t, 0.8, thump);
    o.frequency.exponentialRampToValueAtTime(34 * p, t + 0.35);
    // Dentang: parsial tak-harmonis (pelat logam).
    const ring = this.amp(t, 0.06 * s, 0.002, 0.9 + 0.6 * s, 0.6);
    const f0 = 380 + Math.random() * 120;
    for (const r of [1, 2.32, 3.86, 5.41]) this.osc('sine', f0 * r * p, t, 1.8, ring);
  }

  /** Ledakan pesawat: gemuruh sub, semburan noise yang menyapu turun, dan derak susulan. */
  explosion(pitch: number): void {
    const t = this.ctx.currentTime + 0.005;
    const p = Math.max(0.1, pitch);
    const blast = this.amp(t, 1.0, 0.006, 3.2, 0.7);
    const lp = this.filter('lowpass', 5200 * p, 0.7, blast);
    lp.frequency.setTargetAtTime(160 * p, t + 0.05, 0.7);
    this.noise(this.white, t, 4, p, lp);
    const rumble = this.amp(t, 0.9, 0.05, 5, 0.5);
    this.noise(this.brown, t, 6, p * 0.8, this.filter('lowpass', 220, 0.5, rumble));
    const sub = this.amp(t, 1.0, 0.004, 2.0);
    const o = this.osc('sine', 72 * p, t, 2.6, sub);
    o.frequency.exponentialRampToValueAtTime(19 * p, t + 1.8);
    // Derak & ledakan susulan kecil.
    for (let i = 0; i < 7; i++) {
      const dt = 0.12 + Math.random() * 1.9;
      const c = this.amp(t + dt, 0.18 + Math.random() * 0.25, 0.002, 0.12 + Math.random() * 0.4, 0.5);
      this.noise(this.white, t + dt, 0.8, p, this.filter('bandpass', (900 + Math.random() * 2600) * p, 0.9, c));
    }
  }

  /** Sel energi diambil: kilau tiga nada naik (E6–A6–E7). */
  cell(pitch: number): void {
    const t = this.ctx.currentTime + 0.005;
    const p = Math.max(0.1, pitch);
    [1318.5, 1760, 2637].forEach((f, i) => {
      const g = this.amp(t + i * 0.055, 0.075, 0.004, 1.1, 0.7);
      this.osc('sine', f * p, t + i * 0.055, 1.6, g);
      const g2 = this.amp(t + i * 0.055, 0.02, 0.004, 0.5);
      this.osc('triangle', f * 2.01 * p, t + i * 0.055, 0.8, g2);
    });
    const air = this.amp(t, 0.05, 0.08, 0.6, 0.4);
    this.noise(this.white, t, 1, p, this.filter('bandpass', 5200 * p, 1.4, air));
  }

  /** Pergantian fase: "braam" rendah yang membuka lalu menutup. */
  phase(phase: number, pitch: number): void {
    const t = this.ctx.currentTime + 0.01;
    const p = Math.max(0.1, pitch);
    const g = this.amp(t, phase === 3 ? 0.3 : 0.22, 0.25, 4.2, 0.8);
    const lp = this.filter('lowpass', 160, 1.8, g);
    lp.frequency.setTargetAtTime(1400, t, 0.5);
    lp.frequency.setTargetAtTime(220, t + 1.4, 1.0);
    const root = phase === 3 ? 41.2 : phase === 2 ? 46.25 : 55;
    for (const [r, c] of [
      [1, -7],
      [1, 6],
      [1.5, 0],
      [2, 4],
    ]) {
      const o = this.osc('sawtooth', root * r * p, t, 5, lp);
      o.detune.value = c;
    }
  }

  /** Boost menyala: desis naik. */
  boost(pitch: number): void {
    const t = this.ctx.currentTime + 0.005;
    const p = Math.max(0.1, pitch);
    const g = this.amp(t, 0.16, 0.08, 0.6, 0.3);
    const bp = this.filter('bandpass', 380 * p, 1.1, g);
    bp.frequency.exponentialRampToValueAtTime(2600 * p, t + 0.45);
    this.noise(this.white, t, 1, p, bp);
  }

  /** Alarm hull kritis: dua nada pendek (dijadwalkan ke bus penerbangan). */
  alarm(bus: AudioNode, start: number, pitch: number): void {
    const p = Math.max(0.1, pitch);
    for (const [dt, f] of [
      [0, 932],
      [0.16, 698],
    ]) {
      const g = this.amp(start + dt, 0.045, 0.006, 0.12, 0.15, bus);
      this.osc('square', f * p, start + dt, 0.3, this.filter('bandpass', 1300 * p, 1.2, g));
    }
  }

  uiHover(): void {
    const t = this.ctx.currentTime + 0.002;
    const g = this.amp(t, 0.018, 0.002, 0.05);
    this.osc('sine', 1850, t, 0.12, g);
  }

  uiClick(): void {
    const t = this.ctx.currentTime + 0.002;
    const g = this.amp(t, 0.05, 0.002, 0.1, 0.2);
    const o = this.osc('triangle', 620, t, 0.2, g);
    o.frequency.exponentialRampToValueAtTime(1240, t + 0.06);
  }
}
