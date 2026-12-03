import { sfx } from '../audio/Sfx.js';
import * as THREE from 'three';

/**
 * Race power-ups. Rows of glowing orbs float across the lane between the gates; sail through one
 * and you hold one attack (one at a time; the orb comes back a few seconds later). Press Space (or
 * E) to throw it at the racer in front of you - which attack depends on your boat:
 *
 *   Smoke Trike       Smoke Bomb    a smoke shell bursts over the target: their screen fills with smoke
 *   Ember Skiff       Flame Shot    a fireball: the target is stunned (dead in the water) for a moment
 *   Driftwood Dinghy  Rocket Punch  the rower's arm stretches out and punches the target off its line
 *   Frost Cycle       Frost Snare   an ice shard: the sea round the target freezes and slows whoever is on it
 *   Coffin Boat       Phantom Slash a green crescent of sword-wind skims the sea and cuts the target: knocked back, stunned
 *
 * Every client draws every attack (fx message 'pu'); the hit itself is applied by whoever drives
 * the target (the player for their own boat, the host for its bots), so it lands once.
 */
export const ATTACKS = {
  smoke: { name: 'Smoke Bomb', icon: '💨', speed: 55 },
  flame: { name: 'Flame Shot', icon: '🔥', speed: 65 },
  punch: { name: 'Rocket Punch', icon: '👊', speed: 0 },
  freeze: { name: 'Frost Snare', icon: '❄️', speed: 60 },
  slash: { name: 'Phantom Slash', icon: '🗡️', speed: 75 },
};
const BY_SHIP = { trike: 'smoke', skiff: 'flame', dinghy: 'punch', frost: 'freeze', raft: 'slash' };
export const attackOf = (shipId) => BY_SHIP[shipId] ?? 'flame';

const SLASH_DELAY = 0.36; // s: matches the Coffin Boat rider's swing (raft/buildRaft.js)

export const PU = {
  rows: [0.5, 2.5, 4.5, 6.5],   // rows of orbs, in gates (k.5 = halfway between gate k and k+1)
  across: [-20, -10, 0, 10, 20], // lateral spots in a row (m from the centre line)
  pickRadius: 5,
  respawn: 5,                   // seconds before a taken orb comes back
  range: 140,                   // m: furthest target
  cone: 1.2,                    // rad: "in front" half-angle
  flameStun: 1.6,
  smokeTime: 5,
  punchStun: 0.7,
  punchReach: 0.32,             // seconds for the arm to reach the target
  freezeTime: 5,
  freezeRadius: 14,
  freezeSlow: 0.4,
  slashStun: 1.1,
  botWait: [1, 3.5],            // bots hold an attack this long (s) before throwing it
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const softTex = (() => {
  let t = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();

/** A pool of world-space sprites: fire, smoke, sparkles, splashes. */
class Particles {
  constructor(group, maps, n = 320) {
    this.maps = maps;
    this.list = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      group.add(s);
      this.list.push({ s, life: 0, max: 1, v: V(), s0: 1, s1: 2, a: 1, rise: 0, drag: 1 });
    }
    this.k = 0;
  }

  spawn(p, v, { life = 1, s0 = 0.5, s1 = 2, color = 0xffffff, add = false, map = 'soft', a = 1, rise = 0, drag = 1 } = {}) {
    const q = this.list[this.k = (this.k + 1) % this.list.length];
    const m = q.s.material;
    m.map = this.maps[map];
    m.color.set(color);
    m.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.rotation = Math.random() * 6.28;
    m.needsUpdate = true;
    q.s.position.copy(p);
    q.v.copy(v);
    Object.assign(q, { life, max: life, s0, s1, a, rise, drag });
    q.s.visible = true;
    q.s.scale.setScalar(s0);
  }

  update(dt) {
    for (const q of this.list) {
      if (!q.s.visible) continue;
      q.life -= dt;
      if (q.life <= 0) { q.s.visible = false; continue; }
      const t = 1 - q.life / q.max;
      q.v.multiplyScalar(Math.max(0, 1 - dt * q.drag));
      q.v.y += q.rise * dt;
      q.s.position.addScaledVector(q.v, dt);
      q.s.scale.setScalar(q.s0 + (q.s1 - q.s0) * Math.sqrt(t));
      q.s.material.opacity = q.a * Math.min(1, t * 8) * (1 - t);
    }
  }

  dispose() { for (const q of this.list) q.s.material.dispose(); }
}

export class RacePowerUps {
  constructor(race) {
    this.race = race;
    this.mp = race.mp;
    const course = race.course;
    this.group = new THREE.Group();
    this.group.name = 'race_powerups';
    this.mp.scene.add(this.group);
    const loader = new THREE.TextureLoader();
    const base = import.meta.env.BASE_URL + 'textures/';
    const load = (f) => { const t = loader.load(base + f); t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.tex = { soft: softTex(), smoke: load('trike/smoke.webp'), ice: load('frost/ice_path.webp') };
    this.fx = new Particles(this.group, this.tex);
    this.held = new Map();     // racer id -> attack kind
    this.botWait = new Map();  // bot id -> seconds before it throws
    this.shots = [];           // projectiles / punches in flight
    this.patches = [];         // frozen sea
    this.smoked = new Map();   // racer id -> seconds (bots: slowed, can't see)
    this.myTarget = null;

    // ---- orbs
    const orbMat = new THREE.MeshStandardMaterial({ color: 0xffc94a, emissive: 0xffa21a, emissiveIntensity: 0.9, metalness: 0.2, roughness: 0.3, transparent: true, opacity: 0.8, flatShading: true });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const orbGeo = new THREE.IcosahedronGeometry(1.1, 1), coreGeo = new THREE.OctahedronGeometry(0.45);
    this.orbs = [];
    const N = course.path.length, G = course.gateCount;
    for (const row of PU.rows) {
      const k = Math.floor(row) % G, k2 = (k + 1) % G;
      const a = course.cum[course.gateIdx[k]], b = k2 ? course.cum[course.gateIdx[k2]] : course.length;
      const want = a + (b - a) * (row - Math.floor(row));
      let i = 0;
      while (i < N - 1 && course.cum[i + 1] <= want) i++;
      const p = course.path[i], t = course.tangents[i];
      for (const lat of PU.across) {
        const g = new THREE.Group();
        g.position.set(p.x + t.z * lat, 0, p.z - t.x * lat);
        g.add(new THREE.Mesh(orbGeo, orbMat), new THREE.Mesh(coreGeo, coreMat));
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.soft, color: 0xffc040, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.scale.setScalar(4);
        g.add(glow);
        this.group.add(g);
        this.orbs.push({ g, gone: 0, phase: Math.random() * 6.28 });
      }
    }

    // ---- smoke overlay (our own screen)
    const ov = document.createElement('div');
    ov.id = 'pu-smoke';
    ov.style.cssText = 'position:fixed;inset:0;z-index:15;pointer-events:none;opacity:0;overflow:hidden';
    for (let i = 0; i < 9; i++) {
      const b = document.createElement('div');
      const sz = 55 + Math.random() * 40;
      b.style.cssText = `position:absolute;left:${-15 + Math.random() * 85}%;top:${-15 + Math.random() * 75}%;width:${sz}vmax;height:${sz}vmax;`
        + 'border-radius:50%;background:radial-gradient(circle, rgba(196,198,202,.97) 0%, rgba(160,162,168,.85) 40%, rgba(140,142,148,0) 70%)';
      b.dataset.dx = (Math.random() - 0.5) * 6;
      b.dataset.dy = (Math.random() - 0.5) * 4;
      ov.appendChild(b);
    }
    document.body.appendChild(ov);
    this.overlay = ov;
    this.smokeMe = 0;

    // ---- HUD slot + target marker
    const slot = document.createElement('div');
    slot.id = 'pu-slot';
    slot.style.cssText = 'position:fixed;left:12px;top:256px;z-index:20;pointer-events:none;width:180px;box-sizing:border-box;padding:8px 10px;'
      + 'background:rgba(20,14,8,.6);border:1px solid rgba(255,210,122,.35);border-radius:10px;font:600 14px Georgia,serif;color:#f3e6c4;text-shadow:0 2px 3px #000';
    document.body.appendChild(slot);
    this.slot = slot;
    this.slotText = '';
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 6, 32), new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.85, depthTest: false }));
    ring.renderOrder = 10;
    ring.visible = false;
    this.group.add(ring);
    this.marker = ring;

    this.keyHandler = (e) => {
      if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat && !(e.target instanceof HTMLInputElement)) {
        if (e.code === 'Space') e.preventDefault();
        this.fireMine();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  // ------------------------------------------------------------------ racers
  shipOf(id) {
    if (id === this.mp.id) return this.mp.eliminated ? null : this.mp.ship;
    const r = this.mp.remotes.get(id);
    return r?.ship.visible ? r.ship : null;
  }

  /** Everyone still racing: [{ id, ship }]. */
  racers() {
    const out = [];
    const fin = this.race.finishes;
    if (!this.mp.eliminated && !this.race.me.finished) out.push({ id: this.mp.id, ship: this.mp.ship });
    for (const r of this.mp.remotes.values()) if (r.ship.visible && !fin.has(r.id) && !(r.sink > 1)) out.push({ id: r.id, ship: r.ship });
    return out;
  }

  /** Who `id` would hit: the nearest racer in front within range, else the nearest one at all. */
  targetFor(id, ship) {
    let best = null, bd = Infinity, any = null, ad = Infinity;
    const p = ship.position, h = ship.rotation.y;
    for (const o of this.racers()) {
      if (o.id === id) continue;
      const dx = o.ship.position.x - p.x, dz = o.ship.position.z - p.z, d = Math.hypot(dx, dz);
      if (d > PU.range) continue;
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - h), Math.cos(Math.atan2(dx, dz) - h)));
      if (off < PU.cone && d < bd) { bd = d; best = o; }
      if (d < ad) { ad = d; any = o; }
    }
    return best ?? any;
  }

  // ------------------------------------------------------------------ throwing
  fireMine() {
    const { mp } = this;
    const kind = this.held.get(mp.id);
    if (!kind || !this.race.started || mp.controller.frozen > 0 || this.race.me.finished) return;
    const t = this.targetFor(mp.id, mp.ship);
    if (!t) { mp.hud.toast('No one in range to hit', 1.2); return; }
    this.held.delete(mp.id);
    this.#launch(mp.id, kind, t.id);
    mp.net.send('fx', { kind: 'pu', a: kind, target: t.id });
  }

  #botFire(bot, kind) {
    const t = this.targetFor(bot.id, bot.ship);
    if (!t) return false;
    this.held.delete(bot.id);
    this.#launch(bot.id, kind, t.id);
    this.mp.sendAs(bot.id, 'fx', { kind: 'pu', a: kind, target: t.id });
    return true;
  }

  /** Someone else's attack (a player, or another host's bot). */
  remote(from, kind, target) {
    if (!ATTACKS[kind] || !this.shipOf(from)) return;
    this.#launch(from, kind, target);
  }

  #launch(from, kind, target) {
    const src = this.shipOf(from);
    if (!src) return;
    const start = src.position.clone().setY(src.position.y + 1.4);
    // each attack has its own launch sound; the slash leaves on the sword's down-stroke
    sfx.play(`${kind}Go`, src.position, { delay: kind === 'slash' ? SLASH_DELAY * 0.7 : 0 });
    src.parts?.onAttack?.(kind); // e.g. the Coffin Boat's rider draws his sword and swings
    if (kind === 'punch') {
      this.shots.push({ kind, from, target, t: 0, hit: false, arm: this.#arm() });
      return;
    }
    const d = this.shipOf(target)?.position.distanceTo(start) ?? 40;
    const T = THREE.MathUtils.clamp(d / ATTACKS[kind].speed, 0.35, 2.6);
    let body;
    if (kind === 'flame') {
      body = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.soft, color: 0xffb040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      body.scale.setScalar(2.2);
    } else if (kind === 'smoke') {
      body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.6, metalness: 0.3 }));
    } else if (kind === 'slash') { // a flat crescent of green sword-wind, edge on, skimming the water
      body = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.16, 4, 24, Math.PI * 0.9).rotateZ(Math.PI * 0.05),
        new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      body.scale.set(1, 0.35, 1);
    } else {
      body = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshStandardMaterial({ color: 0xbfeaff, emissive: 0x4fb4ff, emissiveIntensity: 0.8, transparent: true, opacity: 0.9, flatShading: true }));
      body.scale.y = 2.2;
    }
    body.position.copy(start);
    this.group.add(body);
    // the slash leaves on the sword's down-stroke
    const t0 = kind === 'slash' ? -SLASH_DELAY : 0;
    body.visible = t0 >= 0;
    this.shots.push({ kind, from, target, t: t0, T, start, body, last: start.clone(), hit: false });
  }

  /** The stretching arm for Rocket Punch: a striped sleeve, a long rubbery arm and a big fist. */
  #arm() {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xc98e62, emissive: 0xc98e62, emissiveIntensity: 0.25, roughness: 0.6 });
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), skin);
    const fist = new THREE.Group();
    fist.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), skin));
    const knuck = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.3), skin);
    knuck.position.z = 0.38;
    fist.add(knuck);
    g.add(limb, fist);
    this.group.add(g);
    return { g, limb, fist, skin };
  }

  // ------------------------------------------------------------------ hits
  /** Apply a hit to the target if we're the one driving it (our boat, or the host's bot). */
  #hit(kind, from, target, at) {
    const { mp } = this;
    const me = target === mp.id;
    const bot = !me && mp.isHost ? mp.remotes.get(target) : null;
    const ctl = me ? mp.controller : bot?.isBot ? bot.controller : null;
    const tship = this.shipOf(target);
    const fromName = from === mp.id ? 'You' : mp.nameOf(from);
    // everyone sees the hit
    sfx.play(`${kind}Hit`, at);
    if (kind === 'flame') this.#burstFire(at);
    if (kind === 'smoke') this.#burstSmoke(at);
    if (kind === 'punch') this.#burstPunch(at);
    if (kind === 'freeze') this.#freeze(at, from);
    if (kind === 'slash') this.#burstSlash(at);
    if (me) mp.hud.toast(`${ATTACKS[kind].icon} ${fromName} hit you with ${ATTACKS[kind].name}!`, 2);
    else if (from === mp.id) mp.hud.toast(`${ATTACKS[kind].icon} ${ATTACKS[kind].name} hit ${mp.nameOf(target)}!`, 1.6);
    if (!ctl || !tship) return;
    if (kind === 'flame') { ctl.stun(PU.flameStun); ctl.frozenBy = 'pu'; }
    if (kind === 'smoke') { if (me) this.smokeMe = PU.smokeTime; else this.smoked.set(target, PU.smokeTime); }
    if (kind === 'punch' || kind === 'slash') {
      const src = this.shipOf(from);
      const push = tship.position.clone().sub(src?.position ?? tship.position).setY(0);
      if (push.lengthSq() < 0.01) push.set(1, 0, 0);
      push.normalize();
      tship.position.addScaledVector(push, kind === 'slash' ? 3 : 5);
      ctl.speed *= 0.25;
      ctl.stun(kind === 'slash' ? PU.slashStun : PU.punchStun);
      ctl.frozenBy = 'pu';
    }
  }

  #burstFire(p) {
    for (let i = 0; i < 26; i++) {
      const v = V((Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 9);
      this.fx.spawn(p, v, { life: 0.6 + Math.random() * 0.6, s0: 1, s1: 3.5, color: i % 3 ? 0xff7a1a : 0xffd060, add: true, drag: 2.5 });
    }
    for (let i = 0; i < 8; i++) this.fx.spawn(p, V((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3), { life: 2, s0: 1.5, s1: 5, color: 0x555555, map: 'smoke', a: 0.7, rise: 0.4 });
  }

  #burstSmoke(p) {
    for (let i = 0; i < 30; i++) {
      const v = V((Math.random() - 0.5) * 8, 0.5 + Math.random() * 2.5, (Math.random() - 0.5) * 8);
      this.fx.spawn(p.clone().add(V(0, Math.random() * 2, 0)), v, { life: 4 + Math.random() * 2.5, s0: 2.5, s1: 10 + Math.random() * 5, color: 0xb8babd, map: 'smoke', a: 0.95, drag: 0.8 });
    }
  }

  #burstPunch(p) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.fx.spawn(p, V(Math.cos(a) * 12, Math.random() * 4, Math.sin(a) * 12), { life: 0.35, s0: 0.6, s1: 1.4, color: 0xfff3c8, add: true, drag: 5 });
    }
    for (let i = 0; i < 14; i++) this.fx.spawn(p.clone().setY(p.y - 1), V((Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6), { life: 0.9, s0: 0.5, s1: 1.8, color: 0xeef8ff, a: 0.9, rise: -9, drag: 0.5 });
  }

  #burstSlash(p) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      this.fx.spawn(p, V(Math.cos(a) * 10, (Math.random() - 0.3) * 4, Math.sin(a) * 10), { life: 0.5, s0: 0.8, s1: 0.2, color: i % 2 ? 0x8dffb0 : 0xeaffee, add: true, drag: 4 });
    }
    for (let i = 0; i < 12; i++) this.fx.spawn(p.clone().setY(p.y - 0.8), V((Math.random() - 0.5) * 5, 3 + Math.random() * 4, (Math.random() - 0.5) * 5), { life: 0.9, s0: 0.5, s1: 1.6, color: 0xeef8ff, a: 0.9, rise: -9, drag: 0.5 });
  }

  #freeze(p, owner) {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(PU.freezeRadius, 40).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: this.tex.ice, color: 0xdff4ff, emissive: 0x3a7fb0, emissiveIntensity: 0.5, roughness: 0.25, transparent: true, opacity: 0.9, depthWrite: false }));
    g.add(disc);
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0xcdeeff, emissive: 0x58a8e8, emissiveIntensity: 0.6, transparent: true, opacity: 0.85, flatShading: true });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.2, h = 1.2 + Math.random() * 2.2;
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.35 + Math.random() * 0.3, h, 5), spikeMat);
      s.position.set(Math.cos(a) * PU.freezeRadius * 0.95, h / 2 - 0.3, Math.sin(a) * PU.freezeRadius * 0.95);
      s.rotation.set((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6);
      g.add(s);
    }
    g.position.set(p.x, 0, p.z);
    g.scale.setScalar(0.01);
    this.group.add(g);
    this.patches.push({ g, disc, spikeMat, owner, x: p.x, z: p.z, t: 0 });
    for (let i = 0; i < 20; i++) this.fx.spawn(p, V((Math.random() - 0.5) * 14, 2 + Math.random() * 4, (Math.random() - 0.5) * 14), { life: 0.9, s0: 0.4, s1: 1, color: 0xcff0ff, add: true, drag: 2 });
  }

  /** Speed factor for racer `id` at pos: frozen sea (not your own) and, for bots, smoke in their eyes. */
  slowOf(id, pos) {
    let k = 1;
    for (const pt of this.patches) {
      if (pt.owner === id || pt.t > PU.freezeTime) continue;
      if ((pos.x - pt.x) ** 2 + (pos.z - pt.z) ** 2 < PU.freezeRadius ** 2) k = Math.min(k, PU.freezeSlow);
    }
    if ((this.smoked.get(id) ?? 0) > 0) k *= 0.75;
    return k;
  }

  // ------------------------------------------------------------------ per frame
  update(dt, time) {
    const { mp, race } = this;
    const waves = mp.waves;
    // orbs: bob, spin, get picked up, come back
    const racers = race.started ? this.racers() : [];
    for (const o of this.orbs) {
      const p = o.g.position;
      if (o.gone > 0) {
        o.gone -= dt;
        o.g.visible = o.gone <= 0;
        if (o.gone <= 0) o.g.scale.setScalar(0.01);
        continue;
      }
      o.g.scale.setScalar(Math.min(1, o.g.scale.x + dt * 2.5));
      p.y = waves.getHeight(p.x, p.z, time) + 1.6 + Math.sin(time * 2 + o.phase) * 0.3;
      o.g.rotation.set(time * 0.7 + o.phase, time * 1.1, 0);
      for (const r of racers) {
        const dx = r.ship.position.x - p.x, dz = r.ship.position.z - p.z;
        if (dx * dx + dz * dz > PU.pickRadius ** 2) continue;
        o.gone = PU.respawn;
        o.g.visible = false;
        sfx.play('chime', p);
        for (let i = 0; i < 10; i++) this.fx.spawn(p, V((Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8), { life: 0.6, s0: 0.5, s1: 1.2, color: 0xffd060, add: true, drag: 2 });
        // only the one who drives that racer hands out the attack
        const bot = mp.isHost ? mp.remotes.get(r.id) : null;
        if (r.id === mp.id || bot?.isBot) {
          if (!this.held.has(r.id)) {
            const kind = attackOf(r.ship.def?.id);
            this.held.set(r.id, kind);
            if (r.id === mp.id) mp.hud.toast(`${ATTACKS[kind].icon} ${ATTACKS[kind].name}! Press Space to throw it`, 2);
            else this.botWait.set(r.id, PU.botWait[0] + Math.random() * (PU.botWait[1] - PU.botWait[0]));
          }
        }
        break;
      }
    }
    // host: bots throw what they hold once someone's in front of them
    if (mp.isHost) {
      for (const [id, kind] of this.held) {
        if (id === mp.id) continue;
        const bot = mp.remotes.get(id);
        if (!bot?.isBot || !bot.ship.visible) { this.held.delete(id); continue; }
        const w = (this.botWait.get(id) ?? 0) - dt;
        this.botWait.set(id, w);
        if (w <= 0 && bot.controller.frozen <= 0 && !this.#botFire(bot, kind)) this.botWait.set(id, 0.5);
      }
    }
    // shots in flight
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt;
      const tgt = this.shipOf(s.target);
      const src = this.shipOf(s.from);
      if (s.kind === 'punch') {
        const done = this.#punchFrame(s, src, tgt);
        if (done) { this.shots.splice(i, 1); this.#disposeArm(s.arm); }
        continue;
      }
      const end = tgt ? tgt.position.clone().setY(tgt.position.y + 1.2) : s.last;
      if (s.t < 0) { if (src) s.start.copy(src.position).setY(src.position.y + 1.4); continue; }
      s.body.visible = true;
      const k = Math.min(1, s.t / s.T);
      const p = s.start.clone().lerp(end, k);
      p.y += Math.sin(Math.PI * k) * Math.min(10, s.T * 5);
      s.body.position.copy(p);
      if (s.kind === 'flame') {
        s.body.material.rotation += dt * 8;
        for (let j = 0; j < 3; j++) this.fx.spawn(p, V((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2), { life: 0.45, s0: 1.1, s1: 0.3, color: j ? 0xff6a10 : 0xffcf50, add: true });
      } else if (s.kind === 'smoke') {
        this.fx.spawn(p, V(0, 0.5, 0), { life: 1.4, s0: 0.6, s1: 2.6, color: 0x9a9ca0, map: 'smoke', a: 0.8 });
      } else if (s.kind === 'slash') {
        p.y = s.start.y - 0.4 + (end.y - s.start.y) * k; // skims low, no arc
        s.body.position.copy(p);
        s.body.lookAt(end.x, p.y, end.z);
        s.body.rotateY(Math.PI / 2);
        if (Math.random() < 0.7) this.fx.spawn(p.clone().setY(p.y - 0.5), V((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3), { life: 0.6, s0: 0.4, s1: 1.2, color: 0xeef8ff, a: 0.8, rise: -8 });
      } else {
        s.body.rotation.y += dt * 10;
        for (let j = 0; j < 2; j++) this.fx.spawn(p, V((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)), { life: 0.6, s0: 0.5, s1: 0.1, color: 0xbfe8ff, add: true });
      }
      s.last.copy(end);
      if (k >= 1) {
        this.#hit(s.kind, s.from, s.target, p);
        this.group.remove(s.body);
        s.body.geometry?.dispose();
        s.body.material.dispose();
        this.shots.splice(i, 1);
      }
    }
    // frozen sea
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const pt = this.patches[i];
      pt.t += dt;
      const grow = Math.min(1, pt.t / 0.35), fade = THREE.MathUtils.clamp((PU.freezeTime + 1 - pt.t) / 1, 0, 1);
      pt.g.scale.setScalar(Math.max(0.01, grow));
      pt.g.position.y = waves.getHeight(pt.x, pt.z, time) + 0.15;
      pt.disc.material.opacity = 0.9 * fade;
      pt.spikeMat.opacity = 0.85 * fade;
      if (pt.t > PU.freezeTime + 1) {
        this.group.remove(pt.g);
        pt.g.traverse((o) => o.geometry?.dispose());
        pt.disc.material.dispose();
        pt.spikeMat.dispose();
        this.patches.splice(i, 1);
      }
    }
    for (const [id, t] of this.smoked) { if (t - dt <= 0) this.smoked.delete(id); else this.smoked.set(id, t - dt); }
    this.fx.update(dt);
    this.#smokeOverlay(dt, time);
    this.#hud(time);
  }

  #punchFrame(s, src, tgt) {
    const { arm } = s;
    if (!src) return true;
    const h = src.rotation.y;
    const shoulder = src.position.clone().add(V(Math.sin(h) * 0.3 - Math.cos(h) * 0.25, 1.15, Math.cos(h) * 0.3 + Math.sin(h) * 0.25));
    const aim = tgt ? tgt.position.clone().setY(tgt.position.y + 1.0) : (s.lastAim ?? shoulder);
    s.lastAim = aim;
    const R = PU.punchReach;
    // out (ease in), a beat on the target, then it snaps back
    const out = s.t < R ? (s.t / R) ** 2 : s.t < R + 0.12 ? 1 : Math.max(0, 1 - (s.t - R - 0.12) / 0.3);
    const tip = shoulder.clone().lerp(aim, out);
    const len = Math.max(0.05, shoulder.distanceTo(tip));
    arm.g.position.copy(shoulder);
    arm.g.lookAt(tip);
    arm.limb.scale.set(1, 1, len);
    arm.fist.position.set(0, 0, len);
    arm.fist.scale.setScalar(1 + 0.4 * Math.sin(Math.PI * out));
    if (!s.hit && s.t >= R) { s.hit = true; this.#hit('punch', s.from, s.target, tip); }
    if (s.t < R && Math.random() < 0.6) this.fx.spawn(tip, V(0, 0, 0), { life: 0.25, s0: 0.5, s1: 0.1, color: 0xffffff, add: true, a: 0.6 });
    return s.t > R + 0.45;
  }

  #disposeArm(arm) {
    this.group.remove(arm.g);
    arm.g.traverse((o) => o.geometry?.dispose());
    arm.skin.dispose();
  }

  #smokeOverlay(dt, time) {
    this.smokeMe = Math.max(0, this.smokeMe - dt);
    const t = this.smokeMe;
    // thick at once, holds, then clears over the last 1.5 s
    const a = t <= 0 ? 0 : Math.min(1, (PU.smokeTime - t) * 6) * Math.min(1, t / 1.5);
    this.overlay.style.opacity = a.toFixed(3);
    if (a > 0) {
      for (const [i, b] of [...this.overlay.children].entries()) {
        b.style.transform = `translate(${Math.sin(time * 0.4 + i) * b.dataset.dx}vmax, ${Math.cos(time * 0.3 + i) * b.dataset.dy}vmax) scale(${1 + 0.08 * Math.sin(time + i)})`;
      }
    }
  }

  #hud(time) {
    const { mp } = this;
    const kind = this.held.get(mp.id);
    let text;
    if (kind) {
      const a = ATTACKS[kind];
      this.myTarget = this.race.started ? this.targetFor(mp.id, mp.ship) : null;
      text = `${a.icon} <b>${a.name}</b><br><span style="font-size:12px;opacity:.85">${this.myTarget ? `Space: throw at ${this.myTarget.id === mp.id ? '' : mp.nameOf(this.myTarget.id)}` : 'no one in range'}</span>`;
    } else {
      this.myTarget = null;
      const mine = ATTACKS[attackOf(mp.ship.def?.id)];
      text = `<span style="opacity:.7">${mine.icon} ${mine.name}<br><span style="font-size:12px">sail through a golden orb</span></span>`;
    }
    if (text !== this.slotText) { this.slot.innerHTML = text; this.slotText = text; }
    const m = this.marker;
    const tgt = this.myTarget ? this.shipOf(this.myTarget.id) : null;
    m.visible = !!tgt;
    if (tgt) {
      m.position.set(tgt.position.x, tgt.position.y + 3.2 + Math.sin(time * 5) * 0.2, tgt.position.z);
      m.rotation.set(Math.PI / 2, 0, time * 2);
    }
  }

  dispose() {
    window.removeEventListener('keydown', this.keyHandler);
    this.mp.scene.remove(this.group);
    this.fx.dispose();
    const seen = new Set();
    this.group.traverse((o) => {
      o.geometry?.dispose();
      if (o.material && !seen.has(o.material)) { seen.add(o.material); o.material.dispose(); }
    });
    this.tex.smoke.dispose();
    this.tex.ice.dispose();
    this.overlay.remove();
    this.slot.remove();
  }
}
