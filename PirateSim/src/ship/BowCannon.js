import * as THREE from 'three';

const G = 9.81;

/**
 * Crimson Sovereign's bow cannon: press V and the giant gun in the bow cage fires one huge cannonball.
 * It flies a ballistic arc (aim assist picks a target ahead and solves the elevation) and
 * explodes on impact: a direct hit does heavy damage, and the blast splashes ships close to
 * where it lands. Timed: the cooldown restarts after every use.
 */
export class BowCannon {
  constructor({ ship, controller, effects }) {
    Object.assign(this, { ship, controller, effects });
    this.params = {
      cooldown: 20,     // seconds, restarts after every use
      speed: 85,        // m/s muzzle velocity
      elevation: 0.12,  // radians up when there's nothing to aim at (~330 m)
      recoil: 2.5,      // m/s pushed backwards
    };
    this.label = 'Bow Cannon';
    this.cooldownLeft = 0;
    this.recoil = 0;      // barrel kick 1 -> 0
    this.onFire = null;   // (pos, dir) => void   multiplayer
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) this.fire();
    });
  }

  get available() {
    return !!this.ship.def?.bowCannon && !!this.ship.parts.bowCannon;
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && this.controller.enabled && !this.ship.wrecked;
  }

  /** HUD text for the ability row. */
  get statusText() {
    return this.cooldownLeft > 0 ? `reloading ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  /** Launch direction from `pos` to hit `target` at `speed` (low arc), or null if out of range. */
  static solve(pos, target, speed) {
    const d = target.clone().sub(pos);
    const h = Math.hypot(d.x, d.z), y = d.y;
    const v2 = speed * speed;
    const disc = v2 * v2 - G * (G * h * h + 2 * y * v2);
    if (disc < 0 || h < 1) return null;
    const ang = Math.atan2(v2 - Math.sqrt(disc), G * h);
    return new THREE.Vector3(d.x / h * Math.cos(ang), Math.sin(ang), d.z / h * Math.cos(ang));
  }

  fire() {
    if (!this.ready) return false;
    const p = this.params, bc = this.ship.parts.bowCannon;
    this.cooldownLeft = p.cooldown;
    bc.muzzle.updateWorldMatrix(true, false);
    const pos = bc.muzzle.getWorldPosition(new THREE.Vector3());
    const h = this.ship.rotation.y;
    const fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    const target = this.controller.aimAt?.(pos, fwd);
    let dir = target && BowCannon.solve(pos, target, p.speed);
    if (!dir || dir.clone().setY(0).normalize().dot(fwd) < 0.85) { // nothing ahead: fixed elevation
      dir = fwd.clone().multiplyScalar(Math.cos(p.elevation)).setY(Math.sin(p.elevation));
    }
    BowCannon.shoot(this.effects, this.ship, pos, dir, this.controller.velocity, this.controller.owner ?? 'local', p.speed);
    this.controller.speed -= p.recoil;
    this.onFire?.(pos, dir);
    return true;
  }

  /** Fire the big ball from `ship` (ours or a remote one): ball, blast, smoke, barrel kick. */
  static shoot(effects, ship, pos, dir, carrier, owner, speed = 85) {
    effects.fireBall(pos, dir, carrier, speed, owner, { big: true });
    for (let i = 0; i < 3; i++) effects.muzzleBlast(pos.clone().addScaledVector(dir, i * 1.5), dir, carrier);
    effects.bigBlast?.(pos, 0.5);
    if (ship.parts.bowCannon) ship.parts.bowCannon.kick = 1;
  }

  update(dt) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
  }

  reset() {
    this.cooldownLeft = 0;
  }
}
