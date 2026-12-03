import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';

const PINK = 0xff4fb8;

/** Heart outline (unit size, centred), extruded into a little glowing 3D heart. */
function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9);
  s.bezierCurveTo(-0.2, -0.65, -1.0, -0.25, -1.0, 0.25);
  s.bezierCurveTo(-1.0, 0.75, -0.45, 0.95, 0, 0.55);
  s.bezierCurveTo(0.45, 0.95, 1.0, 0.75, 1.0, 0.25);
  s.bezierCurveTo(1.0, -0.25, 0.2, -0.65, 0, -0.9);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3, curveSegments: 16 });
  g.center();
  return g;
}

/**
 * Love Beam (Perfume Viper): press V and both serpents shoot a pink heart forward. Whatever it
 * hits is petrified (turned to stone, frozen) for a few seconds: the sea monster, or an enemy
 * ship in battles. Cooldown restarts after every use.
 */
export class LoveBeam {
  constructor({ ship, controller, effects }) {
    Object.assign(this, { ship, controller, effects });
    this.params = { cooldown: 12, speed: 70, range: 140, petrifyTime: 3 };
    this.cooldownLeft = 0;
    this.onFire = null; // (pos, dir) => void   multiplayer
    effects.heartGeo ??= heartGeometry();
    effects.heartMat ??= new THREE.MeshStandardMaterial({ color: PINK, emissive: PINK, emissiveIntensity: 1.6, roughness: 0.3, toneMapped: false });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('magic'); this.fire(); }
    });
  }

  get available() {
    return !!this.ship.def?.heartBeam;
  }

  get label() {
    return 'Love Beam';
  }

  /** HUD text for the ability row. */
  get statusText() {
    return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && this.controller.enabled && !this.ship.wrecked;
  }

  fire() {
    if (!this.ready) return false;
    this.cooldownLeft = this.params.cooldown;
    const h = this.ship.rotation.y;
    const fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    for (const m of this.ship.parts.mouths ?? []) {
      m.updateWorldMatrix(true, false);
      const pos = m.getWorldPosition(new THREE.Vector3());
      pos.y = Math.max(pos.y + 1, 2); // clear of the wave crests
      // aim at whatever is worth hitting ahead (sea monster / enemy ship), else straight on
      const target = this.controller.aimAt?.(pos, fwd);
      // no target: arc down from the raised heads to deck height ~70 m ahead
      const aim = target ?? pos.clone().addScaledVector(fwd, 70).setY(2);
      const dir = aim.clone().sub(pos).normalize();
      this.effects.fireHeart(pos, dir, this.controller.owner ?? 'local', this.params.speed, this.params.range / this.params.speed);
      this.onFire?.(pos, dir);
    }
    return true;
  }

  update(dt) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
  }

  reset() {
    this.cooldownLeft = 0;
  }
}
