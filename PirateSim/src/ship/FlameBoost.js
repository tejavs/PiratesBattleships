import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';

/**
 * Ember Skiff's Flame Boost: press V and both engines roar - the exhaust fire triples, the skiff
 * surges to ~1.7x speed for `duration` seconds (ShipController reads `controller.boost`), then it
 * recharges. Other players see the bigger flames through the 'boost' fx.
 */
export class FlameBoost {
  constructor({ ship, controller, effects }) {
    Object.assign(this, { ship, controller, effects });
    this.params = {
      cooldown: 9,      // seconds, restarts after every use
      duration: 3,      // seconds of boost
    };
    this.cooldownLeft = 0;
    this.remotes = new Set();  // remote ships showing a boost
    this.onFire = null;        // () => void   multiplayer
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('whoosh'); this.fire(); }
    });
  }

  get available() { return !!(this.ship.def?.flameBoost || this.ship.def?.boostName); }

  /** Each racer names its own boost (Ember Skiff: Flame Boost, Frost Cycle: Frost Sprint). */
  get label() { return this.ship.def?.boostName ?? 'Flame Boost'; }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && this.controller.enabled && !this.ship.wrecked;
  }

  get statusText() {
    if ((this.controller.boost ?? 0) > 0) return 'boosting!';
    return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  fire() {
    if (!this.ready) return false;
    this.cooldownLeft = this.params.cooldown;
    this.controller.boost = 1;
    this.controller.boostTime = this.params.duration;
    FlameBoost.burst(this.effects, this.ship);
    this.onFire?.();
    return true;
  }

  /** Someone else's skiff boosts: show it (their own game moves the ship). */
  startRemote(ship) {
    sfx.play('whoosh', ship?.position);
    ship.boost = 1;
    this.remotes.add(ship);
    FlameBoost.burst(this.effects, ship);
  }

  /** A puff of fire and smoke out of both nozzles. */
  static burst(effects, ship) {
    if (ship.parts?.onBoost) return ship.parts.onBoost(); // the ship's own effect (Frost Cycle: an ice burst)
    const h = ship.rotation.y;
    const back = new THREE.Vector3(-Math.sin(h), 0, -Math.cos(h));
    const side = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h));
    for (const sd of [-1, 1]) {
      const p = ship.position.clone().addScaledVector(back, ship.hull.halfLength * 0.95).addScaledVector(side, sd * (ship.hull.engineX ?? 1.4));
      p.y = (ship.body?.position.y ?? 0) + 0.5;
      effects.muzzleBlast?.(p, back, new THREE.Vector3());
    }
  }

  update(dt) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    for (const s of this.remotes) {
      s.boost = Math.max(0, (s.boost ?? 0) - dt / this.params.duration);
      if (s.boost <= 0) this.remotes.delete(s);
    }
  }

  reset() {
    this.cooldownLeft = 0;
    this.controller.boost = 0;
    this.remotes.clear();
  }
}
