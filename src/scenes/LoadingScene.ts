import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';

/** State loading: bake langit, kompilasi shader, siapkan dunia, lalu ke menu. */
export class LoadingScene implements GameState<StateId> {
  readonly id = 'loading' as const;

  constructor(private readonly app: App) {}

  enter(): void {
    const { ui } = this.app;
    ui.only(ui.loading);
    ui.loading.set(0.02, 'loading.title');
    void this.run();
  }

  private async run(): Promise<void> {
    const { ui, world } = this.app;
    try {
      await world.init((p, step) => ui.loading.set(p, step));
      ui.loading.set(1, 'loading.ready');
      await new Promise((r) => setTimeout(r, 250));
      if (this.app.shouldAutoDetect()) void this.app.runAutoDetect('menu');
      else this.app.states.go('menu');
    } catch (err) {
      console.error(err);
      ui.notice.present('error.context.title', 'error.context.body', [{ key: 'error.reload', primary: true, onClick: () => location.reload() }]);
    }
  }

  exit(): void {}
  update(): void {}
}
