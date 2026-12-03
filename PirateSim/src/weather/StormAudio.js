import { sfx } from '../audio/Sfx.js';
/**
 * Synthesized storm sounds (no audio files needed): looping rain hiss and thunder
 * claps made from filtered noise. Browsers only allow audio after a click or key
 * press, so it starts on the first user input.
 */
export class StormAudio {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.rainLevel = 0;
    const start = () => this.#init();
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
  }

  #init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    // 3 s of white noise, reused by everything
    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.8 : 0;
    this.master.connect(ctx.destination);
    // the K key mutes everything (audio/Sfx.js)
    const mute = (m) => { this.master.gain.value = m ? 0 : (this.enabled ? 0.8 : 0); };
    if (sfx.muted) mute(true);
    sfx.onMute.add(mute);

    // rain: band-limited noise loop
    const rain = ctx.createBufferSource();
    rain.buffer = this.noise;
    rain.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(hp).connect(lp).connect(this.rainGain).connect(this.master);
    rain.start();
    this.setRain(this.rainLevel);
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on && !sfx.muted ? 0.8 : 0, this.ctx.currentTime, 0.1);
  }

  setRain(level) {
    this.rainLevel = level;
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(0.12 * level, this.ctx.currentTime, 0.5);
  }

  /** Thunder for a strike `distance` metres away (sound arrives later and duller when far). */
  thunder(distance) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const delay = Math.min(distance / 343, 4);        // speed of sound, capped for gameplay
    const near = Math.max(0, 1 - distance / 900);
    const t0 = ctx.currentTime + delay;
    const dur = 2.5 + Math.random() * 2.5;

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.5 + Math.random() * 0.2;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300 + 1600 * near, t0);
    lp.frequency.exponentialRampToValueAtTime(70, t0 + dur);
    const g = ctx.createGain();
    const peak = 0.35 + 0.9 * near;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.05 + (1 - near) * 0.4);
    // a few rumbling swells
    for (let i = 1; i < 4; i++) {
      const t = t0 + (dur * i) / 4.5;
      g.gain.exponentialRampToValueAtTime(peak * (0.3 + Math.random() * 0.5) / i, t);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t0, Math.random() * 1.5, dur + 0.1);

    if (near > 0.6) { // close strike: sharp crack first
      const crack = ctx.createBufferSource();
      crack.buffer = this.noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1500;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.9 * near, t0);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      crack.connect(hp).connect(cg).connect(this.master);
      crack.start(t0, Math.random(), 0.4);
    }
  }
}
