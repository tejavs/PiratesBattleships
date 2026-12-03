import { sfx } from '../audio/Sfx.js';
import * as THREE from 'three';
import { BowCannon } from '../ship/BowCannon.js';
import { BowBattery } from '../ship/BowBattery.js';
import { RemoteShip } from './RemoteShip.js';
import { BotShip } from './BotShip.js';
import { Race } from './Race.js';
import { WEATHER } from '../weather/presets.js';

/** Seconds between weather changes when the host picks Random weather. */
const WEATHER_SHIFT = 40;

const SEND_HZ = 15;
const RESPAWN_TIME = 6;
const DEG = Math.PI / 180;

/** Lobby options (mods) the host can change. */
export const DEFAULT_SETTINGS = {
  weather: 'thunder',     // clear | thunder | candy | fish | random (picked per round, same for everyone)
  seaBeasts: true,        // sea eels attack at random
  beastRate: 'normal',    // rare | normal | frequent
  fishRain: false,        // koi / sharks / pufferfish rain (each player's own sky)
  lightning: true,        // lightning can strike ships
  aimAssist: true,        // guns elevate/lead toward enemy ships in their arc
  cannonDamage: 6,        // % hull per enemy cannonball
  mode: 'last',           // last = last ship standing | score = first to scoreLimit sinkings | race = one-man skiff race
  laps: 2,                // race: laps of the course
  track: 'random',        // race: track layout (see TRACKS in RaceCourse.js); random = a new one each round
  lives: 1,               // last ship standing: sinkings before you're out
  scoreLimit: 5,          // first-to mode: sinkings to win (0 = endless)
  botSkill: 'normal',     // easy | normal | hard (computer-controlled ships the host adds)
  regen: 'normal',        // crew repairs: off | slow | normal | fast (passive hull regen, players + bots)
};
export const BEAST_RATES = { rare: [60, 100], normal: [30, 60], frequent: [14, 28] };

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const arr = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];

/**
 * One multiplayer ship battle: keeps remote ships in sync, shares cannon shots, works out
 * hits on our own ship, sinking + respawning, scores, and (host) the sea beasts mod.
 */
export class Multiplayer {
  constructor(ctx) {
    // ctx: scene, renderer, ship, controller, effects, fish, storm, waves, hud, net
    Object.assign(this, ctx);
    this.active = false;
    this.room = null;
    this.remotes = new Map();
    this.settings = { ...DEFAULT_SETTINGS };
    this.sendAcc = 0;
    this.sinking = null;
    this.lastAttacker = null;
    this.onRoom = null;   // (room) => void      lobby UI
    this.onEnd = null;    // (winnerId, room) => void
    this.onLeft = null;   // () => void           kicked out / disconnected
    this.#wire();
  }

  get id() { return this.net.id; }
  get isHost() { return this.room?.hostId === this.net.id; }
  player(id) { return this.room?.players.find((p) => p.id === id); }
  nameOf(id) { return this.player(id)?.name ?? 'someone'; }
  gameTime() { return (this.net.now() - this.startTime) / 1000; }

  // ------------------------------------------------------------------ network events
  #wire() {
    const n = this.net;
    n.on('room', (msg) => {
      this.room = msg;
      this.settings = { ...DEFAULT_SETTINGS, ...msg.settings };
      if (this.active) this.#syncRemotes();
      this.onRoom?.(msg);
    });
    n.on('start', (msg) => this.begin(msg));
    n.on('state', (msg) => this.#remote(msg.from)?.push(msg.s, msg.st));
    n.on('fire', (msg) => this.#remoteShot(msg));
    n.on('fx', (msg) => { // another player's Storm Leap: blast now, splash where they land
      if (msg.kind === 'pu') return this.race?.powerUps.remote(msg.from, msg.a, msg.target); // race attack
      const r = this.#remote(msg.from);
      if (r && msg.kind === 'fire' && this.fire) return this.fire.startRemote(r.ship, msg.dur, msg.from);
      if (r && msg.kind === 'sunfire' && this.sunfire) return this.sunfire.startRemote(r.ship, msg.from, msg.aim);
      if (r && msg.kind === 'aura' && this.aura) return this.aura.startRemote(r.ship, msg.from);
      if (r && msg.kind === 'blackhole' && this.blackHole) return this.blackHole.startRemote(r.ship, msg.from);
      if (r && msg.kind === 'boost' && this.boost) return this.boost.startRemote(r.ship);
      if (r && msg.kind === 'room' && this.tideGrip) return this.tideGrip.startRemote(r.ship, msg.from);
      if (r && msg.kind === 'soul' && this.soul) {
        const target = msg.target === 'monster' ? null : msg.target === this.id ? this.ship : this.remotes.get(msg.target)?.ship;
        if (msg.target !== 'monster' && !target) return;
        return this.soul.startRemote(r.ship, msg.target, target, msg.from);
      }
      if (msg.kind === 'heart' && this.heart) {
        return this.effects.fireHeart(v3(msg.p), v3(msg.d), msg.from, this.heart.params.speed, this.heart.params.range / this.heart.params.speed);
      }
      if (!r || msg.kind !== 'burst' || !this.burst) return;
      const start = new THREE.Vector3(msg.p[0], 0, msg.p[1]), dir = new THREE.Vector3(msg.d[0], 0, msg.d[1]);
      this.burst.blast(start, dir, r.ship.hull.halfLength);
      const land = start.clone().addScaledVector(dir, msg.dist);
      setTimeout(() => this.active && this.burst.landingSplash(land), msg.dur * 1000);
    });
    n.on('sunk', (msg) => {
      if (!this.active) return;
      const who = msg.id === this.id ? 'You were' : `${this.nameOf(msg.id)} was`;
      const by = msg.by && msg.by !== msg.id ? ` sunk by ${msg.by === this.id ? 'you' : this.nameOf(msg.by)}` : ' sunk';
      const out = msg.out ? ` - out! ${msg.alive} ship${msg.alive === 1 ? '' : 's'} left` : '';
      this.hud.toast(`☠ ${who}${by}${out}`, 3.5);
      if (msg.out) {
        if (msg.id === this.id) this.eliminated = true;
        const bot = this.remotes.get(msg.id);
        if (bot?.isBot) bot.eliminated = true;
      }
    });
    n.on('left', (msg) => {
      this.#dropRemote(msg.id);
      if (this.active) this.hud.toast(`${msg.name} left the battle`, 2.5);
    });
    n.on('end', (msg) => {
      if (!this.active) return;
      this.#stopBattle();
      this.onEnd?.(msg.winner, this.room);
    });
    n.on('monster', (msg) => {
      if (!this.active) return;
      const a = msg.a;
      this.fish.summonMonster({ attack: { ...a, target: v3(a.target), A: v3(a.A), side: v3(a.side) } });
      this.fish.onMessage?.('⚠ Sea beast! Steer clear of the red ring!');
    });
    n.on('monster_hit', (msg) => { if (this.isHost && this.active) this.#monsterDamage(msg.dmg, msg.from); });
    n.on('monster_health', (msg) => {
      const m = this.fish.monster;
      if (!m.active) return;
      if (msg.hp < m.health) m.hitFlash = 1;
      m.health = msg.hp;
      if (msg.dead && m.state !== 'dying') {
        m.die();
        this.hud.toast(`${msg.by === this.id ? 'You' : this.nameOf(msg.by)} slew the sea beast!`, 3);
      }
    });
    n.on('takeover', (msg) => this.#takeover(msg));
    n.on('finish', (msg) => { if (this.active) this.race?.onFinish(msg); });
    window.addEventListener('keydown', (e) => {
      if (!this.active || !this.eliminated || e.repeat || e.target instanceof HTMLInputElement) return;
      if (['KeyN', 'KeyD', 'ArrowRight'].includes(e.code)) this.spectateStep(1);
      if (['KeyA', 'ArrowLeft'].includes(e.code)) this.spectateStep(-1);
    });
    n.on('disconnected', () => {
      if (this.room) { this.leave(false); this.onLeft?.('Lost connection to the server.'); }
    });
  }

  /** A player took command of a bot (after being eliminated, with only bots left fighting). */
  #takeover(msg) {
    if (!this.active) return;
    const r = this.remotes.get(msg.bot);
    if (msg.id !== this.id) {
      this.#dropRemote(msg.bot);
      this.hud.toast(`${this.nameOf(msg.id)} took command of ${msg.name}'s ship!`, 3);
      return;
    }
    // carry on from where the bot was, with its hull
    const at = r ? { x: r.ship.position.x, z: r.ship.position.z, h: r.controller?.heading ?? r.ship.rotation.y } : null;
    const health = r?.ship.health ?? 100, speed = r?.controller?.speed ?? r?.velocity.length() ?? 0, type = r?.type;
    this.#dropRemote(msg.bot);
    if (type && this.ship.type !== type) { this.ship.setType(type); this.ship.showGhost = true; }
    this.eliminated = false;
    this.outChoice = null;
    this.respawn(at);
    this.ship.health = Math.max(1, health);
    this.controller.speed = speed;
    this.hud.toast(`⚓ You took command of ${msg.name}'s ship!`, 3);
  }

  // ------------------------------------------------------------------ spectating (after elimination)
  /** No other real player is still in the round (only bots fight on): the sunk screen offers take-over. */
  get onlyBotsLeft() {
    return !!this.room && !this.room.players.some((p) => !p.bot && !p.out && p.id !== this.id);
  }

  /** Ships still fighting that we can watch. */
  get spectateTargets() {
    return [...this.remotes.values()].filter((r) => r.ship.visible && r.sink < 1 && !this.player(r.id)?.out);
  }

  /** Switch the camera to the next (+1) or previous (-1) ship still fighting. */
  spectateStep(d = 1) {
    const list = this.spectateTargets;
    if (!list.length) return;
    const i = list.indexOf(this.spectating);
    this.#watch(list[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + list.length) % list.length]);
  }

  /** Only bots left fighting: take command of one of them. */
  takeOver(id) {
    if (this.eliminated && this.onlyBotsLeft) this.net.send('takeover', { id });
  }

  host(name, settings, ship) { this.net.send('host', { name, settings, ship }); }
  join(name, code, ship) { this.net.send('join', { name, code, ship }); }
  setShip(ship) { this.net.send('ship', { ship }); }
  updateSettings(settings) { if (this.isHost) this.net.send('settings', { settings }); }
  startBattle() { if (this.isHost) this.net.send('start'); }
  addBot(ship) { if (this.isHost) this.net.send('add_bot', { ship }); }
  removeBot(id) { if (this.isHost) this.net.send('remove_bot', { id }); }
  setBotShip(id, ship) { if (this.isHost) this.net.send('bot_ship', { id, ship }); }
  /** The host sends messages on behalf of its bots (the server checks it really is the host). */
  sendAs(id, t, data) { this.net.send(t, { ...data, as: id }); }

  /** Soul Siphon targets: enemy ships still afloat and in the round. */
  soulTargets() {
    return [...this.remotes.values()]
      .filter((r) => r.ship.visible && r.sink < 1 && !this.player(r.id)?.out && (r.ship.depth ?? 0) < 4)
      .map((r) => ({ id: r.id, ship: r.ship }));
  }

  /** Someone's Soul Siphon tore life out of `targetId`: our own ship, or (host) one of our bots. */
  applySoul(targetId, ownerId) {
    if (!this.active || targetId === ownerId) return;
    const amount = this.soul?.params.steal ?? 5;
    if (targetId === this.id) {
      if (this.sinking || this.ship.health <= 0) return;
      this.lastAttacker = ownerId;
      this.ship.damage(amount, 'soul', this.ship.position.clone().setY(6));
      return;
    }
    const r = this.remotes.get(targetId);
    if (r?.isBot) r.damage(amount, 'soul', r.ship.position.clone().setY(6), ownerId);
  }

  // ------------------------------------------------------------------ bots (host only)
  get bots() { return [...this.remotes.values()].filter((r) => r.isBot); }

  /** Ships a bot can fight: us (the host) and every other ship that is afloat. */
  enemiesOf(bot) {
    const out = [];
    const ship = this.ship;
    if (!this.sinking && ship.visible && (ship.depth ?? 0) < 4) out.push({ id: this.id, pos: ship.position, vel: this.controller.velocity });
    for (const r of this.remotes.values()) {
      if (r === bot || !r.ship.visible || r.sink > 1 || (r.ship.depth ?? 0) > 4) continue;
      out.push({ id: r.id, pos: r.ship.position, vel: r.velocity });
    }
    return out;
  }

  /** A bot's gun aim: the sea beast first, else the nearest enemy in the arc (lead + skill scatter). */
  botAim(bot, from, dir) {
    const beast = this.fish.aimPoint(from, dir);
    if (beast) return beast;
    let best = null, bestD = 220;
    const to = new THREE.Vector3();
    for (const e of this.enemiesOf(bot)) {
      to.subVectors(e.pos, from);
      to.y = 0;
      const d = to.length();
      if (d < bestD && to.dot(dir) / d > 0.55) {
        bestD = d;
        best = e.pos.clone().addScaledVector(e.vel, d / 75);
        best.y = 2.6;
      }
    }
    if (best) {
      const sc = bot.skill.scatter * bestD;
      best.x += (Math.random() - 0.5) * 2 * sc;
      best.z += (Math.random() - 0.5) * 2 * sc;
      best.y += (Math.random() - 0.5) * sc * 0.5;
    }
    return best;
  }

  // ------------------------------------------------------------------ battle lifecycle
  /** Ships still in the round (last ship standing). */
  get aliveCount() { return this.room?.players.filter((p) => !p.out).length ?? 0; }
  get lastStanding() { return this.settings.mode === 'last'; }

  begin({ startTime, settings, spawns, spectate = false }) {
    const { storm, fish, controller, effects, ship } = this;
    if (this.active) this.#stopBattle(); // "play again" restarts a running round: fresh ships for everyone
    // sail the ship the room has us on (a take-over may have swapped it last round)
    const mine = this.player(this.id)?.ship;
    if (mine && ship.type !== mine) { ship.setType(mine); ship.showGhost = true; }
    this.outChoice = null;
    this.active = true;
    this.startTime = startTime;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    const s = this.settings;
    // race: build the course (before the bots are made: they take trackers from it)
    this.race?.dispose();
    this.race = s.mode === 'race' ? new Race(this, { startTime, laps: Number(s.laps) || 2, track: s.track }) : null;

    // world rules from the host's mods
    // 'random': the weather is re-rolled every WEATHER_SHIFT s; every client derives the same
    // sequence from the round's server start time, so everyone (late joiners too) sees the same sky
    this.weatherSpell = -1;
    this.weather = null;
    this.#updateWeather(false);
    fish.setActive(!!s.fishRain, 1);
    fish.params.monster = false; // the host schedules sea beasts for everyone
    fish.clear();
    if (fish.monster.active) fish.monster.flee();
    fish.localOwner = this.id;
    this.spawns = spawns ?? {};
    const botTargets = () => (this.isHost ? this.bots : []);
    for (const sp of [this.fire, this.sunfire, this.aura, this.blackHole, this.tideGrip]) if (sp) { sp.extraTargets = botTargets; sp.localId = this.id; }
    fish.networkHit = (dmg) => (this.isHost ? this.#monsterDamage(dmg, this.id) : this.net.send('monster_hit', { to: 'host', dmg }));
    fish.onMonsterSpawn = (args) => this.net.send('monster', {
      a: { ...args, target: arr(args.target), A: arr(args.A), side: arr(args.side) },
    });
    this.beastTimer = this.#beastDelay();

    controller.owner = this.id;
    controller.allowRepair = false;
    controller.onShot = (side, i, pos, dir, carrier, kind) => this.net.send('fire', { side, i, p: arr(pos), d: arr(dir), v: arr(carrier), kind });
    this.freeAim = controller.aimAt;
    controller.aimAt = (from, dir) => this.#aim(from, dir);
    effects.ballHit = (b) => this.#ballHit(b);
    effects.onBigImpact = (p, b) => this.#bigSplash(p, b);

    this.eliminated = false;
    this.spectating = null;
    this.#syncRemotes();
    this.respawn(spawns?.[this.id]);
    if (this.race) this.rig?.reset(); // camera in close behind the little skiff
    if (spectate) { // joined a round that's already running: watch until the next one
      this.eliminated = true;
      this.sinking = { t: 99 };
      ship.visible = false;
      controller.setEnabled(false);
    }
  }

  /** Out of the round: follow a ship that's still fighting (N = next ship). */
  #spectate(next = false) {
    const alive = this.spectateTargets;
    if (!alive.length) return;
    let i = alive.indexOf(this.spectating);
    if (i < 0 || next) i = (i + 1) % alive.length;
    this.#watch(alive[i]);
  }

  #watch(r) {
    if (!r || r === this.spectating) return;
    this.spectating = r;
    if (this.rig) { this.rig.setMode('follow'); this.rig.target = r.ship; this.rig.reset(); }
  }

  /** Back to following our own ship. */
  #unspectate() {
    this.spectating = null;
    if (this.rig && this.rig.target !== this.ship) { this.rig.target = this.ship; this.rig.reset(); }
  }

  /** Back in the lobby (battle over) - keeps the room. */
  #stopBattle() {
    this.active = false;
    this.race?.dispose();
    this.race = null;
    this.#unspectate();
    this.eliminated = false;
    this.outChoice = null;
    this.ship.visible = true;
    for (const id of [...this.remotes.keys()]) this.#dropRemote(id);
    const { controller, effects, fish, hud } = this;
    controller.onShot = null;
    controller.aimAt = this.freeAim;
    controller.owner = 'local';
    controller.allowRepair = true;
    effects.ballHit = null;
    effects.onBigImpact = null;
    for (const sp of [this.fire, this.sunfire, this.aura, this.blackHole, this.tideGrip]) if (sp) sp.extraTargets = null;
    fish.networkHit = null;
    fish.onMonsterSpawn = null;
    fish.localOwner = 'local';
    fish.setActive(false);
    if (fish.monster.active) fish.monster.flee();
    hud.wreckText = null;
    this.ship.sink = 0;
    this.sinking = null;
  }

  /** Leave the room entirely. */
  leave(tellServer = true) {
    if (tellServer) this.net.send('leave');
    if (this.active) this.#stopBattle();
    this.room = null;
  }

  respawn(sp) {
    const { ship, controller } = this;
    this.#unspectate();
    ship.visible = true;
    if (!sp && this.race) sp = this.race.respawnPoint(this.race.me); // a race: back in at the last gate
    if (!sp) {
      const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 120;
      sp = { x: Math.cos(a) * r, z: Math.sin(a) * r, h: Math.random() * Math.PI * 2 };
    }
    ship.position.set(sp.x, 0, sp.z);
    ship.rotation.y = sp.h;
    const sail = this.race?.started ? 1 : 0.5;
    Object.assign(controller, { heading: sp.h, speed: 0, yawRate: 0, rudder: 0, sail, sailTarget: sail, depth: 0, depthTarget: 0 });
    ship.depth = 0;
    ship.divePitch = 0;
    this.burst?.reset();
    this.fire?.reset();
    this.heart?.reset();
    this.sunfire?.reset();
    this.aura?.reset();
    this.blackHole?.reset();
    this.tideGrip?.reset();
    this.soul?.reset();
    this.bow?.reset();
    this.battery?.reset();
    this.boost?.reset();
    this.controller.frozen = 0;
    this.ship.setPetrified(false);
    if (this.burst) this.burst.cooldownLeft = 0;
    controller.reload.port = controller.reload.starboard = 0;
    controller.velocity.set(0, 0, 0);
    ship.repair();
    ship.sink = 0;
    ship.float.initialised = false;
    controller.setEnabled(true);
    this.fish.curePoison();
    this.hud.wreckText = null;
    this.sinking = null;
    this.lastAttacker = null;
  }

  // ------------------------------------------------------------------ remote ships
  #syncRemotes() {
    if (!this.room) return;
    const ids = new Set(this.room.players.map((p) => p.id));
    for (const p of this.room.players) {
      if (p.id === this.id) continue;
      const r = this.remotes.get(p.id);
      const wantBot = !!p.bot && this.isHost;
      if (r && !!r.isBot !== wantBot) { // hosting changed hands: take over / hand back the bot
        const at = r.ship.visible ? { x: r.ship.position.x, z: r.ship.position.z, h: r.ship.rotation.y } : null;
        this.#dropRemote(p.id);
        this.remotes.set(p.id, this.#newRemote(p, at));
      } else if (!r) this.remotes.set(p.id, this.#newRemote(p));
      else r.setPlayer(p);
    }
    for (const id of [...this.remotes.keys()]) if (!ids.has(id)) this.#dropRemote(id);
  }

  #remote(id) {
    if (!this.active || id === this.id) return null;
    if (!this.remotes.has(id)) {
      const p = this.player(id);
      if (!p) return null;
      this.remotes.set(id, this.#newRemote(p));
    }
    return this.remotes.get(id);
  }

  #newRemote(p, at = null) {
    if (p.bot && this.isHost) return new BotShip(this.renderer, this.scene, p, this, at ?? this.spawns?.[p.id]);
    const r = new RemoteShip(this.renderer, this.scene, p);
    r.bubbles = (pos, depth) => this.effects.bubbles(pos, depth); // a submerged enemy only shows bubbles
    return r;
  }

  #dropRemote(id) {
    const r = this.remotes.get(id);
    if (r) { r.dispose(this.scene); this.remotes.delete(id); }
  }

  #remoteShot(msg) {
    const r = this.#remote(msg.from);
    if (!r) return;
    const cannon = r.ship.parts.cannons[msg.side]?.[msg.i];
    if (cannon) cannon.userData.recoil = 1;
    const pos = v3(msg.p), dir = v3(msg.d), carrier = v3(msg.v);
    if (msg.kind === 'torpedo') return this.effects.fireTorpedo(pos, dir, msg.from);
    if (msg.kind === 'big') return BowCannon.shoot(this.effects, r.ship, pos, dir, carrier, msg.from);
    if (msg.kind === 'battery') return BowBattery.shoot(this.effects, r.ship, msg.i, pos, dir, carrier, msg.from);
    this.effects.muzzleBlast(pos, dir, carrier);
    this.effects.fireBall(pos, dir, carrier, 75, msg.from);
  }

  // ------------------------------------------------------------------ combat
  /** Is world point p inside `ship`'s hull? */
  #inside(ship, p) {
    if (!ship.visible) return false;
    const hull = ship.hull;
    const l = ship.body.worldToLocal(p.clone());
    const s = l.z / hull.halfLength;
    const cs = THREE.MathUtils.clamp(s, -1, 1);
    if (Math.abs(s) > 1.02 || l.y < -1.5 || l.y > hull.gunwale(cs) + 0.9) return false;
    return Math.abs(l.x) < hull.halfWidth(cs, Math.max(l.y, 0)) + 0.3;
  }

  /** Damage multiplier / toast cause for a projectile (x cannonDamage). */
  static ballMul(b) { return b.torpedo ? 2.5 : b.big ? 5 : b.heavy ? 2 : 1; }
  static ballCause(b) { return b.torpedo ? 'torpedo' : b.big ? 'bowcannon' : b.heavy ? 'battery' : 'cannon'; }

  #ballHit(b) {
    const p = b.mesh.position;
    if (b.owner !== this.id && !this.sinking && this.#inside(this.ship, p)) {
      if (b.heart) { // Love Beam: no damage, but we're stone for a few seconds
        this.controller.petrify(this.heart?.params.petrifyTime ?? 3);
        this.hud.toast(`\u{1F497} Petrified by ${this.nameOf(b.owner)}!`, 2.5);
        return true;
      }
      this.lastAttacker = b.owner;
      b.hitUs = true;
      this.ship.damage(this.settings.cannonDamage * Multiplayer.ballMul(b), Multiplayer.ballCause(b), p.clone());
      this.#sparks(p);
      return true;
    }
    for (const r of this.remotes.values()) {
      if (r.id !== b.owner && r.sink < 2 && this.#inside(r.ship, p)) {
        if (r.isBot) { // the host decides what happens to its bots
          (b.hitIds ??= new Set()).add(r.id);
          if (b.heart) r.petrify(this.heart?.params.petrifyTime ?? 3);
          else {
            r.damage(this.settings.cannonDamage * Multiplayer.ballMul(b), Multiplayer.ballCause(b), p.clone(), b.owner);
          }
        }
        if (b.heart) return true; // they report being stone in their state
        this.#sparks(p);
        return true;
      }
    }
    return false;
  }

  /** Is p within `r` metres of `ship`'s hull line (water level)? */
  #near(ship, p, r) {
    const L = ship.hull.halfLength;
    const f = new THREE.Vector3(Math.sin(ship.rotation.y), 0, Math.cos(ship.rotation.y));
    return [-0.8, -0.4, 0, 0.4, 0.8].some((k) => ship.position.clone().addScaledVector(f, k * L).distanceTo(p.clone().setY(0)) < r);
  }

  /** A bow-cannon ball exploding near our ship (not a direct hit) still hurts. */
  #bigSplash(p, b) {
    for (const r of this.bots) { // host: the blast reaches bots too
      if (r.id === b.owner || b.hitIds?.has(r.id) || r.sink > 1 || !this.#near(r.ship, p, 14)) continue;
      r.damage(this.settings.cannonDamage * 2, 'bowcannon', p.clone(), b.owner);
    }
    if (b.owner === this.id || b.hitUs || this.sinking || !this.ship.visible || (this.ship.depth ?? 0) > 4) return;
    if (!this.#near(this.ship, p, 14)) return;
    this.lastAttacker = b.owner;
    this.ship.damage(this.settings.cannonDamage * 2, 'bowcannon', p.clone());
  }

  #sparks(at) {
    for (let i = 0; i < 14; i++) {
      this.effects.spawn({
        pos: at, vel: new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(9),
        life: 0.6 + Math.random() * 0.5, size0: 0.5, size1: 1.6, color: i % 2 ? 0x8a5a30 : 0xffc070,
        gravity: 9.8, drag: 0.5, texture: i % 2 ? undefined : this.effects.tex.flash, additive: i % 2 === 0,
      });
    }
    this.effects.spawn({ pos: at, vel: new THREE.Vector3(0, 1.5, 0), life: 2, size0: 1.5, size1: 5, color: 0x55504a, opacity: 0.7, drag: 1, windFactor: 1 });
  }

  /** Aim assist: the sea beast first, then the nearest enemy ship in the arc (with lead). */
  #aim(from, dir) {
    const beast = this.fish.aimPoint(from, dir);
    if (beast) return beast;
    if (!this.settings.aimAssist) return null;
    let best = null, bestD = 190;
    const to = new THREE.Vector3();
    for (const r of this.remotes.values()) {
      if (!r.ship.visible || r.sink > 1) continue;
      to.subVectors(r.ship.position, from);
      to.y = 0;
      const d = to.length();
      if (d < bestD && to.dot(dir) / d > 0.55) {
        bestD = d;
        best = r.ship.position.clone().addScaledVector(r.velocity, d / 75);
        best.y = r.ship.body.position.y + 2.2; // upper hull (clears the wave crests in between)
      }
    }
    return best;
  }

  #monsterDamage(dmg, by) {
    const m = this.fish.monster;
    if (!m.active || m.dead) return;
    const killed = m.damage(dmg);
    this.net.send('monster_health', { hp: m.health, dead: killed, by });
    if (killed) this.hud.toast(`${by === this.id ? 'You' : this.nameOf(by)} slew the sea beast!`, 3);
  }

  #beastDelay() {
    const [a, b] = BEAST_RATES[this.settings.beastRate] ?? BEAST_RATES.normal;
    return a + Math.random() * (b - a);
  }

  // ------------------------------------------------------------------ per frame
  /** Weather for spell k of a random-weather round: never the same twice in a row. */
  #weatherFor(k) {
    const names = Object.keys(WEATHER);
    const h = (n) => { let x = (Math.floor(this.startTime / 1000) ^ (n * 2654435761)) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0; };
    let i = h(0) % names.length;
    for (let j = 1; j <= k; j++) i = (i + 1 + (h(j) % (names.length - 1))) % names.length;
    return names[i];
  }

  /** Apply the round's weather (fixed, or the current random spell). */
  #updateWeather(announce = true) {
    const s = this.settings, random = s.weather === 'random' || !WEATHER[s.weather];
    const k = random ? Math.max(0, Math.floor(this.gameTime() / WEATHER_SHIFT)) : 0;
    if (k === this.weatherSpell) return;
    this.weatherSpell = k;
    const weather = random ? this.#weatherFor(k) : s.weather;
    if (weather === this.weather) return;
    this.weather = weather;
    this.storm.setPreset(weather);
    this.storm.params.strikesPerMinute = s.lightning ? WEATHER[weather].lightningPerMinute : 0;
    if (announce) this.hud.toast(`🌦 The weather turns: ${WEATHER[weather].label}`, 3);
  }

  update(dt, time) {
    if (!this.active) return;
    if (this.settings.weather === 'random') this.#updateWeather();
    const { ship, controller, waves } = this;
    this.race?.update(dt, time);

    // other ships
    const wind = controller.windVector();
    const windLocal = (h) => Math.atan2(wind.x, wind.z) - h;
    const now = this.net.now();
    for (const r of this.remotes.values()) r.update(dt, time, waves, now, windLocal);

    // our state, ~15 times a second
    this.sendAcc += dt;
    if (this.sendAcc >= 1 / SEND_HZ) {
      this.sendAcc = 0;
      this.net.send('state', {
        s: {
          x: +ship.position.x.toFixed(2), z: +ship.position.z.toFixed(2), h: +ship.rotation.y.toFixed(3),
          sail: +controller.sail.toFixed(2), rud: +(controller.rudder * DEG).toFixed(3),
          brace: +(controller.brace ?? 0).toFixed(3), heel: +ship.heel.toFixed(3),
          hp: +ship.health.toFixed(1), sink: +(ship.sink ?? 0).toFixed(2),
          dp: +(ship.depth ?? 0).toFixed(2), dpp: +(ship.divePitch ?? 0).toFixed(3), air: +(ship.air ?? 0).toFixed(2),
          pt: controller.frozen > 0 && controller.frozenBy !== 'aura' && controller.frozenBy !== 'pu' ? 1 : 0,
          hk: controller.frozen > 0 && controller.frozenBy === 'aura' ? 1 : 0,
          ...(this.race && { rp: this.race.me.passed }),
        },
      });
    }

    // sinking + respawn
    if (!this.sinking && ship.health <= 0) {
      this.sinking = { t: 0 };
      sfx.play('sink');
      controller.setEnabled(false);
      controller.sailTarget = 0;
      this.net.send('sunk', { by: this.lastAttacker });
    }
    if (this.sinking) {
      const sk = this.sinking;
      sk.t += dt;
      ship.sink = Math.min(16, sk.t * sk.t * 0.9);
      const by = this.lastAttacker ? ` by ${this.nameOf(this.lastAttacker)}` : '';
      if (this.eliminated) { // out of the round: watch the others fight it out
        if (sk.t > 3) {
          ship.visible = false;
          if (!this.spectating) this.#spectate();
          // solo vs bots: ask what to do (spectate / take over a bot / play again); else just watch
          this.outChoice ??= this.onlyBotsLeft ? 'choose' : 'spectate';
          this.hud.wreckText = ''; // the spectate bar / sunk screen takes over ('' also hides "press Enter to repair")
        } else {
          const left = this.aliveCount;
          this.hud.wreckText = `Eliminated${by}!<small>${left} ship${left === 1 ? '' : 's'} still fighting</small>`;
        }
      } else {
        const lives = this.lastStanding ? Math.max(0, (this.settings.lives ?? 1) - (this.player(this.id)?.deaths ?? 0)) : null;
        const lifeTxt = lives != null ? ` · ${lives} ${lives === 1 ? 'life' : 'lives'} left` : '';
        this.hud.wreckText = `Sunk${by}!<small>Respawning in ${Math.max(0, Math.ceil(RESPAWN_TIME - sk.t))}…${lifeTxt}</small>`;
        if (sk.t >= RESPAWN_TIME) this.respawn();
      }
    }
    if (this.spectating && (this.spectating.sink > 1 || this.player(this.spectating.id)?.out)) this.#spectate(true);

    // host: sea beasts attack a random ship now and then
    if (this.isHost && this.settings.seaBeasts && !this.race && !this.fish.monster.active) {
      this.beastTimer -= dt;
      if (this.beastTimer <= 0) {
        const targets = [...(this.eliminated ? [] : [{ pos: ship.position, vel: controller.velocity }]),
          ...[...this.remotes.values()].filter((r) => r.ship.visible && r.sink < 1).map((r) => ({ pos: r.ship.position, vel: r.velocity }))];
        const t = targets[Math.floor(Math.random() * targets.length)];
        if (t) this.fish.summonMonster({ near: t.pos, velocity: t.vel });
        this.fish.onMessage?.('⚠ Sea beast! Steer clear of the red ring!');
        this.beastTimer = this.#beastDelay();
      }
    }
  }
}
