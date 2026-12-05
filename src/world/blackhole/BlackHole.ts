import {
  GLSL3,
  BufferAttribute,
  BufferGeometry,
  Euler,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderTarget,
  type CubeTexture,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { BLACK_HOLE } from '../../config/constants';
import type { GraphicsPreset } from '../../config/presets';
import compositeFrag from '../../shaders/blackholeComposite.frag';
import lensingFrag from '../../shaders/blackhole.frag';
import fullscreenVert from '../../shaders/fullscreen.vert';

/** Segitiga layar penuh yang dipakai bersama. */
export function createFullscreenTriangle(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
}

export interface BlackHoleParams {
  /** Pengali massa (memperbesar Rs). */
  mass: number;
  /** Langkah raymarch maksimum (diisi dari preset, bisa diubah lewat GUI). */
  steps: number;
  diskBrightness: number;
  /** Kemiringan piringan (derajat) — sumbu X dunia. */
  diskTilt: number;
  /** Putaran piringan (derajat) — sumbu Z dunia. */
  diskRoll: number;
  doppler: number;
  diskSpeed: number;
  photonRing: number;
  haze: number;
  skyIntensity: number;
  lensing: boolean;
}

/**
 * Black hole KALA: pass lensing (raymarching) ke render target terpisah
 * (bisa setengah resolusi), lalu dikomposit ke scene utama dengan depth.
 */
export class BlackHole {
  readonly params: BlackHoleParams = {
    mass: 1,
    steps: 200,
    diskBrightness: BLACK_HOLE.diskBrightness,
    diskTilt: BLACK_HOLE.diskTiltDeg,
    diskRoll: 0,
    doppler: BLACK_HOLE.doppler,
    diskSpeed: BLACK_HOLE.diskSpeed,
    photonRing: 1.0,
    haze: 1.0,
    skyIntensity: 1.0,
    lensing: true,
  };
  /** Posisi pusat black hole di dunia. */
  readonly position = new Vector3(0, 0, 0);
  /** Mesh komposit: dimasukkan ke scene utama, dirender paling awal. */
  readonly composite: Mesh;

  private readonly target: WebGLRenderTarget;
  private readonly lensMaterial: ShaderMaterial;
  private readonly compositeMaterial: ShaderMaterial;
  private readonly quadScene = new Scene();
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private lensingScale = 1;
  private readonly diskRotation = new Matrix4();
  private readonly diskRotation3 = new Matrix3();
  private readonly diskRotation3T = new Matrix3();
  private readonly tmpEuler = new Euler();
  private readonly tmpV = new Vector3();
  private readonly camRot3 = new Matrix3();
  private readonly viewToBH = new Matrix3();
  /** Waktu animasi piringan (bisa melambat oleh dilatasi waktu). */
  time = 0;

  constructor() {
    this.target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      format: RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
      count: 2,
    });
    this.lensMaterial = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: fullscreenVert,
      fragmentShader: lensingFrag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uInvProj: { value: new Matrix4() },
        uViewToBH: { value: new Matrix3() },
        uBHToWorld: { value: new Matrix3() },
        uCamPos: { value: new Vector3() },
        uTime: { value: 0 },
        uSteps: { value: 200 },
        uStepScale: { value: 0.06 },
        uDiskInner: { value: BLACK_HOLE.diskInner },
        uDiskOuter: { value: BLACK_HOLE.diskOuter },
        uDiskBrightness: { value: 1 },
        uDoppler: { value: BLACK_HOLE.doppler },
        uDiskSpeed: { value: 1 },
        uDiskOctaves: { value: 5 },
        uPhotonRing: { value: 1 },
        uHaze: { value: 1 },
        uLensing: { value: 1 },
      },
    });
    const tri = createFullscreenTriangle();
    const quad = new Mesh(tri, this.lensMaterial);
    quad.frustumCulled = false;
    this.quadScene.add(quad);

    this.compositeMaterial = new ShaderMaterial({
      vertexShader: fullscreenVert,
      fragmentShader: compositeFrag,
      depthTest: false,
      depthWrite: true,
      uniforms: {
        tLight: { value: this.target.textures[0] },
        tSky: { value: this.target.textures[1] },
        uSky: { value: null },
        uSkyIntensity: { value: 1 },
        uWriteDepth: { value: 1 },
        uInvProj: { value: new Matrix4() },
        uProj: { value: new Matrix4() },
        uRs: { value: BLACK_HOLE.rs },
      },
    });
    this.composite = new Mesh(tri, this.compositeMaterial);
    this.composite.frustumCulled = false;
    this.composite.renderOrder = -1000;
    this.composite.name = 'KALA-composite';
  }

  /** Radius Schwarzschild efektif di dunia (meter). */
  get rs(): number {
    return BLACK_HOLE.rs * this.params.mass;
  }

  setSky(cube: CubeTexture | Texture): void {
    this.compositeMaterial.uniforms.uSky.value = cube;
  }

  applyPreset(preset: GraphicsPreset): void {
    this.params.steps = preset.lensingSteps;
    this.lensingScale = preset.lensingScale;
    this.lensMaterial.uniforms.uDiskOctaves.value = preset.diskOctaves;
  }

  /** Ukuran drawing buffer utama (piksel); pass lensing memakai skala preset. */
  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width * this.lensingScale));
    const h = Math.max(1, Math.round(height * this.lensingScale));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
  }

  get lensingTexture(): Texture {
    return this.target.textures[0];
  }

  /** Jarak titik dunia ke pusat black hole dalam satuan Rs. */
  distanceRs(worldPos: Vector3): number {
    return this.tmpV.copy(worldPos).sub(this.position).length() / this.rs;
  }

  private updateDiskFrame(): void {
    const p = this.params;
    this.tmpEuler.set((p.diskTilt * Math.PI) / 180, 0, (p.diskRoll * Math.PI) / 180, 'XYZ');
    this.diskRotation.makeRotationFromEuler(this.tmpEuler);
    this.diskRotation3.setFromMatrix4(this.diskRotation);
    this.diskRotation3T.copy(this.diskRotation3).transpose();
  }

  /** Normal bidang piringan di ruang dunia. */
  diskNormal(out: Vector3): Vector3 {
    this.updateDiskFrame();
    return out.set(0, 1, 0).applyMatrix3(this.diskRotation3);
  }

  /** Isi uniform dari kamera lalu render pass lensing ke target. */
  renderLensing(renderer: WebGLRenderer, camera: PerspectiveCamera, target: WebGLRenderTarget | null = this.target, activeCubeFace = 0): void {
    const u = this.lensMaterial.uniforms;
    const p = this.params;
    this.updateDiskFrame();
    camera.updateMatrixWorld();
    this.camRot3.setFromMatrix4(camera.matrixWorld);
    this.viewToBH.multiplyMatrices(this.diskRotation3T, this.camRot3);
    u.uInvProj.value.copy(camera.projectionMatrixInverse);
    u.uViewToBH.value.copy(this.viewToBH);
    u.uBHToWorld.value.copy(this.diskRotation3);
    u.uCamPos.value
      .setFromMatrixPosition(camera.matrixWorld)
      .sub(this.position)
      .divideScalar(this.rs)
      .applyMatrix3(this.diskRotation3T);
    u.uTime.value = this.time;
    u.uSteps.value = Math.round(p.steps);
    // Langkah lebih sedikit = langkah lebih panjang supaya sinar tetap sampai tujuan.
    u.uStepScale.value = Math.min(0.25, Math.max(0.02, 12 / Math.max(16, p.steps)));
    u.uDiskBrightness.value = p.diskBrightness;
    u.uDoppler.value = p.doppler;
    u.uDiskSpeed.value = p.diskSpeed;
    u.uPhotonRing.value = p.photonRing;
    u.uHaze.value = p.haze;
    u.uLensing.value = p.lensing ? 1 : 0;

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(target, activeCubeFace);
    renderer.render(this.quadScene, this.quadCamera);
    renderer.setRenderTarget(prevTarget);

    const cu = this.compositeMaterial.uniforms;
    cu.uInvProj.value.copy(camera.projectionMatrixInverse);
    cu.uProj.value.copy(camera.projectionMatrix);
    cu.uRs.value = this.rs;
    cu.uSkyIntensity.value = p.skyIntensity;
  }

  dispose(): void {
    this.target.dispose();
    this.lensMaterial.dispose();
    this.compositeMaterial.dispose();
  }
}
