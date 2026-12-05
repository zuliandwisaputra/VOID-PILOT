import type { CameraMode } from '../world/CameraRig';
import { Screen, h } from './dom';
import { t, type StringKey } from './i18n';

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

const CAMERA_KEYS: Record<CameraMode, StringKey> = {
  chase: 'hud.camera.chase',
  cockpit: 'hud.camera.cockpit',
  cinematic: 'hud.camera.cinematic',
};

/**
 * HUD hologram di atas canvas (HTML/CSS). Sesi 3: instrumen terbang —
 * crosshair hidung, vektor kecepatan, stik virtual, panel kecepatan/gas,
 * boost, mode kamera, ajakan klik untuk mengunci mouse.
 * Sesi 4 menambah hull, energi, jarak ke horizon, fase, peringatan.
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
  private toastTimer = 0;
  private hintTimer = 0;
  private lastSpeed = -1;
  private lastBoost: boolean | null = null;
  /** Dipanggil saat pemain mengklik ajakan "klik untuk terbang". */
  onClickToFly: (() => void) | null = null;

  constructor() {
    super('hud passthrough');
    this.root = this.el;
    this.crosshair = h('div', { class: 'crosshair', attrs: { 'aria-hidden': 'true' } });
    this.velocityVector = h('div', { class: 'velocity-vector', attrs: { 'aria-hidden': 'true' } });
    this.stickDot = h('div', { class: 'stick-dot', attrs: { 'aria-hidden': 'true' } });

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

    this.clickToFly = h('button', {
      class: 'click-to-fly interactive',
      i18n: 'hud.clickToFly',
      attrs: { 'data-testid': 'click-to-fly' },
      on: { click: () => this.onClickToFly?.() },
    });
    this.toast = h('div', { class: 'toast', attrs: { role: 'status' } });
    this.hint = h('div', { class: 'controls-hint', i18n: 'hud.controlsHint' });

    this.el.append(
      this.crosshair,
      this.velocityVector,
      this.stickDot,
      h('div', { class: 'hud-br' }, speedPanel),
      this.hint,
      this.toast,
      this.clickToFly,
    );
    this.el.setAttribute('data-testid', 'hud');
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

  update(dt: number, d: FlightHudData): void {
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

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast.classList.remove('show');
    }
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) this.hint.classList.remove('show');
    }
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
