import * as THREE from 'three';

let dropTex = null;
function dropTexture() {
  if (dropTex) return dropTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.5, 'rgba(235,245,250,0.6)');
  r.addColorStop(1, 'rgba(220,235,245,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  dropTex = new THREE.CanvasTexture(c);
  return dropTex;
}

/**
 * The Smoke Trike's effects, in world space (they stay where they were made):
 *  - billowing smoke out of both exhaust stacks: soft puffs (the sheet's smoke swatch) that rise,
 *    drift, swell and thin out; thicker with the throttle, a whole wall of it for the Smoke Screen;
 *  - spray: rooster tails thrown up behind the rear wheels and a bow wave off the front tyre.
 */
export class TrikeFx {
  constructor(mats) {
    this.group = new THREE.Group();
    this.group.name = 'trike_fx';
    // smoke puffs: sprites with their own material (opacity, rotation)
    this.puffs = [];
    for (let i = 0; i < 220; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mats.smokeMap, color: 0xd0d2d4, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      s.renderOrder = 5;
      this.group.add(s);
      this.puffs.push({ s, life: 0, max: 1, v: new THREE.Vector3(), size0: 1, size1: 3, spin: 0 });
    }
    this.k = 0;
    this.acc = 0;
    // spray drops
    const N = 160;
    this.drops = Array.from({ length: N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.spray = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.3, map: dropTexture(), vertexColors: true, transparent: true, depthWrite: false }));
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
    this.dk = 0;
    this.dacc = 0;
  }

  /** A puff of smoke at p (world), moving with v. */
  puff(p, v, { size0 = 0.7, size1 = 3.6, life = 3.2, shade = 0.86, alpha = 1 } = {}) {
    const q = this.puffs[this.k = (this.k + 1) % this.puffs.length];
    q.s.position.copy(p);
    q.v.copy(v);
    Object.assign(q, { life, max: life, size0, size1, alpha, spin: (Math.random() - 0.5) * 0.6 });
    q.s.material.rotation = Math.random() * Math.PI * 2;
    q.s.material.color.setScalar(shade + Math.random() * 0.1);
    q.s.visible = true;
  }

  #drop(p, v) {
    const d = this.drops[this.dk = (this.dk + 1) % this.drops.length];
    d.p.copy(p);
    d.v.copy(v);
    d.max = d.life = 0.6 + Math.random() * 0.6;
  }

  /** Smoke Screen: a thick wall of smoke behind the trike. */
  screen(trike, stacks) {
    const back = new THREE.Vector3(-Math.sin(trike.rotation.y), 0, -Math.cos(trike.rotation.y));
    for (let i = 0; i < 36; i++) {
      const at = trike.position.clone().addScaledVector(back, 2 + Math.random() * 8);
      at.x += (Math.random() - 0.5) * 6; at.z += (Math.random() - 0.5) * 6;
      at.y = (trike.body?.position.y ?? 0) + 0.8 + Math.random() * 2.5;
      this.puff(at, new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 1.5),
        { size0: 2.5, size1: 8 + Math.random() * 4, life: 5 + Math.random() * 2, shade: 0.8 });
    }
    for (const s of stacks) for (let i = 0; i < 4; i++) this.puff(s, new THREE.Vector3(0, 2.5, 0), { size0: 1.4, size1: 5, life: 3 });
  }

  /**
   * stacks: world positions of the exhaust tips; wheels: { rear: [V3, V3], front: V3 } world contact
   * points; vel: the trike's velocity; throttle 0..~2.5.
   */
  update(dt, { stacks, wheels, vel, throttle, speed, waterY }) {
    // smoke: a steady billow out of both stacks
    this.acc += dt * (7 + throttle * 11); // toned down: it hid the track from the rider and the camera
    while (this.acc >= 1) {
      this.acc -= 1;
      for (const s of stacks) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6).addScaledVector(vel, 0.15);
        this.puff(s, v, { size0: 0.7 + throttle * 0.15, size1: 2.8 + throttle * 1.1 + Math.random() * 1.2, life: 2.4 + Math.random() * 1.2, shade: 0.72, alpha: 0.7 });
      }
    }
    for (const q of this.puffs) {
      if (!q.s.visible) continue;
      q.life -= dt;
      if (q.life <= 0) { q.s.visible = false; continue; }
      const t = 1 - q.life / q.max; // 0 -> 1
      q.v.multiplyScalar(1 - dt * 0.6);
      q.v.y += dt * 0.15;          // warm smoke keeps rising a little
      q.s.position.addScaledVector(q.v, dt);
      const size = q.size0 + (q.size1 - q.size0) * Math.sqrt(t);
      q.s.scale.set(size, size, 1);
      q.s.material.rotation += q.spin * dt;
      q.s.material.opacity = Math.min(1, t * 8) * (1 - t) ** 0.8 * (q.alpha ?? 1);
    }
    // spray: rooster tails behind the rear tyres, a bow wave off the front one
    if (speed > 1.5) {
      this.dacc += dt * Math.min(speed, 25) * 3.5;
      const back = vel.clone().setY(0).normalize().negate();
      const side = new THREE.Vector3(-back.z, 0, back.x);
      while (this.dacc >= 1) {
        this.dacc -= 1;
        for (const [k, w] of wheels.rear.entries()) {
          const sd = k ? 1 : -1;
          this.#drop(w, back.clone().multiplyScalar(2 + Math.random() * speed * 0.25)
            .addScaledVector(side, sd * (0.5 + Math.random() * 1.2)).setY(2 + Math.random() * speed * 0.18));
        }
        const sd = Math.random() < 0.5 ? -1 : 1;
        this.#drop(wheels.front, side.clone().multiplyScalar(sd * (1.5 + Math.random() * 2)).addScaledVector(back, 0.5).setY(1 + Math.random() * 1.5));
      }
    }
    const P = this.spray.geometry.attributes.position.array, C = this.spray.geometry.attributes.color.array;
    this.drops.forEach((d, i) => {
      if (d.life > 0) {
        d.life -= dt;
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < waterY - 0.3) d.life = 0;
      }
      const k = Math.max(0, d.life / d.max);
      P[i * 3] = d.p.x; P[i * 3 + 1] = d.life > 0 ? d.p.y : -999; P[i * 3 + 2] = d.p.z;
      C[i * 3] = 0.85 + 0.15 * k; C[i * 3 + 1] = 0.92 + 0.08 * k; C[i * 3 + 2] = 1;
    });
    this.spray.geometry.attributes.position.needsUpdate = this.spray.geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const q of this.puffs) q.s.material.dispose();
    this.spray.geometry.dispose();
    this.spray.material.dispose();
  }
}
