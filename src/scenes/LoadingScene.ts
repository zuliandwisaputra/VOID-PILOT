import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';

/** State loading: siapkan aset & shader, lalu ke menu. */
export class LoadingScene implements GameState<StateId> {
  readonly id = 'loading' as const;

  constructor(private readonly app: App) {}

  enter(): void {
    const { ui } = this.app;
    ui.only(ui.loading);
    ui.loading.set(0.2, 'loading.shaders');
    void this.run();
  }

  private async run(): Promise<void> {
    const { ui } = this.app;
    await new Promise((r) => setTimeout(r, 250));
    ui.loading.set(1, 'loading.ready');
    await new Promise((r) => setTimeout(r, 200));
    this.app.states.go('menu');
  }

  exit(): void {}
  update(): void {}
}
