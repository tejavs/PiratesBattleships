import * as THREE from 'three';

/** Race tuning. */
export const RACE = {
  gates: 8,          // gates per lap (gate 0 = start/finish line)
  width: 60,         // m, the lane between the two lines of marker buoys
  passRadius: 30,    // m from a gate's centre that counts as through it (= half the lane)
  countdown: 5,      // s from the round start until GO
  finishGrace: 60,   // s the others get after the winner crosses (server)
  offTrackSlow: 0.55,// speed factor out in the rough water beyond the marker buoys
  markerStep: 11,    // m between lane marker buoys
  calm: 0.5,         // the sea during a race (WaveField.params.calm): smaller, shorter waves for little boats
};

/**
 * Track layouts. A track is a closed loop drawn in polar form round a centre: radius(phi) =
 * `radius` x shape(phi). Only cos terms, so every track starts at the origin heading +Z (the
 * start grid sits behind the line). Shapes are kept gentle enough that the 60 m lane never folds.
 */
export const TRACKS = {
  lagoon:  { name: 'Lagoon Oval',        radius: 240, shape: (f) => 1 + 0.3 * Math.cos(2 * f) },
  clover:  { name: 'Three-Leaf Clover',  radius: 215, shape: (f) => 0.9 + 0.2 * Math.cos(3 * f) },
  serpent: { name: 'Serpent Coast',      radius: 250, shape: (f) => 1 + 0.18 * Math.cos(2 * f) + 0.05 * Math.cos(4 * f) },
  crown:   { name: 'Crown Reef',         radius: 235, shape: (f) => 0.95 + 0.12 * Math.cos(4 * f) },
};

/** Small seeded PRNG so every client builds the same course from the round's start time. */
function rng(seed) {
  let x = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  return () => {
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
}

/** A random (seeded) layout: a few cos harmonics, checked so the lane never gets too tight. */
function randomTrack(r) {
  for (let tries = 0; tries < 30; tries++) {
    const a2 = (r() - 0.4) * 0.6, a3 = (r() - 0.5) * 0.36, a4 = (r() - 0.5) * 0.16;
    const radius = 210 + r() * 50;
    const shape = (f) => 1 + a2 * Math.cos(2 * f) + a3 * Math.cos(3 * f) + a4 * Math.cos(4 * f);
    if (minBend({ radius, shape }) > 55) return { name: 'Uncharted Waters', radius, shape };
  }
  return TRACKS.lagoon;
}

/** Tightest radius of curvature of a polar track (m). */
function minBend({ radius, shape }) {
  let min = Infinity;
  const h = 1e-3;
  for (let i = 0; i < 720; i++) {
    const f = (i / 720) * Math.PI * 2;
    const r = radius * shape(f);
    if (r < 90) return 0;
    const r1 = radius * (shape(f + h) - shape(f - h)) / (2 * h);
    const r2 = radius * (shape(f + h) - 2 * shape(f) + shape(f - h)) / (h * h);
    min = Math.min(min, Math.pow(r * r + r1 * r1, 1.5) / Math.abs(r * r + 2 * r1 * r1 - r * r2));
  }
  return min;
}

/**
 * A race track on the open sea: a closed lane marked by two lines of buoys, 8 arch gates along it
 * (gate 0 = the start/finish line at the origin, facing +Z), and islands in and around the loop.
 * The same on every client: named tracks are fixed, 'random' is seeded from the round's start time.
 *
 * Gameplay helpers: tracker() (gates / laps for one racer), offTrack(pos) (m beyond the lane edge),
 * collide(ship, controller) (islands are solid), aimPoint() (bots follow the lane), respawnPoint().
 */
export class RaceCourse {
  constructor(scene, { seed, laps = 2, track = 'random', gates = RACE.gates }) {
    this.scene = scene;
    this.laps = laps;
    const r = rng(seed);
    const def = TRACKS[track] ?? randomTrack(r);
    this.name = def.name;
    const dir = track in TRACKS ? 1 : (r() < 0.5 ? 1 : -1); // random tracks may run either way round
    const R0 = def.radius * def.shape(0);
    const C = new THREE.Vector3(-dir * R0, 0, 0);
    this.centre = C;
    // the centre line, sampled finely, with running length
    const N = 600;
    this.path = [];
    for (let i = 0; i < N; i++) {
      const f = (i / N) * Math.PI * 2;
      const rad = def.radius * def.shape(f);
      this.path.push(new THREE.Vector3(C.x + dir * rad * Math.cos(f), 0, C.z + rad * Math.sin(f)));
    }
    this.cum = [0];
    for (let i = 1; i <= N; i++) this.cum.push(this.cum[i - 1] + this.path[i % N].distanceTo(this.path[i - 1]));
    this.length = this.cum[N];
    this.tangents = this.path.map((p, i) => this.path[(i + 1) % N].clone().sub(this.path[(i - 1 + N) % N]).setY(0).normalize());
    // gates evenly spaced along the lane
    this.gateIdx = [];
    for (let k = 0; k < gates; k++) {
      const want = (k / gates) * this.length;
      let i = 0;
      while (i < N - 1 && this.cum[i + 1] <= want) i++;
      this.gateIdx.push(i);
    }
    this.points = this.gateIdx.map((i) => this.path[i]);
    this.dirs = this.gateIdx.map((i, k) => (k === 0 ? new THREE.Vector3(0, 0, 1) : this.tangents[i].clone()));
    this.group = new THREE.Group();
    this.group.name = 'race_course';
    this.#islands(r);
    this.#build();
    scene.add(this.group);
    this.bobCursor = 0;
  }

  get gateCount() { return this.points.length; }
  /** Gates to pass to finish: every gate each lap, then the finish line once more. */
  get total() { return this.laps * this.gateCount + 1; }

  /** A tracker for one racer: call update(pos) every frame; returns true the moment it finishes. */
  tracker() {
    const course = this;
    return {
      passed: 0,           // gates passed so far (0 = not yet over the start line)
      finished: false,
      get next() { return course.points[this.passed % course.gateCount]; },
      get lap() { return Math.min(course.laps, Math.max(1, Math.ceil(this.passed / course.gateCount) || 1)); },
      update(pos) {
        if (this.finished) return false;
        const g = this.next;
        const dx = pos.x - g.x, dz = pos.z - g.z;
        if (dx * dx + dz * dz < RACE.passRadius ** 2) {
          this.passed++;
          if (this.passed >= course.total) { this.finished = true; return true; }
        }
        return false;
      },
      /** Bigger = further along (gates passed, then closeness to the next gate). */
      progress(pos) {
        if (this.finished) return 1e6;
        return this.passed * 10000 - Math.hypot(pos.x - this.next.x, pos.z - this.next.z);
      },
    };
  }

  /** Progress for a ship we only know `passed` for (other players: sent in their state). */
  progressOf(passed, pos, finished) {
    if (finished) return 1e6;
    const g = this.points[passed % this.gateCount];
    return passed * 10000 - Math.hypot(pos.x - g.x, pos.z - g.z);
  }

  /** Where a racer who sank goes back in: just short of the last gate it passed, facing along the course. */
  respawnPoint(passed) {
    const k = Math.max(0, (passed - 1) % this.gateCount);
    const p = this.points[k], d = this.dirs[k];
    const pos = p.clone().addScaledVector(d, -15);
    return { x: pos.x, z: pos.z, h: Math.atan2(d.x, d.z) };
  }

  /**
   * Where a racer who left the lane or turned round is put back: on the centre line at the point
   * nearest to them, but never past their next gate (no skipping) or behind the last one they
   * passed; facing along the course.
   */
  resetPoint(passed, pos) {
    const N = this.path.length, L = this.length, gc = this.gateCount;
    const nextGi = this.gateIdx[passed % gc];
    const prevGi = passed > 0 ? this.gateIdx[(passed - 1) % gc] : nextGi;
    let seg = (this.cum[nextGi] - this.cum[prevGi] + L) % L;
    if (passed === 0) seg = 0; // still behind the start line: go to just before it
    const i = this.nearest(pos);
    let f = (this.cum[i] - this.cum[prevGi] + L) % L; // metres along the course from the last gate
    if (f > seg + (L - seg) / 2) f = 8;               // behind the last gate (sailed backwards)
    f = THREE.MathUtils.clamp(f, Math.min(8, seg * 0.3), Math.max(seg - 14, 0));
    if (passed === 0) f = -15;
    let j = prevGi; // walk the centre line to that distance
    const target = (this.cum[prevGi] + f + L) % L;
    j = this.cum.findIndex((c, k) => k < N && c >= target);
    if (j < 0) j = 0;
    const p = this.path[j], t = this.tangents[j];
    return { x: p.x, z: p.z, h: Math.atan2(t.x, t.z) };
  }

  /** Index of the centre-line sample nearest to pos. */
  nearest(pos) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.path.length; i += 3) { // coarse pass, then refine
      const p = this.path[i], d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    const N = this.path.length;
    for (let j = best - 3; j <= best + 3; j++) {
      const i = (j + N) % N, p = this.path[i], d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /** Metres beyond the edge of the lane (0 while inside the buoys). */
  offTrack(pos) {
    const p = this.path[this.nearest(pos)];
    return Math.max(0, Math.hypot(p.x - pos.x, p.z - pos.z) - RACE.width / 2);
  }

  /** Speed factor for the water at pos: full in the lane, slowed in the rough beyond the buoys. */
  trackFactor(pos) {
    const off = this.offTrack(pos);
    return THREE.MathUtils.lerp(1, RACE.offTrackSlow, THREE.MathUtils.smoothstep(off, 4, 22));
  }

  /** Bots: a point to steer at - down the lane ahead, or straight at the next gate once it's close. */
  aimPoint(pos, nextGate, ahead = 55, lateral = 0) {
    const N = this.path.length;
    const i = this.nearest(pos);
    const gi = this.gateIdx[nextGate % this.gateCount];
    const fwd = ((this.cum[gi] - this.cum[i]) % this.length + this.length) % this.length;
    const g = this.points[nextGate % this.gateCount];
    if (fwd < ahead || fwd > this.length / 2) return g; // close (or missed it): go for the gate
    let j = i;
    while (((this.cum[j % N] - this.cum[i]) + this.length) % this.length < ahead) j++;
    const p = this.path[j % N], t = this.tangents[j % N];
    return new THREE.Vector3(p.x + t.z * lateral, 0, p.z - t.x * lateral);
  }

  /** Islands are solid: push a ship back out (and kill its speed) if it runs aground. */
  collide(ship, controller) {
    const pos = ship.position, pad = (ship.hull?.halfLength ?? 3) * 0.6;
    for (const isl of this.islands) {
      const dx = pos.x - isl.x, dz = pos.z - isl.z;
      const d = Math.hypot(dx, dz), min = isl.r + pad;
      if (d < min && d > 1e-3) {
        pos.x = isl.x + (dx / d) * min;
        pos.z = isl.z + (dz / d) * min;
        if (controller) controller.speed = Math.min(controller.speed, 3);
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ building
  /** Islands in the infield and round the outside, clear of the lane (seeded). */
  #islands(r) {
    this.islands = [];
    const clear = RACE.width / 2 + 28;
    for (let tries = 0; tries < 200 && this.islands.length < 9; tries++) {
      const inside = this.islands.length < 5;
      const k = Math.floor(r() * this.path.length);
      const p = this.path[k], t = this.tangents[k];
      const toC = new THREE.Vector3(this.centre.x - p.x, 0, this.centre.z - p.z).normalize();
      const n = new THREE.Vector3(t.z, 0, -t.x);
      if (n.dot(toC) < 0) n.negate(); // n points into the infield
      const rad = 9 + r() * 14;
      const off = clear + rad + r() * (inside ? 90 : 60);
      const pos = p.clone().addScaledVector(n, inside ? off : -off);
      if (this.path.some((q) => q.distanceTo(pos) < clear + rad)) continue;
      if (this.islands.some((o) => Math.hypot(o.x - pos.x, o.z - pos.z) < o.r + rad + 25)) continue;
      if (Math.hypot(pos.x, pos.z + 30) < 90) continue; // keep the start grid open
      this.islands.push({ x: pos.x, z: pos.z, r: rad, seed: r() });
    }
  }

  #build() {
    const mats = {
      red: new THREE.MeshStandardMaterial({ color: 0xd8282c, roughness: 0.5, emissive: 0x501010, emissiveIntensity: 0.5 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5, emissive: 0x404040, emissiveIntensity: 0.4 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.6, metalness: 0.3 }),
      buoy: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, emissive: 0x222222, emissiveIntensity: 0.6 }),
      sand: new THREE.MeshStandardMaterial({ color: 0xe6cf98, roughness: 0.95 }),
      rock: new THREE.MeshStandardMaterial({ color: 0x7a7468, roughness: 0.9, flatShading: true }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x7a5634, roughness: 0.9 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x3f9a3a, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }),
      grass: new THREE.MeshStandardMaterial({ color: 0x6fae4a, roughness: 0.9 }),
    };
    this.mats = mats;
    this.#markers(mats);
    this.gates = [];
    for (let k = 0; k < this.gateCount; k++) this.gates.push(this.#gate(k, mats));
    for (const isl of this.islands) this.group.add(this.#island(isl, mats));
    // highlight for the next gate: a glowing ring on the water and a light beam
    this.ring = new THREE.Mesh(new THREE.RingGeometry(RACE.passRadius - 2, RACE.passRadius, 48),
      new THREE.MeshBasicMaterial({ color: 0x5cffd6, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 120, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x5cffd6, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.beam.position.y = 60;
    this.group.add(this.ring, this.beam);
  }

  /** Two lines of buoys along the lane edges (one instanced mesh): red/white, gold every 6th. */
  #markers(mats) {
    const prof = [[0, -0.9], [0.75, -0.9], [0.85, -0.2], [0.7, 0.5], [0.25, 1.1], [0.08, 1.6], [0, 1.65]].map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.LatheGeometry(prof, 12);
    const spots = [];
    const N = this.path.length;
    const nearGate = (s) => this.gateIdx.some((gi) => {
      const d = Math.abs(this.cum[gi] - s);
      return Math.min(d, this.length - d) < 16;
    });
    let n = 0;
    for (let s = 0; s < this.length; s += RACE.markerStep, n++) {
      if (nearGate(s)) continue;
      let i = 0;
      while (i < N - 1 && this.cum[i + 1] <= s) i++;
      const p = this.path[i], t = this.tangents[i];
      for (const sd of [-1, 1]) spots.push({ x: p.x + t.z * sd * RACE.width / 2, z: p.z - t.x * sd * RACE.width / 2, c: n % 6 === 0 ? 2 : n % 2 });
    }
    const im = new THREE.InstancedMesh(geo, mats.buoy, spots.length);
    im.name = 'lane_markers';
    const cols = [new THREE.Color(0xe02a2a), new THREE.Color(0xf4f4f4), new THREE.Color(0xffc23a)];
    const m = new THREE.Matrix4();
    spots.forEach((p, i) => { m.makeTranslation(p.x, 0, p.z); im.setMatrixAt(i, m); im.setColorAt(i, cols[p.c]); });
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    this.group.add(im);
    this.markers = { mesh: im, spots };
  }

  /** An arch gate: striped pillars on floats either side of the lane, a banner across the top. */
  #gate(k, mats) {
    const p = this.points[k], d = this.dirs[k];
    const g = new THREE.Group();
    g.name = `gate_${k}`;
    g.position.copy(p);
    g.rotation.y = Math.atan2(d.x, d.z); // local +Z = along the course, +X = across
    const H = 12, half = RACE.width / 2;
    for (const sd of [-1, 1]) {
      const pillar = new THREE.Group();
      pillar.position.x = sd * half;
      const float = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 1.6, 16), mats.dark);
      pillar.add(float);
      for (let j = 0; j < 6; j++) { // red/white stripes
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, H / 6, 12), j % 2 ? mats.white : mats.red);
        seg.position.y = 0.8 + (j + 0.5) * (H / 6);
        pillar.add(seg);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10), k === 0 ? mats.white : mats.red);
      cap.position.y = H + 1.2;
      pillar.add(cap);
      g.add(pillar);
    }
    // the banner: gate number (or START / FINISH) on both faces, chequered edges
    const tex = this.#banner(k === 0 ? 'START  ·  FINISH' : `GATE ${k}`, k === 0);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(RACE.width, 3.2), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    banner.position.y = H - 0.8;
    banner.rotation.y = Math.PI; // readable as you sail up to it (racers always come from -Z)
    g.add(banner);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, RACE.width, 8), mats.dark);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = H + 0.9;
    g.add(bar);
    this.group.add(g);
    return { group: g };
  }

  #banner(text, chequered) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = chequered ? '#fff' : '#1d2a44';
    x.fillRect(0, 0, 1024, 64);
    for (let i = 0; i < 128; i++) for (let j = 0; j < 2; j++) { // chequered bands top and bottom
      x.fillStyle = (i + j) % 2 ? '#111' : '#fff';
      x.fillRect(i * 8, j ? 56 : 0, 8, 8);
    }
    x.font = 'bold 40px Georgia, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = chequered ? '#111' : '#ffd27a';
    for (const cx of [256, 768]) x.fillText(text, cx, 33);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /** A small island: sand bank, rocks, grass and a couple of palms (seeded). */
  #island(isl, mats) {
    const r = rng(isl.seed * 1e6);
    const g = new THREE.Group();
    g.name = 'island';
    g.position.set(isl.x, -0.6, isl.z);
    const sand = new THREE.Mesh(new THREE.CylinderGeometry(isl.r * 0.92, isl.r * 1.08, 2.2, 28), mats.sand);
    sand.position.y = 0.4;
    g.add(sand);
    const grass = new THREE.Mesh(new THREE.CylinderGeometry(isl.r * 0.6, isl.r * 0.78, 1.0, 24), mats.grass);
    grass.position.y = 1.7;
    g.add(grass);
    const rocks = 2 + Math.floor(r() * 3);
    for (let i = 0; i < rocks; i++) {
      const s = isl.r * (0.25 + r() * 0.25);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mats.rock);
      const a = r() * Math.PI * 2, d = r() * isl.r * 0.45;
      rock.position.set(Math.cos(a) * d, 1.5 + s * 0.35, Math.sin(a) * d);
      rock.scale.y = 0.6 + r() * 0.8;
      rock.rotation.set(r() * 3, r() * 3, r() * 3);
      g.add(rock);
    }
    const palms = 1 + Math.floor(r() * 3);
    for (let i = 0; i < palms; i++) {
      const palm = new THREE.Group();
      const a = r() * Math.PI * 2, d = isl.r * (0.2 + r() * 0.4);
      palm.position.set(Math.cos(a) * d, 2, Math.sin(a) * d);
      palm.rotation.set((r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4);
      const h = 7 + r() * 5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, h, 7), mats.trunk);
      trunk.position.y = h / 2;
      palm.add(trunk);
      for (let j = 0; j < 6; j++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5.5, 4, 1), mats.leaf);
        leaf.scale.z = 0.25;
        leaf.position.y = h;
        leaf.rotation.set(0, (j / 6) * Math.PI * 2, 0);
        leaf.rotateX(Math.PI / 2 + 0.5);
        leaf.translateY(2.4);
        palm.add(leaf);
      }
      g.add(palm);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    return g;
  }

  /** Bob the gates and markers on the waves and move the highlight to `nextIndex` (null hides it). */
  update(dt, time, waves, nextIndex) {
    for (const [k, g] of this.gates.entries()) {
      const p = this.points[k];
      g.group.position.y = waves.getHeight(p.x, p.z, time) - 0.5;
    }
    // markers: a third of them per frame (they're many, and bob slowly)
    const { mesh, spots } = this.markers;
    const m = new THREE.Matrix4();
    const n = spots.length, step = Math.ceil(n / 3);
    for (let c = 0; c < step; c++) {
      const i = (this.bobCursor + c) % n, p = spots[i];
      m.makeTranslation(p.x, waves.getHeight(p.x, p.z, time) - 0.2, p.z);
      mesh.setMatrixAt(i, m);
    }
    this.bobCursor = (this.bobCursor + step) % n;
    mesh.instanceMatrix.needsUpdate = true;
    const show = nextIndex != null;
    this.ring.visible = this.beam.visible = show;
    if (show) {
      const p = this.points[nextIndex % this.gateCount];
      this.ring.position.set(p.x, waves.getHeight(p.x, p.z, time) + 0.3, p.z);
      this.beam.position.x = p.x;
      this.beam.position.z = p.z;
      this.ring.material.opacity = 0.45 + 0.2 * Math.sin(time * 4);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    const seen = new Set();
    this.group.traverse((o) => {
      o.geometry?.dispose();
      const m = o.material;
      if (m && !seen.has(m)) { seen.add(m); m.map?.dispose(); m.dispose(); }
    });
  }
}
