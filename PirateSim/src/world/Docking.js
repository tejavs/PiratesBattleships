import * as THREE from 'three';

/**
 * Free-roam docking. Sail slowly alongside an island's pier and press Enter: the crew brings her
 * in (a short glide onto the berth), she's made fast with mooring lines and rides there with the
 * swell. Enter again casts off - she's left bow-out to sea with half sail.
 *
 * States: 'sea' -> 'docking' -> 'moored' -> (Enter) 'sea'.
 * A dock (see Sabaody.js): { name, pierStart, pierEnd, side: {x,z} (berth side), deckY }.
 */
const ZONE = 55;       // m from the berth where the prompt shows
const SLOW = 3.2;      // m/s: slower than this to dock
const GLIDE = 2.6;     // s to bring her in

export class Docking {
  constructor({ scene, ship, controller, world, isFree, paused = () => false }) {
    Object.assign(this, { scene, ship, controller, world, isFree, paused });
    this.state = 'sea';
    this.dock = null;
    this.t = 0;
    this.cooldown = 0;
    this.onChange = null; // (state, dock) => void
    this.blocked = () => false; // true while the pirate is ashore (no casting off without him)
    this.onAshore = null;  // () => void: E while moored

    // on-screen prompt
    this.prompt = document.createElement('div');
    Object.assign(this.prompt.style, {
      position: 'fixed', left: '50%', bottom: '14%', transform: 'translateX(-50%)', padding: '10px 18px',
      background: 'rgba(10,30,40,0.72)', color: '#f4f0d8', font: '600 16px system-ui, sans-serif',
      borderRadius: '10px', border: '1px solid rgba(160,220,200,0.5)', pointerEvents: 'none',
      display: 'none', zIndex: 20, textAlign: 'center', whiteSpace: 'nowrap',
    });
    document.body.appendChild(this.prompt);

    // mooring lines: bow and stern, a sagging rope each
    const ropeMat = new THREE.LineBasicMaterial({ color: 0x8a6a3a });
    this.ropes = [0, 1].map(() => {
      const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 12 }, () => new THREE.Vector3()));
      const line = new THREE.Line(g, ropeMat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      return line;
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && !e.repeat && this.state === 'moored' && this.isFree() && !this.paused() && !this.blocked()) { this.onAshore?.(); return; }
      if (e.code !== 'Enter' || e.repeat || !this.isFree() || this.paused() || e.target instanceof HTMLInputElement) return;
      if (this.ship.wrecked || this.blocked()) return; // Enter repairs a wreck (ShipController)
      if (this.state === 'moored') this.castOff();
      else if (this.state === 'sea' && this.ready) this.begin(this.ready.dock);
    });
  }

  /** Where this ship lies at the dock: alongside the pier, bow out to sea, clear of the shore. */
  berth(dock) {
    const { pierStart: S, pierEnd: E, side: n } = dock;
    const len = Math.hypot(E.x - S.x, E.z - S.z);
    const fx = (E.x - S.x) / len, fz = (E.z - S.z) / len;
    const hull = this.ship.hull ?? { beam: 4, halfLength: 14 };
    const r = hull.beam * 1.08;
    const off = (dock.width ?? 10) * 0.55 + r + 1.2;                 // clear of the pier's colliders
    const along = THREE.MathUtils.clamp(Math.max(len * 0.5, 12 + hull.halfLength * 0.86), 0, len + hull.halfLength * 0.4);
    return {
      x: S.x + fx * along + n.x * off, z: S.z + fz * along + n.z * off,
      heading: Math.atan2(fx, fz), fx, fz, along, len, hull,
    };
  }

  /** Nearest dock this ship could take right now, with why not if it can't. */
  #check() {
    const s = this.ship.position;
    let best = null;
    for (const isl of this.world.islands) {
      for (const dock of isl.docks ?? []) {
        const b = this.berth(dock);
        const d = Math.hypot(s.x - b.x, s.z - b.z);
        if (d < ZONE && (!best || d < best.d)) best = { dock, b, d };
      }
    }
    if (!best) return null;
    // which side of the pier is she on?
    const { dock } = best;
    const lateral = (s.x - dock.pierStart.x) * dock.side.x + (s.z - dock.pierStart.z) * dock.side.z;
    best.wrongSide = lateral < 0;
    best.tooFast = Math.abs(this.controller.speed) > SLOW;
    return best;
  }

  begin(dock) {
    this.dock = dock;
    this.state = 'docking';
    this.t = 0;
    this.from = { x: this.ship.position.x, z: this.ship.position.z, heading: this.controller.heading, speed: this.controller.speed };
    this.controller.setEnabled(false);
    this.onChange?.('docking', dock);
  }

  castOff() {
    if (this.state !== 'moored') return;
    for (const r of this.ropes) r.visible = false;
    const c = this.controller;
    c.setEnabled(true);
    Object.assign(c, { sail: 0.5, sailTarget: 0.5, speed: 1.5, rudder: 0, yawRate: 0 });
    this.state = 'sea';
    this.cooldown = 4;
    this.onChange?.('sea', this.dock);
    this.dock = null;
  }

  /** Back to open sea at once (ship reset, menu, battles). */
  reset() {
    for (const r of this.ropes) r.visible = false;
    this.prompt.style.display = 'none';
    if (this.state !== 'sea') this.controller.setEnabled(this.isFree());
    this.state = 'sea';
    this.dock = null;
    this.ready = null;
  }

  say(text) {
    if (!text) { this.prompt.style.display = 'none'; return; }
    if (this.prompt.textContent !== text) this.prompt.textContent = text;
    this.prompt.style.display = '';
  }

  #hold(b) {
    const c = this.controller;
    this.ship.position.x = b.x;
    this.ship.position.z = b.z;
    c.heading = b.heading;
    this.ship.rotation.y = b.heading;
    Object.assign(c, { speed: 0, yawRate: 0, rudder: 0, sail: 0, sailTarget: 0 });
    c.velocity.set(0, 0, 0);
    this.ship.heel = 0;
    this.ship.setSailAmount?.(0);
  }

  #updateRopes(b) {
    const dock = this.dock, hull = b.hull;
    const h = b.heading;
    // ship-local +X points to world (cos h, -sin h): pick the side facing the pier
    const sx = Math.cos(h) * -dock.side.x + -Math.sin(h) * -dock.side.z > 0 ? 1 : -1;
    const deckY = dock.deckY ?? 3;
    const ends = [0.62, -0.62];
    const a = new THREE.Vector3(), p = new THREE.Vector3();
    this.ropes.forEach((rope, i) => {
      this.ship.body.localToWorld(a.set(sx * hull.beam * 0.85, 2.6, hull.halfLength * ends[i]));
      // bollard on the pier edge, a little fore/aft of the cleat so the lines splay
      const along = THREE.MathUtils.clamp(b.along + hull.halfLength * ends[i] * 1.25, 1, b.len - 1);
      p.set(dock.pierStart.x + b.fx * along + dock.side.x * ((dock.width ?? 10) / 2 - 0.4), deckY + 1.4, dock.pierStart.z + b.fz * along + dock.side.z * ((dock.width ?? 10) / 2 - 0.4));
      const pos = rope.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const t = k / (pos.count - 1);
        const sag = Math.sin(Math.PI * t) * 1.2;
        pos.setXYZ(k, a.x + (p.x - a.x) * t, a.y + (p.y - a.y) * t - sag, a.z + (p.z - a.z) * t);
      }
      pos.needsUpdate = true;
      rope.visible = true;
    });
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.isFree()) { if (this.state !== 'sea' || this.prompt.style.display !== 'none') this.reset(); return; }
    if (this.ship.wrecked && this.state !== 'sea') this.reset();

    if (this.state === 'sea') {
      this.ready = null;
      const c = this.cooldown > 0 ? null : this.#check();
      if (!c) return this.say(null);
      if (c.wrongSide) return this.say(`⚓ ${c.dock.name} - come alongside the other side of the pier`);
      if (c.tooFast) return this.say(`⚓ ${c.dock.name} - slow down to dock (press S)`);
      this.ready = c;
      return this.say(`⚓ Press Enter to dock at ${c.dock.name}`);
    }

    if (this.controller._enabled) this.controller.setEnabled(false); // unpausing re-enables it: the crew has the helm
    const b = this.berth(this.dock);
    if (this.state === 'docking') {
      this.t = Math.min(1, this.t + dt / GLIDE);
      const e = this.t * this.t * (3 - 2 * this.t); // smoothstep
      const f = this.from;
      let dh = b.heading - f.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));   // shortest way round
      const c = this.controller;
      this.ship.position.x = f.x + (b.x - f.x) * e;
      this.ship.position.z = f.z + (b.z - f.z) * e;
      c.heading = f.heading + dh * e;
      this.ship.rotation.y = c.heading;
      c.speed = f.speed * (1 - e);
      c.sail = c.sailTarget = 0;
      this.ship.setSailAmount?.(Math.max(0, 0.5 * (1 - e * 2)));
      this.say('⚓ Bringing her in...');
      if (this.t >= 1) {
        this.state = 'moored';
        this.onChange?.('moored', this.dock);
      }
      return;
    }

    // moored: hold the berth, keep the lines taut-ish as she bobs
    this.#hold(b);
    this.#updateRopes(b);
    if (!this.blocked()) this.say(`⚓ Moored at ${this.dock.name} · E: go ashore · Enter: cast off`);
  }
}
