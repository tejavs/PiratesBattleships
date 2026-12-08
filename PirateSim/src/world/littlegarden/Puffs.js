import * as THREE from 'three';

/**
 * A pool of simple instanced particles (smoke, wax mist, lava, sparks). World-space positions;
 * the mesh lives at the world origin, so add it to the scene (or a group at the origin).
 *   emit(x, y, z, vx, vy, vz, size, life)
 * Each particle grows by `grow` per second, falls with `gravity` and drags with `drag`, and
 * shrinks to nothing over the last third of its life.
 */
export class Puffs extends THREE.InstancedMesh {
  constructor(max, material, { geometry, grow = 0, gravity = 0, drag = 0 } = {}) {
    super(geometry ?? new THREE.IcosahedronGeometry(1, 1), material, max);
    this.frustumCulled = false;
    Object.assign(this, { grow, gravity, drag });
    this.p = Array.from({ length: max }, () => ({ life: 0, age: 0 }));
    this.next = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._v = new THREE.Vector3();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) this.setMatrixAt(i, zero);
  }

  emit(x, y, z, vx, vy, vz, size, life) {
    const p = this.p[this.next];
    this.next = (this.next + 1) % this.p.length;
    Object.assign(p, { x, y, z, vx, vy, vz, size, life, age: 0 });
  }

  update(dt) {
    const { _m, _q, _s, _v } = this;
    const damp = Math.exp(-this.drag * dt);
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i];
      if (p.age >= p.life) { if (p.life > 0) { p.life = 0; this.setMatrixAt(i, _m.makeScale(0, 0, 0)); } continue; }
      p.age += dt;
      p.vy -= this.gravity * dt;
      p.vx *= damp; p.vy *= damp; p.vz *= damp;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size += this.grow * dt;
      const fade = THREE.MathUtils.clamp((p.life - p.age) / (p.life * 0.35), 0, 1);
      const s = Math.max(0, p.size * fade);
      _m.compose(_v.set(p.x, p.y, p.z), _q, _s.set(s, s, s));
      this.setMatrixAt(i, _m);
    }
    this.instanceMatrix.needsUpdate = true;
  }
}
