// Keyboard + mouse state with remappable actions (see config.keys).

import type { Config, KeyAction } from "./config";

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  wheel = 0;
  /** left clicks (not drags) since last frame, in screen px */
  clicks: { x: number; y: number }[] = [];
  rightClicks: { x: number; y: number }[] = [];
  dragDX = 0;
  dragDY = 0;
  private dragging = false;
  private mouseDown = false;
  private downX = 0;
  private downY = 0;
  enabled = true;

  constructor(private keys: Config["keys"], private el: HTMLElement) {
    window.addEventListener("keydown", (e) => {
      if (!this.enabled) return;
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (Object.values(this.keys).some((k) => k.includes(e.code))) e.preventDefault();
      if (!e.repeat) {
        this.down.add(e.code);
        this.pressed.add(e.code);
      }
    });
    window.addEventListener("keyup", (e) => {
      this.down.delete(e.code);
      this.released.add(e.code);
    });
    window.addEventListener("blur", () => this.down.clear());
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    el.addEventListener("pointerdown", (e) => {
      if (e.button === 0) {
        this.mouseDown = true;
        this.dragging = false;
        this.downX = e.clientX;
        this.downY = e.clientY;
      } else if (e.button === 2) {
        this.rightClicks.push({ x: e.clientX, y: e.clientY });
      }
    });
    window.addEventListener("pointermove", (e) => {
      if (this.mouseDown) {
        if (!this.dragging && Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 5) this.dragging = true;
        if (this.dragging) {
          this.dragDX += e.clientX - this.mouseX;
          this.dragDY += e.clientY - this.mouseY;
        }
      }
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    window.addEventListener("pointerup", (e) => {
      if (e.button !== 0 || !this.mouseDown) return;
      this.mouseDown = false;
      if (!this.dragging && e.target === el) this.clicks.push({ x: e.clientX, y: e.clientY });
      this.dragging = false;
    });
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.wheel += Math.sign(e.deltaY);
      },
      { passive: false },
    );
  }

  setKeys(keys: Config["keys"]) {
    this.keys = keys;
  }

  isDown(a: KeyAction) {
    return this.keys[a].some((k) => this.down.has(k));
  }
  wasPressed(a: KeyAction) {
    return this.keys[a].some((k) => this.pressed.has(k));
  }
  wasReleased(a: KeyAction) {
    return this.keys[a].some((k) => this.released.has(k));
  }

  /** call at the end of every frame */
  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.clicks.length = 0;
    this.rightClicks.length = 0;
    this.wheel = 0;
    this.dragDX = 0;
    this.dragDY = 0;
  }
}
