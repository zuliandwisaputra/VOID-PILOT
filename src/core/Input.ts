/**
 * Input: keyboard, mouse (Pointer Lock), dan gamepad (Gamepad API).
 * Semua input digabung ke satu `ControlState` per frame supaya gameplay tidak
 * perlu tahu sumber inputnya.
 */
export interface ControlState {
  /** Delta mouse (piksel) frame ini. */
  mouseX: number;
  mouseY: number;
  /** Input analog -1..1 (stik kiri gamepad). */
  stickPitch: number;
  stickYaw: number;
  /** Roll -1..1 (A/D atau stik kanan). */
  roll: number;
  /** Gas (+1) / rem (-1). */
  throttle: number;
  boost: boolean;
  /** Ditekan frame ini (edge). */
  cameraPressed: boolean;
  pausePressed: boolean;
  confirmPressed: boolean;
  photoPressed: boolean;
}

const DEADZONE = 0.14;
function deadzone(v: number): number {
  const a = Math.abs(v);
  if (a < DEADZONE) return 0;
  return Math.sign(v) * ((a - DEADZONE) / (1 - DEADZONE));
}

export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private mouseDX = 0;
  private mouseDY = 0;
  private padPrev: boolean[] = [];
  /** Delta mouse sintetis (tes otomatis / debug), dipakai walau pointer tidak terkunci. */
  private injectedX = 0;
  private injectedY = 0;
  private _pointerLocked = false;
  /** Saat false, gameplay tidak menerima input (mis. saat benchmark). */
  enabled = true;
  readonly state: ControlState = {
    mouseX: 0,
    mouseY: 0,
    stickPitch: 0,
    stickYaw: 0,
    roll: 0,
    throttle: 0,
    boost: false,
    cameraPressed: false,
    pausePressed: false,
    confirmPressed: false,
    photoPressed: false,
  };
  onPointerLockChange: ((locked: boolean) => void) | null = null;
  gamepadConnected = false;

  constructor(private readonly target: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onLockChange);
    window.addEventListener('gamepadconnected', () => (this.gamepadConnected = true));
    window.addEventListener('gamepaddisconnected', () => (this.gamepadConnected = navigator.getGamepads().some(Boolean)));
  }

  get pointerLocked(): boolean {
    return this._pointerLocked;
  }

  async requestPointerLock(): Promise<void> {
    if (document.pointerLockElement === this.target) return;
    try {
      // unadjustedMovement = gerakan mouse mentah (tanpa akselerasi OS), lebih presisi.
      await (this.target.requestPointerLock as (o?: { unadjustedMovement?: boolean }) => Promise<void> | void).call(
        this.target,
        { unadjustedMovement: true },
      );
    } catch {
      try {
        await this.target.requestPointerLock();
      } catch {
        /* browser menolak (mis. baru saja keluar dari lock): pemain bisa klik lagi */
      }
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  /** True sekali pada frame tombol ditekan. */
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  /** Kumpulkan input frame ini. Panggil sekali di awal frame. */
  poll(): ControlState {
    const s = this.state;
    s.mouseX = (this._pointerLocked ? this.mouseDX : 0) + this.injectedX;
    s.mouseY = (this._pointerLocked ? this.mouseDY : 0) + this.injectedY;
    s.roll = (this.isDown('KeyA') ? 1 : 0) - (this.isDown('KeyD') ? 1 : 0);
    s.throttle = (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0) - (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0);
    s.boost = this.isDown('ShiftLeft') || this.isDown('ShiftRight');
    s.cameraPressed = this.wasPressed('KeyC');
    s.pausePressed = this.wasPressed('Escape') || this.wasPressed('KeyP');
    s.confirmPressed = this.wasPressed('Enter') || this.wasPressed('Space');
    s.photoPressed = this.wasPressed('KeyF');
    s.stickPitch = 0;
    s.stickYaw = 0;
    this.pollGamepad(s);
    if (!this.enabled) {
      s.mouseX = s.mouseY = s.stickPitch = s.stickYaw = s.roll = s.throttle = 0;
      s.boost = false;
    }
    return s;
  }

  private pollGamepad(s: ControlState): void {
    if (!this.gamepadConnected || !navigator.getGamepads) return;
    const pad = navigator.getGamepads().find((p) => p && p.connected);
    if (!pad) return;
    const ax = pad.axes;
    const b = pad.buttons;
    s.stickYaw += deadzone(ax[0] ?? 0);
    s.stickPitch += deadzone(ax[1] ?? 0);
    const rollStick = deadzone(ax[2] ?? 0);
    if (rollStick !== 0) s.roll = -rollStick;
    const rt = b[7]?.value ?? 0;
    const lt = b[6]?.value ?? 0;
    if (rt > 0.05 || lt > 0.05) s.throttle = rt - lt;
    if (b[0]?.pressed) s.boost = true;
    const edge = (i: number): boolean => {
      const now = !!b[i]?.pressed;
      const was = !!this.padPrev[i];
      return now && !was;
    };
    if (edge(3)) s.cameraPressed = true;
    if (edge(9)) s.pausePressed = true;
    if (edge(0)) s.confirmPressed = true;
    for (let i = 0; i < b.length; i++) this.padPrev[i] = !!b[i]?.pressed;
  }

  /** Suntikkan gerakan mouse (piksel) untuk frame berikutnya — dipakai tes otomatis. */
  injectMouse(dx: number, dy: number): void {
    this.injectedX += dx;
    this.injectedY += dy;
  }

  /** Reset delta & edge. Panggil di akhir frame. */
  endFrame(): void {
    this.pressed.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.injectedX = 0;
    this.injectedY = 0;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (!e.repeat) this.pressed.add(e.code);
    this.down.add(e.code);
    // Cegah scroll halaman / fokus tombol oleh Space & panah selama bermain.
    if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
  };

  private onBlur = (): void => {
    this.down.clear();
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this._pointerLocked) return;
    // Buang lonjakan aneh yang kadang muncul tepat setelah lock.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };

  private onLockChange = (): void => {
    this._pointerLocked = document.pointerLockElement === this.target;
    this.onPointerLockChange?.(this._pointerLocked);
  };
}
