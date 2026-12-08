import * as THREE from 'three';
import { bubbleBike } from '../world/sabaody/landmarks.js';

/**
 * Exploring an island on foot. While the ship is moored, E takes the pirate ashore: the camera
 * follows him, WASD walks (relative to the camera), Shift runs, Space jumps. He walks on grass,
 * piers and root bridges (world.heightAt), never into the sea, and around buildings and trunks
 * (island solids). E near the ship goes back aboard; E near a bubble bike rides it - bikes float
 * over land and water alike, so they're the way across open channels. E again hops off (over land).
 * E at a park ride's sign boards it (coaster, Ferris wheel, swing): he rides one go, or E gets off.
 * Swimmers (a spot with make(), userData.water, e.g. Water 7's Yagara bulls) stay on water
 * (world.waterLevel: canals, the sea, raised canals and water ramps); E hops off onto a quay.
 * A ride with ready() (the sea train) can only be boarded while ready() is true.
 */
const WALK = 4.2, RUN = 8.5, JUMP = 7, GRAVITY = 22, STEP = 1.4;
const BIKE = 13, BIKE_FAST = 22, BIKE_SEA = 3.2; // m/s; hover height over water
const SWIM = 7, SWIM_FAST = 12; // m/s, a Yagara bull

export class OnFoot {
  constructor({ scene, pirate, world, rig, camera, ship, say, onToast }) {
    Object.assign(this, { scene, pirate, world, rig, camera, ship, say, onToast });
    this.active = false;
    this.riding = null;   // the bike being ridden
    this.ride = null;     // the park ride he's on
    this.camProxy = new THREE.Object3D(); // what the camera follows on a ride (seats are nested objects)
    this.camProxy.walker = true;
    this._v = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.grounded = true;
    this.keys = new Set();
    this.bikes = [];
    this.home = null;     // { x, z, dock } where the ship is moored
    this.onBoard = null;  // () => void: back aboard
    this.lock = 0;

    window.addEventListener('keydown', (e) => {
      if (!this.active || e.target instanceof HTMLInputElement) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat && this.lock <= 0) this.#interact(); // lock: the E that brought him ashore
      if (e.code === 'KeyX' && !e.repeat && this.lock <= 0) this.quickBoard();
    });
    // quick exit: straight back aboard from anywhere on the island
    this.backBtn = document.createElement('button');
    this.backBtn.id = 'back-to-ship';
    this.backBtn.textContent = '⛵ Back to ship  [X]';
    Object.assign(this.backBtn.style, {
      position: 'fixed', left: '50%', bottom: '18px', transform: 'translateX(-50%)', zIndex: 40, display: 'none',
      font: '600 15px system-ui, sans-serif', padding: '9px 20px', borderRadius: '8px', border: '0', cursor: 'pointer',
      background: 'linear-gradient(#f6d58a, #d9a441)', color: '#2a1a08', boxShadow: '0 4px 14px #0007',
    });
    this.backBtn.addEventListener('click', (e) => { e.stopPropagation(); this.backBtn.blur(); this.quickBoard(); });
    document.body.appendChild(this.backBtn);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Park a bubble bike at every island's bike spots (once). */
  #ensureBikes() {
    if (this.bikes.length) return;
    for (const isl of this.world.islands) {
      for (const s of isl.bikeSpots ?? []) {
        const bike = s.make?.() ?? bubbleBike();
        bike.position.set(s.x, s.y, s.z);
        bike.rotation.y = s.heading;
        bike.userData.home = { ...s };
        this.scene.add(bike);
        this.bikes.push(bike);
      }
    }
  }

  setVisible(on) { for (const b of this.bikes) b.visible = on; }

  /** Step ashore at (x, z), facing `heading`. home = where the ship lies. */
  start(x, z, heading, home) {
    this.#ensureBikes();
    this.setVisible(true);
    this.home = home;
    this.active = true;
    this.backBtn.style.display = '';
    this.lock = 0.3;
    this.riding = null;
    const p = this.pirate;
    p.removeFromParent();
    this.scene.add(p);
    const y = this.world.heightAt(x, z) ?? 3;
    p.position.set(x, y, z);
    p.rotation.set(0, heading, 0);
    p.pose = 'idle';
    p.walker = true;
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.keys.clear();
    this.rig.setTarget(p);
    this.onToast?.('🥾 Ashore! WASD walk · Shift run · Space jump · E use · X back to ship', 4);
  }

  /** Leave the island at once and take the helm of the moored ship. */
  quickBoard() {
    if (!this.active || !this.home) return;
    this.onBoard?.();
  }

  /** Back aboard (or forced back by a reset). */
  stop() {
    if (!this.active) return;
    if (this.riding) this.#dismount(true);
    if (this.ride) this.#leaveRide(true);
    this.active = false;
    this.backBtn.style.display = 'none';
    this.pirate.walker = false;
    this.pirate.removeFromParent(); // main re-seats him at the helm
    this.keys.clear();
    this.say(null);
    this.rig.setTarget(this.ship);
  }

  #nearShip() {
    const p = this.pirate.position, s = this.ship.position;
    const reach = (this.ship.hull?.halfLength ?? 14) + 4;
    return this.home && Math.hypot(p.x - s.x, p.z - s.z) < reach && Math.hypot(p.x - s.x, p.z - s.z) > 0 ? true : false;
  }

  #nearBike() {
    const p = this.pirate.position;
    let best = null, bd = Infinity;
    for (const b of this.bikes) {
      const d = Math.hypot(b.position.x - p.x, b.position.z - p.z);
      if (d < (b.userData.reach ?? 3.5) && d < bd) { bd = d; best = b; }
    }
    return best;
  }

  /** Park rides near the pirate: { ride, d } of the closest boarding sign within reach. */
  #nearRide() {
    const p = this.pirate.position;
    this.waiting = null;
    let best = null;
    for (const isl of this.world.islands) {
      for (const ride of isl.rides ?? []) {
        ride.marker.getWorldPosition(this._v);
        const d = Math.hypot(this._v.x - p.x, this._v.z - p.z);
        if (d >= 4) continue;
        if (ride.ready && !ride.ready()) { this.waiting = ride; continue; }
        if (!best || d < best.d) best = { ride, d };
      }
    }
    return best?.ride ?? null;
  }

  #boardRide(ride) {
    const { seat, offset } = ride.board();
    this.ride = ride;
    const p = this.pirate;
    p.removeFromParent();
    seat.add(p);
    p.position.copy(offset);
    p.rotation.set(0, 0, 0);
    p.scale.setScalar(0.95);
    p.pose = ride.pose ?? 'sit';
    seat.getWorldPosition(this.camProxy.position);
    // camera starts behind the seat: the seat's forward direction, flattened
    this._v.set(0, 0, 1).applyQuaternion(seat.getWorldQuaternion(new THREE.Quaternion()));
    this.camProxy.rotation.y = Math.atan2(this._v.x, this._v.z);
    this.scene.add(this.camProxy);
    this.rig.setTarget(this.camProxy);
    this.onToast?.(`🎢 ${ride.name}! E to get off`, 2.5);
  }

  #leaveRide(silent = false) {
    const ride = this.ride;
    this.ride = null;
    ride.end();
    const p = this.pirate;
    p.removeFromParent();
    p.scale.setScalar(1);
    p.pose = 'idle';
    this.scene.add(p);
    ride.marker.getWorldPosition(this._v);
    p.position.set(this._v.x, this.world.heightAt(this._v.x, this._v.z) ?? this._v.y, this._v.z);
    p.rotation.set(0, 0, 0);
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.camProxy.removeFromParent();
    if (!silent) { this.rig.setTarget(p); this.onToast?.(`🎡 That was the ${ride.name}!`, 2); }
  }

  #interact() {
    if (this.ride) { this.#leaveRide(); return; }
    if (this.riding) {
      const p = this.riding.position;
      if (this.riding.userData.water) {
        const land = this.#landingSpot(this.riding);
        if (!land) { this.onToast?.('🐎 Pull up beside a quay to hop off', 1.5); return; }
        this.#dismount(false, land);
        return;
      }
      if (this.world.heightAt(p.x, p.z) == null) { this.onToast?.('🫧 Find land before hopping off', 1.5); return; }
      this.#dismount();
      return;
    }
    if (this.#nearShip()) { this.onBoard?.(); return; }
    const ride = this.#nearRide();
    if (ride) { this.#boardRide(ride); return; }
    const bike = this.#nearBike();
    if (bike) this.#mount(bike);
  }

  /** Nearest walkable ground next to a swimming bull (a quay a few metres away), or null. */
  #landingSpot(b) {
    let best = null;
    for (const d of [2.5, 3.5, 4.5, 5.5, 6.5]) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, x = b.position.x + Math.cos(a) * d, z = b.position.z + Math.sin(a) * d;
        const h = this.world.heightAt(x, z);
        if (h == null || h - b.position.y > 5) continue;
        if (!best) best = new THREE.Vector3(x, h, z);
      }
      if (best) return best;
    }
    return null;
  }

  #mount(bike) {
    this.riding = bike;
    const p = this.pirate;
    p.removeFromParent();
    bike.add(p);
    p.position.copy(bike.userData.seat).add(new THREE.Vector3(0, -(bike.userData.seatDrop ?? 0.92), 0));
    p.rotation.set(0, 0, 0);
    p.pose = bike.userData.pose ?? 'helm'; // bubble bike: hands forward on the handlebars
    p.scale.setScalar(0.92);
    bike.walker = true;
    this.rig.setTarget(bike);
    this.vel.set(0, 0, 0);
  }

  #dismount(silent = false, landAt = null) {
    const bike = this.riding;
    this.riding = null;
    const p = this.pirate;
    const wp = landAt ?? new THREE.Vector3(1.4, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), bike.rotation.y).add(bike.position);
    p.removeFromParent();
    p.scale.setScalar(1);
    this.scene.add(p);
    const y = this.world.heightAt(wp.x, wp.z) ?? this.world.heightAt(bike.position.x, bike.position.z) ?? bike.position.y;
    if (this.world.heightAt(wp.x, wp.z) == null) wp.copy(bike.position);
    p.position.set(wp.x, y, wp.z);
    p.rotation.set(0, bike.rotation.y, 0);
    p.pose = 'idle';
    bike.walker = false;
    // the bike settles where it was left (a bull just floats)
    const gy = bike.userData.water ? null : this.world.heightAt(bike.position.x, bike.position.z);
    if (gy != null) bike.position.y = gy;
    if (bike.userData.water) bike.rotation.x = 0;
    if (!silent) this.rig.setTarget(p);
  }

  /** Camera-relative move direction from WASD / arrows (x/z, length 0..1). */
  #input() {
    const k = this.keys;
    const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const r = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const m = dir.multiplyScalar(f).addScaledVector(side, r);
    if (m.lengthSq() > 1) m.normalize();
    return m;
  }

  /** Push a point out of every building/trunk footprint. */
  #solids(pos, pad) {
    for (const isl of this.world.islands) {
      for (const s of isl.solids ?? []) {
        const dx = pos.x - s.x, dz = pos.z - s.z, r = s.r + pad;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) { const d = Math.sqrt(d2) || 1e-3; pos.x = s.x + (dx / d) * r; pos.z = s.z + (dz / d) * r; }
      }
    }
  }

  #turnTo(obj, vx, vz, dt, rate = 10) {
    if (vx * vx + vz * vz < 0.04) return;
    const target = Math.atan2(vx, vz);
    let d = target - obj.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    obj.rotation.y += d * Math.min(1, dt * rate);
  }

  update(dt, time, waterHeightAt) {
    if (!this.active) return;
    this.lock -= dt;
    if (this.ride) {
      this.pirate.parent.getWorldPosition(this.camProxy.position); // camera rides along
      this.pirate.animate(dt, time, { speed: 0 });
      if (this.ride.finished()) { this.#leaveRide(); return; }
      this.say(`🎢 ${this.ride.name} · E: get off`);
      return;
    }
    if (this.riding) return this.#ride(dt, time, waterHeightAt);
    const p = this.pirate;
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const want = this.#input().multiplyScalar(run ? RUN : WALK);
    this.vel.lerp(want, Math.min(1, dt * (this.grounded ? 10 : 2.5)));

    // horizontal move, one axis at a time so he slides along the water's edge
    const ground = (x, z) => this.world.heightAt(x, z);
    const tryMove = (nx, nz) => {
      const g = ground(nx, nz);
      if (g == null || g > p.position.y + STEP) return false; // sea, or too high a step
      p.position.x = nx; p.position.z = nz;
      return true;
    };
    const nx = p.position.x + this.vel.x * dt, nz = p.position.z + this.vel.z * dt;
    if (!tryMove(nx, nz)) {
      if (!tryMove(nx, p.position.z)) this.vel.x = 0;
      if (!tryMove(p.position.x, nz)) this.vel.z = 0;
    }
    this.#solids(p.position, 0.45);

    // vertical: gravity, jumping, stepping up onto bridges
    const g = ground(p.position.x, p.position.z) ?? p.position.y;
    if (this.grounded && this.keys.has('Space')) { this.vy = JUMP; this.grounded = false; }
    this.vy -= GRAVITY * dt;
    p.position.y += this.vy * dt;
    if (p.position.y <= g) { p.position.y = g; this.vy = 0; this.grounded = true; }
    else if (p.position.y - g > 0.25) this.grounded = false;

    this.#turnTo(p, this.vel.x, this.vel.z, dt);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    p.pose = speed > 0.4 ? 'walk' : 'idle';
    p.animate(dt, time, { speed: speed * 0.6 });

    // prompts
    const ride = this.#nearRide();
    if (this.#nearShip()) this.say('🚢 E: go back aboard');
    else if (ride) this.say(`🎢 E: ride the ${ride.name}`);
    else if (this.#nearBike()) this.say(this.#nearBike().userData.prompt ?? '🫧 E: ride the bubble bike');
    else if (this.waiting) this.say(`🚂 The ${this.waiting.name} is out on its run · back soon`);
    else this.say(null);
  }

  /** A bull swims: only where world.waterLevel says there's water, riding up the water ramps. */
  #swim(dt, time, waterHeightAt) {
    const b = this.riding;
    const fast = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const want = this.#input().multiplyScalar(fast ? SWIM_FAST : SWIM);
    this.vel.lerp(want, Math.min(1, dt * 2.5));
    const lv = (x, z) => this.world.waterLevel(x, z);
    const nx = b.position.x + this.vel.x * dt, nz = b.position.z + this.vel.z * dt;
    const ok = (x, z) => { const v = lv(x, z); return v != null && Math.abs((v > 0.5 ? v : 0) - (lv(b.position.x, b.position.z) ?? 0)) < 2.5; };
    if (ok(nx, nz)) { b.position.x = nx; b.position.z = nz; }
    else {
      if (ok(nx, b.position.z)) b.position.x = nx; else this.vel.x *= -0.2;
      if (ok(b.position.x, nz)) b.position.z = nz; else this.vel.z *= -0.2;
    }
    this.#solids(b.position, 1.6);
    const isl = this.world.nearest(b.position.x, b.position.z)?.island;
    if (isl) {
      const dx = b.position.x - isl.center.x, dz = b.position.z - isl.center.y, d = Math.hypot(dx, dz), max = (isl.radius ?? 600) + 50;
      if (d > max) { b.position.x = isl.center.x + (dx / d) * max; b.position.z = isl.center.y + (dz / d) * max; }
    }
    const level = lv(b.position.x, b.position.z) ?? 0;
    const target = level > 0.5 ? level : waterHeightAt(b.position.x, b.position.z);
    b.position.y += (target - b.position.y) * Math.min(1, dt * 6);
    // pitch up or down a water ramp
    const fx = Math.sin(b.rotation.y) * 3, fz = Math.cos(b.rotation.y) * 3;
    const ahead = lv(b.position.x + fx, b.position.z + fz), behind = lv(b.position.x - fx, b.position.z - fz);
    const slope = ahead != null && behind != null ? Math.atan2(Math.max(ahead, 0) - Math.max(behind, 0), 6) : 0;
    b.rotation.x = THREE.MathUtils.lerp(b.rotation.x, -slope, Math.min(1, dt * 5));
    this.#turnTo(b, this.vel.x, this.vel.z, dt, 3);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    b.userData.animate?.(dt, time, speed);
    this.pirate.animate(dt, time, { speed: 0 });
    this.say(this.#landingSpot(b) ? b.userData.ridePrompt : '🐎 Swim · Shift: faster · find a quay to hop off');
  }

  #ride(dt, time, waterHeightAt) {
    if (this.riding.userData.water) return this.#swim(dt, time, waterHeightAt);
    const b = this.riding;
    const fast = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const want = this.#input().multiplyScalar(fast ? BIKE_FAST : BIKE);
    this.vel.lerp(want, Math.min(1, dt * 2.2)); // floaty
    b.position.x += this.vel.x * dt;
    b.position.z += this.vel.z * dt;
    this.#solids(b.position, 1.8);
    // hover: just above grass/bridges, a few metres over the sea
    const g = this.world.heightAt(b.position.x, b.position.z);
    const target = g != null ? g + 0.4 : waterHeightAt(b.position.x, b.position.z) + BIKE_SEA;
    b.position.y += (target - b.position.y) * Math.min(1, dt * 3) + Math.sin(time * 2.2) * 0.004;
    // stay near the island the bike belongs to
    const isl = this.world.nearest(b.position.x, b.position.z)?.island;
    if (isl) {
      const dx = b.position.x - isl.center.x, dz = b.position.z - isl.center.y, d = Math.hypot(dx, dz), max = (isl.radius ?? 600) + 50;
      if (d > max) { b.position.x = isl.center.x + (dx / d) * max; b.position.z = isl.center.y + (dz / d) * max; }
    }
    this.#turnTo(b, this.vel.x, this.vel.z, dt, 4);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    b.rotation.z = THREE.MathUtils.lerp(b.rotation.z, 0, dt * 3);
    b.userData.bubble.scale.setScalar(1 + Math.sin(time * 3) * 0.02);
    this.pirate.animate(dt, time, { speed: speed * 0.3 });
    this.say(g != null ? '🫧 E: hop off · Shift: faster' : '🫧 Over the water - find land to hop off');
  }
}
