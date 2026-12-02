import * as THREE from 'three';
import { RemoteShip } from './RemoteShip.js';
import { ShipController } from '../ship/ShipController.js';
import { CrewRepair } from '../ship/CrewRepair.js';

const DEG = Math.PI / 180;
const SEND_HZ = 15;
const RESPAWN_TIME = 6;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** How good the bots are (lobby mod "Bot skill"). */
export const BOT_SKILL = {
  // pace / boost: race mode (speed factor, chance to fire the flame boost when it's ready)
  easy:   { think: 0.8,  scatter: 0.07, range: 130, reload: 1.6, arc: 22, pace: 0.86, boost: 0.25 },
  normal: { think: 0.45, scatter: 0.035, range: 165, reload: 1.15, arc: 30, pace: 0.94, boost: 0.5 },
  hard:   { think: 0.25, scatter: 0.012, range: 200, reload: 1.0, arc: 36, pace: 1.0, boost: 0.9 },
};

/**
 * A computer-controlled ship, simulated by the room's host. It is a RemoteShip (same name tag,
 * same place in Multiplayer.remotes) but driven by a ShipController + a small AI instead of
 * network states: it closes in on the nearest enemy, turns broadside, fires with lead, avoids
 * sailing into the wind and the edge of the sea, and sinks + respawns like a player. The host
 * broadcasts its state and shots "as" the bot, so everyone else just sees another ship.
 */
export class BotShip extends RemoteShip {
  constructor(renderer, scene, player, mp, spawn) {
    super(renderer, scene, player);
    this.isBot = true;
    this.mp = mp;
    const c = new ShipController(this.ship, mp.waves, mp.effects, null, { ai: true });
    c.owner = player.id;
    c.aimAt = (from, dir) => mp.botAim(this, from, dir);
    c.onShot = (side, i, pos, dir, carrier, kind) => mp.sendAs(this.id, 'fire', {
      side, i, p: arr(pos), d: arr(dir), v: arr(carrier), kind,
    });
    this.controller = c;
    this.repair = new CrewRepair({ ship: this.ship, effects: mp.effects });
    this.repair.rate = () => mp.settings.regen ?? 'normal';
    this.sendAcc = Math.random() / SEND_HZ;
    this.thinkT = 0;
    this.wander = Math.random() * Math.PI * 2;
    this.lastAttacker = null;
    this.sinking = null;
    this.race = mp.race?.tracker() ?? null; // race mode: its own gates / laps
    this.boostCd = 2 + Math.random() * 4;
    this.respawn(spawn);
  }

  get skill() {
    return BOT_SKILL[this.mp.settings.botSkill] ?? BOT_SKILL.normal;
  }

  /** Bots ignore network states (the host is the one driving them). */
  push() {}

  respawn(sp) {
    if (!sp && this.race && this.mp.race) sp = this.mp.race.respawnPoint(this.race);
    if (!sp) {
      const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 120;
      sp = { x: Math.cos(a) * r, z: Math.sin(a) * r, h: Math.random() * Math.PI * 2 };
    }
    const { ship, controller: c } = this;
    ship.position.set(sp.x, 0, sp.z);
    ship.rotation.y = sp.h;
    Object.assign(c, { heading: sp.h, speed: 0, yawRate: 0, rudder: 0, sail: 0.5, sailTarget: 1, depth: 0, depthTarget: 0, frozen: 0 });
    c.velocity.set(0, 0, 0);
    c.reload.port = c.reload.starboard = 1 + Math.random() * 2;
    c.keys.clear();
    c.setEnabled(true);
    ship.setPetrified(false);
    ship.repair();
    ship.sink = 0;
    ship.depth = 0;
    ship.air = 0;
    ship.float.initialised = false;
    ship.visible = true;
    this.sink = 0;
    this.health = 100;
    this.sinking = null;
    this.lastAttacker = null;
    this.repair?.reset();
    this.refreshTag();
  }

  /** Something hit the bot (host-side hit tests). owner: who fired. */
  damage(amount, cause, point, owner) {
    if (this.sinking) return;
    if (owner != null && owner !== this.id) this.lastAttacker = owner;
    this.ship.damage(amount, cause, point, { silent: true });
  }

  petrify(sec) {
    this.controller.petrify(sec);
  }

  stun(sec) {
    this.controller.stun(sec);
  }

  get auraStunned() {
    return this.controller.frozen > 0 && this.controller.frozenBy === 'aura';
  }

  // ------------------------------------------------------------------ AI
  /** Race: follow the lane (a point ahead down the track, the gate itself once it's close), boost on the straights. */
  #thinkRace() {
    const { ship, controller: c } = this;
    const pos = ship.position, course = this.mp.race.course;
    const sk = this.skill;
    const lane = (this.id % 3 - 1) * 9; // spread the pack across the lane
    const g = course.aimPoint(pos, this.race.passed, 55, lane);
    this.desired = Math.atan2(g.x - pos.x, g.z - pos.z);
    c.sailTarget = 1;
    const err = Math.abs(wrap(this.desired - c.heading));
    const ahead = course.aimPoint(pos, this.race.passed, 140, 0); // a straight: the lane far ahead is still dead ahead
    const straight = Math.abs(wrap(Math.atan2(ahead.x - pos.x, ahead.z - pos.z) - c.heading)) < 0.2;
    if (this.boostCd <= 0 && err < 0.25 && straight && Math.random() < sk.boost) {
      c.boost = 1;
      c.boostTime = 3;
      this.boostCd = 9 + Math.random() * 4;
      this.mp.sendAs(this.id, 'fx', { kind: 'boost' });
    }
  }

  #think() {
    const { ship, controller: c, mp } = this;
    const sk = this.skill;
    if (this.race) return this.#thinkRace();
    const pos = ship.position, h = c.heading;
    const sub = !!ship.def?.submarine;
    // nearest enemy
    let target = null, best = Infinity;
    for (const e of mp.enemiesOf(this)) {
      const d = e.pos.distanceTo(pos);
      if (d < best) { best = d; target = e; }
    }
    let desired;
    const d = best;
    if (target && d < 600) {
      const b = Math.atan2(target.pos.x - pos.x, target.pos.z - pos.z);
      if (sub) desired = b;                                       // torpedoes: point the bow at them
      else if (d > sk.range) desired = b + (this.id % 2 ? 0.45 : -0.45); // close in at an angle
      else if (d < 45) desired = b + Math.PI + (this.id % 2 ? 0.6 : -0.6); // too close: break away
      else { // broadside on: whichever beam needs less turning
        const a1 = b + Math.PI / 2, a2 = b - Math.PI / 2;
        desired = Math.abs(wrap(a1 - h)) < Math.abs(wrap(a2 - h)) ? a1 : a2;
      }
      c.sailTarget = d < sk.range ? 0.5 : 1;
      // fire when the target sits in a broadside arc (subs: dead ahead)
      const rel = wrap(b - h);
      const arc = sk.arc * DEG;
      if (d < sk.range * 1.15 && c.frozen <= 0) {
        if (sub) {
          if (Math.abs(rel) < 14 * DEG) c.fire(Math.random() < 0.5 ? 'port' : 'starboard');
        } else {
          if (Math.abs(wrap(rel - Math.PI / 2)) < arc) c.fire('port');
          if (Math.abs(wrap(rel + Math.PI / 2)) < arc) c.fire('starboard');
        }
      }
    } else { // nobody around: cruise round the middle of the sea
      this.wander += (Math.random() - 0.5) * 0.6;
      desired = this.wander;
      c.sailTarget = 0.5;
    }
    // stay inside the arena
    const r = Math.hypot(pos.x, pos.z);
    if (r > 480) desired = Math.atan2(-pos.x, -pos.z);
    // can't sail into the wind: take the nearer close-hauled tack
    if (!sub) {
      const w = c.windVector();
      const upwind = Math.atan2(-w.x, -w.z);
      const off = wrap(desired - upwind);
      if (Math.abs(off) < 48 * DEG) desired = upwind + (off >= 0 ? 52 : -52) * DEG;
    }
    this.desired = desired;
  }

  // ------------------------------------------------------------------ per frame
  update(dt, time, waves) {
    const { ship, controller: c, mp } = this;
    c.params.speedFactor = mp.controller.params.speedFactor; // weather (cotton candy slime)
    c.params.reloadTime = mp.controller.params.reloadTime * this.skill.reload; // slower reloads on easy
    if (this.race) {
      this.boostCd -= dt;
      c.params.speedFactor *= this.skill.pace ?? 1; // race: easy bots are a touch slower
      const course = mp.race?.course;
      if (course) { course.collide(ship, c); c.trackFactor = course.trackFactor(ship.position) * (mp.race.powerUps?.slowOf(this.id, ship.position) ?? 1); }
      if (!mp.race?.started) { c.speed = 0; c.sailTarget = 0; c.boost = 0; this.desired = c.heading; }
      else if (!this.sinking && this.race.update(ship.position)) {
        mp.sendAs(this.id, 'finish', { time: +mp.race.clock.toFixed(2) });
      }
    }
    if (!this.sinking && (!this.race || mp.race?.started)) {
      this.thinkT -= dt;
      if (this.thinkT <= 0) {
        this.thinkT = this.skill.think * (0.7 + Math.random() * 0.6);
        this.#think();
      }
      // steer toward the desired heading
      c.keys.delete('left'); c.keys.delete('right');
      const err = wrap((this.desired ?? c.heading) - c.heading);
      if (err > 0.06) c.keys.add('left');
      else if (err < -0.06) c.keys.add('right');
    }
    c.update(dt);
    if (!this.sinking) this.repair.update(dt);
    ship.update(dt, time, waves);
    this.velocity.copy(c.velocity);

    // sinking + respawn
    if (!this.sinking && ship.health <= 0) {
      this.sinking = { t: 0 };
      c.setEnabled(false);
      c.sailTarget = 0;
      mp.sendAs(this.id, 'sunk', { by: this.lastAttacker });
    }
    if (this.sinking) {
      const sk = this.sinking;
      sk.t += dt;
      ship.sink = Math.min(16, sk.t * sk.t * 0.9);
      if (this.eliminated) { if (sk.t > 3) ship.visible = false; } // out of the round
      else if (sk.t >= RESPAWN_TIME) this.respawn();
    }
    this.sink = ship.sink ?? 0;
    if (Math.abs(ship.health - this.health) > 0.5) { this.health = ship.health; this.refreshTag(); }
    this.tag.visible = this.sink < 2 && (ship.depth ?? 0) < 4;

    // broadcast like a player, ~15 times a second
    this.sendAcc += dt;
    if (this.sendAcc >= 1 / SEND_HZ) {
      this.sendAcc = 0;
      mp.sendAs(this.id, 'state', {
        s: {
          x: +ship.position.x.toFixed(2), z: +ship.position.z.toFixed(2), h: +ship.rotation.y.toFixed(3),
          sail: +c.sail.toFixed(2), rud: +(c.rudder * DEG).toFixed(3), brace: +(c.brace ?? 0).toFixed(3),
          heel: +ship.heel.toFixed(3), hp: +ship.health.toFixed(1), sink: +(ship.sink ?? 0).toFixed(2),
          dp: +(ship.depth ?? 0).toFixed(2), dpp: +(ship.divePitch ?? 0).toFixed(3), air: +(ship.air ?? 0).toFixed(2),
          pt: c.frozen > 0 && c.frozenBy !== 'aura' && c.frozenBy !== 'pu' ? 1 : 0, hk: c.frozen > 0 && c.frozenBy === 'aura' ? 1 : 0,
          ...(this.race && { rp: this.race.passed }),
        },
      });
    }
  }
}

const arr = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
