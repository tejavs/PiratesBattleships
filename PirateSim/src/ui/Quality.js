/**
 * Graphics quality: Low / Medium / High, or Auto (default).
 *
 *   pixelRatio  render resolution cap (the biggest cost on laptops with hi-dpi screens) - live
 *   oceanRes    ocean mesh grid (512 = 262k vertices) - read when the ocean is built, so a change
 *               reloads the page
 *   rain        fraction of the rain drops drawn - live
 *   antialias   MSAA - fixed when the renderer is created (reload)
 *
 * Auto starts on High (Medium on phones/tablets) and, while playing, steps down one level when the
 * frame rate stays under ~40 fps for a few seconds (at most twice; it never steps back up).
 * The choice is saved in localStorage ('pirate.quality').
 */
export const LEVELS = {
  low:    { label: 'Low',    pixelRatio: 1,   oceanRes: 256, rain: 0.35, antialias: false },
  medium: { label: 'Medium', pixelRatio: 1.5, oceanRes: 384, rain: 0.7,  antialias: true },
  high:   { label: 'High',   pixelRatio: 2,   oceanRes: 512, rain: 1,    antialias: true },
};
const ORDER = ['low', 'medium', 'high'];
const STORE = 'pirate.quality';

class QualityManager {
  constructor() {
    const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
    this.mode = saved.mode ?? 'auto';                         // 'auto' | 'low' | 'medium' | 'high'
    const touch = matchMedia?.('(pointer: coarse)').matches;
    this.level = this.mode === 'auto' ? (saved.autoLevel ?? (touch ? 'medium' : 'high')) : this.mode;
    this.renderer = null;
    this.listeners = new Set();
    this.slow = 0;           // seconds spent under the fps floor
    this.watched = 0;        // seconds of gameplay measured
    this.drops = 0;
  }

  get settings() { return LEVELS[this.level]; }

  attach(renderer) {
    this.renderer = renderer;
    this.#applyLive();
  }

  onChange(fn) { this.listeners.add(fn); }

  /** Player choice from the menu. Returns true when a reload is needed (ocean mesh / antialias). */
  set(mode) {
    const before = this.settings;
    this.mode = mode;
    this.level = mode === 'auto' ? 'high' : mode;
    this.drops = 0;
    this.#save();
    this.#applyLive();
    const now = this.settings;
    return now.oceanRes !== before.oceanRes || now.antialias !== before.antialias;
  }

  /** Call every frame while playing (not in menus). */
  sample(dt) {
    if (this.mode !== 'auto' || this.drops >= 2 || dt <= 0) return;
    // a hidden or background tab is throttled by the browser: that is not the game being slow
    if (document.hidden || !document.hasFocus?.() || dt > 0.25) { this.slow = 0; return; }
    this.watched += dt;
    if (this.watched < 3) return;                // let loading hitches pass
    this.slow = 1 / dt < 40 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
    if (this.slow > 4) {
      const i = ORDER.indexOf(this.level);
      if (i <= 0) { this.drops = 2; return; }
      this.level = ORDER[i - 1];
      this.drops++;
      this.slow = 0;
      this.watched = 0;
      this.#save();
      this.#applyLive(); // the ocean mesh follows on the next load
      for (const fn of this.listeners) fn(this.level, true);
    }
  }

  #applyLive() {
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.pixelRatio));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    for (const fn of this.listeners) fn(this.level, false);
  }

  #save() {
    localStorage.setItem(STORE, JSON.stringify({ mode: this.mode, autoLevel: this.mode === 'auto' ? this.level : undefined }));
  }
}

export const quality = new QualityManager();
