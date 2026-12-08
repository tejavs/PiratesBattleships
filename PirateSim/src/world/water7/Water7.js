import * as THREE from 'three';
import { mergeStatic } from '../../ship/mergeStatic.js';
import { pier, signBoard } from '../sabaody/landmarks.js';
import { Puffs } from '../littlegarden/Puffs.js';
import { galleyLa, dock1, blueStation, frankyHouse, bullShop, stoneBridge, greatFountain, scrapPile, facadeTexture, flowTexture } from './buildings.js';
import { yagaraBull } from './yagara.js';
import { SeaTrain } from './SeaTrain.js';

/**
 * Water 7, the City of Water: a city built like a giant fountain. A lower town of canals and
 * quays rings a huge stone outer wall (numbered dock buttresses, crane arms on top, arches
 * pouring waterfalls). Above the wall the city climbs a steep cone of red-roofed houses, with
 * water chutes running down it, to a stone drum crowned by the Great Fountain.
 *
 * Local polar layout (r from the centre, θ = atan2(z, x)):
 *   r 300..270  quay (Y0)               r 270..255  ring canal (sea level)
 *   r 255..200  lower town (Y0)         r 200       the great wall, up to Y1
 *   r 200..160  Main Street on the wall top (Y1), canal at r 168..180 (C1W)
 *   r 160..55   the cone, rising from Y1 to Y2      r < 55  the drum's summit plaza (Y3)
 * The water line at 45°, 135°, 225° and 315°: a chute down the cone into the Main Street canal,
 * a waterfall out of an arch in the wall into a fall canal, the ring canal, and a canal to the sea.
 * Grand stairs climb the wall at 90°, 270° and 330°; stairs climb the drum at 90° and 270°;
 * the bulls' water ramp runs from the ring canal up through the wall at 180°.
 * Around it: the mooring pier (-20°), Dock 1 (15°), Galley-La in the lower town (0°), the bull
 * shop (-35°), Tide Station (160°) with the sea train's loop, and the Scrapper's House islet with
 * Scrap Island out at sea (240°).
 */
export const WATER7_CENTER = new THREE.Vector2(-1000, 250);

const Y0 = 4, Y1 = 36, C1W = 34.5, Y2 = 72, Y3 = 86;
const CONE_IN = 160, DRUM_R = 55;
const cone = (r) => Y1 + ((CONE_IN - r) / (CONE_IN - DRUM_R)) * (Y2 - Y1);
const deg = (d) => (d * Math.PI) / 180;
const FALLS = [45, 135, 225, 315].map(deg), RADIAL_HW = 7, FALL_HW = 5, CHUTE_HW = 4, FALL_Y = 22, FALL_W = 8, FALL_OUT = 13;
const WALL_STAIRS = [90, 270, 330].map(deg), WALL_STAIR_HW = 6;
const DRUM_STAIRS = [90, 270].map(deg), DRUM_STAIR_HW = 4.5, DRUM_STAIR_R = 92;
const RAMP = deg(180), RAMP_HW = 6;
const BUTTRESSES = [10, 65, 112, 157, 202, 250, 295].map(deg); // dock numbers 1..7
const DOCK_TH = deg(15), PIER_TH = deg(-20), SHOP_TH = deg(-35), STATION_TH = deg(160), SCRAP_TH = deg(240);
const SCRAP = { r: 455, size: 72 };
const SCRAP_C = { x: Math.cos(SCRAP_TH) * SCRAP.r, z: Math.sin(SCRAP_TH) * SCRAP.r };
const FRANKY = { x: SCRAP_C.x - Math.cos(SCRAP_TH) * 34, z: SCRAP_C.z - Math.sin(SCRAP_TH) * 34, y: 4.9, flat: 30 };
const DOCK = { from: 295, len: 90, hw: 40, basin: 15 };
const STATION = { from: deg(152), to: deg(168), r: 304 }; // quay bulge for the platform

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
/** Distance across the line from the centre at angle a (Infinity if behind). */
function lateral(r, th, a) { const d = Math.abs(angDiff(th, a)); return d > 1.2 ? Infinity : r * Math.sin(d); }
const near = (list, r, th, hw) => list.some((a) => lateral(r, th, a) < hw);
const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const frame = (x, z, a) => ({ u: x * Math.cos(a) + z * Math.sin(a), v: -x * Math.sin(a) + z * Math.cos(a) });

/**
 * The city's surface at a point: { land, water }. land = ground height for walking (null in water),
 * water = water surface height (null on land). Ignores bridges, piers and the outer islands.
 */
function surf(x, z) {
  const r = Math.hypot(x, z), th = Math.atan2(z, x);
  const quayEdge = (th > STATION.from && th < STATION.to) ? STATION.r : 300;
  if (r > quayEdge) return { land: null, water: 0 };
  // sea-level water: canals to the sea, the ring canal, the fall canals under the waterfalls
  if (r >= 255 && near(FALLS, r, th, RADIAL_HW)) return { land: null, water: 0 };
  if (r >= 255 && r < 270) return { land: null, water: 0 };
  if (r >= 200 && r < 255 && near(FALLS, r, th, FALL_HW)) return { land: null, water: 0 };
  // the water ramp up through the wall, the Main Street canal, the chutes down the cone
  if (r >= 168 && r < 255 && lateral(r, th, RAMP) < RAMP_HW) return { land: null, water: r >= 180 ? C1W * (255 - r) / 75 : C1W };
  if (r >= 168 && r < 180) return { land: null, water: C1W };
  if (r >= DRUM_R + 3 && r < 168 && near(FALLS, r, th, CHUTE_HW)) return { land: null, water: Math.max(cone(Math.min(r, CONE_IN)) - 1.2, C1W) };
  // stairs
  if (r >= 200 && r <= 252 && near(WALL_STAIRS, r, th, WALL_STAIR_HW)) return { land: lerp(Y1, Y0, (r - 200) / 52), water: null };
  if (r >= DRUM_R && r <= DRUM_STAIR_R && near(DRUM_STAIRS, r, th, DRUM_STAIR_HW)) return { land: lerp(Y3, cone(DRUM_STAIR_R), (r - DRUM_R) / (DRUM_STAIR_R - DRUM_R)), water: null };
  if (r >= 200) return { land: Y0, water: null };
  if (r >= CONE_IN) return { land: Y1, water: null };
  if (r >= DRUM_R) return { land: cone(r), water: null };
  return { land: Y3, water: null };
}
/** Floor of the carved terrain (canal beds below the water, the sea bed past the quay). */
function floorAt(x, z) {
  const s = surf(x, z);
  if (s.land != null) return s.land;
  const r = Math.hypot(x, z), th = Math.atan2(z, x);
  if (r > 300.5 && !(r < STATION.r + 0.5 && th > STATION.from && th < STATION.to)) return -8;
  return s.water > 0.5 ? s.water - 2 : -5;
}

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/** Big pale stone blocks. One tile = 8 × 4 m. */
const blockTexture = () => canvasTex(128, 64, (g, w, h) => {
  g.fillStyle = '#d6d6ce'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) {
    const k = 200 + Math.floor(Math.random() * 30);
    g.fillStyle = `rgb(${k},${k + 2},${k - 6})`; g.fillRect(x + 1, y + 1, 30, 14);
  }
  g.fillStyle = 'rgba(80,80,90,0.25)'; g.fillRect(0, 0, w, 2);
});

/**
 * A curved wall: open cylinder at radius r from y0 to y1, outward-facing, skipping the gaps
 * [[angle, halfWidth m], ...]. UVs in metres / tile size so the texture keeps its scale.
 */
function ringWall(r, y0, y1, gaps, material, tile = [8, 4]) {
  const half = gaps.map(([a, hw]) => [a, hw / r]);
  const cuts = [];
  for (const [a, h] of half) cuts.push([a - h, a + h]);
  cuts.sort((p, q) => p[0] - q[0]);
  const spans = [];
  let from = -Math.PI;
  for (const [a, b] of cuts) { if (a > from) spans.push([from, a]); from = Math.max(from, b); }
  if (from < Math.PI) spans.push([from, Math.PI]);
  // join the wrap-around span pieces into one if there's a gap-free seam at ±π
  const g = new THREE.Group();
  for (const [a, b] of spans) {
    const len = b - a;
    if (len < 0.002) continue;
    const geo = new THREE.CylinderGeometry(r, r, y1 - y0, Math.max(2, Math.ceil(len * 60)), 1, true, Math.PI / 2 - b, len);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len * r) / tile[0], uv.getY(i) * (y1 - y0) / tile[1]);
    const m = new THREE.Mesh(geo, material);
    m.position.y = (y0 + y1) / 2;
    g.add(m);
  }
  return g;
}

export class Water7 {
  constructor() {
    this.name = 'Canal City';
    this.radius = 560;
    this.center = WATER7_CENTER.clone();
    this.group = new THREE.Group();
    this.group.name = 'water7';
    this.group.position.set(this.center.x, 0, this.center.y);
    this.colliders = [];
    this.walk = [];
    this.solids = [];
    this.docks = [];
    this.rides = [];
    this.bikeSpots = [];
    this.labels = [];
    this.bridges = [];
    this.updaters = [];
    this.onEvent = null;

    this.fx = {
      spray: new Puffs(700, new THREE.MeshStandardMaterial({ color: 0xeef8ff, roughness: 0.2, transparent: true, opacity: 0.7, depthWrite: false }), { gravity: 9.8, grow: 0.6, geometry: new THREE.IcosahedronGeometry(1, 0) }),
      mist: new Puffs(260, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.35, depthWrite: false }), { grow: 2.2, drag: 0.8 }),
      smoke: new Puffs(200, new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false }), { grow: 2.4, drag: 0.6 }),
    };
    const fxRoot = new THREE.Group();
    fxRoot.position.set(-this.center.x, 0, -this.center.y);
    for (const p of Object.values(this.fx)) fxRoot.add(p);
    this.group.add(fxRoot);
    this.dynamic = new Set([fxRoot]);

    this.#terrain();
    this.#walls();
    this.#water();
    this.#waterfalls();
    this.#bridges();
    this.#houses();
    this.#lamps();
    this.#landmarks();
    this.#seaTrain();
    this.#scrapIsland();
    this.#landing();
    this.#bulls();
    this.#shipColliders();
    mergeStatic(this.group, this.dynamic);

    const L = (name, x, z, r) => this.labels.push({ name, x: this.center.x + x, z: this.center.y + z, r });
    const P = (th, r) => [Math.cos(th) * r, Math.sin(th) * r];
    L('Grand Shipyard', ...P(0, 228), 30);
    L('Dock 1', ...P(DOCK_TH, 340), 48);
    L('Seahorse Rentals', ...P(SHOP_TH, 285), 18);
    L('Tide Station', ...P(STATION_TH, 292), 26);
    L("Scrapper's House", FRANKY.x, FRANKY.z, 30);
    L('Scrap Island', SCRAP_C.x, SCRAP_C.z, SCRAP.size + 10);
    L('Water ramp', ...P(RAMP, 215), 30);
    L('Landing', ...P(PIER_TH, 330), 34);
  }

  #solid(x, z, r) { const s = { x: this.center.x + x, z: this.center.y + z, r }; this.solids.push(s); return s; }
  /** Add a landmark at polar (r, θ) facing outward (front +Z towards the sea). */
  #place(built, r, th, y, { face = th } = {}) {
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    return this.#placeXZ(built, x, z, y, Math.atan2(Math.cos(face), Math.sin(face)));
  }
  #placeXZ(built, x, z, y, yaw) {
    built.group.position.set(x, y, z);
    built.group.rotation.y = yaw;
    this.group.add(built.group);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const so of built.solids ?? []) this.#solid(x + so.x * c + so.z * s, z - so.x * s + so.z * c, so.r);
    if (built.update) this.updaters.push(built.update);
    for (const d of built.dynamic ?? []) this.dynamic.add(d);
    return built;
  }

  // ---------------------------------------------------------------- terrain: one polar mesh with sheer seams
  #terrain() {
    const radii = [];
    for (let r = 0.5; r <= 300; r += 2.5) radii.push(r);
    for (const b of [DRUM_R, DRUM_R + 3, CONE_IN, 168, 180, 200, 255, 270, 300, STATION.r]) radii.push(b - 0.04, b + 0.04);
    radii.push(306, 312);
    radii.sort((a, b) => a - b);
    const NA = 720, NR = radii.length;
    const pos = new Float32Array((NA + 1) * NR * 3), col = new Float32Array((NA + 1) * NR * 3), uv = new Float32Array((NA + 1) * NR * 2);
    const pave = { low: new THREE.Color(0xd2c4a6), main: new THREE.Color(0xdcd2bc), cone: new THREE.Color(0xc8b8a0), plaza: new THREE.Color(0xe4ddd0) };
    const bed = new THREE.Color(0x3f5a62), wall = new THREE.Color(0xcfcfc6), c = new THREE.Color();
    const r = rng(11);
    let k = 0;
    for (let i = 0; i <= NA; i++) {
      const th = (i / NA) * Math.PI * 2 - Math.PI;
      for (let j = 0; j < NR; j++, k++) {
        const rr = radii[j], x = Math.cos(th) * rr, z = Math.sin(th) * rr;
        pos.set([x, floorAt(x, z), z], k * 3);
        const s = surf(x, z);
        if (s.land == null) c.copy(bed);
        else c.copy(rr >= 200 ? pave.low : rr >= CONE_IN ? pave.main : rr >= DRUM_R ? pave.cone : pave.plaza).multiplyScalar(0.94 + r() * 0.08);
        if (rr > 300.5) c.copy(wall).multiplyScalar(0.8);
        col.set([c.r, c.g, c.b], k * 3);
        uv.set([x / 6, z / 6], k * 2);
      }
    }
    const idx = [];
    for (let i = 0; i < NA; i++) for (let j = 0; j < NR - 1; j++) {
      const a = i * NR + j, b = (i + 1) * NR + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1); // counter-clockwise seen from above
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let v = 0; v < nrm.count; v++) if (nrm.getY(v) < 0.55) { c.fromArray(col, v * 3).lerp(wall, 0.85); col.set([c.r, c.g, c.b], v * 3); }
    const tex = canvasTex(128, 128, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(90,70,50,0.3)'; g.lineWidth = 2;
      for (let y = 0; y < 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); for (let x = (y / 32) % 2 ? 16 : 0; x < 128; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
    });
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.95 }));
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** The great outer wall (numbered dock buttresses with crane arms) and the summit drum. */
  #walls() {
    const stone = new THREE.MeshStandardMaterial({ map: blockTexture(), roughness: 0.9 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xe8e6de, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a3640, roughness: 1 });
    const stairGap = (list, hw) => list.map((a) => [a, hw]);
    // outer wall: gaps for the grand stairs and the water ramp
    const gaps = [...stairGap(WALL_STAIRS, WALL_STAIR_HW), [RAMP, RAMP_HW + 0.5]];
    this.group.add(ringWall(200.25, Y0 - 1, Y1, gaps, stone));
    this.group.add(ringWall(200.9, Y1 - 1.6, Y1 + 0.4, gaps, trim, [8, 2])); // cornice
    this.group.add(ringWall(200.6, Y1 + 0.4, Y1 + 1.6, gaps, stone, [8, 4])); // parapet
    this.group.add(ringWall(201, Y0 - 1, Y0 + 1.2, gaps, trim, [8, 2]));    // plinth
    // a row of small dark windows high on the wall
    const win = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 3.4, 0.6), dark, 120);
    let n = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let th = -Math.PI; th < Math.PI && n < 120; th += 9 / 200) {
      if (near([...WALL_STAIRS, RAMP, ...FALLS, ...BUTTRESSES], 200, th, 10)) continue;
      q.setFromEuler(e.set(0, Math.atan2(Math.cos(th), Math.sin(th)), 0));
      win.setMatrixAt(n++, m.compose(p.set(Math.cos(th) * 200.4, Y1 - 7, Math.sin(th) * 200.4), q, s));
    }
    win.count = n;
    this.group.add(win);
    this.dynamic.add(win);

    // numbered dock buttresses with crane arms leaning out from the top
    const arm = new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.4, roughness: 0.5 });
    BUTTRESSES.forEach((th, i) => {
      const g = new THREE.Group();
      g.position.set(Math.cos(th) * 204, 0, Math.sin(th) * 204);
      g.rotation.y = Math.atan2(Math.cos(th), Math.sin(th)); // +Z = outward
      const b = new THREE.Mesh(new THREE.BoxGeometry(11, Y1 + 5 - Y0, 8), stone);
      b.position.y = (Y1 + 5 + Y0) / 2; g.add(b);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(12, 1.2, 9), trim); cap.position.y = Y1 + 5.6; g.add(cap);
      const plaque = signBoard(String(i + 1), 7, 9, { bg: '#d8d8d0', fg: '#1e2a36', border: '#9aa0a0', w: 128, h: 160, font: 'bold 130px Georgia, serif' });
      plaque.position.set(0, Y1 - 6, 4.2); g.add(plaque);
      // crane: a slanted lattice-like jib and a hook
      const jib = new THREE.Group(); jib.position.set(0, Y1 + 6.2, 1); jib.rotation.x = -0.75; g.add(jib);
      for (const sx of [-1, 1]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 18, 0.7), arm); bar.position.set(sx * 1.2, 9, 0); jib.add(bar); }
      for (let k = 2; k < 18; k += 3) { const rung = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 0.4), arm); rung.position.y = k; jib.add(rung); }
      const head = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 2.2), arm); head.position.y = 18.5; jib.add(head);
      this.group.add(g);
      this.#solid(Math.cos(th) * 204, Math.sin(th) * 204, 6.8);
    });

    // the summit drum: a stone ring with tall arched windows, its stairs cut in
    const drumTex = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#d8d8d0'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(90,90,100,0.25)'; for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (const x of [32, 160]) {
        g.fillStyle = '#eeeee8'; g.beginPath(); g.moveTo(x - 30, 120); g.lineTo(x - 30, 60); g.arc(x, 60, 30, Math.PI, 0); g.lineTo(x + 30, 120); g.fill();
        g.fillStyle = '#26323c'; g.beginPath(); g.moveTo(x - 22, 120); g.lineTo(x - 22, 62); g.arc(x, 62, 22, Math.PI, 0); g.lineTo(x + 22, 120); g.fill();
      }
    });
    const drumM = new THREE.MeshStandardMaterial({ map: drumTex, roughness: 0.9 });
    const dgaps = stairGap(DRUM_STAIRS, DRUM_STAIR_HW + 0.3);
    this.group.add(ringWall(DRUM_R + 0.25, cone(DRUM_R) - 2, Y3, dgaps, drumM, [24, 14]));
    this.group.add(ringWall(DRUM_R + 0.9, Y3 - 1.4, Y3 + 0.6, dgaps, trim, [8, 2]));
    this.group.add(ringWall(DRUM_R + 0.5, Y3 + 0.6, Y3 + 1.8, dgaps, trim, [8, 2]));
  }

  /** Raised water: the Main Street canal, the ramp and the chutes down the cone. */
  #water() {
    const tex = flowTexture([1, 1]);
    const matW = new THREE.MeshStandardMaterial({ map: tex, color: 0xcfeeff, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.92 });
    const verts = [], uvs = [], idx = [];
    const NA = 1080, radii = [];
    for (let r = DRUM_R + 3; r <= 255; r += 1.5) radii.push(r);
    const NR = radii.length, id = new Map();
    for (let i = 0; i <= NA; i++) {
      const th = (i / NA) * Math.PI * 2 - Math.PI;
      for (let j = 0; j < NR; j++) {
        const rr = radii[j], x = Math.cos(th) * rr, z = Math.sin(th) * rr;
        const w = this.waterLevelLocal(x, z);
        if (w == null || w < 0.3) continue;
        id.set(i * NR + j, verts.length / 3);
        verts.push(x, w + 0.03, z);
        const canal = rr >= 168 && rr < 180 && lateral(rr, th, RAMP) > RAMP_HW;
        const across = Math.min(lateral(rr, th, RAMP), ...FALLS.map((a) => lateral(rr, th, a)));
        uvs.push(canal ? (th * 174) / 12 : across / 6, canal ? 0 : -rr / 8);
      }
    }
    for (let i = 0; i < NA; i++) for (let j = 0; j < NR - 1; j++) {
      const a = id.get(i * NR + j), b = id.get(i * NR + j + 1), c = id.get((i + 1) * NR + j), d = id.get((i + 1) * NR + j + 1);
      if (a != null && b != null && c != null) idx.push(a, c, b);
      if (b != null && d != null && c != null) idx.push(c, d, b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const water = new THREE.Mesh(geo, matW);
    this.group.add(water);
    this.dynamic.add(water);
    this.updaters.push((dt) => { tex.offset.y += dt * 0.5; });
    // low walls along the water ramp
    const ux = Math.cos(RAMP), uz = Math.sin(RAMP), len = 255 - 180, mid = (255 + 180) / 2;
    const wallM = new THREE.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1.6, Math.hypot(len, C1W)), wallM);
      wall.rotation.order = 'YXZ';
      wall.rotation.set(Math.atan2(C1W, len), Math.atan2(ux, uz), 0);
      wall.position.set(ux * mid - uz * side * (RAMP_HW + 0.5), C1W / 2 + 0.5, uz * mid + ux * side * (RAMP_HW + 0.5));
      this.group.add(wall);
    }
    // foam where the ramp meets the ring canal
    const foamAt = { x: Math.cos(RAMP) * 257, z: Math.sin(RAMP) * 257 };
    let acc = 0;
    this.updaters.push((dt) => {
      acc += dt;
      while (acc > 0.06) {
        acc -= 0.06;
        this.fx.spray.emit(this.center.x + foamAt.x + (Math.random() - 0.5) * 3, 0.6, this.center.y + foamAt.z + (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.4, 1.2);
      }
    });
  }

  /** Four waterfalls pouring out of great arches in the wall into the fall canals. */
  #waterfalls() {
    const tex = flowTexture([2, 3]);
    const fallM = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, emissive: 0x9fc8e8, emissiveIntensity: 0.45, roughness: 0.1, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    const stone = new THREE.MeshStandardMaterial({ color: 0xe8e6de, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e2a34, roughness: 1 });
    const W = FALL_W, N = 16, falls = [];
    for (const th of FALLS) {
      const g = new THREE.Group();
      g.position.set(Math.cos(th) * 200.3, 0, Math.sin(th) * 200.3);
      g.rotation.y = Math.atan2(Math.cos(th), Math.sin(th)); // +Z = out of the wall
      // the arch: a dark opening with a stone frame and keystone
      const hole = new THREE.Mesh(new THREE.BoxGeometry(W + 1, 9, 0.5), dark); hole.position.set(0, FALL_Y + 3.5, 0.2); g.add(hole);
      const top = new THREE.Mesh(new THREE.CylinderGeometry((W + 1) / 2, (W + 1) / 2, 0.5, 20, 1, false, -Math.PI / 2, Math.PI), dark);
      top.rotation.x = Math.PI / 2; top.position.set(0, FALL_Y + 8, 0.2); g.add(top);
      const frame = new THREE.Mesh(new THREE.TorusGeometry((W + 2.4) / 2, 0.9, 8, 24, Math.PI), stone); frame.position.set(0, FALL_Y + 8, 0.6); g.add(frame);
      for (const sx of [-1, 1]) { const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9, 1.4), stone); jamb.position.set(sx * ((W + 2.4) / 2), FALL_Y + 3.5, 0.6); g.add(jamb); }
      const key = new THREE.Mesh(new THREE.BoxGeometry(2, 2.4, 1.6), stone); key.position.set(0, FALL_Y + 13.6, 0.7); g.add(key);
      // the falling sheet: out of the arch sill, curving down into the canal
      const verts = [], uvs = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, out = 1 + FALL_OUT * t, y = FALL_Y - (FALL_Y + 0.5) * t * t;
        for (const sx of [-1, 1]) { verts.push(sx * (W / 2 + t * 1.5), y, out); uvs.push((sx + 1) / 2, -t * 2); }
        if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const sheet = new THREE.Mesh(geo, fallM); g.add(sheet);
      this.dynamic.add(sheet);
      this.group.add(g);
      falls.push({ x: Math.cos(th) * 214.5, z: Math.sin(th) * 214.5, th });
    }
    let acc = 0;
    this.updaters.push((dt) => {
      tex.offset.y += dt * 1.6;
      acc += dt;
      while (acc > 0.03) {
        acc -= 0.03;
        const f = falls[Math.floor(Math.random() * falls.length)];
        const tx = -Math.sin(f.th), tz = Math.cos(f.th), k = (Math.random() - 0.5) * W;
        const x = this.center.x + f.x + tx * k, z = this.center.y + f.z + tz * k;
        this.fx.spray.emit(x, 0.8, z, (Math.random() - 0.5) * 4, 3 + Math.random() * 4, (Math.random() - 0.5) * 4, 0.6 + Math.random() * 0.5, 1.4);
        if (Math.random() < 0.3) this.fx.mist.emit(x, 2, z, (Math.random() - 0.5), 1 + Math.random(), (Math.random() - 0.5), 2 + Math.random() * 2, 4);
      }
    });
  }

  #bridges() {
    const add = (cx, cz, axisA, span, base, arch) => {
      const b = stoneBridge(span, 7, arch);
      b.group.position.set(cx, base, cz);
      b.group.rotation.y = -axisA;
      this.group.add(b.group);
      this.bridges.push({ cx, cz, ax: Math.cos(axisA), az: Math.sin(axisA), half: span / 2, hw: 3.4, base, arch });
    };
    const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    for (const a of [0, ...WALL_STAIRS, RAMP]) add(...at(a, 262.5), a, 21, Y0, 2.6);           // over the ring canal
    for (const a of WALL_STAIRS) add(...at(a, 174), a, 18, Y1, 2.2);                            // over the Main Street canal
    add(...at(RAMP, 189), RAMP + Math.PI / 2, 2 * RAMP_HW + 6, Y1, 0.8);                        // over the ramp, on the wall top
    for (const a of FALLS) {
      add(...at(a, 285), a + Math.PI / 2, 2 * RADIAL_HW + 6, Y0, 2.4);                          // over the canals to the sea
      add(...at(a, 232), a + Math.PI / 2, 2 * FALL_HW + 6, Y0, 2.0);                            // over the fall canals
      for (const r of [91, 154]) add(...at(a, r), a + Math.PI / 2, 2 * CHUTE_HW + 5, cone(r), 0.8); // over the chutes, on the ring streets
      add(...at(a, 164), a + Math.PI / 2, 2 * CHUTE_HW + 5, Y1, 0.8);                           // and on Main Street
    }
  }
  #bridgeAt(x, z) {
    for (const b of this.bridges) {
      const dx = x - b.cx, dz = z - b.cz;
      const along = dx * b.ax + dz * b.az, across = -dx * b.az + dz * b.ax;
      if (Math.abs(along) <= b.half && Math.abs(across) <= b.hw) return b.base + b.arch * (1 - (along / b.half) ** 2);
    }
    return null;
  }

  // ---------------------------------------------------------------- houses
  #houses() {
    const r = rng(77);
    // [radius, ground at the house's outer (downhill) edge, quay?]
    const rows = [[214, Y0], [240, Y0], [287, Y0], [190, Y1]];
    for (const rr of [66, 78, 104, 116.5, 129, 141]) rows.push([rr, null]); // ring streets at r ~91 and ~153
    const zones = [ // circles to keep clear (local x, z, r)
      [228, 0, 30],                                                                // Galley-La
      [Math.cos(SHOP_TH) * 285, Math.sin(SHOP_TH) * 285, 22],
      [Math.cos(STATION_TH) * 290, Math.sin(STATION_TH) * 290, 30],
      [Math.cos(SCRAP_TH) * 290, Math.sin(SCRAP_TH) * 290, 14],
      [Math.cos(PIER_TH) * 290, Math.sin(PIER_TH) * 290, 16],
      [Math.cos(DOCK_TH) * 292, Math.sin(DOCK_TH) * 292, 46],
    ];
    const spots = [];
    for (const [rr, y0] of rows) {
      const quay = rr > 280, onCone = y0 == null;
      const step = (quay ? 30 : 13.5) / rr;
      for (let th = -Math.PI; th < Math.PI; th += step) {
        const t = th + (quay ? r() * 0.02 : (r() - 0.5) * 0.01);
        if (near([...WALL_STAIRS, RAMP], rr, t, onCone ? 9 : 12)) continue;
        if (near(FALLS, rr, t, onCone ? CHUTE_HW + 6 : quay ? 28 : 16)) continue;
        if (onCone && rr < DRUM_STAIR_R + 8 && near(DRUM_STAIRS, rr, t, DRUM_STAIR_HW + 6)) continue;
        if (!onCone && near(BUTTRESSES, rr, t, 12) && rr < 220) continue;
        const x = Math.cos(t) * rr, z = Math.sin(t) * rr;
        if (zones.some(([zx, zz, zr]) => Math.hypot(x - zx, z - zz) < zr)) continue;
        if (quay && r() < 0.45) continue;
        const w = 10 + r() * 2.5, d = quay ? 8 : 9 + r() * 2;
        const base = onCone ? cone(rr + d / 2) - 0.4 : y0;
        const climb = onCone ? cone(rr - d / 2) - base : 0; // the uphill side is buried in the slope
        const h = climb + (quay ? 6 : 7) + Math.floor(r() * 3) * 3.2;
        spots.push({ x, z, y: base, w, d, h, th: t });
      }
    }
    const n = spots.length;
    const tints = [0xf0c8a0, 0xf4dcb4, 0xe8b48a, 0xf6e6c8, 0xe9c0a8, 0xf2d2a2, 0xdcbca0, 0xf4ece0];
    const wallM = new THREE.MeshStandardMaterial({ map: facadeTexture('#ffffff', '#fff8ea', '#3f7a8a'), roughness: 0.9 });
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wallM, n);
    const roofGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    const roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    spots.forEach((o, i) => {
      q.setFromEuler(e.set(0, Math.atan2(Math.cos(o.th), Math.sin(o.th)), 0));
      walls.setMatrixAt(i, m.compose(p.set(o.x, o.y, o.z), q, s.set(o.w, o.h, o.d)));
      walls.setColorAt(i, c.set(tints[i % tints.length]));
      roofs.setMatrixAt(i, m.compose(p.set(o.x, o.y + o.h, o.z), q, s.set(o.w + 0.8, o.d * 0.45, o.d + 1)));
      roofs.setColorAt(i, c.setHSL(0.02 + r() * 0.025, 0.62, 0.42 + r() * 0.08));
      this.#solid(o.x, o.z, Math.min(o.w, o.d) * 0.62);
    });
    walls.castShadow = roofs.castShadow = true;
    walls.receiveShadow = true;
    this.group.add(walls, roofs);
    this.dynamic.add(walls).add(roofs);
  }

  #lamps() {
    const pts = [];
    for (const [rr, y, step] of [[252, Y0, 22], [272, Y0, 22], [298, Y0, 26], [165, Y1, 20], [183, Y1, 20], [197, Y1, 24], [52, Y3, 14]]) {
      for (let th = -Math.PI; th < Math.PI; th += step / rr) {
        const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
        const s = surf(x, z);
        if (s.land == null || Math.abs(s.land - y) > 0.1) continue;
        if (near(FALLS, rr, th, RADIAL_HW + 3) || near(BUTTRESSES, rr, th, 8)) continue;
        if (this.#bridgeAt(x, z) != null) continue;
        pts.push([x, y, z]);
      }
    }
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.14, 4, 6).translate(0, 2, 0), new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.5, roughness: 0.5 }), pts.length);
    const bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd890 }), pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, y, z], i) => { post.setMatrixAt(i, m.makeTranslation(x, y, z)); bulb.setMatrixAt(i, m.makeTranslation(x, y + 4.2, z)); });
    this.group.add(post, bulb);
    this.dynamic.add(post).add(bulb);
  }

  // ---------------------------------------------------------------- landmarks
  #landmarks() {
    // the Great Fountain on the summit
    const f = greatFountain();
    f.group.position.set(0, Y3, 0);
    this.group.add(f.group);
    this.updaters.push(f.update);
    for (const d of f.dynamic) this.dynamic.add(d);
    for (const so of f.solids) this.#solid(so.x, so.z, so.r);
    const C = new THREE.Vector3(this.center.x, Y3, this.center.y);
    const jet = f.jet.clone().add(C);
    let acc = 0;
    this.updaters.push((dt) => {
      acc += dt;
      while (acc > 0.015) {
        acc -= 0.015;
        // the spire jet, spray falling back over the dome
        const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
        this.fx.spray.emit(jet.x, jet.y, jet.z, Math.cos(a) * sp, 6 + Math.random() * 6, Math.sin(a) * sp, 0.4 + Math.random() * 0.3, 2.4);
        // splashes where the dome's arcs land in the basin
        const b = Math.random() * Math.PI * 2, rr = f.basinR - 2;
        if (Math.random() < 0.4) this.fx.spray.emit(C.x + Math.cos(b) * rr, C.y + 1.2, C.z + Math.sin(b) * rr, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.4, 0.8);
      }
    });
    this.fountain = f;

    this.#place(galleyLa(), 228, 0, Y0);
    const shop = this.#place(bullShop(), 285, SHOP_TH, Y0);
    this.dynamic.add(shop.pet);
    this.station = this.#place(blueStation({ canopyTo: 17 }), 290, STATION_TH, Y0);

    // Dock 1 sticks out from the coast; walkers use its two side slabs and the head
    const d = dock1({ length: DOCK.len, halfWidth: DOCK.hw, basinHalf: DOCK.basin });
    const dx = Math.cos(DOCK_TH) * DOCK.from, dz = Math.sin(DOCK_TH) * DOCK.from;
    d.group.position.set(dx, Y0, dz);
    d.group.rotation.y = Math.atan2(Math.cos(DOCK_TH), Math.sin(DOCK_TH));
    this.group.add(d.group);
    for (const j of d.cranes) this.dynamic.add(j);
    this.updaters.push(d.update);
    const c = Math.cos(d.group.rotation.y), s = Math.sin(d.group.rotation.y);
    for (const so of d.solids) this.#solid(dx + so.x * c + so.z * s, dz - so.x * s + so.z * c, so.r);

    const sign = (text, th, rr, y, w = 12) => {
      const b = signBoard(text, w, 1.8, { bg: '#1f3f6a', fg: '#f2e6c8', border: '#d0a640', w: 768, h: 128 });
      b.position.set(Math.cos(th) * rr, y + 3.2, Math.sin(th) * rr);
      b.rotation.y = Math.atan2(Math.cos(th), Math.sin(th));
      this.group.add(b);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x2a2c30 }));
      post.position.set(Math.cos(th) * rr, y + 1.6, Math.sin(th) * rr - 0.01); this.group.add(post);
    };
    sign('CANAL CITY  ·  CITY OF BRIDGES', PIER_TH + 0.05, 296, Y0, 16);
    sign('MAIN STREET', deg(98), 254, Y0);
    sign('THE GREAT FOUNTAIN', deg(98), 158, Y1, 14);
  }

  #seaTrain() {
    const pts = [[309, 152], [380, 138], [520, 132], [660, 140], [720, 158], [660, 176], [520, 184], [380, 180], [309, 170], [309, 161]]
      .map(([rr, d]) => new THREE.Vector3(Math.cos(deg(d)) * rr, 0, Math.sin(deg(d)) * rr));
    const marker = new THREE.Object3D();
    marker.position.set(Math.cos(deg(158.5)) * 297, Y0, Math.sin(deg(158.5)) * 297);
    this.group.add(marker);
    const train = new SeaTrain(pts, {
      railY: Y0 + 0.3, stationMarker: marker,
      onSmoke: (p, v) => this.fx.smoke.emit(this.center.x + p.x, p.y, this.center.y + p.z, (Math.random() - 0.5), 2.5 + Math.random(), (Math.random() - 0.5), 1 + Math.random() * 0.6 + v * 0.03, 4),
    });
    const keep = train.pillars.filter((p) => Math.hypot(p.x, p.z) > 312);
    train.addPillars(keep);
    for (const p of keep) this.colliders.push({ x: this.center.x + p.x, z: this.center.y + p.z, r: 3 });
    this.group.add(train.group);
    this.dynamic.add(train.group);
    this.updaters.push((dt, t) => train.update(dt, t));
    this.rides.push(train.ride);
    this.train = train;
  }

  /** The Scrapper's House islet: a grassy plateau with the house, joined to the junk heaps of Scrap Island. */
  #scrapIsland() {
    const geo = new THREE.PlaneGeometry(2 * SCRAP.size + 12, 2 * SCRAP.size + 12, 90, 90);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3);
    const sand = new THREE.Color(0xd8c08a), grass = new THREE.Color(0x7aa84a), junk = new THREE.Color(0x6e5e4c), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = SCRAP_C.x + p.getX(i), z = SCRAP_C.z + p.getZ(i);
      p.setY(i, this.#scrapHeight(x, z) ?? -3);
      const dh = Math.hypot(x - FRANKY.x, z - FRANKY.z), edge = Math.hypot(x - SCRAP_C.x, z - SCRAP_C.z) / SCRAP.size;
      c.copy(junk).lerp(grass, THREE.MathUtils.smoothstep(FRANKY.flat + 12 - dh, 0, 12)).lerp(sand, THREE.MathUtils.smoothstep(edge, 0.85, 1));
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    ground.position.set(SCRAP_C.x, 0, SCRAP_C.z);
    this.group.add(ground);
    // the junk, kept off the Scrapper's House plateau
    const fx = FRANKY.x - SCRAP_C.x, fz = FRANKY.z - SCRAP_C.z;
    const pile = scrapPile(SCRAP.size - 6, (x, z) => this.#scrapHeight(SCRAP_C.x + x, SCRAP_C.z + z) ?? 2, 7,
      (x, z) => Math.hypot(x - fx, z - fz) < FRANKY.flat + 8);
    pile.group.position.set(SCRAP_C.x, 0, SCRAP_C.z);
    this.group.add(pile.group);
    for (const so of pile.solids) this.#solid(SCRAP_C.x + so.x, SCRAP_C.z + so.z, so.r);
    // Scrapper's House faces the city across the water
    const fh = frankyHouse();
    this.#placeXZ(fh, FRANKY.x, FRANKY.z, FRANKY.y, Math.atan2(-Math.cos(SCRAP_TH), -Math.sin(SCRAP_TH)));
    // plank walkway from the quay
    const a = { x: Math.cos(SCRAP_TH) * 298, z: Math.sin(SCRAP_TH) * 298 };
    const bEnd = { x: SCRAP_C.x - Math.cos(SCRAP_TH) * (SCRAP.size - 8), z: SCRAP_C.z - Math.sin(SCRAP_TH) * (SCRAP.size - 8) };
    const len = Math.hypot(bEnd.x - a.x, bEnd.z - a.z);
    const walkway = new THREE.Group();
    walkway.position.set((a.x + bEnd.x) / 2, Y0 - 0.2, (a.z + bEnd.z) / 2);
    walkway.rotation.y = Math.atan2(bEnd.x - a.x, bEnd.z - a.z);
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6038, roughness: 1 });
    walkway.add(new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.4, len), wood));
    for (let zz = -len / 2; zz <= len / 2; zz += 8) for (const sx of [-2, 2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 9, 6), wood); post.position.set(sx, -4.4, zz); walkway.add(post);
    }
    this.group.add(walkway);
    this.walk.push({ seg: [this.center.x + a.x, this.center.y + a.z, this.center.x + bEnd.x, this.center.y + bEnd.z], halfWidth: 2.25, y: Y0 });
    for (let t = 0.1; t < 1; t += 0.2) this.colliders.push({ x: this.center.x + a.x + (bEnd.x - a.x) * t, z: this.center.y + a.z + (bEnd.z - a.z) * t, r: 6 });
    pile.sign.position.set(SCRAP_C.x + Math.cos(SCRAP_TH) * 20, (this.#scrapHeight(SCRAP_C.x, SCRAP_C.z) ?? 4) + 1, SCRAP_C.z + Math.sin(SCRAP_TH) * 20);
    pile.sign.rotation.y = Math.atan2(-Math.cos(SCRAP_TH), -Math.sin(SCRAP_TH));
    this.group.add(pile.sign);
    this.colliders.push({ x: this.center.x + SCRAP_C.x, z: this.center.y + SCRAP_C.z, r: SCRAP.size + 6 });
  }
  #scrapHeight(x, z) {
    const d = Math.hypot(x - SCRAP_C.x, z - SCRAP_C.z);
    if (d > SCRAP.size) return null;
    const t = d / SCRAP.size;
    const mound = 1.5 + 7 * (1 - t * t) + Math.sin(x * 0.21) * Math.cos(z * 0.17) * 0.8;
    // the Scrapper's House plateau: flat round the house, easing into the mound
    const dh = Math.hypot(x - FRANKY.x, z - FRANKY.z);
    const k = THREE.MathUtils.smoothstep(dh, FRANKY.flat, FRANKY.flat + 10);
    const edge = 1 - THREE.MathUtils.smoothstep(t, 0.86, 1); // the plateau still slopes down to the shore
    return THREE.MathUtils.lerp(FRANKY.y, mound, Math.max(k, 1 - edge));
  }

  #landing() {
    const built = pier(60, 10, 'CANAL CITY');
    const sx = Math.cos(PIER_TH) * 299, sz = Math.sin(PIER_TH) * 299;
    const ux = Math.cos(PIER_TH), uz = Math.sin(PIER_TH);
    built.group.position.set(sx, Y0 - 3.4, sz);
    built.group.rotation.y = Math.atan2(-ux, -uz); // the pier is built along -Z: turn it to run out along u
    this.group.add(built.group);
    const wx = this.center.x + sx, wz = this.center.y + sz;
    const tipX = wx + ux * built.length, tipZ = wz + uz * built.length;
    this.walk.push({ seg: [wx, wz, tipX, tipZ], halfWidth: built.width / 2, y: Y0 });
    for (let d = 14; d <= built.length; d += 6) this.colliders.push({ x: wx + ux * d, z: wz + uz * d, r: built.width * 0.55 });
    this.docks.push({
      name: 'Canal City landing', pierStart: { x: wx, z: wz }, pierEnd: { x: tipX, z: tipZ },
      side: { x: uz, z: -ux }, deckY: Y0 - 0.4, width: built.width,
    });
  }

  #bulls() {
    const spot = (th, rr, across, heading) => {
      const x = Math.cos(th) * rr - Math.sin(th) * across, z = Math.sin(th) * rr + Math.cos(th) * across;
      this.bikeSpots.push({ x: this.center.x + x, y: 0.3, z: this.center.y + z, heading, make: () => yagaraBull() });
    };
    const out = (th) => Math.atan2(Math.cos(th), Math.sin(th));   // heading along +r
    const along = (th) => Math.atan2(-Math.sin(th), Math.cos(th)); // heading along the ring
    const can = deg(315);
    spot(can, 276, 3.5, out(can)); spot(can, 290, 3.5, out(can)); spot(can, 290, -3.5, out(can));
    spot(deg(100), 258.5, 0, along(deg(100)));
    spot(deg(190), 258.5, 0, along(deg(190)));
    spot(deg(232), 304, 0, along(deg(232)) + Math.PI);
  }

  #shipColliders() {
    this.colliders.push({ x: this.center.x, z: this.center.y, r: 306 });
    const ux = Math.cos(DOCK_TH), uz = Math.sin(DOCK_TH);
    for (let a = DOCK.from + 12; a <= DOCK.from + DOCK.len; a += 14) for (const v of [-28, 0, 28]) {
      this.colliders.push({ x: this.center.x + ux * a - uz * v, z: this.center.y + uz * a + ux * v, r: 15 });
    }
  }

  // ---------------------------------------------------------------- queries
  /** Water surface height for swimmers (bulls): a number, null on land. Local coordinates. */
  waterLevelLocal(x, z) {
    if (this.#scrapHeight(x, z) != null) return null;
    const f = frame(x, z, DOCK_TH);
    if (f.u >= DOCK.from - 2 && f.u <= DOCK.from + DOCK.len && Math.abs(f.v) <= DOCK.hw) {
      if (Math.abs(f.v) > DOCK.basin || f.u < DOCK.from + 10) return null;
      return 0;
    }
    return surf(x, z).water;
  }
  /**
   * For swimmers (bulls), world coordinates; undefined far from the island (another island or the
   * open sea decides). Yagara bulls can swim up the waterfalls: the falling sheet, then through
   * the arch and a tunnel in the wall up into the Main Street canal (and on up the chutes).
   */
  waterLevel(x, z) {
    const lx = x - this.center.x, lz = z - this.center.y;
    const r2 = lx * lx + lz * lz;
    if (r2 > (this.radius + 60) ** 2) return undefined;
    const r = Math.sqrt(r2), th = Math.atan2(lz, lx);
    if (r > 180 && r < 215 && near(FALLS, r, th, FALL_W / 2)) {
      if (r <= 200) return lerp(C1W, FALL_Y, (r - 180) / 20);                      // the tunnel through the wall
      const t = THREE.MathUtils.clamp((r - 201.3) / FALL_OUT, 0, 1);
      return Math.max(0, FALL_Y - (FALL_Y + 0.5) * t * t);                         // the falling sheet
    }
    return this.waterLevelLocal(lx, lz);
  }

  heightAt(x, z) {
    for (const w of this.walk) {
      const [ax, az, bx, bz] = w.seg;
      const dx = bx - ax, dz = bz - az;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) <= w.halfWidth) return w.y;
    }
    const lx = x - this.center.x, lz = z - this.center.y;
    if (lx * lx + lz * lz > 760 * 760) return null;
    const b = this.#bridgeAt(lx, lz);
    if (b != null) return b;
    const sc = this.#scrapHeight(lx, lz);
    if (sc != null) return sc;
    const f = frame(lx, lz, DOCK_TH);
    if (f.u >= DOCK.from - 2 && f.u <= DOCK.from + DOCK.len && Math.abs(f.v) <= DOCK.hw) {
      if (Math.abs(f.v) > DOCK.basin || f.u < DOCK.from + 10) return Y0;
    }
    return surf(lx, lz).land;
  }

  placeAt(x, z) {
    for (const l of this.labels) if ((x - l.x) ** 2 + (z - l.z) ** 2 < l.r * l.r) return l.name;
    const r = Math.hypot(x - this.center.x, z - this.center.y);
    if (r < DRUM_R) return 'The Great Fountain';
    if (r < CONE_IN) return 'Upper Town';
    if (r < 200) return 'Main Street';
    if (r < 300) return 'Lower Town';
    return null;
  }

  update(dt, time) {
    for (const f of this.updaters) f(dt, time);
    for (const p of Object.values(this.fx)) p.update(dt);
  }
}
