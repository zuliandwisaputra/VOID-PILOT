import GUI from 'lil-gui';
import Stats from 'stats-gl';
import type { WebGLRenderer } from 'three';

/**
 * Alat debug: lil-gui (atur parameter live) dan stats-gl (FPS/CPU/GPU).
 * Buka dengan `?debug` di URL atau tombol backtick (`).
 */
export class Debug {
  readonly gui: GUI;
  private stats: Stats | null = null;
  private _visible = false;

  constructor(private readonly renderer: WebGLRenderer, visible: boolean) {
    this.gui = new GUI({ title: 'VOID PILOT · debug', width: 310 });
    this.gui.domElement.setAttribute('data-testid', 'debug-gui');
    this.setVisible(visible);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Backquote' && !e.repeat) this.setVisible(!this._visible);
    });
  }

  get visible(): boolean {
    return this._visible;
  }

  setVisible(visible: boolean): void {
    this._visible = visible;
    this.gui.show(visible);
    if (visible && !this.stats) {
      this.stats = new Stats({ trackGPU: true, horizontal: true, logsPerSecond: 4, graphsPerSecond: 30 });
      void this.stats.init(this.renderer);
      this.stats.dom.id = 'stats-gl';
      document.body.appendChild(this.stats.dom);
    }
    if (this.stats) this.stats.dom.style.display = visible ? '' : 'none';
  }

  folder(name: string): GUI {
    const existing = this.gui.folders.find((f) => f._title === name);
    return existing ?? this.gui.addFolder(name).close();
  }

  begin(): void {
    if (this._visible) this.stats?.begin();
  }

  end(): void {
    if (this._visible && this.stats) {
      this.stats.end();
      this.stats.update();
    }
  }
}
