import { Effect } from 'postprocessing';
import { Uniform, Vector3 } from 'three';
import fragment from '../shaders/horizonGrade.frag';

/** Efek grading: redshift dekat horizon, whiteout akhir, kilatan tabrakan. */
export class HorizonEffect extends Effect {
  constructor() {
    super('HorizonEffect', fragment, {
      uniforms: new Map<string, Uniform>([
        ['uRedshift', new Uniform(0)],
        ['uWhiteout', new Uniform(0)],
        ['uExposure', new Uniform(1)],
        ['uFlash', new Uniform(0)],
        ['uFlashColor', new Uniform(new Vector3(1, 0.5, 0.2))],
        ['uLift', new Uniform(1)],
      ]),
    });
  }

  set redshift(v: number) {
    this.uniforms.get('uRedshift')!.value = v;
  }
  set whiteout(v: number) {
    this.uniforms.get('uWhiteout')!.value = v;
  }
  set exposure(v: number) {
    this.uniforms.get('uExposure')!.value = v;
  }
  set flash(v: number) {
    this.uniforms.get('uFlash')!.value = v;
  }
  setFlashColor(r: number, g: number, b: number): void {
    (this.uniforms.get('uFlashColor')!.value as Vector3).set(r, g, b);
  }
}
