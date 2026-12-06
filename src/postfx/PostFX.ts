import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { HalfFloatType, Vector2, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { GraphicsPreset } from '../config/presets';
import { HorizonEffect } from './HorizonEffect';
import { MotionBlurEffect } from './MotionBlurEffect';

/**
 * Rantai post-processing (pmndrs/postprocessing):
 * Render → [motion blur] → bloom (+bloom lebar di Insane) → grading horizon →
 * ACES Filmic → vignette → SMAA → [chromatic aberration + film grain].
 * Efek mana yang aktif diatur oleh preset grafis.
 */
export class PostFX {
  composer!: EffectComposer;
  readonly horizon = new HorizonEffect();
  bloom!: BloomEffect;
  private bloomWide: BloomEffect | null = null;
  private ca: ChromaticAberrationEffect | null = null;
  private noise: NoiseEffect | null = null;
  motionBlur: MotionBlurEffect | null = null;
  private readonly caOffset = new Vector2();
  /** Kekuatan chromatic aberration dasar + tambahan dekat horizon. */
  caStrength = 0;
  readonly params = { bloomIntensity: 1, exposure: 1, vignette: 0.5, grain: 0.07 };
  private preset: GraphicsPreset | null = null;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
  ) {}

  build(preset: GraphicsPreset): void {
    this.preset = preset;
    this.composer?.dispose();
    this.motionBlur?.dispose();
    const composer = new EffectComposer(this.renderer, {
      frameBufferType: HalfFloatType,
      multisampling: preset.msaa,
      depthBuffer: true,
    });
    composer.addPass(new RenderPass(this.scene, this.camera));

    this.motionBlur = null;
    if (preset.motionBlur) {
      this.motionBlur = new MotionBlurEffect(this.camera);
      composer.addPass(new EffectPass(this.camera, this.motionBlur));
    }

    const b = preset.bloom;
    this.bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: b.threshold,
      luminanceSmoothing: 0.3,
      intensity: b.intensity * this.params.bloomIntensity,
      radius: b.radius,
      levels: b.levels,
    });
    const hdrEffects = [this.bloom];
    this.bloomWide = null;
    if (b.multiPass) {
      this.bloomWide = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.4, luminanceSmoothing: 0.4, intensity: 0.45, radius: 0.95, levels: 10 });
      hdrEffects.push(this.bloomWide);
    }
    const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const vignette = new VignetteEffect({ offset: 0.28, darkness: this.params.vignette });
    composer.addPass(new EffectPass(this.camera, ...hdrEffects, this.horizon, toneMapping, vignette));

    composer.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: preset.id === 'insane' || preset.id === 'ultra' ? SMAAPreset.ULTRA : SMAAPreset.HIGH })));

    this.ca = null;
    this.noise = null;
    const finals = [];
    if (preset.chromaticAberration) {
      this.ca = new ChromaticAberrationEffect({ offset: this.caOffset, radialModulation: true, modulationOffset: 0.12 });
      finals.push(this.ca);
    }
    if (preset.filmGrain) {
      this.noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
      this.noise.blendMode.opacity.value = this.params.grain;
      finals.push(this.noise);
    }
    if (finals.length) composer.addPass(new EffectPass(this.camera, ...finals));
    this.composer = composer;
    this.setSize(window.innerWidth, window.innerHeight);
  }

  setSize(width: number, height: number): void {
    this.composer?.setSize(width, height, false);
  }

  setBloomIntensity(v: number): void {
    this.params.bloomIntensity = v;
    if (this.bloom && this.preset) this.bloom.intensity = this.preset.bloom.intensity * v;
  }

  render(dt: number): void {
    if (this.ca) {
      // Chromatic aberration makin kuat dekat horizon.
      const s = 0.00035 + this.caStrength * 0.006;
      this.caOffset.set(s, s * 0.6);
    }
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer?.dispose();
  }
}
