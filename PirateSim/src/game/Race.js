import { sfx } from '../audio/Sfx.js';
import * as THREE from 'three';
import { RaceCourse, RACE } from './RaceCourse.js';
import { RacePowerUps } from './RacePowerUps.js';

const RESET_AFTER = 3;      // s off the lane / going the wrong way before we put you back
const RACE_OFF_LIMIT = 6;   // m beyond the buoy line that counts as off the track
const ORD = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] ?? 'th'}`;
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/**
 * The race mode, client side (Multiplayer owns one while a race round runs):
 *  - builds the round's course (same on every client: seeded by the start time);
 *  - holds every ship at the line through the countdown, then lets them go;
 *  - tracks our gates / laps (bots track their own), and tells the server when we finish;
 *  - works out the running order from everyone's gates passed (`rp` in their state) and
 *    distance to their next gate;
 *  - draws the race HUD: countdown, lap, place, time, the next-gate arrow and the standings.
 */
export class Race {
  constructor(mp, { startTime, laps, track }) {
    this.mp = mp;
    this.startTime = startTime;
    this.course = new RaceCourse(mp.scene, { seed: startTime / 1000, laps, track });
    this.#calm(RACE.calm); // boats, not galleons: a calmer sea for the race
    this.me = this.course.tracker();
    this.finishes = new Map();   // id -> { place, time }
    this.went = false;
    this.#hud();
    this.powerUps = new RacePowerUps(this); // orbs on the track, attacks between racers
  }

  /** Seconds since GO (negative during the countdown). */
  get clock() { return this.mp.gameTime() - RACE.countdown; }
  get started() { return this.clock >= 0; }

  /** A tracker for a bot (it reports its own finish). */
  tracker() { return this.course.tracker(); }

  /** Where we (or a bot) go back in after sinking. */
  respawnPoint(tracker) { return this.course.respawnPoint(tracker.passed); }

  onFinish({ id, place, time }) {
    this.finishes.set(id, { place, time });
    const who = id === this.mp.id ? 'You' : this.mp.nameOf(id);
    if (id === this.mp.id) sfx.play(place === 1 ? 'win' : 'chime');
    this.mp.hud.toast(`🏁 ${who} finished ${ORD(place)} - ${fmt(time)}`, 3.5);
  }

  /** Running order: [{ id, name, place?, progress }], best first. */
  standings() {
    const mp = this.mp, out = [];
    if (!mp.eliminated) out.push({ id: mp.id, name: 'You', progress: this.me.progress(mp.ship.position) });
    for (const r of mp.remotes.values()) {
      if (!r.ship.visible && !this.finishes.has(r.id)) continue;
      const passed = r.isBot ? r.race?.passed ?? 0 : r.raceProgress ?? 0;
      out.push({ id: r.id, name: r.name, progress: this.course.progressOf(passed, r.ship.position, this.finishes.has(r.id)) });
    }
    for (const o of out) o.place = this.finishes.get(o.id)?.place;
    return out.sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.progress - a.progress);
  }

  update(dt, time) {
    const { mp } = this;
    const { controller, ship } = mp;
    // hold everyone at the line until GO
    if (!this.started) {
      controller.speed = 0;
      controller.sailTarget = 0;
      controller.boost = 0;
      ship.position.x = THREE.MathUtils.clamp(ship.position.x, -60, 60);
    } else if (!this.went) {
      this.went = true;
      controller.sailTarget = 1;
      mp.hud.toast('🏁 GO!', 1.5);
    }
    // the track: islands are solid, the water beyond the marker buoys is rough (slow)
    this.course.collide(ship, controller);
    controller.trackFactor = this.course.trackFactor(ship.position) * this.powerUps.slowOf(mp.id, ship.position);
    this.#watchLane(dt);
    // our gates
    if (this.started && !mp.sinking && this.me.update(ship.position)) {
      this.myTime = this.clock;
      mp.net.send('finish', { time: +this.myTime.toFixed(2) });
    }
    this.course.update(dt, time, mp.waves, this.me.finished ? null : this.me.passed % this.course.gateCount);
    this.powerUps.update(dt, time);
    this.#draw();
  }

  /**
   * Off the lane or sailing the wrong way for RESET_AFTER seconds: put back on the course
   * (RaceCourse.resetPoint), facing the right way. A light reset - hull and cooldowns stay as they are.
   */
  #watchLane(dt) {
    const { mp, course } = this;
    const { ship, controller } = mp;
    this.warn = null;
    if (!this.started || this.me.finished || mp.sinking || !ship.visible || controller.frozen > 0) {
      this.offT = this.wrongT = 0;
      return;
    }
    const pos = ship.position;
    const off = course.offTrack(pos) > RACE_OFF_LIMIT;
    const t = course.tangents[course.nearest(pos)];
    const fwd = Math.sin(ship.rotation.y) * t.x + Math.cos(ship.rotation.y) * t.z; // 1 = along the course
    const wrong = !off && this.me.passed > 0 && fwd < -0.35;
    this.offT = off ? (this.offT ?? 0) + dt : 0;
    this.wrongT = wrong ? (this.wrongT ?? 0) + dt : 0;
    const left = RESET_AFTER - Math.max(this.offT, this.wrongT);
    if (off || wrong) this.warn = `${wrong ? '⚠ Wrong way! Turn around' : '⚠ Off the track! Back between the buoys'} · reset in ${Math.max(0, left).toFixed(1)} s`;
    if (left > 0) return;
    const sp = course.resetPoint(this.me.passed, pos);
    ship.position.set(sp.x, ship.position.y, sp.z);
    ship.rotation.y = sp.h;
    Object.assign(controller, { heading: sp.h, speed: Math.min(controller.speed, 4), yawRate: 0, rudder: 0 });
    controller.velocity.set(0, 0, 0);
    if (ship.float) ship.float.initialised = false;
    mp.effects?.splash?.(ship.position.clone(), 1.4);
    mp.hud.toast(wrong ? '↩ Turned back onto the course' : '↩ Back on the track', 1.6);
    this.offT = this.wrongT = 0;
  }

  // ------------------------------------------------------------------ HUD
  #hud() {
    const el = document.createElement('div');
    el.id = 'race-hud';
    el.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:20;pointer-events:none;'
      + 'font:600 15px Georgia,serif;color:#f3e6c4;text-shadow:0 2px 3px #000;text-align:center';
    el.innerHTML = `
      <div id="rh-count" style="font-size:72px;color:#ffd27a;line-height:1"></div>
      <div id="rh-line" style="background:rgba(20,14,8,.6);border:1px solid rgba(255,210,122,.35);border-radius:10px;padding:6px 14px;display:inline-flex;gap:16px;align-items:center">
        <span id="rh-lap"></span><span id="rh-place"></span><span id="rh-time"></span>
        <span id="rh-arrow" style="display:inline-block;font-size:22px;color:#5cffd6">▲</span><span id="rh-dist"></span>
      </div>
      <div id="rh-off" style="margin-top:6px;font-size:14px;color:#ff9a6a;visibility:hidden">⚠ Off the track - rough water slows you. Back between the buoys!</div>
      <div id="rh-board" style="margin-top:6px;font-size:13px;opacity:.9"></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.q = (id) => el.querySelector(id);
    // minimap (top left): the lane, the gates, every racer
    const map = document.createElement('canvas');
    map.id = 'race-map';
    map.width = map.height = 180;
    map.style.cssText = 'position:fixed;left:12px;top:64px;z-index:20;pointer-events:none;width:180px;height:180px;'
      + 'background:rgba(10,24,36,.55);border:1px solid rgba(255,210,122,.35);border-radius:12px';
    document.body.appendChild(map);
    this.map = map;
    const xs = this.course.path.map((p) => p.x), zs = this.course.path.map((p) => p.z);
    const pad = 46;
    const [x0, x1, z0, z1] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad];
    const s = 168 / Math.max(x1 - x0, z1 - z0);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    this.toMap = (x, z) => [90 - (x - cx) * s, 90 - (z - cz) * s]; // north (+Z) up, +X to the left like the view from behind
    this.mapScale = s;
  }

  #drawMap() {
    const { course, mp, map } = this;
    const g = map.getContext('2d');
    g.clearRect(0, 0, 180, 180);
    g.save();
    // rotate so we always sail "up" the map
    g.translate(90, 90);
    g.rotate(mp.ship.rotation.y);
    g.translate(-90, -90);
    const line = (w, col) => {
      g.beginPath();
      course.path.forEach((p, i) => { const [x, y] = this.toMap(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.closePath();
      g.lineWidth = w; g.strokeStyle = col; g.stroke();
    };
    line(60 * this.mapScale + 2, 'rgba(120,190,230,.35)');
    line(1, 'rgba(255,255,255,.35)');
    g.fillStyle = 'rgba(230,207,152,.8)';
    for (const isl of course.islands) { const [x, y] = this.toMap(isl.x, isl.z); g.beginPath(); g.arc(x, y, Math.max(1.5, isl.r * this.mapScale), 0, 7); g.fill(); }
    const next = this.me.finished ? -1 : this.me.passed % course.gateCount;
    course.points.forEach((p, k) => {
      const [x, y] = this.toMap(p.x, p.z);
      g.fillStyle = k === next ? '#5cffd6' : k === 0 ? '#ffffff' : '#ffd27a';
      g.beginPath(); g.arc(x, y, k === next ? 4.5 : 3, 0, 7); g.fill();
    });
    for (const r of mp.remotes.values()) {
      if (!r.ship.visible) continue;
      const [x, y] = this.toMap(r.ship.position.x, r.ship.position.z);
      g.fillStyle = r.color ?? '#ccc';
      g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
    }
    const [x, y] = this.toMap(mp.ship.position.x, mp.ship.position.z);
    g.fillStyle = '#ffd27a'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.stroke();
    g.restore();
  }

  #draw() {
    const { mp, course, me } = this;
    const c = this.clock;
    this.#drawMap();
    const off = this.q('#rh-off');
    off.textContent = this.warn ?? '⚠ Off the track - rough water slows you. Back between the buoys!';
    off.style.visibility = this.started && !me.finished && (this.warn || mp.controller.trackFactor < 0.95) ? 'visible' : 'hidden';
    const count = this.q('#rh-count');
    const label = c < 0 ? String(Math.ceil(-c)) : c < 1.2 ? 'GO!' : '';
    if (label !== count.textContent && label) sfx.play(label === 'GO!' ? 'go' : 'beep');
    count.textContent = label;
    const laps = course.laps, gates = course.gateCount;
    const lap = me.finished ? laps : Math.min(laps, Math.floor(Math.max(0, me.passed - 1) / gates) + 1);
    this.q('#rh-lap').textContent = me.passed === 0 ? `${course.name} · Lap 1/${laps}` : `Lap ${lap}/${laps} · Gate ${((me.passed - 1) % gates) + 1}/${gates}`;
    const st = this.standings();
    const mine = st.findIndex((o) => o.id === mp.id);
    this.q('#rh-place').textContent = mine >= 0 ? `${ORD(mine + 1)} of ${st.length}` : '';
    this.q('#rh-time').textContent = me.finished ? `Finished ${fmt(this.myTime)}` : `⏱ ${fmt(Math.max(0, c))}`;
    // arrow toward the next gate, relative to our bow
    const arrow = this.q('#rh-arrow'), dist = this.q('#rh-dist');
    if (me.finished) { arrow.style.visibility = 'hidden'; dist.textContent = '🏁'; } else {
      const g = me.next, p = mp.ship.position;
      const bearing = Math.atan2(g.x - p.x, g.z - p.z) - mp.ship.rotation.y;
      arrow.style.visibility = 'visible';
      arrow.style.transform = `rotate(${(-bearing * 180) / Math.PI}deg)`;
      dist.textContent = `${Math.round(Math.hypot(g.x - p.x, g.z - p.z))} m ${me.passed >= course.total - 1 ? '(finish)' : ''}`;
    }
    this.q('#rh-board').innerHTML = st.slice(0, 8).map((o, i) => {
      const f = this.finishes.get(o.id);
      const you = o.id === mp.id;
      return `<span style="margin:0 6px;${you ? 'color:#ffd27a' : ''}">${i + 1}. ${o.name}${f ? ` 🏁${fmt(f.time)}` : ''}</span>`;
    }).join('');
  }

  /** Scale the waves (1 = the normal sea). */
  #calm(v) {
    const { waves, storm } = this.mp;
    waves.params.calm = v;
    waves.rebuild();
    storm?.ocean?.syncWaves();
  }

  dispose() {
    this.#calm(1);
    this.powerUps.dispose();
    this.course.dispose();
    this.el.remove();
    this.map.remove();
    this.mp.controller.trackFactor = 1;
  }
}
