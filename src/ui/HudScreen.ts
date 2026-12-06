import type { CameraMode } from '../world/CameraRig';
import { Screen, formatClock, h } from './dom';
import { fmt, t, type StringKey } from './i18n';

export interface FlightHudData {
  speed: number;
  /** 0..1 posisi kecepatan aktual & target di bar gas. */
  speedT: number;
  targetT: number;
  boosting: boolean;
  /** Posisi layar (px) titik bidik hidung & vektor kecepatan; null = di belakang kamera. */
  aim: { x: number; y: number } | null;
  velocity: { x: number; y: number } | null;
  /** Defleksi stik virtual -1..1. */
  stickX: number;
  stickY: number;
}

/** Penanda layar: posisi (px), apakah di dalam layar, dan sudut panah jika di tepi. */
export interface ScreenMarker {
  x: number;
  y: number;
  onScreen: boolean;
  angle: number;
  visible: boolean;
}

export interface MissionHudData {
  phase: 1 | 2 | 3;
  hull: number;
  energy: number;
  dataTB: number;
  cells: number;
  cellsTotal: number;
  distanceRs: number;
  missionTime: number;
  dilation: number;
  fps: number;
  showFps: boolean;
  warnHull: boolean;
  warnEnergy: boolean;
  warnGravity: boolean;
  warnProximity: boolean;
  warnCourse: boolean;
  warnControl: boolean;
  kala: ScreenMarker;
  cell: ScreenMarker;
  cellDistance: number;
}

/** Data overlay sinematik event horizon. */
export interface CinematicHudData {
  /** 0..1 bilah sinema. */
  letterbox: number;
  caption: 'none' | 'noReturn' | 'uplink' | 'uplinkDone';
  /** 0..1 kemajuan pengiriman data. */
  uplink: number;
  dataTB: number;
  dilation: number;
  distanceRs: number;
  /** Tampilkan petunjuk lewati. */
  skippable: boolean;
}

const CAMERA_KEYS: Record<CameraMode, StringKey> = {
  chase: 'hud.camera.chase',
  cockpit: 'hud.camera.cockpit',
  cinematic: 'hud.camera.cinematic',
};
const PHASE_KEYS: Record<1 | 2 | 3, [StringKey, StringKey, StringKey]> = {
  1: ['hud.phase1', 'hud.objective1', 'hud.phaseBanner1'],
  2: ['hud.phase2', 'hud.objective2', 'hud.phaseBanner2'],
  3: ['hud.phase3', 'hud.objective3', 'hud.phaseBanner3'],
};
type WarnId = 'hull' | 'energy' | 'gravity' | 'proximity' | 'course' | 'control';
const WARN_KEYS: Record<WarnId, StringKey> = {
  hull: 'hud.warn.hull',
  energy: 'hud.warn.energy',
  gravity: 'hud.warn.gravity',
  proximity: 'hud.warn.proximity',
  course: 'hud.warn.course',
  control: 'hud.warn.control',
};

/** Posisi pada skala log jarak (70 Rs kiri → 1 Rs kanan), 0..1. */
function gaugeT(rs: number): number {
  const r = Math.min(70, Math.max(1, rs));
  return 1 - Math.log(r) / Math.log(70);
}

/**
 * HUD hologram di atas canvas (HTML/CSS, PRD: bukan WebGL):
 * fase & tujuan (kiri atas), jarak ke horizon skala log (tengah atas), jam
 * misi + dilatasi + FPS (kanan atas), hull/energi/data (kiri bawah),
 * kecepatan & gas (kanan bawah), crosshair, vektor kecepatan, penanda KALA
 * & sel energi, peringatan, banner fase, kilatan benturan.
 * DOM hanya disentuh jika nilai yang ditampilkan berubah.
 */
export class HudScreen extends Screen {
  readonly root: HTMLElement;
  private readonly crosshair: HTMLElement;
  private readonly velocityVector: HTMLElement;
  private readonly stickDot: HTMLElement;
  private readonly speedValue: HTMLElement;
  private readonly throttleFill: HTMLElement;
  private readonly throttleMarker: HTMLElement;
  private readonly boostLabel: HTMLElement;
  private readonly cameraLabel: HTMLElement;
  private readonly clickToFly: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly hint: HTMLElement;
  // Misi
  private readonly phaseLabel: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly distValue: HTMLElement;
  private readonly distSub: HTMLElement;
  private readonly gaugeMarker: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly dilationValue: HTMLElement;
  private readonly fpsRow: HTMLElement;
  private readonly fpsValue: HTMLElement;
  private readonly hullMeter: HTMLElement;
  private readonly hullFill: HTMLElement;
  private readonly hullGhost: HTMLElement;
  private readonly hullValue: HTMLElement;
  private readonly energyMeter: HTMLElement;
  private readonly energyFill: HTMLElement;
  private readonly energyGhost: HTMLElement;
  private readonly energyValue: HTMLElement;
  private readonly dataValue: HTMLElement;
  private readonly cellsValue: HTMLElement;
  private readonly warnings = {} as Record<WarnId, HTMLElement>;
  private readonly banner: HTMLElement;
  private readonly bannerN: HTMLElement;
  private readonly bannerT: HTMLElement;
  private readonly kalaMarker: HTMLElement;
  private readonly cellMarker: HTMLElement;
  private readonly cellDist: HTMLElement;
  private readonly hitFlash: HTMLElement;
  private readonly missionEls: HTMLElement[];
  // Sinematik
  private readonly cineBars: HTMLElement[];
  private readonly cineLine: HTMLElement;
  private readonly cineUplink: HTMLElement;
  private readonly cineUplinkLabel: HTMLElement;
  private readonly cineUplinkPct: HTMLElement;
  private readonly cineUplinkFill: HTMLElement;
  private readonly cineReadout: HTMLElement;
  private readonly cineSkip: HTMLElement;
  private readonly cineLast = { caption: '', pct: -1, readout: '', bars: -1, skip: false };

  private toastTimer = 0;
  private hintTimer = 0;
  private hitTimer = 0;
  private lastSpeed = -1;
  private lastBoost: boolean | null = null;
  private last = {
    phase: 0,
    hull: -1,
    energy: -1,
    data: -1,
    cells: -1,
    dist: -1,
    clock: '',
    dil: -1,
    fps: -1,
    showFps: true,
    hullCrit: false,
    energyCrit: false,
    cellDist: -1,
  };
  private readonly warnState = {} as Record<WarnId, boolean>;
  /** Dipanggil saat pemain mengklik ajakan "klik untuk terbang". */
  onClickToFly: (() => void) | null = null;

  constructor() {
    super('hud passthrough');
    this.root = this.el;
    this.crosshair = h('div', { class: 'crosshair', attrs: { 'aria-hidden': 'true' } });
    this.velocityVector = h('div', { class: 'velocity-vector', attrs: { 'aria-hidden': 'true' } });
    this.stickDot = h('div', { class: 'stick-dot', attrs: { 'aria-hidden': 'true' } });

    // ── Kanan bawah: kecepatan ────────────────────────────────────────────
    this.speedValue = h('span', { class: 'speed value', text: '0' });
    this.throttleFill = h('i');
    this.throttleMarker = h('b');
    this.boostLabel = h('div', { class: 'boost', i18n: 'hud.boost' });
    this.cameraLabel = h('div', { class: 'cam', i18n: 'hud.camera.chase' });
    const speedPanel = h(
      'div',
      { class: 'panel speed-panel', attrs: { 'data-testid': 'hud-speed' } },
      h('div', {}, this.speedValue, h('span', { class: 'unit', i18n: 'hud.speed' })),
      h('div', { class: 'throttle', attrs: { 'aria-label': t('hud.throttle') } }, this.throttleFill, this.throttleMarker),
      this.boostLabel,
      this.cameraLabel,
    );

    // ── Kiri atas: fase ───────────────────────────────────────────────────
    this.phaseLabel = h('div', { class: 'phase', i18n: 'hud.phase1', attrs: { 'data-testid': 'hud-phase' } });
    this.objective = h('div', { class: 'phase-sub', i18n: 'hud.objective1' });
    const tl = h('div', { class: 'hud-tl mission' }, h('div', { class: 'phase-tag' }, h('i'), this.phaseLabel), this.objective);

    // ── Tengah atas: jarak ke horizon (skala log) ─────────────────────────
    this.distValue = h('span', { class: 'dist value', text: '69,0' });
    this.distSub = h('span', { class: 'dist-sub', text: '' });
    this.gaugeMarker = h('div', { class: 'marker' });
    const scale = h('div', { class: 'scale' });
    for (const r of [70, 50, 34, 20, 12, 6, 3, 1]) {
      const phase = r === 34 || r === 12;
      const x = `${(gaugeT(r) * 100).toFixed(2)}%`;
      scale.append(h('div', { class: phase ? 'tick phase' : 'tick', style: { left: x } }));
      if (phase || r === 70 || r === 1) scale.append(h('div', { class: phase ? 'tick-label phase' : 'tick-label', text: `${r}`, style: { left: x } }));
    }
    scale.append(this.gaugeMarker);
    const gauge = h(
      'div',
      { class: 'hud-tc horizon-gauge mission', attrs: { 'data-testid': 'hud-distance' } },
      h('div', { class: 'label', i18n: 'hud.distance' }),
      h('div', { class: 'readout-row' }, this.distValue, h('span', { class: 'unit', text: 'km' }), this.distSub),
      scale,
    );

    // ── Kanan atas: jam misi ──────────────────────────────────────────────
    this.clock = h('div', { class: 'clock value', text: '00:00.0' });
    this.dilationValue = h('span', { class: 'value', text: '1,000×' });
    this.fpsValue = h('span', { class: 'value', text: '--' });
    this.fpsRow = h('div', { class: 'fps' }, h('span', { text: 'FPS ' }), this.fpsValue);
    const tr = h(
      'div',
      { class: 'hud-tr mission', attrs: { 'data-testid': 'hud-clock' } },
      h('div', { class: 'label', i18n: 'hud.missionTime' }),
      this.clock,
      h('div', { class: 'dilation' }, h('span', { i18n: 'hud.dilation' }), ' ', this.dilationValue),
      this.fpsRow,
    );

    // ── Kiri bawah: hull, energi, data ────────────────────────────────────
    const meter = (cls: string, key: StringKey): [HTMLElement, HTMLElement, HTMLElement, HTMLElement] => {
      const ghost = h('i', { class: 'fill ghost' });
      const fill = h('i', { class: 'fill' });
      const value = h('span', { class: 'value', text: '100' });
      const el = h('div', { class: `meter ${cls}` }, h('span', { class: 'label', i18n: key }), h('div', { class: 'track' }, ghost, fill), value);
      return [el, fill, ghost, value];
    };
    [this.hullMeter, this.hullFill, this.hullGhost, this.hullValue] = meter('hull', 'hud.hull');
    [this.energyMeter, this.energyFill, this.energyGhost, this.energyValue] = meter('energy', 'hud.energy');
    this.dataValue = h('span', { class: 'value', text: '0 TB' });
    this.cellsValue = h('span', { class: 'value cells', text: '0 / 0' });
    const bl = h(
      'div',
      { class: 'hud-bl mission' },
      h(
        'div',
        { class: 'panel gauge-panel', attrs: { 'data-testid': 'hud-status' } },
        this.hullMeter,
        this.energyMeter,
        h('div', { class: 'data-readout' }, h('span', { class: 'label', i18n: 'hud.data' }), this.dataValue),
        h('div', { class: 'data-readout sub' }, h('span', { class: 'label', i18n: 'hud.cells' }), this.cellsValue),
      ),
    );

    // ── Peringatan, banner, penanda ───────────────────────────────────────
    const warnBox = h('div', { class: 'hud-warn warnings mission', attrs: { 'data-testid': 'hud-warnings', role: 'alert' } });
    for (const id of Object.keys(WARN_KEYS) as WarnId[]) {
      const soft = id === 'gravity' || id === 'control';
      const el = h('div', { class: soft ? 'warning soft' : 'warning', i18n: WARN_KEYS[id], style: { display: 'none' } });
      this.warnings[id] = el;
      this.warnState[id] = false;
      warnBox.append(el);
    }
    this.bannerN = h('div', { class: 'n', text: '' });
    this.bannerT = h('div', { class: 't', text: '' });
    this.banner = h('div', { class: 'phase-banner', attrs: { 'data-testid': 'phase-banner' } }, this.bannerN, this.bannerT);
    this.kalaMarker = h('div', { class: 'target-marker mission', attrs: { 'aria-hidden': 'true' } }, h('span', { i18n: 'hud.kala' }));
    this.cellDist = h('span', { text: '' });
    this.cellMarker = h('div', { class: 'cell-marker mission', attrs: { 'aria-hidden': 'true' } }, h('b'), this.cellDist);
    this.hitFlash = h('div', { class: 'hit-flash' });

    this.clickToFly = h('button', {
      class: 'click-to-fly interactive',
      i18n: 'hud.clickToFly',
      attrs: { 'data-testid': 'click-to-fly' },
      on: { click: () => this.onClickToFly?.() },
    });
    this.toast = h('div', { class: 'toast', attrs: { role: 'status' } });
    this.hint = h('div', { class: 'controls-hint', i18n: 'hud.controlsHint' });

    // ── Overlay sinematik (bilah film + subjudul) ─────────────────────────
    this.cineBars = [h('div', { class: 'cine-bar top' }), h('div', { class: 'cine-bar bottom' })];
    this.cineLine = h('div', { class: 'cine-line', attrs: { 'data-testid': 'cine-caption' } });
    this.cineUplinkLabel = h('span', { i18n: 'hud.uplink' });
    this.cineUplinkPct = h('span', { class: 'value', text: '0%' });
    this.cineUplinkFill = h('i');
    this.cineUplink = h(
      'div',
      { class: 'uplink', attrs: { 'data-testid': 'cine-uplink' } },
      h('div', { class: 'row' }, this.cineUplinkLabel, this.cineUplinkPct),
      h('div', { class: 'track' }, this.cineUplinkFill),
    );
    this.cineReadout = h('div', { class: 'cine-readout' });
    this.cineSkip = h('div', { class: 'cine-skip', i18n: 'hud.cine.skip' });
    const cine = h(
      'div',
      { class: 'cine', attrs: { 'aria-live': 'polite' } },
      ...this.cineBars,
      h('div', { class: 'cine-caption' }, h('div', { class: 'cine-kicker', i18n: 'hud.phase3' }), this.cineLine, this.cineUplink),
      this.cineReadout,
      this.cineSkip,
    );

    this.el.append(
      this.hitFlash,
      this.kalaMarker,
      this.cellMarker,
      this.crosshair,
      this.velocityVector,
      this.stickDot,
      tl,
      gauge,
      tr,
      bl,
      h('div', { class: 'hud-br' }, speedPanel),
      warnBox,
      this.banner,
      this.hint,
      this.toast,
      this.clickToFly,
      cine,
    );
    this.missionEls = [tl, gauge, tr, bl, warnBox, this.kalaMarker, this.cellMarker];
    this.el.setAttribute('data-testid', 'hud');
  }

  /** Tampilkan/sembunyikan instrumen misi (mis. disembunyikan saat briefing). */
  setMissionVisible(on: boolean): void {
    this.el.classList.toggle('no-mission', !on);
  }

  /** Mode sinematik: instrumen disembunyikan, bilah film & subjudul tampil. */
  setCinematic(on: boolean): void {
    this.el.classList.toggle('cinematic', on);
    if (!on) {
      for (const b of this.cineBars) b.style.transform = 'scaleY(0)';
      this.cineLast.caption = '';
      this.cineLast.bars = -1;
      this.cineLast.pct = -1;
    }
  }

  updateCinematic(d: CinematicHudData): void {
    const L = this.cineLast;
    const bars = Math.round(d.letterbox * 100);
    if (bars !== L.bars) {
      for (const b of this.cineBars) b.style.transform = `scaleY(${(bars / 100).toFixed(2)})`;
      L.bars = bars;
    }
    if (d.caption !== L.caption) {
      L.caption = d.caption;
      this.cineLine.classList.toggle('show', d.caption !== 'none');
      if (d.caption === 'noReturn') this.setCineText(this.cineLine, 'hud.cine.noReturn');
      if (d.caption === 'uplinkDone') {
        this.setCineText(this.cineLine, 'hud.uplinkDone');
        this.cineLine.textContent = `${t('hud.uplinkDone')} · ${fmt(d.dataTB)} TB`;
      }
      if (d.caption === 'uplink') this.setCineText(this.cineLine, 'hud.cine.transmitting');
      this.cineUplink.classList.toggle('show', d.caption === 'uplink' || d.caption === 'uplinkDone');
    }
    const pct = Math.round(d.uplink * 100);
    if (pct !== L.pct) {
      this.cineUplinkPct.textContent = `${pct}%`;
      this.cineUplinkFill.style.width = `${pct}%`;
      L.pct = pct;
    }
    const readout = `${t('hud.dilation')} ${fmt(d.dilation, 3)}× · ${fmt(d.distanceRs, 3)} Rs`;
    if (readout !== L.readout) {
      this.cineReadout.textContent = readout;
      L.readout = readout;
    }
    if (d.skippable !== L.skip) {
      this.cineSkip.classList.toggle('show', d.skippable);
      L.skip = d.skippable;
    }
  }

  private setCineText(el: HTMLElement, key: StringKey): void {
    el.dataset.i18n = key;
    el.textContent = t(key);
  }

  /** Tampilkan petunjuk kontrol beberapa detik di awal penerbangan. */
  showControlsHint(seconds = 9): void {
    this.hintTimer = seconds;
    this.hint.classList.add('show');
  }

  setClickToFly(show: boolean): void {
    this.clickToFly.style.display = show ? '' : 'none';
  }

  setCameraMode(mode: CameraMode, announce = true): void {
    this.cameraLabel.dataset.i18n = CAMERA_KEYS[mode];
    this.cameraLabel.textContent = t(CAMERA_KEYS[mode]);
    if (announce) this.showToast(t(CAMERA_KEYS[mode]));
  }

  showToast(text: string, seconds = 1.6): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    this.toastTimer = seconds;
  }

  /** Banner besar pergantian fase. */
  showPhaseBanner(phase: 1 | 2 | 3): void {
    const keys = PHASE_KEYS[phase];
    this.bannerN.textContent = t(keys[0]).split('·')[0].trim();
    this.bannerT.textContent = t(keys[2]);
    this.banner.classList.remove('show');
    // Paksa reflow supaya animasi CSS diputar ulang.
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
  }

  /** Kilatan merah di tepi layar saat benturan. */
  flashHit(strength: number): void {
    this.hitFlash.style.setProperty('--hit', strength.toFixed(2));
    this.hitFlash.classList.add('on');
    this.hitTimer = 0.12;
  }

  /** Sembunyikan pesan sementara (toast, petunjuk kontrol), mis. saat layar gagal. */
  clearTransient(): void {
    this.toastTimer = this.hintTimer = 0;
    this.toast.classList.remove('show');
    this.hint.classList.remove('show');
  }

  /** Reset tampilan (misi baru). */
  reset(): void {
    this.last.phase = 0;
    this.last.hull = -1;
    this.last.energy = -1;
    this.banner.classList.remove('show');
    this.hitFlash.classList.remove('on');
    this.hullGhost.style.transition = 'none';
    this.energyGhost.style.transition = 'none';
    this.hullGhost.style.width = '100%';
    this.energyGhost.style.width = '100%';
    void this.hullGhost.offsetWidth;
    this.hullGhost.style.transition = '';
    this.energyGhost.style.transition = '';
  }

  update(dt: number, d: FlightHudData, m: MissionHudData | null): void {
    const speed = Math.round(d.speed);
    if (speed !== this.lastSpeed) {
      this.speedValue.textContent = String(speed);
      this.lastSpeed = speed;
    }
    this.throttleFill.style.width = `${(d.speedT * 100).toFixed(1)}%`;
    this.throttleMarker.style.left = `calc(${(d.targetT * 100).toFixed(1)}% - 1px)`;
    if (d.boosting !== this.lastBoost) {
      this.boostLabel.classList.toggle('on', d.boosting);
      this.lastBoost = d.boosting;
    }
    place(this.crosshair, d.aim);
    place(this.velocityVector, d.velocity);
    if (d.aim) {
      this.stickDot.style.display = '';
      const r = 46;
      this.stickDot.style.transform = `translate3d(${(d.aim.x + d.stickX * r).toFixed(1)}px, ${(d.aim.y - d.stickY * r).toFixed(1)}px, 0)`;
      this.stickDot.style.opacity = String(Math.min(1, Math.hypot(d.stickX, d.stickY) * 6));
    } else {
      this.stickDot.style.display = 'none';
    }
    if (m) this.updateMission(m);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast.classList.remove('show');
    }
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) this.hint.classList.remove('show');
    }
    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) this.hitFlash.classList.remove('on');
    }
  }

  private updateMission(m: MissionHudData): void {
    const L = this.last;
    if (m.phase !== L.phase) {
      const keys = PHASE_KEYS[m.phase];
      this.phaseLabel.dataset.i18n = keys[0];
      this.phaseLabel.textContent = t(keys[0]);
      this.objective.dataset.i18n = keys[1];
      this.objective.textContent = t(keys[1]);
      this.el.dataset.phase = String(m.phase);
      L.phase = m.phase;
    }
    // Hull & energi (bilangan bulat persen).
    const hull = Math.round(m.hull * 100);
    if (hull !== L.hull) {
      this.hullFill.style.width = `${hull}%`;
      this.hullGhost.style.width = `${hull}%`;
      this.hullValue.textContent = `${hull}%`;
      L.hull = hull;
    }
    const hullCrit = m.hull < 0.3;
    if (hullCrit !== L.hullCrit) {
      this.hullMeter.classList.toggle('is-critical', hullCrit);
      L.hullCrit = hullCrit;
    }
    const energy = Math.round(m.energy * 100);
    if (energy !== L.energy) {
      this.energyFill.style.width = `${energy}%`;
      this.energyGhost.style.width = `${energy}%`;
      this.energyValue.textContent = `${energy}%`;
      L.energy = energy;
    }
    const energyCrit = m.energy < 0.15;
    if (energyCrit !== L.energyCrit) {
      this.energyMeter.classList.toggle('is-critical', energyCrit);
      L.energyCrit = energyCrit;
    }
    if (m.dataTB !== L.data) {
      this.dataValue.textContent = `${fmt(m.dataTB)} TB`;
      L.data = m.dataTB;
    }
    if (m.cells !== L.cells) {
      this.cellsValue.textContent = `${m.cells} / ${m.cellsTotal}`;
      L.cells = m.cells;
    }
    // Jarak ke horizon: (r − 1 Rs) dalam km (1 Rs = 1 km di dunia ini).
    const dist = Math.round(Math.max(0, m.distanceRs - 1) * 10);
    if (dist !== L.dist) {
      this.distValue.textContent = fmt(dist / 10, 1);
      this.distSub.textContent = `${fmt(m.distanceRs, 1)} Rs`;
      this.gaugeMarker.style.left = `${(gaugeT(m.distanceRs) * 100).toFixed(2)}%`;
      L.dist = dist;
    }
    const clock = formatClock(m.missionTime);
    if (clock !== L.clock) {
      this.clock.textContent = clock;
      L.clock = clock;
    }
    const dil = Math.round(m.dilation * 1000);
    if (dil !== L.dil) {
      this.dilationValue.textContent = `${fmt(dil / 1000, 3)}×`;
      L.dil = dil;
    }
    if (m.showFps !== L.showFps) {
      this.fpsRow.style.display = m.showFps ? '' : 'none';
      L.showFps = m.showFps;
    }
    const fps = Math.round(m.fps);
    if (m.showFps && fps !== L.fps) {
      this.fpsValue.textContent = String(fps);
      L.fps = fps;
    }
    this.setWarn('hull', m.warnHull);
    this.setWarn('energy', m.warnEnergy);
    this.setWarn('gravity', m.warnGravity);
    this.setWarn('proximity', m.warnProximity);
    this.setWarn('course', m.warnCourse);
    this.setWarn('control', m.warnControl);

    marker(this.kalaMarker, m.kala);
    marker(this.cellMarker, m.cell);
    if (m.cell.visible) {
      const cd = Math.round(m.cellDistance / 10);
      if (cd !== L.cellDist) {
        this.cellDist.textContent = m.cellDistance >= 1000 ? `${fmt(m.cellDistance / 1000, 1)} km` : `${cd * 10} m`;
        L.cellDist = cd;
      }
    }
  }

  private setWarn(id: WarnId, on: boolean): void {
    if (this.warnState[id] === on) return;
    this.warnState[id] = on;
    this.warnings[id].style.display = on ? '' : 'none';
  }

  /** Elemen misi (untuk tes): apakah HUD misi aktif. */
  get missionElements(): readonly HTMLElement[] {
    return this.missionEls;
  }
}

function place(el: HTMLElement, p: { x: number; y: number } | null): void {
  if (!p) {
    el.style.display = 'none';
    return;
  }
  el.style.display = '';
  el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
}

function marker(el: HTMLElement, m: ScreenMarker): void {
  if (!m.visible) {
    if (el.style.display !== 'none') el.style.display = 'none';
    return;
  }
  if (el.style.display === 'none') el.style.display = '';
  el.classList.toggle('offscreen', !m.onScreen);
  el.style.transform = m.onScreen
    ? `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0)`
    : `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0) rotate(${m.angle.toFixed(3)}rad)`;
}
