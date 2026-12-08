import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sfx } from '../../audio/Sfx.js';
import { signTexture, stripeTexture } from '../canvasTex.js';
import { pier, signBoard } from '../sabaody/landmarks.js';
import { Giant } from './Giant.js';
import { waxFigure } from './WaxFigures.js';
import { Puffs } from './Puffs.js';

/**
 * Giant's Garden, free-roam island #2, laid out after the island's top-down map: a wide, ragged
 * oval of prehistoric jungle; two Sea King skulls (long domes with a row of arched holes) lying
 * side by side on the same slant with an open meadow between them - the giants' arena; small
 * reddish volcanoes dotted round the coast, one of them the hourly volcano that starts and stops
 * the duel; a lake in the north-east. Each giant camps (logs, fire, food) at the foot of his skull,
 * facing the arena. Plus The Wax Sculptor's house and his Candle Service Set.
 *
 * The duel is a display: Dorry (the Blue Ogre, sword) and Brogy (the Red Ogre, axe). They never
 * touch the pirate. The "hour" is a short cycle: eruption -> fight (~90 s) -> eruption -> rest -> ...
 * Local axes: +X east, +Z south (map down). The landing is on the west coast, facing the spawn.
 */
export const LITTLE_GARDEN_CENTER = new THREE.Vector2(950, 150);

const GROUND = 4.5;                    // inland ground height
const A = 290, B = 205;                // the oval's half-width (x) and half-height (z)
// the skulls' common slant (rising to the east, as on the map); n points from skull 1 to skull 2
const AX = { x: Math.cos(-0.42), z: Math.sin(-0.42) };
const N = { x: -AX.z, z: AX.x };
const SKULLS = [{ x: -120, z: -85 }, { x: 40, z: 50 }];
const ARENA = { x: (SKULLS[0].x + SKULLS[1].x) / 2, z: (SKULLS[0].z + SKULLS[1].z) / 2, r: 44 };
// camps at the foot of each skull on the arena side; dir points from the camp towards the arena
const CAMPS = {
  dorry: { x: SKULLS[0].x + N.x * 58, z: SKULLS[0].z + N.z * 58, dir: { x: N.x, z: N.z } },
  brogy: { x: SKULLS[1].x - N.x * 58, z: SKULLS[1].z - N.z * 58, dir: { x: -N.x, z: -N.z } },
};
// coastal volcanoes (x, z, base radius, height); the first is the hourly one
const VOLCANOES = [
  [205, -55, 26, 40], [-228, -90, 17, 26], [-250, -18, 15, 22], [-170, 75, 17, 25], [-232, 88, 16, 24],
  [100, -165, 16, 24], [135, -152, 13, 20], [196, -116, 16, 25],
];
const LAKE = { x: 85, z: -102, rx: 56, rz: 28, rot: -0.15 };
const CAKE = { x: 135, z: 108 };
const HOUSE = { x: -80, z: 140 };
const FIGHT_TIME = 90, REST_TIME = 22, GIANT_SPEED = 7;

const smooth = (e0, e1, x) => { const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
/** 0 at the centre, 1 on the coastline: a lumpy oval. */
function shoreS(x, z) {
  const th = Math.atan2(z, x);
  const wobble = 1 + 0.05 * Math.sin(3 * th + 1) + 0.035 * Math.sin(7 * th + 2) + 0.02 * Math.sin(13 * th);
  return Math.hypot(x / A, z / B) / wobble;
}
/** Lake: < 1 inside the ellipse. */
function lakeS(x, z) {
  const dx = x - LAKE.x, dz = z - LAKE.z, c = Math.cos(LAKE.rot), s = Math.sin(LAKE.rot);
  return Math.hypot((dx * c + dz * s) / LAKE.rx, (-dx * s + dz * c) / LAKE.rz);
}
/** Distance from (x, z) to the segment a-b. */
function segDist(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
}
// where the landing pier meets the west beach (found by walking out along z = 25)
const LANDING = (() => { let x = 0; while (shoreS(x, 25) < 0.93) x -= 1; return { x, z: 25 }; })();
const skullPoint = (s, along) => ({ x: s.x + AX.x * along, z: s.z + AX.z * along });
// the cake trail bends round the east end of the second skull
const CAKE_BEND = (() => { const p = skullPoint(SKULLS[1], 85); return { x: p.x - N.x * 15, z: p.z - N.z * 15 }; })();
const TRAILS = [[LANDING, ARENA], [ARENA, HOUSE], [ARENA, CAKE_BEND], [CAKE_BEND, CAKE]];

// clearings: no jungle and no hills (x, z, radius)
const CLEAR = [
  [ARENA.x, ARENA.z, ARENA.r], [CAMPS.dorry.x, CAMPS.dorry.z, 26], [CAMPS.brogy.x, CAMPS.brogy.z, 26],
  [CAKE.x, CAKE.z, 32], [HOUSE.x, HOUSE.z, 26],
  ...VOLCANOES.map(([x, z, r]) => [x, z, r + 5]),
  ...SKULLS.flatMap((s) => [-60, -30, 0, 30, 60].map((d) => { const p = skullPoint(s, d); return [p.x, p.z, 34]; })),
];
// 0 in clearings, on trails, at the lake and on the beach; 1 deep in the jungle
function jungleMask(x, z) {
  let m = 1 - smooth(0.82, 0.92, shoreS(x, z));
  for (const [cx, cz, r] of CLEAR) m = Math.min(m, smooth(r, r + 14, Math.hypot(x - cx, z - cz)));
  for (const [a, b] of TRAILS) m = Math.min(m, smooth(7, 16, segDist(x, z, a, b)));
  for (const c of Object.values(CAMPS)) m = Math.min(m, smooth(7, 16, segDist(x, z, c, ARENA))); // giants' paths
  m = Math.min(m, smooth(1.05, 1.5, lakeS(x, z)));
  return m;
}
function groundHeight(x, z) {
  const s = shoreS(x, z);
  const beach = s < 0.92 ? GROUND : GROUND - ((s - 0.92) / 0.14) * 10.5;
  const hill = jungleMask(x, z) * 3.4 * (0.5 + 0.5 * Math.sin(x * 0.035 + 0.7) * Math.cos(z * 0.03 - 0.4));
  const lake = (1 - smooth(0.75, 1.05, lakeS(x, z))) * 4.2; // basin
  return Math.max(-9, beach + hill - lake);
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r0, r1, h, m, n = 16) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), m);
const ball = (r, m, n = 16) => new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(6, n - 4)), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

export class LittleGarden {
  constructor() {
    this.name = "Giant's Garden";
    this.radius = 340;
    this.center = LITTLE_GARDEN_CENTER.clone();
    this.group = new THREE.Group();
    this.group.name = 'little-garden';
    this.group.position.set(this.center.x, 0, this.center.y);
    this.colliders = [{ x: this.center.x, z: this.center.y, r: 180 }];
    for (let i = 0; i < 56; i++) { // ring of circles just inside the lumpy coastline
      const th = (i / 56) * Math.PI * 2, cx = Math.cos(th) * A, cz = Math.sin(th) * B;
      const k = 0.9 / shoreS(cx, cz);
      this.colliders.push({ x: this.center.x + cx * k, z: this.center.y + cz * k, r: 30 });
    }
    this.walk = [];
    this.solids = [];
    this.docks = [];
    this.rides = [];
    this.bikeSpots = [];
    this.labels = [];
    this.updaters = [];
    this.onEvent = null; // (kind, text, worldPos) => void
    this.time = 0;

    this.fx = {
      smoke: new Puffs(260, std(0x5a5550, { roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }), { grow: 2.2, drag: 0.3 }),
      lava: new Puffs(160, new THREE.MeshBasicMaterial({ color: 0xff7a20 }), { gravity: 14, geometry: new THREE.IcosahedronGeometry(1, 0) }),
      sparks: new Puffs(200, new THREE.MeshBasicMaterial({ color: 0xfff0a0 }), { gravity: 12, drag: 1.2, geometry: new THREE.BoxGeometry(0.5, 0.5, 0.5) }),
      wax: new Puffs(180, std(0xffffff, { roughness: 0.6, transparent: true, opacity: 0.35, depthWrite: false }), { grow: 1.5, drag: 0.6 }),
      fire: new Puffs(160, new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), { grow: -1.2, drag: 0.5 }),
    };
    const fxRoot = new THREE.Group();
    fxRoot.position.set(-this.center.x, 0, -this.center.y); // particles are in world space
    for (const p of Object.values(this.fx)) fxRoot.add(p);
    this.group.add(fxRoot);

    this.#terrain();
    this.#jungle();
    this.#lake();
    for (const s of SKULLS) this.#skull(s);
    VOLCANOES.forEach((v, i) => this.#volcano(v, i === 0));
    this.#camp('dorry', "TORVALD'S CAMP", 0x2f5fb0);
    this.#camp('brogy', "BRAM'S CAMP", 0xb03030);
    this.#candleCake();
    this.#waxHouse();
    this.#landing();
    this.#giants();

    const L = (name, x, z, r) => this.labels.push({ name, x: this.center.x + x, z: this.center.y + z, r });
    L("Giants' Arena · Torvald vs Bram", ARENA.x, ARENA.z, 80);
    L("Torvald's camp", CAMPS.dorry.x, CAMPS.dorry.z, 40); L("Bram's camp", CAMPS.brogy.x, CAMPS.brogy.z, 40);
    L('Sea Serpent Skull Hill', SKULLS[0].x, SKULLS[0].z, 60); L('Sea Serpent Skull Hill', SKULLS[1].x, SKULLS[1].z, 60);
    VOLCANOES.forEach(([x, z, r], i) => L(i ? 'Volcano' : 'The Hourly Volcano', x, z, r + 12));
    L('Lake', LAKE.x, LAKE.z, LAKE.rx);
    L("The Wax Sculptor's candle ring", CAKE.x, CAKE.z, 38); L("The Wax Sculptor's house", HOUSE.x, HOUSE.z, 32);
    L('Landing', LANDING.x, LANDING.z, 50);
  }

  #solid(x, z, r) { const s = { x: this.center.x + x, z: this.center.y + z, r }; this.solids.push(s); return s; }

  #terrain() {
    const sx = 2 * (A + 60), sz = 2 * (B + 60);
    const geo = new THREE.PlaneGeometry(sx, sz, 180, 130);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    const sand = new THREE.Color(0xe2cf94), grass = new THREE.Color(0x5f9c3c), deep = new THREE.Color(0x3d6e2a), dirt = new THREE.Color(0x9c7a4c), meadow = new THREE.Color(0x86b552), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, groundHeight(x, z));
      const jm = jungleMask(x, z);
      c.copy(meadow).lerp(grass, smooth(0, 0.5, jm)).lerp(deep, jm * 0.8);
      const dirtK = Math.max(1 - smooth(ARENA.r - 25, ARENA.r, Math.hypot(x - ARENA.x, z - ARENA.z)),
        1 - smooth(14, 26, Math.hypot(x - CAMPS.dorry.x, z - CAMPS.dorry.z)), 1 - smooth(14, 26, Math.hypot(x - CAMPS.brogy.x, z - CAMPS.brogy.z)));
      c.lerp(dirt, dirtK * 0.85);
      c.lerp(sand, Math.max(smooth(0.86, 0.91, shoreS(x, z)), (1 - smooth(1.0, 1.25, lakeS(x, z))) * 0.9));
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true;
    this.group.add(ground);
  }

  /** Prehistoric jungle: tall tree ferns with drooping crowns, cycad bushes. Instanced. */
  #jungle() {
    const r = rng(42);
    const spots = [];
    for (let tries = 0; spots.length < 420 && tries < 12000; tries++) {
      const x = (r() * 2 - 1) * A, z = (r() * 2 - 1) * B;
      if (shoreS(x, z) > 0.86 || jungleMask(x, z) < 0.6) continue;
      if (spots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < 64)) continue;
      spots.push({ x, z, h: 13 + r() * 15, w: 0.8 + r() * 0.7, rot: r() * 6.28, tilt: (r() - 0.5) * 0.12 });
    }
    const trunkM = std(0x6a5038, { roughness: 1 }), frondM = std(0x3f8a34, { roughness: 1, side: THREE.DoubleSide, flatShading: true });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 1, 1, 8).translate(0, 0.5, 0), trunkM, spots.length);
    // one crown: 9 long fronds arching out and down
    const fronds = [];
    for (let i = 0; i < 9; i++) {
      const f = new THREE.BoxGeometry(1.4, 0.12, 8, 1, 1, 4).translate(0, 0, 4);
      const p = f.attributes.position;
      for (let k = 0; k < p.count; k++) { const zz = p.getZ(k); p.setY(k, p.getY(k) - (zz * zz) * 0.035); p.setX(k, p.getX(k) * (1 - zz / 10)); }
      f.rotateY((i / 9) * Math.PI * 2);
      fronds.push(f);
    }
    const crownGeo = mergeGeometries(fronds); crownGeo.computeVertexNormals();
    const crowns = new THREE.InstancedMesh(crownGeo, frondM, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    spots.forEach((t, i) => {
      const y = groundHeight(t.x, t.z) - 0.5;
      q.setFromEuler(e.set(t.tilt, t.rot, t.tilt * 0.7));
      trunks.setMatrixAt(i, m.compose(p.set(t.x, y, t.z), q, s.set(t.w, t.h, t.w)));
      const top = new THREE.Vector3(0, t.h, 0).applyQuaternion(q);
      crowns.setMatrixAt(i, m.compose(p.set(t.x + top.x, y + top.y, t.z + top.z), q, s.setScalar(0.9 + t.w * 0.4)));
      this.#solid(t.x, t.z, t.w + 0.4);
    });
    // cycads / ferns on the floor (no collision)
    const bushGeo = new THREE.ConeGeometry(2.4, 3, 7).translate(0, 1.3, 0);
    const bushes = new THREE.InstancedMesh(bushGeo, std(0x4f9a3a, { flatShading: true, roughness: 1 }), 560);
    let b = 0;
    for (let tries = 0; b < 560 && tries < 9000; tries++) {
      const x = (r() * 2 - 1) * A, z = (r() * 2 - 1) * B;
      if (shoreS(x, z) > 0.88 || jungleMask(x, z) < 0.3) continue;
      const k = 0.6 + r() * 1.1;
      bushes.setMatrixAt(b++, m.compose(p.set(x, groundHeight(x, z) - 0.3, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(k, k * (0.7 + r() * 0.6), k)));
    }
    bushes.count = b;
    for (const im of [trunks, crowns, bushes]) { im.castShadow = true; this.group.add(im); }
  }

  /** The lake in the north-east: still water in a basin with a sandy rim. */
  #lake() {
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
      std(0x2f7fb8, { roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 }));
    water.rotation.x = -Math.PI / 2;
    water.scale.set(LAKE.rx * 1.04, LAKE.rz * 1.04, 1);
    const g = new THREE.Group();
    g.add(water);
    g.position.set(LAKE.x, GROUND - 1.4, LAKE.z);
    g.rotation.y = -LAKE.rot;
    this.group.add(g);
  }

  /**
   * A Sea King skull lying half-buried: a long bone dome along the island's slant, with a row of
   * dark arched holes down each flank (the bigger ones facing the arena) and a ridge of spines.
   */
  #skull({ x, z }) {
    const g = new THREE.Group();
    const bone = std(0xe8dfc6, { roughness: 0.9 }), dark = std(0x1d1611, { roughness: 1 }), moss = std(0x6a9a3a, { roughness: 1 });
    const RX = 28, RY = 34, RZ = 66, Y0 = -6;
    const dome = ball(1, bone, 40); dome.scale.set(RX, RY, RZ); g.add(at(dome, 0, Y0, 0));
    const surfX = (y, zz) => RX * Math.sqrt(Math.max(0, 1 - ((y - Y0) / RY) ** 2 - (zz / RZ) ** 2));
    // which local side looks at the arena?
    const yaw = Math.atan2(AX.x, AX.z);
    const lx = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const toArena = (ARENA.x - x) * lx.x + (ARENA.z - z) * lx.z > 0 ? 1 : -1;
    for (const side of [1, -1]) {
      const big = side === toArena ? 1 : 0.7;
      for (let i = 0; i < 7; i++) {
        const zz = -45 + i * 15, y = 7 * big;
        const hole = ball(1, dark, 16); hole.scale.set(3.5, 11 * big, 5 * big);
        g.add(at(hole, side * (surfX(y, zz) - 1.6), y, zz));
      }
    }
    // the snout end, eye sockets and a ridge of spines
    const snout = ball(1, bone, 24); snout.scale.set(18, 20, 22); g.add(at(snout, 0, Y0, -RZ + 6));
    for (const sx of [-1, 1]) { const eye = ball(1, dark, 14); eye.scale.set(4, 6, 7); g.add(at(eye, sx * 13, 9, -RZ + 14)); }
    for (let i = 0; i < 9; i++) {
      const zz = -40 + i * 10, h = 7 + (i % 3) * 2;
      const spine = new THREE.Mesh(new THREE.ConeGeometry(2.4, h, 8), bone);
      g.add(at(spine, 0, Y0 + RY * Math.sqrt(1 - (zz / RZ) ** 2) + h / 2 - 2, zz));
    }
    for (let i = 0; i < 10; i++) {
      const zz = Math.sin(i * 2.3) * 45, xx = Math.cos(i * 1.7) * 12;
      const top = Y0 + RY * Math.sqrt(Math.max(0, 1 - (xx / RX) ** 2 - (zz / RZ) ** 2));
      const p = ball(5 + (i % 3) * 2, moss, 10); p.scale.y = 0.3; g.add(at(p, xx, top - 0.5, zz));
    }
    g.position.set(x, GROUND, z);
    g.rotation.y = yaw;
    this.group.add(g);
    // walking footprint: circles along the spine, narrowing to the ends
    for (let d = -56; d <= 56; d += 8) {
      const p = skullPoint({ x, z }, d);
      this.#solid(p.x, p.z, RX * Math.sqrt(1 - (d / RZ) ** 2) * 0.95 + 1);
    }
  }

  /** A reddish volcano cone near the coast. The hourly one is bigger and erupts. */
  #volcano([x, z, r, h], hourly) {
    const lip = Math.max(5, r * 0.4);
    const prof = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; prof.push(new THREE.Vector2(r * (1 - t) ** 1.6 + lip * t, t * h)); }
    prof.push(new THREE.Vector2(lip * 0.7, h - 5)); // crater lip falls inside
    const g = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), std(hourly ? 0x6a3a2c : 0x8a4a36, { roughness: 1, flatShading: true }));
    g.add(rock);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(lip * 0.75, 20), new THREE.MeshBasicMaterial({ color: 0xff6a1a }));
    glow.rotation.x = -Math.PI / 2;
    g.add(at(glow, 0, h - 4, 0));
    for (let i = 0; i < (hourly ? 5 : 3); i++) { // old lava streaks lying along the slope
      const a = i * 1.3 + 0.4 + x;
      const t = 0.6, rr = r * (1 - t) ** 1.6 + lip * t - 0.4;
      const lean = Math.atan2(1.6 * r * (1 - t) ** 0.6 - lip, h);
      const streak = box(hourly ? 2.2 : 1.4, h * 0.42, 0.6, new THREE.MeshBasicMaterial({ color: 0xb8431a }));
      streak.position.set(Math.sin(a) * rr, h * t, Math.cos(a) * rr);
      streak.rotation.set(0, a, 0); streak.rotateX(-lean);
      g.add(streak);
    }
    g.position.set(x, groundHeight(x, z) - 2, z);
    this.group.add(g);
    this.#solid(x, z, r - 3);
    const crater = new THREE.Vector3(this.center.x + x, g.position.y + h - 2, this.center.y + z);
    if (hourly) { this.crater = crater; this.lavaGlow = glow; }
    else (this.smallCraters ??= []).push(crater);
  }

  #fire(x, z, size = 1) {
    const g = new THREE.Group();
    const stone = std(0x7a756c, { roughness: 1 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(at(ball(1.4 * size, stone, 8), Math.cos(a) * 5 * size, 0.6, Math.sin(a) * 5 * size)); }
    for (let i = 0; i < 6; i++) { const l = cyl(0.7 * size, 0.7 * size, 9 * size, std(0x4a3020), 8); l.rotation.set(Math.PI / 2, (i / 6) * Math.PI, 0.25); g.add(at(l, 0, 1.2, 0)); }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(4 * size, 16), new THREE.MeshBasicMaterial({ color: 0xff8a2a }));
    glow.rotation.x = -Math.PI / 2; g.add(at(glow, 0, 0.9, 0));
    g.position.set(x, GROUND, z);
    this.group.add(g);
    const wx = this.center.x + x, wz = this.center.y + z;
    let acc = 0;
    this.updaters.push((dt) => {
      acc += dt;
      while (acc > 0.05) { acc -= 0.05; this.fx.fire.emit(wx + (Math.random() - 0.5) * 6 * size, GROUND + 1.5, wz + (Math.random() - 0.5) * 6 * size, 0, 5 + Math.random() * 4, 0, 1.6 * size + Math.random(), 1.1); }
    });
    this.#solid(x, z, 6 * size);
  }

  /** A giant's camp: a big fire, a log to sit on, meat roasting on a spit, a few huge bones. */
  #camp(who, label, color) {
    const c = CAMPS[who];
    this.#fire(c.x, c.z, 1.3);
    // build in a local frame where +Z points at the arena, then turn it into place
    const yaw = Math.atan2(c.dir.x, c.dir.z), cs = Math.cos(yaw), sn = Math.sin(yaw);
    const W = (lx, lz) => ({ x: c.x + lx * cs + lz * sn, z: c.z - lx * sn + lz * cs });
    const g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = yaw; this.group.add(g);
    const seatZ = -16; // the log sits on the skull side, the giant faces the fire and the arena
    const log = cyl(3, 3, 20, std(0x5a3c24, { roughness: 1 }), 14); log.rotation.z = Math.PI / 2; g.add(at(log, 0, GROUND + 3, seatZ));
    for (const sx of [-1, 1]) { const end = cyl(3.05, 3.05, 0.4, std(0xb08a5a), 14); end.rotation.z = Math.PI / 2; g.add(at(end, sx * 10, GROUND + 3, seatZ)); }
    for (const lx of [-6, 6]) { const p = W(lx, seatZ); this.#solid(p.x, p.z, 4); }
    this.seats ??= {};
    const seat = W(0, seatZ);
    this.seats[who] = { x: seat.x, z: seat.z, face: yaw };
    // spit with a hunk of dinosaur meat over the fire
    const meatM = std(0x8a3a22, { roughness: 0.7 }), boneM = std(0xeee4cc);
    for (const sx of [-1, 1]) g.add(at(cyl(0.5, 0.6, 12, std(0x5a3c24), 8), sx * 9, GROUND + 6, 0));
    const bar = cyl(0.35, 0.35, 20, std(0x3a2a1a), 8); bar.rotation.z = Math.PI / 2; g.add(at(bar, 0, GROUND + 11.5, 0));
    const meat = ball(3.4, meatM, 14); meat.scale.set(1.8, 1, 1); g.add(at(meat, 0, GROUND + 11.5, 0));
    for (const sx of [-1, 1]) g.add(at(ball(1.2, boneM, 10), sx * 7.2, GROUND + 11.5, 0));
    // giant bones lying around
    for (let i = 0; i < 3; i++) {
      const b = cyl(0.9, 0.9, 14, boneM, 8); b.rotation.set(Math.PI / 2, i * 1.1, 0.1);
      const bx = (i - 1) * 16, bz = -6 + (i % 2) * 5 - 8;
      g.add(at(b, bx, GROUND + 1, bz));
      for (const e of [-1, 1]) g.add(at(ball(1.6, boneM, 8), bx + Math.sin(i * 1.1) * e * 7, GROUND + 1, bz + Math.cos(i * 1.1) * e * 7));
    }
    const sign = signBoard(label, 9, 2, { bg: '#c9a46a', fg: '#3a2010', border: '#5a3418' });
    const sx = 22, sz = 8;
    g.add(at(cyl(0.3, 0.3, 6, std(0x5a3c24), 8), sx, GROUND + 3, sz));
    sign.position.set(sx, GROUND + 6, sz); g.add(sign);
    g.add(at(box(0.2, 8, 4, std(color)), sx, GROUND + 9, sz - 2.5));
  }

  /** The Wax Sculptor's candle ring: a tiered wax cake with a striped candle and a spinning crown that breathes wax mist. */
  #candleCake() {
    const g = new THREE.Group();
    const wax = std(0xf6f1e4, { roughness: 0.35 }), cream = std(0xfff6d8, { roughness: 0.3 }), drip = std(0xffffff, { roughness: 0.25 });
    let y = 0;
    for (const [r, h] of [[19, 7], [14, 6.5], [9.5, 6]]) {
      g.add(at(cyl(r, r, h, wax, 40), 0, y + h / 2, 0));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.9, 8, 40), cream); rim.rotation.x = Math.PI / 2; g.add(at(rim, 0, y + h, 0));
      for (let i = 0; i < Math.round(r * 1.2); i++) { // drips down the side
        const a = (i / Math.round(r * 1.2)) * Math.PI * 2 + r;
        const d = ball(0.8, drip, 8); d.scale.y = 1.5 + ((i * 7) % 5) * 0.4;
        g.add(at(d, Math.cos(a) * (r + 0.1), y + h - 1.2 - d.scale.y * 0.5, Math.sin(a) * (r + 0.1)));
      }
      y += h;
    }
    // spinning crown under the candle
    const crown = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const arm = box(1, 1, 7, cream); arm.position.set(Math.cos(a) * 4, 0, Math.sin(a) * 4); arm.rotation.y = -a; crown.add(arm);
      crown.add(at(cyl(0.9, 0.4, 2, wax, 8), Math.cos(a) * 7.5, 0.6, Math.sin(a) * 7.5));
    }
    crown.position.y = y + 1;
    g.add(crown);
    const candleM = std(0xffffff, { map: stripeTexture('#f6f1e4', '#e46a6a', 10), roughness: 0.4 });
    const candle = cyl(2.2, 2.2, 16, candleM, 20); g.add(at(candle, 0, y + 8, 0));
    g.add(at(cyl(0.15, 0.15, 1.4, std(0x222222), 6), 0, y + 16.7, 0));
    const flameM = new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4, 12), flameM); g.add(at(flame, 0, y + 19.4, 0));
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff4c0 })); g.add(at(core, 0, y + 18.2, 0));
    const sign = signBoard('CANDLE RING', 10, 1.8, { bg: '#f6f1e4', fg: '#c0306a', border: '#e46a6a', w: 768, h: 128 });
    g.add(at(sign, 0, 2.5, 22));
    g.add(at(cyl(0.25, 0.25, 3, std(0xf6f1e4), 8), -4, 1.5, 21.8)); g.add(at(cyl(0.25, 0.25, 3, std(0xf6f1e4), 8), 4, 1.5, 21.8));
    // three captives stuck on the second tier, facing out over the sign, the swordsman in the middle
    const ledgeY = 7 + 6.5;
    for (const [kind, a] of [['navigator', -0.55], ['swordsman', 0], ['princess', 0.55]]) {
      const f = waxFigure(kind);
      f.scale.setScalar(1.4);
      f.position.set(Math.sin(a) * 11.8, ledgeY, Math.cos(a) * 11.8);
      f.rotation.y = a;
      g.add(f);
    }
    g.position.set(CAKE.x, GROUND, CAKE.z);
    g.rotation.y = Math.PI; // sign faces the trail at z = 0
    this.group.add(g);
    this.#solid(CAKE.x, CAKE.z, 20);
    const top = new THREE.Vector3(this.center.x + CAKE.x, GROUND + y + 1, this.center.y + CAKE.z);
    let acc = 0;
    this.updaters.push((dt, time) => {
      crown.rotation.y += dt * 1.6;
      const f = 1 + Math.sin(time * 13) * 0.08 + Math.sin(time * 7.3) * 0.05;
      flame.scale.set(1 / f, f, 1 / f);
      acc += dt;
      while (acc > 0.08) { // wax mist flung off the spinning crown
        acc -= 0.08;
        const a = Math.random() * Math.PI * 2;
        this.fx.wax.emit(top.x + Math.cos(a) * 8, top.y, top.z + Math.sin(a) * 8, Math.cos(a) * 4 - Math.sin(a) * 3, 1.2, Math.sin(a) * 4 + Math.cos(a) * 3, 1.2, 3.5);
      }
    });
  }

  /** Mr. 3's hideout: a smooth wax cottage with a "3" over the door and tea laid out on the porch. */
  #waxHouse() {
    const g = new THREE.Group();
    const wax = std(0xf3efe2, { roughness: 0.3 }), trim = std(0xe8dcc0, { roughness: 0.3 }), glass = std(0x9ab8d0, { roughness: 0.2 });
    g.add(at(box(16, 9, 12, wax), 0, 4.5, 0));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(12.5, 7, 4), trim); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.78); g.add(at(roof, 0, 12.5, 0));
    g.add(at(box(2, 5, 2, wax), 4.5, 14, -2)); // chimney
    g.add(at(box(3.4, 5.6, 0.4, trim), 0, 2.8, 6.1)); // door
    for (const sx of [-1, 1]) g.add(at(box(3, 2.6, 0.3, glass), sx * 5, 5, 6.1));
    const three = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshStandardMaterial({ map: signTexture('W', { bg: '#f3efe2', fg: '#3a3a3a', border: '#f3efe2', w: 128, h: 128, font: 'bold 110px Georgia, serif' }), roughness: 0.4 }));
    g.add(at(three, 0, 7.4, 6.2));
    // porch: table, chairs, tea set
    g.add(at(box(16, 0.4, 6, trim), 0, 0.2, 9));
    g.add(at(cyl(1.8, 1.8, 0.25, wax, 20), 4, 2.4, 9.5)); g.add(at(cyl(0.25, 0.4, 2.2, wax, 8), 4, 1.2, 9.5));
    for (const [dx, dz] of [[-2.6, 0], [2.6, 0], [0, 2.4]]) g.add(at(box(1.2, 1.8, 1.2, wax), 4 + dx, 0.9, 9.5 + dz));
    for (const [dx, dz] of [[-0.8, 0.4], [0.7, -0.5]]) { g.add(at(cyl(0.22, 0.17, 0.3, trim, 10), 4 + dx, 2.7, 9.5 + dz)); }
    const pot = ball(0.5, trim, 10); g.add(at(pot, 4, 2.95, 9.5));
    const spout = cyl(0.08, 0.12, 0.6, trim, 6); spout.rotation.z = -1; g.add(at(spout, 4.55, 3.05, 9.5));
    g.position.set(HOUSE.x, GROUND, HOUSE.z);
    // door faces +Z, towards the trail at z = 0
    this.group.add(g);
    this.#solid(HOUSE.x, HOUSE.z, 10);
  }

  /** Landing pier on the west shore, facing the free-roam spawn. */
  #landing() {
    const built = pier(60, 10, "GIANT'S GARDEN");
    const sx = LANDING.x + 4, sz = LANDING.z;
    built.group.position.set(sx, GROUND - 1.3, sz);
    built.group.rotation.y = Math.PI / 2; // pier built along -Z: turn it to run out along -X
    this.group.add(built.group);
    const wx = this.center.x + sx, wz = this.center.y + sz;
    const tipX = wx - built.length, tipZ = wz;
    this.walk.push({ seg: [wx, wz, tipX, tipZ], halfWidth: built.width / 2, y: GROUND - 1.3 + built.deckY + 0.4 });
    for (let d = 14; d <= built.length; d += 6) this.colliders.push({ x: wx - d, z: wz, r: built.width * 0.55 });
    this.docks.push({
      name: "Giant's Garden landing",
      pierStart: { x: wx, z: wz }, pierEnd: { x: tipX, z: tipZ },
      side: { x: 0, z: -1 }, deckY: GROUND - 1.3 + built.deckY, width: built.width,
    });
  }

  #giants() {
    this.dorry = new Giant({ name: 'Torvald', tunic: 0x2f5fb0, shield: 0x2f5fb0, beard: 0xc06a2a, weapon: 'sword', skin: 0xc88d66 });
    this.brogy = new Giant({ name: 'Bram', tunic: 0xa82a2a, shield: 0xa82a2a, beard: 0x5a3a24, helmet: 0x8a8070, weapon: 'axe', skin: 0xb87a56, height: 23, girth: 1.45 });
    this.giants = [this.dorry, this.brogy];
    this.dorry.camp = 'dorry'; this.brogy.camp = 'brogy';
    for (const gi of this.giants) { this.group.add(gi); gi.solid = this.#solid(0, 0, 5.5); }
    this.phase = 'fight';
    this.phaseT = 0;
    this.angle = Math.atan2(-N.z, -N.x); // the duel's axis (Torvald on her camp's side), drifting as they circle
    this.nextExchange = 2;
    this.#placeFighters(0, true);
  }

  #fightSpot(gi) {
    const s = gi === this.dorry ? 1 : -1;
    const push = gi.push ?? 0;
    const d = 8.8 + push;
    return { x: ARENA.x + Math.cos(this.angle) * d * s, z: ARENA.z + Math.sin(this.angle) * d * s };
  }

  #placeFighters(dt, snap = false) {
    const [a, b] = this.giants;
    for (const gi of this.giants) {
      const p = this.#fightSpot(gi);
      if (snap) gi.position.set(p.x, GROUND, p.z);
      else { const k = 1 - Math.exp(-dt * 4); gi.position.x += (p.x - gi.position.x) * k; gi.position.z += (p.z - gi.position.z) * k; gi.position.y = GROUND; }
    }
    a.rotation.y = Math.atan2(b.position.x - a.position.x, b.position.z - a.position.z);
    b.rotation.y = Math.atan2(a.position.x - b.position.x, a.position.z - b.position.z);
  }

  #erupt(text) {
    const c = this.crater;
    sfx.play('blast', c, { volume: 1, scale: 3 });
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, s = 6 + Math.random() * 14;
      this.fx.lava.emit(c.x, c.y, c.z, Math.cos(a) * s, 22 + Math.random() * 26, Math.sin(a) * s, 0.8 + Math.random() * 1.4, 3 + Math.random() * 2);
    }
    for (let i = 0; i < 40; i++) this.fx.smoke.emit(c.x + (Math.random() - 0.5) * 8, c.y + Math.random() * 6, c.z + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 4, 10 + Math.random() * 10, (Math.random() - 0.5) * 4, 5 + Math.random() * 4, 8);
    this.eruptGlow = 1.5;
    this.onEvent?.('erupt', text, c);
  }

  #clash(pos, big = false) {
    sfx.play('slashHit', pos, { volume: 1 });
    sfx.play('hit', pos, { volume: big ? 1 : 0.7 });
    for (let i = 0; i < (big ? 50 : 28); i++) {
      const v = 6 + Math.random() * (big ? 16 : 10);
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2;
      this.fx.sparks.emit(pos.x, pos.y, pos.z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v + 3, Math.sin(a) * Math.cos(e) * v, 0.25 + Math.random() * 0.3, 0.6 + Math.random() * 0.5);
    }
    this.onEvent?.('clash', null, pos, big ? 1 : 0.6);
  }

  #duel(dt) {
    const [A, B] = this.giants;
    this.angle += dt * 0.07 * Math.sin(this.time * 0.11);
    for (const gi of this.giants) { gi.push = (gi.push ?? 0) * Math.exp(-dt * 0.8); }
    this.#placeFighters(dt);
    for (const gi of this.giants) {
      const a = gi.action;
      if (!a) continue;
      const before = a.t;
      a.t += dt / a.dur;
      if (a.type === 'attack' && before < 0.08 && a.t >= 0.08) sfx.play('slashGo', gi.position, { volume: 0.8 });
      if (a.type === 'attack' && before < 0.5 && a.t >= 0.5) {
        const other = gi === A ? B : A;
        const wp = new THREE.Vector3();
        if (other.action?.type === 'attack') { // both swung: blades meet in the middle
          gi.weaponTip.getWorldPosition(wp);
          const op = other.weaponTip.getWorldPosition(new THREE.Vector3());
          if (!a.clashed) { this.#clash(wp.lerp(op, 0.5), true); a.clashed = other.action.clashed = true; }
        } else {
          other.shield.getWorldPosition(wp);
          this.#clash(wp);
          if (other.action?.type === 'stagger') other.push = 4.5; // driven back a few steps
        }
      }
      if (a.t >= 1) gi.action = null;
    }
    if (!A.action && !B.action) {
      this.nextExchange -= dt;
      if (this.nextExchange <= 0) {
        const r = Math.random();
        if (r < 0.2) { A.action = { type: 'attack', t: 0, dur: 1.7 }; B.action = { type: 'attack', t: 0, dur: 1.7 }; }
        else {
          const att = (this.lastAttacker === A ? Math.random() < 0.35 : Math.random() < 0.65) ? A : B;
          const def = att === A ? B : A;
          att.action = { type: 'attack', t: 0, dur: 1.7 };
          def.action = { type: Math.random() < 0.3 ? 'stagger' : 'block', t: -0.1, dur: 1.7 };
          this.lastAttacker = att;
        }
        this.nextExchange = 0.35 + Math.random() * 0.9;
      }
    }
  }

  /** Walk a giant towards (x, z); true once there. */
  #walkTo(gi, x, z, dt) {
    const dx = x - gi.position.x, dz = z - gi.position.z, d = Math.hypot(dx, dz);
    if (d < 1) return true;
    const step = Math.min(d, GIANT_SPEED * dt);
    gi.position.x += (dx / d) * step; gi.position.z += (dz / d) * step;
    gi.position.y = GROUND;
    let dy = Math.atan2(dx, dz) - gi.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    gi.rotation.y += dy * Math.min(1, dt * 3);
    gi.mode = 'walk';
    return false;
  }

  #giantsUpdate(dt) {
    this.phaseT += dt;
    if (this.phase === 'fight') {
      for (const gi of this.giants) gi.mode = 'fight';
      this.#duel(dt);
      if (this.phaseT > FIGHT_TIME && !this.giants.some((g) => g.action)) {
        this.phase = 'walk-out'; this.phaseT = 0;
        this.#erupt('🌋 The volcano erupts! Torvald and Bram end today\'s duel - another draw.');
      }
    } else if (this.phase === 'walk-out') {
      let home = 0;
      for (const gi of this.giants) {
        const s = this.seats[gi.camp];
        if (this.#walkTo(gi, s.x, s.z, dt)) { home++; gi.mode = 'sit'; gi.rotation.y = s.face; }
      }
      if (home === 2) { this.phase = 'rest'; this.phaseT = 0; }
    } else if (this.phase === 'rest') {
      for (const gi of this.giants) gi.mode = 'sit';
      if (this.phaseT > REST_TIME) {
        this.phase = 'walk-in'; this.phaseT = 0;
        this.#erupt('🌋 The volcano erupts! Torvald and Bram march to the arena for their duel.');
      }
    } else if (this.phase === 'walk-in') {
      let there = 0;
      for (const gi of this.giants) {
        const p = this.#fightSpot(gi);
        if (this.#walkTo(gi, p.x, p.z, dt)) { there++; gi.mode = 'guard'; }
      }
      if (there === 2) { this.phase = 'fight'; this.phaseT = 0; this.nextExchange = 1.5; }
    }
    for (const gi of this.giants) {
      gi.animate(dt, this.time);
      gi.solid.x = this.center.x + gi.position.x; gi.solid.z = this.center.y + gi.position.z;
    }
  }

  heightAt(x, z) {
    for (const w of this.walk) {
      const [ax, az, bx, bz] = w.seg;
      const dx = bx - ax, dz = bz - az;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) <= w.halfWidth) return w.y;
    }
    const lx = x - this.center.x, lz = z - this.center.y;
    if (shoreS(lx, lz) > 1.08) return null;
    if (lakeS(lx, lz) < 0.97) return null; // the lake: water
    const h = groundHeight(lx, lz);
    return h > 0.6 ? h : null;
  }

  placeAt(x, z) {
    for (const l of this.labels) if ((x - l.x) ** 2 + (z - l.z) ** 2 < l.r * l.r) return l.name;
    return null;
  }

  update(dt, time) {
    this.time = time;
    this.#giantsUpdate(dt);
    for (const f of this.updaters) f(dt, time);
    // the volcano smokes all the time, glows after an eruption
    const c = this.crater;
    this.smokeAcc = (this.smokeAcc ?? 0) + dt;
    while (this.smokeAcc > 0.25) { this.smokeAcc -= 0.25; this.fx.smoke.emit(c.x + (Math.random() - 0.5) * 6, c.y, c.z + (Math.random() - 0.5) * 6, 1 + Math.random(), 4 + Math.random() * 3, (Math.random() - 0.5), 3 + Math.random() * 2, 9); }
    this.smallAcc = (this.smallAcc ?? 0) + dt;
    while (this.smallAcc > 0.6) {
      this.smallAcc -= 0.6;
      const k = this.smallCraters[Math.floor(Math.random() * this.smallCraters.length)];
      this.fx.smoke.emit(k.x, k.y, k.z, 0.5, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 0.5, 1.6 + Math.random(), 7);
    }
    this.eruptGlow = Math.max(0, (this.eruptGlow ?? 0) - dt * 0.3);
    this.lavaGlow.material.color.setRGB(1, 0.4 + 0.2 * this.eruptGlow, 0.1 * this.eruptGlow);
    this.lavaGlow.scale.setScalar(1 + 0.3 * this.eruptGlow);
    for (const p of Object.values(this.fx)) p.update(dt);
  }
}
