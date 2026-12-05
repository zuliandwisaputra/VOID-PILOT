/**
 * Teks UI dua bahasa (P2: Indonesia / Inggris). Bahasa Indonesia adalah default.
 */
import type { Language } from '../core/Settings';

const id = {
  'app.tagline': 'Fly into the void. Survive the horizon.',
  'menu.play': 'Main',
  'menu.bench': 'Benchmark',
  'menu.settings': 'Pengaturan',
  'menu.credits': 'Kredit',
  'menu.hint': 'Klik layar saat terbang untuk mengunci mouse. Esc untuk jeda.',
  'menu.best': 'Skor terbaik',
  'menu.version': 'Ekspedisi Horizon · 2187',

  'loading.title': 'Menyiapkan ekspedisi',
  'loading.sky': 'Merender langit',
  'loading.shaders': 'Mengompilasi shader',
  'loading.ship': 'Memuat pesawat',
  'loading.world': 'Membangun sabuk asteroid',
  'loading.audio': 'Menyiapkan audio',
  'loading.ready': 'Siap',
  'loading.autodetect': 'Mengukur kemampuan GPU (5 detik)',
  'loading.start': 'Klik untuk mulai',

  'settings.title': 'Pengaturan',
  'settings.graphics': 'Grafis',
  'settings.preset': 'Preset grafis',
  'settings.auto': 'Deteksi ulang otomatis',
  'settings.autoRunning': 'Mengukur…',
  'settings.gpu': 'GPU',
  'settings.browser': 'Browser',
  'settings.resolution': 'Resolusi render',
  'settings.showFps': 'Tampilkan FPS',
  'settings.controls': 'Kontrol',
  'settings.sensitivity': 'Sensitivitas mouse',
  'settings.invertY': 'Balik sumbu Y',
  'settings.shake': 'Guncangan kamera',
  'settings.audio': 'Audio',
  'settings.master': 'Volume utama',
  'settings.ambient': 'Ambient',
  'settings.sfx': 'Efek suara',
  'settings.language': 'Bahasa',
  'settings.skipBriefing': 'Lewati briefing otomatis',
  'settings.back': 'Kembali',
  'settings.presetNote.low': 'Lancar di GPU integrated. Lensing setengah resolusi.',
  'settings.presetNote.medium': 'Seimbang. Film grain, bayangan 1024.',
  'settings.presetNote.high': 'Target 60 FPS di GPU kelas RTX 3050/3060.',
  'settings.presetNote.ultra': 'Berat. Motion blur, bayangan 4096, 10.000 asteroid.',
  'settings.presetNote.insane': 'Stress test. Supersampling 1,25×, 512 langkah lensing.',

  'credits.title': 'Kredit',
  'credits.back': 'Kembali',

  'briefing.skip': 'Spasi / Enter untuk lewati',
  'briefing.text':
    'Tahun 2187. Ekspedisi Horizon.\n' +
    'Kamu pilot terakhir yang tersisa.\n\n' +
    'Sinyal tanpa asal terdeteksi dari black hole KALA — "kala", waktu.\n\n' +
    'Misi: terbang menembus sabuk asteroid, kumpulkan sel energi berisi data,\n' +
    'lalu kirim semuanya sebelum pesawat melewati event horizon.\n\n' +
    'Tidak ada jalan pulang. Buat setiap detik berarti.',

  'hud.hull': 'Hull',
  'hud.energy': 'Energi',
  'hud.speed': 'm/s',
  'hud.distance': 'Jarak ke horizon',
  'hud.data': 'Data',
  'hud.dilation': 'Dilatasi waktu',
  'hud.phase1': 'Fase 1 · Sabuk asteroid',
  'hud.phase2': 'Fase 2 · Medan gravitasi',
  'hud.phase3': 'Fase 3 · Event horizon',
  'hud.warn.hull': 'Hull kritis',
  'hud.warn.gravity': 'Gravitasi menguat',
  'hud.warn.energy': 'Energi habis',
  'hud.warn.control': 'Kendali berkurang',
  'hud.uplink': 'Mengirim data',
  'hud.uplinkDone': 'Data terkirim',
  'hud.boost': 'Boost',
  'hud.camera.chase': 'Kamera belakang',
  'hud.camera.cockpit': 'Kamera kokpit',
  'hud.camera.cinematic': 'Kamera sinematik',
  'hud.clickToFly': 'Klik untuk mengunci mouse dan terbang',
  'hud.phaseBanner1': 'Lolos dari sabuk asteroid',
  'hud.phaseBanner2': 'Bertahan di medan gravitasi',
  'hud.phaseBanner3': 'Terjun melewati event horizon',
  'hud.controlsHint': 'Mouse arah · W/S gas/rem · A/D roll · Shift boost · C kamera · M audio · Esc jeda',
  'hud.throttle': 'Gas',
  'hud.objective1': 'Hindari asteroid · kumpulkan sel energi',
  'hud.objective2': 'Lawan tarikan gravitasi · debris berputar cepat',
  'hud.objective3': 'Kendali berkurang · terjun ke horizon',
  'hud.warn.proximity': 'Asteroid dekat',
  'hud.warn.course': 'Keluar jalur · kembali ke KALA',
  'hud.cells': 'Sel energi',
  'hud.missionTime': 'Waktu misi',
  'hud.kala': 'KALA',
  'hud.cellPickup': 'Sel energi diambil',
  'hud.energyGain': 'energi',
  'hud.hit': 'Benturan',
  'hud.horizonReached': 'Event horizon tercapai',
  'hud.cine.noReturn': 'Batas tanpa kembali · kendali hilang',
  'hud.cine.transmitting': 'Mengirim semua data ke Ekspedisi Horizon',
  'hud.cine.skip': 'Spasi / Enter untuk lewati',
  'hud.muted': 'Audio dibisukan · M untuk menyalakan',
  'hud.unmuted': 'Audio menyala',
  'hud.gauge.start': '70 Rs · awal',
  'hud.gauge.horizon': '1 Rs · horizon',
  'briefing.kicker': 'Transmisi masuk · Ekspedisi Horizon',

  'pause.title': 'Jeda',
  'pause.resume': 'Lanjutkan',
  'pause.restart': 'Ulangi',
  'pause.settings': 'Pengaturan',
  'pause.photo': 'Photo mode',
  'pause.menu': 'Menu utama',

  'results.title': 'Misi selesai',
  'results.subtitle': 'Data diterima. Pesawatmu kini bagian dari KALA.',
  'results.score': 'Skor',
  'results.data': 'Data terkumpul',
  'results.time': 'Waktu tempuh',
  'results.closest': 'Jarak terdekat',
  'results.collisions': 'Tabrakan',
  'results.multiplier': 'Pengali jarak',
  'results.bonus': 'Bonus tanpa tabrakan',
  'results.fpsAvg': 'FPS rata-rata',
  'results.fpsLow': 'FPS 1% low',
  'results.fpsMin': 'FPS minimum',
  'results.again': 'Main lagi',
  'results.menu': 'Menu',
  'results.newBest': 'Skor terbaik baru',
  'results.kicker': 'Event horizon · KALA',
  'results.shipClock': 'jam pesawat',
  'results.realTime': 'waktu nyata',
  'results.best': 'Skor terbaik',
  'results.performance': 'Performa',
  'results.preset': 'Preset',

  'failed.title': 'Misi gagal',
  'failed.subtitle': 'Hull mencapai 0%. Pesawat hancur sebelum data terkirim.',
  'failed.retry': 'Ulangi',
  'failed.menu': 'Menu',

  'bench.title': 'VOID BENCH',
  'bench.segment1': 'Segmen 1 · Sabuk asteroid padat',
  'bench.segment2': 'Segmen 2 · Lensing penuh',
  'bench.segment3': 'Segmen 3 · Event horizon',
  'bench.warmup': 'Pemanasan',
  'bench.cancel': 'Esc untuk batal',
  'bench.score': 'Skor VOID BENCH',
  'bench.avg': 'FPS rata-rata',
  'bench.low': 'FPS 1% low',
  'bench.min': 'FPS minimum',
  'bench.frametime': 'Frametime rata-rata',
  'bench.graph': 'Frametime per segmen',
  'bench.preset': 'Preset',
  'bench.resolution': 'Resolusi',
  'bench.gpu': 'GPU',
  'bench.browser': 'Browser',
  'bench.save': 'Simpan sebagai gambar',
  'bench.again': 'Ulangi',
  'bench.menu': 'Menu',
  'bench.history': 'Riwayat (10 terakhir)',
  'bench.historyEmpty': 'Belum ada riwayat. Hasil run ini akan jadi yang pertama.',
  'bench.vsync': 'FPS dibatasi refresh rate monitor (vsync). Untuk membandingkan GPU kuat, pakai preset lebih berat.',
  'bench.date': 'Tanggal',

  'photo.title': 'Photo mode',
  'photo.hint': 'Mouse: putar · Scroll: zoom · WASD: geser · Q/E: naik-turun · Enter: screenshot · Esc: keluar',
  'photo.saved': 'Screenshot disimpan',

  'error.webgl.title': 'WebGL2 tidak tersedia',
  'error.webgl.body':
    'Browser ini tidak bisa membuat konteks WebGL2. Aktifkan "Use graphics acceleration when available" di Settings → System pada Chrome/Edge, lalu muat ulang halaman.',
  'error.mobile.title': 'Gunakan laptop atau PC',
  'error.mobile.body':
    'VOID PILOT butuh keyboard, mouse, dan GPU desktop. Buka link ini dari laptop atau PC dengan Chrome atau Edge terbaru.',
  'error.mobile.continue': 'Tetap lanjutkan',
  'error.context.title': 'GPU berhenti merespons',
  'error.context.body': 'Konteks WebGL hilang (biasanya karena preset terlalu berat). Muat ulang halaman dan pilih preset lebih ringan.',
  'error.reload': 'Muat ulang',
};

export type StringKey = keyof typeof id;

const en: Record<StringKey, string> = {
  'app.tagline': 'Fly into the void. Survive the horizon.',
  'menu.play': 'Play',
  'menu.bench': 'Benchmark',
  'menu.settings': 'Settings',
  'menu.credits': 'Credits',
  'menu.hint': 'Click the screen while flying to lock the mouse. Esc to pause.',
  'menu.best': 'Best score',
  'menu.version': 'Horizon Expedition · 2187',

  'loading.title': 'Preparing the expedition',
  'loading.sky': 'Rendering the sky',
  'loading.shaders': 'Compiling shaders',
  'loading.ship': 'Loading the ship',
  'loading.world': 'Building the asteroid belt',
  'loading.audio': 'Preparing audio',
  'loading.ready': 'Ready',
  'loading.autodetect': 'Measuring your GPU (5 seconds)',
  'loading.start': 'Click to start',

  'settings.title': 'Settings',
  'settings.graphics': 'Graphics',
  'settings.preset': 'Graphics preset',
  'settings.auto': 'Re-run auto detect',
  'settings.autoRunning': 'Measuring…',
  'settings.gpu': 'GPU',
  'settings.browser': 'Browser',
  'settings.resolution': 'Render resolution',
  'settings.showFps': 'Show FPS',
  'settings.controls': 'Controls',
  'settings.sensitivity': 'Mouse sensitivity',
  'settings.invertY': 'Invert Y axis',
  'settings.shake': 'Camera shake',
  'settings.audio': 'Audio',
  'settings.master': 'Master volume',
  'settings.ambient': 'Ambient',
  'settings.sfx': 'Sound effects',
  'settings.language': 'Language',
  'settings.skipBriefing': 'Skip briefing automatically',
  'settings.back': 'Back',
  'settings.presetNote.low': 'Smooth on integrated GPUs. Half-resolution lensing.',
  'settings.presetNote.medium': 'Balanced. Film grain, 1024 shadows.',
  'settings.presetNote.high': 'Targets 60 FPS on RTX 3050/3060-class GPUs.',
  'settings.presetNote.ultra': 'Heavy. Motion blur, 4096 shadows, 10,000 asteroids.',
  'settings.presetNote.insane': 'Stress test. 1.25× supersampling, 512 lensing steps.',

  'credits.title': 'Credits',
  'credits.back': 'Back',

  'briefing.skip': 'Space / Enter to skip',
  'briefing.text':
    'Year 2187. The Horizon expedition.\n' +
    'You are the last pilot left.\n\n' +
    'A signal with no origin was detected from the black hole KALA — "kala", time.\n\n' +
    'Mission: fly through the asteroid belt, collect energy cells carrying data,\n' +
    'then transmit everything before the ship crosses the event horizon.\n\n' +
    'There is no way home. Make every second count.',

  'hud.hull': 'Hull',
  'hud.energy': 'Energy',
  'hud.speed': 'm/s',
  'hud.distance': 'Distance to horizon',
  'hud.data': 'Data',
  'hud.dilation': 'Time dilation',
  'hud.phase1': 'Phase 1 · Asteroid belt',
  'hud.phase2': 'Phase 2 · Gravity well',
  'hud.phase3': 'Phase 3 · Event horizon',
  'hud.warn.hull': 'Hull critical',
  'hud.warn.gravity': 'Gravity rising',
  'hud.warn.energy': 'Energy depleted',
  'hud.warn.control': 'Control reduced',
  'hud.uplink': 'Transmitting data',
  'hud.uplinkDone': 'Data transmitted',
  'hud.boost': 'Boost',
  'hud.camera.chase': 'Chase camera',
  'hud.camera.cockpit': 'Cockpit camera',
  'hud.camera.cinematic': 'Cinematic camera',
  'hud.clickToFly': 'Click to lock the mouse and fly',
  'hud.phaseBanner1': 'Escape the asteroid belt',
  'hud.phaseBanner2': 'Survive the gravity well',
  'hud.phaseBanner3': 'Dive through the event horizon',
  'hud.controlsHint': 'Mouse steer · W/S throttle/brake · A/D roll · Shift boost · C camera · M audio · Esc pause',
  'hud.throttle': 'Throttle',
  'hud.objective1': 'Avoid asteroids · collect energy cells',
  'hud.objective2': 'Fight the gravity pull · debris spinning fast',
  'hud.objective3': 'Control reduced · dive into the horizon',
  'hud.warn.proximity': 'Asteroid close',
  'hud.warn.course': 'Off course · return to KALA',
  'hud.cells': 'Energy cells',
  'hud.missionTime': 'Mission time',
  'hud.kala': 'KALA',
  'hud.cellPickup': 'Energy cell collected',
  'hud.energyGain': 'energy',
  'hud.hit': 'Impact',
  'hud.horizonReached': 'Event horizon reached',
  'hud.cine.noReturn': 'Point of no return · controls lost',
  'hud.cine.transmitting': 'Transmitting all data to the Horizon Expedition',
  'hud.cine.skip': 'Space / Enter to skip',
  'hud.muted': 'Audio muted · press M to unmute',
  'hud.unmuted': 'Audio on',
  'hud.gauge.start': '70 Rs · start',
  'hud.gauge.horizon': '1 Rs · horizon',
  'briefing.kicker': 'Incoming transmission · Horizon Expedition',

  'pause.title': 'Paused',
  'pause.resume': 'Resume',
  'pause.restart': 'Restart',
  'pause.settings': 'Settings',
  'pause.photo': 'Photo mode',
  'pause.menu': 'Main menu',

  'results.title': 'Mission complete',
  'results.subtitle': 'Data received. Your ship is now part of KALA.',
  'results.score': 'Score',
  'results.data': 'Data collected',
  'results.time': 'Flight time',
  'results.closest': 'Closest approach',
  'results.collisions': 'Collisions',
  'results.multiplier': 'Distance multiplier',
  'results.bonus': 'No-collision bonus',
  'results.fpsAvg': 'Average FPS',
  'results.fpsLow': '1% low FPS',
  'results.fpsMin': 'Minimum FPS',
  'results.again': 'Play again',
  'results.menu': 'Menu',
  'results.newBest': 'New best score',
  'results.kicker': 'Event horizon · KALA',
  'results.shipClock': 'ship clock',
  'results.realTime': 'real time',
  'results.best': 'Best score',
  'results.performance': 'Performance',
  'results.preset': 'Preset',

  'failed.title': 'Mission failed',
  'failed.subtitle': 'Hull reached 0%. The ship was destroyed before the data was sent.',
  'failed.retry': 'Retry',
  'failed.menu': 'Menu',

  'bench.title': 'VOID BENCH',
  'bench.segment1': 'Segment 1 · Dense asteroid belt',
  'bench.segment2': 'Segment 2 · Full lensing',
  'bench.segment3': 'Segment 3 · Event horizon',
  'bench.warmup': 'Warming up',
  'bench.cancel': 'Esc to cancel',
  'bench.score': 'VOID BENCH score',
  'bench.avg': 'Average FPS',
  'bench.low': '1% low FPS',
  'bench.min': 'Minimum FPS',
  'bench.frametime': 'Average frametime',
  'bench.graph': 'Frametime per segment',
  'bench.preset': 'Preset',
  'bench.resolution': 'Resolution',
  'bench.gpu': 'GPU',
  'bench.browser': 'Browser',
  'bench.save': 'Save as image',
  'bench.again': 'Run again',
  'bench.menu': 'Menu',
  'bench.history': 'History (last 10)',
  'bench.historyEmpty': 'No history yet. This run will be the first.',
  'bench.vsync': 'FPS is capped by the monitor refresh rate (vsync). To compare strong GPUs, use a heavier preset.',
  'bench.date': 'Date',

  'photo.title': 'Photo mode',
  'photo.hint': 'Mouse: orbit · Scroll: zoom · WASD: pan · Q/E: up-down · Enter: screenshot · Esc: exit',
  'photo.saved': 'Screenshot saved',

  'error.webgl.title': 'WebGL2 is not available',
  'error.webgl.body':
    'This browser could not create a WebGL2 context. Turn on "Use graphics acceleration when available" in Chrome/Edge Settings → System, then reload the page.',
  'error.mobile.title': 'Use a laptop or PC',
  'error.mobile.body': 'VOID PILOT needs a keyboard, a mouse and a desktop GPU. Open this link on a laptop or PC with the latest Chrome or Edge.',
  'error.mobile.continue': 'Continue anyway',
  'error.context.title': 'The GPU stopped responding',
  'error.context.body': 'The WebGL context was lost (usually because the preset is too heavy). Reload the page and pick a lighter preset.',
  'error.reload': 'Reload',
};

const tables: Record<Language, Record<StringKey, string>> = { id, en };
let current: Language = 'id';
const listeners = new Set<() => void>();

export function setLanguage(lang: Language): void {
  if (lang === current) return;
  current = lang;
  document.documentElement.lang = lang;
  for (const fn of listeners) fn();
}

export function getLanguage(): Language {
  return current;
}

export function onLanguageChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key: StringKey): string {
  return tables[current][key] ?? key;
}

/** Format angka sesuai bahasa (pemisah ribuan & desimal). */
export function fmt(value: number, digits = 0): string {
  return value.toLocaleString(current === 'id' ? 'id-ID' : 'en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Isi semua elemen ber-atribut data-i18n di dalam root. */
export function translateTree(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as StringKey);
  });
}
