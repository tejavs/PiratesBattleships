import * as THREE from 'three';

/** Repair speeds (lobby mod "Crew repairs"): delay = quiet seconds before they start, rate = % hull per second. */
export const REPAIR_RATES = {
  off: null,
  slow: { delay: 6, rate: 0.4 },
  normal: { delay: 4, rate: 0.8 },
  fast: { delay: 3, rate: 1.5 },
};

/**
 * Passive healing: the crew patches the ship up. Once the hull hasn't lost any health for a few
 * seconds (any hit - cannonball, lightning, poison tick, fire - starts the wait again), it
 * regenerates steadily up to full, with little hammer sparks and wood chips on deck. A wreck
 * (0%) isn't repaired: it sinks / waits for the free-roam Enter repair as before.
 */
export class CrewRepair {
  constructor({ ship, effects }) {
    Object.assign(this, { ship, effects });
    this.rate = () => 'normal';   // -> key of REPAIR_RATES (multiplayer: the host's mod)
    this.showFx = true;
    this.quiet = 0;               // seconds since the hull last lost health
    this.lastHealth = null;
    this.active = false;          // repairing right now (HUD)
    this.fxT = 0;
  }

  get speed() {
    return REPAIR_RATES[this.rate()] ?? null;
  }

  reset() {
    this.quiet = 0;
    this.lastHealth = null;
    this.active = false;
  }

  update(dt) {
    const s = this.ship;
    const max = s.maxHealth ?? 100;
    if (this.lastHealth !== null && s.health < this.lastHealth - 1e-6) this.quiet = 0; // took damage
    else this.quiet += dt;
    const sp = this.speed;
    this.active = !!sp && s.health > 0 && s.health < max && this.quiet >= sp.delay && s.visible && !(s.sink > 0.5);
    if (this.active) {
      s.health = Math.min(max, s.health + sp.rate * dt);
      if (this.showFx) this.#sparks(dt, sp.rate);
    }
    this.lastHealth = s.health;
  }

  /** The crew at work: hammer sparks and wood chips at random spots on deck. */
  #sparks(dt, rate) {
    this.fxT -= dt;
    if (this.fxT > 0) return;
    this.fxT = 0.35 / Math.max(rate, 0.25) * (0.6 + Math.random() * 0.8);
    const s = this.ship, hull = s.hull;
    const L = hull?.halfLength ?? 12;
    const k = (Math.random() * 2 - 1) * 0.85;
    const side = Math.random() < 0.5 ? 1 : -1;
    const local = new THREE.Vector3(side * (hull?.halfWidth?.(k) ?? 3) * 0.8, (hull?.floor?.(k) ?? 3) + 0.4, k * L);
    s.updateMatrixWorld();
    const p = s.body.localToWorld(local);
    for (let i = 0; i < 5; i++) {
      this.effects.spawn({
        pos: p.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4),
        life: 0.45, size0: 0.35, size1: 0.1, texture: this.effects.tex.flash, additive: true, color: i % 2 ? 0xffe08a : 0xfff6d0,
        opacity: 0.95, gravity: 9.8, drag: 0.5,
      });
    }
    this.effects.spawn({ // a wood chip / a puff of sawdust
      pos: p.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 2, 2.5, (Math.random() - 0.5) * 2),
      life: 0.9, size0: 0.5, size1: 1.2, color: 0xc89a60, opacity: 0.7, gravity: 4, drag: 1.2,
    });
  }
}
