import type { GraphicsPreset } from '../config/presets';
import type { App } from '../core/App';
import { PostFX } from '../postfx/PostFX';
import { BlackHole } from './blackhole/BlackHole';
import { SkyBaker } from './skybox/SkyBaker';

/**
 * Dunia 3D VOID PILOT: langit prosedural, black hole KALA, dan rantai
 * post-processing. Sistem lain (pesawat, asteroid, partikel) ditambahkan
 * di sesi berikutnya.
 */
export class World {
  readonly sky = new SkyBaker();
  readonly blackHole = new BlackHole();
  readonly post: PostFX;
  private preset: GraphicsPreset | null = null;
  private ready = false;

  constructor(private readonly app: App) {
    this.post = new PostFX(app.renderer.three, app.scene, app.camera);
    app.scene.add(this.blackHole.composite);
    app.renderer.on('resize', ({ width, height }) => this.resize(width, height));
    this.setupGui();
  }

  /** Persiapan berat saat loading: bake langit, kompilasi shader. */
  async init(progress: (p: number, step: 'loading.sky' | 'loading.shaders' | 'loading.world') => void): Promise<void> {
    const preset = this.app.preset;
    progress(0.1, 'loading.sky');
    await nextFrame();
    this.bakeSky(preset);
    progress(0.5, 'loading.shaders');
    await nextFrame();
    this.app.renderer.three.compile(this.app.scene, this.app.camera);
    progress(0.8, 'loading.world');
    await nextFrame();
    this.ready = true;
  }

  private bakeSky(preset: GraphicsPreset): void {
    const size = Math.min(preset.skyResolution, this.app.caps.maxTextureSize || preset.skyResolution);
    const cube = this.sky.bake(this.app.renderer.three, size);
    this.blackHole.setSky(cube.texture);
    this.app.scene.environment = this.sky.envMap;
  }

  applyPreset(preset: GraphicsPreset): void {
    const prev = this.preset;
    this.preset = preset;
    this.blackHole.applyPreset(preset);
    this.post.build(preset);
    if (this.ready && prev && prev.skyResolution !== preset.skyResolution) this.bakeSky(preset);
    const s = this.app.renderer.drawingBufferSize;
    this.blackHole.setSize(s.x, s.y);
    this.guiRefresh?.();
  }

  private resize(width: number, height: number): void {
    this.post.setSize(width, height);
    const s = this.app.renderer.drawingBufferSize;
    this.blackHole.setSize(s.x, s.y);
  }

  /** Update dunia. `worldDt` sudah termasuk dilatasi waktu. */
  update(_dt: number, worldDt: number): void {
    this.blackHole.time += worldDt;
  }

  render(dt: number): void {
    if (!this.ready) {
      this.app.renderer.three.clear();
      return;
    }
    this.blackHole.renderLensing(this.app.renderer.three, this.app.camera);
    this.post.render(dt);
  }

  // ── lil-gui: parameter black hole bisa disetel sendiri ──────────────────
  private guiRefresh: (() => void) | null = null;

  private setupGui(): void {
    const f = this.app.debug.folder('Black hole KALA');
    const p = this.blackHole.params;
    f.add(p, 'mass', 0.4, 2.5, 0.01).name('Massa (× Rs)');
    const steps = f.add(p, 'steps', 16, 1024, 1).name('Langkah raymarch');
    f.add(p, 'diskBrightness', 0, 4, 0.01).name('Kecerahan piringan');
    f.add(p, 'diskTilt', -90, 90, 0.5).name('Kemiringan piringan (°)');
    f.add(p, 'diskRoll', -90, 90, 0.5).name('Putaran piringan (°)');
    f.add(p, 'doppler', 0, 1, 0.01).name('Doppler beaming');
    f.add(p, 'diskSpeed', 0, 4, 0.01).name('Kecepatan piringan');
    f.add(p, 'photonRing', 0, 4, 0.01).name('Photon ring');
    f.add(p, 'haze', 0, 3, 0.01).name('Kabut piringan');
    f.add(p, 'skyIntensity', 0, 3, 0.01).name('Kecerahan langit');
    f.add(p, 'lensing').name('Lensing aktif');
    f.open();
    const pf = this.app.debug.folder('Post-processing');
    pf.add(this.post.params, 'bloomIntensity', 0, 3, 0.01)
      .name('Bloom')
      .onChange((v: number) => this.post.setBloomIntensity(v));
    pf.add(this.post.params, 'exposure', 0.2, 3, 0.01)
      .name('Exposure')
      .onChange((v: number) => (this.post.horizon.exposure = v));
    this.guiRefresh = () => steps.updateDisplay();
  }
}

function nextFrame(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => r()));
}
