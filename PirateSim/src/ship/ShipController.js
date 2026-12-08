import * as THREE from 'three';

const DEG = Math.PI / 180;
const ss = THREE.MathUtils.smoothstep;

/**
 * Player sailing model.
 *  W / S   set more / less sail (furled, half, full)
 *  A / D   turn the wheel to port / starboard (centres itself when released)
 *  Q / E   fire port (left) / starboard (right) broadside
 * Arrow keys + , / . also work in every camera mode; WASDQE only while the camera follows the ship.
 *
 * Speed depends on sail amount and the angle to the wind (can't sail straight into it).
 */
export class ShipController {
  /** opts.ai: driven by code (a bot) - no keyboard listeners; set keys/sailTarget directly. */
  constructor(ship, waves, effects, rig, { ai = false } = {}) {
    this.ship = ship;
    this.waves = waves;
    this.effects = effects;
    this.rig = rig;

    this.params = {
      maxSpeed: 9,        // m/s at full sail on the best point of sail (~17.5 knots)
      turnRate: 19,       // deg/s at full rudder and good speed
      rudderSpeed: 85,    // deg/s the wheel turns
      turnResponse: 2.4,  // how quickly the swing builds / settles (1/s)
      turnDrag: 0.22,     // fraction of speed lost holding hard over
      accel: 0.6,         // 1/s gaining way (heavy ship, but not a barge)
      decel: 0.38,        // 1/s losing way
      maxRudder: 35,      // deg
      reloadTime: 4,      // s per broadside
      windStrength: 1,
      speedFactor: 1,     // set by the weather (0.5 in the cotton candy storm's slime)
      // submarines
      diveRate: 3,        // m/s up or down
      maxDepth: 30,       // m
      subSpeed: 8,        // m/s at full throttle (engines, no wind needed)
    };

    this.heading = ship.rotation.y;
    this.speed = 0;
    this.yawRate = 0;
    this.rudder = 0;        // deg, + = to port
    this.sail = 0.5;
    this.sailTarget = 0.5;
    this.reload = { port: 0, starboard: 0 };
    this.velocity = new THREE.Vector3();
    this.pointOfSail = '';
    this.depth = 0;          // submarine depth (m below the surface)
    this.depthTarget = 0;
    this.keys = new Set();
    this._enabled = true;    // false in the menu / while sunk
    this.frozen = 0;         // seconds left petrified (Love Beam): no steering, firing or specials
    this.allowRepair = true; // free roam: Enter repairs a wreck
    this.onFire = null;      // (side) => void
    this.onShot = null;      // (side, index, pos, dir, carrier) => void, e.g. tell other players

    if (ai) return;
    window.addEventListener('keydown', (e) => this.#key(e, true));
    window.addEventListener('keyup', (e) => this.#key(e, false));
    window.addEventListener('blur', () => this.keys.clear());
  }

  get enabled() {
    return this._enabled && !(this.frozen > 0);
  }

  setEnabled(on) {
    this._enabled = on;
    if (!on) this.keys.clear();
  }

  /** Love Beam hit: turned to stone, dead in the water for `sec` seconds. */
  petrify(sec = 3) {
    this.frozen = Math.max(this.frozen, sec);
    this.frozenBy = 'stone';
    this.keys.clear();
    this.speed = 0;
    this.yawRate = 0;
    this.ship.setPetrified?.(true);
  }

  /** Dread Aura: knocked out (no steering, guns or specials) for `sec` seconds - no stone look. */
  stun(sec = 4) {
    if (this.frozen > 0 && this.frozenBy === 'stone') { this.frozen = Math.max(this.frozen, sec); return; }
    this.frozen = Math.max(this.frozen, sec);
    this.frozenBy = 'aura';
    this.keys.clear();
    this.speed *= 0.3;
    this.yawRate = 0;
  }

  /** Tide Grip: lifted out of the sea, helpless (no steering, guns or specials) for `sec` seconds. */
  lift(sec = 3) {
    if (this.frozen > 0 && this.frozenBy === 'stone') { this.frozen = Math.max(this.frozen, sec); return; }
    this.frozen = Math.max(this.frozen, sec);
    this.frozenBy = 'room';
    this.keys.clear();
    this.speed *= 0.3;
    this.yawRate = 0;
  }

  #key(e, down) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (!this.enabled) return;
    const shipKeys = this.rig.mode === 'follow';
    const map = {
      ArrowUp: 'more', ArrowDown: 'less', ArrowLeft: 'left', ArrowRight: 'right', Comma: 'firePort', Period: 'fireStar',
      PageDown: 'dive', PageUp: 'rise',
      ...(shipKeys && { KeyW: 'more', KeyS: 'less', KeyA: 'left', KeyD: 'right', KeyQ: 'firePort', KeyE: 'fireStar', KeyZ: 'dive', KeyX: 'rise' }),
    };
    if (down && e.code === 'Enter' && this.ship.wrecked && this.allowRepair) { // repair and carry on
      this.ship.repair();
      this.sailTarget = 0.5;
      return;
    }
    const action = map[e.code];
    if (!action) return;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (down && !e.repeat) {
      if (action === 'more') this.sailTarget = Math.min(1, Math.round(this.sailTarget * 2 + 1) / 2);
      if (action === 'less') this.sailTarget = Math.max(0, Math.round(this.sailTarget * 2 - 1) / 2);
      if (action === 'firePort') this.fire('port');
      if (action === 'fireStar') this.fire('starboard');
    }
    if (down) this.keys.add(action); else this.keys.delete(action);
  }

  fire(side) {
    if (this.reload[side] > 0 || this.ship.wrecked || !this.enabled) return false;
    this.onFire?.(side);
    this.reload[side] = this.params.reloadTime;
    const dir = new THREE.Vector3();
    const pos = new THREE.Vector3();
    this.ship.fireBroadside(side, (cannon) => {
      const muzzle = cannon.userData.muzzle;
      muzzle.updateWorldMatrix(true, false);
      muzzle.getWorldPosition(pos);
      dir.set(1, 0, 0).transformDirection(muzzle.matrixWorld);
      dir.y += 0.05 + Math.random() * 0.03; // slight elevation + scatter
      dir.x += (Math.random() - 0.5) * 0.04;
      dir.z += (Math.random() - 0.5) * 0.04;
      dir.normalize();
      // aim assist: if something worth shooting (the sea monster) is in this broadside's arc,
      // elevate toward it and lead for gravity
      const target = this.aimAt?.(pos, dir);
      if (target) {
        const to = target.clone().sub(pos);
        const flight = to.length() / 75;
        to.y += 0.5 * 9.81 * flight * flight;
        to.normalize();
        to.x += (Math.random() - 0.5) * 0.03;
        to.y += (Math.random() - 0.5) * 0.03;
        to.z += (Math.random() - 0.5) * 0.03;
        dir.copy(to.normalize());
      }
      if (cannon.userData.torpedo) { // submarine: a torpedo runs straight ahead just under the surface
        dir.y = 0;
        dir.normalize();
        this.effects.fireTorpedo(pos.clone(), dir.clone(), this.owner ?? 'local');
        this.onShot?.(side, cannon.userData.index, pos, dir, this.velocity, 'torpedo');
        return;
      }
      this.effects.muzzleBlast(pos.clone(), dir.clone(), this.velocity);
      this.effects.fireBall(pos.clone(), dir.clone(), this.velocity, 75, this.owner ?? 'local');
      this.onShot?.(side, cannon.userData.index, pos, dir, this.velocity); // multiplayer: share the shot
    });
    return true;
  }

  /** World wind direction (unit, where it blows toward), from the wave settings. */
  windVector(out = new THREE.Vector3()) {
    const a = this.waves.params.windDirection * DEG;
    return out.set(Math.cos(a), 0, Math.sin(a));
  }

  /** 0..1 sailing efficiency for the angle between the bow and where the wind blows toward. */
  static efficiency(angleDeg) {
    const a = angleDeg * DEG;
    return (0.78 + 0.22 * Math.sin(a)) * (1 - 0.55 * ss(angleDeg, 112, 152)); // in irons: slow, but she still makes way
  }

  static pointName(angleDeg) {
    if (angleDeg < 30) return 'running';
    if (angleDeg < 70) return 'broad reach';
    if (angleDeg < 112) return 'beam reach';
    if (angleDeg < 150) return 'close-hauled';
    return 'in irons';
  }

  update(dt) {
    // a ship type may bring its own handling (the race skiff is far nimbler than a galleon)
    const hd = this.ship.def?.handling;
    const p = hd ? { ...this.params, ...hd } : this.params;
    const k = this.keys;
    if (this.frozen > 0) {
      this.frozen = Math.max(0, this.frozen - dt);
      this.speed = 0;
      this.yawRate = 0;
      this.velocity.set(0, 0, 0);
      if (this.frozen === 0) this.ship.setPetrified?.(false);
      return;
    }

    // a wrecked ship can't make sail
    if (this.ship.wrecked) this.sailTarget = 0;

    // --- sails ease toward the ordered setting
    const sailRate = 0.75 * dt;
    this.sail += THREE.MathUtils.clamp(this.sailTarget - this.sail, -sailRate, sailRate);

    // --- wheel / rudder
    const steer = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0);
    if (steer !== 0) this.rudder += steer * p.rudderSpeed * dt;
    else this.rudder -= Math.sign(this.rudder) * Math.min(Math.abs(this.rudder), p.rudderSpeed * 1.3 * dt); // the wheel centres itself briskly
    this.rudder = THREE.MathUtils.clamp(this.rudder, -p.maxRudder, p.maxRudder);

    // --- wind and speed (submarines run on engines: throttle only, no wind)
    const sub = !!this.ship.def?.submarine;
    const racer = !!this.ship.def?.racer; // engines + sail: throttle drives it, a fair wind helps a little
    this.boost = Math.max(0, (this.boost ?? 0) - dt / (this.boostTime || 1));
    this.ship.boost = this.boost;
    const fwd = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const wind = this.windVector();
    const angle = Math.acos(THREE.MathUtils.clamp(fwd.dot(wind), -1, 1)) / DEG; // 0 = wind from astern
    const eff = sub ? 1 : ShipController.efficiency(angle);
    this.pointOfSail = sub ? 'engines' : racer ? (this.boost > 0 ? 'boost!' : 'engines') : ShipController.pointName(angle);
    this.efficiency = eff;

    // --- depth (submarines): hold dive / rise; a wreck floats up
    if (sub) {
      const dz = (k.has('dive') ? 1 : 0) - (k.has('rise') ? 1 : 0);
      if (this.ship.wrecked) this.depthTarget = 0;
      this.depthTarget = THREE.MathUtils.clamp(this.depthTarget + dz * p.diveRate * dt, 0, p.maxDepth);
      const step = p.diveRate * dt;
      this.depth += THREE.MathUtils.clamp(this.depthTarget - this.depth, -step, step);
      this.ship.depth = this.depth;
      // nose down while diving, up while rising
      const pitchTarget = THREE.MathUtils.clamp(-(this.depthTarget - this.depth) * 0.05, -0.14, 0.14);
      this.ship.divePitch += (pitchTarget - this.ship.divePitch) * (1 - Math.exp(-dt * 2));
      // bubble trail rising from a moving submerged sub
      if (this.depth > 2 && Math.random() < dt * (4 + this.speed * 2)) {
        const back = this.ship.position.clone().addScaledVector(fwd, -this.ship.hull.halfLength * 0.8);
        this.effects.bubbles?.(back, this.depth);
      }
    } else {
      this.depth = this.depthTarget = 0;
    }

    const hardOver = Math.abs(this.rudder) / p.maxRudder;
    const drive = sub ? p.subSpeed * (this.depth > 3 ? 0.85 : 1)
      : racer ? p.maxSpeed * (0.82 + 0.18 * eff) * (1 + (p.boostSpeed ?? 0.7) * Math.min(1, this.boost * 3))
        : p.maxSpeed * eff * p.windStrength;
    const target = drive * this.sail * p.speedFactor * (this.trackFactor ?? 1) // race: rough water off the track
      * (1 - p.turnDrag * hardOver);                // the rudder drags: a hard turn bleeds speed
    const accel = target > this.speed ? p.accel * (this.boost > 0 ? 2.5 : 1) : p.decel;
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * accel));

    // --- turning (needs water flowing past the rudder; some steerage even when slow, so you can
    // always swing her round)
    const steerage = THREE.MathUtils.clamp(0.4 + this.speed / Math.max(p.maxSpeed * p.speedFactor, 0.1), 0, 1);
    const targetYaw = (this.rudder / p.maxRudder) * p.turnRate * DEG * steerage * Math.max(p.speedFactor, 0.6);
    this.yawRate += (targetYaw - this.yawRate) * (1 - Math.exp(-dt * p.turnResponse));
    this.heading += this.yawRate * dt;

    this.velocity.copy(fwd).multiplyScalar(this.speed);
    this.ship.position.addScaledVector(this.velocity, dt);
    this.ship.rotation.y = this.heading;

    // --- visuals on the ship
    this.ship.heel = THREE.MathUtils.clamp(this.yawRate * this.speed * 0.035, -0.12, 0.12);
    if (!sub) this.ship.setSailAmount(racer ? 1 : this.sail); // the skiff's sail stays set
    this.ship.setRudder(this.rudder * DEG);
    // flags stream with the wind, in ship-local terms
    let local = Math.atan2(wind.x, wind.z) - this.heading;
    local = Math.atan2(Math.sin(local), Math.cos(local)); // wrap to -PI..PI
    // brace the yards round: sails face halfway between the bow and the wind
    const braceTarget = THREE.MathUtils.clamp(local * 0.5, -35 * DEG, 35 * DEG);
    this.brace = (this.brace ?? 0) + (braceTarget - (this.brace ?? 0)) * (1 - Math.exp(-dt * 0.8));
    this.ship.setBrace(this.brace);
    this.ship.setWind(local, (0.3 + 0.7 * ss(eff, 0, 0.3)) * p.windStrength);
    this.effects.wind.copy(wind).multiplyScalar(4 * p.windStrength);

    for (const side of ['port', 'starboard']) this.reload[side] = Math.max(0, this.reload[side] - dt);
  }
}
