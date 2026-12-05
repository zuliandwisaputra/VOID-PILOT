import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineSegments,
  Points,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import { PALETTE } from '../../config/constants';
import { Random } from '../../core/Random';
import dustFrag from '../../shaders/dust.frag';
import dustVert from '../../shaders/dust.vert';
import speedFrag from '../../shaders/speedLines.frag';
import speedVert from '../../shaders/speedLines.vert';

const DUST_BOX = 320;
const LINE_BOX = 260;
const LINE_COUNT = 220;

/**
 * Debu & debris kecil di sekitar pesawat (rasa kecepatan) + garis kecepatan
 * saat boost. Partikel tinggal di kotak wrap-around yang mengikuti kamera,
 * jadi jumlahnya tetap (dari preset `debrisCount`) sejauh apa pun terbang.
 */
export class SpaceDust {
  readonly group = new Group();
  private readonly dust: Points;
  private readonly lines: LineSegments;
  private readonly dustMat: ShaderMaterial;
  private readonly lineMat: ShaderMaterial;
  private count = 0;
  private readonly rng = new Random(2187);
  private readonly velDir = new Vector3(0, 0, -1);

  constructor() {
    this.dustMat = new ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uOffset: { value: new Vector3() },
        uBox: { value: DUST_BOX },
        uPixelScale: { value: 600 },
        uLightDir: { value: new Vector3(0, 0, -1) },
        uColorWarm: { value: new Color(PALETTE.diskCore).lerp(new Color(PALETTE.diskMain), 0.3).multiplyScalar(0.55) },
        uColorCool: { value: new Color(0x6f7f9c).multiplyScalar(0.28) },
        uIntensity: { value: 1 },
      },
    });
    this.dust = new Points(new BufferGeometry(), this.dustMat);
    this.dust.frustumCulled = false;

    this.lineMat = new ShaderMaterial({
      vertexShader: speedVert,
      fragmentShader: speedFrag,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uOffset: { value: new Vector3() },
        uBox: { value: LINE_BOX },
        uVelDir: { value: this.velDir },
        uLength: { value: 30 },
        uColor: { value: new Color(PALETTE.hud).multiplyScalar(0.9) },
        uIntensity: { value: 0 },
      },
    });
    const lg = new BufferGeometry();
    const lpos = new Float32Array(LINE_COUNT * 2 * 3);
    const lend = new Float32Array(LINE_COUNT * 2);
    for (let i = 0; i < LINE_COUNT; i++) {
      const x = this.rng.next() * LINE_BOX;
      const y = this.rng.next() * LINE_BOX;
      const z = this.rng.next() * LINE_BOX;
      for (let e = 0; e < 2; e++) {
        const k = i * 2 + e;
        lpos[k * 3] = x;
        lpos[k * 3 + 1] = y;
        lpos[k * 3 + 2] = z;
        lend[k] = e;
      }
    }
    lg.setAttribute('position', new BufferAttribute(new Float32Array(LINE_COUNT * 2 * 3), 3));
    lg.setAttribute('aPos', new BufferAttribute(lpos, 3));
    lg.setAttribute('aEnd', new BufferAttribute(lend, 1));
    this.lines = new LineSegments(lg, this.lineMat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;

    this.group.add(this.dust, this.lines);
  }

  setCount(count: number): void {
    if (count === this.count) return;
    this.count = count;
    this.dust.geometry.dispose();
    const g = new BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = this.rng.next() * DUST_BOX;
      pos[i * 3 + 1] = this.rng.next() * DUST_BOX;
      pos[i * 3 + 2] = this.rng.next() * DUST_BOX;
      seed[i * 2] = this.rng.next();
      // 8% butiran "batu" yang lebih terang, sisanya debu halus.
      seed[i * 2 + 1] = this.rng.next() < 0.08 ? 1 : 0;
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aPos', new BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 2));
    this.dust.geometry = g;
    // Debu lebih rapat di preset tinggi tidak boleh membuat layar lebih terang.
    this.dustMat.uniforms.uIntensity.value = Math.min(1.4, Math.sqrt(10_000 / Math.max(count, 1)) * 1.1);
  }

  setPixelScale(scale: number): void {
    this.dustMat.uniforms.uPixelScale.value = scale;
  }

  /**
   * @param camera kamera aktif (kotak wrap mengikuti kamera)
   * @param velocity kecepatan pesawat (dunia)
   * @param boost 0..1
   * @param toLight arah ke KALA
   */
  update(camera: PerspectiveCamera, velocity: Vector3, boost: number, toLight: Vector3): void {
    const p = camera.position;
    // Objek ditempatkan di posisi kamera (double di CPU), offset wrap juga dihitung di CPU.
    this.group.position.copy(p);
    const du = this.dustMat.uniforms;
    (du.uOffset.value as Vector3).set(mod(p.x, DUST_BOX), mod(p.y, DUST_BOX), mod(p.z, DUST_BOX));
    (du.uLightDir.value as Vector3).copy(toLight);
    const lu = this.lineMat.uniforms;
    (lu.uOffset.value as Vector3).set(mod(p.x, LINE_BOX), mod(p.y, LINE_BOX), mod(p.z, LINE_BOX));
    const speed = velocity.length();
    if (speed > 1e-3) this.velDir.copy(velocity).divideScalar(speed);
    lu.uLength.value = 8 + speed * 0.09 * boost;
    lu.uIntensity.value = boost * boost * 1.6;
    this.lines.visible = boost > 0.02;
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  dispose(): void {
    this.dust.geometry.dispose();
    this.lines.geometry.dispose();
    this.dustMat.dispose();
    this.lineMat.dispose();
  }
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}
