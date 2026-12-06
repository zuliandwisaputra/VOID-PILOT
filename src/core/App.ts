import { PerspectiveCamera, Scene } from 'three';
import { AudioEngine, type AudioFrame } from '../audio/AudioEngine';
import { CAMERA, STORAGE_KEYS } from '../config/constants';
import { getPreset, isPresetId, type GraphicsPreset, type PresetId } from '../config/presets';
import { BenchmarkScene } from '../scenes/BenchmarkScene';
import { GameScene } from '../scenes/GameScene';
import { LoadingScene } from '../scenes/LoadingScene';
import { MenuScene } from '../scenes/MenuScene';
import { t } from '../ui/i18n';
import { UI } from '../ui/UI';
import { World } from '../world/World';
import type { Capabilities } from './Capabilities';
import { Debug } from './Debug';
import { installDebugApi } from './DebugApi';
import { FrameStats } from './FrameStats';
import { GameLoop } from './GameLoop';
import { Input } from './Input';
import { Renderer } from './Renderer';
import { Settings } from './Settings';
import { StateMachine } from './StateMachine';

export type StateId = 'loading' | 'menu' | 'game' | 'benchmark';

/**
 * Orkestrator utama: memegang renderer, loop, input, pengaturan, dunia 3D,
 * UI, dan state machine (loading → menu → game / benchmark).
 */
export class App {
  readonly caps: Capabilities;
  readonly settings = new Settings();
  readonly renderer: Renderer;
  readonly input: Input;
  readonly loop: GameLoop;
  readonly frameStats = new FrameStats();
  readonly states = new StateMachine<StateId>();
  readonly debug: Debug;
  readonly ui: UI;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly world: World;
  preset: GraphicsPreset;
  /** Skala waktu dunia (dilatasi waktu, jeda). */
  timeScale = 1;
  /** Audio prosedural (Web Audio). */
  readonly audio: AudioEngine;
  /** Keadaan audio per frame — diisi scene aktif (lihat resetAudioFrame). */
  readonly audioFrame: AudioFrame = { engine: false, thrust: 0, speed: 0, boost: 0, pitch: 1, proximity: 0, alarm: false, paused: false };
  /** Durasi frame terakhir (ms), untuk statistik FPS run. */
  frameMs = 0;
  /** Dipanggil sekali tepat setelah frame dirender (mis. ambil gambar kanvas). */
  afterRender: (() => void) | null = null;
  /** `?preset=` di URL memaksa preset (deteksi otomatis dilewati). */
  readonly forcedPreset: boolean;

  private readonly scenes: { menu: MenuScene; game: GameScene; bench: BenchmarkScene };
  private presetListeners = new Set<(p: GraphicsPreset) => void>();

  constructor(stage: HTMLElement, uiRoot: HTMLElement, caps: Capabilities) {
    this.caps = caps;
    // `?preset=low` di URL memaksa preset untuk sesi ini saja (tes & link berbagi).
    const forced = new URLSearchParams(location.search).get('preset');
    this.forcedPreset = isPresetId(forced);
    this.preset = getPreset(isPresetId(forced) ? forced : this.settings.get('preset'));
    this.audio = new AudioEngine(this.settings);
    this.renderer = new Renderer(stage);
    this.input = new Input(this.renderer.canvas);
    this.camera = new PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
    this.renderer.on('resize', ({ width, height }) => {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    });

    const debugOn = new URLSearchParams(location.search).has('debug');
    this.debug = new Debug(this.renderer.three, debugOn);

    this.ui = new UI(
      uiRoot,
      this.settings,
      {
        play: () => this.states.go('game'),
        bench: () => this.states.go('benchmark'),
        settings: () => this.ui.settingsScreen.open(() => this.ui.only(this.ui.menu)),
        credits: () => this.ui.only(this.ui.credits),
      },
      {
        settings: this.settings,
        caps: this.caps,
        resolutionText: () => this.resolutionText(),
        setPreset: (id) => this.setPreset(id, true),
        runAutoDetect: () => this.runAutoDetect('settings'),
      },
      () => this.ui.only(this.ui.menu),
    );

    this.setupUiSounds(uiRoot);
    this.world = new World(this);
    this.scenes = { menu: new MenuScene(this), game: new GameScene(this), bench: new BenchmarkScene(this) };
    this.states.register(new LoadingScene(this));
    this.states.register(this.scenes.menu);
    this.states.register(this.scenes.game);
    this.states.register(this.scenes.bench);

    this.setupDebugGui();
    this.loop = new GameLoop(this.frame);
    installDebugApi(this);
  }

  /** Scene misi (dipakai API debug/tes). */
  get gameScene(): GameScene {
    return this.scenes.game;
  }

  /** Scene VOID BENCH (dipakai API debug/tes). */
  get benchScene(): BenchmarkScene {
    return this.scenes.bench;
  }

  /**
   * Deteksi otomatis saat game dibuka pertama kali (PRD), kecuali preset
   * dipaksa lewat URL, sudah dipilih manual, atau mode screenshot.
   */
  shouldAutoDetect(): boolean {
    const q = new URLSearchParams(location.search);
    if (this.forcedPreset || q.has('shot') || q.has('noui') || q.has('nodetect')) return false;
    return !this.settings.get('autoDetectDone') && this.settings.get('presetAuto');
  }

  /** Jalankan deteksi preset otomatis (5 detik), lalu kembali ke menu/Pengaturan. */
  runAutoDetect(then: 'menu' | 'settings'): Promise<void> {
    return new Promise((resolve) => this.states.go('benchmark', { mode: 'detect', then, done: resolve }));
  }

  start(): void {
    this.applyPreset();
    this.loop.start();
    this.states.go('loading');
  }

  /** Audio kembali ke keadaan menu (hanya ambient). */
  resetAudioFrame(): void {
    const f = this.audioFrame;
    f.engine = false;
    f.thrust = f.speed = f.boost = f.proximity = 0;
    f.pitch = 1;
    f.alarm = false;
    f.paused = false;
  }

  /** Bunyi halus saat kursor melewati / mengklik tombol UI. */
  private setupUiSounds(uiRoot: HTMLElement): void {
    let hovered: Element | null = null;
    uiRoot.addEventListener('pointerover', (e) => {
      const b = (e.target as Element | null)?.closest?.('button') ?? null;
      if (b && b !== hovered) this.audio.uiHover();
      hovered = b;
    });
    uiRoot.addEventListener('click', (e) => {
      if ((e.target as Element | null)?.closest?.('button')) this.audio.uiClick();
    });
  }

  // ── Preset grafis ───────────────────────────────────────────────────────
  setPreset(id: PresetId, manual = true): void {
    if (manual) this.settings.set('presetAuto', false);
    this.settings.set('preset', id);
    if (this.preset.id === id) return;
    this.preset = getPreset(id);
    this.applyPreset();
  }

  onPresetChange(fn: (p: GraphicsPreset) => void): () => void {
    this.presetListeners.add(fn);
    return () => this.presetListeners.delete(fn);
  }

  private applyPreset(): void {
    this.renderer.applyPreset(this.preset);
    this.world.applyPreset(this.preset);
    for (const fn of this.presetListeners) fn(this.preset);
    this.guiState.preset = this.preset.id;
    this.refreshMenuInfo();
  }

  resolutionText(): string {
    const s = this.renderer.drawingBufferSize;
    return `${s.x} × ${s.y}`;
  }

  refreshMenuInfo(): void {
    const best = Number(localStorage.getItem(STORAGE_KEYS.bestScore) ?? 0) || 0;
    this.ui.menu.setInfo(best, this.caps.gpu, this.preset.label, this.resolutionText());
  }

  // ── Debug GUI ───────────────────────────────────────────────────────────
  private readonly guiState = { preset: 'medium' as PresetId, timeScale: 1 };

  private setupDebugGui(): void {
    const gui = this.debug.gui;
    this.guiState.preset = this.preset.id;
    gui
      .add(this.guiState, 'preset', { Low: 'low', Medium: 'medium', High: 'high', Ultra: 'ultra', Insane: 'insane' })
      .name('Preset grafis')
      .onChange((id: PresetId) => this.setPreset(id, true))
      .listen();
    gui.add(this.settings.data, 'showFps').name('Tampilkan FPS').onChange((v: boolean) => this.settings.set('showFps', v));
    gui.add(this.guiState, 'timeScale', 0, 2, 0.01).name('Skala waktu (debug)').onChange((v: number) => (this.timeScale = v));
  }

  // ── Loop ────────────────────────────────────────────────────────────────
  private readonly frame = (dt: number, time: number, frameMs: number): void => {
    this.debug.begin();
    this.frameMs = frameMs;
    this.frameStats.push(frameMs);
    this.input.poll();
    this.states.update(dt, time);
    if (this.input.wasPressed('KeyM')) {
      const muted = this.audio.toggleMute();
      if (this.states.is('game')) this.ui.hud.showToast(t(muted ? 'hud.muted' : 'hud.unmuted'), 2);
    }
    this.audio.update(this.audioFrame);
    this.world.render(dt);
    if (this.afterRender) this.afterRender();
    this.ui.fps.update(this.frameStats.fps, this.frameStats.frameMs);
    this.input.endFrame();
    this.debug.end();
  };
}
