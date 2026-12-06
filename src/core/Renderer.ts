import { NoToneMapping, PCFShadowMap, SRGBColorSpace, Vector2, WebGLRenderer } from 'three';
import type { GraphicsPreset } from '../config/presets';
import { Emitter } from './Events';

type RendererEvents = { resize: { width: number; height: number; pixelRatio: number } };

/**
 * Pembungkus WebGLRenderer: membuat konteks WebGL2, mengatur resolusi sesuai
 * preset (skala resolusi), dan memberi tahu sistem lain saat ukuran berubah.
 */
export class Renderer extends Emitter<RendererEvents> {
  readonly three: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  private resolutionScale = 1;
  /** Skala tambahan sementara (photo mode hi-res). */
  private extraScale = 1;
  private readonly size = new Vector2();

  constructor(container: HTMLElement) {
    super();
    this.three = new WebGLRenderer({
      antialias: false, // AA lewat SMAA/MSAA di post-processing
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.canvas = this.three.domElement;
    this.canvas.id = 'void-canvas';
    this.canvas.tabIndex = 0;
    this.three.outputColorSpace = SRGBColorSpace;
    this.three.toneMapping = NoToneMapping; // tone mapping ACES dikerjakan di post-processing
    this.three.shadowMap.enabled = false;
    this.three.shadowMap.type = PCFShadowMap;
    this.three.setClearColor(0x000000, 1);
    container.appendChild(this.canvas);
    window.addEventListener('resize', this.resize);
    this.resize();
  }

  applyPreset(preset: GraphicsPreset): void {
    this.resolutionScale = preset.resolutionScale;
    this.three.shadowMap.enabled = preset.shadowMapSize > 0;
    this.three.shadowMap.needsUpdate = true;
    this.resize();
  }

  setExtraScale(scale: number): void {
    this.extraScale = scale;
    this.resize();
  }

  get pixelRatio(): number {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return dpr * this.resolutionScale * this.extraScale;
  }

  /** Ukuran drawing buffer dalam piksel. */
  get drawingBufferSize(): Vector2 {
    return this.three.getDrawingBufferSize(this.size);
  }

  resize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.three.setPixelRatio(this.pixelRatio);
    this.three.setSize(w, h, true);
    this.emit('resize', { width: w, height: h, pixelRatio: this.pixelRatio });
  };
}
