import * as THREE from 'three';
import { createFishMaterials, createKoi, createShark, createPuffer } from './fishModels.js';
import { SeaMonster } from './SeaMonster.js';

const KINDS = ['koi', 'shark', 'poison'];
const LABEL = { koi: 'Koi', shark: 'Shark', poison: 'Pufferfish' };

/**
 * Fish Storm: koi, sharks and poisonous pufferfish rain from the sky, and a giant
 * sea eel attacks with area (AOE) splash damage. Everything is tunable via `params`.
 */
export class FishStorm {
  constructor({ scene, ship, waves, effects, renderer, controller, camera }) {
    Object.assign(this, { scene, ship, waves, effects, controller, camera });
    this.params = {
      // falling fish
      fishPerMinute: 45,
      koiWeight: 5,
      sharkWeight: 2,
      poisonWeight: 2,
      shipTargetChance: 0.3,  // fraction of fish aimed at the deck
      koiDamage: 0.5,         // % hull
      sharkDamage: 4,         // % hull
      poisonImpact: 1,        // % hull on landing
      poisonDps: 0.6,         // % hull per second while poisoned
      poisonDuration: 6,      // seconds
      // sea monster
      monster: true,
      monsterMinInterval: 22, // seconds between attacks
      monsterMaxInterval: 45,
      monsterRadius: 16,      // AOE radius (m)
      monsterDamage: 15,      // % hull at the centre of the splash
      monsterSpread: 18,      // how far from the ship it may aim (m) - random
      monsterWarning: 3,      // seconds of warning ring before it rises
      monsterHealth: 200,     // sea monster health pool (carries over between attacks)
      cannonDamage: 10,       // monster health removed per cannonball hit
      monsterRespawn: 90,     // seconds before a slain monster returns (full health)
    };
    this.active = false;
    this.intensity = 0;
    this.falling = [];
    this.landed = [];
    this.poison = 0;          // seconds of poison left
    this.shake = 0;           // camera shake 0..1
    this.spawnAcc = 0;
    this.monsterTimer = 12;
    this.onMessage = null;    // (text) => void

    this.mats = createFishMaterials(renderer);
    this.templates = { koi: createKoi(this.mats), shark: createShark(this.mats), poison: createPuffer(this.mats) };

    this.monster = new SeaMonster(this.mats);
    scene.add(this.monster);
    this.monster.onSurface = (p) => effects.splash(p, 2.5);
    this.monster.onImpact = (p, r) => this.#monsterImpact(p, r);
    // cannonballs vs the monster. In multiplayer only our own balls count (others report theirs).
    this.localOwner = 'local';
    this.networkHit = null;     // (damage) => void : multiplayer reports hits to the host instead
    this.onMonsterSpawn = null; // (attackArgs) => void : host shares the attack with everyone
    effects.hitTest = (p, ball) => {
      if (!(ball?.torpedo ? this.monster.hitTestLow(p) : this.monster.hitTest(p))) return false;
      if (ball?.heart) { // Love Beam: everyone runs the same heart, so everyone sees it freeze
        if (!this.monster.dead) {
          this.monster.petrify(3);
          if (ball.owner === this.localOwner) this.#say('The sea monster is petrified!');
        }
        return true;
      }
      if (ball && ball.owner !== this.localOwner) { // someone else's ball: just a splash here
        this.effects.splash(p, 0.8);
        return true;
      }
      return this.#cannonHit(p, this.params.cannonDamage * (ball?.big ? 6 : ball?.heavy ? 2 : 1));
    };
  }

  setActive(on, intensity = 1) {
    this.active = on;
    this.intensity = intensity;
  }

  #say(t) {
    this.onMessage?.(t);
  }

  // ------------------------------------------------------------------ falling fish
  /** Drop one fish. kind: 'koi' | 'shark' | 'poison' | undefined (random by weights). */
  drop(kind, onShip = Math.random() < this.params.shipTargetChance) {
    kind ??= this.#randomKind();
    const fish = this.templates[kind].clone();
    fish.userData = { ...this.templates[kind].userData };
    const vel = new THREE.Vector3(0, -8, 0);
    if (onShip) {
      // above a random point on deck, drifting with the ship so it lands there
      const local = new THREE.Vector3((Math.random() - 0.5) * 4.5, 0, (Math.random() * 2 - 1) * 11);
      fish.position.copy(this.ship.body.localToWorld(local));
      vel.x = this.controller.velocity.x;
      vel.z = this.controller.velocity.z;
    } else {
      const a = Math.random() * Math.PI * 2, d = 14 + Math.random() * 70;
      fish.position.set(this.ship.position.x + Math.cos(a) * d, 0, this.ship.position.z + Math.sin(a) * d);
    }
    fish.position.y = 55 + Math.random() * 30;
    fish.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    fish.userData.vel = vel;
    fish.userData.spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6);
    this.scene.add(fish);
    this.falling.push(fish);
    return fish;
  }

  /** A burst of fish around (and onto) the ship. */
  burst(n = 20) {
    for (let i = 0; i < n; i++) this.drop(undefined, Math.random() < 0.35);
  }

  #randomKind() {
    const p = this.params;
    const w = [p.koiWeight, p.sharkWeight, p.poisonWeight];
    let r = Math.random() * (w[0] + w[1] + w[2] || 1);
    for (let i = 0; i < 3; i++) if ((r -= w[i]) <= 0) return KINDS[i];
    return 'koi';
  }

  #land(fish) {
    const p = this.params, k = fish.userData.kind;
    this.ship.body.attach(fish);
    const s = fish.position.z / this.ship.hull.halfLength;
    fish.position.y = this.ship.hull.floor(s) + fish.userData.radius * 0.7;
    fish.rotation.set(0, Math.random() * Math.PI * 2, Math.PI / 2);
    fish.userData.age = 0;
    this.landed.push(fish);
    const at = fish.getWorldPosition(new THREE.Vector3());
    if (k === 'koi') {
      this.ship.damage(p.koiDamage, 'koi', at);
    } else if (k === 'shark') {
      this.ship.damage(p.sharkDamage, 'shark', at);
      this.effects.splash(at, 0.8);
    } else {
      this.ship.damage(p.poisonImpact, 'poison fish', at);
      this.poison = Math.max(this.poison, p.poisonDuration);
      this.#poisonPuff(at, 14);
    }
  }

  #poisonPuff(at, n) {
    for (let i = 0; i < n; i++) {
      this.effects.spawn({
        pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3),
        life: 1.5 + Math.random(), size0: 0.4, size1: 2.2, color: i % 2 ? 0x8cff5a : 0xb45aff, opacity: 0.6,
        drag: 1.2, gravity: -0.4, windFactor: 0.6,
      });
    }
  }

  #blood(at, n) {
    for (let i = 0; i < n; i++) {
      this.effects.spawn({
        pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8),
        life: 0.8 + Math.random() * 0.6, size0: 0.6, size1: 2.4, color: i % 2 ? 0x3cff9a : 0x1a8a5a, opacity: 0.85,
        gravity: 6, drag: 0.8,
      });
    }
  }

  /**
   * Cannon aim assist: nearest exposed part of the monster within ±60° of `dir` and 160 m
   * of `from`, or null.
   */
  aimPoint(from, dir) {
    const m = this.monster;
    if (!m.active || m.state === 'warn' || m.state === 'dying' || m.fleeing) return null;
    let best = null, bestD = 160;
    const to = new THREE.Vector3();
    for (const c of [...m.centers.filter((_, i) => i % 3 === 0), m.head.position]) {
      if (c.y < 1) continue; // under water
      to.subVectors(c, from);
      const d = to.length();
      if (d < bestD && to.dot(dir) / d > 0.5) {
        best = c;
        bestD = d;
      }
    }
    return best ? best.clone() : null;
  }

  /** Damage the monster from any source (fire breath...). Multiplayer: the host decides. */
  applyMonsterDamage(amount, cause = 'fire') {
    const m = this.monster;
    if (!m.active || m.dead || amount <= 0) return;
    m.hitFlash = 1;
    this.lastMonsterHit = { amount, time: performance.now() };
    if (this.networkHit) return this.networkHit(amount);
    if (m.damage(amount)) {
      this.kills = (this.kills ?? 0) + 1;
      this.monsterTimer = this.params.monsterRespawn;
      this.#say(cause === 'fire' ? 'The sea monster burned away!' : 'The sea monster is slain!');
      this.onMonsterKilled?.();
    }
  }

  /** Bring a slain monster back to full health (its next attack). */
  reviveMonster() {
    this.monster.revive();
  }

  curePoison() {
    this.poison = 0;
  }

  // ------------------------------------------------------------------ sea monster
  /**
   * Start a sea monster attack. Optional `opts` (multiplayer):
   *   { near: Vector3 position to attack around, velocity, attack: {target, A, side, ...} to replay exactly }
   */
  summonMonster(opts = {}) {
    const p = this.params, m = this.monster;
    if (m.active) return false;
    if (m.dead) m.revive();
    let args = opts.attack;
    if (!args) {
      // aim near the ship (randomly - sometimes right on top of it), leading its motion a little
      const a = Math.random() * Math.PI * 2, d = Math.random() * p.monsterSpread;
      const target = (opts.near ?? this.ship.position).clone()
        .addScaledVector(opts.velocity ?? this.controller.velocity, p.monsterWarning * 0.6)
        .add(new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d));
      target.y = 0;
      args = { target, radius: p.monsterRadius, warnTime: p.monsterWarning, maxHealth: p.monsterHealth };
    }
    m.attack(args.target, args);
    if (!opts.attack) this.onMonsterSpawn?.({ ...args, A: m.A.clone(), side: m.side.clone() });
    this.#say('⚠ Sea monster! Steer clear of the red ring!');
    return true;
  }

  #monsterImpact(point, radius) {
    const p = this.params;
    // huge splash ring
    this.effects.splash(point, 4);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      this.effects.splash(point.clone().add(new THREE.Vector3(Math.cos(a) * radius * 0.6, 0, Math.sin(a) * radius * 0.6)), 1.6);
    }
    // distance from the impact to the ship's keel line (bow-stern), minus half the beam
    const f = new THREE.Vector3(Math.sin(this.ship.rotation.y), 0, Math.cos(this.ship.rotation.y));
    const rel = new THREE.Vector3(point.x - this.ship.position.x, 0, point.z - this.ship.position.z);
    const L = this.ship.hull.halfLength;
    const along = THREE.MathUtils.clamp(rel.dot(f), -L, L);
    const d = Math.max(0, rel.addScaledVector(f, -along).length() - 3.5);
    const camDist = this.camera.position.distanceTo(point);
    this.shake = Math.max(this.shake, THREE.MathUtils.clamp(1 - camDist / 160, 0.2, 1));
    if (d < radius) {
      const dmg = p.monsterDamage * (1 - d / radius);
      this.ship.damage(dmg, 'sea monster', point);
      // the blast knocks the ship over a little
      const port = new THREE.Vector3(Math.cos(this.ship.rotation.y), 0, -Math.sin(this.ship.rotation.y));
      this.ship.float.roll += 0.22 * Math.sign(-rel.dot(port) || 1) * (1 - d / radius);
      this.ship.float.y -= 0.8 * (1 - d / radius);
    } else {
      this.#say('The sea monster missed!');
    }
  }

  #cannonHit(p, amount = this.params.cannonDamage) {
    const m = this.monster;
    this.effects.splash(p, 0.8);
    this.#blood(p, 10);
    if (this.networkHit) { // multiplayer: the host owns the monster's health
      this.lastMonsterHit = { amount, time: performance.now() };
      this.networkHit(amount);
      return true;
    }
    const killed = m.damage(amount);
    this.lastMonsterHit = { amount, time: performance.now() };
    if (killed) {
      this.kills = (this.kills ?? 0) + 1;
      this.monsterTimer = this.params.monsterRespawn;
      this.#say('The sea monster is slain!');
      this.onMonsterKilled?.();
    } else {
      this.#say(`Hit the sea monster! −${amount}  (${Math.ceil(m.health)}/${m.maxHealth})`);
    }
    return true;
  }

  // ------------------------------------------------------------------ frame update
  update(dt, time) {
    const p = this.params;

    if (this.active) {
      // fish rain
      this.spawnAcc += dt * (p.fishPerMinute / 60) * this.intensity;
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        this.drop();
      }
      // monster attacks
      if (p.monster && !this.monster.active) {
        this.monsterTimer -= dt;
        if (this.monsterTimer <= 0) {
          this.summonMonster();
          this.monsterTimer = THREE.MathUtils.lerp(p.monsterMinInterval, p.monsterMaxInterval, Math.random());
        }
      }
    }
    this.monster.update(dt, time, this.waves);

    // falling fish
    const local = new THREE.Vector3();
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      const u = f.userData;
      u.vel.y = Math.max(u.vel.y - 9.8 * dt, -30);
      f.position.addScaledVector(u.vel, dt);
      f.rotation.x += u.spin.x * dt;
      f.rotation.y += u.spin.y * dt;
      f.rotation.z += u.spin.z * dt;

      // landed on deck?
      local.copy(f.position);
      this.ship.body.worldToLocal(local);
      const hull = this.ship.hull;
      const s = local.z / hull.halfLength;
      if (Math.abs(s) < 0.97 && (this.ship.depth ?? 0) < 2) { // fish can't land on a submerged sub
        const floor = hull.floor(s);
        if (Math.abs(local.x) < hull.halfWidth(s, floor) - 0.15 && local.y < floor + u.radius && local.y > floor - 1.5) {
          this.falling.splice(i, 1);
          this.#land(f);
          continue;
        }
      }
      // into the sea?
      const water = this.waves.getHeight(f.position.x, f.position.z, time);
      if (f.position.y < water) {
        this.effects.splash(new THREE.Vector3(f.position.x, water, f.position.z), u.kind === 'shark' ? 1.3 : 0.6);
        this.scene.remove(f);
        this.falling.splice(i, 1);
      }
    }

    // fish flopping on deck, then sliding overboard
    for (let i = this.landed.length - 1; i >= 0; i--) {
      const f = this.landed[i];
      const u = f.userData;
      u.age += dt;
      const flop = Math.exp(-u.age * 0.35);
      f.rotation.z = Math.PI / 2 + Math.sin(u.age * 14) * 0.45 * flop;
      f.rotation.x = Math.sin(u.age * 9) * 0.25 * flop;
      const s = f.position.z / this.ship.hull.halfLength;
      f.position.y = this.ship.hull.floor(s) + u.radius * 0.7 + Math.abs(Math.sin(u.age * 7)) * 0.25 * flop;
      if (u.age > 5) {
        const k = Math.max(0, 1 - (u.age - 5) / 0.6);
        f.scale.setScalar(k);
        if (k <= 0) {
          f.removeFromParent();
          this.landed.splice(i, 1);
        }
      }
    }

    // poison ticks (silent: no toast spam, the health bar shows it)
    if (this.poison > 0) {
      this.poison = Math.max(0, this.poison - dt);
      this.ship.damage(p.poisonDps * dt, 'poison', null, { silent: true });
      if (Math.random() < dt * 6) {
        const at = this.ship.body.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 5, this.ship.hull.floor(0) + 0.3, (Math.random() - 0.5) * 22));
        this.#poisonPuff(at, 1);
      }
    }
    this.shake = Math.max(0, this.shake - dt * 1.4);
  }

  /** Remove every fish (e.g. when the weather changes). */
  clear() {
    for (const f of [...this.falling, ...this.landed]) f.removeFromParent();
    this.falling.length = 0;
    this.landed.length = 0;
  }
}

export { LABEL as FISH_LABELS };
