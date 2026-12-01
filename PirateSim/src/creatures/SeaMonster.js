import * as THREE from 'three';

const RINGS = 64;    // body cross-sections
const RADIAL = 14;   // vertices around each ring
const BODY_FRACTION = 0.55; // how much of the arc the body covers
const UP = new THREE.Vector3(0, 1, 0);
const HIT_RED = new THREE.Color(0.9, 0.05, 0.05);
const STONE = new THREE.Color(0.55, 0.54, 0.52);

/**
 * Giant sea eel. One attack cycle:
 *   warn   – a red ring marks the impact spot on the water, bubbles
 *   rise   – the eel bursts out and arches up
 *   hover  – rears at the top, jaws open
 *   slam   – crashes down on the marked spot -> onImpact(point, radius)
 *   dive   – slides back under and despawns
 * It has a health pool that carries over between attacks. Cannonballs damage it
 * (hitTest + damage); at 0 health it dies: goes limp, sinks, and stays gone until revived.
 */
export class SeaMonster extends THREE.Group {
  constructor(mats) {
    super();
    this.name = 'sea_monster_eel';
    this.mats = mats;
    this.state = 'idle';
    this.visible = false;
    this.maxHealth = 100;
    this.health = 100;
    this.hitFlash = 0;       // red flash when struck, 0..1
    this.sink = 0;           // metres sunk while dying
    this.baseEmissive = mats.eel.emissive.clone();
    this.frozen = 0;         // seconds left turned to stone (Love Beam)
    this.stone = 0;          // 0..1 how grey it looks
    this.baseColors = ['eel', 'eelFin', 'eelEye'].filter((k) => mats[k]).map((k) => [mats[k], mats[k].color.clone()]);
    this.radius = 16;      // AOE radius of the slam (metres)
    this.warnTime = 3;
    this.onImpact = null;  // (point, radius) => void
    this.onSurface = null; // (point) => void   splash when it breaks the surface

    this.#buildBody();
    this.#buildHead();
    this.#buildWarning();
    this.A = new THREE.Vector3();
    this.B = new THREE.Vector3();
    this.side = new THREE.Vector3();
  }

  #buildBody() {
    const n = RINGS * (RADIAL + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const uv = new Float32Array(n * 2);
    const col = new Float32Array(n * 3);
    const belly = new THREE.Color(1.0, 0.86, 0.45), back = new THREE.Color(1, 1, 1), c = new THREE.Color();
    for (let i = 0; i < RINGS; i++) {
      for (let j = 0; j <= RADIAL; j++) {
        const k = i * (RADIAL + 1) + j;
        uv[k * 2] = j / RADIAL;
        uv[k * 2 + 1] = i / (RINGS - 1);
        const a = (j / RADIAL) * Math.PI * 2;
        c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(Math.sin(a), -0.6, 0.1));
        col.set([c.r, c.g, c.b], k * 3);
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx = [];
    for (let i = 0; i < RINGS - 1; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const a = i * (RADIAL + 1) + j, b = a + RADIAL + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    g.setIndex(idx);
    this.body = new THREE.Mesh(g, this.mats.eel);
    this.body.frustumCulled = false;
    this.add(this.body);

    // spines along the back
    this.spines = [];
    const spineGeo = new THREE.ConeGeometry(0.28, 1.4, 5);
    for (let i = 6; i < RINGS - 6; i += 4) {
      const s = new THREE.Mesh(spineGeo, this.mats.eelFin);
      s.userData.ring = i;
      this.spines.push(s);
      this.add(s);
    }
    this.centers = Array.from({ length: RINGS }, () => new THREE.Vector3());
    this.radii = Array.from({ length: RINGS }, (_, i) => {
      const s = i / (RINGS - 1); // 0 tail .. 1 head
      return 1.6 * (0.12 + 0.88 * Math.sin(Math.PI * Math.min(1, s * 1.08)) ** 0.55) * (s > 0.93 ? 0.85 : 1);
    });
  }

  #buildHead() {
    const m = this.mats;
    const head = new THREE.Group();
    head.name = 'eel_head';
    const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), m.eel);
    skull.scale.set(1.35, 1.0, 2.3);
    skull.position.z = 1.0;
    head.add(skull);
    // lower jaw on a hinge
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.35, 0.2);
    const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.eel);
    jawMesh.scale.set(1.15, 0.6, 2.2);
    jawMesh.position.z = 1.0;
    jaw.add(jawMesh);
    head.add(jaw);
    const toothGeo = new THREE.ConeGeometry(0.09, 0.42, 5);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const z = 0.6 + t * 2.4;
      const w = 1.1 * Math.sqrt(1 - t * 0.85);
      for (const s of [1, -1]) {
        const up = new THREE.Mesh(toothGeo, m.tooth);
        up.position.set(s * w * 0.85, -0.25, z);
        up.rotation.x = Math.PI;
        head.add(up);
        const lo = new THREE.Mesh(toothGeo, m.tooth);
        lo.position.set(s * w * 0.8, 0.1, z - 0.2);
        jaw.add(lo);
      }
    }
    for (const s of [1, -1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), m.eelEye);
      eye.position.set(s * 0.95, 0.45, 1.9);
      head.add(eye);
      for (let k = 0; k < 3; k++) { // frills
        const frill = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.6 - k * 0.3, 4), m.eelFin);
        frill.position.set(s * (1.0 + k * 0.1), 0.3 - k * 0.35, -0.2 - k * 0.2);
        frill.rotation.set(-Math.PI / 2 - 0.3, 0, s * (0.6 + k * 0.15));
        head.add(frill);
      }
    }
    head.scale.setScalar(1.35);
    this.head = head;
    this.jaw = jaw;
    this.add(head);
  }

  #buildWarning() {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), this.mats.warn);
    const fillMat = this.mats.warn.clone();
    fillMat.opacity = 0.12;
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.93, 64), fillMat);
    this.warning = new THREE.Group();
    this.warning.add(ring, fill);
    this.warning.rotation.x = -Math.PI / 2;
    this.warning.visible = false;
    this.warningFill = fill;
    this.add(this.warning);
  }

  get active() {
    return this.state !== 'idle';
  }

  /** Start an attack that will land on `target` (world point on the water). */
  attack(target, { radius = this.radius, warnTime = this.warnTime, maxHealth = this.maxHealth, A = null, side = null } = {}) {
    if (this.active) return false;
    this.radius = radius;
    this.warnTime = warnTime;
    if (maxHealth !== this.maxHealth) this.health = (this.health / this.maxHealth) * maxHealth; // keep its % health
    this.maxHealth = maxHealth;
    if (this.health <= 0) this.health = maxHealth; // a new (or revived) monster
    this.sink = 0;
    this.B.copy(target);
    const a = Math.random() * Math.PI * 2;
    const span = 40;
    this.A.set(target.x + Math.cos(a) * span, 0, target.z + Math.sin(a) * span);
    this.side.set(-Math.sin(a), 0, Math.cos(a));
    if (A) this.A.copy(A);       // multiplayer: everyone uses the host's arc
    if (side) this.side.copy(side);
    this.state = 'warn';
    this.t = 0;
    this.p = -0.15;
    this.fleeing = false;
    this.impacted = false;
    this.surfaced = false;
    this.visible = true;
    this.warning.visible = true;
    this.warning.scale.setScalar(radius);
    return true;
  }

  get dead() {
    return this.health <= 0;
  }

  /** Take `amount` damage. Returns true if this blow killed it. */
  damage(amount) {
    if (this.dead || !this.active || this.state === 'dying') return false;
    this.health = Math.max(0, this.health - amount);
    this.hitFlash = 1;
    if (this.health <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  /** Killed: stop the attack, thrash, go limp and sink. */
  die() {
    this.state = 'dying';
    this.t = 0;
    this.fleeing = true; // no more hits, no slam
    this.warning.visible = false;
  }

  /** Full health again (next attack brings it back). */
  revive() {
    this.health = this.maxHealth;
  }

  /** Wounded out: abandon the attack and dive. */
  flee() {
    if (!this.active || this.state === 'dive') return;
    this.fleeing = true;
    this.state = 'dive';
    this.t = 0;
    this.diveFrom = this.p;
    this.warning.visible = false;
  }

  /** Point on the attack arc. u in [0,1] is above water; outside that it trails down under the sea. */
  #arc(u, time, out) {
    const H = 24;
    const cu = THREE.MathUtils.clamp(u, 0, 1);
    out.lerpVectors(this.A, this.B, u);
    out.y = -9 + (H + 9) * Math.sin(Math.PI * cu) - 25 * Math.abs(u - cu);
    out.addScaledVector(this.side, Math.sin(u * 14 - time * 5) * 1.2);
    return out;
  }

  /** Torpedo test: hits where the body enters / leaves the water (low segments near p). */
  hitTestLow(p) {
    if (!this.active || this.state === 'warn' || this.fleeing) return false;
    for (let i = 0; i < RINGS; i += 2) {
      const c = this.centers[i];
      if (c.y > -6 && c.y < 6 && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < (this.radii[i] + 1.4) ** 2) return true;
    }
    return false;
  }

  /** Cannonball test. Returns true if `p` hits the visible body. */
  hitTest(p) {
    if (!this.active || this.state === 'warn' || this.fleeing) return false;
    for (let i = 0; i < RINGS; i += 2) {
      const c = this.centers[i];
      if (c.y > -1 && c.distanceToSquared(p) < (this.radii[i] + 0.8) ** 2) return true;
    }
    return this.head.position.distanceToSquared(p) < 9;
  }

  /** Love Beam: turned to stone - frozen mid-move for `sec` seconds (it can still be shot). */
  petrify(sec = 3) {
    if (!this.active || this.dead || this.state === 'dying') return;
    this.frozen = Math.max(this.frozen, sec);
    this.stoneMode = true;
  }

  /** Dread Aura: frozen in place for `sec` seconds (no stone look). */
  stun(sec = 4) {
    if (!this.active || this.dead || this.state === 'dying') return;
    if (!(this.frozen > 0)) this.stoneMode = false;
    this.frozen = Math.max(this.frozen, sec);
    this.hitFlash = 1;
  }

  #stoneLook(dt) {
    const target = this.frozen > 0 && this.stoneMode !== false ? 1 : 0;
    this.stone += THREE.MathUtils.clamp(target - this.stone, -dt * 3, dt * 6);
    for (const [m, c] of this.baseColors) m.color.copy(c).lerp(STONE, this.stone);
    this.mats.eel.emissive.multiplyScalar(1 - this.stone);
    if (this.mats.eelEye) this.mats.eelEye.emissiveIntensity *= 1 - 0.8 * this.stone;
  }

  update(dt, time, waves) {
    if (!this.active) return;
    if (this.frozen > 0) { // petrified: nothing moves, the attack clock stops
      this.frozen = Math.max(0, this.frozen - dt);
      this.hitFlash = Math.max(0, this.hitFlash - dt * 3.5);
      this.mats.eel.emissive.copy(this.baseEmissive).lerp(HIT_RED, this.hitFlash);
      this.mats.eelEye && (this.mats.eelEye.emissiveIntensity = 2.5);
      this.#stoneLook(dt);
      return;
    }
    this.t += dt;
    const ease = (x) => 1 - (1 - x) ** 3;
    let jawOpen = 0;

    switch (this.state) {
      case 'warn':
        this.p = -0.15;
        if (this.t > this.warnTime) { this.state = 'rise'; this.t = 0; }
        break;
      case 'rise': {
        const k = Math.min(1, this.t / 1.9);
        this.p = -0.15 + 0.7 * ease(k);
        if (!this.surfaced && this.p > 0.02) {
          this.surfaced = true;
          this.onSurface?.(this.#arc(0.05, time, new THREE.Vector3()).setY(0));
        }
        if (k >= 1) { this.state = 'hover'; this.t = 0; }
        break;
      }
      case 'hover':
        this.p = 0.55 + 0.05 * Math.min(1, this.t / 0.8);
        jawOpen = Math.min(1, this.t / 0.5);
        if (this.t > 0.8) { this.state = 'slam'; this.t = 0; }
        break;
      case 'slam': {
        const k = Math.min(1, this.t / 0.45);
        this.p = 0.6 + 0.4 * k * k;
        jawOpen = 1;
        if (k >= 1 && !this.impacted) {
          this.impacted = true;
          this.warning.visible = false;
          this.onImpact?.(this.B.clone(), this.radius);
          this.state = 'dive';
          this.t = 0;
          this.diveFrom = this.p;
        }
        break;
      }
      case 'dying': {
        // death throes, then it goes limp and sinks out of sight
        jawOpen = 1;
        this.sink += dt * (this.t < 1 ? 1.5 : 7);
        if (this.t > 3.2) { this.state = 'idle'; this.visible = false; }
        break;
      }
      case 'dive': {
        const dur = this.fleeing ? 1.6 : 2.4;
        const k = Math.min(1, this.t / dur);
        this.p = this.diveFrom + (1 + BODY_FRACTION + 0.2 - this.diveFrom) * k;
        jawOpen = this.fleeing ? 0.3 : Math.max(0, 1 - this.t * 2);
        if (k >= 1) { this.state = 'idle'; this.visible = false; this.warning.visible = false; }
        break;
      }
    }

    // --- body rings along the arc behind the head
    const pos = this.body.geometry.attributes.position;
    const nor = this.body.geometry.attributes.normal;
    const tan = new THREE.Vector3(), side = new THREE.Vector3(), nrm = new THREE.Vector3(), v = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    for (let i = 0; i < RINGS; i++) {
      const s = i / (RINGS - 1);
      const u = this.p - BODY_FRACTION * (1 - s);
      this.#arc(u, time, this.centers[i]);
      this.centers[i].y -= this.sink;
    }
    for (let i = 0; i < RINGS; i++) {
      const c = this.centers[i];
      const prev = this.centers[Math.max(0, i - 1)], next = this.centers[Math.min(RINGS - 1, i + 1)];
      tan.subVectors(next, prev).normalize();
      side.crossVectors(tan, UP).normalize();
      nrm.crossVectors(side, tan).normalize();
      const r = this.radii[i];
      for (let j = 0; j <= RADIAL; j++) {
        const a = (j / RADIAL) * Math.PI * 2;
        v.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(nrm, Math.sin(a));
        const k = i * (RADIAL + 1) + j;
        nor.setXYZ(k, v.x, v.y, v.z);
        pos.setXYZ(k, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
      }
      if (i === RINGS - 1) ahead.copy(tan);
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;

    // spines stand up from the back
    for (const sp of this.spines) {
      const i = sp.userData.ring;
      const c = this.centers[i];
      tan.subVectors(this.centers[i + 1], this.centers[i - 1]).normalize();
      side.crossVectors(tan, UP).normalize();
      nrm.crossVectors(side, tan).normalize();
      sp.position.copy(c).addScaledVector(nrm, this.radii[i] + 0.5);
      sp.quaternion.setFromUnitVectors(UP, nrm.clone().addScaledVector(tan, -0.6).normalize());
    }

    // head at the front of the body, facing along it
    const headPos = this.#arc(this.p, time, new THREE.Vector3());
    headPos.y -= this.sink;
    this.head.position.copy(headPos);
    this.head.lookAt(headPos.clone().add(ahead));
    this.jaw.rotation.x = 0.65 * jawOpen + 0.05 * Math.sin(time * 9);

    // red flash when struck (and a sickly fade while dying)
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3.5);
    const em = this.mats.eel.emissive.copy(this.baseEmissive).lerp(HIT_RED, this.hitFlash);
    if (this.state === 'dying') em.lerp(HIT_RED, 0.35 * Math.max(0, 1 - this.t / 3));
    this.mats.eelEye.emissiveIntensity = this.state === 'dying' ? Math.max(0, 2.5 - this.t * 1.5) : 2.5;
    if (this.stone > 0) this.#stoneLook(dt);

    // warning ring rides on the waves and pulses
    if (this.warning.visible) {
      this.warning.position.set(this.B.x, waves.getHeight(this.B.x, this.B.z, time) + 0.35, this.B.z);
      const pulse = 0.5 + 0.5 * Math.sin(time * (this.state === 'warn' ? 6 : 14));
      this.warning.children[0].material.opacity = 0.35 + 0.5 * pulse;
      this.warningFill.material.opacity = 0.08 + 0.1 * pulse;
    }
  }
}
