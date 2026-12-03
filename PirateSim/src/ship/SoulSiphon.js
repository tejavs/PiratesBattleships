import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';
import { noteMaterials } from '../fx/ShipSong.js';

const SOUL = 0xd9b8ff;   // pale violet
const AURA = [0xc070ff, 0xff7ad8, 0x8a3cff, 0xffd0f0];

/**
 * Soul Siphon (Queen's Melody): press V and queen sings - a volley of music notes pours out
 * of the figurehead and homes in on the nearest enemy in reach. The first note to land tears out
 * a piece of soul: the target loses some hull (life); the soul drifts back to her ship and heals
 * it by the same amount. Works on enemy ships (players and bots) and the sea monster. Timed: the
 * cooldown restarts after every use. Also plays other players' casts (startRemote).
 */
export class SoulSiphon {
  constructor({ scene, ship, controller, effects, fish }) {
    Object.assign(this, { scene, ship, controller, effects, fish });
    this.params = {
      cooldown: 16,     // seconds, restarts after every use
      range: 170,       // metres
      steal: 15,        // % hull taken from a ship (and healed)
      monsterSteal: 10, // monster health taken (heals `steal` %)
      cast: 0.6,        // aura before the song starts
      notes: 12,        // music notes in the volley
      volley: 0.7,      // seconds over which they pour out of the queen's head
      noteFlight: 0.85, // seconds for each note to reach the target
      flight: 1.4,      // seconds for the stolen soul to drift home
    };
    this.label = 'Soul Siphon';
    this.cooldownLeft = 0;
    this.casts = [];          // { caster, target, owner, phase, t, orb, from }
    this.targets = null;      // () => [{ id, ship }] enemy ships (multiplayer)
    this.onCast = null;       // (targetId) => void   multiplayer broadcast
    this.onSteal = null;      // (targetId, owner) => void  apply the loss (own ship / bots)
    this.onMessage = null;    // (text) => void
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('magic'); this.cast(); }
    });
  }

  get available() {
    return !!this.ship.def?.soulSiphon;
  }

  get active() {
    return this.casts.find((c) => c.caster === this.ship && c.owner === 'local');
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && !this.active && this.controller.enabled && !this.ship.wrecked;
  }

  /** HUD text for the ability row. */
  get statusText() {
    const a = this.active;
    if (a) return a.phase === 'flight' ? 'soul stolen!' : '\u266A Life... or death? \u266A';
    return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  /** Nearest enemy in reach, favouring ones ahead: { id, ship } or { id: 'monster' } or null. */
  #pickTarget() {
    const pos = this.ship.position, h = this.ship.rotation.y;
    const fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    let best = null, bestScore = Infinity;
    const consider = (id, p, ship) => {
      const to = p.clone().sub(pos).setY(0);
      const d = to.length();
      if (d > this.params.range || d < 1) return;
      const ahead = to.dot(fwd) / d;               // -1 behind .. 1 dead ahead
      const score = d * (1.6 - 0.6 * ahead);
      if (score < bestScore) { bestScore = score; best = { id, ship, pos: p }; }
    };
    for (const t of this.targets?.() ?? []) consider(t.id, t.ship.position, t.ship);
    const m = this.fish?.monster;
    if (m?.active && !m.dead && m.state !== 'warn' && m.state !== 'dying') consider('monster', m.head.position, null);
    return best;
  }

  cast() {
    if (!this.ready) return false;
    const target = this.#pickTarget();
    if (!target) {
      this.onMessage?.('Soul Siphon: no soul within reach');
      return false;
    }
    this.cooldownLeft = this.params.cooldown;
    this.#start(this.ship, target.id, target.ship, 'local');
    this.onCast?.(target.id);
    return true;
  }

  /** Someone else's Queen's Melody casting at `targetShip` (or the monster) - visuals only. */
  startRemote(caster, targetId, targetShip, owner) {
    sfx.play('magic', caster?.position);
    this.#start(caster, targetId, targetShip, owner);
  }

  #start(caster, targetId, targetShip, owner) {
    this.casts.push({ caster, targetId, targetShip, owner, phase: 'cast', t: 0, orb: null, from: null, notes: [], sent: 0, stolen: false });
  }

  #targetPos(c) {
    if (c.targetId === 'monster') return this.fish.monster.head.position.clone();
    return c.targetShip ? c.targetShip.position.clone().setY(c.targetShip.body.position.y + 6) : null;
  }

  /** Where queen sings from: the figurehead if there is one. */
  #mouth(ship) {
    const fig = ship.getObjectByName?.('figurehead');
    if (fig) {
      fig.updateWorldMatrix(true, false);
      return fig.getWorldPosition(new THREE.Vector3());
    }
    return ship.position.clone().setY(8);
  }

  /** The soul is torn out (first note lands): apply the loss - the owner of the target does. */
  #steal(c, at) {
    if (c.stolen) return;
    c.stolen = true;
    const p = this.params, fx = this.effects;
    if (c.targetId === 'monster') {
      if (c.owner === 'local') this.fish.applyMonsterDamage(p.monsterSteal, 'soul');
    } else {
      this.onSteal?.(c.targetId, c.owner);
    }
    for (let k = 0; k < 18; k++) {
      fx.spawn({
        pos: at.clone(), vel: new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(10),
        life: 0.8, size0: 1, size1: 3, texture: fx.tex.flash, additive: true, color: k % 2 ? SOUL : 0x9a5cff, opacity: 0.9, drag: 2,
      });
    }
  }

  #makeOrb() {
    const orb = new THREE.Group();
    const glow = (r, color, opacity) => new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    orb.add(glow(0.9, 0xffffff, 0.9), glow(1.6, SOUL, 0.45), glow(2.6, 0x9a5cff, 0.2));
    // a little ghost face: two dark eyes
    for (const s of [1, -1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0x2a1040 }));
      eye.position.set(s * 0.32, 0.18, 0.82);
      orb.add(eye);
    }
    this.scene.add(orb);
    return orb;
  }

  #aura(ship, rate, dt) {
    if (Math.random() > rate * dt) return;
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 6;
    this.effects.spawn({
      pos: ship.position.clone().add(new THREE.Vector3(Math.cos(a) * r, 1.5 + Math.random() * 4, Math.sin(a) * r)),
      vel: new THREE.Vector3(0, 4 + Math.random() * 4, 0), life: 1.1, size0: 1.2, size1: 3.5,
      texture: this.effects.tex.flash, additive: true, color: AURA[Math.floor(Math.random() * AURA.length)], opacity: 0.8, drag: 1,
    });
  }

  update(dt) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    const p = this.params, fx = this.effects;
    for (let i = this.casts.length - 1; i >= 0; i--) {
      const c = this.casts[i];
      c.t += dt;
      this.#aura(c.caster, c.phase === 'cast' ? 60 : 25, dt);
      if (c.phase === 'cast') {
        const at = this.#targetPos(c);
        if (at) this.#aura({ position: at.clone().setY(0) }, 40, dt); // the victim shivers too
        if (c.t >= p.cast) {
          if (!at) { this.casts.splice(i, 1); continue; }
          c.phase = 'volley'; c.t = 0;
        }
      } else if (c.phase === 'volley') {
        // pour the notes out of the head, each curving in on the target on its own arc
        const at = this.#targetPos(c) ?? c.lastAt;
        if (!at) { this.#endCast(c, i); continue; }
        c.lastAt = at;
        const mats = noteMaterials();
        while (c.sent < p.notes && c.t >= (c.sent / p.notes) * p.volley) {
          const sprite = new THREE.Sprite(mats[Math.floor(Math.random() * mats.length)].clone()); // own copy: it spins
          sprite.scale.setScalar(1.8 + Math.random() * 0.8);
          sprite.renderOrder = 8;
          const from = this.#mouth(c.caster);
          sprite.position.copy(from);
          this.scene.add(sprite);
          const side = (c.sent % 2 ? 1 : -1) * (2 + Math.random() * 5);
          c.notes.push({ sprite, from, t: 0, side, lift: 6 + Math.random() * 7, spin: (Math.random() - 0.5) * 6 });
          c.sent++;
        }
        for (let n = c.notes.length - 1; n >= 0; n--) {
          const note = c.notes[n];
          note.t += dt;
          const k = Math.min(1, note.t / p.noteFlight);
          const e = k * k * (3 - 2 * k);
          const pos = note.from.clone().lerp(at, e);
          const dir = at.clone().sub(note.from).setY(0).normalize();
          pos.y += Math.sin(k * Math.PI) * note.lift;                                   // arc up and over
          pos.x += -dir.z * Math.sin(k * Math.PI) * note.side;                          // fan out sideways
          pos.z += dir.x * Math.sin(k * Math.PI) * note.side;
          note.sprite.position.copy(pos);
          note.sprite.material.rotation = note.t * note.spin;
          if (Math.random() < dt * 20) {
            fx.spawn({ pos: pos.clone(), vel: new THREE.Vector3(0, -0.5, 0), life: 0.5, size0: 0.9, size1: 0.2,
              texture: fx.tex.flash, additive: true, color: Math.random() < 0.5 ? 0xff7ad8 : SOUL, opacity: 0.8, drag: 1 });
          }
          if (k >= 1) { // a note strikes the ship: a pink spark, and the first one steals the life
            for (let q = 0; q < 6; q++) {
              fx.spawn({ pos: at.clone(), vel: new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(8),
                life: 0.5, size0: 0.8, size1: 2.2, texture: fx.tex.flash, additive: true, color: AURA[q % AURA.length], opacity: 0.9, drag: 2 });
            }
            this.#steal(c, at);
            this.scene.remove(note.sprite);
            note.sprite.material.dispose();
            c.notes.splice(n, 1);
          }
        }
        if (c.sent >= p.notes && c.notes.length === 0) { // the soul is out: it drifts home
          c.phase = 'flight'; c.t = 0;
          c.from = at.clone();
          c.orb = this.#makeOrb();
          c.orb.position.copy(at);
        }
      } else {
        const k = Math.min(1, c.t / p.flight);
        const to = c.caster.position.clone().setY(c.caster.body.position.y + 8);
        const e = k * k * (3 - 2 * k);
        const pos = c.from.clone().lerp(to, e);
        pos.y += Math.sin(k * Math.PI) * 14;                           // a ghostly arc
        pos.x += Math.sin(k * Math.PI * 3) * 1.5;                      // with a wobble
        c.orb.position.copy(pos);
        c.orb.lookAt(to);
        c.orb.scale.setScalar(1 + 0.15 * Math.sin(c.t * 18));
        if (Math.random() < dt * 50) {
          fx.spawn({
            pos: pos.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 2, -1, (Math.random() - 0.5) * 2), life: 0.9,
            size0: 1.6, size1: 0.3, texture: fx.tex.flash, additive: true, color: Math.random() < 0.5 ? SOUL : 0xff9ae0, opacity: 0.8, drag: 1,
          });
        }
        if (k >= 1) { // the soul is absorbed: heal the caster
          for (let n = 0; n < 24; n++) {
            fx.spawn({
              pos: to.clone(), vel: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(12),
              life: 1, size0: 1.2, size1: 3, texture: fx.tex.flash, additive: true, color: AURA[n % AURA.length], opacity: 0.9, drag: 2,
            });
          }
          if (c.owner === 'local' && c.caster === this.ship && this.ship.health > 0) {
            const before = this.ship.health;
            this.ship.health = Math.min(this.ship.maxHealth ?? 100, this.ship.health + p.steal);
            this.onMessage?.(`Soul Siphon! Stole ${(this.ship.health - before).toFixed(0)}% life`);
          }
          this.#endCast(c, i);
        }
      }
    }
  }

  #endCast(c, i) {
    for (const n of c.notes ?? []) { this.scene.remove(n.sprite); n.sprite.material.dispose(); }
    if (c.orb) {
      this.scene.remove(c.orb);
      c.orb.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    }
    this.casts.splice(i, 1);
  }

  reset() {
    for (let i = this.casts.length - 1; i >= 0; i--) this.#endCast(this.casts[i], i);
    this.cooldownLeft = 0;
  }
}
