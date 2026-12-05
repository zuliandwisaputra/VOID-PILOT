import { Color, type Mesh, type Object3D, type ShaderMaterial } from 'three';
import { createGlowMaterial, createGlowMesh } from './EngineFlame';
import type { ShipAnchor } from './ShipModel';

interface Light {
  mat: ShaderMaterial;
  mesh: Mesh;
  /** Pola kedip: kembalikan kecerahan 0..1 untuk waktu t. */
  pattern: (t: number) => number;
  base: number;
}

/** Kedip strobo ganda (seperti pesawat sungguhan): dua kilatan pendek tiap periode. */
function strobePulse(p: number, center: number, period: number): number {
  const x = ((p - center) * period) / 0.035;
  return Math.exp(-x * x);
}
function doubleStrobe(period: number, offset: number): (t: number) => number {
  return (t) => {
    const p = ((t + offset) % period) / period;
    return strobePulse(p, 0.05, period) + strobePulse(p, 0.16, period);
  };
}

/**
 * Lampu navigasi: merah di sayap kiri, hijau di sayap kanan (konvensi
 * penerbangan), strobo putih di ekor, dan beacon merah berdenyut di perut.
 */
export class NavLights {
  private readonly lights: Light[] = [];

  constructor(anchors: Record<ShipAnchor, Object3D>) {
    const add = (anchor: Object3D, color: Color, size: number, base: number, pattern: (t: number) => number): void => {
      const mat = createGlowMaterial(color, size, base, 9);
      const mesh = createGlowMesh(mat);
      mesh.renderOrder = 12;
      anchor.add(mesh);
      this.lights.push({ mat, mesh, pattern, base });
    };
    const steady = (t: number): number => 0.82 + 0.18 * Math.sin(t * 2.1);
    add(anchors.navL, new Color(1.0, 0.08, 0.05), 1.1, 7, steady);
    add(anchors.navR, new Color(0.1, 1.0, 0.3), 1.1, 7, steady);
    add(anchors.navTail, new Color(1, 1, 1), 1.6, 26, doubleStrobe(1.35, 0));
    add(anchors.beacon, new Color(1.0, 0.12, 0.04), 1.4, 12, (t) => Math.pow(Math.max(0, Math.sin(t * 3.4)), 6));
  }

  update(time: number): void {
    for (const l of this.lights) l.mat.uniforms.uIntensity.value = l.base * l.pattern(time);
  }

  setVisible(v: boolean): void {
    for (const l of this.lights) l.mesh.visible = v;
  }

  dispose(): void {
    for (const l of this.lights) l.mat.dispose();
  }
}
