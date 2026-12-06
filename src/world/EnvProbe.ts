import {
  BoxGeometry,
  CubeCamera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RGBAFormat,
  Scene,
  Vector3,
  WebGLCubeRenderTarget,
  type ShaderMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { GraphicsPreset } from '../config/presets';
import type { BlackHole } from './blackhole/BlackHole';

/**
 * Environment map dinamis: KALA + langit yang sudah dibelokkan dirender ke
 * cubemap kecil di posisi pesawat, lalu three.js mengubahnya ke PMREM untuk
 * pantulan PBR. Diperbarui berkala (interval dari preset) dan dicicil
 * 2 sisi per frame supaya tidak ada lonjakan frame time.
 *
 * Preset dengan `envResolution = 0` memakai environment langit statis saja.
 */
export class EnvProbe {
  /** Posisi probe di dunia (biasanya posisi pesawat). */
  readonly position = new Vector3();
  private target: WebGLCubeRenderTarget | null = null;
  private readonly cubeCamera: CubeCamera;
  private readonly scene = new Scene();
  private readonly material: ShaderMaterial;
  private size = 0;
  private interval = 1;
  private steps = 64;
  private face = 0;
  private timer = 0;
  private primed = false;
  private readonly facesPerFrame = 2;

  constructor(private readonly blackHole: BlackHole) {
    this.material = blackHole.createEnvMaterial();
    const box = new Mesh(new BoxGeometry(2, 2, 2), this.material);
    box.frustumCulled = false;
    this.scene.add(box);
    // CubeCamera dibuat sekali; render target dipasang saat preset diterapkan.
    this.cubeCamera = new CubeCamera(0.1, 10, new WebGLCubeRenderTarget(1));
    this.cubeCamera.renderTarget.dispose();
  }

  get enabled(): boolean {
    return this.target !== null;
  }

  /** Tekstur cubemap (three.js otomatis membuat PMREM-nya saat dipakai). */
  get texture(): Texture | null {
    return this.target?.texture ?? null;
  }

  applyPreset(preset: GraphicsPreset): void {
    this.interval = preset.envInterval;
    // Pantulan tidak butuh lensing setajam layar: separuh langkah sudah cukup.
    this.steps = Math.max(48, Math.round(preset.lensingSteps * 0.5));
    if (preset.envResolution === this.size) return;
    this.target?.dispose();
    this.target = null;
    this.size = preset.envResolution;
    this.primed = false;
    if (this.size <= 0) return;
    this.target = new WebGLCubeRenderTarget(this.size, {
      type: HalfFloatType,
      format: RGBAFormat,
      generateMipmaps: false,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
    this.cubeCamera.renderTarget = this.target;
  }

  /** Paksa render penuh pada update berikutnya (mis. setelah teleport/respawn). */
  invalidate(): void {
    this.primed = false;
  }

  update(renderer: WebGLRenderer, dt: number): void {
    const target = this.target;
    if (!target) return;
    this.blackHole.updateEnvMaterial(this.material, this.position, this.steps);
    if (!this.primed) {
      // Render penuh 6 sisi sekaligus (juga menyiapkan sistem koordinat CubeCamera).
      this.cubeCamera.update(renderer, this.scene);
      this.primed = true;
      this.face = 0;
      this.timer = 0;
      return;
    }
    if (this.face === 0) {
      this.timer += dt;
      if (this.timer < this.interval) return;
      this.timer = 0;
    }
    const prevTarget = renderer.getRenderTarget();
    const prevFace = renderer.getActiveCubeFace();
    const prevMip = renderer.getActiveMipmapLevel();
    const cams = this.cubeCamera.children;
    for (let i = 0; i < this.facesPerFrame && this.face < 6; i++, this.face++) {
      renderer.setRenderTarget(target, this.face);
      renderer.render(this.scene, cams[this.face] as Parameters<WebGLRenderer['render']>[1]);
    }
    renderer.setRenderTarget(prevTarget, prevFace, prevMip);
    if (this.face >= 6) {
      this.face = 0;
      target.texture.needsPMREMUpdate = true;
    }
  }

  dispose(): void {
    this.target?.dispose();
    this.material.dispose();
  }
}
