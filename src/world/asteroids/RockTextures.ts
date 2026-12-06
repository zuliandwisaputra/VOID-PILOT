import {
  BufferAttribute,
  BufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type ColorSpace,
  type Texture,
  type WebGLRenderer,
} from 'three';
import bakeFrag from '../../shaders/rockBake.frag';
import fullscreenVert from '../../shaders/fullscreen.vert';

/**
 * Tekstur PBR batu asteroid dibuat prosedural di GPU saat loading (albedo +
 * roughness, normal + cavity) — bisa diulang tanpa sambungan dan resolusinya
 * mengikuti preset. Dirender per potongan supaya GPU lemah tidak timeout.
 */
export class RockTextures {
  private albedoRT: WebGLRenderTarget | null = null;
  private normalRT: WebGLRenderTarget | null = null;
  private size = 0;

  get albedo(): Texture | null {
    return this.albedoRT?.texture ?? null;
  }

  get normal(): Texture | null {
    return this.normalRT?.texture ?? null;
  }

  bake(renderer: WebGLRenderer, size: number, anisotropy: number): void {
    if (this.size === size && this.albedoRT) return;
    this.dispose();
    this.size = size;
    const make = (colorSpace: ColorSpace): WebGLRenderTarget =>
      new WebGLRenderTarget(size, size, {
        type: UnsignedByteType,
        colorSpace,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
        anisotropy,
        depthBuffer: false,
      });
    this.albedoRT = make(SRGBColorSpace);
    this.normalRT = make(NoColorSpace);

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const material = new ShaderMaterial({
      vertexShader: fullscreenVert,
      fragmentShader: bakeFrag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uMode: { value: 0 },
        uTexel: { value: 1 / size },
        uNormalStrength: { value: 0.022 },
      },
    });
    const quad = new Mesh(geo, material);
    quad.frustumCulled = false;
    const scene = new Scene();
    scene.add(quad);
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const prevTarget = renderer.getRenderTarget();
    const strips = Math.max(1, Math.round(size / 256));
    const h = size / strips;
    for (const [mode, rt] of [
      [0, this.albedoRT],
      [1, this.normalRT],
    ] as const) {
      material.uniforms.uMode.value = mode;
      for (let i = 0; i < strips; i++) {
        // Scissor render target diterapkan oleh setRenderTarget.
        rt.scissor.set(0, i * h, size, h);
        rt.scissorTest = true;
        renderer.setRenderTarget(rt);
        renderer.render(scene, camera);
      }
      rt.scissor.set(0, 0, size, size);
      rt.scissorTest = false;
    }
    renderer.setRenderTarget(prevTarget);
    geo.dispose();
    material.dispose();
  }

  dispose(): void {
    this.albedoRT?.dispose();
    this.normalRT?.dispose();
    this.albedoRT = this.normalRT = null;
    this.size = 0;
  }
}
