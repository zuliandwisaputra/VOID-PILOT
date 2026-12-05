/**
 * Bahan dasar sintesis: buffer noise, impulse response reverb, dan helper
 * envelope. Semua dibuat sekali saat audio dibuka.
 */

/** PRNG kecil (mulberry32) supaya noise selalu sama di setiap sesi. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Buffer noise mono yang bisa di-loop.
 * - white: rata di semua frekuensi (desis, benturan)
 * - brown: integrasi white noise (gemuruh rendah, angin luar angkasa)
 */
export function createNoiseBuffer(ctx: BaseAudioContext, seconds: number, kind: 'white' | 'brown', seed: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const r = rng(seed);
  if (kind === 'white') {
    for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  } else {
    let last = 0;
    let peak = 0;
    for (let i = 0; i < n; i++) {
      last = (last + 0.02 * (r() * 2 - 1)) / 1.02;
      d[i] = last;
      peak = Math.max(peak, Math.abs(last));
    }
    const k = 0.95 / Math.max(peak, 1e-6);
    for (let i = 0; i < n; i++) d[i] *= k;
  }
  // Sambungan loop halus: crossfade 20 ms di ujung.
  const fade = Math.min(n >> 2, Math.floor(ctx.sampleRate * 0.02));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    d[n - fade + i] = d[n - fade + i] * (1 - t) + d[i] * t;
  }
  return buf;
}

/**
 * Impulse response stereo untuk ConvolverNode: noise yang meluruh
 * eksponensial, makin gelap di ekornya (ruang luas & dingin).
 */
export function createImpulseResponse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const r = rng(77 + ch * 31);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // Filter low-pass satu kutub yang makin rapat → ekor lebih gelap.
      const a = 0.65 - 0.55 * t;
      lp += a * (r() * 2 - 1 - lp);
      const env = Math.pow(1 - t, decay) * (i < 64 ? i / 64 : 1);
      d[i] = lp * env;
    }
  }
  return buf;
}

/** Envelope serang-luruh pada AudioParam (eksponensial, tanpa klik). */
export function envelope(param: AudioParam, start: number, peak: number, attack: number, release: number): void {
  param.cancelScheduledValues(start);
  param.setValueAtTime(0.0001, start);
  param.linearRampToValueAtTime(peak, start + attack);
  param.setTargetAtTime(0.0001, start + attack, release / 4);
}

/** Pindahkan AudioParam ke nilai baru dengan halus. */
export function glide(param: AudioParam, value: number, now: number, timeConstant = 0.06): void {
  param.setTargetAtTime(value, now, timeConstant);
}
