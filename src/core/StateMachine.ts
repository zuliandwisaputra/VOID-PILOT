/** State machine sederhana untuk alur game: loading → menu → briefing → game → hasil, dst. */
export interface GameState<Id extends string = string> {
  readonly id: Id;
  enter(params: unknown, from: Id | null): void;
  exit(to: Id): void;
  update(dt: number, time: number): void;
}

export class StateMachine<Id extends string> {
  private states = new Map<Id, GameState<Id>>();
  private _current: GameState<Id> | null = null;
  private pending: { id: Id; params: unknown } | null = null;
  private transitioning = false;
  onChange: ((to: Id, from: Id | null) => void) | null = null;

  register(state: GameState<Id>): void {
    this.states.set(state.id, state);
  }

  get current(): Id | null {
    return this._current?.id ?? null;
  }

  is(id: Id): boolean {
    return this._current?.id === id;
  }

  /** Pindah state. Aman dipanggil dari dalam enter/update (ditunda sampai transisi selesai). */
  go(id: Id, params?: unknown): void {
    if (this.transitioning) {
      this.pending = { id, params };
      return;
    }
    const next = this.states.get(id);
    if (!next) throw new Error(`State tidak dikenal: ${id}`);
    this.transitioning = true;
    const prev = this._current;
    prev?.exit(id);
    this._current = next;
    next.enter(params, prev?.id ?? null);
    this.transitioning = false;
    this.onChange?.(id, prev?.id ?? null);
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      this.go(p.id, p.params);
    }
  }

  update(dt: number, time: number): void {
    this._current?.update(dt, time);
  }
}
