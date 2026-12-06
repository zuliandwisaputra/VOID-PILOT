import type { Settings } from '../core/Settings';
import { AmbientVoice, EngineVoice, HorizonVoice } from './voices';
import { Sfx } from './sfx';
import { createImpulseResponse, createNoiseBuffer } from './synth';

/** Data per frame yang dibutuhkan audio (diisi GameScene/MenuScene). */
export interface AudioFrame {
  /** Mesin pesawat terdengar (terbang, briefing, sinematik). */
  engine: boolean;
  /** 0..1 daya dorong (api mesin). */
  thrust: number;
  /** 0..1 kecepatan relatif. */
  speed: number;
  /** 0..1 boost (dihaluskan). */
  boost: number;
  /** Faktor nada (dilatasi waktu): 1 normal, mendekati 0 di horizon. */
  pitch: number;
  /** 0..1 kedekatan ke horizon (dengung gravitasi). */
  proximity: number;
  /** Alarm hull kritis. */
  alarm: boolean;
  /** Jeda: mesin & alarm senyap, ambient diredam. */
  paused: boolean;
}

/** Interval pembaruan parameter (detik) — cukup 30 Hz untuk suara kontinu. */
const UPDATE_INTERVAL = 1 / 30;
/** Campuran dasar bus (sebelum volume pemain): ambient sengaja pelan di bawah efek. */
const MIX = { ambient: 0.4, sfx: 1 } as const;

/**
 * Audio VOID PILOT, seluruhnya prosedural lewat Web Audio API (tanpa file
 * suara): dengung ambient rendah, mesin yang mengikuti gas, benturan,
 * ledakan, sel energi, alarm hull, dan lapisan sinematik event horizon.
 * Nada semua suara turun mengikuti dilatasi waktu (PRD).
 *
 * Rantai: suara → bus (ambient / efek / penerbangan) → master → kompresor →
 * speaker, dengan kirim ke reverb konvolusi (impulse response sintetis).
 *
 * AudioContext baru dibuat setelah interaksi pertama pemain (aturan autoplay
 * browser). Sebelum itu semua pemanggilan diabaikan dengan aman.
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambientBus!: GainNode;
  private sfxBus!: GainNode;
  /** Mesin & alarm (dimatikan saat jeda / di luar penerbangan). */
  private flightBus!: GainNode;
  private reverbSend!: GainNode;
  private ambient!: AmbientVoice;
  private engine!: EngineVoice;
  private horizon!: HorizonVoice;
  sfx: Sfx | null = null;
  private lastUpdate = -1;
  private nextAlarm = 0;
  private wasBoosting = false;
  private pitch = 1;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private meterBuf: Float32Array<ArrayBuffer> | null = null;
  /** Bisu sementara (tombol M). */
  muted = false;

  constructor(private readonly settings: Settings) {
    const unlock = (): void => {
      this.unlock();
      if (this.ctx) {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
      }
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
    settings.on('change', ({ key }) => {
      if (key === 'masterVolume' || key === 'ambientVolume' || key === 'sfxVolume') this.applyVolumes();
    });
  }

  /** Status untuk tes/debug. */
  get state(): AudioContextState | 'locked' {
    return this.ctx?.state ?? 'locked';
  }

  /** Buat AudioContext & graf suara (dipanggil saat interaksi pertama). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    let ctx: AudioContext;
    try {
      ctx = new Ctor({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    this.ctx = ctx;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.25;
    limiter.connect(ctx.destination);
    this.limiter = limiter;
    this.master = ctx.createGain();
    this.master.connect(limiter);

    const reverb = ctx.createConvolver();
    reverb.buffer = createImpulseResponse(ctx, 3.4, 2.6);
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.55;
    reverb.connect(reverbReturn).connect(this.master);
    this.reverbSend = ctx.createGain();
    this.reverbSend.connect(reverb);

    this.ambientBus = ctx.createGain();
    this.ambientBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.flightBus = ctx.createGain();
    this.flightBus.gain.value = 0;
    this.flightBus.connect(this.sfxBus);

    const white = createNoiseBuffer(ctx, 2, 'white', 1);
    const brown = createNoiseBuffer(ctx, 6, 'brown', 2);
    this.ambient = new AmbientVoice(ctx, this.ambientBus, this.reverbSend, brown);
    this.engine = new EngineVoice(ctx, this.flightBus, white);
    this.horizon = new HorizonVoice(ctx, this.sfxBus, this.reverbSend, white);
    this.sfx = new Sfx(ctx, this.sfxBus, this.reverbSend, white, brown);
    this.applyVolumes();
    // Ambient masuk pelan (tidak mengagetkan).
    this.ambient.fadeIn(3);
    if (ctx.state === 'suspended') void ctx.resume();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = this.settings;
    const master = this.muted ? 0 : s.get('masterVolume');
    this.master.gain.setTargetAtTime(master * 0.9, now, 0.05);
    this.ambientBus.gain.setTargetAtTime(s.get('ambientVolume') * MIX.ambient, now, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.get('sfxVolume') * MIX.sfx, now, 0.05);
  }

  /** Level keluaran saat ini (dBFS) — untuk tes & debug. */
  meter(): { rms: number; peak: number } {
    if (!this.ctx || !this.limiter) return { rms: -Infinity, peak: -Infinity };
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.limiter.connect(this.analyser);
      this.meterBuf = new Float32Array(this.analyser.fftSize);
    }
    const buf = this.meterBuf!;
    this.analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    let peak = 0;
    for (const v of buf) {
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
    const db = (x: number): number => (x > 0 ? 20 * Math.log10(x) : -Infinity);
    return { rms: db(Math.sqrt(sum / buf.length)), peak: db(peak) };
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyVolumes();
    return this.muted;
  }

  /** Perbarui suara kontinu (dipanggil tiap frame, efektif 30 Hz). */
  update(f: AudioFrame): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - this.lastUpdate < UPDATE_INTERVAL) return;
    this.lastUpdate = now;
    this.pitch = Math.max(0.02, f.pitch);
    const flying = f.engine && !f.paused;
    this.flightBus.gain.setTargetAtTime(flying ? 1 : 0, now, flying ? 0.25 : 0.08);
    this.ambient.update(now, this.pitch, f.proximity, f.paused);
    this.engine.update(now, this.pitch, f.thrust, f.speed, f.boost);
    this.horizon.setPitch(now, this.pitch);
    if (flying && f.boost > 0.5 && !this.wasBoosting) this.sfx?.boost(this.pitch);
    this.wasBoosting = f.boost > 0.5;
    // Alarm hull kritis: dua nada berulang tiap 1,1 detik.
    if (flying && f.alarm) {
      if (now >= this.nextAlarm) {
        this.sfx?.alarm(this.flightBus, now + 0.02, this.pitch);
        this.nextAlarm = now + 1.1;
      }
    } else {
      this.nextAlarm = now;
    }
  }

  // ── Efek sesaat ─────────────────────────────────────────────────────────
  impact(strength: number): void {
    this.sfx?.impact(strength, this.pitch);
  }

  explosion(): void {
    this.sfx?.explosion(this.pitch);
  }

  cell(): void {
    this.sfx?.cell(this.pitch);
  }

  phase(phase: number): void {
    this.sfx?.phase(phase, this.pitch);
  }

  uiHover(): void {
    this.sfx?.uiHover();
  }

  uiClick(): void {
    this.sfx?.uiClick();
  }

  /** Sinematik horizon: lapisan paduan nada naik perlahan. */
  horizonStart(): void {
    if (this.ctx) this.horizon.start(this.ctx.currentTime);
  }

  /** Cahaya memutih: desis terang yang memuncak lalu hilang. */
  horizonWhite(seconds: number): void {
    if (this.ctx) this.horizon.white(this.ctx.currentTime, seconds);
  }

  /** Sinematik selesai / dibatalkan. */
  horizonStop(fade = 0.6): void {
    if (this.ctx) this.horizon.stop(this.ctx.currentTime, fade);
  }
}
