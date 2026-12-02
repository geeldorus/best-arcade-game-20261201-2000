// input.js: keyboard and mouse, packed into one bitmask per fixed step so a
// dive can be recorded and replayed exactly. Bits: 1 up, 2 down, 4 left,
// 8 right, 16 fire, 32 bomb, 64 pause.

export const IN_UP = 1;
export const IN_DOWN = 2;
export const IN_LEFT = 4;
export const IN_RIGHT = 8;
export const IN_FIRE = 16;
export const IN_BOMB = 32;
export const IN_PAUSE = 64;

const KEY_BITS = {
  ArrowUp: IN_UP, KeyW: IN_UP,
  ArrowDown: IN_DOWN, KeyS: IN_DOWN,
  ArrowLeft: IN_LEFT, KeyA: IN_LEFT,
  ArrowRight: IN_RIGHT, KeyD: IN_RIGHT,
  Space: IN_FIRE, KeyZ: IN_FIRE,
  KeyX: IN_BOMB, ShiftLeft: IN_BOMB,
  KeyP: IN_PAUSE, Escape: IN_PAUSE,
};

export class InputPad {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false };
    this.mask = 0;
    // Pause is edge-triggered on the keydown itself, so a quick tap is
    // never lost between frames.
    this.pauseQueued = false;
    this.bombQueued = false;
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyP' || e.code === 'Escape') this.pauseQueued = true;
      if (e.code === 'KeyX' || e.code === 'ShiftLeft') this.bombQueued = true;
      if (KEY_BITS[e.code] !== undefined) {
        this.keys.add(e.code);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouse.down = true;
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      e.preventDefault();
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }

  // Read the live keys into the current step's mask.
  poll() {
    let mask = 0;
    for (const code of this.keys) mask |= KEY_BITS[code] ?? 0;
    if (this.mouse.down) mask |= IN_FIRE;
    this.mask = mask;
    return mask;
  }

  // True once per press of the pause key, so pausing does not toggle wildly.
  pausePressed() {
    if (this.pauseQueued) {
      this.pauseQueued = false;
      return true;
    }
    return false;
  }
}

// A dive's input log: one character per fixed step, char code = mask.
// Compact enough to keep in localStorage and exact enough to re-simulate.
export class InputLog {
  constructor() {
    this.chars = [];
  }

  record(mask) {
    this.chars.push(String.fromCharCode(mask));
  }

  at(step) {
    return step < this.chars.length ? this.chars[step].charCodeAt(0) : 0;
  }

  get length() { return this.chars.length; }

  serialize() { return this.chars.join(''); }

  static deserialize(text) {
    const log = new InputLog();
    log.chars = [...text];
    return log;
  }
}
