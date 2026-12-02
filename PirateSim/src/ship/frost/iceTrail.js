import * as THREE from 'three';

/** Ice trail tuning. */
const ICE = {
  step: 0.7,        // m between trail points
  maxPoints: 90,
  life: 5.5,        // s an ice point lasts
  melt: 2.2,        // s of melting at the end of that
  width: 1.9,       // m wide (both wheels ride on it)
  lift: 0.1,        // m above the wave surface
  spikeEvery: 2.4,  // m between crystal ridges along the edges
};

const smooth = THREE.MathUtils.smoothstep;

let crackTex = null;
/** A white branching crack, drawn once. */
function crackTexture() {
  if (crackTex) return crackTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(235,250,255,0.95)';
  g.lineCap = 'round';
  const branch = (x, y, a, len, w, depth) => {
    if (depth <= 0 || len < 4) return;
    const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
    branch(nx, ny, a + (Math.random() - 0.5) * 0.9, len * 0.75, w * 0.7, depth - 1);
    if (Math.random() < 0.6) branch(nx, ny, a + (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.6), len * 0.55, w * 0.6, depth - 1);
  };
  for (let i = 0; i < 6; i++) branch(64, 64, (i / 6) * Math.PI * 2 + Math.random() * 0.5, 18 + Math.random() * 10, 2.6, 5);
  crackTex = new THREE.CanvasTexture(c);
  return crackTex;
}

let flakeTex = null;
function flakeTexture() {
  if (flakeTex) return flakeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.4, 'rgba(200,235,255,0.8)');
  r.addColorStop(1, 'rgba(150,210,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  flakeTex = new THREE.CanvasTexture(c);
  return flakeTex;
}

let glowTex = null;
/** Soft blue glow for under the bike. */
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(140,210,255,0.9)');
  r.addColorStop(0.5, 'rgba(80,160,255,0.35)');
  r.addColorStop(1, 'rgba(40,120,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/**
 * The Frost Cycle's ice road, in world space (it stays where it froze while the bike rides on):
 *  - a ribbon of ice laid under the wheels every ICE.step metres, draped on the waves each frame,
 *    that thins and fades as it melts away behind;
 *  - crystal ridges (the atlas's ice spikes) that shoot up along both edges and sink as they melt;
 *  - frost particles kicked up at the wheels, and white cracks flashing across fresh ice.
 *
 * update(dt, time, waves, bike) each frame; burst() for the Frost Sprint; dispose() when the
 * bike goes away.
 */
export class IceTrail {
  constructor(mats) {
    this.mats = mats;
    this.group = new THREE.Group();
    this.group.name = 'ice_trail';
    this.points = [];
    this.travel = 0;
    this.nextSpike = 0;
    this.spikeSide = 1;
    this.crackT = 0;
    this.last = null;
    // ribbon: 3 vertices across each point (+1 head point under the front wheel)
    const n = (ICE.maxPoints + 1) * 3;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const idx = [];
    for (let i = 0; i < ICE.maxPoints; i++) {
      for (let j = 0; j < 2; j++) {
        const a = i * 3 + j, b = a + 1, c = a + 3, d = a + 4;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setIndex(idx);
    this.ribbon = new THREE.Mesh(geo, mats.icePath);
    this.ribbon.name = 'ice_path';
    this.ribbon.frustumCulled = false;
    this.ribbon.renderOrder = 1;
    this.group.add(this.ribbon);
    // crystal ridges
    this.spikes = [];
    const card = new THREE.PlaneGeometry(1, 1);
    card.translate(0, 0.5, 0);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(card, mats.spikes[i % 2]);
      m.visible = false;
      m.renderOrder = 2;
      this.group.add(m);
      this.spikes.push({ mesh: m, age: 99, life: 0, x: 0, z: 0, w: 1, h: 1 });
    }
    // cracks flashing across fresh ice
    this.crackMat = new THREE.MeshBasicMaterial({ map: crackTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xcfefff });
    this.cracks = [];
    const flat = new THREE.PlaneGeometry(1, 1);
    flat.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(flat, this.crackMat.clone());
      m.visible = false;
      m.renderOrder = 3;
      this.group.add(m);
      this.cracks.push({ mesh: m, age: 99, x: 0, z: 0 });
    }
    // frost particles
    const P = 90;
    this.flakes = Array.from({ length: P }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P * 3), 3).setUsage(THREE.DynamicDrawUsage));
    fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.flakePoints = new THREE.Points(fg, new THREE.PointsMaterial({
      size: 0.22, map: flakeTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.flakePoints.frustumCulled = false;
    this.group.add(this.flakePoints);
    this.flakeK = 0;
    this.flakeAcc = 0;
  }

  /** Throw a frost particle from p. */
  #flake(p, spread = 1) {
    const f = this.flakes[this.flakeK = (this.flakeK + 1) % this.flakes.length];
    f.p.copy(p);
    f.v.set((Math.random() - 0.5) * 2.4 * spread, 0.6 + Math.random() * 1.6 * spread, (Math.random() - 0.5) * 2.4 * spread);
    f.max = f.life = 0.5 + Math.random() * 0.8;
  }

  #spike(x, z, angle, size = 1) {
    const s = this.spikes.reduce((a, b) => (b.age > a.age ? b : a)); // the oldest
    Object.assign(s, { x, z, age: 0, life: ICE.life * (0.7 + Math.random() * 0.3), w: (1.1 + Math.random() * 1.1) * size, h: (0.45 + Math.random() * 0.7) * size });
    s.mesh.rotation.set(0, angle, 0);
    s.mesh.visible = true;
  }

  /** Frost Sprint: a ring of crystals bursts up round the bike and frost sprays everywhere. */
  burst(bike) {
    const p = bike.position;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.#spike(p.x + Math.sin(a) * 1.8, p.z + Math.cos(a) * 1.8, a + Math.PI / 2, 1.5);
    }
    const at = new THREE.Vector3(p.x, (bike.body?.position.y ?? 0) + 0.3, p.z);
    for (let i = 0; i < 40; i++) this.#flake(at, 2);
  }

  update(dt, time, waves, bike, boost = 0) {
    if (!waves || dt <= 0) return;
    const pos = bike.position, h = bike.rotation.y;
    const fx = Math.sin(h), fz = Math.cos(h);
    const sx = Math.cos(h), sz = -Math.sin(h);
    const hgt = (x, z) => waves.getHeight(x, z, time) + ICE.lift;
    // lay new ice
    if (!this.last) this.last = pos.clone();
    const moved = Math.hypot(pos.x - this.last.x, pos.z - this.last.z);
    if (moved > 30) { this.points.length = 0; this.last.copy(pos); } // respawned / teleported: start afresh
    if (moved >= ICE.step) {
      this.travel += moved;
      this.last.copy(pos);
      this.points.push({ x: pos.x, z: pos.z, sx, sz, d: this.travel, age: 0, w: ICE.width * (0.9 + Math.random() * 0.25) });
      if (this.points.length > ICE.maxPoints) this.points.shift();
      // crystal ridges along the edges
      if (this.travel >= this.nextSpike) {
        this.nextSpike = this.travel + ICE.spikeEvery * (0.7 + Math.random() * 0.6);
        this.spikeSide = -this.spikeSide;
        const off = ICE.width * 0.5 + 0.15;
        this.#spike(pos.x - fx * 1.2 + sx * off * this.spikeSide, pos.z - fz * 1.2 + sz * off * this.spikeSide, h + (Math.random() - 0.5) * 0.4, 1 + boost * 0.6);
      }
    }
    for (const p of this.points) p.age += dt;
    while (this.points.length && this.points[0].age > ICE.life) this.points.shift();

    // ribbon vertices (the points, then a head point just ahead of the front wheel)
    const pts = this.points.slice();
    pts.push({ x: pos.x + fx * 1.1, z: pos.z + fz * 1.1, sx, sz, d: this.travel + 1.1, age: 0, w: ICE.width });
    const geo = this.ribbon.geometry;
    const P = geo.attributes.position.array, U = geo.attributes.uv.array, C = geo.attributes.color.array;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const melt = smooth(p.age, ICE.life - ICE.melt, ICE.life);
      const w = p.w * (1 - 0.55 * melt) * 0.5;
      const y = hgt(p.x, p.z);
      for (let j = 0; j < 3; j++) {
        const o = (j - 1) * w, v = i * 3 + j;
        P[v * 3] = p.x + p.sx * o;
        P[v * 3 + 1] = y + (j === 1 ? 0.02 : 0);
        P[v * 3 + 2] = p.z + p.sz * o;
        U[v * 2] = j * 0.5;
        U[v * 2 + 1] = p.d / 4;
        const edge = j === 1 ? 1 : 0.75;
        C[v * 4] = 1; C[v * 4 + 1] = 1; C[v * 4 + 2] = 1;
        C[v * 4 + 3] = (1 - melt) * edge * 0.92;
      }
    }
    geo.setDrawRange(0, Math.max(0, pts.length - 1) * 12);
    geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = geo.attributes.color.needsUpdate = true;

    // crystals: shoot up, then sink and shrink as they melt
    for (const s of this.spikes) {
      if (!s.mesh.visible) continue;
      s.age += dt;
      if (s.age > s.life) { s.mesh.visible = false; continue; }
      const grow = smooth(s.age, 0, 0.28);
      const melt = smooth(s.age, s.life - ICE.melt, s.life);
      s.mesh.scale.set(s.w * (1 - 0.3 * melt), s.h * grow * (1 - 0.8 * melt), 1);
      s.mesh.position.set(s.x, hgt(s.x, s.z) - 0.1 - melt * 0.4, s.z);
    }

    // cracks across the fresh ice under the bike
    this.crackT -= dt;
    const speed = moved / dt;
    if (this.crackT <= 0 && speed > 1) {
      this.crackT = 0.5 + Math.random() * 0.6;
      const c = this.cracks.reduce((a, b) => (b.age > a.age ? b : a));
      Object.assign(c, { age: 0, x: pos.x - fx * (0.5 + Math.random()), z: pos.z - fz * (0.5 + Math.random()) });
      c.mesh.visible = true;
      c.mesh.rotation.y = Math.random() * Math.PI * 2;
      c.mesh.scale.setScalar(1.1 + Math.random() * 0.8);
    }
    for (const c of this.cracks) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      if (c.age > 1.4) { c.mesh.visible = false; continue; }
      c.mesh.material.opacity = (1 - smooth(c.age, 0.2, 1.4)) * 0.9;
      c.mesh.position.set(c.x, hgt(c.x, c.z) + 0.04, c.z);
    }

    // frost particles at the wheels
    this.flakeAcc += dt * (8 + Math.min(speed, 20) * 2.2 + boost * 40);
    const wheelY = (bike.body?.position.y ?? 0) + 0.3;
    while (this.flakeAcc >= 1) {
      this.flakeAcc -= 1;
      const back = Math.random() < 0.5 ? -0.53 : 0.52;
      this.#flake(new THREE.Vector3(pos.x + fx * back + sx * (Math.random() - 0.5) * 0.3, wheelY, pos.z + fz * back + sz * (Math.random() - 0.5) * 0.3));
    }
    const fpos = this.flakePoints.geometry.attributes.position.array, fcol = this.flakePoints.geometry.attributes.color.array;
    this.flakes.forEach((f, i) => {
      if (f.life > 0) {
        f.life -= dt;
        f.v.y -= 1.6 * dt;
        f.v.multiplyScalar(1 - dt * 1.5);
        f.p.addScaledVector(f.v, dt);
      }
      const k = Math.max(0, f.life / f.max);
      fpos[i * 3] = f.p.x; fpos[i * 3 + 1] = f.life > 0 ? f.p.y : -999; fpos[i * 3 + 2] = f.p.z;
      fcol[i * 3] = 0.75 * k; fcol[i * 3 + 1] = 0.9 * k; fcol[i * 3 + 2] = k;
    });
    this.flakePoints.geometry.attributes.position.needsUpdate = this.flakePoints.geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.ribbon.geometry.dispose();
    this.spikes[0]?.mesh.geometry.dispose();
    this.cracks[0]?.mesh.geometry.dispose();
    for (const c of this.cracks) c.mesh.material.dispose();
    this.crackMat.dispose();
    this.flakePoints.geometry.dispose();
    this.flakePoints.material.dispose();
  }
}
