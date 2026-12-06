import { Color, DirectionalLight, HemisphereLight, MathUtils, Object3D, Vector3, type Scene } from 'three';
import { PALETTE } from '../config/constants';
import type { GraphicsPreset } from '../config/presets';

const _v = new Vector3();

/**
 * Pencahayaan dunia:
 * - **Key**: cahaya oranye-hangat dari arah KALA (piringan akresi adalah
 *   sumber cahaya terkuat), makin terang saat makin dekat. Menghasilkan
 *   bayangan yang mengikuti pesawat.
 * - **Fill**: biru redup dari langit (HemisphereLight) + rim dingin dari
 *   arah nebula, supaya sisi pesawat yang membelakangi KALA tidak hitam rata.
 * Kontras oranye panas vs biru dingin = inti "Visi visual" PRD.
 */
export class Lighting {
  readonly key: DirectionalLight;
  readonly rim: DirectionalLight;
  readonly hemi: HemisphereLight;
  private readonly keyTarget = new Object3D();
  private readonly rimTarget = new Object3D();
  /** Arah dari pesawat ke KALA (dunia). */
  readonly toBlackHole = new Vector3(0, 0, -1);
  private shadowExtent = 28;

  constructor(scene: Scene) {
    this.key = new DirectionalLight(new Color(PALETTE.diskCore).lerp(new Color(PALETTE.diskMain), 0.45), 3);
    this.key.target = this.keyTarget;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.04;
    this.rim = new DirectionalLight(new Color(PALETTE.nebulaBlue).lerp(new Color(PALETTE.hud), 0.55), 1.5);
    this.rim.target = this.rimTarget;
    this.hemi = new HemisphereLight(new Color(0x3a5288), new Color(0x1a0f22), 1.1);
    scene.add(this.key, this.keyTarget, this.rim, this.rimTarget, this.hemi);
  }

  applyPreset(preset: GraphicsPreset): void {
    const size = preset.shadowMapSize;
    this.key.castShadow = size > 0;
    if (size > 0 && this.key.shadow.mapSize.x !== size) {
      this.key.shadow.mapSize.set(size, size);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    // Insane: tepi bayangan lebih lembut (blur PCF lebih lebar).
    this.key.shadow.radius = preset.softShadows ? 4 : 1.5;
    this.key.shadow.blurSamples = preset.softShadows ? 16 : 8;
    this.setShadowExtent(this.shadowExtent);
  }

  /** Luas kotak bayangan di sekitar pesawat (meter). */
  setShadowExtent(extent: number): void {
    this.shadowExtent = extent;
    const cam = this.key.shadow.camera;
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = 1;
    cam.far = 600;
    cam.updateProjectionMatrix();
  }

  /**
   * @param center posisi pesawat
   * @param blackHole posisi KALA
   * @param distanceRs jarak ke KALA (Rs)
   */
  update(center: Vector3, blackHole: Vector3, distanceRs: number): void {
    this.toBlackHole.copy(blackHole).sub(center).normalize();
    // Lebih terang saat mendekat (dibatasi supaya tetap terbaca).
    const k = MathUtils.clamp(Math.pow(34 / Math.max(distanceRs, 1), 0.7), 0.55, 4.2);
    this.key.intensity = 2.6 * k;
    this.key.position.copy(center).addScaledVector(this.toBlackHole, 300);
    this.keyTarget.position.copy(center);
    this.keyTarget.updateMatrixWorld();

    // Rim dingin dari belakang-atas relatif terhadap arah KALA.
    _v.set(0, 0.6, 0).addScaledVector(this.toBlackHole, -1).normalize();
    this.rim.position.copy(center).addScaledVector(_v, 100);
    this.rimTarget.position.copy(center);
    this.rimTarget.updateMatrixWorld();
  }

  setVisible(v: boolean): void {
    this.key.visible = v;
    this.rim.visible = v;
    this.hemi.visible = v;
  }
}
