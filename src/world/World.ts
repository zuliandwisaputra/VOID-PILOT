import { MathUtils, type Vector3 } from 'three';
import type { GraphicsPreset } from '../config/presets';
import type { App } from '../core/App';
import { PostFX } from '../postfx/PostFX';
import { AsteroidField } from './asteroids/AsteroidField';
import { RockTextures } from './asteroids/RockTextures';
import { BlackHole } from './blackhole/BlackHole';
import { CameraRig, CAMERA_MODES, type CameraMode } from './CameraRig';
import { EnergyCells } from './EnergyCells';
import { EnvProbe } from './EnvProbe';
import { Lighting } from './Lighting';
import { Effects } from './particles/Effects';
import { EngineTrail } from './particles/EngineTrail';
import { SpaceDust } from './particles/SpaceDust';
import { Ship } from './ship/Ship';
import { SkyBaker } from './skybox/SkyBaker';

/**
 * Dunia 3D VOID PILOT: langit prosedural, black hole KALA, pesawat beserta
 * efeknya (api mesin, jejak, debu), sabuk asteroid, sel energi, efek
 * ledakan, pencahayaan, environment map dinamis, dan rantai post-processing.
 */
export class World {
  readonly sky = new SkyBaker();
  readonly blackHole = new BlackHole();
  readonly post: PostFX;
  readonly ship = new Ship();
  readonly rig: CameraRig;
  readonly lighting: Lighting;
  readonly envProbe: EnvProbe;
  readonly trail = new EngineTrail();
  readonly dust = new SpaceDust();
  readonly rockTextures = new RockTextures();
  readonly asteroids = new AsteroidField();
  readonly cells = new EnergyCells();
  readonly effects: Effects;
  /**
   * VOID BENCH: pusat sabuk asteroid (biasanya posisi pesawat) & drift orbit
   * dari jalur tetap. null = perilaku gameplay biasa.
   */
  asteroidCenter: Vector3 | null = null;
  asteroidDrift: Vector3 | null = null;
  private preset: GraphicsPreset | null = null;
  private ready = false;
  private gameplay = false;

  constructor(private readonly app: App) {
    this.post = new PostFX(app.renderer.three, app.scene, app.camera);
    app.scene.add(this.blackHole.composite);
    app.scene.add(this.ship.root, this.trail.points, this.dust.group, this.asteroids.group, this.cells.group);
    this.effects = new Effects(app.scene);
    app.scene.add(this.effects.group);
    this.lighting = new Lighting(app.scene);
    this.lighting.setShadowExtent(40);
    this.envProbe = new EnvProbe(this.blackHole);
    this.rig = new CameraRig(app.camera, this.ship);
    this.rig.focus.copy(this.blackHole.position);
    this.rig.onCut = () => this.post.motionBlur?.reset();
    this.setGameplay(false);
    app.renderer.on('resize', ({ width, height }) => this.resize(width, height));
    this.setupGui();
  }

  /** Persiapan berat saat loading: bake langit, kompilasi shader. */
  async init(progress: (p: number, step: 'loading.sky' | 'loading.shaders' | 'loading.ship' | 'loading.world') => void): Promise<void> {
    const preset = this.app.preset;
    progress(0.1, 'loading.sky');
    await nextFrame();
    this.bakeSky(preset);
    progress(0.35, 'loading.world');
    await nextFrame();
    this.bakeRocks(preset);
    progress(0.55, 'loading.ship');
    await nextFrame();
    // Model Blender (GLB + Draco); placeholder tetap dipakai jika gagal.
    await this.ship.loadModel();
    progress(0.65, 'loading.shaders');
    await nextFrame();
    // Kompilasi semua shader (termasuk pesawat & partikel) supaya tidak tersendat saat misi dimulai.
    this.setGameplay(true);
    this.app.renderer.three.compile(this.app.scene, this.app.camera);
    this.setGameplay(false);
    progress(0.92, 'loading.world');
    await nextFrame();
    this.ready = true;
  }

  /** Tekstur batu (GPU) + geometri varian asteroid + buffer instance. */
  private bakeRocks(preset: GraphicsPreset): void {
    const three = this.app.renderer.three;
    const size = Math.min(preset.rockTextureSize, this.app.caps.maxTextureSize || preset.rockTextureSize);
    this.rockTextures.bake(three, size, Math.min(8, three.capabilities.getMaxAnisotropy()));
    const { albedo, normal } = this.rockTextures;
    if (!albedo || !normal) return;
    this.asteroids.init(albedo, normal);
    this.asteroids.setTextures(albedo, normal);
    this.asteroids.applyPreset(preset);
  }

  private bakeSky(preset: GraphicsPreset): void {
    const size = Math.min(preset.skyResolution, this.app.caps.maxTextureSize || preset.skyResolution);
    const cube = this.sky.bake(this.app.renderer.three, size);
    this.blackHole.setSky(cube.texture);
    this.updateEnvironment();
  }

  applyPreset(preset: GraphicsPreset): void {
    const prev = this.preset;
    this.preset = preset;
    this.blackHole.applyPreset(preset);
    this.post.build(preset);
    if (this.ready && prev && prev.skyResolution !== preset.skyResolution) this.bakeSky(preset);
    if (this.ready) this.bakeRocks(preset);
    this.envProbe.applyPreset(preset);
    this.lighting.applyPreset(preset);
    this.trail.setCapacity(preset.trailParticles);
    this.dust.setCount(preset.debrisCount);
    // Bayangan pesawat: hanya objek yang memang memberi bayangan yang perlu diperbarui.
    this.app.renderer.three.shadowMap.autoUpdate = preset.shadowMapSize > 0;
    this.updateEnvironment();
    const s = this.app.renderer.drawingBufferSize;
    this.blackHole.setSize(s.x, s.y);
    this.guiRefresh?.();
  }

  /** Environment untuk pantulan PBR: probe dinamis saat terbang, langit statis jika tidak ada. */
  private updateEnvironment(): void {
    const probe = this.gameplay ? this.envProbe.texture : null;
    this.app.scene.environment = probe ?? this.sky.envMap;
    if (probe) this.envProbe.invalidate();
  }

  /** Tampilkan/sembunyikan objek penerbangan (pesawat, partikel, lampu). */
  setGameplay(on: boolean): void {
    this.gameplay = on;
    this.ship.setVisible(on);
    this.trail.setVisible(on);
    this.dust.setVisible(on);
    this.asteroids.setVisible(on);
    this.cells.setVisible(on);
    this.effects.group.visible = on;
    this.lighting.setVisible(on);
    this.rig.active = on;
    if (this.sky.envMap) this.updateEnvironment();
  }

  get isGameplay(): boolean {
    return this.gameplay;
  }

  private resize(width: number, height: number): void {
    this.post.setSize(width, height);
    const s = this.app.renderer.drawingBufferSize;
    this.blackHole.setSize(s.x, s.y);
  }

  /** Update dunia. `worldDt` sudah termasuk dilatasi waktu (0 saat jeda). */
  update(_dt: number, worldDt: number): void {
    this.blackHole.time += worldDt;
    if (!this.gameplay) return;
    const ship = this.ship;
    const dRs = this.blackHole.distanceRs(ship.position);
    this.lighting.update(ship.position, this.blackHole.position, dRs);
    this.trail.update(worldDt, ship);
    this.dust.update(this.app.camera, ship.velocity, ship.boost, this.lighting.toBlackHole);
    this.asteroids.update(this.asteroidCenter ?? ship.position, this.app.camera, worldDt, this.asteroidDrift);
    this.cells.update(worldDt);
    this.effects.update(worldDt);
    this.envProbe.position.copy(ship.position);
  }

  render(dt: number): void {
    if (!this.ready) {
      this.app.renderer.three.clear();
      return;
    }
    const three = this.app.renderer.three;
    if (this.gameplay) {
      this.envProbe.update(three, dt);
      // Skala piksel untuk partikel (ukuran dunia → piksel) mengikuti FOV saat ini.
      const cam = this.app.camera;
      const pixelScale = this.app.renderer.drawingBufferSize.y / (2 * Math.tan(MathUtils.degToRad(cam.fov) / 2));
      this.trail.setPixelScale(pixelScale);
      this.dust.setPixelScale(pixelScale);
      this.effects.setPixelScale(pixelScale);
    }
    this.blackHole.renderLensing(three, this.app.camera);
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

    const sf = this.app.debug.folder('Pesawat & kamera');
    const state = { camera: this.rig.mode as CameraMode };
    sf.add(state, 'camera', CAMERA_MODES as unknown as string[])
      .name('Mode kamera')
      .onChange((m: CameraMode) => this.rig.setMode(m));
    sf.add(this.lighting.key, 'intensity', 0, 20, 0.01).name('Cahaya KALA').listen();
    sf.add(this.lighting.rim, 'intensity', 0, 4, 0.01).name('Cahaya rim');
    sf.add(this.lighting.hemi, 'intensity', 0, 4, 0.01).name('Cahaya langit');
    sf.add(this.app.scene, 'environmentIntensity', 0, 4, 0.01).name('Pantulan env');
    this.guiRefresh = () => steps.updateDisplay();
  }
}

function nextFrame(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => r()));
}
