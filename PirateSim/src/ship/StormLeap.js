import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const ARC_POINTS = 48;
const GOLD = new THREE.Color('#ffd54a');

/**
 * Storm Leap (Dawn only): hold G to charge, release to blast the ship into the air from
 * its stern and land up to `maxRange` metres ahead. While charging, a dashed arc shows the
 * flight and a ring marks the landing spot. Cooldown restarts after every use.
 */
export class StormLeap {
  constructor({ scene, ship, controller, effects, waves, renderer }) {
    Object.assign(this, { scene, ship, controller, effects, waves });
    this.params = {
      chargeTime: 2.5,   // seconds to full charge
      minRange: 60,      // metres
      maxRange: 300,
      cooldown: 16,      // seconds, restarts after every use
      arcHeight: 0.18,   // peak height as a fraction of the distance
    };
    this.charging = false;
    this.charge = 0;
    this.cooldownLeft = 0;
    this.flight = null;
    this.onLaunch = null;  // (info) => void   multiplayer
    this.onShake = null;   // (amount) => void  camera shake

    // preview: dashed golden arc + landing ring
    const size = renderer.getSize(new THREE.Vector2());
    this.arcGeo = new LineGeometry();
    this.arcGeo.setPositions(new Array(ARC_POINTS * 3).fill(0));
    this.arcMat = new LineMaterial({
      color: GOLD, linewidth: 4, dashed: true, dashSize: 3, gapSize: 2, transparent: true, opacity: 0.95,
      depthTest: false, toneMapped: false,
    });
    this.arcMat.resolution.copy(size);
    this.arc = new Line2(this.arcGeo, this.arcMat);
    this.arc.frustumCulled = false;
    this.arc.renderOrder = 8;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 48),
      new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    // a light beam on the landing spot so it is visible from far away / low angles
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 1.4, 34, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }),
    );
    this.preview = new THREE.Group();
    this.preview.add(this.arc, this.ring, this.beam);
    this.preview.visible = false;
    scene.add(this.preview);

    window.addEventListener('keydown', (e) => this.#key(e, true));
    window.addEventListener('keyup', (e) => this.#key(e, false));
    window.addEventListener('blur', () => { this.charging = false; });
  }

  /** Only ships with the ability (the Dawn) can use it. */
  get available() {
    return !!this.ship.def?.stormLeap;
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && !this.flight && this.controller.enabled && !this.ship.wrecked;
  }

  get range() {
    const p = this.params;
    return p.minRange + (p.maxRange - p.minRange) * this.charge;
  }

  setResolution(w, h) {
    this.arcMat.resolution.set(w, h);
  }

  #key(e, down) {
    if (e.code !== 'KeyG' || e.target instanceof HTMLInputElement) return;
    if (down && !e.repeat && this.ready) {
      this.charging = true;
      this.charge = 0;
    } else if (!down && this.charging) {
      this.charging = false;
      sfx.play('whoosh');
      this.launch();
    }
  }

  /** Arc from the ship to `dist` metres ahead: position at fraction t (0..1). */
  #arcPoint(start, dir, dist, t, out) {
    const h = this.params.arcHeight * dist;
    return out.set(start.x + dir.x * dist * t, 4 * h * t * (1 - t), start.z + dir.z * dist * t);
  }

  #forward() {
    const h = this.ship.rotation.y;
    return new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
  }

  launch() {
    if (!this.ready) return false;
    const dist = this.range;
    const dir = this.#forward();
    const start = this.ship.position.clone();
    const duration = 1.6 + 1.4 * this.charge;
    this.flight = { start, dir, dist, duration, t: 0 };
    this.cooldownLeft = this.params.cooldown;
    this.preview.visible = false;
    this.controller.setEnabled(false);
    this.controller.speed = 0;
    this.blast(start, dir);
    this.onShake?.(0.7);
    this.onLaunch?.({ start, dir, dist, duration });
    this.charge = 0;
    return true;
  }

  /** The big air blast out of the stern (also used for other players' bursts). */
  blast(at, dir, halfLength = this.ship.hull.halfLength) {
    const fx = this.effects;
    const stern = at.clone().addScaledVector(dir, -halfLength).setY(2.5);
    const back = dir.clone().negate();
    fx.spawn({ pos: stern, vel: new THREE.Vector3(), life: 0.35, size0: 10, size1: 22, texture: fx.tex.flash, additive: true, color: 0xfff1b0, drag: 0 });
    for (let i = 0; i < 26; i++) {
      const v = back.clone().multiplyScalar(18 + Math.random() * 30)
        .add(new THREE.Vector3((Math.random() - 0.5) * 14, Math.random() * 8, (Math.random() - 0.5) * 14));
      fx.spawn({
        pos: stern, vel: v, life: 1.6 + Math.random() * 1.6, size0: 3, size1: 14 + Math.random() * 8,
        color: i % 3 ? 0xeef4ff : 0xfff6d8, opacity: 0.85, drag: 1.6, windFactor: 0.6,
      });
    }
    fx.splash(stern.clone().setY(0), 2.2);
  }

  landingSplash(at) {
    this.effects.splash(at, 3.4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.effects.splash(at.clone().add(new THREE.Vector3(Math.cos(a) * 9, 0, Math.sin(a) * 9)), 1.5);
    }
  }

  update(dt, time) {
    const p = this.params;
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    if (!this.available) {
      this.charging = false;
      this.preview.visible = false;
      return;
    }

    // --- charging: grow the range and draw the predicted arc
    if (this.charging) {
      if (!this.ready) { this.charging = false; this.preview.visible = false; return; }
      this.charge = Math.min(1, this.charge + dt / p.chargeTime);
      const start = this.ship.position, dir = this.#forward(), dist = this.range;
      const pts = [];
      const v = new THREE.Vector3();
      for (let i = 0; i < ARC_POINTS; i++) {
        this.#arcPoint(start, dir, dist, i / (ARC_POINTS - 1), v);
        pts.push(v.x, v.y + 5, v.z); // from deck height
      }
      this.arcGeo.setPositions(pts);
      this.arc.computeLineDistances();
      const land = this.#arcPoint(start, dir, dist, 1, v);
      this.ring.position.set(land.x, this.waves.getHeight(land.x, land.z, time) + 0.4, land.z);
      const pulse = 1 + 0.08 * Math.sin(time * 10);
      this.ring.scale.setScalar(10 * pulse);
      this.beam.position.set(land.x, this.ring.position.y + 17, land.z);
      this.beam.material.opacity = (0.15 + 0.2 * this.charge) * pulse;
      this.ring.material.opacity = 0.55 + 0.35 * this.charge;
      this.arcMat.opacity = 0.6 + 0.4 * this.charge;
      this.preview.visible = true;
    } else if (!this.flight) {
      this.preview.visible = false;
    }

    // --- in flight: carry the ship along the arc
    const f = this.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / f.duration);
      const pos = this.#arcPoint(f.start, f.dir, f.dist, f.t, new THREE.Vector3());
      this.ship.position.set(pos.x, 0, pos.z);
      this.ship.air = pos.y;
      // nose up on the way up, down on the way down
      const slope = (4 * p.arcHeight * f.dist * (1 - 2 * f.t)) / f.dist;
      this.ship.divePitch = Math.atan(slope) * 0.55;
      if (Math.random() < dt * 30) { // spray trail off the hull
        this.effects.spawn({
          pos: pos.clone().setY(pos.y + 1), vel: new THREE.Vector3((Math.random() - 0.5) * 3, -2, (Math.random() - 0.5) * 3),
          life: 0.9, size0: 1.2, size1: 3.5, color: 0xeef7ff, opacity: 0.6, drag: 1, gravity: 4,
        });
      }
      if (f.t >= 1) { // splashdown
        this.ship.air = 0;
        this.ship.divePitch = 0;
        this.ship.float.initialised = false;
        this.landingSplash(new THREE.Vector3(pos.x, 0, pos.z));
        this.onShake?.(0.8);
        this.flight = null;
        this.controller.speed = this.controller.params.maxSpeed * 0.7; // carry the momentum on
        this.controller.setEnabled(true);
      }
    }
  }

  /** Abort (menu / respawn / ship change). */
  reset() {
    this.charging = false;
    this.charge = 0;
    this.flight = null;
    this.preview.visible = false;
    this.ship.air = 0;
    this.ship.divePitch = 0;
  }
}
