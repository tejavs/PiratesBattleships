import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Sunfire Cannon (Dawn): press V and a cannon slides out of the lion's mouth, charges up and fires
 * a huge beam straight ahead. The recoil shoves the ship backwards. Everything on the beam is
 * blasted: the sea monster, and (in battles) enemy ships. Timed: the cooldown restarts after
 * every use. Also plays other players' blasts (startRemote) - their beam can hit our ship.
 */
export class SunfireCannon {
  constructor({ scene, ship, controller, effects, fish }) {
    Object.assign(this, { scene, ship, controller, effects, fish });
    this.params = {
      cooldown: 24,       // seconds, restarts after every use
      extend: 0.9,        // jaw opens, barrel slides out
      charge: 1.3,        // energy gathers at the muzzle
      fire: 1.5,          // beam time
      retract: 0.9,
      range: 220,         // metres
      radius: 2.4,        // beam radius (hit test)
      shipDamage: 50,     // % hull, once per blast
      monsterDamage: 100, // monster health, once per blast
      recoil: 7,          // m/s pushed backwards when it fires
    };
    this.label = 'Sunfire Cannon';
    this.cooldownLeft = 0;
    this.shots = [];       // { ship, owner, phase, t, beam, light, hit }
    this.onFire = null;    // (aim [x,y,z] ship-local) => void   multiplayer
    this.onHit = null;     // (owner, amount) => void   our ship hit by someone's beam
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('magic'); this.fire(); }
    });
  }

  get available() {
    return !!this.ship.def?.sunfireCannon;
  }

  get active() {
    return this.shots.find((s) => s.ship === this.ship && s.owner === 'local');
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && !this.active && this.controller.enabled && !this.ship.wrecked;
  }

  /** HUD text for the ability row. */
  get statusText() {
    const a = this.active;
    if (a) return a.phase === 'fire' ? 'FIRING!' : a.phase === 'retract' ? 'cooling' : 'charging...';
    return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  fire() {
    if (!this.ready) return false;
    this.cooldownLeft = this.params.cooldown;
    const aim = this.#aim(this.ship);
    this.#start(this.ship, 'local', aim);
    this.onFire?.(aim.toArray().map((v) => +v.toFixed(3)));
    return true;
  }

  /** Someone else's Dawn firing (visuals + their beam can hit our ship). */
  startRemote(ship, owner, aim) {
    sfx.play('magic', ship?.position);
    if (ship.parts.sunfire) this.#start(ship, owner, aim ? new THREE.Vector3(...aim) : null);
  }

  /** Aim assist: lock onto a target ahead (sea monster / enemy ship) as a ship-local direction. */
  #aim(ship) {
    const local = new THREE.Vector3(0, 0, 1);
    const { pos, dir } = this.#muzzle(ship);
    const target = this.controller.aimAt?.(pos, dir);
    if (target) {
      local.copy(target).sub(pos).normalize().applyAxisAngle(UP, -ship.rotation.y);
      const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.35, 0.35);
      const pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(local.y, -1, 1)), -0.3, 0.6);
      local.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    }
    return local;
  }

  #start(ship, owner, aim = null) {
    const light = new THREE.PointLight(0xbfeaff, 0, 70, 1.4);
    this.scene.add(light);
    this.shots.push({ ship, owner, aim: aim ?? new THREE.Vector3(0, 0, 1), phase: 'extend', t: 0, beam: null, light, hit: false, monsterHit: false });
  }

  #makeBeam() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const mat = (color, opacity) => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const beam = new THREE.Group();
    beam.add(new THREE.Mesh(g, mat(0xffffff, 0.95)), new THREE.Mesh(g, mat(0x8fd8ff, 0.4)), new THREE.Mesh(g, mat(0x4aa8ff, 0.18)));
    beam.children.forEach((c) => { c.frustumCulled = false; });
    this.scene.add(beam);
    return beam;
  }

  /** Muzzle position + flat forward direction of `ship`'s Sunfire Cannon. */
  #muzzle(ship) {
    const mz = ship.parts.sunfire.muzzle;
    mz.updateWorldMatrix(true, false);
    const pos = mz.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(Math.sin(ship.rotation.y), 0, Math.cos(ship.rotation.y));
    return { pos, dir };
  }

  /** Distance from p to the beam segment. */
  #dist(p, pos, dir, len) {
    const v = p.clone().sub(pos);
    const d = THREE.MathUtils.clamp(v.dot(dir), 0, len);
    return v.sub(dir.clone().multiplyScalar(d)).length();
  }

  update(dt) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    const p = this.params, fx = this.effects;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const g = s.ship.parts.sunfire;
      if (!g) { this.#end(s, i); continue; }
      s.t += dt;
      const { pos } = this.#muzzle(s.ship);
      const dir = s.aim.clone().applyAxisAngle(UP, s.ship.rotation.y); // follows the ship as it turns
      if (s.phase === 'extend') { // the jaw drops open, then the barrel slides out of the mouth
        const k = Math.min(1, s.t / p.extend);
        if (g.jaw) g.jaw.rotation.x = g.jawOpen * Math.min(1, k * 2.5);
        const kb = g.jaw ? Math.max(0, (k - 0.35) / 0.65) : k;
        g.barrel.position.z = THREE.MathUtils.lerp(g.retracted, g.extended, 1 - (1 - kb) ** 3);
        if (k >= 1) { s.phase = 'charge'; s.t = 0; }
      } else if (s.phase === 'charge') {
        const k = Math.min(1, s.t / p.charge);
        // energy streaks into the muzzle, a growing glow
        for (let n = 0; n < 3; n++) {
          const off = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(3 + Math.random() * 2);
          fx.spawn({
            pos: pos.clone().add(off), vel: off.clone().multiplyScalar(-2.2), life: 0.4, size0: 0.5, size1: 0.1,
            texture: fx.tex.flash, additive: true, color: 0xbfeaff, opacity: 0.9, drag: 0,
          });
        }
        fx.spawn({ pos, vel: new THREE.Vector3(), life: 0.08, size0: 1 + 3 * k, size1: 1 + 3 * k, texture: fx.tex.flash, additive: true, color: 0xe8f8ff, opacity: 0.9 });
        s.light.position.copy(pos);
        s.light.intensity = 30 * k;
        if (k >= 1) {
          s.phase = 'fire'; s.t = 0;
          s.beam = this.#makeBeam();
          fx.muzzleBlast?.(pos, dir, new THREE.Vector3());
          if (s.ship === this.ship && s.owner === 'local') this.controller.speed = -p.recoil; // recoil
        }
      } else if (s.phase === 'fire') {
        const k = s.t / p.fire;
        const fade = Math.min(1, s.t * 8) * Math.min(1, (p.fire - s.t) * 4);
        const len = p.range * Math.min(1, s.t * 6);
        const r = p.radius * (0.55 + 0.45 * fade) * (1 + 0.08 * Math.sin(s.t * 60));
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
        s.beam.position.copy(pos);
        s.beam.quaternion.copy(q);
        s.beam.children.forEach((c, j) => c.scale.set(r * [0.45, 0.8, 1.25][j], r * [0.45, 0.8, 1.25][j], len));
        s.light.position.copy(pos).addScaledVector(dir, 8);
        s.light.intensity = 60 * fade;
        // spray where the beam skims the sea, sparks at the end
        if (Math.random() < dt * 30) {
          const at = pos.clone().addScaledVector(dir, Math.random() * len).setY(0.3);
          fx.spawn({ pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 6, 6 + Math.random() * 6, (Math.random() - 0.5) * 6), life: 1, size0: 1.2, size1: 4, color: fx.splashColor, opacity: 0.6, gravity: 9.8, drag: 0.6 });
        }
        fx.spawn({ pos: pos.clone().addScaledVector(dir, len), vel: UP.clone().multiplyScalar(3), life: 0.3, size0: 3, size1: 7, texture: fx.tex.flash, additive: true, color: 0xcff0ff, opacity: 0.8 * fade });
        this.#damage(s, pos, dir, len);
        if (k >= 1) {
          this.scene.remove(s.beam);
          s.beam.children.forEach((c) => c.material.dispose());
          s.beam.children[0].geometry.dispose();
          s.beam = null;
          s.phase = 'retract'; s.t = 0;
          s.light.intensity = 0;
        }
      } else if (s.phase === 'retract') {
        const k = Math.min(1, s.t / p.retract); // barrel back in, then the jaw closes
        g.barrel.position.z = THREE.MathUtils.lerp(g.extended, g.retracted, Math.min(1, k * 1.5) ** 2);
        if (g.jaw) g.jaw.rotation.x = g.jawOpen * (1 - Math.max(0, (k - 0.6) / 0.4));
        if (Math.random() < dt * 12) fx.spawn({ pos, vel: new THREE.Vector3(0, 2, 0), life: 1.2, size0: 0.6, size1: 2.4, color: 0x8a8a90, opacity: 0.5, drag: 0.8, windFactor: 1 });
        if (k >= 1) this.#end(s, i);
      }
    }
  }

  #damage(s, pos, dir, len) {
    const p = this.params;
    // bots (multiplayer host): anyone's beam blasts them, once per beam
    const owner = s.owner === 'local' ? this.localId : s.owner;
    for (const t of this.extraTargets?.() ?? []) {
      if (t.id === owner || t.sinking || t.ship === s.ship || (s.botHits ??= new Set()).has(t.id)) continue;
      const sh = t.ship, L = sh.hull.halfLength;
      const f = new THREE.Vector3(Math.sin(sh.rotation.y), 0, Math.cos(sh.rotation.y));
      const hitAt = [-0.8, -0.4, 0, 0.4, 0.8].map((k) => sh.position.clone().addScaledVector(f, k * L).setY(3))
        .find((q) => this.#dist(q, pos, dir, len) < p.radius + (sh.hull.beam ?? 4));
      if (hitAt) { s.botHits.add(t.id); t.damage(p.shipDamage, 'sunfire', hitAt, owner); }
    }
    if (s.owner === 'local') {
      const m = this.fish?.monster;
      if (!s.monsterHit && m?.active && !m.dead && m.state !== 'warn') {
        const pts = [...m.centers.filter((_, j) => j % 3 === 0), m.head.position];
        if (pts.some((q) => this.#dist(q, pos, dir, len) < p.radius + 2.2)) {
          s.monsterHit = true;
          this.fish.applyMonsterDamage(p.monsterDamage, 'sunfire');
        }
      }
    } else if (!s.hit && this.ship.health > 0 && (this.ship.depth ?? 0) < 3) {
      const sh = this.ship, L = sh.hull.halfLength;
      const f = new THREE.Vector3(Math.sin(sh.rotation.y), 0, Math.cos(sh.rotation.y));
      const hull = [-0.8, -0.4, 0, 0.4, 0.8].map((k) => sh.position.clone().addScaledVector(f, k * L).setY(3));
      const hitAt = hull.find((q) => this.#dist(q, pos, dir, len) < p.radius + (sh.hull.beam ?? 4));
      if (hitAt) {
        s.hit = true;
        sh.damage(p.shipDamage, 'sunfire', hitAt);
        this.onHit?.(s.owner, p.shipDamage);
      }
    }
  }

  #end(s, i) {
    if (s.beam) this.scene.remove(s.beam);
    this.scene.remove(s.light);
    s.light.dispose?.();
    const g = s.ship.parts.sunfire;
    if (g) {
      g.barrel.position.z = g.retracted;
      if (g.jaw) g.jaw.rotation.x = 0;
    }
    this.shots.splice(i, 1);
  }

  reset() {
    for (let i = this.shots.length - 1; i >= 0; i--) this.#end(this.shots[i], i);
    this.cooldownLeft = 0;
  }
}
