import type { App, StateId } from '../core/App';
import type { GameState } from '../core/StateMachine';

/** Menu utama dengan latar black hole yang berputar pelan. */
export class MenuScene implements GameState<StateId> {
  readonly id = 'menu' as const;
  private angle = 0.4;

  constructor(private readonly app: App) {}

  enter(): void {
    this.app.ui.only(this.app.ui.menu);
    this.app.refreshMenuInfo();
  }

  exit(): void {}

  update(dt: number): void {
    this.angle += dt * 0.03;
    const r = 6000;
    this.app.camera.position.set(Math.sin(this.angle) * r, 600, Math.cos(this.angle) * r);
    this.app.camera.lookAt(0, 0, 0);
    this.app.world.update(dt);
  }
}
