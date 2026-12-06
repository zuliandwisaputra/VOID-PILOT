import { Effect, EffectAttribute } from 'postprocessing';
import { Matrix4, Uniform, Vector3, type PerspectiveCamera, type WebGLRenderTarget, type WebGLRenderer } from 'three';
import fragment from '../shaders/motionBlur.frag';

/** Motion blur berbasis reproyeksi kamera (opsional di preset Ultra & Insane). */
export class MotionBlurEffect extends Effect {
  private readonly current = new Matrix4();
  private readonly prev = new Matrix4();
  private first = true;

  constructor(private readonly cam: PerspectiveCamera) {
    super('MotionBlurEffect', fragment, {
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['uPrevViewProj', new Uniform(new Matrix4())],
        ['uInvViewProj', new Uniform(new Matrix4())],
        ['uCamPos', new Uniform(new Vector3())],
        ['uStrength', new Uniform(0.55)],
      ]),
    });
  }

  /** Lewati satu frame (mis. saat kamera teleport) supaya tidak ada blur besar. */
  reset(): void {
    this.first = true;
  }

  override update(_renderer: WebGLRenderer, _inputBuffer: WebGLRenderTarget, _deltaTime?: number): void {
    const cam = this.cam;
    cam.updateMatrixWorld();
    this.current.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.first) {
      this.prev.copy(this.current);
      this.first = false;
    }
    (this.uniforms.get('uPrevViewProj')!.value as Matrix4).copy(this.prev);
    (this.uniforms.get('uInvViewProj')!.value as Matrix4).copy(this.current).invert();
    (this.uniforms.get('uCamPos')!.value as Vector3).setFromMatrixPosition(cam.matrixWorld);
    this.prev.copy(this.current);
  }
}
