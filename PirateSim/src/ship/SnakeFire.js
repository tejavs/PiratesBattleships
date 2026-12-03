import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';

const FIRE_COLORS = [0xffe08a, 0xffa030, 0xff5a1a, 0xff3010];
const DEG = Math.PI / 180;

/**
 * Snake Fire (Perfume Viper): press G and both serpents breathe fire forward for a few seconds.
 * Anything in the fire cone burns: the sea monster, and (in battles) enemy ships. Timed attack:
 * the cooldown restarts after every use. Also plays other players' breaths (startRemote).
 */
export class SnakeFire {
  constructor({ scene, ship, controller, effects, fish }) {
    Object.assign(this, { scene, ship, controller, effects, fish });
    this.params = {
      duration: 3,       // seconds of fire
      cooldown: 14,      // seconds, restarts after every use
      range: 65,         // metres
      halfAngle: 24,     // degrees
      shipDps: 6,        // % hull per second to a ship in the flames
      monsterDps: 16,    // monster health per second
    };
    this.cooldownLeft = 0;
    this.breaths = [];   // { ship, t, duration, owner, light }
    this.onBreathe = null;   // (duration) => void          multiplayer
    this.onBurned = null;    // (owner, amount) => void     our ship burned by someone's fire
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyG' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('whoosh'); this.breathe(); }
    });
  }

  get available() {
    return !!this.ship.def?.snakeFire;
  }

  get breathing() {
    return this.breaths.find((b) => b.ship === this.ship && b.owner === 'local');
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && !this.breathing && this.controller.enabled && !this.ship.wrecked;
  }

  breathe() {
    if (!this.ready) return false;
    this.cooldownLeft = this.params.cooldown;
    this.#start(this.ship, this.params.duration, 'local');
    this.onBreathe?.(this.params.duration);
    return true;
  }

  /** Someone else's Viper breathing fire (visuals + it can burn our ship). */
  startRemote(ship, duration, owner) {
    sfx.play('whoosh', ship?.position);
    this.#start(ship, duration, owner);
  }

  #start(ship, duration, owner) {
    const light = new THREE.PointLight(0xff7a20, 0, 60, 1.5);
    this.scene.add(light);
    this.breaths.push({ ship, t: 0, duration, owner, light, burnAcc: 0, monsterAcc: 0, warned: false });
  }

  /** Mouth position + direction for each serpent of `ship`. */
  #mouths(ship) {
    return (ship.parts.mouths ?? []).map((m) => {
      m.updateWorldMatrix(true, false);
      const pos = m.getWorldPosition(new THREE.Vector3());
      const dir = new THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
      dir.y = Math.max(-0.32, Math.min(dir.y, 0.08)); // the heads tower over the bow: the stream angles down
      return { pos, dir: dir.normalize() };
    });
  }

  #inCone(p, mouths) {
    const r = this.params.range, tan = Math.tan(this.params.halfAngle * DEG);
    const v = new THREE.Vector3();
    return mouths.some(({ pos, dir }) => {
      v.subVectors(p, pos);
      const d = v.dot(dir);
      if (d < 0 || d > r) return false;
      return v.addScaledVector(dir, -d).length() < d * tan + 2.5;
    });
  }

  update(dt) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    const fx = this.effects, p = this.params;
    for (let i = this.breaths.length - 1; i >= 0; i--) {
      const b = this.breaths[i];
      b.t += dt;
      const mouths = this.#mouths(b.ship);
      const fade = Math.min(1, b.t * 4) * Math.min(1, (b.duration - b.t) * 3);
      for (const sn of b.ship.serpents?.snakes ?? []) sn.roar = Math.max(sn.roar, fade); // jaws wide open
      // flames
      for (const { pos, dir } of mouths) {
        for (let k = 0; k < 3; k++) {
          const v = dir.clone().multiplyScalar(42 + Math.random() * 14)
            .add(new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.3) * 4, (Math.random() - 0.5) * 6));
          fx.spawn({
            pos: pos.clone().addScaledVector(dir, Math.random() * 1.5), vel: v, life: 0.9 + Math.random() * 0.4,
            size0: 1.2, size1: 8 + Math.random() * 5, texture: fx.tex.flash, additive: true,
            color: FIRE_COLORS[Math.floor(Math.random() * FIRE_COLORS.length)], opacity: 0.9 * fade, drag: 0.5, gravity: -3,
          });
        }
        if (Math.random() < dt * 10) {
          fx.spawn({
            pos: pos.clone().addScaledVector(dir, 20 + Math.random() * 25), vel: dir.clone().multiplyScalar(8).add(new THREE.Vector3(0, 3, 0)),
            life: 2.2, size0: 3, size1: 10, color: 0x3a3230, opacity: 0.5 * fade, drag: 0.8, gravity: -1, windFactor: 1,
          });
        }
      }
      if (mouths.length) {
        b.light.position.copy(mouths[0].pos).lerp(mouths[mouths.length - 1].pos, 0.5).addScaledVector(mouths[0].dir, 12);
        b.light.intensity = (14 + Math.random() * 8) * fade;
      }

      // damage
      if (b.owner === 'local') {
        const m = this.fish?.monster;
        if (m?.active && m.state !== 'warn' && !m.dead) {
          const pts = [...m.centers.filter((_, j) => j % 3 === 0), m.head.position];
          if (pts.some((q) => this.#inCone(q, mouths))) {
            b.monsterAcc += p.monsterDps * dt;
            if (b.monsterAcc >= 4) { this.fish.applyMonsterDamage(b.monsterAcc, 'fire'); b.monsterAcc = 0; }
          }
        }
      } else if (this.ship.health > 0) {
        const s = this.ship, L = s.hull.halfLength;
        const f = new THREE.Vector3(Math.sin(s.rotation.y), 0, Math.cos(s.rotation.y));
        const hull = [-0.8, 0, 0.8].map((k) => s.position.clone().addScaledVector(f, k * L).setY(2));
        if ((s.depth ?? 0) < 3 && hull.some((q) => this.#inCone(q, mouths))) {
          const amount = p.shipDps * dt;
          s.damage(amount, 'fire', null, { silent: b.warned });
          b.warned = true;
          this.onBurned?.(b.owner, amount);
        }
      }

      // bots (multiplayer host): anyone's fire burns them
      for (const t of this.extraTargets?.() ?? []) {
        const owner = b.owner === 'local' ? this.localId : b.owner;
        if (t.id === owner || t.sinking || t.ship === b.ship) continue;
        const s = t.ship, L = s.hull.halfLength;
        const f = new THREE.Vector3(Math.sin(s.rotation.y), 0, Math.cos(s.rotation.y));
        if ([-0.8, 0, 0.8].some((k) => this.#inCone(s.position.clone().addScaledVector(f, k * L).setY(2), mouths))) {
          t.damage(p.shipDps * dt, 'fire', null, owner);
        }
      }

      if (b.t >= b.duration) {
        if (b.monsterAcc > 0) this.fish.applyMonsterDamage(b.monsterAcc, 'fire');
        this.scene.remove(b.light);
        b.light.dispose?.();
        this.breaths.splice(i, 1);
      }
    }
  }

  reset() {
    for (const b of this.breaths) this.scene.remove(b.light);
    this.breaths.length = 0;
    this.cooldownLeft = 0;
  }
}
