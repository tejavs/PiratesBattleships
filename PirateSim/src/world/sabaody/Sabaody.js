import * as THREE from 'three';
import { barkTexture, grassTexture, signTexture } from '../canvasTex.js';
import { mergeStatic } from '../../ship/mergeStatic.js';
import { Bubbles } from './Bubbles.js';
import { auctionHouse, ripOffBar, gramanStall, shop, themePark, domeStage, pier, bridge } from './landmarks.js';

/**
 * Bubble Archipelago, free-roam island #1: a ring of giant mangrove trees ("groves"), each
 * standing on a grassy root platform with its number painted on the trunk. The real place has 79;
 * this is a sailing-scale cut of the landmark groves plus background trees for scale.
 *
 * Districts (from the wiki): 1-29 lawless, 30-39 Bubble Park, 40-49 tourist shops,
 * 50-59 shipping, 60-69 Marine base, 70-79 hotel town.
 *
 * Interface (see World.js): group, update(dt, time), colliders [{x,z,r}] for ships,
 * heightAt(x, z) for walking (null = water), docks [...], name, center.
 */
export const SABAODY_CENTER = new THREE.Vector2(0, 700); // straight ahead of the free-roam spawn

// local layout (x, z from the centre); P = platform radius, R = trunk radius
const GROVES = [
  { n: 41, x: 0, z: -250, P: 58, R: 18, landmark: 'pier' },
  { n: 42, x: -170, z: -190, P: 56, R: 18, landmark: 'shops' },
  { n: 35, x: 170, z: -190, P: 54, R: 16, landmark: 'graman' },
  { n: 33, x: 300, z: -10, P: 92, R: 19, landmark: 'park', edgeRoots: true },
  { n: 34, x: 210, z: 220, P: 68, R: 18, landmark: 'stage', edgeRoots: true },
  { n: 13, x: -275, z: -10, P: 64, R: 18, landmark: 'bar' },
  { n: 1, x: -215, z: 215, P: 78, R: 19, landmark: 'auction' },
  { n: 24, x: 0, z: 120, P: 58, R: 21, landmark: null },
  // background trees: no landmark, there for the "forest in the sea" scale
  { n: 8, x: -430, z: 140, P: 52, R: 19 }, { n: 52, x: 420, z: 170, P: 54, R: 19 },
  { n: 66, x: 120, z: 420, P: 62, R: 22 }, { n: 71, x: -140, z: 440, P: 58, R: 21 },
  { n: 18, x: -380, z: -260, P: 50, R: 18 }, { n: 47, x: 360, z: -300, P: 50, R: 18 },
];
const DECK = 4.5; // height of the grass on top of the roots
// root bridges for walking between groves (ships pass through the open gaps: 33-34, 34-24)
const BRIDGES = [[41, 42], [41, 35], [42, 13], [13, 1], [35, 33], [1, 24]];

let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    bark: new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTexture(), roughness: 0.95 }),
    root: new THREE.MeshStandardMaterial({ color: 0xb6dcd0, map: barkTexture(), roughness: 0.95 }),
    grass: new THREE.MeshStandardMaterial({ color: 0xffffff, map: grassTexture(), roughness: 1 }),
    leaves: new THREE.MeshStandardMaterial({ color: 0x74c48a, roughness: 1, flatShading: true }),
    leavesLight: new THREE.MeshStandardMaterial({ color: 0x9fdcae, roughness: 1, flatShading: true }),
  };
  return mats;
}

/** One mangrove grove: flared trunk, arching roots into the sea, grass platform, number plaque. */
function buildGrove(def, faceAngle) {
  const m = materials();
  const g = new THREE.Group();
  const { P, R } = def;
  // trunk: wide flared foot narrowing into a tall column that vanishes into the canopy
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, y = DECK - 1 + t * 380;
    const flare = 1 + 0.9 * Math.exp(-t * 18);
    prof.push(new THREE.Vector2(R * flare * (1 - t * 0.15), y));
  }
  const trunk = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), m.bark);
  g.add(trunk);
  // platform: grass cap over a root skirt that dips below the waterline
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(P, P * 1.02, 1.2, 48), m.grass);
  cap.position.y = DECK - 0.6;
  g.add(cap);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(P * 1.02, P * 1.12, DECK + 4, 48, 1, true), m.root);
  skirt.position.y = (DECK - 1.2 - 4) / 2;
  g.add(skirt);
  // arching roots from the trunk out over the edge and down into the sea
  const tips = [];
  const nRoots = Math.round(P / 4);
  for (let i = 0; i < nRoots; i++) {
    const a = (i / nRoots) * Math.PI * 2 + (def.n % 5) * 0.3;
    const ca = Math.cos(a), sa = Math.sin(a);
    const reach = P * (1.12 + ((i * 7) % 5) * 0.04);
    // groves with rides / tall sets keep their roots at the rim, so nothing runs through them
    const curve = new THREE.CatmullRomCurve3([
      ...(def.edgeRoots
        ? [new THREE.Vector3(ca * P * 0.9, DECK - 0.3, sa * P * 0.9)]
        : [new THREE.Vector3(ca * R * 1.1, DECK + 14, sa * R * 1.1), new THREE.Vector3(ca * (R + P) * 0.5, DECK + 7, sa * (R + P) * 0.5)]),
      new THREE.Vector3(ca * P * 0.98, DECK + (def.edgeRoots ? 1.5 : 3), sa * P * 0.98),
      new THREE.Vector3(ca * reach, -1, sa * reach),
      new THREE.Vector3(ca * reach * 1.03, -5, sa * reach * 1.03),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 1.6 + (i % 3) * 0.5, 7), m.root));
    tips.push(new THREE.Vector3(ca * reach * 1.02, 0.5, sa * reach * 1.02));
  }
  // canopy: a few big soft blobs high up
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + def.n;
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(R * (3 + (i % 3)), 1), i % 2 ? m.leaves : m.leavesLight);
    blob.position.set(Math.cos(a) * R * 2.6, 370 + (i % 3) * 22, Math.sin(a) * R * 2.6);
    blob.scale.y = 0.6;
    g.add(blob);
  }
  // grove number plaque on the trunk, facing out to sea
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 1.3, R * 0.8),
    new THREE.MeshStandardMaterial({ map: signTexture(String(def.n), { bg: '#e8e2cc', fg: '#2f4f4a', border: '#2f4f4a', w: 256, h: 160, font: 'bold 120px Georgia, serif' }), roughness: 0.9 }),
  );
  plaque.position.set(Math.sin(faceAngle) * R * 1.12, DECK + 45, Math.cos(faceAngle) * R * 1.12);
  plaque.rotation.y = faceAngle;
  g.add(plaque);
  g.position.set(def.x, 0, def.z);
  return { group: g, tips };
}

export class Sabaody {
  constructor({ bubbleCount = 500 } = {}) {
    this.name = 'Bubble Archipelago';
    this.radius = 600;
    this.center = SABAODY_CENTER.clone();
    this.group = new THREE.Group();
    this.group.name = 'sabaody';
    this.group.position.set(this.center.x, 0, this.center.y);
    this.colliders = [];  // world-space circles ships bump into
    this.walk = [];       // world-space walkable discs {x, z, r, y} (on-foot phase)
    this.solids = [];     // world-space building footprints {x, z, r} (on-foot phase)
    this.docks = [];
    this.updaters = [];
    this.labels = [];     // { name, x, z, r } so the HUD can say where you are
    this.rides = [];      // park rides you can board on foot (see landmarks.js themePark)
    this.bikeSpots = [];  // world-space { x, z, y, heading } where a bubble bike is parked
    const emitters = [];
    const cx = this.center.x, cz = this.center.y;

    for (const def of GROVES) {
      // landmark groves face the archipelago's entrance (towards the spawn); background ones face out
      const face = def.landmark ? Math.atan2(-def.x, -700 - def.z) : Math.atan2(def.x, def.z);
      const grove = buildGrove(def, face);
      this.group.add(grove.group);
      this.colliders.push({ x: cx + def.x, z: cz + def.z, r: def.P * 1.12 });
      this.walk.push({ x: cx + def.x, z: cz + def.z, r: def.P, y: DECK, grove: def.n });
      this.solids.push({ x: cx + def.x, z: cz + def.z, r: def.R * 2.2 });
      for (const t of grove.tips) emitters.push({ x: cx + def.x + t.x, y: t.y, z: cz + def.z + t.z });
      for (let k = 0; k < 10; k++) { // and from the grass between the roots
        const a = k * 2.399 + def.n, d = def.R * 2 + (def.P - def.R * 2) * ((k * 0.618) % 1);
        emitters.push({ x: cx + def.x + Math.cos(a) * d, y: DECK, z: cz + def.z + Math.sin(a) * d });
      }

      if (def.landmark) { // a bubble bike parked near the edge of every landmark grove
        const a = face + 0.55, d = def.P - 7;
        this.bikeSpots.push({ x: cx + def.x + Math.sin(a) * d, z: cz + def.z + Math.cos(a) * d, y: DECK, heading: a });
      }
      const L = def.landmark && this.#landmark(def, face);
      if (!L) { this.labels.push({ name: `Grove ${def.n}`, x: cx + def.x, z: cz + def.z, r: def.P * 1.6 }); continue; }
      this.labels.push({ name: `Grove ${def.n} · ${L.label}`, x: cx + def.x, z: cz + def.z, r: def.P * 1.6 });
    }

    for (const [na, nb] of BRIDGES) this.#bridge(GROVES.find((g) => g.n === na), GROVES.find((g) => g.n === nb));

    this.bubbles = new Bubbles(emitters, { count: bubbleCount, top: 80 });
    this.group.add(this.bubbles);
    this.bubbles.position.set(-cx, 0, -cz); // bubble positions are world space

    // fewer draw calls: merge everything that never moves, per material
    const dynamic = new Set(this.dynamic ?? []);
    dynamic.add(this.bubbles);
    mergeStatic(this.group, dynamic);
  }

  /** Put a grove's landmark on its platform, between trunk and edge, facing `face`. */
  #landmark(def, face) {
    const place = (built, dist, turn = 0, side = 0) => {
      const a = face + side;
      built.group.position.set(def.x + Math.sin(a) * dist, DECK, def.z + Math.cos(a) * dist);
      built.group.rotation.y = face + turn;
      this.group.add(built.group);
      if (built.rides) this.rides.push(...built.rides);
      if (built.update) { this.updaters.push(built.update); (this.dynamic ??= []).push(built.group); }
      const cx = this.center.x + built.group.position.x, cz = this.center.y + built.group.position.z;
      const rot = built.group.rotation.y;
      for (const s of built.solids ?? []) {
        this.solids.push({ x: cx + s.x * Math.cos(rot) + s.z * Math.sin(rot), z: cz - s.x * Math.sin(rot) + s.z * Math.cos(rot), r: s.r });
      }
      return built;
    };
    const { P, R } = def;
    switch (def.landmark) {
      case 'auction': place(auctionHouse(), R + 30); return { label: 'Grand Auction Hall' };
      case 'bar': place(ripOffBar(), R + 26); return { label: "The Tipsy Bubble tavern" };
      case 'graman': place(gramanStall(), R + 20); place(shop(0xe0a040, 1), R + 22, 0.4, 0.9); return { label: "Harbour Grill" };
      case 'park': place(themePark(), 0); return { label: 'Bubble Park' };
      case 'stage': place(domeStage(), R + 30); return { label: 'Bubble Dome' };
      case 'shops':
        [0xd9734a, 0x4a8ad9, 0x9a5ad0, 0x3fae6a].forEach((c, i) => place(shop(c, i), R + 20 + (i % 2) * 8, 0, -0.9 + i * 0.6));
        return { label: 'Tourist shops' };
      case 'pier': {
        // the pier sticks straight out of the platform edge towards the entrance
        const built = pier(54, 10);
        built.group.position.set(def.x + Math.sin(face) * (P - 2), 0, def.z + Math.cos(face) * (P - 2));
        built.group.rotation.y = face + Math.PI; // pier is built along -Z
        this.group.add(built.group);
        [0xd9734a, 0x3fae6a].forEach((c, i) => place(shop(c, i + 2), R + 22, 0, i ? 0.7 : -0.7));
        const wx = this.center.x + built.group.position.x, wz = this.center.y + built.group.position.z;
        const fx = Math.sin(face), fz = Math.cos(face);
        const tipX = wx + fx * built.length, tipZ = wz + fz * built.length;
        // ships collide with the pier: a row of small circles along it
        for (let d = 4; d <= built.length; d += 6) this.colliders.push({ x: wx + fx * d, z: wz + fz * d, r: built.width * 0.55 });
        this.walk.push({ seg: [wx, wz, tipX, tipZ], halfWidth: built.width / 2, y: built.deckY + 0.4, grove: def.n });
        // berth: alongside the pier's right side, bow pointing back to the grove
        const side = { x: fz, z: -fx };
        this.docks.push({
          name: 'Grove 41 berth',
          pierStart: { x: wx, z: wz }, pierEnd: { x: tipX, z: tipZ },
          side, heading: Math.atan2(-fx, -fz), offset: built.width / 2 + 2,
          deckY: built.deckY, width: built.width,
        });
        return { label: 'Berth' };
      }
      default: return null;
    }
  }

  /** Arched plank bridge from grove A's grass to grove B's, walkable and solid to ships. */
  #bridge(A, B) {
    const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
    const fx = dx / d, fz = dz / d;
    const start = A.P - 4, end = d - B.P + 4, length = end - start;
    const g = bridge(length, 6, 4);
    g.position.set(A.x + fx * start, DECK, A.z + fz * start);
    g.rotation.y = Math.atan2(fx, fz);
    this.group.add(g);
    const cx = this.center.x, cz = this.center.y;
    const ax = cx + A.x + fx * start, az = cz + A.z + fz * start;
    const bx = cx + A.x + fx * end, bz = cz + A.z + fz * end;
    this.walk.push({ seg: [ax, az, bx, bz], halfWidth: 2.1, y: DECK, arch: 6, grove: null });
    for (let s = 6; s < length - 6; s += 5) this.colliders.push({ x: ax + fx * s, z: az + fz * s, r: 3 });
  }

  /** Ground height for walking: grass/pier height, or null over open water. */
  heightAt(x, z) {
    let best = null;
    for (const w of this.walk) {
      if (w.seg) {
        const [ax, az, bx, bz] = w.seg;
        const dx = bx - ax, dz = bz - az;
        const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) <= w.halfWidth) best = Math.max(best ?? -Infinity, w.y + (w.arch ? Math.sin(Math.PI * t) * w.arch : 0));
      } else if ((x - w.x) ** 2 + (z - w.z) ** 2 <= w.r * w.r) best = Math.max(best ?? -Infinity, w.y);
    }
    return best;
  }

  /** Name of the grove the point is near, or null. */
  placeAt(x, z) {
    for (const l of this.labels) if ((x - l.x) ** 2 + (z - l.z) ** 2 < l.r * l.r) return l.name;
    return null;
  }

  update(dt, time) {
    this.bubbles.update(dt, time);
    for (const f of this.updaters) f(dt, time);
  }
}
