import * as THREE from 'three';
import { BowCannon } from './BowCannon.js';

/**
 * Iron Admiral's Bow Battery: press V and the three heavy chasers on the forecastle fire in quick
 * succession (left, centre, right), a slightly fanned volley of heavy shells. Aim assist picks a
 * target ahead and solves the arc for the centre gun; the outer guns fan out by `spread`.
 * Each shell explodes on impact (heavy: 2x a cannonball, cause 'battery'). Timed cooldown.
 */
export class BowBattery {
  constructor({ ship, controller, effects }) {
    Object.assign(this, { ship, controller, effects });
    this.params = {
      cooldown: 14,      // seconds, restarts after every use
      speed: 80,         // m/s muzzle velocity
      elevation: 0.1,    // radians up when there's nothing to aim at
      spread: 0.05,      // radians between guns
      interval: 0.16,    // seconds between the three shots
      recoil: 1.5,       // m/s pushed backwards (total)
    };
    this.label = 'Bow Battery';
    this.cooldownLeft = 0;
    this.queue = [];       // pending shots { t, i, dir }
    this.onFire = null;    // (i, pos, dir) => void   multiplayer, once per gun
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) this.fire();
    });
  }

  get available() {
    return !!this.ship.def?.bowBattery && !!this.ship.parts.bowBattery?.length;
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && this.controller.enabled && !this.ship.wrecked;
  }

  get statusText() {
    if (this.queue.length) return 'firing!';
    return this.cooldownLeft > 0 ? `reloading ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  fire() {
    if (!this.ready) return false;
    const p = this.params, guns = this.ship.parts.bowBattery;
    this.cooldownLeft = p.cooldown;
    const mid = guns[1].muzzle;
    mid.updateWorldMatrix(true, false);
    const pos = mid.getWorldPosition(new THREE.Vector3());
    const h = this.ship.rotation.y;
    const fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    const target = this.controller.aimAt?.(pos, fwd);
    let dir = target && BowCannon.solve(pos, target, p.speed);
    if (!dir || dir.clone().setY(0).normalize().dot(fwd) < 0.85) {
      dir = fwd.clone().multiplyScalar(Math.cos(p.elevation)).setY(Math.sin(p.elevation));
    }
    // port gun (+X side) fans left of the ship's heading, starboard right
    guns.forEach((g, i) => {
      const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sign(g.base.x) * p.spread);
      this.queue.push({ t: i * p.interval, i, dir: d });
    });
    return true;
  }

  #shoot(i, dir) {
    const g = this.ship.parts.bowBattery[i];
    g.muzzle.updateWorldMatrix(true, false);
    const pos = g.muzzle.getWorldPosition(new THREE.Vector3());
    BowBattery.shoot(this.effects, this.ship, i, pos, dir, this.controller.velocity, this.controller.owner ?? 'local', this.params.speed);
    this.controller.speed -= this.params.recoil / 3;
    this.onFire?.(i, pos, dir);
  }

  /** One heavy shell from gun `i` of `ship` (ours or a remote one): shell, blast, smoke, kick. */
  static shoot(effects, ship, i, pos, dir, carrier, owner, speed = 80) {
    effects.fireBall(pos, dir, carrier, speed, owner, { heavy: true });
    effects.muzzleBlast(pos, dir, carrier);
    effects.muzzleBlast(pos.clone().addScaledVector(dir, 1.2), dir, carrier);
    const g = ship.parts.bowBattery?.[i];
    if (g) g.kick = 1;
  }

  update(dt) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    for (const q of this.queue) q.t -= dt;
    while (this.queue.length && this.queue[0].t <= 0) {
      const q = this.queue.shift();
      if (!this.ship.wrecked) this.#shoot(q.i, q.dir);
    }
  }

  reset() {
    this.cooldownLeft = 0;
    this.queue.length = 0;
  }
}
