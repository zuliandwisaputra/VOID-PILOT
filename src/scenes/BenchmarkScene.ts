import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';

/** VOID BENCH. Sesi 1: kerangka saja (diisi di Sesi 7). */
export class BenchmarkScene implements GameState<StateId> {
  readonly id = 'benchmark' as const;

  constructor(private readonly app: App) {}

  enter(): void {
    this.app.ui.only();
  }

  exit(): void {}

  update(dt: number): void {
    if (this.app.input.state.pausePressed) this.app.states.go('menu');
    this.app.world.update(dt, dt);
  }
}
