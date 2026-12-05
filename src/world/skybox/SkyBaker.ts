import {
  BackSide,
  BoxGeometry,
  Color,
  CubeCamera,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLCubeRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { PALETTE } from '../../config/constants';
import skyFrag from '../../shaders/sky.frag';
import skyVert from '../../shaders/sky.vert';

/**
 * Langit prosedural: bintang, pita Bima Sakti, dan nebula. Dirender SEKALI
 * saat loading ke cubemap HDR, lalu dipakai sebagai latar lensing dan
 * environment map (PMREM) untuk pantulan logam pesawat.
 */
export class SkyBaker {
  cube: WebGLCubeRenderTarget | null = null;
  envMap: Texture | null = null;
  private size = 0;
  readonly params = { starIntensity: 1.0, milkyWay: 0.13, nebula: 0.32 };

  bake(renderer: WebGLRenderer, size: number): WebGLCubeRenderTarget {
    if (this.cube && this.size === size) return this.cube;
    this.dispose();
    this.size = size;
    const rt = new WebGLCubeRenderTarget(size, {
      type: HalfFloatType,
      format: RGBAFormat,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
    const galaxyNormal = new Vector3(0.55, 0.82, 0.12).normalize();
    const galaxyCenter = new Vector3(-0.62, 0.16, -0.77).normalize();
    const lin = (hex: string): Vector3 => {
      const c = new Color(hex); // Color mengonversi hex sRGB ke linear
      return new Vector3(c.r, c.g, c.b);
    };
    const material = new ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTexelAngle: { value: Math.PI / 2 / size },
        uGalaxyNormal: { value: galaxyNormal },
        uGalaxyCenter: { value: galaxyCenter },
        uNebulaDir: {
          value: [new Vector3(0.62, 0.32, -0.72).normalize(), new Vector3(-0.66, -0.3, -0.69).normalize(), new Vector3(0.25, 0.55, 0.8).normalize()],
        },
        uNebulaColor: { value: [lin(PALETTE.nebulaBlue), lin(PALETTE.nebulaPurple), lin(PALETTE.nebulaBlue).lerp(lin(PALETTE.nebulaPurple), 0.45)] },
        uNebulaSize: { value: [0.42, 0.5, 0.62] },
        uNebulaIntensity: { value: this.params.nebula },
        uStarIntensity: { value: this.params.starIntensity },
        uMilkyWayIntensity: { value: this.params.milkyWay },
        uOctaves: { value: size >= 2048 ? 6 : 5 },
      },
    });
    const scene = new Scene();
    const box = new Mesh(new BoxGeometry(2, 2, 2), material);
    scene.add(box);
    const cam = new CubeCamera(0.1, 10, rt);
    cam.update(renderer, scene);
    box.geometry.dispose();
    material.dispose();

    const pmrem = new PMREMGenerator(renderer);
    this.envMap = pmrem.fromCubemap(rt.texture).texture;
    pmrem.dispose();
    this.cube = rt;
    return rt;
  }

  dispose(): void {
    this.cube?.dispose();
    this.envMap?.dispose();
    this.cube = null;
    this.envMap = null;
  }
}
