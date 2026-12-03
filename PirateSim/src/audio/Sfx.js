/**
 * Sound effects: every sound is synthesized with Web Audio (no files to load or license).
 *
 *   sfx.play(name, pos?, { volume, scale })   pos = world position (Vector3) or null for UI/own-ship sounds
 *   sfx.setListener(camera)                   distance + left/right pan are taken from this camera
 *   sfx.volume / sfx.muted                    saved in localStorage ('pirate.sfx')
 *
 * The AudioContext starts on the first click/key (browser autoplay rules).
 * Storm ambience (weather/StormAudio.js) and the Queen's Melody's song (fx/ShipSong.js) have their
 * own contexts; they follow `sfx.muted` through `sfx.onMute`.
 */
import * as THREE from 'three';

const RANGE = 60;          // metres: full volume inside this, then 1/distance falloff
const MAX_DIST = 600;      // silent beyond
const MIN_GAP = 0.045;     // s: the same sound at most this often (a broadside is 6 cannons at once)

class SfxEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.camera = null;
    this.last = new Map();
    this.onMute = new Set();
    const saved = JSON.parse(localStorage.getItem('pirate.sfx') || '{}');
    this.volume = saved.volume ?? 0.8;
    this.muted = !!saved.muted;
    const unlock = () => this.#start();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  #start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      // a gentle limiter so stacked explosions don't clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master.connect(comp).connect(this.ctx.destination);
      this.noise = this.#noiseBuffer(2);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setListener(camera) { this.camera = camera; }

  setVolume(v) {
    this.volume = THREE.MathUtils.clamp(v, 0, 1);
    this.#save();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.#save();
    for (const fn of this.onMute) fn(this.muted);
    return this.muted;
  }

  #save() {
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    localStorage.setItem('pirate.sfx', JSON.stringify({ volume: this.volume, muted: this.muted }));
  }

  #noiseBuffer(sec) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * sec, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /** Gain + pan for a world position (null = in your ear). Returns null when out of earshot. */
  #place(pos) {
    if (!pos || !this.camera) return { gain: 1, pan: 0 };
    const cam = this.camera.position;
    const d = cam.distanceTo(pos);
    if (d > MAX_DIST) return null;
    const gain = d < RANGE ? 1 : RANGE / d;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const to = pos.clone().sub(cam);
    const pan = d > 1 ? THREE.MathUtils.clamp(to.dot(right) / d, -1, 1) * 0.8 : 0;
    return { gain, pan };
  }

  play(name, pos = null, { volume = 1, scale = 1, delay = 0 } = {}) {
    const recipe = RECIPES[name];
    if (!recipe || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < MIN_GAP) return;
    this.last.set(name, now);
    const at = this.#place(pos);
    if (!at || at.gain * volume < 0.02) return;
    const out = this.ctx.createGain();
    out.gain.value = at.gain * volume;
    let node = out;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = at.pan;
      out.connect(p);
      node = p;
    }
    node.connect(this.master);
    recipe(this, out, now + delay, scale);
    setTimeout(() => node.disconnect(), 4000 + delay * 1000);
  }

  // ---- building blocks for the recipes
  /** Filtered noise burst. */
  noiseHit(out, t, { type = 'lowpass', freq = 800, q = 0.7, freqEnd = null, attack = 0.002, decay = 0.4, level = 1 }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + decay);
    f.Q.value = q;
    const g = this.envelope(t, attack, decay, level);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random());
    src.stop(t + attack + decay + 0.05);
  }

  /** Oscillator with a pitch sweep. */
  tone(out, t, { type = 'sine', freq = 200, freqEnd = null, attack = 0.005, decay = 0.3, level = 1 }) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t + attack + decay);
    const g = this.envelope(t, attack, decay, level);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  envelope(t, attack, decay, level) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }
}

const RECIPES = {
  cannon(s, out, t) {
    s.tone(out, t, { freq: 90, freqEnd: 38, decay: 0.55, level: 0.9 });
    s.noiseHit(out, t, { freq: 1400, freqEnd: 200, decay: 0.5, level: 0.8 });
    s.noiseHit(out, t + 0.03, { freq: 300, decay: 1.1, level: 0.35 }); // rolling echo
  },
  blast(s, out, t, scale) {
    s.tone(out, t, { freq: 70, freqEnd: 28, decay: 1.1 * scale, level: 1 });
    s.noiseHit(out, t, { freq: 900, freqEnd: 120, decay: 1.2 * scale, level: 0.9 });
    s.noiseHit(out, t + 0.08, { type: 'bandpass', freq: 2400, q: 0.6, decay: 0.35, level: 0.35 }); // debris crackle
  },
  splash(s, out, t, scale) {
    s.noiseHit(out, t, { type: 'bandpass', freq: 1600, freqEnd: 500, q: 0.8, attack: 0.01, decay: 0.45 * Math.min(scale, 2), level: 0.55 });
    s.noiseHit(out, t + 0.05, { type: 'highpass', freq: 3000, decay: 0.3, level: 0.2 });
  },
  hit(s, out, t) {
    s.tone(out, t, { type: 'triangle', freq: 140, freqEnd: 60, decay: 0.25, level: 0.8 });
    s.noiseHit(out, t, { type: 'highpass', freq: 1800, decay: 0.18, level: 0.7 }); // splintering wood
    s.noiseHit(out, t + 0.04, { freq: 500, decay: 0.35, level: 0.4 });
  },
  sink(s, out, t) {
    s.tone(out, t, { freq: 55, freqEnd: 30, attack: 0.3, decay: 2.6, level: 0.8 });
    s.noiseHit(out, t, { freq: 400, freqEnd: 90, attack: 0.2, decay: 2.8, level: 0.6 });
    for (let i = 0; i < 7; i++) { // bubbles
      s.tone(out, t + 0.4 + i * 0.28 + Math.random() * 0.1, { freq: 300 + Math.random() * 400, freqEnd: 700 + Math.random() * 500, decay: 0.08, level: 0.25 });
    }
  },
  torpedo(s, out, t) {
    s.noiseHit(out, t, { type: 'bandpass', freq: 400, freqEnd: 1200, q: 2, attack: 0.05, decay: 0.7, level: 0.5 });
    s.tone(out, t, { freq: 180, freqEnd: 120, decay: 0.5, level: 0.25 });
  },
  whoosh(s, out, t) { // specials and boosts
    s.noiseHit(out, t, { type: 'bandpass', freq: 300, freqEnd: 2600, q: 1.2, attack: 0.12, decay: 0.7, level: 0.7 });
    s.tone(out, t, { type: 'sawtooth', freq: 110, freqEnd: 330, attack: 0.1, decay: 0.6, level: 0.12 });
  },
  magic(s, out, t) { // beams, auras, soul siphon
    for (const [i, f] of [523, 659, 784, 1046].entries()) s.tone(out, t + i * 0.06, { type: 'triangle', freq: f, decay: 0.6, level: 0.25 });
    s.noiseHit(out, t, { type: 'highpass', freq: 4000, attack: 0.05, decay: 0.8, level: 0.15 });
  },
  chime(s, out, t) { // power-up pickup, hearts
    s.tone(out, t, { type: 'triangle', freq: 880, decay: 0.25, level: 0.45 });
    s.tone(out, t + 0.08, { type: 'triangle', freq: 1320, decay: 0.35, level: 0.4 });
  },
  zap(s, out, t) { // race attack thrown
    s.tone(out, t, { type: 'square', freq: 1200, freqEnd: 180, decay: 0.3, level: 0.18 });
    s.noiseHit(out, t, { type: 'bandpass', freq: 2000, freqEnd: 600, decay: 0.3, level: 0.3 });
  },
  beep(s, out, t) { s.tone(out, t, { type: 'square', freq: 660, decay: 0.16, level: 0.22 }); },
  go(s, out, t) { s.tone(out, t, { type: 'square', freq: 990, decay: 0.5, level: 0.25 }); },
  click(s, out, t) { s.tone(out, t, { type: 'triangle', freq: 1400, freqEnd: 900, decay: 0.05, level: 0.25 }); },
  // ---- race attacks: <kind>Go when thrown, <kind>Hit when it lands
  freezeGo(s, out, t) { // ice forming: a quick run of small cracks
    for (let i = 0; i < 7; i++) {
      const at = t + i * 0.045 + Math.random() * 0.02;
      s.noiseHit(out, at, { type: 'bandpass', freq: 2500 + Math.random() * 3500, q: 4, attack: 0.001, decay: 0.03, level: 0.35 + i * 0.05 });
    }
    s.noiseHit(out, t, { type: 'highpass', freq: 5000, attack: 0.03, decay: 0.35, level: 0.12 }); // frost hiss
  },
  freezeHit(s, out, t) { // ice cracking: a sharp split, splintering cracks running out, a deep creak
    s.noiseHit(out, t, { type: 'highpass', freq: 1500, attack: 0.0005, decay: 0.05, level: 1 });       // the split
    s.noiseHit(out, t, { type: 'bandpass', freq: 900, q: 1.5, attack: 0.0005, decay: 0.12, level: 0.6 }); // body of the crack
    let at = t + 0.03;
    for (let i = 0; i < 14; i++) { // cracks running across the ice, closer together, then trailing off
      at += 0.015 + Math.random() * (i < 8 ? 0.03 : 0.07);
      s.noiseHit(out, at, { type: 'bandpass', freq: 1200 + Math.random() * 4000, q: 5, attack: 0.0005, decay: 0.02 + Math.random() * 0.03, level: 0.55 * (1 - i / 16) });
    }
    // a low creaking groan of the sheet settling
    s.tone(out, t + 0.05, { type: 'sawtooth', freq: 95, freqEnd: 55, attack: 0.04, decay: 0.55, level: 0.12 });
    s.noiseHit(out, t + 0.05, { freq: 250, freqEnd: 90, attack: 0.03, decay: 0.6, level: 0.3 });
  },
  flameGo(s, out, t) { // roaring whoosh of fire
    s.noiseHit(out, t, { freq: 300, freqEnd: 1800, q: 0.5, attack: 0.08, decay: 0.6, level: 0.8 });
    s.noiseHit(out, t, { type: 'bandpass', freq: 900, q: 0.6, attack: 0.05, decay: 0.5, level: 0.3 });
  },
  flameHit(s, out, t) { // fireball burst, then crackling
    s.noiseHit(out, t, { freq: 1200, freqEnd: 200, attack: 0.01, decay: 0.6, level: 0.9 });
    s.tone(out, t, { freq: 80, freqEnd: 40, decay: 0.4, level: 0.5 });
    for (let i = 0; i < 12; i++) s.noiseHit(out, t + 0.1 + Math.random() * 0.9, { type: 'highpass', freq: 2500 + Math.random() * 3000, attack: 0.001, decay: 0.02, level: 0.3 });
  },
  punchGo(s, out, t) { // rubbery stretch: a wobbling rising "boing"
    const o = s.ctx.createOscillator(), lfo = s.ctx.createOscillator(), depth = s.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.45);
    lfo.frequency.value = 18;
    depth.gain.value = 35;
    lfo.connect(depth).connect(o.frequency);
    const g = s.envelope(t, 0.02, 0.5, 0.45);
    o.connect(g).connect(out);
    o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6);
  },
  punchHit(s, out, t) { // a big meaty punch
    s.tone(out, t, { freq: 120, freqEnd: 45, attack: 0.002, decay: 0.3, level: 1 });
    s.noiseHit(out, t, { freq: 2500, freqEnd: 400, attack: 0.001, decay: 0.12, level: 0.9 });
    s.noiseHit(out, t + 0.01, { type: 'bandpass', freq: 600, q: 1, decay: 0.25, level: 0.5 });
  },
  smokeGo(s, out, t) { // the shell leaves with a pressurised hiss
    s.noiseHit(out, t, { type: 'bandpass', freq: 3500, freqEnd: 2000, q: 0.8, attack: 0.03, decay: 0.5, level: 0.5 });
    s.tone(out, t, { freq: 160, freqEnd: 90, decay: 0.15, level: 0.35 });
  },
  smokeHit(s, out, t) { // extinguisher-style burst: a pop, then a long spraying hiss
    s.tone(out, t, { freq: 110, freqEnd: 60, attack: 0.002, decay: 0.18, level: 0.6 });
    s.noiseHit(out, t, { type: 'highpass', freq: 2800, attack: 0.02, decay: 1.4, level: 0.55 });
    s.noiseHit(out, t, { type: 'bandpass', freq: 1500, q: 0.7, attack: 0.05, decay: 1.1, level: 0.3 });
  },
  slashGo(s, out, t) { // blade swish + a metallic ring
    s.noiseHit(out, t, { type: 'bandpass', freq: 800, freqEnd: 5000, q: 2.5, attack: 0.03, decay: 0.22, level: 0.8 });
    for (const f of [2794, 3951, 5274]) s.tone(out, t + 0.03, { type: 'sine', freq: f, decay: 0.7, level: 0.08 });
  },
  slashHit(s, out, t) { // the cut lands
    s.noiseHit(out, t, { type: 'highpass', freq: 3500, attack: 0.001, decay: 0.18, level: 0.8 });
    s.noiseHit(out, t, { type: 'bandpass', freq: 1200, freqEnd: 300, q: 1.2, decay: 0.3, level: 0.5 });
    for (const f of [1865, 2489]) s.tone(out, t, { type: 'sine', freq: f, decay: 0.5, level: 0.1 });
  },
  win(s, out, t) {
    for (const [i, f] of [523, 659, 784, 1046, 1318].entries()) s.tone(out, t + i * 0.11, { type: 'triangle', freq: f, decay: 0.5, level: 0.3 });
  },
};

export const sfx = new SfxEngine();
