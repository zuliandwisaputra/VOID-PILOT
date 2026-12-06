import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, type Object3D } from 'three';
import { PALETTE } from '../../config/constants';
import flameFrag from '../../shaders/engineFlame.frag';
import flameVert from '../../shaders/engineFlame.vert';
import glowFrag from '../../shaders/glow.frag';
import glowVert from '../../shaders/glow.vert';

const flameGeometry = (() => {
  // Kerucut terbuka: z ∈ [0, 1], radius 1 di nozzle → hampir 0 di ujung.
  const g = new CylinderGeometry(1, 0.04, 1, 28, 16, true);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
})();
const glowGeometry = new PlaneGeometry(1, 1);

/** Material billboard cahaya (glow nozzle, lampu navigasi, sel energi). */
export function createGlowMaterial(color: Color, size: number, intensity = 1, sharpness = 6): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: glowVert,
    fragmentShader: glowFrag,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uColor: { value: color },
      uSize: { value: size },
      uIntensity: { value: intensity },
      uCoreSharpness: { value: sharpness },
    },
  });
}

export function createGlowMesh(material: ShaderMaterial): Mesh {
  const m = new Mesh(glowGeometry, material);
  m.frustumCulled = false;
  return m;
}

/**
 * Api mesin satu nozzle: kerucut plume biru + kerucut inti putih (shader
 * aditif di src/shaders/engineFlame.*) dan billboard glow di mulut nozzle.
 * Panjang & kecerahan mengikuti daya dorong; boost memanjangkan api.
 */
export class EngineFlame {
  readonly group = new Group();
  private readonly plume: Mesh;
  private readonly core: Mesh;
  private readonly glow: Mesh;
  private readonly plumeMat: ShaderMaterial;
  private readonly coreMat: ShaderMaterial;
  private readonly glowMat: ShaderMaterial;

  constructor(
    anchor: Object3D,
    private radius: number,
    seed: number,
  ) {
    const edge = new Color(PALETTE.engine);
    const core = new Color(0.82, 0.97, 1.0);
    const make = (isCore: boolean): ShaderMaterial =>
      new ShaderMaterial({
        vertexShader: flameVert,
        fragmentShader: flameFrag,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: seed + (isCore ? 3.1 : 0) },
          uIntensity: { value: 1 },
          uCore: { value: isCore ? 1 : 0 },
          uColorCore: { value: core },
          uColorEdge: { value: isCore ? core.clone().lerp(edge, 0.35) : edge },
        },
      });
    this.plumeMat = make(false);
    this.coreMat = make(true);
    this.plume = new Mesh(flameGeometry, this.plumeMat);
    this.core = new Mesh(flameGeometry, this.coreMat);
    this.plume.renderOrder = 10;
    this.core.renderOrder = 11;
    this.glowMat = createGlowMaterial(new Color(PALETTE.engine).lerp(new Color(1, 1, 1), 0.12), radius * 3.2, 1, 10);
    this.glow = createGlowMesh(this.glowMat);
    this.glow.renderOrder = 12;
    this.glow.position.z = 0.05;
    this.group.add(this.plume, this.core, this.glow);
    anchor.add(this.group);
  }

  /**
   * @param thrust 0..1 (gas) — boost menambah hingga ~1
   * @param boost 0..1 (transisi boost yang dihaluskan)
   */
  update(time: number, thrust: number, boost: number): void {
    const r = this.radius;
    const power = 0.35 + thrust * 0.65 + boost * 0.9;
    const len = r * (3.2 + thrust * 4.5 + boost * 7.5);
    this.plume.scale.set(r * 0.92, r * 0.92, len);
    this.core.scale.set(r * 0.55, r * 0.55, len * 0.42);
    this.plumeMat.uniforms.uTime.value = time;
    this.coreMat.uniforms.uTime.value = time;
    this.plumeMat.uniforms.uIntensity.value = power * 2.1;
    this.coreMat.uniforms.uIntensity.value = power * 3.4;
    const flicker = 0.92 + 0.08 * Math.sin(time * 53 + this.radius * 10) * Math.sin(time * 31);
    this.glowMat.uniforms.uIntensity.value = (0.45 + power * 0.95) * flicker;
    this.glowMat.uniforms.uSize.value = r * (2.8 + thrust * 0.7 + boost * 2.4);
  }

  /** Radius mulut nozzle baru (saat model pesawat diganti). */
  setRadius(radius: number): void {
    this.radius = radius;
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  dispose(): void {
    this.plumeMat.dispose();
    this.coreMat.dispose();
    this.glowMat.dispose();
  }
}
