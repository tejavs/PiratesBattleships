import { sfx } from '../audio/Sfx.js';
import * as THREE from 'three';

const NOTE_GLYPHS = ['♪', '♫', '♩', '♬'];         // ♪ ♫ ♩ ♬
const NOTE_COLORS = ['#ff6fb0', '#c77dff', '#ffd23f', '#6ee7c8', '#ff9a5a', '#7ab8ff'];
const LYRICS = ['Ship~ ship~ ♪', '♫ Ship ship! ♫', 'Ship-ship-ship ♪', '♪ Shi~p, shi~p ♪'];
// little "ship ship" tunes: [semitones from the base note] per syllable
const TUNES = [[7, 4], [4, 7], [9, 7], [7, 7], [12, 9]];

/** Canvas sprite texture for a glyph or a lyric bubble. */
function glyphTexture(text, color, bubble = false) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  if (bubble) {
    c.width = 512; c.height = 128;
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.strokeStyle = '#d04a90';
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(8, 8, 496, 100, 50);
    g.fill(); g.stroke();
    g.beginPath(); // the little tail
    g.moveTo(230, 106); g.lineTo(256, 126); g.lineTo(270, 106);
    g.fill();
    g.font = 'bold 54px "Comic Sans MS", "Trebuchet MS", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#d0307e';
    g.fillText(text, 256, 60);
  } else {
    c.width = c.height = 128;
    g.font = 'bold 104px "Segoe UI Symbol", "Noto Sans Symbols", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(60,10,40,0.85)';
    g.strokeText(text, 64, 70);
    g.fillStyle = color;
    g.fillText(text, 64, 70);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let sharedNotes = null;
/** Music-note sprite materials (♪ ♫ ♩ ♬ in party colours), shared by the song and Soul Siphon. */
export function noteMaterials() {
  if (sharedNotes) return sharedNotes;
  sharedNotes = [];
  for (const glyph of NOTE_GLYPHS) {
    for (const color of NOTE_COLORS) {
      sharedNotes.push(new THREE.SpriteMaterial({ map: glyphTexture(glyph, color), transparent: true, depthWrite: false }));
    }
  }
  return sharedNotes;
}

/**
 * The Queen's Melody sings as it sails: "ship ship" lyric bubbles pop up over it, colourful
 * music notes drift up from the queen figurehead and the decks, and (once you've clicked or
 * pressed a key) a little synthesized voice sings "ship ship" - louder the closer the camera is.
 * Every ship whose type has `shipSong` sings: ours, other players' and bots.
 */
export class ShipSong {
  constructor({ scene, camera }) {
    Object.assign(this, { scene, camera });
    this.enabled = true;          // notes + bubbles
    this.sound = true;            // the sung "ship ship"
    this.volume = 0.25;
    this.ships = null;            // () => [PirateShip] other singing ships (multiplayer)
    this.own = null;              // our PirateShip
    this.state = new WeakMap();   // ship -> { noteT, phraseT }
    this.sprites = [];            // { sprite, vel, age, life, sway, size }
    this.noteMats = noteMaterials();
    this.lyricMats = LYRICS.map((l) => new THREE.SpriteMaterial({ map: glyphTexture(l, null, true), transparent: true, depthWrite: false }));
    this.ctx = null;
    const unlock = () => this.#initAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  #initAudio() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.master = this.ctx.createGain();
    this.master.gain.value = 1;
    this.master.connect(this.ctx.destination);
    // the K key mutes everything (audio/Sfx.js)
    const mute = (m) => { this.master.gain.value = m ? 0 : 1; };
    if (sfx.muted) mute(true);
    sfx.onMute.add(mute);
  }

  /** Sing one "ship" at `t` (audio time): an "sh" hiss, an "i" vowel at `freq`, cut off by the "p". */
  #syllable(t, freq, gain) {
    const ctx = this.ctx;
    // "sh": hiss through a high band
    const sh = ctx.createBufferSource();
    sh.buffer = this.noise;
    const shF = ctx.createBiquadFilter();
    shF.type = 'bandpass'; shF.frequency.value = 3800; shF.Q.value = 1.2;
    const shG = ctx.createGain();
    shG.gain.setValueAtTime(0, t);
    shG.gain.linearRampToValueAtTime(gain * 0.55, t + 0.04);
    shG.gain.linearRampToValueAtTime(0, t + 0.12);
    sh.connect(shF).connect(shG).connect(this.master);
    sh.start(t, Math.random() * 0.5, 0.14);
    // "i": a buzzy voice through two formant filters (~300 Hz and ~2300 Hz), with a little vibrato
    const v = t + 0.1, dur = 0.24;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.97, v);
    osc.frequency.linearRampToValueAtTime(freq, v + 0.05);
    const vib = ctx.createOscillator();
    vib.frequency.value = 6;
    const vibG = ctx.createGain();
    vibG.gain.value = freq * 0.012;
    vib.connect(vibG).connect(osc.frequency);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, v);
    out.gain.linearRampToValueAtTime(gain, v + 0.03);
    out.gain.setValueAtTime(gain, v + dur - 0.04);
    out.gain.linearRampToValueAtTime(0, v + dur);           // the "p": a clean stop
    for (const [f, q, g] of [[320, 5, 1], [2300, 9, 0.55], [3000, 10, 0.25]]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = g;
      osc.connect(bp).connect(bg).connect(out);
    }
    out.connect(this.master);
    osc.start(v); vib.start(v);
    osc.stop(v + dur + 0.02); vib.stop(v + dur + 0.02);
  }

  #sing(ship) {
    if (!this.sound || !this.ctx || this.ctx.state !== 'running') {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      if (!this.sound || !this.ctx) return;
    }
    const d = this.camera.position.distanceTo(ship.position);
    const gain = this.volume * THREE.MathUtils.clamp(1 - (d - 30) / 170, 0, 1);
    if (gain < 0.01) return;
    const tune = TUNES[Math.floor(Math.random() * TUNES.length)];
    const base = 392 * (ship === this.own ? 1 : 0.94 + Math.random() * 0.12); // around G4
    const t = this.ctx.currentTime + 0.02;
    tune.forEach((semi, i) => this.#syllable(t + i * 0.36, base * 2 ** (semi / 12), gain));
  }

  /** Where the voice comes from: the figurehead's mouth if there is one, else above the deck. */
  #mouth(ship) {
    const fig = ship.getObjectByName?.('figurehead');
    if (fig) {
      fig.updateWorldMatrix(true, false);
      return fig.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.5, 0));
    }
    return ship.position.clone().setY(8);
  }

  #note(ship) {
    const L = ship.hull?.halfLength ?? 15;
    const f = new THREE.Vector3(Math.sin(ship.rotation.y), 0, Math.cos(ship.rotation.y));
    const from = Math.random() < 0.5
      ? this.#mouth(ship)
      : ship.position.clone().addScaledVector(f, (Math.random() - 0.5) * 1.6 * L).setY(6 + Math.random() * 6);
    const sprite = new THREE.Sprite(this.noteMats[Math.floor(Math.random() * this.noteMats.length)]);
    sprite.position.copy(from);
    sprite.renderOrder = 8;
    const size = 1.4 + Math.random() * 1.2;
    sprite.scale.setScalar(size);
    this.scene.add(sprite);
    this.sprites.push({
      sprite, size, age: 0, life: 3 + Math.random() * 1.5, sway: Math.random() * Math.PI * 2,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, 2.2 + Math.random() * 1.5, (Math.random() - 0.5) * 1.5),
    });
  }

  #lyric(ship) {
    const sprite = new THREE.Sprite(this.lyricMats[Math.floor(Math.random() * this.lyricMats.length)]);
    sprite.position.copy(this.#mouth(ship)).add(new THREE.Vector3(0, 4.5, 0));
    sprite.renderOrder = 9;
    sprite.scale.set(11, 2.75, 1);
    this.scene.add(sprite);
    this.sprites.push({ sprite, size: 1, age: 0, life: 2.6, sway: 0, vel: new THREE.Vector3(0, 1.4, 0), lyric: true });
  }

  update(dt) {
    const singers = [];
    if (this.own?.def?.shipSong && this.own.visible && !this.own.wrecked) singers.push(this.own);
    for (const s of this.ships?.() ?? []) if (s.def?.shipSong && s.visible && s.health > 0) singers.push(s);
    if (this.enabled) {
      for (const ship of singers) {
        let st = this.state.get(ship);
        if (!st) { st = { noteT: Math.random(), phraseT: 1 + Math.random() * 3 }; this.state.set(ship, st); }
        st.noteT -= dt;
        if (st.noteT <= 0) { this.#note(ship); st.noteT = 0.18 + Math.random() * 0.3; }
        st.phraseT -= dt;
        if (st.phraseT <= 0) { // "ship ship ♪" - a bubble, a burst of notes and the voice
          this.#lyric(ship);
          for (let i = 0; i < 4; i++) this.#note(ship);
          this.#sing(ship);
          st.phraseT = 5 + Math.random() * 4;
        }
      }
    }
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const n = this.sprites[i];
      n.age += dt;
      const k = n.age / n.life;
      n.sprite.position.addScaledVector(n.vel, dt);
      if (!n.lyric) {
        n.sprite.position.x += Math.sin(n.age * 3 + n.sway) * dt * 1.2;
        n.sprite.material.rotation = Math.sin(n.age * 2.5 + n.sway) * 0.35;
        n.sprite.scale.setScalar(n.size * (0.6 + 0.4 * Math.min(1, n.age * 4)));
      }
      // shared materials: fade with a per-sprite opacity via the sprite's own clone only when fading
      const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : Math.min(1, n.age * 5);
      if (fade < 0.999 && !n.own) { n.sprite.material = n.sprite.material.clone(); n.own = true; }
      if (n.own) n.sprite.material.opacity = fade;
      if (k >= 1) {
        this.scene.remove(n.sprite);
        if (n.own) n.sprite.material.dispose();
        this.sprites.splice(i, 1);
      }
    }
  }

  clear() {
    for (const n of this.sprites) { this.scene.remove(n.sprite); if (n.own) n.sprite.material.dispose(); }
    this.sprites.length = 0;
  }
}
