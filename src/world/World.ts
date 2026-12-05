import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  EdgesGeometry,
  Points,
  PointsMaterial,
} from 'three';
import type { GraphicsPreset } from '../config/presets';
import type { App } from '../core/App';
import { Random } from '../core/Random';

/**
 * Dunia 3D. Sesi 1: placeholder (bintang + "KALA" wireframe) untuk menguji
 * fondasi renderer, loop, dan preset. Diganti sistem sungguhan mulai Sesi 2.
 */
export class World {
  private readonly stars: Points;
  private readonly kala: LineSegments;

  constructor(private readonly app: App) {
    const rng = new Random(7);
    const n = 6000;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = rng.next() * 2 - 1;
      const th = rng.next() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      pos.set([r * Math.cos(th) * 20000, u * 20000, r * Math.sin(th) * 20000], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    this.stars = new Points(g, new PointsMaterial({ color: new Color('#9FE8FF'), size: 1.5, sizeAttenuation: false, blending: AdditiveBlending, transparent: true }));
    this.kala = new LineSegments(new EdgesGeometry(new IcosahedronGeometry(1000, 2)), new LineBasicMaterial({ color: '#FF8A2A' }));
    app.scene.add(this.stars, this.kala);
  }

  applyPreset(_preset: GraphicsPreset): void {
    /* placeholder: belum ada sistem yang bergantung preset */
  }

  update(dt: number): void {
    this.kala.rotation.y += dt * 0.1;
  }

  render(): void {
    this.app.renderer.three.render(this.app.scene, this.app.camera);
  }
}
