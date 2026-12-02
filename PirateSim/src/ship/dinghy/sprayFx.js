import * as THREE from 'three';

/**
 * The dinghy's water effects, in world space: a white splash where each oar blade bites and leaves
 * the water, drips flung off the blades on the way forward, and a bow wave curling off the stem.
 * Splashes are sprites made from the sheet's sea-spray swatch; drops are one Points cloud.
 */
export class DinghyFx {
  constructor(mats) {
    this.group = new THREE.Group();
    this.group.name = 'dinghy_fx';
    this.splashes = [];
    for (let i = 0; i < 48; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mats.sprayMap, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      this.group.add(s);
      this.splashes.push({ s, life: 0, max: 1, v: new THREE.Vector3(), size0: 0.3, size1: 1.2 });
    }
    this.k = 0;
    const N = 200;
    this.drops = Array.from({ length: N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.spray = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, map: mats.sprayMap, color: 0xf2f8fb, transparent: true, depthWrite: false }));
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
    this.dk = 0;
    this.bacc = 0;
  }

  /** A splash at p: a sprite that swells and fades, plus a spurt of drops. */
  splash(p, { size = 1, drops = 8, up = 2.2 } = {}) {
    const q = this.splashes[this.k = (this.k + 1) % this.splashes.length];
    q.s.position.copy(p);
    q.v.set(0, 0.6 * size, 0);
    Object.assign(q, { life: 0.7, max: 0.7, size0: 0.35 * size, size1: 1.5 * size });
    q.s.material.rotation = Math.random() * 6.28;
    q.s.visible = true;
    for (let i = 0; i < drops; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.4 * size;
      this.drop(p, new THREE.Vector3(Math.cos(a) * r, up * (0.5 + Math.random()) * Math.sqrt(size), Math.sin(a) * r));
    }
  }

  drop(p, v, life = 0.5 + Math.random() * 0.5) {
    const d = this.drops[this.dk = (this.dk + 1) % this.drops.length];
    d.p.copy(p);
    d.v.copy(v);
    d.max = d.life = life;
  }

  /** bow: world position of the stem at the waterline; side: the boat's world +X; vel: velocity. */
  update(dt, { bow, side, vel, speed, waterY }) {
    if (speed > 1.2) { // bow wave: drops peeled off both sides of the stem
      this.bacc += dt * Math.min(speed, 22) * 2.2;
      while (this.bacc >= 1) {
        this.bacc -= 1;
        const sd = Math.random() < 0.5 ? -1 : 1;
        this.drop(bow, side.clone().multiplyScalar(sd * (0.8 + Math.random() * 1.4)).addScaledVector(vel, 0.25).setY(0.8 + Math.random() * speed * 0.08), 0.4 + Math.random() * 0.3);
      }
    }
    for (const q of this.splashes) {
      if (!q.s.visible) continue;
      q.life -= dt;
      if (q.life <= 0) { q.s.visible = false; continue; }
      const t = 1 - q.life / q.max;
      q.s.position.addScaledVector(q.v, dt);
      const size = q.size0 + (q.size1 - q.size0) * Math.sqrt(t);
      q.s.scale.set(size, size * 0.8, 1);
      q.s.material.opacity = Math.min(1, t * 10) * (1 - t) * 0.95;
    }
    const P = this.spray.geometry.attributes.position.array;
    this.drops.forEach((d, i) => {
      if (d.life > 0) {
        d.life -= dt;
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < waterY - 0.2) d.life = 0;
      }
      P[i * 3] = d.p.x; P[i * 3 + 1] = d.life > 0 ? d.p.y : -999; P[i * 3 + 2] = d.p.z;
    });
    this.spray.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const q of this.splashes) q.s.material.dispose();
    this.spray.geometry.dispose();
    this.spray.material.dispose();
  }
}
