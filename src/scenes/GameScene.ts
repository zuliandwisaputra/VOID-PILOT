import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';

/** Misi utama (briefing → fase 1–3 → hasil). Sesi 1: kerangka saja. */
export class GameScene implements GameState<StateId> {
  readonly id = 'game' as const;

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
