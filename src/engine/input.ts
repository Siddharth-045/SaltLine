export class Input {
  keys = new Set<string>();
  pressed = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  firing = false;
  aiming = false;
  locked = false;
  constructor(public canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', e => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.firing = false; this.aiming = false; }
    });
    canvas.addEventListener('mousedown', e => {
      if (!this.locked && e.button === 0) {
        const result = canvas.requestPointerLock();
        if (result && typeof result.catch === 'function') result.catch(() => {});
        return;
      }
      if (e.button === 0) this.firing = true;
      if (e.button === 2) this.aiming = true;
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.firing = false;
      if (e.button === 2) this.aiming = false;
    });
    window.addEventListener('mousemove', e => {
      if (this.locked || this.aiming) { this.mouseX += e.movementX; this.mouseY += e.movementY; }
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }
  down(code: string) { return this.keys.has(code); }
  consume(code: string) { const value = this.pressed.has(code); this.pressed.delete(code); return value; }
  takeMouse() { const value = [this.mouseX, this.mouseY]; this.mouseX = this.mouseY = 0; return value; }
  clear() { this.keys.clear(); this.pressed.clear(); this.firing = this.aiming = false; }
  endFrame() { this.pressed.clear(); }
}
