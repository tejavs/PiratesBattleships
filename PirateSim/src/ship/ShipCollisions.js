import * as THREE from 'three';

/** Closest points between 2D segments p1-q1 and p2-q2 (x/z). Returns [s, t] parameters 0..1. */
function closestST(p1x, p1z, q1x, q1z, p2x, p2z, q2x, q2z) {
  const d1x = q1x - p1x, d1z = q1z - p1z, d2x = q2x - p2x, d2z = q2z - p2z;
  const rx = p1x - p2x, rz = p1z - p2z;
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, f = d2x * rx + d2z * rz;
  const c = d1x * rx + d1z * rz, b = d1x * d2x + d1z * d2z;
  const den = a * e - b * b;
  let s = den > 1e-9 ? THREE.MathUtils.clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = THREE.MathUtils.clamp(-c / a, 0, 1); }
  else if (t > 1) { t = 1; s = THREE.MathUtils.clamp((b - c) / a, 0, 1); }
  return [s, t];
}

/**
 * Ship-to-ship collisions. Every hull is a capsule at the waterline (a line along the keel,
 * rounded out to the beam). Overlapping ships are pushed apart, lose the part of their speed that
 * drives into the other and are swung off by the glancing blow; a hard enough knock is a ram -
 * both take hull damage from the closing speed, the ship whose bow did the hitting much less.
 *
 * Each game only moves and damages the ships it simulates (`owned`: our ship, and the host's
 * bots); other players' ships are pushed by their own game, so both sides agree.
 *
 * body: { id, ship, controller?, velocity, owned, damage?(amount, point, otherId) }
 */
export class ShipCollisions {
  constructor({ effects }) {
    this.effects = effects;
    this.params = {
      enabled: true,
      lengthFactor: 0.86, // of hull.halfLength (the bowsprit doesn't count)
      beamFactor: 1.08,   // of hull.beam (half beam)
      ramSpeed: 1.6,      // m/s closing speed before a knock does damage
      ramDamage: 2.6,     // % hull per m/s above ramSpeed
      maxRamDamage: 16,
      bowShare: 0.35,     // the ramming bow takes this share of the damage
      cooldown: 1.2,      // s between damaging knocks of the same pair
    };
    this.bodies = () => [];
    this.statics = () => []; // [{ x, z, r }] fixed obstacles (islands), set by the world
    this.onRam = null;    // (body, amount) => void (camera shake / toast for our ship)
    this.cool = new Map();
  }

  #capsule(b) {
    const s = b.ship, h = s.rotation.y;
    const fx = Math.sin(h), fz = Math.cos(h);
    const r = (s.hull?.beam ?? 4) * this.params.beamFactor;
    const half = Math.max(0.5, (s.hull?.halfLength ?? 14) * this.params.lengthFactor - r);
    const x = s.position.x, z = s.position.z;
    return { b, r, half, x, z, fx, fz, ax: x - fx * half, az: z - fz * half, bx: x + fx * half, bz: z + fz * half };
  }

  #solid(b) {
    const s = b.ship;
    return s.visible && !(s.sink > 0.8) && !((s.depth ?? 0) > 4) && !((s.air ?? 0) > 3) && s.health > 0; // not a wreck, a deep sub or flying (Storm Leap)
  }

  update(dt) {
    for (const [k, v] of this.cool) { if (v - dt <= 0) this.cool.delete(k); else this.cool.set(k, v - dt); }
    if (!this.params.enabled) return;
    const list = this.bodies().filter((b) => this.#solid(b)).map((b) => this.#capsule(b));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const A = list[i], B = list[j];
        if (!A.b.owned && !B.b.owned) continue;
        const reach = A.half + B.half + A.r + B.r;
        if (Math.abs(A.x - B.x) > reach || Math.abs(A.z - B.z) > reach) continue;
        const [s, t] = closestST(A.ax, A.az, A.bx, A.bz, B.ax, B.az, B.bx, B.bz);
        const pax = A.ax + (A.bx - A.ax) * s, paz = A.az + (A.bz - A.az) * s;
        const pbx = B.ax + (B.bx - B.ax) * t, pbz = B.az + (B.bz - B.az) * t;
        let nx = pax - pbx, nz = paz - pbz;           // from B toward A
        let d = Math.hypot(nx, nz);
        const overlap = A.r + B.r - d;
        if (overlap <= 0) continue;
        if (d < 1e-4) { nx = A.x - B.x; nz = A.z - B.z; d = Math.hypot(nx, nz) || 1; if (d === 1 && nx === 0) nx = 1; }
        nx /= d; nz /= d;
        const contact = new THREE.Vector3((pax + pbx) / 2, 0.8, (paz + pbz) / 2);
        // both ours: split the push; theirs: they move themselves (a bit more than half each, so we separate)
        const shareA = A.b.owned ? (B.b.owned ? 0.5 : 0.65) : 0;
        const shareB = B.b.owned ? (A.b.owned ? 0.5 : 0.65) : 0;
        const closing = -((A.b.velocity.x - B.b.velocity.x) * nx + (A.b.velocity.z - B.b.velocity.z) * nz);
        this.#push(A, nx, nz, overlap * shareA, contact);
        this.#push(B, -nx, -nz, overlap * shareB, contact);
        this.#ram(A, B, nx, nz, closing, contact);
      }
    }
    // static shores (island roots, piers): circles that push our own ships out, no damage
    const statics = this.statics();
    if (!statics.length) return;
    for (const A of list) {
      if (!A.b.owned) continue;
      for (const c of statics) {
        const reach = A.half + A.r + c.r;
        if (Math.abs(A.x - c.x) > reach || Math.abs(A.z - c.z) > reach) continue;
        const dx = A.bx - A.ax, dz = A.bz - A.az;
        const len2 = dx * dx + dz * dz;
        const s = len2 > 1e-9 ? THREE.MathUtils.clamp(((c.x - A.ax) * dx + (c.z - A.az) * dz) / len2, 0, 1) : 0;
        const px = A.ax + dx * s, pz = A.az + dz * s;
        let nx = px - c.x, nz = pz - c.z;
        const d = Math.hypot(nx, nz) || 1e-4;
        const overlap = A.r + c.r - d;
        if (overlap <= 0) continue;
        nx /= d; nz /= d;
        this.#push(A, nx, nz, overlap, new THREE.Vector3(px - nx * A.r, 0.8, pz - nz * A.r));
        A.x += nx * overlap; A.z += nz * overlap; A.ax += nx * overlap; A.az += nz * overlap; A.bx += nx * overlap; A.bz += nz * overlap;
      }
    }
  }

  /** Move a ship out along n, kill its speed into the other ship and swing it off the contact. */
  #push(C, nx, nz, dist, contact) {
    if (dist <= 0) return;
    const { ship, controller: c } = C.b;
    ship.position.x += nx * dist;
    ship.position.z += nz * dist;
    if (!c) return;
    const into = C.fx * nx + C.fz * nz;                // < 0: our bow points into the other ship
    if (c.speed * into < 0) c.speed *= 1 - 0.85 * Math.abs(into);
    // a glancing blow turns her: torque from where along the hull she was struck
    const rx = contact.x - C.x, rz = contact.z - C.z;
    const torque = rz * nx - rx * nz;                  // y of r x n
    c.yawRate += THREE.MathUtils.clamp(torque * 0.004, -0.08, 0.08);
  }

  #ram(A, B, nx, nz, closing, contact) {
    const p = this.params;
    const key = A.b.id < B.b.id ? `${A.b.id}|${B.b.id}` : `${B.b.id}|${A.b.id}`;
    if (closing < p.ramSpeed) {
      if (closing > 0.6 && Math.random() < 0.15) this.effects.splash(contact.clone().setY(0), 0.35); // scraping
      return;
    }
    if (this.cool.has(key)) return;
    this.cool.set(key, p.cooldown);
    const dmg = Math.min(p.maxRamDamage, (closing - p.ramSpeed) * p.ramDamage + 1);
    // whose bow hit? (contact far forward along its own keel, and it was heading into the other)
    const bowOf = (C, sx, sz) => {
      const along = ((contact.x - C.x) * C.fx + (contact.z - C.z) * C.fz) / (C.half + C.r);
      return along > 0.55 && C.fx * sx + C.fz * sz < -0.3;
    };
    const aBow = bowOf(A, nx, nz), bBow = bowOf(B, -nx, -nz);
    const hurt = (C, other, bow) => {
      if (!C.b.owned) return;
      const amount = dmg * (bow ? p.bowShare : 1);
      C.b.damage?.(amount, contact.clone(), other.b.id);
      this.onRam?.(C.b, amount);
    };
    hurt(A, B, aBow && !bBow);
    hurt(B, A, bBow && !aBow);
    // crunch: splinters and spray
    const fx = this.effects;
    fx.splash(contact.clone().setY(0), 0.6 + Math.min(1, dmg / 10));
    for (let k = 0; k < 16; k++) {
      fx.spawn({
        pos: contact.clone().setY(1.5 + Math.random() * 1.5),
        vel: new THREE.Vector3(Math.random() - 0.5, 0.6 + Math.random(), Math.random() - 0.5).multiplyScalar(8),
        life: 0.8 + Math.random() * 0.6, size0: 0.5, size1: 0.9, color: k % 3 ? 0x8a5a30 : 0xc89a60,
        gravity: 9.8, drag: 0.4,
      });
    }
  }
}
